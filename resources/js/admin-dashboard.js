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
    setDoc,
    serverTimestamp,
    deleteField,
    collectionGroup,
} from "firebase/firestore";
import { computeMissionPointsPayload } from "./mission-type-points.js";
import { resolveMissionDisplayStatus } from "./mission-status.js";
import {
    loadPlatformConfig,
    getMissionTypes,
    resolveVolunteerLevel,
    computeMissionDurationHours,
} from "./platform-config.js";
import {
    computeGlobalVolunteerStats,
    readStoredProfileStats,
    buildGlobalVolunteerStatsIndex,
    normalizePersonName,
} from "./volunteer-stats.js";
import { resolveMissionIdFromApplication } from "./application-storage.js";
import {
    appendOrgVerificationReviewHistory,
    getOrgVerificationKey,
    getOrgVerificationLabel,
    orgInactivityPeriodLabel,
    orgPreviousReviewReasonPatch,
    ORG_VERIFICATION_STATUS,
    buildOrganizationNameMap,
} from "./org-verification.js";
import {
    updateDateSortHeader,
    wireDateSortHeader,
    parseSortableDateMs,
    compareDateMs,
} from "./table-date-sort.js";
import {
    CAMPAIGN_STATUS,
    WALLET_STATUS,
    campaignAcceptsGoods,
    campaignAcceptsMoney,
    campaignStatusLabel,
    donationModeLabel,
    formatCentavos,
    formatInKindSummary,
    maskMayaMobile,
    resolveDonationMode,
    walletStatusLabel,
} from "./donation-shared.js";
import {
    adminRejectMayaAccount,
    adminVerifyMayaAccount,
    loadAllReceivingAccounts,
    receivingAccountRef,
} from "./donation-receiving-account.js";
import {
    ADMIN_CACHE_KEYS,
    ADMIN_FRESH_MS,
    adminCachedFetch,
    readAdminCache,
    writeAdminCache,
    writeAdminTableHtml,
    isAdminCacheFresh,
    invalidateAdminCache,
    markAdminTabLoaded,
    isAdminTabLoaded,
    clearAdminTabLoaded,
} from "./admin-data-cache.js";
import {
    ORG_CACHE_KEYS,
    invalidateOrgCache,
} from "./org-data-cache.js";
import { openDocumentForView } from "./cloudinary-upload.js";
import { bindAdminReportExports } from "./admin-reports.js";

let allAdminMissions = [];
let allAdminVolunteers = [];
let allAdminOrganizations = [];
let allAdminCampaigns = [];
/** @type {any[]} */
let allAdminDonationAccounts = [];
/** @type {{ orgId: string, accountId: string } | null} */
let currentDonationAccountCtx = null;
let adminCampaignsPanel = "campaigns";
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
                    hashTab === "donation-accounts" ||
                    (hashTab && document.getElementById(`${hashTab}-tab`))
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

function setCampaignsNavOpenAttr(open) {
    document.documentElement.setAttribute(
        "data-campaigns-nav-open",
        open ? "1" : "0"
    );
}

function syncCampaignsNavGroup(hashTabKey) {
    const group = document.querySelector('[data-admin-nav-group="campaigns"]');
    if (!group) return;
    const inCampaigns =
        hashTabKey === "campaigns" || hashTabKey === "donation-accounts";
    group.classList.toggle("is-open", inCampaigns);
    setCampaignsNavOpenAttr(inCampaigns);
    const toggle = group.querySelector("[data-admin-nav-toggle]");
    if (toggle) {
        toggle.classList.toggle("is-active", inCampaigns);
        toggle.setAttribute("aria-expanded", inCampaigns ? "true" : "false");
    }
}

function wireCampaignsNavGroup() {
    document.querySelectorAll("[data-admin-nav-toggle]").forEach((btn) => {
        if (btn.dataset.wired === "1") return;
        btn.dataset.wired = "1";
        btn.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            const group = btn.closest("[data-admin-nav-group]");
            if (!group) return;
            const open = !group.classList.contains("is-open");
            group.classList.toggle("is-open", open);
            setCampaignsNavOpenAttr(open);
            btn.setAttribute("aria-expanded", open ? "true" : "false");
        });
    });
}

function showTab(tabName) {
    const openAccountsPanel = tabName === "donation-accounts";
    if (openAccountsPanel) {
        tabName = "campaigns";
    }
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
    
    const hashTabKey = openAccountsPanel ? "donation-accounts" : tabName;
    const selectedNavLink = document.querySelector(
        `.nav-item[data-tab="${hashTabKey}"]`
    );
    if (selectedNavLink) {
        selectedNavLink.classList.add("active");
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

    const topbarTitle = document.getElementById("topbarTitle");
    const pageTitles = {
        dashboard: "Dashboard",
        organizations: "Organizations",
        missions: "Missions",
        volunteers: "Volunteers",
        campaigns: "Donation Campaigns",
        "donation-accounts": "Wallet Account Verification",
    };
    if (topbarTitle) {
        topbarTitle.textContent =
            pageTitles[hashTabKey] || pageTitles[tabName] || tabName;
    }

    const nextHash = `#${hashTabKey}`;
    if (window.location.hash !== nextHash) {
        history.replaceState(null, "", nextHash);
    }
    document.documentElement.setAttribute("data-admin-tab", hashTabKey);
    syncCampaignsNavGroup(hashTabKey);

    setCampaignsPanel(openAccountsPanel ? "accounts" : "campaigns");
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
            void Promise.all([
                loadCampaignsData({ force }),
                loadDonationAccountsData({ force }),
            ]).then(() => markAdminTabLoaded("campaigns"));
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
        case "pending":
            return "admin-org-status admin-org-status--pending";
        case "verified":
            return "admin-org-status admin-org-status--verified";
        case "rejected":
        case "deactivated":
            return "admin-org-status admin-org-status--rejected";
        default:
            return "admin-org-status admin-org-status--default";
    }
}

function adminCampaignStatusClass(status) {
    const key = String(status || "").trim().toLowerCase();
    switch (key) {
        case "pending_approval":
        case "pending":
            return "admin-campaign-status admin-campaign-status--pending";
        case "published":
            return "admin-campaign-status admin-campaign-status--published";
        case "rejected":
            return "admin-campaign-status admin-campaign-status--rejected";
        case "draft":
        case "closed":
        default:
            return "admin-campaign-status admin-campaign-status--default";
    }
}

async function setOrganizationVerification(orgId, status, rejectionReason = "") {
    const ref = doc(db, "organizations", orgId);
    const adminUid = auth.currentUser?.uid || null;
    const snap = await getDoc(ref);
    const existing = snap.exists() ? snap.data() : {};
    const at = new Date().toISOString();

    if (status === ORG_VERIFICATION_STATUS.APPROVED) {
        await updateDoc(ref, {
            verified: true,
            verificationStatus: ORG_VERIFICATION_STATUS.APPROVED,
            verifiedAt: serverTimestamp(),
            verifiedBy: adminUid,
            previouslyVerified: true,
            lastActiveAt: at,
            rejectedAt: deleteField(),
            rejectionReason: deleteField(),
            deactivatedAt: deleteField(),
            ...orgPreviousReviewReasonPatch(existing),
            verificationReviewHistory: appendOrgVerificationReviewHistory(
                existing,
                {
                    action: "verified",
                    reason: "Organization verified by admin.",
                    at,
                    by: adminUid || "",
                }
            ),
        });
        return;
    }

    if (
        status === ORG_VERIFICATION_STATUS.REJECTED ||
        status === ORG_VERIFICATION_STATUS.DEACTIVATED
    ) {
        const reason = String(rejectionReason || "").trim();
        const action =
            status === ORG_VERIFICATION_STATUS.DEACTIVATED
                ? "deactivated"
                : "rejected";
        const patch = {
            verified: false,
            verificationStatus: status,
            rejectedAt: serverTimestamp(),
            verifiedBy: adminUid,
            rejectionReason: reason || deleteField(),
            verificationReviewHistory: appendOrgVerificationReviewHistory(
                existing,
                {
                    action,
                    reason,
                    at,
                    by: adminUid || "",
                }
            ),
        };
        if (status === ORG_VERIFICATION_STATUS.DEACTIVATED) {
            patch.deactivatedAt = serverTimestamp();
        } else {
            patch.deactivatedAt = deleteField();
        }
        await updateDoc(ref, patch);
    }
}

let pendingRejectOrgId = null;

function syncOrgRejectModalCopy() {
    const title = document.getElementById("orgRejectModalTitle");
    const help = document.getElementById("orgRejectModalHelp");
    const confirm = document.getElementById("orgRejectConfirm");
    const reasonInput = document.getElementById("orgRejectReasonInput");

    if (title) title.textContent = "Reject organization";
    if (help) {
        help.textContent =
            "Reject this organization registration? They will not be able to sign in until an administrator approves them again.";
    }
    if (confirm) confirm.textContent = "Reject organization";
    if (reasonInput) {
        reasonInput.placeholder = "e.g. Incomplete registration details…";
    }
}

function openOrgRejectModal(orgId) {
    pendingRejectOrgId = orgId;
    const overlay = document.getElementById("orgRejectModal");
    const textarea = document.getElementById("orgRejectReasonInput");
    const err = document.getElementById("orgRejectReasonError");
    if (!overlay) return;
    syncOrgRejectModalCopy();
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
    syncOrgRejectModalCopy();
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
    openOrgRejectModal(orgId);
};

async function loadOrganizationsData({ force = false } = {}) {
    try {
        const tbody = document.getElementById("organizationsTableBody");
        if (!tbody) return;

        if (
            !force &&
            Array.isArray(readAdminCache(ADMIN_CACHE_KEYS.ORGANIZATIONS)?.payload)
        ) {
            allAdminOrganizations =
                readAdminCache(ADMIN_CACHE_KEYS.ORGANIZATIONS).payload;
            if (!adminTableAlreadyPainted("organizationsTableBody")) {
                renderOrganizationsTable(allAdminOrganizations);
            }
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
            persistAdminListTable(
                ADMIN_CACHE_KEYS.ORGANIZATIONS,
                "organizationsTableBody",
                "orgSearch",
                "orgFilter",
                "organizations"
            );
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
    return `<div>${escapeHtml(datePart)}</div><div>${escapeHtml(timePart)}</div>`;
}

const adminCreatedAtSortDir = {
    organizations: "desc",
    missions: "desc",
    volunteers: "desc",
    campaigns: "desc",
};
/** @type {"createdAt"|"date"} */
let adminMissionsSortField = "createdAt";
let adminMissionDateSortDir = "desc";
/** @type {"createdAt"|"missionsJoined"|"hoursVolunteered"} */
let adminVolunteersSortField = "createdAt";
let adminVolunteerMissionsSortDir = "desc";
let adminVolunteerHoursSortDir = "desc";
/** @type {"createdAt"|"startDate"|"endDate"} */
let adminCampaignsSortField = "createdAt";
let adminCampaignStartDateSortDir = "desc";
let adminCampaignEndDateSortDir = "desc";

function compareAdminNumber(aVal, bVal, dir = "desc") {
    const a = Number(aVal);
    const b = Number(bVal);
    const aN = Number.isFinite(a) ? a : 0;
    const bN = Number.isFinite(b) ? b : 0;
    return dir === "asc" ? aN - bN : bN - aN;
}

function adminTableAlreadyPainted(tbodyId) {
    const html = document.getElementById(tbodyId)?.innerHTML || "";
    const normalized = html.toLowerCase();
    if (!html.trim()) return false;
    return !(
        normalized.includes("loading") ||
        normalized.includes("error loading") ||
        normalized.includes("failed to load")
    );
}

function isDefaultAdminTableView(searchId, filterId, sortKey) {
    const query = (document.getElementById(searchId)?.value || "").trim();
    const filter = document.getElementById(filterId)?.value || "all";
    if (query || filter !== "all" || adminCreatedAtSortDir[sortKey] !== "desc") {
        return false;
    }
    if (sortKey === "missions" && adminMissionsSortField !== "createdAt") {
        return false;
    }
    if (sortKey === "volunteers" && adminVolunteersSortField !== "createdAt") {
        return false;
    }
    if (sortKey === "campaigns" && adminCampaignsSortField !== "createdAt") {
        return false;
    }
    return true;
}

function persistAdminListTable(cacheKey, tbodyId, searchId, filterId, sortKey) {
    if (!isDefaultAdminTableView(searchId, filterId, sortKey)) return;
    const tbody = document.getElementById(tbodyId);
    writeAdminTableHtml(cacheKey, tbody?.innerHTML || "");
}

function seedAdminMissionDetailCaches(missions = allAdminMissions) {
    if (!Array.isArray(missions)) return;
    for (const m of missions) {
        const id = m?.id;
        if (!id) continue;
        const key = `mission-detail:${id}`;
        const existing = readAdminCache(key)?.payload;
        if (existing?.record?.mission) continue;
        writeAdminCache(key, {
            record: {
                mission: m,
                orgDisplayName: m.displayOrgName || m.orgName || "",
            },
        });
    }
}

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
        persistAdminListTable(
            ADMIN_CACHE_KEYS.ORGANIZATIONS,
            "organizationsTableBody",
            "orgSearch",
            "orgFilter",
            "organizations"
        );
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
            const inactivityNote = orgInactivityPeriodLabel(org);
            return `
                <tr data-org-status="${statusKey}">
                    <td class="text-nowrap">${renderAdminCreatedAtCell(org.createdAt || org.registeredAt || org.submittedAt)}</td>
                    <td><strong>${escapeHtml(name)}</strong></td>
                    <td>${escapeHtml(email)}</td>
                    <td>${escapeHtml(phone)}</td>
                    <td>${escapeHtml(location)}</td>
                    <td class="col-status">
                        <span class="badge ${statusClass}">${escapeHtml(statusLabel)}</span>
                        ${
                            inactivityNote
                                ? `<div class="small text-muted mt-1">${escapeHtml(inactivityNote)}</div>`
                                : ""
                        }
                    </td>
                    <td class="col-actions text-nowrap">
                        <a class="btn btn-sm btn-outline-info" href="/admin/organizations/${encodeURIComponent(org.id)}" title="View organization">View</a>
                    </td>
                </tr>`;
        })
        .join("");
    persistAdminListTable(
        ADMIN_CACHE_KEYS.ORGANIZATIONS,
        "organizationsTableBody",
        "orgSearch",
        "orgFilter",
        "organizations"
    );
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

function getMissionTypeBadgeClass(type) {
    const raw = String(type || "General").trim();
    const key = raw.toLowerCase().replace(/\s+/g, " ");

    if (key.includes("health") || key.includes("medical")) {
        return "admin-mission-type admin-mission-type--health";
    }
    if (key.includes("environment") || key.includes("eco") || key.includes("tree")) {
        return "admin-mission-type admin-mission-type--environment";
    }
    if (key.includes("education") || key.includes("tutor") || key.includes("school")) {
        return "admin-mission-type admin-mission-type--education";
    }
    if (key.includes("disaster") || key.includes("relief") || key.includes("emergency")) {
        return "admin-mission-type admin-mission-type--disaster";
    }
    if (key.includes("community") || key.includes("outreach")) {
        return "admin-mission-type admin-mission-type--outreach";
    }
    if (key.includes("food") || key.includes("feeding") || key.includes("hunger")) {
        return "admin-mission-type admin-mission-type--food";
    }
    if (key.includes("animal")) {
        return "admin-mission-type admin-mission-type--animal";
    }
    if (key === "general" || key === "") {
        return "admin-mission-type admin-mission-type--general";
    }
    return "admin-mission-type admin-mission-type--default";
}

function renderAdminMissionsTable(missions) {
    const tbody = document.getElementById("missionsTableBody");
    if (!tbody) return;

    if (!missions.length) {
        tbody.innerHTML =
            '<tr><td colspan="8" class="text-center">No missions found</td></tr>';
        applyAdminMissionsPagination();
        persistAdminListTable(
            ADMIN_CACHE_KEYS.MISSIONS,
            "missionsTableBody",
            "missionSearch",
            "missionFilter",
            "missions"
        );
        return;
    }

    const sortedMissions = [...missions].sort((a, b) => {
        if (adminMissionsSortField === "date") {
            return compareDateMs(
                parseSortableDateMs(a.date || a.startDate),
                parseSortableDateMs(b.date || b.startDate),
                adminMissionDateSortDir
            );
        }
        return compareCreatedAtDesc(
            a.createdAt || a.submittedAt,
            b.createdAt || b.submittedAt,
            adminCreatedAtSortDir.missions
        );
    });
    tbody.innerHTML = sortedMissions
        .map((mission) => {
            const displayStatus = resolveMissionDisplayStatus(mission);
            const statusBadge = getStatusBadgeClass(displayStatus);
            const normalizedStatus = displayStatus.toLowerCase();
            const storedStatus = String(mission.status || "").toLowerCase();
            const isPending =
                normalizedStatus === "pending" || storedStatus === "pending";

            return `
                <tr class="admin-mission-row ${isPending ? "table-warning" : ""}"
                    data-status="${normalizedStatus}">
                    <td class="text-nowrap">${renderAdminCreatedAtCell(mission.createdAt || mission.submittedAt)}</td>
                    <td>
                        <strong>${mission.missionName || mission.name}</strong>
                    </td>
                    <td>${escapeHtml(mission.displayOrgName || mission.orgName || "Unknown")}</td>
                    <td><span class="badge ${getMissionTypeBadgeClass(mission.type)}">${escapeHtml(mission.type || "General")}</span></td>
                    <td class="text-nowrap">${escapeHtml(mission.date || "Not set")}</td>
                    <td>${mission.location || "Not specified"}</td>
                    <td class="col-status"><span class="badge ${statusBadge}">${escapeHtml(displayStatus)}</span></td>
                    <td class="col-actions">
                        <a class="btn btn-sm btn-outline-info" href="/admin/missions/${encodeURIComponent(mission.id)}${mission.orgId ? `?orgId=${encodeURIComponent(mission.orgId)}` : ""}" title="View mission">View</a>
                    </td>
                </tr>
            `;
        })
        .join("");

    adminMissionsCurrentPage = 1;
    initAdminMissionsPaginationControls();
    filterAdminMissionsTable();
    persistAdminListTable(
        ADMIN_CACHE_KEYS.MISSIONS,
        "missionsTableBody",
        "missionSearch",
        "missionFilter",
        "missions"
    );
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

    // Keep expired pending drafts out of the list; show all other statuses
    // (including completed / closed / history) for any year.
    if (status === "pending" || workflow === "submitted" || workflow === "pending") {
        const end = parseAdminMissionEnd(mission);
        if (end && !Number.isNaN(end.getTime()) && new Date() > end) {
            return false;
        }
    }
    return true;
}

async function fetchAllAdminMissionsUnion() {
    const byId = new Map();
    const upsert = (id, data = {}) => {
        if (!id) return;
        const prev = byId.get(id) || {};
        const orgId =
            data.orgId ||
            data.organizationId ||
            prev.orgId ||
            prev.organizationId ||
            "";
        byId.set(id, {
            ...prev,
            ...data,
            id,
            orgId,
            organizationId: data.organizationId || prev.organizationId || orgId,
        });
    };

    const [subsResult, orgsResult] = await Promise.allSettled([
        getDocs(collection(db, "mission_submissions")),
        getDocs(collection(db, "organizations")),
    ]);

    if (subsResult.status === "fulfilled") {
        subsResult.value.docs.forEach((d) => upsert(d.id, d.data() || {}));
    } else {
        console.warn("[WARN] admin mission_submissions:", subsResult.reason);
    }

    if (orgsResult.status === "fulfilled") {
        await Promise.all(
            orgsResult.value.docs.map(async (orgDoc) => {
                const orgId = orgDoc.id;
                const [liveResult, historyResult] = await Promise.allSettled([
                    getDocs(collection(db, "organizations", orgId, "missions")),
                    getDocs(collection(db, "organizations", orgId, "history")),
                ]);
                if (liveResult.status === "fulfilled") {
                    liveResult.value.docs.forEach((d) => {
                        const data = d.data() || {};
                        upsert(d.id, {
                            ...data,
                            orgId: data.orgId || data.organizationId || orgId,
                        });
                    });
                } else {
                    console.warn(
                        "[WARN] admin org live missions:",
                        orgId,
                        liveResult.reason
                    );
                }
                if (historyResult.status === "fulfilled") {
                    historyResult.value.docs.forEach((d) => {
                        const data = d.data() || {};
                        upsert(d.id, {
                            ...data,
                            orgId: data.orgId || data.organizationId || orgId,
                            inHistory: true,
                        });
                    });
                } else {
                    console.warn(
                        "[WARN] admin org history missions:",
                        orgId,
                        historyResult.reason
                    );
                }
            })
        );
    } else {
        console.warn("[WARN] admin organizations list:", orgsResult.reason);
    }

    const rawMissions = Array.from(byId.values()).filter(
        shouldShowSubmissionInAdminList
    );
    const orgNameMap = await buildOrganizationNameMap(
        rawMissions.map((m) => m.orgId || m.organizationId)
    );
    const enriched = rawMissions.map((mission) => {
        const oid = mission.orgId || mission.organizationId || "";
        const liveName = oid ? orgNameMap.get(oid) : "";
        return {
            ...mission,
            displayOrgName: liveName || mission.orgName || "Unknown",
        };
    });
    enriched.sort((a, b) =>
        compareCreatedAtDesc(
            a.createdAt || a.submittedAt || a.approvedAt,
            b.createdAt || b.submittedAt || b.approvedAt,
            "desc"
        )
    );
    return enriched;
}

async function loadMissionsData({ force = false } = {}) {
    try {
        console.log("[INFO] Loading missions data from Firebase...");

        if (
            !force &&
            Array.isArray(readAdminCache(ADMIN_CACHE_KEYS.MISSIONS)?.payload) &&
            isAdminCacheFresh(ADMIN_CACHE_KEYS.MISSIONS)
        ) {
            allAdminMissions = readAdminCache(ADMIN_CACHE_KEYS.MISSIONS).payload;
            seedAdminMissionDetailCaches(allAdminMissions);
            renderAdminMissionsTable(allAdminMissions);
            // Still refresh in background so newly moved/history missions appear.
            void loadMissionsData({ force: true });
            return;
        }

        const missions = await adminCachedFetch(
            ADMIN_CACHE_KEYS.MISSIONS,
            fetchAllAdminMissionsUnion,
            { force: true, maxAgeMs: ADMIN_FRESH_MS }
        );

        allAdminMissions = Array.isArray(missions) ? missions : [];
        renderAdminMissionsTable(allAdminMissions);
        seedAdminMissionDetailCaches(allAdminMissions);
        console.log("[SUCCESS] Missions data loaded:", allAdminMissions.length);
    } catch (error) {
        console.error("Error loading missions data:", error);
        const tbody = document.getElementById("missionsTableBody");
        if (tbody) {
            tbody.innerHTML =
                '<tr><td colspan="8" class="text-center text-danger">Error loading missions data</td></tr>';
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
    const name = normalizePersonName(
        data.name || data.displayName || data.fullName || "Volunteer"
    );
    const email = data.email || "—";
    const totalPoints = Number(data.totalPoints) || 0;

    const stored = readStoredProfileStats(data);
    const global =
        globalStats || (await computeGlobalVolunteerStats(userId));

    const missionsJoined = Math.max(
        Number(data.missionsCompleted ?? data.missionsJoined) || 0,
        stored.missionsCompleted,
        global.missionsCompleted
    );
    const hoursVolunteered = Math.max(
        Number(data.totalVolunteerHours ?? data.hoursVolunteered) || 0,
        stored.totalHours,
        global.totalHours
    );

    const levelMeta = resolveVolunteerLevel({
        totalPoints,
    });
    const level = levelMeta.name || "—";
    const levelColor = levelMeta.color || "#94a3b8";
    const badgeCount = Array.isArray(data.badges) ? data.badges.length : 0;

    return {
        id: userId,
        name,
        email,
        missionsJoined,
        hoursVolunteered,
        level,
        levelColor,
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
    return "Active";
}

function getVolunteerStatusBadgeClass(status) {
    switch (status) {
        case "Top Performer":
            return "admin-volunteer-status admin-volunteer-status--top";
        case "Active":
            return "admin-volunteer-status admin-volunteer-status--active";
        case "Inactive":
            return "admin-volunteer-status admin-volunteer-status--inactive";
        default:
            return "admin-volunteer-status admin-volunteer-status--active";
    }
}

function contrastOnHex(hex) {
    const raw = String(hex || "").replace("#", "").trim();
    const full =
        raw.length === 3
            ? raw
                  .split("")
                  .map((c) => c + c)
                  .join("")
            : raw;
    if (!/^[0-9a-fA-F]{6}$/.test(full)) return "#111827";
    const r = parseInt(full.slice(0, 2), 16);
    const g = parseInt(full.slice(2, 4), 16);
    const b = parseInt(full.slice(4, 6), 16);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance > 0.62 ? "#111827" : "#ffffff";
}

function getVolunteerLevelBadgeStyle(levelName, totalPoints = 0, fallbackColor = "") {
    const meta = resolveVolunteerLevel({
        totalPoints,
        levelName: levelName || "",
    });
    const bg = meta.color || fallbackColor || "#94a3b8";
    return `background-color: ${bg}; color: ${contrastOnHex(bg)};`;
}

function renderVolunteersTable(volunteers) {
    const tbody = document.getElementById("volunteersTableBody");
    if (!tbody) return;

    if (!volunteers.length) {
        tbody.innerHTML =
            '<tr><td colspan="7" class="text-center text-muted">No volunteers found</td></tr>';
        persistAdminListTable(
            ADMIN_CACHE_KEYS.VOLUNTEERS,
            "volunteersTableBody",
            "volunteerSearch",
            "volunteerFilter",
            "volunteers"
        );
        return;
    }

    const sortedVolunteers = [...volunteers].sort((a, b) => {
        if (adminVolunteersSortField === "missionsJoined") {
            return compareAdminNumber(
                a.missionsJoined,
                b.missionsJoined,
                adminVolunteerMissionsSortDir
            );
        }
        if (adminVolunteersSortField === "hoursVolunteered") {
            return compareAdminNumber(
                a.hoursVolunteered,
                b.hoursVolunteered,
                adminVolunteerHoursSortDir
            );
        }
        return compareCreatedAtDesc(
            a.createdAt || a.registeredAt || a.joinedAt,
            b.createdAt || b.registeredAt || b.joinedAt,
            adminCreatedAtSortDir.volunteers
        );
    });
    tbody.innerHTML = sortedVolunteers
        .map((volunteer) => {
            const status = deriveVolunteerStatus(volunteer);
            const statusClass = getVolunteerStatusBadgeClass(status);
            const hoursLabel =
                volunteer.hoursVolunteered > 0
                    ? `${volunteer.hoursVolunteered}h`
                    : "0h";

            // Volunteer levels column is commented out.
            // <td><span class="badge" style="${getVolunteerLevelBadgeStyle(volunteer.level, volunteer.totalPoints, volunteer.levelColor)}">${escapeHtml(volunteer.level)}</span></td>
            const name = normalizePersonName(volunteer.name) || volunteer.name || "Volunteer";
            return `
        <tr data-volunteer-id="${escapeHtml(volunteer.id)}" data-status="${escapeHtml(statusString(status))}">
            <td class="text-nowrap">${renderAdminCreatedAtCell(volunteer.createdAt || volunteer.registeredAt || volunteer.joinedAt)}</td>
            <td>${escapeHtml(name)}</td>
            <td>${escapeHtml(volunteer.email)}</td>
            <td class="text-center">${volunteer.missionsJoined}</td>
            <td class="text-center">${hoursLabel}</td>
            <td class="col-status"><span class="badge ${statusClass}">${escapeHtml(status)}</span></td>
            <td class="col-actions text-nowrap">
                <a class="btn btn-sm btn-outline-info" href="/admin/volunteers/${encodeURIComponent(volunteer.id)}" title="View volunteer">View</a>
            </td>
        </tr>`;
        })
        .join("");
    persistAdminListTable(
        ADMIN_CACHE_KEYS.VOLUNTEERS,
        "volunteersTableBody",
        "volunteerSearch",
        "volunteerFilter",
        "volunteers"
    );
}

function statusString(status) {
    return String(status || "").toLowerCase().replace(/\s+/g, "-");
}

let volunteersRefreshInFlight = null;

function volunteersCacheHoursLookBroken(rows = []) {
    return (rows || []).some(
        (row) =>
            (Number(row?.missionsJoined) || 0) > 0 &&
            !(Number(row?.hoursVolunteered) > 0)
    );
}

async function loadVolunteersData({ force = false } = {}) {
    const tbody = document.getElementById("volunteersTableBody");
    if (!tbody) return;

    const cached = readAdminCache(ADMIN_CACHE_KEYS.VOLUNTEERS);
    const hasCachedRows = Array.isArray(cached?.payload);
    const cachedRows = hasCachedRows ? cached.payload || [] : [];
    const cacheHoursBroken = volunteersCacheHoursLookBroken(cachedRows);
    const cacheFresh =
        hasCachedRows &&
        !cacheHoursBroken &&
        isAdminCacheFresh(ADMIN_CACHE_KEYS.VOLUNTEERS);

    if (!force && hasCachedRows && !cacheHoursBroken) {
        allAdminVolunteers = cachedRows.map((v) => ({
            ...v,
            name: normalizePersonName(v?.name) || v?.name || "Volunteer",
        }));
        const paintedCells = document.querySelector("#volunteersTableBody tr")?.children.length || 0;
        const headerCells = document.querySelectorAll("#volunteers-tab thead th").length;
        if (!adminTableAlreadyPainted("volunteersTableBody") || paintedCells > headerCells) {
            filterVolunteers();
        }
        // Refine level badge colors after paint.
        void loadPlatformConfig().then(() => filterVolunteers());
        // Keep showing cache, but refresh in the background when stale.
        if (cacheFresh) return;
        force = true;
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

            // Wait for mission/hour totals, then paint once (no 0h flash).
            const userIds = userEntries.map(({ id }) => id);
            const statsIndex = await buildGlobalVolunteerStatsIndex(userIds);

            const refinedRows = sortVolunteerRows(
                await Promise.all(
                    userEntries.map(async ({ id, data }) => {
                        let stats = statsIndex.get(id) || EMPTY_STATS;
                        const profileMissions = Math.max(
                            Number(data.missionsCompleted ?? data.missionsJoined) || 0,
                            Number(readStoredProfileStats(data).missionsCompleted) || 0
                        );
                        // If missions exist but batch hours stayed 0, resolve per-user.
                        if (
                            profileMissions > 0 &&
                            !(Number(stats.totalHours) > 0)
                        ) {
                            try {
                                stats = await computeGlobalVolunteerStats(id);
                            } catch (err) {
                                console.warn(
                                    "[WARN] volunteer hours fallback:",
                                    id,
                                    err
                                );
                            }
                        }
                        return createVolunteerRow(id, data, stats);
                    })
                )
            );

            allAdminVolunteers = refinedRows;
            writeAdminCache(ADMIN_CACHE_KEYS.VOLUNTEERS, refinedRows);
            filterVolunteers();
            console.log("[SUCCESS] Volunteers loaded:", allAdminVolunteers.length);
        } catch (error) {
            console.error("[ERROR] Error loading volunteers:", error);
            if (!hasCachedRows || cacheHoursBroken) {
                tbody.innerHTML =
                    '<tr><td colspan="7" class="text-center text-danger">Failed to load volunteers. Please try again.</td></tr>';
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
        else if (key === "missions") {
            adminMissionsSortField = "createdAt";
            renderAdminMissionsTable(allAdminMissions);
        } else if (key === "volunteers") {
            adminVolunteersSortField = "createdAt";
            filterVolunteers();
        } else if (key === "campaigns") {
            adminCampaignsSortField = "createdAt";
            filterCampaigns();
        }
    };

    document.querySelectorAll("[data-created-sort]").forEach((th) => {
        const key = th.getAttribute("data-created-sort");
        if (key && key in adminCreatedAtSortDir) {
            updateDateSortHeader(th, adminCreatedAtSortDir[key]);
        }
    });

    wireDateSortHeader(document.getElementById("adminMissionDateSortHeader"), {
        getDir: () => adminMissionDateSortDir,
        setDir: (d) => {
            adminMissionDateSortDir = d === "desc" ? "desc" : "asc";
        },
        onSort: () => {
            adminMissionsSortField = "date";
            renderAdminMissionsTable(allAdminMissions);
        },
    });

    wireDateSortHeader(document.getElementById("adminVolunteerMissionsSortHeader"), {
        getDir: () => adminVolunteerMissionsSortDir,
        setDir: (d) => {
            adminVolunteerMissionsSortDir = d === "desc" ? "desc" : "asc";
        },
        onSort: () => {
            adminVolunteersSortField = "missionsJoined";
            filterVolunteers();
        },
    });

    wireDateSortHeader(document.getElementById("adminVolunteerHoursSortHeader"), {
        getDir: () => adminVolunteerHoursSortDir,
        setDir: (d) => {
            adminVolunteerHoursSortDir = d === "desc" ? "desc" : "asc";
        },
        onSort: () => {
            adminVolunteersSortField = "hoursVolunteered";
            filterVolunteers();
        },
    });

    wireDateSortHeader(document.getElementById("adminCampaignStartDateSortHeader"), {
        getDir: () => adminCampaignStartDateSortDir,
        setDir: (d) => {
            adminCampaignStartDateSortDir = d === "desc" ? "desc" : "asc";
        },
        onSort: () => {
            adminCampaignsSortField = "startDate";
            filterCampaigns();
        },
    });

    wireDateSortHeader(document.getElementById("adminCampaignEndDateSortHeader"), {
        getDir: () => adminCampaignEndDateSortDir,
        setDir: (d) => {
            adminCampaignEndDateSortDir = d === "desc" ? "desc" : "asc";
        },
        onSort: () => {
            adminCampaignsSortField = "endDate";
            filterCampaigns();
        },
    });

    document.addEventListener("click", (e) => {
        if (!e.target.closest("a, button")) {
            const row = e.target.closest(
                "#organizationsTableBody tr, #missionsTableBody tr, #volunteersTableBody tr, #campaignsTableBody tr"
            );
            const href = row?.querySelector("a.btn-outline-info")?.getAttribute("href");
            if (href) {
                window.location.href = href;
                return;
            }
        }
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
    wireCampaignsSubtabs();
    document
        .getElementById("donationAccountSearch")
        ?.addEventListener("input", filterDonationAccounts);
    document
        .getElementById("donationAccountFilter")
        ?.addEventListener("change", filterDonationAccounts);
    wireDonationAccountModal();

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
        if (!orgId) return;
        const reason = (textarea?.value || "").trim();
        closeOrgRejectModal();
        try {
            await performOrgRejection(orgId, reason, "reject");
        } catch (e) {
            console.error(e);
            await adminAlert("Could not reject organization. Please try again.", {
                title: "Reject failed",
            });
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
            Array.isArray(readAdminCache(ADMIN_CACHE_KEYS.CAMPAIGNS)?.payload)
        ) {
            allAdminCampaigns = readAdminCache(ADMIN_CACHE_KEYS.CAMPAIGNS).payload;
            if (!adminTableAlreadyPainted("campaignsTableBody")) {
                renderCampaignsTable(allAdminCampaigns);
            }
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
        persistAdminListTable(
            ADMIN_CACHE_KEYS.CAMPAIGNS,
            "campaignsTableBody",
            "campaignSearch",
            "campaignFilter",
            "campaigns"
        );
        return;
    }

    const sortedCampaigns = [...list]
        .filter(
            (c) =>
                String(c.status || "").toLowerCase() !== CAMPAIGN_STATUS.DRAFT
        )
        .sort((a, b) => {
            if (adminCampaignsSortField === "startDate") {
                return compareDateMs(
                    parseSortableDateMs(a.startDate),
                    parseSortableDateMs(b.startDate),
                    adminCampaignStartDateSortDir
                );
            }
            if (adminCampaignsSortField === "endDate") {
                return compareDateMs(
                    parseSortableDateMs(a.endDate),
                    parseSortableDateMs(b.endDate),
                    adminCampaignEndDateSortDir
                );
            }
            return compareCreatedAtDesc(
                a.createdAt || a.submittedAt || a.publishedAt,
                b.createdAt || b.submittedAt || b.publishedAt,
                adminCreatedAtSortDir.campaigns
            );
        });
    if (!sortedCampaigns.length) {
        tbody.innerHTML =
            '<tr><td colspan="9" class="text-center">No campaigns found</td></tr>';
        persistAdminListTable(
            ADMIN_CACHE_KEYS.CAMPAIGNS,
            "campaignsTableBody",
            "campaignSearch",
            "campaignFilter",
            "campaigns"
        );
        return;
    }
    tbody.innerHTML = sortedCampaigns
        .map((c) => {
            const status = String(c.status || "draft");
            const viewBtn = `<a class="btn btn-sm btn-outline-info" href="/admin/campaigns/${encodeURIComponent(c.id)}" title="View campaign">View</a>`;
            return `<tr>
        <td class="text-nowrap">${renderAdminCreatedAtCell(c.createdAt || c.submittedAt || c.publishedAt)}</td>
        <td>
          <strong>${escapeHtml(c.title || "Untitled")}</strong>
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
        <td class="col-status"><span class="badge ${adminCampaignStatusClass(status)}">${escapeHtml(campaignStatusLabel(status))}</span></td>
        <td class="col-actions text-nowrap">${viewBtn}</td>
      </tr>`;
        })
        .join("");
    persistAdminListTable(
        ADMIN_CACHE_KEYS.CAMPAIGNS,
        "campaignsTableBody",
        "campaignSearch",
        "campaignFilter",
        "campaigns"
    );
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
    const statusBadgeClass = adminCampaignStatusClass(status);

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
        footerEl.innerHTML = `<button type="button" class="org-details-modal__close-btn" onclick="closeAdminCampaignModal()">Close</button>`;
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

function wireCampaignsSubtabs() {
    wireCampaignsNavGroup();
}

function setCampaignsPanel(key) {
    adminCampaignsPanel = key === "accounts" ? "accounts" : "campaigns";
    document.querySelectorAll("[data-campaigns-panel-body]").forEach((panel) => {
        const match =
            (panel.getAttribute("data-campaigns-panel-body") || "") ===
            adminCampaignsPanel;
        panel.hidden = !match;
    });
    if (adminCampaignsPanel === "accounts") {
        // Campaigns tab may already be marked loaded with a stale empty list;
        // always refresh when opening verification so new org submissions appear.
        void loadDonationAccountsData({
            force:
                allAdminDonationAccounts.length === 0 ||
                !isAdminCacheFresh(ADMIN_CACHE_KEYS.DONATION_ACCOUNTS),
        }).then(() => filterDonationAccounts());
    }
}

function donationAccountStatusClass(status) {
    const key = String(status || "").toLowerCase();
    if (key === WALLET_STATUS.PENDING) {
        return "admin-org-status admin-org-status--pending";
    }
    if (key === WALLET_STATUS.VERIFIED) {
        return "admin-org-status admin-org-status--verified";
    }
    if (key === WALLET_STATUS.REJECTED) {
        return "admin-org-status admin-org-status--rejected";
    }
    return "admin-org-status admin-org-status--default";
}

function donationAccountStatusBadge(status) {
    return `<span class="badge ${donationAccountStatusClass(status)}">${escapeHtml(
        walletStatusLabel(status)
    )}</span>`;
}

function updateDonationAccountStats(list = allAdminDonationAccounts) {
    const total = list.length;
    const pending = list.filter(
        (a) => String(a.verificationStatus || "") === WALLET_STATUS.PENDING
    ).length;
    const verified = list.filter(
        (a) => String(a.verificationStatus || "") === WALLET_STATUS.VERIFIED
    ).length;
    const rejected = list.filter(
        (a) => String(a.verificationStatus || "") === WALLET_STATUS.REJECTED
    ).length;
    const setText = (id, value) => {
        const el = document.getElementById(id);
        if (el) el.textContent = String(value);
    };
    setText("donationAccountsTotal", total);
    setText("donationAccountsPending", pending);
    setText("donationAccountsVerified", verified);
    setText("donationAccountsRejected", rejected);
    const badge = document.getElementById("donationAccountsPendingBadge");
    if (badge) {
        badge.hidden = pending <= 0;
        badge.textContent = String(pending);
    }
}

function renderDonationAccountsTable(list) {
    const tbody = document.getElementById("donationAccountsTableBody");
    if (!tbody) return;
    updateDonationAccountStats(allAdminDonationAccounts);
    if (!list.length) {
        tbody.innerHTML =
            '<tr><td colspan="5" class="text-center text-muted">No donation accounts found</td></tr>';
        return;
    }
    tbody.innerHTML = list
        .map((account, index) => {
            const orgName =
                account.orgName || account.orgId || "Unknown organization";
            const accId = `ACC-${String(index + 1).padStart(3, "0")}`;
            const orgId = account.orgId || "";
            const accountId = account.id || "maya";
            return `<tr data-donation-org="${escapeHtml(orgId)}" data-donation-account="${escapeHtml(accountId)}" style="cursor:pointer">
              <td class="text-nowrap">${escapeHtml(accId)}</td>
              <td>
                <div class="fw-semibold">${escapeHtml(orgName)}</div>
              </td>
              <td>${escapeHtml(maskMayaMobile(account.mobileNumber))}</td>
              <td class="col-status">${donationAccountStatusBadge(account.verificationStatus)}</td>
              <td class="col-actions text-nowrap">
                <a
                  class="btn btn-sm btn-outline-info"
                  href="#"
                  data-donation-view
                  data-org-id="${escapeHtml(orgId)}"
                  data-account-id="${escapeHtml(accountId)}"
                  title="View donation account"
                >View</a>
              </td>
            </tr>`;
        })
        .join("");
}

function closeDonationAccountModal() {
    const modal = document.getElementById("adminDonationAccountModal");
    const backdrop = document.getElementById("adminDonationAccountBackdrop");
    if (modal) modal.hidden = true;
    if (backdrop) backdrop.hidden = true;
    currentDonationAccountCtx = null;
    closeDonationAccountRejectModal();
}

window.closeDonationAccountModal = closeDonationAccountModal;

function openDonationAccountRejectModal() {
    const textarea = document.getElementById("donationAccountRejectReasonInput");
    const err = document.getElementById("donationAccountRejectReasonError");
    if (textarea) textarea.value = "";
    if (err) err.textContent = "";
    const overlay = document.getElementById("donationAccountRejectModal");
    if (!overlay) return;
    overlay.hidden = false;
    overlay.classList.add("is-open");
    textarea?.focus();
}

function closeDonationAccountRejectModal() {
    const overlay = document.getElementById("donationAccountRejectModal");
    if (!overlay) return;
    overlay.hidden = true;
    overlay.classList.remove("is-open");
}

function findDonationAccount(orgId, accountId) {
    return allAdminDonationAccounts.find(
        (a) =>
            String(a.orgId || "") === String(orgId || "") &&
            String(a.id || "maya") === String(accountId || "maya")
    );
}

function patchDonationAccountLocal(orgId, accountId, patch) {
    const idx = allAdminDonationAccounts.findIndex(
        (a) =>
            String(a.orgId || "") === String(orgId || "") &&
            String(a.id || "maya") === String(accountId || "maya")
    );
    if (idx < 0) return null;
    allAdminDonationAccounts[idx] = {
        ...allAdminDonationAccounts[idx],
        ...patch,
    };
    return allAdminDonationAccounts[idx];
}

function isProofImageUrl(url = "", name = "") {
    const source = `${url} ${name}`.toLowerCase();
    return /\.(jpe?g|png|gif|webp|bmp)(\?|$)/i.test(source) || source.includes("/image/");
}

function renderDonationAccountModal(account) {
    const titleEl = document.getElementById("adminDonationAccountModalTitle");
    const bodyEl = document.getElementById("adminDonationAccountModalBody");
    const footerEl = document.getElementById("adminDonationAccountModalFooter");
    if (!bodyEl) return;

    if (titleEl) titleEl.textContent = "Wallet account";

    const orgName = account.orgName || account.orgId || "—";
    const statusKey = String(account.verificationStatus || "").toLowerCase();
    const statusLabel = walletStatusLabel(account.verificationStatus);
    const proof = account.proof || {};
    const proofName = proof.name || (proof.url ? "Proof file" : "");
    const proofIsImage = proof.url ? isProofImageUrl(proof.url, proofName) : false;
    const thumbHtml = proof.url
        ? proofIsImage
            ? `<img src="${escapeHtml(proof.url)}" alt="Proof thumbnail">`
            : "PDF"
        : "—";

    const proofRow = proof.url
        ? `<div class="payout-proof">
            <div class="payout-proof__thumb">${thumbHtml}</div>
            <div class="payout-proof__meta">
              <span class="payout-proof__label">Proof of ownership</span>
              <span class="payout-proof__name" title="${escapeHtml(proofName)}">${escapeHtml(proofName)}</span>
            </div>
            <button
              type="button"
              class="payout-proof__view"
              data-proof-url="${escapeHtml(proof.url)}"
              data-proof-name="${escapeHtml(proofName || "proof")}"
            >View</button>
          </div>`
        : `<div class="payout-proof">
            <div class="payout-proof__thumb">—</div>
            <div class="payout-proof__meta">
              <span class="payout-proof__label">Proof of ownership</span>
              <span class="payout-proof__name payout-proof__empty">No proof uploaded</span>
            </div>
          </div>`;

    const rejectionHtml = account.rejectionReason
        ? `<div class="payout-account-reject-note">
            <strong>Rejection reason</strong>
            ${escapeHtml(account.rejectionReason)}
          </div>`
        : "";

    bodyEl.innerHTML = `
      <article class="payout-account-card">
        <div class="payout-account-card__top">
          <span class="payout-account-card__brand">${escapeHtml(account.provider || "maya")}</span>
          <span class="badge ${donationAccountStatusClass(statusKey)}">${escapeHtml(statusLabel)}</span>
        </div>
        <span class="payout-account-card__label">Maya mobile number</span>
        <p class="payout-account-card__mobile">${escapeHtml(account.mobileNumber || "—")}</p>
        <div class="payout-account-card__bottom">
          <div>
            <span class="payout-account-card__label">Account holder</span>
            <p class="payout-account-card__holder">${escapeHtml(account.accountHolderName || "—")}</p>
          </div>
          <p class="payout-account-card__org">${escapeHtml(orgName)}</p>
        </div>
      </article>
      ${proofRow}
      ${rejectionHtml}
    `;

    bodyEl.querySelector("[data-proof-url]")?.addEventListener("click", (e) => {
        const btn = e.currentTarget;
        openDocumentForView(
            btn.getAttribute("data-proof-url") || "",
            btn.getAttribute("data-proof-name") || "proof"
        );
    });

    const pending = statusKey === WALLET_STATUS.PENDING;

    if (footerEl) {
        footerEl.innerHTML = pending
            ? `<button type="button" class="payout-account-modal__reject-btn" id="donationAccountRejectBtn">Reject</button>
               <button type="button" class="payout-account-modal__verify-btn" id="donationAccountVerifyBtn">Verify</button>
               <button type="button" class="payout-account-modal__close-btn" onclick="closeDonationAccountModal()">Close</button>`
            : `<button type="button" class="payout-account-modal__close-btn" onclick="closeDonationAccountModal()">Close</button>`;
        document
            .getElementById("donationAccountVerifyBtn")
            ?.addEventListener("click", verifyDonationAccountFromModal);
        document
            .getElementById("donationAccountRejectBtn")
            ?.addEventListener("click", openDonationAccountRejectModal);
    }
}

async function viewDonationAccount(orgId, accountId) {
    const modal = document.getElementById("adminDonationAccountModal");
    const backdrop = document.getElementById("adminDonationAccountBackdrop");
    const bodyEl = document.getElementById("adminDonationAccountModalBody");
    const footerEl = document.getElementById("adminDonationAccountModalFooter");
    const titleEl = document.getElementById("adminDonationAccountModalTitle");
    if (!modal || !bodyEl) return;

    currentDonationAccountCtx = {
        orgId: String(orgId || ""),
        accountId: String(accountId || "maya"),
    };

    if (titleEl) titleEl.textContent = "Wallet account";
    bodyEl.innerHTML = `<div class="payout-account-loading">Loading account…</div>`;
    if (footerEl) {
        footerEl.innerHTML = `<button type="button" class="payout-account-modal__close-btn" onclick="closeDonationAccountModal()">Close</button>`;
    }
    if (backdrop) backdrop.hidden = false;
    modal.hidden = false;

    let account = findDonationAccount(orgId, accountId);
    try {
        const snap = await getDoc(receivingAccountRef(orgId, accountId || "maya"));
        if (snap.exists()) {
            account = {
                ...(account || {}),
                id: snap.id,
                ...snap.data(),
                orgId: orgId || account?.orgId || "",
            };
            patchDonationAccountLocal(orgId, accountId, account);
        }
    } catch (error) {
        console.error("Error loading donation account:", error);
    }

    if (!account) {
        bodyEl.innerHTML = `<div class="payout-account-loading" style="color:#b91c1c">Donation account not found.</div>`;
        return;
    }

    renderDonationAccountModal(account);
}

window.viewDonationAccount = viewDonationAccount;

async function verifyDonationAccountFromModal() {
    if (!currentDonationAccountCtx?.orgId) return;
    const { orgId, accountId } = currentDonationAccountCtx;
    const button = document.getElementById("donationAccountVerifyBtn");
    if (button) button.disabled = true;
    try {
        await adminVerifyMayaAccount(
            orgId,
            accountId,
            auth.currentUser?.email || ""
        );
        invalidateAdminCache(ADMIN_CACHE_KEYS.DONATION_ACCOUNTS);
        invalidateOrgCache(orgId, ORG_CACHE_KEYS.MAYA_WALLET);
        const updated = patchDonationAccountLocal(orgId, accountId, {
            verificationStatus: WALLET_STATUS.VERIFIED,
            rejectionReason: "",
        });
        filterDonationAccounts();
        if (updated) renderDonationAccountModal(updated);
        await adminAlert("Maya wallet verified.", { title: "Verified" });
    } catch (error) {
        console.error(error);
        await adminAlert(error?.message || "Could not verify account.", {
            title: "Verify failed",
        });
        if (button) button.disabled = false;
    }
}

async function confirmDonationAccountReject() {
    if (!currentDonationAccountCtx?.orgId) return;
    const { orgId, accountId } = currentDonationAccountCtx;
    const textarea = document.getElementById("donationAccountRejectReasonInput");
    const err = document.getElementById("donationAccountRejectReasonError");
    const reason = (textarea?.value || "").trim();
    if (!reason) {
        if (err) err.textContent = "A rejection reason is required.";
        textarea?.focus();
        return;
    }
    if (err) err.textContent = "";
    closeDonationAccountRejectModal();
    try {
        await adminRejectMayaAccount(
            orgId,
            accountId,
            reason,
            auth.currentUser?.email || ""
        );
        invalidateAdminCache(ADMIN_CACHE_KEYS.DONATION_ACCOUNTS);
        invalidateOrgCache(orgId, ORG_CACHE_KEYS.MAYA_WALLET);
        const updated = patchDonationAccountLocal(orgId, accountId, {
            verificationStatus: WALLET_STATUS.REJECTED,
            rejectionReason: reason,
        });
        filterDonationAccounts();
        if (updated) renderDonationAccountModal(updated);
    } catch (error) {
        console.error(error);
        await adminAlert(error?.message || "Could not reject account.", {
            title: "Reject failed",
        });
    }
}

function wireDonationAccountModal() {
    const tbody = document.getElementById("donationAccountsTableBody");
    if (tbody && tbody.dataset.wired !== "1") {
        tbody.dataset.wired = "1";
        tbody.addEventListener("click", (e) => {
            const viewBtn = e.target.closest("[data-donation-view]");
            const tr = e.target.closest("tr[data-donation-org]");
            if (!viewBtn && !tr) return;
            e.preventDefault();
            const orgId =
                viewBtn?.getAttribute("data-org-id") ||
                tr?.getAttribute("data-donation-org") ||
                "";
            const accountId =
                viewBtn?.getAttribute("data-account-id") ||
                tr?.getAttribute("data-donation-account") ||
                "maya";
            if (!orgId) return;
            void viewDonationAccount(orgId, accountId);
        });
    }

    document
        .getElementById("donationAccountRejectCancel")
        ?.addEventListener("click", closeDonationAccountRejectModal);
    document
        .getElementById("donationAccountRejectConfirm")
        ?.addEventListener("click", () => {
            void confirmDonationAccountReject();
        });
    document
        .getElementById("donationAccountRejectModal")
        ?.addEventListener("click", (event) => {
            if (event.target === event.currentTarget) {
                closeDonationAccountRejectModal();
            }
        });
    document.addEventListener("keydown", (event) => {
        if (event.key !== "Escape") return;
        const rejectOpen = document
            .getElementById("donationAccountRejectModal")
            ?.classList.contains("is-open");
        if (rejectOpen) {
            closeDonationAccountRejectModal();
            return;
        }
        const modal = document.getElementById("adminDonationAccountModal");
        if (modal && !modal.hidden) closeDonationAccountModal();
    });
}

function filterDonationAccounts() {
    const q = (document.getElementById("donationAccountSearch")?.value || "")
        .toLowerCase()
        .trim();
    const filterType =
        document.getElementById("donationAccountFilter")?.value || "all";
    let filtered = allAdminDonationAccounts.slice();
    if (filterType !== "all") {
        filtered = filtered.filter(
            (a) => String(a.verificationStatus || "") === filterType
        );
    }
    if (q) {
        filtered = filtered.filter((a) =>
            [a.orgName, a.orgId, a.accountHolderName, a.mobileNumber]
                .filter(Boolean)
                .join(" ")
                .toLowerCase()
                .includes(q)
        );
    }
    renderDonationAccountsTable(filtered);
}

async function loadDonationAccountsData({ force = false } = {}) {
    try {
        const cached = readAdminCache(ADMIN_CACHE_KEYS.DONATION_ACCOUNTS);
        if (
            !force &&
            isAdminCacheFresh(ADMIN_CACHE_KEYS.DONATION_ACCOUNTS) &&
            Array.isArray(cached?.payload) &&
            cached.payload.length > 0
        ) {
            allAdminDonationAccounts = cached.payload;
            filterDonationAccounts();
            return;
        }
        const tbody = document.getElementById("donationAccountsTableBody");
        if (tbody && (!allAdminDonationAccounts.length || force)) {
            tbody.innerHTML =
                '<tr><td colspan="5" class="text-center text-muted">Loading accounts…</td></tr>';
        }
        const list = await adminCachedFetch(
            ADMIN_CACHE_KEYS.DONATION_ACCOUNTS,
            async () => {
                const accounts = await loadAllReceivingAccounts();
                const mayaOnly = accounts.filter(
                    (a) =>
                        String(a.provider || "maya").toLowerCase() === "maya" ||
                        a.id === "maya"
                );
                const orgIds = mayaOnly.map((a) => a.orgId).filter(Boolean);
                const nameMap = await buildOrganizationNameMap(orgIds);
                return mayaOnly
                    .map((a) => ({
                        ...a,
                        orgName:
                            a.orgName ||
                            nameMap.get(a.orgId) ||
                            a.orgId ||
                            "Unknown",
                    }))
                    .sort((a, b) => {
                        const aPending =
                            String(a.verificationStatus) ===
                            WALLET_STATUS.PENDING
                                ? 0
                                : 1;
                        const bPending =
                            String(b.verificationStatus) ===
                            WALLET_STATUS.PENDING
                                ? 0
                                : 1;
                        if (aPending !== bPending) return aPending - bPending;
                        return String(a.orgName || "").localeCompare(
                            String(b.orgName || "")
                        );
                    });
            },
            { force: force || !(cached?.payload?.length > 0), maxAgeMs: ADMIN_FRESH_MS }
        );
        allAdminDonationAccounts = Array.isArray(list) ? list : [];
        filterDonationAccounts();
    } catch (error) {
        console.error("Error loading donation accounts:", error);
        const tbody = document.getElementById("donationAccountsTableBody");
        if (tbody) {
            tbody.innerHTML =
                '<tr><td colspan="5" class="text-center text-danger">Error loading accounts</td></tr>';
        }
    }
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
        case "pending":
        case "pending_approval":
        case "submitted":
            return "admin-mission-status admin-mission-status--pending";
        case "open":
        case "approved":
        case "published":
        case "active":
        case "ongoing":
        case "in progress":
        case "in_progress":
        case "upcoming":
        case "scheduled":
            return "admin-mission-status admin-mission-status--open";
        case "completed":
        case "done":
            return "admin-mission-status admin-mission-status--completed";
        case "rejected":
        case "cancelled":
        case "canceled":
            return "admin-mission-status admin-mission-status--rejected";
        case "closed":
        case "full":
            return "admin-mission-status admin-mission-status--closed";
        default:
            return "admin-mission-status admin-mission-status--default";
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
    if (Array.isArray(readAdminCache(ADMIN_CACHE_KEYS.MISSIONS)?.payload)) return;
    clearAdminTabLoaded("missions");
    void loadMissionsData({ force: true });
});