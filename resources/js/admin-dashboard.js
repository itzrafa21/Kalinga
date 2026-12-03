import { auth, db } from "./firebase.js";
import "./admin-theme.js";
import { adminAlert, adminPrompt } from "./admin-dialog.js";
import { ensureChartJs } from "./lazy-cdn.js";
import { onAuthStateChanged } from "firebase/auth";
import {
    collection,
    query,
    orderBy,
    limit,
    getDocs,
    getCountFromServer,
    doc,
    updateDoc,
    deleteDoc,
    where,
    getDoc,
    addDoc,
    setDoc,
    serverTimestamp,
    deleteField,
    collectionGroup,
} from "firebase/firestore";
import { computeMissionPointsPayload } from "./mission-type-points.js";
import {
    loadPlatformConfig,
    getMissionTypes,
    getLevelForPoints,
    computeMissionDurationHours,
} from "./platform-config.js";
import {
    computeGlobalVolunteerStats,
    readStoredProfileStats,
    buildGlobalVolunteerStatsIndex,
} from "./volunteer-stats.js";
import { resolveMissionIdFromApplication } from "./application-storage.js";
import {
    getOrgVerificationKey,
    getOrgVerificationLabel,
    ORG_VERIFICATION_STATUS,
    buildOrganizationNameMap,
} from "./org-verification.js";
import { updateDateSortHeader } from "./table-date-sort.js";
import {
    availableCentavosForCampaign,
} from "./settlement-workflow.js";
import {
    refreshAdminSettlementWorkflow,
    wireAdminSettlementWorkflow,
} from "./admin-settlements.js";
import { getAdminSettlementStats } from "./services/settlementService.js";
import {
    CAMPAIGN_STATUS,
    campaignAcceptsGoods,
    campaignAcceptsMoney,
    campaignStatusLabel,
    donationModeLabel,
    formatCentavos,
    formatInKindSummary,
    resolveDonationMode,
} from "./donation-shared.js";
import {
    ADMIN_CACHE_KEYS,
    ADMIN_FRESH_MS,
    adminCachedFetch,
    readAdminCache,
    writeAdminCache,
    isAdminCacheFresh,
    invalidateAdminCache,
    markAdminTabLoaded,
    isAdminTabLoaded,
    clearAdminTabLoaded,
} from "./admin-data-cache.js";
import { bindAdminReportExports } from "./admin-reports.js";

let allAdminMissions = [];
let allAdminVolunteers = [];
let allAdminOrganizations = [];
let allAdminCampaigns = [];
/** @type {Array<Record<string, any>>} */
let allSettlementCampaigns = [];
/** @type {Array<Record<string, any>>} */
let allSettlementHistory = [];
/** @type {Record<string, any>|null} */
let settlementModalCampaign = null;
const missionDurationHoursCache = new Map();
let adminMissionsPageSize = 10;
let adminMissionsCurrentPage = 1;
let activityChart = null;
let missionTypesChart = null;

const MISSION_TYPE_CHART_COLORS = [
    "#667eea",
    "#f093fb",
    "#4facfe",
    "#43e97b",
    "#f59e0b",
    "#ef4444",
    "#8b5cf6",
    "#14b8a6",
    "#64748b",
    "#ec4899",
];

document.addEventListener("DOMContentLoaded", () => {
    console.log("[INFO] DOM Content Loaded - Initializing admin dashboard...");
    paintCachedDashboardStats();
    checkAdminAuth();
    bindAdminReportExports();

});

// Check if user is authenticated as admin
function checkAdminAuth() {
    onAuthStateChanged(auth, async (user) => {
        if (user) { 
            // Check if user is admin
            if (user.email.includes('@admin.kalinga.com') || user.email.includes('admin@')) {
                console.log("[SUCCESS] Admin authenticated:", user.email);
                const email = user.email;
                const topEmail = document.getElementById('adminEmail');
                if (topEmail) topEmail.textContent = email;
                const sidebarEmail = document.getElementById('adminEmailSidebar');
                if (sidebarEmail) sidebarEmail.textContent = email;
                
                // Charts load lazily with dashboard data; show shell/tab immediately.
                setupEventListeners();
                const hashTab = window.location.hash.replace(/^#/, "");
                const initialTab =
                    hashTab && document.getElementById(`${hashTab}-tab`)
                        ? hashTab
                        : "dashboard";
                showTab(initialTab);
            } else {
                console.log("[ERROR] Access denied. Admin credentials required.");
                await adminAlert("Access denied. Admin credentials required.", {
                    title: "Access denied",
                });
                window.location.href = '/admin/login';
            }
        } else {
            console.log("[ERROR] No admin user found. Redirecting to login.");
            await adminAlert("Please login as admin.", { title: "Login required" });
            window.location.href = '/admin/login';
        }
    });
}

function paintCachedDashboardStats() {
    const cached = readAdminCache(ADMIN_CACHE_KEYS.DASHBOARD_STATS);
    if (
        cached?.payload &&
        cached.payload.campaigns != null &&
        cached.payload.organizations != null
    ) {
        paintDashboardStats(cached.payload);
    }
}

let chartsReadyPromise = null;

async function ensureChartsReady() {
    if (!chartsReadyPromise) {
        chartsReadyPromise = (async () => {
            const ok = await ensureChartJs();
            if (!ok) {
                console.error("[ERROR] Chart.js failed to load");
                return false;
            }
            initializeActivityChart();
            initializeMissionTypesChart();
            return true;
        })().catch((err) => {
            chartsReadyPromise = null;
            throw err;
        });
    }
    return chartsReadyPromise;
}

function normalizeMissionTypeKey(raw) {
    const value = String(raw ?? "").trim();
    return value || "";
}

function missionTypeMatchesConfig(typeKey, configType) {
    if (!typeKey || !configType) return false;
    const name = String(configType.name ?? "").trim();
    const id = String(configType.id ?? "").trim();
    return typeKey === name || (id && typeKey === id);
}

async function fetchMissionTypeCounts(configuredTypes) {
    const counts = new Map();
    configuredTypes.forEach((type) => {
        counts.set(type.name, 0);
    });

    const seenMissionIds = new Set();

    const addMission = (data, docId) => {
        if (!docId || seenMissionIds.has(docId)) return;
        seenMissionIds.add(docId);

        const typeKey = normalizeMissionTypeKey(data.type || data.missionType);
        if (!typeKey) return;

        const matchedType = configuredTypes.find((type) =>
            missionTypeMatchesConfig(typeKey, type)
        );
        if (!matchedType) return;

        counts.set(matchedType.name, (counts.get(matchedType.name) || 0) + 1);
    };

    try {
        const submissionsSnap = await getDocs(
            collection(db, "mission_submissions")
        );
        submissionsSnap.docs.forEach((docSnap) =>
            addMission(docSnap.data(), docSnap.id)
        );
    } catch (err) {
        console.warn("[WARN] mission_submissions for type chart:", err);
    }

    try {
        const orgsSnap = await getDocs(collection(db, "organizations"));
        for (const orgDoc of orgsSnap.docs) {
            const missionsSnap = await getDocs(
                collection(db, "organizations", orgDoc.id, "missions")
            );
            missionsSnap.docs.forEach((docSnap) =>
                addMission(docSnap.data(), docSnap.id)
            );
        }
    } catch (err) {
        console.warn("[WARN] org missions for type chart:", err);
    }

    return counts;
}

function buildMissionTypeChartData(counts, configuredTypes) {
    const activeTypes = configuredTypes.filter((type) => type.active !== false);

    if (activeTypes.length === 0) {
        return {
            labels: ["No mission types in platform config"],
            data: [1],
            colors: ["#e5e7eb"],
        };
    }

    const entries = activeTypes.map((type) => ({
        label: type.name,
        count: counts.get(type.name) || 0,
    }));

    const withMissions = entries.filter((entry) => entry.count > 0);

    if (withMissions.length === 0) {
        return {
            labels: ["No missions yet"],
            data: [1],
            colors: ["#e5e7eb"],
        };
    }

    return {
        labels: withMissions.map((entry) => entry.label),
        data: withMissions.map((entry) => entry.count),
        colors: withMissions.map(
            (_, index) =>
                MISSION_TYPE_CHART_COLORS[index % MISSION_TYPE_CHART_COLORS.length]
        ),
    };
}

function toJsDate(value) {
    if (!value) return null;
    if (typeof value.toDate === "function") return value.toDate();
    if (value instanceof Date) return value;
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
}

function getLastTwelveMonthBuckets() {
    const buckets = [];
    const now = new Date();
    for (let i = 11; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        buckets.push({
            key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
            label: d.toLocaleString("en-US", { month: "short" }),
            missions: 0,
            volunteers: 0,
            campaigns: 0,
        });
    }
    return buckets;
}

function incrementActivityBucket(buckets, dateValue, field) {
    const date = toJsDate(dateValue);
    if (!date) return;
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    const bucket = buckets.find((b) => b.key === key);
    if (bucket) bucket[field] += 1;
}

function missionSubmissionDate(data) {
    return data?.submittedAt || data?.createdAt || null;
}

function campaignActivityDate(data) {
    return (
        data?.submittedAt ||
        data?.publishedAt ||
        data?.createdAt ||
        data?.updatedAt ||
        null
    );
}

function applicationActivityDate(data) {
    return data?.approvedAt || data?.appliedAt || data?.createdAt || null;
}

function userIdFromApplicationPath(refPath = "") {
    const parts = refPath.split("/");
    if (parts[0] === "users" && parts[2] === "applications") {
        return parts[1];
    }
    return "";
}

function applicationDedupeKey(docSnap) {
    const data = docSnap.data();
    const userId =
        data.userId || userIdFromApplicationPath(docSnap.ref?.path || "");
    let missionId = resolveMissionIdFromApplication(
        data,
        docSnap.ref?.path || ""
    );
    if (!missionId && docSnap.id) {
        missionId = docSnap.id;
    }
    return `${userId}:${missionId}`;
}

function isApprovedVolunteerApplication(data) {
    const status = String(data?.status || "pending").toLowerCase();
    return (
        status === "approved" ||
        status === "accepted" ||
        status === "completed"
    );
}

async function fetchMissionMonthlyCounts(buckets) {
    const seenMissionIds = new Set();

    const addMission = (docId, data) => {
        const id = data?.submissionId || docId;
        if (!id || seenMissionIds.has(id)) return;
        seenMissionIds.add(id);
        incrementActivityBucket(
            buckets,
            missionSubmissionDate(data),
            "missions"
        );
    };

    try {
        const submissionsSnap = await getDocs(
            collection(db, "mission_submissions")
        );
        submissionsSnap.docs.forEach((docSnap) =>
            addMission(docSnap.id, docSnap.data())
        );
    } catch (err) {
        console.warn("[WARN] mission_submissions for activity chart:", err);
    }

    try {
        const orgsSnap = await getDocs(collection(db, "organizations"));
        for (const orgDoc of orgsSnap.docs) {
            for (const sub of ["missions", "history"]) {
                try {
                    const snap = await getDocs(
                        collection(
                            db,
                            "organizations",
                            orgDoc.id,
                            sub
                        )
                    );
                    snap.docs.forEach((docSnap) =>
                        addMission(docSnap.id, docSnap.data())
                    );
                } catch (subErr) {
                    console.warn(
                        `[WARN] organizations/${orgDoc.id}/${sub} activity:`,
                        subErr
                    );
                }
            }
        }
    } catch (err) {
        console.warn("[WARN] organizations missions for activity chart:", err);
    }
}

async function fetchVolunteerMonthlyCounts(buckets) {
    const seenApplications = new Set();
    const seenVolunteerMonths = new Set();

    const addApplication = (docSnap) => {
        const data = docSnap.data();
        if (!isApprovedVolunteerApplication(data)) return;

        const appKey = applicationDedupeKey(docSnap);
        if (!appKey || appKey === ":" || seenApplications.has(appKey)) return;
        seenApplications.add(appKey);

        const userId =
            data.userId ||
            userIdFromApplicationPath(docSnap.ref?.path || "");
        if (!userId) return;

        const date = applicationActivityDate(data);
        const dateObj = toJsDate(date);
        if (!dateObj) return;

        const monthKey = `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, "0")}`;
        const monthUserKey = `${monthKey}:${userId}`;
        if (seenVolunteerMonths.has(monthUserKey)) return;
        seenVolunteerMonths.add(monthUserKey);

        incrementActivityBucket(buckets, date, "volunteers");
    };

    try {
        const cgSnap = await getDocs(collectionGroup(db, "applications"));
        cgSnap.docs.forEach(addApplication);
    } catch (err) {
        console.warn("[WARN] collectionGroup(applications) for activity chart:", err);
    }

    if (seenApplications.size === 0) {
        try {
            const usersSnap = await getDocs(collection(db, "users"));
            for (const userDoc of usersSnap.docs) {
                const appsSnap = await getDocs(
                    collection(db, "users", userDoc.id, "applications")
                );
                appsSnap.docs.forEach(addApplication);
            }
        } catch (err) {
            console.warn("[WARN] users/*/applications for activity chart:", err);
        }
    }

    if (seenVolunteerMonths.size === 0) {
        try {
            const orgUserIds = await getOrganizationUserIds();
            const usersSnap = await getDocs(collection(db, "users"));
            usersSnap.docs.forEach((userDoc) => {
                const data = userDoc.data();
                if (!isVolunteerUserDoc(data, orgUserIds)) return;
                const dateObj = toJsDate(
                    data.createdAt || data.registeredAt || null
                );
                if (!dateObj) return;
                const monthKey = `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, "0")}`;
                const monthUserKey = `${monthKey}:${userDoc.id}`;
                if (seenVolunteerMonths.has(monthUserKey)) return;
                seenVolunteerMonths.add(monthUserKey);
                incrementActivityBucket(
                    buckets,
                    data.createdAt || data.registeredAt,
                    "volunteers"
                );
            });
        } catch (err) {
            console.warn("[WARN] volunteer registrations for activity chart:", err);
        }
    }
}

async function fetchCampaignMonthlyCounts(buckets) {
    const seenCampaignIds = new Set();

    try {
        const snap = await getDocs(collection(db, "donation_campaigns"));
        snap.docs.forEach((docSnap) => {
            if (seenCampaignIds.has(docSnap.id)) return;
            seenCampaignIds.add(docSnap.id);
            incrementActivityBucket(
                buckets,
                campaignActivityDate(docSnap.data()),
                "campaigns"
            );
        });
    } catch (err) {
        console.warn("[WARN] donation_campaigns for activity chart:", err);
    }
}

async function fetchActivityAnalyticsData() {
    const buckets = getLastTwelveMonthBuckets();
    await Promise.all([
        fetchMissionMonthlyCounts(buckets),
        fetchVolunteerMonthlyCounts(buckets),
        fetchCampaignMonthlyCounts(buckets),
    ]);
    return buckets;
}

function updateActivityChart(buckets) {
    if (!activityChart) return;
    activityChart.data.labels = buckets.map((b) => b.label);
    activityChart.data.datasets[0].data = buckets.map((b) => b.missions);
    activityChart.data.datasets[1].data = buckets.map((b) => b.volunteers);
    if (activityChart.data.datasets[2]) {
        activityChart.data.datasets[2].data = buckets.map((b) => b.campaigns);
    }
    activityChart.update();
}

async function refreshActivityChart() {
    try {
        await ensureChartsReady();
        const cached = readAdminCache(ADMIN_CACHE_KEYS.ACTIVITY);
        if (Array.isArray(cached?.payload) && cached.payload.length) {
            updateActivityChart(cached.payload);
            if (isAdminCacheFresh(ADMIN_CACHE_KEYS.ACTIVITY)) return;
        }

        const buckets = await adminCachedFetch(
            ADMIN_CACHE_KEYS.ACTIVITY,
            fetchActivityAnalyticsData,
            {
                force: !isAdminCacheFresh(ADMIN_CACHE_KEYS.ACTIVITY),
                maxAgeMs: ADMIN_FRESH_MS,
            }
        );
        updateActivityChart(buckets);
        console.log("[SUCCESS] Activity analytics loaded:", buckets);
    } catch (err) {
        console.error("[ERROR] Activity analytics:", err);
    }
}

function initializeActivityChart() {
    const activityEl = document.getElementById("activityChart");
    if (!activityEl || activityChart) return;

    const buckets = getLastTwelveMonthBuckets();

    activityChart = new Chart(activityEl.getContext("2d"), {
        type: "line",
        data: {
            labels: buckets.map((b) => b.label),
            datasets: [
                {
                    label: "Missions submitted",
                    data: buckets.map(() => 0),
                    borderColor: "#667eea",
                    backgroundColor: "rgba(102, 126, 234, 0.1)",
                    tension: 0.4,
                },
                {
                    label: "Volunteers active",
                    data: buckets.map(() => 0),
                    borderColor: "#f093fb",
                    backgroundColor: "rgba(240, 147, 251, 0.1)",
                    tension: 0.4,
                },
                {
                    label: "Campaigns",
                    data: buckets.map(() => 0),
                    borderColor: "#16a34a",
                    backgroundColor: "rgba(22, 163, 74, 0.1)",
                    tension: 0.4,
                },
            ],
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: "top",
                    labels: {
                        boxWidth: 12,
                        font: { size: 11 },
                        padding: 10,
                    },
                },
            },
            scales: {
                x: {
                    ticks: {
                        maxRotation: 45,
                        minRotation: 0,
                        font: { size: 10 },
                    },
                },
                y: {
                    beginAtZero: true,
                    ticks: {
                        precision: 0,
                    },
                },
            },
        },
    });
}

function initializeMissionTypesChart(initialData = null) {
    const missionTypesEl = document.getElementById("missionTypesChart");
    if (!missionTypesEl) return;

    const chartData =
        initialData ||
        buildMissionTypeChartData(new Map(), getMissionTypes(false));

    if (missionTypesChart) {
        missionTypesChart.data.labels = chartData.labels;
        missionTypesChart.data.datasets[0].data = chartData.data;
        missionTypesChart.data.datasets[0].backgroundColor = chartData.colors;
        missionTypesChart.update();
        return;
    }

    missionTypesChart = new Chart(missionTypesEl.getContext("2d"), {
        type: "doughnut",
        data: {
            labels: chartData.labels,
            datasets: [
                {
                    data: chartData.data,
                    backgroundColor: chartData.colors,
                },
            ],
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: "right",
                    align: "center",
                    labels: {
                        boxWidth: 12,
                        font: { size: 11 },
                        padding: 8,
                    },
                },
            },
            layout: {
                padding: { left: 0, right: 4, top: 4, bottom: 4 },
            },
        },
    });
}

async function refreshMissionTypesChart() {
    try {
        await ensureChartsReady();
        const cached = readAdminCache(ADMIN_CACHE_KEYS.MISSION_TYPES);
        if (cached?.payload?.labels) {
            initializeMissionTypesChart(cached.payload);
            if (isAdminCacheFresh(ADMIN_CACHE_KEYS.MISSION_TYPES)) return;
        }

        const chartData = await adminCachedFetch(
            ADMIN_CACHE_KEYS.MISSION_TYPES,
            async () => {
                await loadPlatformConfig();
                const configuredTypes = getMissionTypes(false);
                const counts = await fetchMissionTypeCounts(configuredTypes);
                return buildMissionTypeChartData(counts, configuredTypes);
            },
            {
                force: !isAdminCacheFresh(ADMIN_CACHE_KEYS.MISSION_TYPES),
                maxAgeMs: ADMIN_FRESH_MS,
            }
        );
        initializeMissionTypesChart(chartData);
        console.log("[SUCCESS] Mission type chart loaded from platform config");
    } catch (err) {
        console.error("[ERROR] loading mission type chart:", err);
    }
}

function showTab(tabName) {
    console.log("[INFO] showTab called with:", tabName);
    
    // Hide all tabs
    document.querySelectorAll('.tab-content').forEach(tab => {
        tab.style.display = 'none';
        console.log("[INFO] Hiding tab:", tab.id);
    });
    
    const navLinks = document.querySelectorAll(".nav-item[data-tab]");
    navLinks.forEach((link) => {
        link.classList.remove("active");
        if (typeof link.blur === "function") link.blur();
    });

    // Show selected tab
    const selectedTab = document.getElementById(`${tabName}-tab`);
    if (selectedTab) {
        selectedTab.style.display = 'block';
        console.log("[INFO] Showing tab:", selectedTab.id);
    } else {
        console.error("[ERROR] Tab content not found:", `${tabName}-tab`);
    }
    
    const selectedNavLink = document.querySelector(`.nav-item[data-tab="${tabName}"]`);
    if (selectedNavLink) {
        selectedNavLink.classList.add('active');
        if (typeof selectedNavLink.blur === "function") selectedNavLink.blur();
    }

    // Clear sticky :hover after SPA tab switches (pointer-events nudge).
    const nav = document.querySelector(".sb-nav");
    if (nav) {
        nav.classList.add("is-tab-switching");
        window.requestAnimationFrame(() => {
            nav.classList.remove("is-tab-switching");
        });
    }

    const topbarTitle = document.getElementById('topbarTitle');
    const pageTitles = {
        dashboard: 'Dashboard',
        organizations: 'Organizations',
        missions: 'Missions',
        volunteers: 'Volunteers',
        campaigns: 'Campaigns',
        settlements: 'Settlements',
    };
    if (topbarTitle) {
        topbarTitle.textContent = pageTitles[tabName] || tabName;
    }

    const nextHash = `#${tabName}`;
    if (window.location.hash !== nextHash) {
        history.replaceState(null, "", nextHash);
    }
    document.documentElement.setAttribute("data-admin-tab", tabName);

    loadTabData(tabName);
}

function loadTabData(tabName, { force = false } = {}) {
    // Initialize each tab once per session unless forced or cache went stale.
    if (!force && isAdminTabLoaded(tabName)) {
        return;
    }

    switch (tabName) {
        case "dashboard":
            void loadDashboardData().then(() => markAdminTabLoaded("dashboard"));
            break;
        case "organizations":
            void loadOrganizationsData({ force }).then(() =>
                markAdminTabLoaded("organizations")
            );
            break;
        case "missions":
            void loadMissionsData({ force }).then(() => markAdminTabLoaded("missions"));
            break;
        case "volunteers":
            void loadVolunteersData({ force }).then(() =>
                markAdminTabLoaded("volunteers")
            );
            break;
        case "campaigns":
            void loadCampaignsData({ force }).then(() =>
                markAdminTabLoaded("campaigns")
            );
            break;
        case "settlements":
            void loadSettlementsData({ force }).then(() =>
                markAdminTabLoaded("settlements")
            );
            break;
        case "settings":
            if (typeof loadSettingsData === "function") {
                loadSettingsData();
            }
            markAdminTabLoaded("settings");
            break;
        default:
            break;
    }
}


function orgStatusBadgeClass(key) {
    switch (key) {
        case "verified":
            return "bg-success";
        case "rejected":
        case "deactivated":
            return "bg-danger";
        case "pending":
            return "bg-warning text-dark";
        default:
            return "bg-secondary";
    }
}

async function setOrganizationVerification(orgId, status, rejectionReason = "") {
    const ref = doc(db, "organizations", orgId);
    const adminUid = auth.currentUser?.uid || null;

    if (status === ORG_VERIFICATION_STATUS.APPROVED) {
        await updateDoc(ref, {
            verified: true,
            verificationStatus: ORG_VERIFICATION_STATUS.APPROVED,
            verifiedAt: serverTimestamp(),
            verifiedBy: adminUid,
            previouslyVerified: true,
            rejectedAt: deleteField(),
            rejectionReason: deleteField(),
        });
        return;
    }

    if (
        status === ORG_VERIFICATION_STATUS.REJECTED ||
        status === ORG_VERIFICATION_STATUS.DEACTIVATED
    ) {
        const reason = String(rejectionReason || "").trim();
        await updateDoc(ref, {
            verified: false,
            verificationStatus: status,
            rejectedAt: serverTimestamp(),
            verifiedBy: adminUid,
            rejectionReason: reason || deleteField(),
        });
    }
}

let pendingRejectOrgId = null;
let pendingOrgActionMode = "reject";

function syncOrgRejectModalCopy(mode = "reject") {
    const isDeactivate = mode === "deactivate";
    const title = document.getElementById("orgRejectModalTitle");
    const help = document.getElementById("orgRejectModalHelp");
    const confirm = document.getElementById("orgRejectConfirm");
    const reasonInput = document.getElementById("orgRejectReasonInput");

    if (title) {
        title.textContent = isDeactivate
            ? "Deactivate organization"
            : "Reject organization";
    }
    if (help) {
        help.textContent = isDeactivate
            ? "Deactivate this verified organization? They will not be able to sign in until an administrator verifies them again."
            : "Reject this organization registration? They will not be able to sign in until an administrator approves them again.";
    }
    if (confirm) {
        confirm.textContent = isDeactivate
            ? "Deactivate organization"
            : "Reject organization";
    }
    if (reasonInput) {
        reasonInput.placeholder = isDeactivate
            ? "e.g. Policy violation, inactive account…"
            : "e.g. Incomplete registration details…";
    }
}

function openOrgRejectModal(orgId, mode = "reject") {
    pendingRejectOrgId = orgId;
    pendingOrgActionMode = mode === "deactivate" ? "deactivate" : "reject";
    const overlay = document.getElementById("orgRejectModal");
    const textarea = document.getElementById("orgRejectReasonInput");
    const err = document.getElementById("orgRejectReasonError");
    if (!overlay) return;
    syncOrgRejectModalCopy(pendingOrgActionMode);
    if (textarea) textarea.value = "";
    if (err) err.textContent = "";
    overlay.removeAttribute("hidden");
    overlay.classList.add("is-open");
    document.body.style.overflow = "hidden";
    textarea?.focus();
}

function closeOrgRejectModal() {
    const overlay = document.getElementById("orgRejectModal");
    if (!overlay) return;
    overlay.setAttribute("hidden", "");
    overlay.classList.remove("is-open");
    document.body.style.overflow = "";
    pendingRejectOrgId = null;
    pendingOrgActionMode = "reject";
    syncOrgRejectModalCopy("reject");
}

async function performOrgRejection(orgId, reason, mode = "reject") {
    await setOrganizationVerification(
        orgId,
        mode === "deactivate"
            ? ORG_VERIFICATION_STATUS.DEACTIVATED
            : ORG_VERIFICATION_STATUS.REJECTED,
        reason
    );
    invalidateAdminCache(ADMIN_CACHE_KEYS.ORGANIZATIONS);
    invalidateAdminCache(ADMIN_CACHE_KEYS.DASHBOARD_STATS);
    clearAdminTabLoaded("organizations");
    clearAdminTabLoaded("dashboard");
    await loadOrganizationsData({ force: true });
}

function openOrgVerifySuccessModal(orgName) {
    const overlay = document.getElementById("orgVerifySuccessModal");
    const messageEl = document.getElementById("orgVerifySuccessMessage");
    if (!overlay) return;
    const name = String(orgName || "").trim();
    if (messageEl) {
        messageEl.textContent = name
            ? `${name} has been verified successfully. They can now sign in to the organization dashboard.`
            : "The organization has been verified successfully. They can now sign in to the dashboard.";
    }
    overlay.removeAttribute("hidden");
    overlay.classList.add("is-open");
    document.body.style.overflow = "hidden";
    document.getElementById("orgVerifySuccessOk")?.focus();
}

function closeOrgVerifySuccessModal() {
    const overlay = document.getElementById("orgVerifySuccessModal");
    if (!overlay) return;
    overlay.setAttribute("hidden", "");
    overlay.classList.remove("is-open");
    document.body.style.overflow = "";
}

(function initOrgVerifySuccessModal() {
    const overlay = document.getElementById("orgVerifySuccessModal");
    if (!overlay) return;

    const onClose = () => closeOrgVerifySuccessModal();

    document.getElementById("orgVerifySuccessOk")?.addEventListener("click", onClose);
    overlay.addEventListener("click", (e) => {
        if (e.target === overlay) onClose();
    });
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && overlay.classList.contains("is-open")) {
            onClose();
        }
    });
})();

window.approveOrganization = async function (orgId) {
    if (!orgId) return;
    try {
        const orgSnap = await getDoc(doc(db, "organizations", orgId));
        const orgName =
            orgSnap.exists() &&
            (orgSnap.data().name || orgSnap.data().orgName || "");

        await setOrganizationVerification(orgId, ORG_VERIFICATION_STATUS.APPROVED);
        invalidateAdminCache(ADMIN_CACHE_KEYS.ORGANIZATIONS);
        invalidateAdminCache(ADMIN_CACHE_KEYS.DASHBOARD_STATS);
        clearAdminTabLoaded("organizations");
        clearAdminTabLoaded("dashboard");
        await loadOrganizationsData({ force: true });
        openOrgVerifySuccessModal(orgName);
    } catch (err) {
        console.error(err);
        await adminAlert("Could not verify organization.", { title: "Verify failed" });
    }
};

window.rejectOrganization = function (orgId) {
    if (!orgId) return;
    openOrgRejectModal(orgId, "reject");
};

window.deactivateOrganization = function (orgId) {
    if (!orgId) return;
    openOrgRejectModal(orgId, "deactivate");
};

async function loadOrganizationsData({ force = false } = {}) {
    try {
        const tbody = document.getElementById("organizationsTableBody");
        if (!tbody) return;

        if (
            !force &&
            isAdminCacheFresh(ADMIN_CACHE_KEYS.ORGANIZATIONS) &&
            Array.isArray(readAdminCache(ADMIN_CACHE_KEYS.ORGANIZATIONS)?.payload)
        ) {
            allAdminOrganizations =
                readAdminCache(ADMIN_CACHE_KEYS.ORGANIZATIONS).payload;
            renderOrganizationsTable(allAdminOrganizations);
            return;
        }

        const list = await adminCachedFetch(
            ADMIN_CACHE_KEYS.ORGANIZATIONS,
            async () => {
                const snapshot = await getDocs(collection(db, "organizations"));
                const orgs = snapshot.docs.map((d) => ({
                    id: d.id,
                    ...d.data(),
                }));
                orgs.sort((a, b) => {
                    const diff = compareCreatedAtDesc(
                        a.createdAt || a.registeredAt || a.submittedAt,
                        b.createdAt || b.registeredAt || b.submittedAt
                    );
                    if (diff !== 0) return diff;
                    return String(a.name || a.orgName || "").localeCompare(
                        String(b.name || b.orgName || ""),
                        undefined,
                        { sensitivity: "base" }
                    );
                });
                return orgs;
            },
            { force, maxAgeMs: ADMIN_FRESH_MS }
        );

        allAdminOrganizations = Array.isArray(list) ? list : [];
        if (!allAdminOrganizations.length) {
            tbody.innerHTML =
                '<tr><td colspan="6" class="text-center">No organizations found</td></tr>';
            return;
        }

        renderOrganizationsTable(allAdminOrganizations);
        console.log("[SUCCESS] Organizations loaded from Firebase");
    } catch (error) {
        console.error("Error loading organizations:", error);
        const tbody = document.getElementById("organizationsTableBody");
        if (tbody) {
            tbody.innerHTML =
                '<tr><td colspan="6" class="text-center text-danger">Error loading organizations</td></tr>';
        }
    }
}

function renderAdminCreatedAtCell(value) {
    if (!value) return "—";
    let d = null;
    if (typeof value?.toDate === "function") {
        d = value.toDate();
    } else if (typeof value?.seconds === "number") {
        d = new Date(value.seconds * 1000);
    } else if (typeof value?._seconds === "number") {
        d = new Date(value._seconds * 1000);
    } else if (typeof value === "number") {
        d = new Date(value < 1e12 ? value * 1000 : value);
    } else if (value instanceof Date) {
        d = value;
    } else {
        d = new Date(value);
    }
    if (!d || Number.isNaN(d.getTime())) return "—";
    const datePart = d.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
    });
    const timePart = d.toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
    });
    return `<div>${escapeHtml(datePart)}</div><div class="small text-muted">${escapeHtml(timePart)}</div>`;
}

const adminCreatedAtSortDir = {
    organizations: "desc",
    missions: "desc",
    volunteers: "desc",
    campaigns: "desc",
    settlements: "desc",
    settlementHistory: "desc",
};

function formatAdminCreatedAt(value) {
    if (!value) return "—";
    let d = null;
    if (typeof value?.toDate === "function") {
        d = value.toDate();
    } else if (typeof value?.seconds === "number") {
        d = new Date(value.seconds * 1000);
    } else if (typeof value?._seconds === "number") {
        d = new Date(value._seconds * 1000);
    } else if (typeof value === "number") {
        d = new Date(value < 1e12 ? value * 1000 : value);
    } else if (value instanceof Date) {
        d = value;
    } else {
        d = new Date(value);
    }
    if (!d || Number.isNaN(d.getTime())) return "—";
    return d.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
    });
}

function renderOrganizationsTable(list) {
    const tbody = document.getElementById("organizationsTableBody");
    if (!tbody) return;

    if (!list.length) {
        tbody.innerHTML =
            '<tr><td colspan="7" class="text-center">No organizations match your filters</td></tr>';
        return;
    }

    const sorted = [...list].sort((a, b) =>
        compareCreatedAtDesc(
            a.createdAt || a.registeredAt || a.submittedAt,
            b.createdAt || b.registeredAt || b.submittedAt,
            adminCreatedAtSortDir.organizations
        )
    );
    tbody.innerHTML = sorted
        .map((org) => {
            const name = org.name || org.orgName || "Unnamed organization";
            const email = org.email || "—";
            const phone = org.phone || "—";
            const location =
                [org.address, org.city, org.state, org.country]
                    .filter(Boolean)
                    .join(", ") || "Not specified";
            const statusKey = getOrgVerificationKey(org);
            const statusLabel = getOrgVerificationLabel(org);
            const statusClass = orgStatusBadgeClass(statusKey);
            const verifyBtn =
                statusKey !== "verified"
                    ? `<button type="button" class="btn btn-sm btn-success me-1" onclick="approveOrganization('${org.id}')">
                            <i class="ti ti-check"></i> Verify
                       </button>`
                    : "";
            const rejectOrDeactivateBtn =
                statusKey === "pending"
                    ? `<button type="button" class="btn btn-sm btn-outline-danger me-1" onclick="rejectOrganization('${org.id}')">
                            <i class="ti ti-x"></i> Reject
                       </button>`
                    : statusKey === "verified"
                      ? `<button type="button" class="btn btn-sm btn-outline-danger me-1" onclick="deactivateOrganization('${org.id}')">
                            <i class="ti ti-ban"></i> Deactivate
                       </button>`
                      : "";

            return `
                <tr data-org-status="${statusKey}">
                    <td class="text-nowrap">${renderAdminCreatedAtCell(org.createdAt || org.registeredAt || org.submittedAt)}</td>
                    <td><strong>${escapeHtml(name)}</strong></td>
                    <td>${escapeHtml(email)}</td>
                    <td>${escapeHtml(phone)}</td>
                    <td>${escapeHtml(location)}</td>
                    <td><span class="badge ${statusClass}">${escapeHtml(statusLabel)}</span></td>
                    <td class="text-nowrap">
                        ${verifyBtn}
                        ${rejectOrDeactivateBtn}
                        <a class="btn btn-sm btn-outline-info" href="/admin/organizations/${encodeURIComponent(org.id)}">
                            View
                        </a>
                    </td>
                </tr>`;
        })
        .join("");
}

function getVisibleAdminMissionRows() {
    const tbody = document.getElementById("missionsTableBody");
    if (!tbody) return [];
    return Array.from(tbody.querySelectorAll("tr.admin-mission-row")).filter(
        (tr) => tr.style.display !== "none"
    );
}

function applyAdminMissionsPagination() {
    const allVisible = getVisibleAdminMissionRows();
    const total = allVisible.length;
    const totalPages = Math.max(1, Math.ceil(total / adminMissionsPageSize));

    if (adminMissionsCurrentPage > totalPages) adminMissionsCurrentPage = totalPages;
    if (adminMissionsCurrentPage < 1) adminMissionsCurrentPage = 1;

    const start = (adminMissionsCurrentPage - 1) * adminMissionsPageSize;
    const end = start + adminMissionsPageSize;

    const tbody = document.getElementById("missionsTableBody");
    if (tbody) {
        tbody.querySelectorAll("tr.admin-mission-row").forEach((tr) => {
            tr.classList.remove("admin-row-paged-out");
        });
        allVisible.forEach((tr, index) => {
            if (index < start || index >= end) {
                tr.classList.add("admin-row-paged-out");
            }
        });
    }

    const prevBtn = document.getElementById("adminMissionsPrevPage");
    const nextBtn = document.getElementById("adminMissionsNextPage");
    const pageInfo = document.getElementById("adminMissionsPageInfo");
    const countEl = document.getElementById("adminMissionsCountText");

    if (prevBtn) prevBtn.disabled = adminMissionsCurrentPage <= 1 || total === 0;
    if (nextBtn) nextBtn.disabled = adminMissionsCurrentPage >= totalPages || total === 0;
    if (pageInfo) pageInfo.textContent = `Page ${adminMissionsCurrentPage} of ${totalPages}`;

    if (countEl) {
        if (total === 0) {
            countEl.textContent = "Showing 0 missions";
        } else {
            const from = start + 1;
            const to = Math.min(end, total);
            countEl.textContent =
                total === 1
                    ? "Showing 1 mission"
                    : `Showing ${from}–${to} of ${total} missions`;
        }
    }
}

function initAdminMissionsPaginationControls() {
    const sizeSelect = document.getElementById("adminMissionsPageSize");
    const prevBtn = document.getElementById("adminMissionsPrevPage");
    const nextBtn = document.getElementById("adminMissionsNextPage");

    if (sizeSelect && !sizeSelect.dataset.bound) {
        sizeSelect.dataset.bound = "1";
        sizeSelect.addEventListener("change", () => {
            adminMissionsPageSize = parseInt(sizeSelect.value, 10) || 10;
            adminMissionsCurrentPage = 1;
            applyAdminMissionsPagination();
        });
    }

    if (prevBtn && !prevBtn.dataset.bound) {
        prevBtn.dataset.bound = "1";
        prevBtn.addEventListener("click", () => {
            if (adminMissionsCurrentPage > 1) {
                adminMissionsCurrentPage--;
                applyAdminMissionsPagination();
            }
        });
    }

    if (nextBtn && !nextBtn.dataset.bound) {
        nextBtn.dataset.bound = "1";
        nextBtn.addEventListener("click", () => {
            adminMissionsCurrentPage++;
            applyAdminMissionsPagination();
        });
    }
}

function filterAdminMissionsTable() {
    const tbody = document.getElementById("missionsTableBody");
    if (!tbody) return;

    const q = (document.getElementById("missionSearch")?.value || "").trim().toLowerCase();
    const filterType = (document.getElementById("missionFilter")?.value || "all").toLowerCase();

    tbody.querySelectorAll("tr.admin-mission-row").forEach((tr) => {
        const status = (tr.dataset.status || "").toLowerCase();
        const haystack = (tr.textContent || "").toLowerCase();

        let statusMatch = true;
        if (filterType === "pending") {
            statusMatch = status === "pending";
        } else if (filterType === "approved") {
            statusMatch = status === "open" || status === "approved";
        } else if (filterType === "rejected") {
            statusMatch = status === "rejected";
        } else if (filterType === "active") {
            statusMatch = status === "open" || status === "ongoing";
        } else if (filterType === "completed") {
            statusMatch = status === "completed";
        }

        const searchMatch = !q || haystack.includes(q);
        tr.style.display = statusMatch && searchMatch ? "" : "none";
        tr.classList.remove("admin-row-paged-out");
    });

    adminMissionsCurrentPage = 1;
    applyAdminMissionsPagination();
}

function getMissionTypeBadgeStyle(type) {
    const raw = String(type || "General").trim();
    const key = raw.toLowerCase().replace(/\s+/g, " ");

    if (key.includes("health") || key.includes("medical")) {
        return "background-color: #e11d48; color: #ffffff;";
    }
    if (key.includes("environment") || key.includes("eco") || key.includes("tree")) {
        return "background-color: #16a34a; color: #ffffff;";
    }
    if (key.includes("education") || key.includes("tutor") || key.includes("school")) {
        return "background-color: #2563eb; color: #ffffff;";
    }
    if (key.includes("disaster") || key.includes("relief") || key.includes("emergency")) {
        return "background-color: #ea580c; color: #ffffff;";
    }
    if (key.includes("community") || key.includes("outreach")) {
        return "background-color: #7c3aed; color: #ffffff;";
    }
    if (key.includes("food") || key.includes("feeding") || key.includes("hunger")) {
        return "background-color: #d97706; color: #ffffff;";
    }
    if (key.includes("animal")) {
        return "background-color: #0d9488; color: #ffffff;";
    }
    if (key === "general" || key === "") {
        return "background-color: #64748b; color: #ffffff;";
    }

    const palette = [
        "#0891b2",
        "#9333ea",
        "#db2777",
        "#4f46e5",
        "#059669",
        "#ca8a04",
        "#dc2626",
        "#0284c7",
    ];
    let hash = 0;
    for (let i = 0; i < key.length; i++) {
        hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
    }
    return `background-color: ${palette[hash % palette.length]}; color: #ffffff;`;
}

function renderAdminMissionsTable(missions) {
    const tbody = document.getElementById("missionsTableBody");
    if (!tbody) return;

    if (!missions.length) {
        tbody.innerHTML =
            '<tr><td colspan="8" class="text-center">No missions found</td></tr>';
        applyAdminMissionsPagination();
        return;
    }

    const sortedMissions = [...missions].sort((a, b) =>
        compareCreatedAtDesc(
            a.createdAt || a.submittedAt,
            b.createdAt || b.submittedAt,
            adminCreatedAtSortDir.missions
        )
    );
    tbody.innerHTML = sortedMissions
        .map((mission) => {
            const statusBadge = getStatusBadgeClass(mission.status);
            const normalizedStatus = (mission.status || "").toLowerCase();

            return `
                <tr class="admin-mission-row ${normalizedStatus === "pending" ? "table-warning" : ""}"
                    data-status="${normalizedStatus}">
                    <td class="text-nowrap">${renderAdminCreatedAtCell(mission.createdAt || mission.submittedAt)}</td>
                    <td>
                        <strong>${mission.missionName || mission.name}</strong>
                        ${normalizedStatus === "pending" ? '<br><small class="text-muted"><i class="bi bi-hourglass-split"></i> Awaiting approval</small>' : ""}
                    </td>
                    <td>${escapeHtml(mission.displayOrgName || mission.orgName || "Unknown")}</td>
                    <td><span class="badge" style="${getMissionTypeBadgeStyle(mission.type)}">${escapeHtml(mission.type || "General")}</span></td>
                    <td class="text-nowrap">${escapeHtml(mission.date || "Not set")}</td>
                    <td>${mission.location || "Not specified"}</td>
                    <td><span class="badge ${statusBadge}">${mission.status || "pending"}</span></td>
                    <td>
                        ${normalizedStatus === "pending" ? `
                            <button class="btn btn-sm btn-success me-1" onclick="approveMission('${mission.id}')" title="Approve Mission">
                                <i class="ti ti-check"></i> Approve
                            </button>
                            <button class="btn btn-sm btn-danger me-1" onclick="rejectMission('${mission.id}')" title="Reject Mission">
                                <i class="ti ti-x"></i> Reject
                            </button>
                        ` : ""}
                        <a class="btn btn-sm btn-outline-info" href="/admin/missions/${encodeURIComponent(mission.id)}${mission.orgId ? `?orgId=${encodeURIComponent(mission.orgId)}` : ""}" title="View Details">
                            View
                        </a>
                    </td>
                </tr>
            `;
        })
        .join("");

    adminMissionsCurrentPage = 1;
    initAdminMissionsPaginationControls();
    filterAdminMissionsTable();
}

function parseAdminMissionEnd(mission) {
    const endDate = mission.endDate || mission.date;
    const endTime = mission.endTime;
    if (!endDate || !endTime) return null;
    try {
        const raw = String(endTime).trim();
        if (/am|pm/i.test(raw)) {
            const [time, period] = raw.split(/\s+/);
            const [hours, minutes] = time.split(":");
            let hour24 = parseInt(hours, 10);
            const p = (period || "").toUpperCase();
            if (p === "AM" && hour24 === 12) hour24 = 0;
            if (p === "PM" && hour24 !== 12) hour24 += 12;
            return new Date(
                `${endDate}T${String(hour24).padStart(2, "0")}:${minutes}`
            );
        }
        const t = raw.length === 5 ? `${raw}:00` : raw;
        return new Date(`${endDate}T${t}`);
    } catch {
        return null;
    }
}

function shouldShowSubmissionInAdminList(mission) {
    const status = (mission.status || "").toLowerCase();
    const workflow = (mission.workflowStatus || "").toLowerCase();

    if (status === "closed" || workflow === "closed") return false;

    // Hide pending submissions whose schedule already ended
    if (status === "pending" || workflow === "submitted" || workflow === "pending") {
        const end = parseAdminMissionEnd(mission);
        if (end && !Number.isNaN(end.getTime()) && new Date() > end) {
            return false;
        }
    }
    return true;
}

async function loadMissionsData({ force = false } = {}) {
    try {
        console.log("[INFO] Loading missions data from Firebase...");

        if (
            !force &&
            isAdminCacheFresh(ADMIN_CACHE_KEYS.MISSIONS) &&
            Array.isArray(readAdminCache(ADMIN_CACHE_KEYS.MISSIONS)?.payload)
        ) {
            allAdminMissions = readAdminCache(ADMIN_CACHE_KEYS.MISSIONS).payload;
            renderAdminMissionsTable(allAdminMissions);
            return;
        }

        const missions = await adminCachedFetch(
            ADMIN_CACHE_KEYS.MISSIONS,
            async () => {
                const missionsQuery = query(
                    collection(db, "mission_submissions"),
                    orderBy("submittedAt", "desc"),
                    limit(100)
                );
                const missionsSnapshot = await getDocs(missionsQuery);
                if (missionsSnapshot.empty) return [];

                const rawMissions = missionsSnapshot.docs.map((docSnap) => ({
                    id: docSnap.id,
                    ...docSnap.data(),
                }));
                const visibleMissions = rawMissions.filter(
                    shouldShowSubmissionInAdminList
                );
                const orgNameMap = await buildOrganizationNameMap(
                    visibleMissions.map((m) => m.orgId)
                );
                const enriched = visibleMissions.map((mission) => {
                    const liveName = mission.orgId
                        ? orgNameMap.get(mission.orgId)
                        : "";
                    return {
                        ...mission,
                        displayOrgName:
                            liveName || mission.orgName || "Unknown",
                    };
                });
                enriched.sort((a, b) =>
                    compareCreatedAtDesc(
                        a.createdAt || a.submittedAt,
                        b.createdAt || b.submittedAt
                    )
                );
                return enriched;
            },
            { force, maxAgeMs: ADMIN_FRESH_MS }
        );

        allAdminMissions = Array.isArray(missions) ? missions : [];
        renderAdminMissionsTable(allAdminMissions);
        console.log("[SUCCESS] Missions data loaded:", allAdminMissions.length);
    } catch (error) {
        console.error("Error loading missions data:", error);
        const tbody = document.getElementById("missionsTableBody");
        if (tbody) {
            tbody.innerHTML =
                '<tr><td colspan="7" class="text-center text-danger">Error loading missions data</td></tr>';
        }
    }
}

function setStatValue(id, value) {
    const el = document.getElementById(id);
    if (!el) return;
    const text =
        value == null || value === ""
            ? "—"
            : String(value);
    el.textContent = text;
}

function setDashboardStatsLoading() {
    setStatValue("totalUsers", "...");
    setStatValue("totalOrganizations", "...");
    setStatValue("totalMissions", "...");
    setStatValue("totalVolunteers", "...");
    setStatValue("totalCampaigns", "...");
}

function setDashboardStatsError() {
    setStatValue("totalUsers", "—");
    setStatValue("totalOrganizations", "—");
    setStatValue("totalMissions", "—");
    setStatValue("totalVolunteers", "—");
    setStatValue("totalCampaigns", "—");
}

async function loadDashboardData() {
    // Keep each section independent so a chart failure cannot wipe the stats cards.
    const results = await Promise.allSettled([
        loadDashboardStats(),
        refreshMissionTypesChart(),
        refreshActivityChart(),
    ]);
    results.forEach((result, index) => {
        if (result.status === "rejected") {
            const labels = ["stats", "mission-types", "activity"];
            console.error(
                `[ERROR] Dashboard ${labels[index]} failed:`,
                result.reason
            );
        }
    });
    console.log("[SUCCESS] Dashboard data load finished");
}

function paintDashboardStats(stats) {
    if (!stats) return;
    const organizations = Number(stats.organizations);
    const volunteers = Number(stats.volunteers);
    const missions = Number(stats.missions);
    const campaigns = Number(stats.campaigns);
    const orgCount = Number.isFinite(organizations) ? organizations : 0;
    const volunteerCount = Number.isFinite(volunteers) ? volunteers : 0;

    setStatValue("totalUsers", orgCount + volunteerCount);
    setStatValue(
        "totalOrganizations",
        Number.isFinite(organizations) ? organizations : "—"
    );
    setStatValue("totalMissions", Number.isFinite(missions) ? missions : "—");
    setStatValue(
        "totalVolunteers",
        Number.isFinite(volunteers) ? volunteers : "—"
    );
    setStatValue(
        "totalCampaigns",
        Number.isFinite(campaigns) ? campaigns : "—"
    );
}

async function safeCount(collectionName) {
    try {
        const snap = await getCountFromServer(collection(db, collectionName));
        return snap.data().count || 0;
    } catch (err) {
        console.warn(`[WARN] getCountFromServer(${collectionName}):`, err);
        try {
            const snap = await getDocs(collection(db, collectionName));
            return snap.size;
        } catch (fallbackErr) {
            console.warn(`[WARN] getDocs(${collectionName}) fallback:`, fallbackErr);
            return 0;
        }
    }
}

async function loadDashboardStats() {
    try {
        console.log("[INFO] Loading dashboard stats from Firebase...");
        const cached = readAdminCache(ADMIN_CACHE_KEYS.DASHBOARD_STATS);
        const hasUsableCache =
            cached?.payload &&
            cached.payload.campaigns != null &&
            cached.payload.organizations != null;

        if (hasUsableCache) {
            paintDashboardStats(cached.payload);
            if (isAdminCacheFresh(ADMIN_CACHE_KEYS.DASHBOARD_STATS)) return;
        } else {
            setDashboardStatsLoading();
        }

        const stats = await adminCachedFetch(
            ADMIN_CACHE_KEYS.DASHBOARD_STATS,
            async () => {
                const [organizations, missions, campaigns, volunteerEntries] =
                    await Promise.all([
                        safeCount("organizations"),
                        safeCount("mission_submissions"),
                        safeCount("donation_campaigns"),
                        loadVolunteerUserEntries().catch((err) => {
                            console.warn("[WARN] volunteer stats:", err);
                            return [];
                        }),
                    ]);

                const volunteers = Array.isArray(volunteerEntries)
                    ? volunteerEntries.length
                    : 0;

                return {
                    users: organizations + volunteers,
                    organizations,
                    missions,
                    volunteers,
                    campaigns,
                };
            },
            {
                force: !isAdminCacheFresh(ADMIN_CACHE_KEYS.DASHBOARD_STATS),
                maxAgeMs: ADMIN_FRESH_MS,
            }
        );

        paintDashboardStats(stats);
        console.log("[SUCCESS] Dashboard stats loaded from Firebase:", stats);
    } catch (error) {
        console.error("[ERROR] Error loading dashboard stats:", error);
        setDashboardStatsError();
    }
}

function escapeHtml(text) {
    return String(text ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function isVolunteerUserDoc(data, orgUserIds = null) {
    const role = String(data?.role || "").toLowerCase();
    if (role === "volunteer") return true;
    if (role === "admin" || role === "organization" || role === "org") return false;
    if (orgUserIds && data?.uid && orgUserIds.has(data.uid)) return false;
    return true;
}

async function getOrganizationUserIds() {
    try {
        const orgSnap = await getDocs(collection(db, "organizations"));
        return new Set(orgSnap.docs.map((d) => d.id));
    } catch {
        return new Set();
    }
}

function toTimestampMs(value) {
    if (!value) return null;
    if (typeof value?.toDate === "function") {
        const ms = value.toDate().getTime();
        return Number.isNaN(ms) ? null : ms;
    }
    if (typeof value?.seconds === "number") return value.seconds * 1000;
    if (typeof value?._seconds === "number") return value._seconds * 1000;
    if (typeof value === "number") return value < 1e12 ? value * 1000 : value;
    const d = value instanceof Date ? value : new Date(value);
    const ms = d.getTime();
    return Number.isNaN(ms) ? null : ms;
}

function compareCreatedAtDesc(aVal, bVal, dir = "desc") {
    const aMs = toTimestampMs(aVal);
    const bMs = toTimestampMs(bVal);
    if (aMs == null && bMs == null) return 0;
    if (aMs == null) return 1;
    if (bMs == null) return -1;
    return dir === "asc" ? aMs - bMs : bMs - aMs;
}

function pickEarlierDate(a, b) {
    const aMs = toTimestampMs(a);
    const bMs = toTimestampMs(b);
    if (aMs == null) return b || null;
    if (bMs == null) return a || null;
    return bMs < aMs ? b : a;
}

function resolveVolunteerCreatedAt(data = {}) {
    return (
        data.createdAt ||
        data.created_at ||
        data.registeredAt ||
        data.registered_at ||
        data.joinedAt ||
        data.joined_at ||
        data.dateCreated ||
        data.createdDate ||
        data.timestamp ||
        data.firstActivityAt ||
        data.updatedAt ||
        data.updated_at ||
        data.lastUpdated ||
        null
    );
}

function mergeApplicationVolunteerProfile(map, userId, appData) {
    if (!userId) return;
    const existing = map.get(userId) || {
        name: "",
        email: "",
        phone: "",
        applicationCount: 0,
        firstActivityAt: null,
    };
    const activityDate =
        appData.appliedAt ||
        appData.createdAt ||
        appData.joinedAt ||
        appData.submittedAt ||
        appData.approvedAt ||
        appData.updatedAt ||
        null;
    map.set(userId, {
        ...existing,
        name:
            appData.displayName ||
            appData.name ||
            existing.name,
        email: appData.email || existing.email,
        phone:
            appData.mobileNumber ||
            appData.phone ||
            appData.mobile ||
            existing.phone,
        applicationCount: existing.applicationCount + 1,
        firstActivityAt: pickEarlierDate(existing.firstActivityAt, activityDate),
    });
}

async function discoverVolunteersFromApplications(knownUsersById = null) {
    const profileByUserId = new Map();

    try {
        const cgSnap = await getDocs(collectionGroup(db, "applications"));
        for (const appDoc of cgSnap.docs) {
            const data = appDoc.data();
            const userId =
                data.userId || userIdFromApplicationPath(appDoc.ref.path);
            mergeApplicationVolunteerProfile(profileByUserId, userId, data);
        }
    } catch (err) {
        console.warn("[WARN] collectionGroup(applications) for admin volunteers:", err);
    }

    if (profileByUserId.size === 0) {
        try {
            const usersSnap = await getDocs(collection(db, "users"));
            for (const userDoc of usersSnap.docs) {
                const appsSnap = await getDocs(
                    collection(db, "users", userDoc.id, "applications")
                );
                for (const appDoc of appsSnap.docs) {
                    const data = appDoc.data();
                    const userId =
                        data.userId ||
                        userDoc.id ||
                        userIdFromApplicationPath(appDoc.ref.path);
                    mergeApplicationVolunteerProfile(
                        profileByUserId,
                        userId,
                        data
                    );
                }
            }
        } catch (err) {
            console.warn(
                "[WARN] users/*/applications scan for admin volunteers:",
                err
            );
        }
    }

  if (profileByUserId.size === 0) {
        try {
            const orgSnap = await getDocs(collection(db, "organizations"));
            for (const orgDoc of orgSnap.docs) {
                const missionsSnap = await getDocs(
                    collection(db, "organizations", orgDoc.id, "missions")
                );
                for (const missionDoc of missionsSnap.docs) {
                    const rosterSnap = await getDocs(
                        collection(
                            db,
                            "organizations",
                            orgDoc.id,
                            "missions",
                            missionDoc.id,
                            "volunteers"
                        )
                    );
                    for (const rosterDoc of rosterSnap.docs) {
                        const data = rosterDoc.data();
                        mergeApplicationVolunteerProfile(
                            profileByUserId,
                            data.userId || rosterDoc.id,
                            data
                        );
                    }
                }
            }
        } catch (err) {
            console.warn("[WARN] org mission rosters scan for admin volunteers:", err);
        }
    }

    const entries = await Promise.all(
        [...profileByUserId.entries()].map(async ([userId, profile]) => {
            const known = knownUsersById?.get(userId);
            if (known?.data) {
                return { id: userId, data: { ...known.data, ...profile } };
            }
            let data = { ...profile };
            try {
                const userSnap = await getDoc(doc(db, "users", userId));
                if (userSnap.exists()) {
                    data = { ...userSnap.data(), ...profile };
                }
            } catch {
                /* use application profile only */
            }
            return { id: userId, data };
        })
    );
    return entries;
}

async function loadVolunteerUserEntries() {
    const [orgUserIds, roleSnap] = await Promise.all([
        getOrganizationUserIds(),
        getDocs(
            query(collection(db, "users"), where("role", "==", "volunteer"))
        ).catch((err) => {
            console.warn("[WARN] role=volunteer query:", err);
            return null;
        }),
    ]);

    const entries = [];
    const entriesById = new Map();

    const addEntry = (id, data) => {
        if (!id || orgUserIds.has(id)) return;
        const existing = entriesById.get(id);
        if (existing) {
            if (data?.firstActivityAt) {
                existing.data.firstActivityAt = pickEarlierDate(
                    existing.data.firstActivityAt,
                    data.firstActivityAt
                );
            }
            return;
        }
        if (!isVolunteerUserDoc(data, orgUserIds)) return;
        const entry = { id, data: { ...data } };
        entriesById.set(id, entry);
        entries.push(entry);
    };

    if (roleSnap) {
        roleSnap.docs.forEach((d) => addEntry(d.id, d.data()));
    }

    if (entries.length === 0) {
        try {
            const allUsersSnap = await getDocs(collection(db, "users"));
            allUsersSnap.docs.forEach((d) => addEntry(d.id, d.data()));
            console.log(
                "[INFO] Loaded users collection for volunteers:",
                allUsersSnap.size,
                "raw,",
                entries.length,
                "after filter"
            );
        } catch (err) {
            console.warn("[WARN] all users query:", err);
        }
    }

    const fromApplications = await discoverVolunteersFromApplications(entriesById);
    fromApplications.forEach(({ id, data }) => addEntry(id, data));
    if (fromApplications.length > 0) {
        console.log(
            "[INFO] Merged volunteers from applications:",
            fromApplications.length,
            "total entries:",
            entries.length
        );
    }

    return entries;
}

async function getMissionDurationHoursCached(missionId) {
    if (!missionId) return 0;
    if (missionDurationHoursCache.has(missionId)) {
        return missionDurationHoursCache.get(missionId);
    }

    let hours = 0;
    try {
        const snap = await getDoc(doc(db, "mission_submissions", missionId));
        if (snap.exists()) {
            const mission = snap.data();
            hours =
                Number(mission.durationHours) ||
                computeMissionDurationHours(mission) ||
                0;
        }
    } catch (err) {
        console.warn("[WARN] Could not load mission hours for", missionId, err);
    }

    missionDurationHoursCache.set(missionId, hours);
    return hours;
}

async function countApprovedApplications(userId) {
    try {
        const appsSnap = await getDocs(
            collection(db, "users", userId, "applications")
        );
        return appsSnap.docs.filter((d) => {
            const status = String(d.data().status || "").toLowerCase();
            return status === "approved" || status === "accepted" || status === "completed";
        }).length;
    } catch {
        return 0;
    }
}

async function createVolunteerRow(userId, data, globalStats = null) {
    const name = data.name || data.displayName || data.fullName || "Volunteer";
    const email = data.email || "—";
    const totalPoints = Number(data.totalPoints) || 0;

    const stored = readStoredProfileStats(data);
    const global =
        globalStats || (await computeGlobalVolunteerStats(userId));

    const missionsJoined = Math.max(
        Number(data.missionsCompleted) || 0,
        stored.missionsCompleted,
        global.missionsCompleted,
        Number(data.applicationCount) || 0
    );
    const hoursVolunteered = Math.max(
        Number(data.totalVolunteerHours ?? data.hoursVolunteered) || 0,
        stored.totalHours,
        global.totalHours
    );

    const level =
        data.volunteerLevel ||
        getLevelForPoints(totalPoints).name ||
        "—";
    const badgeCount = Array.isArray(data.badges) ? data.badges.length : 0;

    return {
        id: userId,
        name,
        email,
        missionsJoined,
        hoursVolunteered,
        level,
        badgeCount,
        totalPoints,
        createdAt: resolveVolunteerCreatedAt(data),
        disabled: data.disabled === true,
        accountStatus: String(data.status || data.accountStatus || "").toLowerCase(),
    };
}

function deriveVolunteerStatus(volunteer) {
    if (
        volunteer.disabled ||
        volunteer.accountStatus === "inactive" ||
        volunteer.accountStatus === "disabled"
    ) {
        return "Inactive";
    }
    if (volunteer.missionsJoined >= 5 || volunteer.totalPoints >= 150) {
        return "Top Performer";
    }
    return volunteer.missionsJoined > 0 ? "Active" : "Registered";
}

function getVolunteerStatusBadgeClass(status) {
    switch (status) {
        case "Top Performer":
            return "bg-success";
        case "Active":
            return "bg-primary";
        case "Registered":
            return "bg-secondary";
        case "Inactive":
            return "bg-danger";
        default:
            return "bg-secondary";
    }
}

function renderVolunteersTable(volunteers) {
    const tbody = document.getElementById("volunteersTableBody");
    if (!tbody) return;

    if (!volunteers.length) {
        tbody.innerHTML =
            '<tr><td colspan="8" class="text-center text-muted">No volunteers found</td></tr>';
        return;
    }

    const sortedVolunteers = [...volunteers].sort((a, b) =>
        compareCreatedAtDesc(
            a.createdAt || a.registeredAt || a.joinedAt,
            b.createdAt || b.registeredAt || b.joinedAt,
            adminCreatedAtSortDir.volunteers
        )
    );
    tbody.innerHTML = sortedVolunteers
        .map((volunteer) => {
            const status = deriveVolunteerStatus(volunteer);
            const statusClass = getVolunteerStatusBadgeClass(status);
            const hoursLabel =
                volunteer.hoursVolunteered > 0
                    ? `${volunteer.hoursVolunteered}h`
                    : "0h";

            return `
        <tr data-volunteer-id="${escapeHtml(volunteer.id)}" data-status="${escapeHtml(statusString(status))}">
            <td class="text-nowrap">${renderAdminCreatedAtCell(volunteer.createdAt || volunteer.registeredAt || volunteer.joinedAt)}</td>
            <td>${escapeHtml(volunteer.name)}</td>
            <td>${escapeHtml(volunteer.email)}</td>
            <td>${volunteer.missionsJoined}</td>
            <td>${hoursLabel}</td>
            <td><span class="badge bg-warning text-dark">${escapeHtml(volunteer.level)}</span></td>
            <td><span class="badge ${statusClass}">${escapeHtml(status)}</span></td>
            <td>
                <a class="btn btn-sm btn-admin" href="/admin/volunteers/${encodeURIComponent(volunteer.id)}" title="View volunteer">
                    <i class="ti ti-eye"></i>
                </a>
            </td>
        </tr>`;
        })
        .join("");
}

function statusString(status) {
    return String(status || "").toLowerCase().replace(/\s+/g, "-");
}

let volunteersRefreshInFlight = null;

async function loadVolunteersData({ force = false } = {}) {
    const tbody = document.getElementById("volunteersTableBody");
    if (!tbody) return;

    const cached = readAdminCache(ADMIN_CACHE_KEYS.VOLUNTEERS);
    const hasCachedRows = Array.isArray(cached?.payload);

    // Paint cached rows immediately (even if stale) so the tab opens instantaneously.
    if (hasCachedRows) {
        allAdminVolunteers = cached.payload;
        filterVolunteers();
        if (!force && isAdminCacheFresh(ADMIN_CACHE_KEYS.VOLUNTEERS)) {
            return;
        }
    } else {
        tbody.innerHTML =
            '<tr><td colspan="8" class="text-center text-muted">Loading volunteers…</td></tr>';
    }

    if (volunteersRefreshInFlight) {
        return volunteersRefreshInFlight;
    }

    const EMPTY_STATS = { missionsCompleted: 0, totalHours: 0 };
    const sortVolunteerRows = (rows) =>
        rows.sort((a, b) => {
            const diff = compareCreatedAtDesc(
                a.createdAt || a.registeredAt || a.joinedAt,
                b.createdAt || b.registeredAt || b.joinedAt
            );
            if (diff !== 0) return diff;
            return String(a.name).localeCompare(String(b.name), undefined, {
                sensitivity: "base",
            });
        });

    volunteersRefreshInFlight = (async () => {
        try {
            const [, userEntries] = await Promise.all([
                loadPlatformConfig(),
                loadVolunteerUserEntries(),
            ]);

            // Stage 1: build & paint immediately from user docs + stored stats (no per-user scans).
            const initialRows = sortVolunteerRows(
                await Promise.all(
                    userEntries.map(({ id, data }) =>
                        createVolunteerRow(id, data, EMPTY_STATS)
                    )
                )
            );

            allAdminVolunteers = initialRows;
            if (!hasCachedRows || initialRows.length > 0) {
                writeAdminCache(ADMIN_CACHE_KEYS.VOLUNTEERS, initialRows);
                filterVolunteers();
            }

            // Stage 2: refine mission/hour totals via batch index in the background.
            const userIds = userEntries.map(({ id }) => id);
            const statsIndex = await buildGlobalVolunteerStatsIndex(userIds);
            const refinedRows = sortVolunteerRows(
                await Promise.all(
                    userEntries.map(({ id, data }) =>
                        createVolunteerRow(
                            id,
                            data,
                            statsIndex.get(id) || EMPTY_STATS
                        )
                    )
                )
            );

            allAdminVolunteers = refinedRows;
            writeAdminCache(ADMIN_CACHE_KEYS.VOLUNTEERS, refinedRows);
            filterVolunteers();
            console.log("[SUCCESS] Volunteers loaded:", allAdminVolunteers.length);
        } catch (error) {
            console.error("[ERROR] Error loading volunteers:", error);
            if (!hasCachedRows) {
                tbody.innerHTML =
                    '<tr><td colspan="8" class="text-center text-danger">Failed to load volunteers. Please try again.</td></tr>';
            }
        } finally {
            volunteersRefreshInFlight = null;
        }
    })();

    return volunteersRefreshInFlight;
}

function setupEventListeners() {
    console.log("[INFO] Setting up event listeners...");

    const handleCreatedAtSortToggle = (th) => {
        const key = th.getAttribute("data-created-sort");
        if (!key || !(key in adminCreatedAtSortDir)) return;
        adminCreatedAtSortDir[key] =
            adminCreatedAtSortDir[key] === "desc" ? "asc" : "desc";
        updateDateSortHeader(th, adminCreatedAtSortDir[key]);
        if (key === "organizations") filterOrganizations();
        else if (key === "missions") filterMissions();
        else if (key === "volunteers") filterVolunteers();
        else if (key === "campaigns") filterCampaigns();
        else if (key === "settlements") filterSettlements();
        else if (key === "settlementHistory") {
            const cached = readAdminCache(ADMIN_CACHE_KEYS.SETTLEMENTS)?.payload;
            if (Array.isArray(cached?.history)) {
                renderSettlementHistory(cached.history);
            }
        }
    };

    document.querySelectorAll("[data-created-sort]").forEach((th) => {
        const key = th.getAttribute("data-created-sort");
        if (key && key in adminCreatedAtSortDir) {
            updateDateSortHeader(th, adminCreatedAtSortDir[key]);
        }
    });

    document.addEventListener("click", (e) => {
        const th = e.target.closest("[data-created-sort]");
        if (th) {
            handleCreatedAtSortToggle(th);
            return;
        }
        // Check if clicked element is a nav link with data-tab
        if (e.target.closest('[data-tab]')) {
            e.preventDefault();
            const link = e.target.closest('[data-tab]');
            const tabName = link.getAttribute('data-tab');
            console.log('[INFO] Tab clicked:', tabName);
            showTab(tabName);
        }
    });

    document.addEventListener("keydown", (e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        const th = e.target.closest("[data-created-sort]");
        if (!th) return;
        e.preventDefault();
        handleCreatedAtSortToggle(th);
    });

    // Search functionality with null checks
    const orgSearch = document.getElementById("orgSearch");
    const missionSearch = document.getElementById("missionSearch");
    const volunteerSearch = document.getElementById("volunteerSearch");

    if (orgSearch) {
        orgSearch.addEventListener("input", filterOrganizations);
        console.log("[SUCCESS] Organization search listener added");
    }
    const orgFilter = document.getElementById("orgFilter");
    if (orgFilter) {
        orgFilter.addEventListener("change", filterOrganizations);
    }
    if (missionSearch) {
        missionSearch.addEventListener("input", filterMissions);
        const missionFilter = document.getElementById("missionFilter");
        if (missionFilter) {
            missionFilter.addEventListener("change", filterMissions);
        }
        console.log("[SUCCESS] Mission search listener added");
    }
    const campaignSearch = document.getElementById("campaignSearch");
    const campaignFilter = document.getElementById("campaignFilter");
    if (campaignSearch) {
        campaignSearch.addEventListener("input", filterCampaigns);
    }
    if (campaignFilter) {
        campaignFilter.addEventListener("change", filterCampaigns);
    }
    const settlementSearch = document.getElementById("settlementSearch");
    const settlementFilter = document.getElementById("settlementFilter");
    if (settlementSearch) {
        settlementSearch.addEventListener("input", filterSettlements);
    }
    if (settlementFilter) {
        settlementFilter.addEventListener("change", filterSettlements);
    }
    document
        .getElementById("settlementModalCancel")
        ?.addEventListener("click", closeSettlementModal);
    document
        .getElementById("settlementModalConfirm")
        ?.addEventListener("click", confirmSettlementModal);
    document.getElementById("settlementModal")?.addEventListener("click", (event) => {
        if (event.target?.id === "settlementModal") closeSettlementModal();
    });
    wireAdminSettlementWorkflow({
        onNeedsCampaignReload: () => {
            clearAdminTabLoaded("settlements");
            clearAdminTabLoaded("campaigns");
            void loadSettlementsData({ force: true });
        },
    });

    // Frontend-only Settlements mock pending badge on sidebar link.
    getAdminSettlementStats()
        .then((stats) => {
            const badge = document.getElementById("dashboardSettlementBadge");
            if (!badge) return;
            const n = Number(stats.pendingCount || 0);
            badge.hidden = n <= 0;
            badge.textContent = String(n);
        })
        .catch(() => {});

    if (volunteerSearch) {
        volunteerSearch.addEventListener('input', filterVolunteers);
        console.log("[SUCCESS] Volunteer search listener added");
    }
    const volunteerFilter = document.getElementById("volunteerFilter");
    if (volunteerFilter) {
        volunteerFilter.addEventListener("change", filterVolunteers);
        console.log("[SUCCESS] Volunteer filter listener added");
    }
    
    // Notification form
    const notificationForm = document.getElementById('notificationForm');
    if (notificationForm) {
        notificationForm.addEventListener('submit', sendNotification);
        console.log("[SUCCESS] Notification form listener added");
    }
    
    // Settings forms
    const badgeRulesForm = document.getElementById('badgeRulesForm');
    const leaderboardForm = document.getElementById('leaderboardForm');
    
    if (badgeRulesForm) {
        badgeRulesForm.addEventListener('submit', saveBadgeRules);
        console.log("[SUCCESS] Badge rules form listener added");
    }
    if (leaderboardForm) {
        leaderboardForm.addEventListener('submit', saveLeaderboardSettings);
        console.log("[SUCCESS] Leaderboard form listener added");
    }

    console.log("[SUCCESS] All event listeners set up successfully");
}

function openMissionApproveSuccessModal() {
    const overlay = document.getElementById("missionApproveSuccessModal");
    if (!overlay) return;
    overlay.removeAttribute("hidden");
    overlay.classList.add("is-open");
    document.getElementById("missionApproveSuccessOk")?.focus();
}

function closeMissionApproveSuccessModal() {
    const overlay = document.getElementById("missionApproveSuccessModal");
    if (!overlay) return;
    overlay.setAttribute("hidden", "");
    overlay.classList.remove("is-open");
}

(function initMissionApproveSuccessModal() {
    const overlay = document.getElementById("missionApproveSuccessModal");
    if (!overlay) return;

    const onClose = () => {
        closeMissionApproveSuccessModal();
        if (typeof loadMissionsData === "function") {
            invalidateAdminCache(ADMIN_CACHE_KEYS.MISSIONS);
            clearAdminTabLoaded("missions");
            loadMissionsData({ force: true });
        }
    };

    document.getElementById("missionApproveSuccessOk")?.addEventListener("click", onClose);
    overlay.addEventListener("click", (e) => {
        if (e.target === overlay) onClose();
    });
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && overlay.classList.contains("is-open")) onClose();
    });
})();

function openCampaignApproveSuccessModal() {
    const overlay = document.getElementById("campaignApproveSuccessModal");
    if (!overlay) return;
    overlay.removeAttribute("hidden");
    overlay.classList.add("is-open");
    document.getElementById("campaignApproveSuccessOk")?.focus();
}

function closeCampaignApproveSuccessModal() {
    const overlay = document.getElementById("campaignApproveSuccessModal");
    if (!overlay) return;
    overlay.setAttribute("hidden", "");
    overlay.classList.remove("is-open");
}

(function initCampaignApproveSuccessModal() {
    const overlay = document.getElementById("campaignApproveSuccessModal");
    if (!overlay) return;

    const onClose = () => {
        closeCampaignApproveSuccessModal();
    };

    document.getElementById("campaignApproveSuccessOk")?.addEventListener("click", onClose);
    overlay.addEventListener("click", (e) => {
        if (e.target === overlay) onClose();
    });
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && overlay.classList.contains("is-open")) onClose();
    });
})();
window.approveMission = async function(missionId) {
    try {
        const submissionRef = doc(db, "mission_submissions", missionId);
        const submissionDoc = await getDoc(submissionRef);

        if (!submissionDoc.exists()) {
            await adminAlert("Mission submission not found.", { title: "Not found" });
            return;
        }

        const submissionData = submissionDoc.data();
        const { basePoints: _legacyBase, ...submissionWithoutBase } = submissionData;
        const pointsFields = await computeMissionPointsPayload(submissionWithoutBase);
        const approvedMissionData = {
            ...submissionWithoutBase,
            ...pointsFields,
            status: "Open",
            workflowStatus: "approved",
            approvedAt: serverTimestamp(),
            approvedBy: auth.currentUser.email,
        };

        // Publish to the organization mission (canonical live path).
        if (!submissionData.orgId) {
            await adminAlert("Mission is missing an organization id.", {
                title: "Missing data",
            });
            return;
        }
        await setDoc(
            doc(db, "organizations", submissionData.orgId, "missions", missionId),
            approvedMissionData
        );

        // Mark submission as approved
        await updateDoc(submissionRef, {
            ...pointsFields,
            basePoints: deleteField(),
            workflowStatus: "approved",
            status: "Open",
            approvedAt: serverTimestamp(),
            approvedBy: auth.currentUser.email,
        });

        openMissionApproveSuccessModal();
        invalidateAdminCache(ADMIN_CACHE_KEYS.MISSIONS);
        invalidateAdminCache(ADMIN_CACHE_KEYS.DASHBOARD_STATS);
        clearAdminTabLoaded("missions");
        clearAdminTabLoaded("dashboard");
        loadMissionsData({ force: true });
    } catch (error) {
        console.error("Error approving mission:", error);
        await adminAlert("Error approving mission. Please try again.", {
            title: "Approve failed",
        });
    }
};

let pendingRejectMissionId = null;

function openMissionRejectModal(missionId) {
    pendingRejectMissionId = missionId;
    const overlay = document.getElementById("missionRejectModal");
    const textarea = document.getElementById("missionRejectReasonInput");
    const err = document.getElementById("missionRejectReasonError");
    if (!overlay || !textarea) return;
    textarea.value = "";
    if (err) err.textContent = "";
    overlay.removeAttribute("hidden");
    overlay.classList.add("is-open");
    textarea.focus();
}

function closeMissionRejectModal() {
    const overlay = document.getElementById("missionRejectModal");
    if (!overlay) return;
    overlay.setAttribute("hidden", "");
    overlay.classList.remove("is-open");
    pendingRejectMissionId = null;
}

async function performMissionRejection(missionId, reason) {
    try {
        const submissionRef = doc(db, "mission_submissions", missionId);
        const submissionSnap = await getDoc(submissionRef);

        if (!submissionSnap.exists()) {
            await adminAlert("Mission submission not found.", { title: "Not found" });
            return;
        }

        const submissionData = submissionSnap.data();
        const rejectionUpdate = {
            status: "rejected",
            workflowStatus: "rejected",
            rejectedAt: serverTimestamp(),
            rejectedBy: auth.currentUser.email,
            rejectionReason: reason,
        };

        await updateDoc(submissionRef, rejectionUpdate);

        if (submissionData.orgId) {
            await updateDoc(
                doc(db, "organizations", submissionData.orgId, "missions", missionId),
                rejectionUpdate
            );

            const historyRef = doc(
                db,
                "organizations",
                submissionData.orgId,
                "history",
                missionId
            );
            await setDoc(historyRef, {
                ...submissionData,
                ...rejectionUpdate,
                status: "rejected",
                movedToHistoryAt: new Date(),
            });

            await deleteDoc(
                doc(db, "organizations", submissionData.orgId, "missions", missionId)
            );
        }

        await adminAlert("Mission rejected.", { title: "Rejected" });
        invalidateAdminCache(ADMIN_CACHE_KEYS.MISSIONS);
        invalidateAdminCache(ADMIN_CACHE_KEYS.DASHBOARD_STATS);
        clearAdminTabLoaded("missions");
        clearAdminTabLoaded("dashboard");
        loadMissionsData({ force: true });
    } catch (error) {
        console.error("Error rejecting mission:", error);
        await adminAlert("Error rejecting mission. Please try again.", {
            title: "Reject failed",
        });
    }
}

(function initOrgRejectModal() {
    const overlay = document.getElementById("orgRejectModal");
    if (!overlay) return;

    document.getElementById("orgRejectCancel")?.addEventListener("click", closeOrgRejectModal);
    document.getElementById("orgRejectConfirm")?.addEventListener("click", async () => {
        const textarea = document.getElementById("orgRejectReasonInput");
        const err = document.getElementById("orgRejectReasonError");
        if (err) err.textContent = "";
        const orgId = pendingRejectOrgId;
        const mode = pendingOrgActionMode;
        if (!orgId) return;
        const reason = (textarea?.value || "").trim();
        closeOrgRejectModal();
        try {
            await performOrgRejection(orgId, reason, mode);
        } catch (e) {
            console.error(e);
            await adminAlert(
                mode === "deactivate"
                    ? "Could not deactivate organization. Please try again."
                    : "Could not reject organization. Please try again.",
                {
                    title:
                        mode === "deactivate"
                            ? "Deactivate failed"
                            : "Reject failed",
                }
            );
        }
    });

    overlay.addEventListener("click", (e) => {
        if (e.target === overlay) closeOrgRejectModal();
    });
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && overlay.classList.contains("is-open")) {
            closeOrgRejectModal();
        }
    });
})();

(function initMissionRejectModal() {
    const overlay = document.getElementById("missionRejectModal");
    if (!overlay) return;

    document.getElementById("missionRejectCancel")?.addEventListener("click", closeMissionRejectModal);
    document.getElementById("missionRejectConfirm")?.addEventListener("click", async () => {
        const textarea = document.getElementById("missionRejectReasonInput");
        const err = document.getElementById("missionRejectReasonError");
        const trimmed = (textarea?.value || "").trim();
        if (!trimmed) {
            if (err) err.textContent = "A rejection reason is required.";
            textarea?.focus();
            return;
        }
        if (err) err.textContent = "";
        const missionId = pendingRejectMissionId;
        if (!missionId) return;
        closeMissionRejectModal();
        await performMissionRejection(missionId, trimmed);
    });

    overlay.addEventListener("click", (e) => {
        if (e.target === overlay) closeMissionRejectModal();
    });
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && overlay.classList.contains("is-open")) {
            closeMissionRejectModal();
        }
    });
})();


window.rejectMission = function (missionId) {
    openMissionRejectModal(missionId);
};

// Test function to debug button clicking
window.testButton = async function(missionId) {
    console.log("[SUCCESS] Test button clicked for mission:", missionId);
    await adminAlert(`Test button works! Mission ID: ${missionId}`, {
        title: "Test",
    });
};


async function sendNotification(e) {
    e.preventDefault();
    
    const type = document.getElementById('notificationType').value;
    const title = document.getElementById('notificationTitle').value;
    const message = document.getElementById('notificationMessage').value;
    
    await adminAlert(
        `Notification sent!\nType: ${type}\nTitle: ${title}\nMessage: ${message}`,
        { title: "Notification sent" }
    );
    
    // Reset form
    document.getElementById('notificationForm').reset();
}

async function saveBadgeRules(e) {
    e.preventDefault();
    
    const badgeName = document.getElementById('badgeName').value;
    const requiredMissions = document.getElementById('requiredMissions').value;
    const requiredHours = document.getElementById('requiredHours').value;
    
    await adminAlert(
        `Badge rule saved!\nBadge: ${badgeName}\nRequired Missions: ${requiredMissions}\nRequired Hours: ${requiredHours}`,
        { title: "Badge rule saved" }
    );
    
    // Reset form
    document.getElementById('badgeRulesForm').reset();
}

async function saveLeaderboardSettings(e) {
    e.preventDefault();
    
    const scoringSystem = document.getElementById('scoringSystem').value;
    const updateFrequency = document.getElementById('updateFrequency').value;
    
    await adminAlert(
        `Leaderboard settings saved!\nScoring: ${scoringSystem}\nUpdate: ${updateFrequency}`,
        { title: "Settings saved" }
    );
}

async function loadCampaignsData({ force = false } = {}) {
    try {
        if (
            !force &&
            isAdminCacheFresh(ADMIN_CACHE_KEYS.CAMPAIGNS) &&
            Array.isArray(readAdminCache(ADMIN_CACHE_KEYS.CAMPAIGNS)?.payload)
        ) {
            allAdminCampaigns = readAdminCache(ADMIN_CACHE_KEYS.CAMPAIGNS).payload;
            renderCampaignsTable(allAdminCampaigns);
            return;
        }

        const list = await adminCachedFetch(
            ADMIN_CACHE_KEYS.CAMPAIGNS,
            async () => {
                let snap;
                try {
                    snap = await getDocs(
                        query(
                            collection(db, "donation_campaigns"),
                            orderBy("updatedAt", "desc"),
                            limit(100)
                        )
                    );
                } catch {
                    snap = await getDocs(
                        query(collection(db, "donation_campaigns"), limit(100))
                    );
                }
                const campaigns = snap.docs
                    .map((d) => ({
                        id: d.id,
                        ...d.data(),
                    }))
                    .filter(
                        (c) =>
                            String(c.status || "").toLowerCase() !==
                            CAMPAIGN_STATUS.DRAFT
                    );
                campaigns.sort((a, b) =>
                    compareCreatedAtDesc(
                        a.createdAt || a.submittedAt || a.publishedAt,
                        b.createdAt || b.submittedAt || b.publishedAt
                    )
                );
                return campaigns;
            },
            { force, maxAgeMs: ADMIN_FRESH_MS }
        );

        allAdminCampaigns = Array.isArray(list) ? list : [];
        renderCampaignsTable(allAdminCampaigns);
    } catch (error) {
        console.error("Error loading campaigns:", error);
        const tbody = document.getElementById("campaignsTableBody");
        if (tbody) {
            tbody.innerHTML =
                '<tr><td colspan="9" class="text-center text-danger">Error loading campaigns</td></tr>';
        }
    }
}

function renderCampaignsTable(list) {
    const tbody = document.getElementById("campaignsTableBody");
    if (!tbody) return;
    if (!list.length) {
        tbody.innerHTML =
            '<tr><td colspan="9" class="text-center">No campaigns found</td></tr>';
        return;
    }

    const sortedCampaigns = [...list]
        .filter(
            (c) =>
                String(c.status || "").toLowerCase() !== CAMPAIGN_STATUS.DRAFT
        )
        .sort((a, b) =>
            compareCreatedAtDesc(
                a.createdAt || a.submittedAt || a.publishedAt,
                b.createdAt || b.submittedAt || b.publishedAt,
                adminCreatedAtSortDir.campaigns
            )
        );
    if (!sortedCampaigns.length) {
        tbody.innerHTML =
            '<tr><td colspan="9" class="text-center">No campaigns found</td></tr>';
        return;
    }
    tbody.innerHTML = sortedCampaigns
        .map((c) => {
            const status = String(c.status || "draft");
            const viewBtn = `<a class="btn btn-sm btn-outline-primary me-1" href="/admin/campaigns/${encodeURIComponent(c.id)}" title="View Campaign">View</a>`;
            const approveBtn =
                status === CAMPAIGN_STATUS.PENDING
                    ? `<button type="button" class="btn btn-sm btn-success me-1" onclick="approveCampaign('${c.id}')"><i class="ti ti-check"></i> Approve</button>`
                    : "";
            const rejectBtn =
                status === CAMPAIGN_STATUS.PENDING
                    ? `<button type="button" class="btn btn-sm btn-outline-danger me-1" onclick="rejectCampaign('${c.id}')"><i class="ti ti-x"></i> Reject</button>`
                    : "";
            return `<tr>
        <td class="text-nowrap">${renderAdminCreatedAtCell(c.createdAt || c.submittedAt || c.publishedAt)}</td>
        <td>
          <strong>${escapeHtml(c.title || "Untitled")}</strong>
          <div class="small text-muted">${escapeHtml(c.category || "")} · ${escapeHtml(donationModeLabel(resolveDonationMode(c)))}</div>
        </td>
        <td>${escapeHtml(c.orgName || c.orgId || "—")}</td>
        <td>${
            campaignAcceptsMoney(c)
                ? escapeHtml(formatCentavos(c.targetAmountCentavos))
                : "—"
        }${
            campaignAcceptsGoods(c)
                ? `<div class="small text-muted">${escapeHtml(formatInKindSummary(c.inKindItems))}</div>`
                : ""
        }</td>
        <td>${
            campaignAcceptsMoney(c)
                ? escapeHtml(formatCentavos(c.raisedAmountCentavos))
                : "—"
        }</td>
        <td class="text-nowrap">${escapeHtml(c.startDate || "—")}</td>
        <td class="text-nowrap">${escapeHtml(c.endDate || "—")}</td>
        <td><span class="badge ${status === "published" ? "bg-success" : status === "pending_approval" ? "bg-warning text-dark" : status === "rejected" ? "bg-danger" : "bg-secondary"}">${escapeHtml(campaignStatusLabel(status))}</span></td>
        <td class="text-nowrap">${viewBtn}${approveBtn}${rejectBtn}</td>
      </tr>`;
        })
        .join("");
}

function closeAdminCampaignModal() {
    const modal = document.getElementById("adminCampaignDetailsModal");
    const backdrop = document.getElementById("adminCampaignDetailsBackdrop");
    if (modal) modal.hidden = true;
    if (backdrop) backdrop.hidden = true;
}

window.closeAdminCampaignModal = closeAdminCampaignModal;

window.viewCampaign = async function (campaignId) {
    const c = allAdminCampaigns.find((item) => item.id === campaignId);
    if (!c) {
        await adminAlert("Campaign details not found.", { title: "Not found" });
        return;
    }

    const modal = document.getElementById("adminCampaignDetailsModal");
    const backdrop = document.getElementById("adminCampaignDetailsBackdrop");
    const titleEl = document.getElementById("adminCampaignModalTitle");
    const bodyEl = document.getElementById("adminCampaignModalBody");
    const footerEl = document.getElementById("adminCampaignModalFooter");
    if (!modal || !bodyEl) return;

    const status = String(c.status || "draft");
    const statusBadgeClass =
        status === "published"
            ? "bg-success"
            : status === "pending_approval"
              ? "bg-warning text-dark"
              : status === "rejected"
                ? "bg-danger"
                : "bg-secondary";

    if (titleEl) titleEl.textContent = c.title || "Campaign Details";

    const coverHtml = c.coverImageUrl
        ? `<div class="mb-3"><img src="${escapeHtml(c.coverImageUrl)}" alt="Campaign cover" style="width:100%;max-height:200px;object-fit:cover;border-radius:10px;border:1px solid #e5e7eb;"></div>`
        : "";

    const moneyHtml = campaignAcceptsMoney(c)
        ? `<div class="mb-2"><strong>Target amount:</strong> ${escapeHtml(formatCentavos(c.targetAmountCentavos))} &nbsp;|&nbsp; <strong>Raised:</strong> ${escapeHtml(formatCentavos(c.raisedAmountCentavos))}</div>`
        : "";

    const goodsHtml = campaignAcceptsGoods(c)
        ? `<div class="mb-2">
            <strong>Needed goods:</strong> ${escapeHtml(formatInKindSummary(c.inKindItems) || "—")}
            ${c.goodsPersonInCharge ? `<div class="mt-1"><strong>Person in charge:</strong> ${escapeHtml(c.goodsPersonInCharge)}</div>` : ""}
            ${c.goodsDropoffLocation ? `<div class="mt-1"><strong>Drop-off location:</strong> ${escapeHtml(c.goodsDropoffLocation)}</div>` : ""}
            ${c.goodsContactNumber ? `<div class="mt-1"><strong>Number to call:</strong> ${escapeHtml(c.goodsContactNumber)}</div>` : ""}
           </div>`
        : "";

    const rejectionHtml =
        status === "rejected" && c.rejectionReason
            ? `<div class="alert alert-danger py-2 px-3 mt-2 mb-0 small"><strong>Rejection reason:</strong> ${escapeHtml(c.rejectionReason)}</div>`
            : "";

    bodyEl.innerHTML = `
      ${coverHtml}
      <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
        <span class="badge ${statusBadgeClass}">${escapeHtml(campaignStatusLabel(status))}</span>
        <span class="badge bg-light text-dark border">${escapeHtml(c.category || "Uncategorized")}</span>
        <span class="badge bg-light text-dark border">${escapeHtml(donationModeLabel(resolveDonationMode(c)))}</span>
      </div>
      <div class="mb-2"><strong>Organization:</strong> ${escapeHtml(c.orgName || c.orgId || "—")}</div>
      <div class="mb-2"><strong>Schedule:</strong> ${escapeHtml(c.startDate || "—")} → ${escapeHtml(c.endDate || "—")}</div>
      ${c.relatedMissionName ? `<div class="mb-2"><strong>Related mission:</strong> ${escapeHtml(c.relatedMissionName)}</div>` : ""}
      ${moneyHtml}
      ${goodsHtml}
      <div class="mt-3">
        <strong>Description:</strong>
        <p class="mb-0 mt-1 text-muted" style="white-space:pre-wrap;">${escapeHtml(c.description || "No description provided.")}</p>
      </div>
      ${rejectionHtml}
    `;

    if (footerEl) {
        const pendingActions =
            status === CAMPAIGN_STATUS.PENDING
                ? `<button type="button" class="btn btn-sm btn-success me-2" onclick="closeAdminCampaignModal(); approveCampaign('${c.id}')"><i class="ti ti-check"></i> Approve</button>
                   <button type="button" class="btn btn-sm btn-outline-danger me-2" onclick="closeAdminCampaignModal(); rejectCampaign('${c.id}')"><i class="ti ti-x"></i> Reject</button>`
                : "";
        footerEl.innerHTML = `${pendingActions}<button type="button" class="org-details-modal__close-btn" onclick="closeAdminCampaignModal()">Close</button>`;
    }

    if (backdrop) backdrop.hidden = false;
    modal.hidden = false;
};

function filterCampaigns() {
    const q = (document.getElementById("campaignSearch")?.value || "")
        .toLowerCase()
        .trim();
    const filterType = document.getElementById("campaignFilter")?.value || "all";
    let filtered = allAdminCampaigns.slice();
    if (filterType !== "all") {
        filtered = filtered.filter((c) => String(c.status || "") === filterType);
    }
    if (q) {
        filtered = filtered.filter((c) =>
            [c.title, c.category, c.orgName, c.orgId]
                .filter(Boolean)
                .join(" ")
                .toLowerCase()
                .includes(q)
        );
    }
    renderCampaignsTable(filtered);
}

window.approveCampaign = async function (campaignId) {
    if (!campaignId) return;
    try {
        await updateDoc(doc(db, "donation_campaigns", campaignId), {
            status: CAMPAIGN_STATUS.PUBLISHED,
            publishedAt: serverTimestamp(),
            rejectionReason: "",
            updatedAt: serverTimestamp(),
        });
        invalidateAdminCache(ADMIN_CACHE_KEYS.CAMPAIGNS);
        clearAdminTabLoaded("campaigns");
        await loadCampaignsData({ force: true });
        openCampaignApproveSuccessModal();
    } catch (error) {
        console.error(error);
        await adminAlert("Could not approve campaign.", { title: "Approve failed" });
    }
};

window.rejectCampaign = async function (campaignId) {
    if (!campaignId) return;
    const reason = await adminPrompt("Rejection reason (optional):", {
        title: "Reject campaign",
        confirmLabel: "Reject",
        required: false,
        danger: true,
        placeholder: "Optional reason…",
    });
    if (reason == null) return;
    try {
        await updateDoc(doc(db, "donation_campaigns", campaignId), {
            status: CAMPAIGN_STATUS.REJECTED,
            rejectedAt: serverTimestamp(),
            rejectionReason: reason.trim(),
            updatedAt: serverTimestamp(),
        });
        invalidateAdminCache(ADMIN_CACHE_KEYS.CAMPAIGNS);
        clearAdminTabLoaded("campaigns");
        await loadCampaignsData({ force: true });
    } catch (error) {
        console.error(error);
        await adminAlert("Could not reject campaign.", { title: "Reject failed" });
    }
};

function campaignRaisedCentavos(campaign) {
    return Math.max(0, Math.floor(Number(campaign?.raisedAmountCentavos) || 0));
}

function campaignSettledCentavos(campaign) {
    return Math.max(0, Math.floor(Number(campaign?.settledAmountCentavos) || 0));
}

function campaignOutstandingCentavos(campaign, settlements = allSettlementHistory) {
    return availableCentavosForCampaign(campaign, settlements);
}

function settlementWhenLabel(value) {
    if (!value) return "—";
    try {
        const date =
            typeof value?.toDate === "function"
                ? value.toDate()
                : value instanceof Date
                  ? value
                  : new Date(value);
        if (Number.isNaN(date.getTime())) return "—";
        return date.toLocaleString("en-PH", {
            month: "short",
            day: "numeric",
            year: "numeric",
            hour: "numeric",
            minute: "2-digit",
        });
    } catch {
        return "—";
    }
}

function settlementMethodLabel(method) {
    switch (String(method || "").toLowerCase()) {
        case "bank":
            return "Bank transfer";
        case "gcash":
            return "GCash";
        case "maya":
            return "Maya";
        case "cash":
            return "Cash";
        default:
            return "Other";
    }
}

function paintSettlementTotals(list) {
    let raised = 0;
    let settled = 0;
    let available = 0;
    list.forEach((c) => {
        raised += campaignRaisedCentavos(c);
        settled += Math.min(campaignSettledCentavos(c), campaignRaisedCentavos(c));
        available += availableCentavosForCampaign(c, allSettlementHistory);
    });
    const set = (id, cents) => {
        const el = document.getElementById(id);
        if (el) el.textContent = formatCentavos(cents);
    };
    set("settlementRaisedTotal", raised);
    set("settlementSettledTotal", settled);
    set("settlementOutstandingTotal", available);
}

async function loadSettlementsData({ force = false } = {}) {
    try {
        if (
            !force &&
            isAdminCacheFresh(ADMIN_CACHE_KEYS.SETTLEMENTS) &&
            Array.isArray(readAdminCache(ADMIN_CACHE_KEYS.SETTLEMENTS)?.payload?.campaigns)
        ) {
            const cached = readAdminCache(ADMIN_CACHE_KEYS.SETTLEMENTS).payload;
            allSettlementCampaigns = cached.campaigns || [];
            allSettlementHistory = cached.history || [];
            paintSettlementTotals(allSettlementCampaigns);
            filterSettlements();
            renderSettlementHistory(
                allSettlementHistory.filter(
                    (row) => String(row.status || "completed") === "completed"
                )
            );
            await refreshAdminSettlementWorkflow({
                campaigns: allSettlementCampaigns,
            });
            return;
        }

        const payload = await adminCachedFetch(
            ADMIN_CACHE_KEYS.SETTLEMENTS,
            async () => {
                let campaignSnap;
                try {
                    campaignSnap = await getDocs(
                        query(
                            collection(db, "donation_campaigns"),
                            orderBy("updatedAt", "desc"),
                            limit(200)
                        )
                    );
                } catch {
                    campaignSnap = await getDocs(
                        query(collection(db, "donation_campaigns"), limit(200))
                    );
                }

                const campaigns = campaignSnap.docs
                    .map((d) => ({ id: d.id, ...d.data() }))
                    .filter(
                        (c) =>
                            campaignAcceptsMoney(c) &&
                            campaignRaisedCentavos(c) > 0
                    );

                let history = [];
                try {
                    const historySnap = await getDocs(
                        query(
                            collection(db, "donation_settlements"),
                            orderBy("settledAt", "desc"),
                            limit(50)
                        )
                    );
                    history = historySnap.docs.map((d) => ({
                        id: d.id,
                        ...d.data(),
                    }));
                } catch (historyErr) {
                    console.warn(
                        "[WARN] donation_settlements history unavailable:",
                        historyErr
                    );
                    try {
                        const fallbackSnap = await getDocs(
                            query(collection(db, "donation_settlements"), limit(50))
                        );
                        history = fallbackSnap.docs
                            .map((d) => ({ id: d.id, ...d.data() }))
                            .sort((a, b) =>
                                compareCreatedAtDesc(
                                    a.settledAt || a.createdAt,
                                    b.settledAt || b.createdAt
                                )
                            );
                    } catch (fallbackErr) {
                        console.warn(
                            "[WARN] donation_settlements fallback failed:",
                            fallbackErr
                        );
                        history = [];
                    }
                }

                return { campaigns, history };
            },
            { force, maxAgeMs: ADMIN_FRESH_MS }
        );

        allSettlementCampaigns = Array.isArray(payload?.campaigns)
            ? payload.campaigns
            : [];
        allSettlementHistory = Array.isArray(payload?.history)
            ? payload.history
            : [];
        paintSettlementTotals(allSettlementCampaigns);
        filterSettlements();
        renderSettlementHistory(
            allSettlementHistory.filter(
                (row) => String(row.status || "completed") === "completed"
            )
        );
        await refreshAdminSettlementWorkflow({
            campaigns: allSettlementCampaigns,
        });
    } catch (error) {
        console.error("Error loading settlements:", error);
        const tbody = document.getElementById("settlementsTableBody");
        if (tbody) {
            tbody.innerHTML =
                '<tr><td colspan="6" class="text-center text-danger">Error loading settlements</td></tr>';
        }
    }
}

function renderSettlementsTable(list) {
    const tbody = document.getElementById("settlementsTableBody");
    if (!tbody) return;
    if (!list.length) {
        tbody.innerHTML =
            '<tr><td colspan="7" class="text-center">No campaigns match this filter</td></tr>';
        return;
    }

    tbody.innerHTML = list
        .map((c) => {
            const raised = campaignRaisedCentavos(c);
            const settled = Math.min(campaignSettledCentavos(c), raised);
            const available = availableCentavosForCampaign(c, allSettlementHistory);
            const settleBtn =
                available > 0
                    ? `<button type="button" class="btn btn-sm btn-outline-success" onclick="openSettlementModal('${c.id}')"><i class="ti ti-cash"></i> Record direct</button>`
                    : `<span class="badge bg-success">No available balance</span>`;
            return `<tr>
        <td class="text-nowrap">${renderAdminCreatedAtCell(c.createdAt || c.publishedAt || c.updatedAt)}</td>
        <td>
          <strong>${escapeHtml(c.title || "Untitled")}</strong>
          <div class="small text-muted">${escapeHtml(c.status || "")}</div>
        </td>
        <td>${escapeHtml(c.orgName || c.orgId || "—")}</td>
        <td>${escapeHtml(formatCentavos(raised))}</td>
        <td>${escapeHtml(formatCentavos(settled))}</td>
        <td><strong>${escapeHtml(formatCentavos(available))}</strong></td>
        <td class="text-nowrap">${settleBtn}</td>
      </tr>`;
        })
        .join("");
}

function filterSettlements() {
    const q = (document.getElementById("settlementSearch")?.value || "")
        .toLowerCase()
        .trim();
    const filterType =
        document.getElementById("settlementFilter")?.value || "outstanding";
    let filtered = allSettlementCampaigns.slice();

    if (filterType === "outstanding") {
        filtered = filtered.filter((c) => campaignOutstandingCentavos(c) > 0);
    } else if (filterType === "settled") {
        filtered = filtered.filter(
            (c) =>
                campaignRaisedCentavos(c) > 0 &&
                campaignOutstandingCentavos(c) <= 0
        );
    }

    if (q) {
        filtered = filtered.filter((c) =>
            [c.title, c.orgName, c.orgId]
                .filter(Boolean)
                .join(" ")
                .toLowerCase()
                .includes(q)
        );
    }

    filtered.sort((a, b) =>
        compareCreatedAtDesc(
            a.createdAt || a.publishedAt || a.updatedAt,
            b.createdAt || b.publishedAt || b.updatedAt,
            adminCreatedAtSortDir.settlements
        )
    );
    renderSettlementsTable(filtered);
}

function renderSettlementHistory(list) {
    const tbody = document.getElementById("settlementHistoryBody");
    if (!tbody) return;
    if (!list.length) {
        tbody.innerHTML =
            '<tr><td colspan="7" class="text-center">No settlements recorded yet</td></tr>';
        return;
    }

    const sortedHistory = [...list].sort((a, b) =>
        compareCreatedAtDesc(
            a.settledAt || a.createdAt,
            b.settledAt || b.createdAt,
            adminCreatedAtSortDir.settlementHistory
        )
    );

    tbody.innerHTML = sortedHistory
        .map((row) => {
            return `<tr>
        <td class="text-nowrap">${renderAdminCreatedAtCell(row.settledAt || row.createdAt)}</td>
        <td>${escapeHtml(row.campaignTitle || row.campaignId || "—")}</td>
        <td>${escapeHtml(row.orgName || row.orgId || "—")}</td>
        <td>${escapeHtml(formatCentavos(row.amountCentavos))}</td>
        <td>${escapeHtml(settlementMethodLabel(row.method))}</td>
        <td>${escapeHtml(row.reference || "—")}</td>
        <td>${escapeHtml(row.settledByEmail || row.settledBy || "—")}</td>
      </tr>`;
        })
        .join("");
}

function closeSettlementModal() {
    const modal = document.getElementById("settlementModal");
    if (modal) modal.hidden = true;
    settlementModalCampaign = null;
    const err = document.getElementById("settlementModalError");
    if (err) err.textContent = "";
}

window.openSettlementModal = async function (campaignId) {
    const campaign = allSettlementCampaigns.find((c) => c.id === campaignId);
    if (!campaign) {
        await adminAlert("Campaign not found in settlements list.", {
            title: "Not found",
        });
        return;
    }
    const outstanding = campaignOutstandingCentavos(campaign);
    if (outstanding <= 0) {
        await adminAlert("This campaign has no outstanding balance.", {
            title: "Nothing to settle",
        });
        return;
    }

    settlementModalCampaign = campaign;
    const modal = document.getElementById("settlementModal");
    const help = document.getElementById("settlementModalHelp");
    const amountInput = document.getElementById("settlementAmountPesos");
    const method = document.getElementById("settlementMethod");
    const reference = document.getElementById("settlementReference");
    const notes = document.getElementById("settlementNotes");
    const err = document.getElementById("settlementModalError");
    const hiddenId = document.getElementById("settlementCampaignId");

    if (hiddenId) hiddenId.value = campaign.id;
    if (help) {
        help.textContent = `Pay out to ${campaign.orgName || "organization"} for “${campaign.title || "campaign"}”. Outstanding: ${formatCentavos(outstanding)}.`;
    }
    if (amountInput) {
        amountInput.value = (outstanding / 100).toFixed(2);
        amountInput.max = (outstanding / 100).toFixed(2);
    }
    if (method) method.value = "bank";
    if (reference) reference.value = "";
    if (notes) notes.value = "";
    if (err) err.textContent = "";
    if (modal) modal.hidden = false;
    amountInput?.focus();
};

async function confirmSettlementModal() {
    const campaign = settlementModalCampaign;
    const err = document.getElementById("settlementModalError");
    const confirmBtn = document.getElementById("settlementModalConfirm");
    if (!campaign) return;

    const outstanding = campaignOutstandingCentavos(campaign);
    const pesos = Number(document.getElementById("settlementAmountPesos")?.value || 0);
    const amountCentavos = Math.round(pesos * 100);
    const method = String(
        document.getElementById("settlementMethod")?.value || "other"
    ).trim();
    const reference = String(
        document.getElementById("settlementReference")?.value || ""
    ).trim();
    const notes = String(
        document.getElementById("settlementNotes")?.value || ""
    ).trim();

    if (!Number.isFinite(pesos) || amountCentavos < 100) {
        if (err) err.textContent = "Enter an amount of at least ₱1.00.";
        return;
    }
    if (amountCentavos > outstanding) {
        if (err) {
            err.textContent = `Amount cannot exceed outstanding ${formatCentavos(outstanding)}.`;
        }
        return;
    }

    if (confirmBtn) confirmBtn.disabled = true;
    if (err) err.textContent = "";

    try {
        const adminUser = auth.currentUser;
        const nextSettled = campaignSettledCentavos(campaign) + amountCentavos;
        await addDoc(collection(db, "donation_settlements"), {
            orgId: String(campaign.orgId || ""),
            orgName: String(campaign.orgName || ""),
            campaignId: String(campaign.id || ""),
            campaignTitle: String(campaign.title || ""),
            amountCentavos,
            currency: "PHP",
            method,
            reference,
            notes,
            status: "completed",
            settledAt: serverTimestamp(),
            settledBy: adminUser?.uid || "",
            settledByEmail: adminUser?.email || "",
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
        });

        await updateDoc(doc(db, "donation_campaigns", campaign.id), {
            settledAmountCentavos: nextSettled,
            lastSettledAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
        });

        invalidateAdminCache(ADMIN_CACHE_KEYS.SETTLEMENTS);
        invalidateAdminCache(ADMIN_CACHE_KEYS.CAMPAIGNS);
        clearAdminTabLoaded("settlements");
        clearAdminTabLoaded("campaigns");
        closeSettlementModal();
        await loadSettlementsData({ force: true });
        await adminAlert("Settlement recorded.", { title: "Success" });
    } catch (error) {
        console.error(error);
        if (err) {
            err.textContent =
                error?.message ||
                "Could not save settlement. Check Firestore rules for donation_settlements.";
        } else {
            await adminAlert("Could not save settlement.", { title: "Save failed" });
        }
    } finally {
        if (confirmBtn) confirmBtn.disabled = false;
    }
}

// Filter functions
function filterOrganizations() {
    const q = (document.getElementById("orgSearch")?.value || "").toLowerCase().trim();
    const filterType = document.getElementById("orgFilter")?.value || "all";

    let filtered = allAdminOrganizations.slice();

    if (filterType === "pending") {
        filtered = filtered.filter(
            (org) => getOrgVerificationKey(org) === "pending"
        );
    } else if (filterType === "verified") {
        filtered = filtered.filter(
            (org) => getOrgVerificationKey(org) === "verified"
        );
    } else if (filterType === "rejected") {
        filtered = filtered.filter(
            (org) => getOrgVerificationKey(org) === "rejected"
        );
    } else if (filterType === "deactivated") {
        filtered = filtered.filter(
            (org) => getOrgVerificationKey(org) === "deactivated"
        );
    }

    if (q) {
        filtered = filtered.filter((org) => {
            const haystack = [
                org.name,
                org.orgName,
                org.email,
                org.phone,
                org.address,
                org.city,
                org.state,
                org.country,
            ]
                .filter(Boolean)
                .join(" ")
                .toLowerCase();
            return haystack.includes(q);
        });
    }

    renderOrganizationsTable(filtered);
}

function filterMissions() {
    filterAdminMissionsTable();
}

function filterVolunteers() {
    const searchTerm = (
        document.getElementById("volunteerSearch")?.value || ""
    )
        .toLowerCase()
        .trim();
    const filterType = document.getElementById("volunteerFilter")?.value || "all";

    let filtered = allAdminVolunteers.slice();

    if (filterType === "active") {
        filtered = filtered.filter((v) => {
            const status = deriveVolunteerStatus(v);
            return status === "Active" || status === "Top Performer";
        });
    } else if (filterType === "inactive") {
        filtered = filtered.filter(
            (v) => deriveVolunteerStatus(v) === "Inactive"
        );
    } else if (filterType === "top") {
        filtered = filtered.filter(
            (v) => deriveVolunteerStatus(v) === "Top Performer"
        );
    }

    if (searchTerm) {
        filtered = filtered.filter((v) => {
            const haystack = `${v.name} ${v.email} ${v.level}`.toLowerCase();
            return haystack.includes(searchTerm);
        });
    }

    renderVolunteersTable(filtered);
}

function getStatusBadgeClass(status) {
    const normalized = String(status || "").trim().toLowerCase();
    switch (normalized) {
        case "open":
        case "approved":
        case "published":
            return "bg-success";
        case "pending":
        case "pending_approval":
        case "submitted":
            return "bg-warning text-dark";
        case "rejected":
        case "cancelled":
        case "canceled":
            return "bg-danger";
        case "active":
        case "ongoing":
        case "in progress":
        case "in_progress":
        case "upcoming":
        case "scheduled":
            return "bg-primary";
        case "completed":
        case "done":
            return "bg-info text-dark";
        case "closed":
        case "full":
            return "bg-dark";
        default:
            return "bg-secondary";
    }
}


// Add this function to sync mission statuses from organization data
async function syncMissionStatuses() {
    try {
        console.log("[INFO] Syncing mission statuses from organization data...");
        
        // Get all organizations
        const orgsSnapshot = await getDocs(collection(db, "organizations"));
        let updatedCount = 0;
        
        for (const orgDoc of orgsSnapshot.docs) {
            const orgId = orgDoc.id;
            
            // Check organization's history subcollection
            const historyRef = collection(db, "organizations", orgId, "history");
            const historySnapshot = await getDocs(historyRef);
            
            for (const historyDoc of historySnapshot.docs) {
                const missionId = historyDoc.id;
                const historyData = historyDoc.data();
                
                try {
                    const orgMissionRef = doc(
                        db,
                        "organizations",
                        orgId,
                        "missions",
                        missionId
                    );
                    const orgMissionDoc = await getDoc(orgMissionRef);
                    
                    if (orgMissionDoc.exists()) {
                        const orgData = orgMissionDoc.data();
                        if (orgData.status !== "Completed") {
                            await updateDoc(orgMissionRef, {
                                status: "Completed",
                                completedAt: historyData.completedAt || historyData.movedToHistoryAt || new Date(),
                                movedToHistoryAt: historyData.movedToHistoryAt || new Date()
                            });
                            console.log(`[SUCCESS] Synced mission ${missionId} to Completed status`);
                            updatedCount++;
                        }
                    }

                    const submissionRef = doc(db, "mission_submissions", missionId);
                    const submissionDoc = await getDoc(submissionRef);
                    if (submissionDoc.exists()) {
                        const subData = submissionDoc.data();
                        if (subData.status !== "Completed") {
                            await updateDoc(submissionRef, {
                                status: "Completed",
                                completedAt: historyData.completedAt || historyData.movedToHistoryAt || new Date(),
                                movedToHistoryAt: historyData.movedToHistoryAt || new Date()
                            });
                        }
                    }
                } catch (error) {
                    console.error(`[ERROR] Error syncing mission ${missionId}:`, error);
                }
            }
        }
        
        console.log(`[SUCCESS] Synced ${updatedCount} mission statuses`);
        
        // Reload missions data after sync
        if (updatedCount > 0) {
            invalidateAdminCache(ADMIN_CACHE_KEYS.MISSIONS);
            clearAdminTabLoaded("missions");
            await loadMissionsData({ force: true });
        }
        
    } catch (error) {
        console.error("[ERROR] Error syncing mission statuses:", error);
    }
}

// Intentionally no second auth preload — tabs initialize once via showTab/loadTabData.
// syncMissionStatuses is expensive (orgs × history × mission docs); run only on demand.

window.addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    if (!isAdminCacheFresh(ADMIN_CACHE_KEYS.MISSIONS)) {
        clearAdminTabLoaded("missions");
        void loadMissionsData({ force: true });
    }
});