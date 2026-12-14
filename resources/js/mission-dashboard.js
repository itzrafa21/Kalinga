import { auth, db } from "./firebase";
import {
    collection,
    getDocs,
    query,
    orderBy,
    doc,
    deleteDoc,
    setDoc,
    updateDoc,
    getDoc,
    where,
} from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";
import { assertOrgVerified } from "./org-verification.js";
import { computeMissionPointsPayload } from "./mission-type-points.js";
import { awardMissionPoints } from "./volunteer-recognition.js";
import {
    blockPageContent,
    requireOrgPageAccess,
    sessionCan,
} from "./org-session.js";
import {
    ORG_CACHE_KEYS,
    NAV_FRESH_MS,
    readOrgCache,
    writeOrgCache,
    isOrgCacheStale,
    isOrgCacheFresh,
    invalidateOrgCache,
    missionDetailCacheKey,
    isLoadingTableHtml,
    tableHtmlForCache,
} from "./org-data-cache.js";
import {
    parseSortableDateMs,
    compareDateMs,
    wireDateSortHeader,
} from "./table-date-sort.js";
import {
    wireOrgTableRowClick,
    createOrgTablePagination,
} from "./org-table-behavior.js";
import { resolveMissionDisplayStatus } from "./mission-status.js";

let CURRENT_USER = null;
let allDashboardMissions = [];
let filteredDashboardMissions = [];
let statusSyncTimer = null;
let dashboardMissionsPagination = null;
/** @type {'created'|'date'} */
let missionSortField = "date";
/** @type {'asc'|'desc'} */
let missionCreatedSortDir = "asc";
/** @type {'asc'|'desc'} */
let missionDateSortDir = "asc";

function getCreatedAtMs(value) {
    return parseSortableDateMs(value);
}

function getCreatedAtParts(value) {
    const ms = getCreatedAtMs(value);
    if (!ms) return { datePart: "—", timePart: "" };
    const d = new Date(ms);
    return {
        datePart: d.toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
            year: "numeric",
        }),
        timePart: d.toLocaleTimeString(undefined, {
            hour: "numeric",
            minute: "2-digit",
        }),
    };
}

function formatCreatedAtLabel(value) {
    const { datePart, timePart } = getCreatedAtParts(value);
    if (!timePart) return datePart;
    return `${datePart}, ${timePart}`;
}

function renderCreatedAtCellHtml(value) {
    const { datePart, timePart } = getCreatedAtParts(value);
    if (!timePart) {
        return `<div class="mission-date-main">${escapeMissionCell(datePart)}</div>`;
    }
    return `
        <div class="mission-date-main">${escapeMissionCell(datePart)}</div>
        <div class="mission-time-sub">${escapeMissionCell(timePart)}</div>`;
}

function normalizeDashboardMission(m = {}) {
    const createdAt = m.createdAt ?? m.submittedAt ?? null;
    const createdAtMs = m.createdAtMs || getCreatedAtMs(createdAt);
    const parts = getCreatedAtParts(createdAtMs || createdAt);
    return {
        ...m,
        createdAt,
        createdAtMs,
        createdAtDate: parts.datePart,
        createdAtTime: parts.timePart,
        createdAtLabel:
            m.createdAtLabel && m.createdAtLabel !== "—"
                ? m.createdAtLabel
                : formatCreatedAtLabel(createdAtMs || createdAt),
    };
}

async function resolveMissionCreatedAt(missionId, mission = {}) {
    const local = mission.createdAt ?? mission.submittedAt ?? null;
    if (getCreatedAtMs(local)) return local;
    try {
        const subSnap = await getDoc(doc(db, "mission_submissions", missionId));
        if (!subSnap.exists()) return local;
        const data = subSnap.data() || {};
        return data.createdAt ?? data.submittedAt ?? local;
    } catch (err) {
        console.warn("[WARN] Could not read mission_submissions.createdAt:", missionId, err);
        return local;
    }
}

function sortMissionsByCreatedAt(missions) {
    return [...missions].sort(
        (a, b) => getCreatedAtMs(b.createdAt) - getCreatedAtMs(a.createdAt)
    );
}

async function refreshMissionDashboard(
    user,
    { silent = false, force = false, syncStatuses = true } = {}
) {
    if (!user) return;
    const fresh = isOrgCacheFresh(user.uid, ORG_CACHE_KEYS.DASHBOARD, NAV_FRESH_MS);
    if (!force && fresh) {
        const cached = readOrgCache(user.uid, ORG_CACHE_KEYS.DASHBOARD);
        if (cached?.payload) {
            applyCachedDashboardMissions(cached.payload);
            return;
        }
    }
    // Never block first paint on status sync — refresh again if statuses change.
    const loadPromise = loadMissions(user, {
        refresh: true,
        force,
        silent,
    });
    if (syncStatuses) {
        void updateMissionStatuses(user).then(async (updated) => {
            if (updated > 0) {
                await loadMissions(user, {
                    refresh: true,
                    force: true,
                    silent: true,
                });
            }
        });
    }
    await loadPromise;
}

onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.href = "/organization/login";
        return;
    }
    if (!(await assertOrgVerified(user))) return;
    const access = await requireOrgPageAccess(user);
    if (!access) return;
    if (!sessionCan(access.session, "missions")) {
        blockPageContent(
            "Your account does not include Mission Management access. Ask the organization owner to update your rights."
        );
        return;
    }

    const actor = access.actor;
    console.log("[SUCCESS] User logged in:", access.session.authUid, "org:", actor.uid);
    CURRENT_USER = actor;

    initMissionFilters();
    initMissionDateSort();
    ensureDashboardMissionsPagination();
    wireOrgTableRowClick("#missionsBody");

    // Hide create actions when the user cannot create missions.
    if (!sessionCan(access.session, "missions", "create")) {
        document
            .querySelectorAll(
                'a[href="/missions/create"], #createMissionBtn, .btn-create-mission'
            )
            .forEach((el) => {
                el.style.display = "none";
            });
    }

    const cached = readOrgCache(actor.uid, ORG_CACHE_KEYS.DASHBOARD);
    if (cached?.payload) {
        applyCachedDashboardMissions(cached.payload);
        void updateMissionStatuses(actor).then(async (updated) => {
            if (updated > 0) {
                await refreshMissionDashboard(actor, {
                    silent: true,
                    force: true,
                    syncStatuses: false,
                });
            }
        });
    } else {
        await refreshMissionDashboard(actor, { silent: false, force: true });
    }

    if (statusSyncTimer) clearInterval(statusSyncTimer);
    statusSyncTimer = setInterval(async () => {
        if (!CURRENT_USER) return;
        const updated = await updateMissionStatuses(CURRENT_USER);
        if (updated > 0) {
            await refreshMissionDashboard(CURRENT_USER, {
                silent: true,
                force: true,
                syncStatuses: false,
            });
        }
    }, 5 * 60 * 1000);
});

function missionWasClosedByReport(data = {}) {
    const status = String(data?.status || "").trim().toLowerCase();
    const workflow = String(data?.workflowStatus || "").trim().toLowerCase();
    const enforcement = String(data?.reportEnforcement || "").trim().toLowerCase();
    return (
        status === "deactivated" ||
        workflow === "deactivated" ||
        enforcement === "deactivate" ||
        enforcement === "deactivated"
    );
}

async function loadReportClosedMissionIds(orgId) {
    const ids = new Set();
    if (!orgId) return ids;
    try {
        const snap = await getDocs(
            query(collection(db, "reports"), where("orgId", "==", orgId))
        );
        snap.docs.forEach((reportDoc) => {
            const data = reportDoc.data() || {};
            const decision = String(data.decision || "").trim().toLowerCase();
            if (decision !== "deactivate" && decision !== "deactivated") return;
            const kind = String(data.targetType || data.type || "").trim().toLowerCase();
            if (kind && !kind.includes("mission")) return;
            const targetId = String(data.targetId || "").trim();
            if (targetId) ids.add(targetId);
        });
    } catch (err) {
        console.warn("[WARN] report-closed missions:", err);
    }
    return ids;
}

async function persistReportClosure(orgId, missionId) {
    const payload = {
        status: "deactivated",
        workflowStatus: "deactivated",
        reportEnforcement: "deactivate",
        closedAt: new Date(),
        closedReason: "Deactivated by an admin from a report.",
        lastStatusUpdate: new Date(),
    };
    try {
        await updateDoc(doc(db, "organizations", orgId, "missions", missionId), payload);
    } catch (err) {
        console.warn("[WARN] close org mission after report:", missionId, err);
    }
    try {
        await updateDoc(doc(db, "mission_submissions", missionId), payload);
    } catch (err) {
        console.warn("[WARN] close mission submission after report:", missionId, err);
    }
}

async function missionWithSubmissionStatus(missionId, mission) {
    try {
        const subSnap = await getDoc(doc(db, "mission_submissions", missionId));
        if (!subSnap.exists()) return mission;
        const sub = subSnap.data() || {};
        if (
            missionWasClosedByReport(sub) ||
            resolveMissionDisplayStatus(mission) === "Pending"
        ) {
            return {
                ...mission,
                status: sub.status || mission.status,
                workflowStatus: sub.workflowStatus || mission.workflowStatus,
                reportEnforcement: sub.reportEnforcement || mission.reportEnforcement || "",
            };
        }
    } catch (err) {
        console.warn("[WARN] Could not read mission submission status:", missionId, err);
    }
    return mission;
}

async function updateMissionStatuses(user) {
    try {
        console.log("[INFO] Updating mission statuses...");

        const missionsRef = collection(db, "organizations", user.uid, "missions");
        const snapshot = await getDocs(missionsRef);
        const closedByReport = await loadReportClosedMissionIds(user.uid);

        let updatedCount = 0;

        for (const docSnap of snapshot.docs) {
            const stored = docSnap.data();
            const missionId = docSnap.id;
            const mission = await missionWithSubmissionStatus(missionId, stored);
            const reportClosed =
                closedByReport.has(missionId) ||
                missionWasClosedByReport(mission) ||
                missionWasClosedByReport(stored);

            if (reportClosed) {
                await archiveReportClosedMission(user.uid, missionId, {
                    ...stored,
                    ...mission,
                });
                updatedCount++;
                continue;
            }

            const displayStatus = resolveMissionDisplayStatus(mission);
            const isPending = displayStatus === "Pending";

// Still waiting for approval. Once the mission is open, follow the schedule.
if (isPending) {
    const endDate = mission.endDate || mission.date;
    if (!endDate || !mission.endTime) continue;

    let endDateTime;
    try {
        if (
            mission.endTime.includes("AM") ||
            mission.endTime.includes("PM")
        ) {
            endDateTime = parse12HourTime(endDate, mission.endTime);
        } else {
            endDateTime = new Date(`${endDate}T${mission.endTime}`);
        }
    } catch {
        continue;
    }

    if (
        Number.isNaN(endDateTime.getTime()) ||
        new Date() <= endDateTime
    ) {
        continue; // still upcoming or ongoing — keep Pending
    }

    console.log(
        `[INFO] Auto-closing expired pending mission ${missionId}`
    );

    await closePendingApplicationsForMission(missionId);

    const closedPayload = {
        status: "Closed",
        lastStatusUpdate: new Date(),
        autoClosedReason:
            "Mission schedule ended while still pending admin approval.",
    };

    try {
        await updateDoc(
            doc(db, "mission_submissions", missionId),
            {
                ...closedPayload,
                workflowStatus: "closed",
            }
        );
    } catch (error) {
        console.log(
            "[WARNING] Could not update mission_submissions:",
            error
        );
    }

    await updateDoc(
        doc(db, "organizations", user.uid, "missions", missionId),
        closedPayload
    );

    await moveMissionToHistory(user.uid, missionId, {
        ...mission,
        ...closedPayload,
    });

    updatedCount++;
    continue;
}

            const newStatus = calculateMissionStatus(mission);

            if (newStatus === "Completed") {
                await closePendingApplicationsForMission(missionId);
            }

            if (newStatus !== stored.status) {
                console.log(
                    `[INFO] Updating mission ${missionId}: ${mission.status} → ${newStatus}`
                );

                await updateDoc(
                    doc(db, "organizations", user.uid, "missions", missionId),
                    {
                        status: newStatus,
                        lastStatusUpdate: new Date(),
                    }
                );

                updatedCount++;
            }
        }

        console.log(`[SUCCESS] Updated ${updatedCount} mission statuses`);
        if (updatedCount > 0) {
            invalidateOrgCache(user.uid, ORG_CACHE_KEYS.DASHBOARD);
            invalidateOrgCache(user.uid, ORG_CACHE_KEYS.ORG_MISSIONS_MAP);
        }
        return updatedCount;
    } catch (error) {
        console.error("[ERROR] Error updating mission statuses:", error);
        return 0;
    }
}

function calculateMissionStatus(mission) {
    const now = new Date();
    const startDate = mission.date;
    const endDate = mission.endDate || mission.date;
    const startTime = mission.startTime;
    const endTime = mission.endTime;

    if (!startDate || !endDate || !startTime || !endTime) {
        return mission.status;
    }

    try {
        let missionDateTime;
        let endDateTime;

        if (startTime.includes("AM") || startTime.includes("PM")) {
            missionDateTime = parse12HourTime(startDate, startTime);
        } else {
            missionDateTime = new Date(`${startDate}T${startTime}`);
        }

        if (endTime.includes("AM") || endTime.includes("PM")) {
            endDateTime = parse12HourTime(endDate, endTime);
        } else {
            endDateTime = new Date(`${endDate}T${endTime}`);
        }

        if (endDateTime < missionDateTime) {
            endDateTime = new Date(endDateTime.getTime() + 24 * 60 * 60 * 1000);
        }

        if (now < missionDateTime) return "Open";
        if (now >= missionDateTime && now <= endDateTime) return "Ongoing";
        return "Completed";
    } catch (error) {
        console.error("[ERROR] Error calculating mission status:", error);
        return mission.status;
    }
}

async function closePendingApplicationsForMission(missionId) {
    const reason =
        "Mission has ended. This application was closed automatically.";
    const payload = {
        status: "closed",
        closedAt: new Date(),
        closeReason: reason,
        updatedAt: new Date(),
    };

    try {
        const orgId = auth.currentUser?.uid;
        if (orgId) {
            const subSnap = await getDocs(
                collection(
                    db,
                    "organizations",
                    orgId,
                    "missions",
                    missionId,
                    "applications"
                )
            );
            for (const appDoc of subSnap.docs) {
                if ((appDoc.data().status || "").toLowerCase() !== "pending") continue;
                await updateDoc(appDoc.ref, payload);
            }
        }
    } catch (e) {
        console.warn("[WARNING] close pending subcollection apps", missionId, e);
    }

    try {
        const rootQ = query(
            collection(db, "applications"),
            where("missionId", "==", missionId)
        );
        const rootSnap = await getDocs(rootQ);
        for (const appDoc of rootSnap.docs) {
            if ((appDoc.data().status || "").toLowerCase() !== "pending") continue;
            await updateDoc(appDoc.ref, payload);
        }
    } catch (e) {
        console.warn("[WARNING] close pending root apps", missionId, e);
    }
}

function parse12HourTime(date, time12hr) {
    const [time, period] = time12hr.split(" ");
    const [hours, minutes] = time.split(":");

    let hour24 = parseInt(hours, 10);

    if (period === "AM") {
        if (hour24 === 12) hour24 = 0;
    } else if (period === "PM") {
        if (hour24 !== 12) hour24 += 12;
    }

    return new Date(`${date}T${hour24.toString().padStart(2, "0")}:${minutes}`);
}

function escapeMissionCell(text) {
    const s = String(text ?? "");
    return s
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function normalizeMissionStatus(status) {
    return (status || "").toLowerCase();
}

function getMissionStatusClass(status) {
    const normalizedStatus = normalizeMissionStatus(status);
    switch (normalizedStatus) {
        case "open":
            return "mission-status--open";
        case "ongoing":
            return "mission-status--ongoing";
        case "completed":
            return "mission-status--completed";
        case "pending":
            return "mission-status--pending";
        case "rejected":
            return "mission-status--rejected";
        case "closed":
            return "mission-status--closed";
        case "deactivated":
            return "mission-status--deactivated";
        default:
            return "mission-status--default";
    }
}

function formatMissionDate(mission) {
    const raw = mission.date || mission.endDate;
    if (!raw) return "—";
    const d = new Date(`${raw}T12:00:00`);
    if (Number.isNaN(d.getTime())) return String(raw);
    return d.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
    });
}

function formatMissionTimeLabel(t) {
    if (!t || t === "N/A") return "";
    const raw = String(t).trim();
    if (/am|pm/i.test(raw)) return raw;
    const match = raw.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
    if (!match) return raw;
    let h = parseInt(match[1], 10);
    const minutes = match[2];
    if (Number.isNaN(h) || h < 0 || h > 23) return raw;
    const period = h >= 12 ? "PM" : "AM";
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${minutes} ${period}`;
}

function formatMissionTimeRange(mission) {
    const start = formatMissionTimeLabel(mission.startTime);
    const end = formatMissionTimeLabel(mission.endTime);
    if (start && end) return `${start} – ${end}`;
    return start || end || "";
}

function formatLocationShort(mission) {
    const raw = String(mission.location || "").trim();
    if (!raw) return "—";
    const idx = raw.indexOf(",");
    return idx > 0 ? raw.slice(0, idx).trim() : raw;
}

function isApprovedSignupStatus(status) {
    const st = (status || "").toLowerCase();
    return st === "approved" || st === "accepted";
}

async function countApprovedForMission(missionId, orgId) {
    const keys = new Set();

    const addIfApproved = (data, docId) => {
        if (!isApprovedSignupStatus(data.status)) return;
        const u = data.userId;
        keys.add(u ? `u:${u}` : `d:${docId}`);
    };

    if (orgId) {
        try {
            const sub = await getDocs(
                collection(
                    db,
                    "organizations",
                    orgId,
                    "missions",
                    missionId,
                    "applications"
                )
            );
            sub.forEach((d) => addIfApproved(d.data(), d.id));
        } catch {
            /* ignore */
        }

        try {
            const rosterSnap = await getDocs(
                collection(
                    db,
                    "organizations",
                    orgId,
                    "missions",
                    missionId,
                    "volunteers"
                )
            );
            rosterSnap.forEach((d) => {
                const data = d.data();
                addIfApproved({ ...data, userId: data.userId || d.id }, d.id);
            });
        } catch {
            /* ignore */
        }
    }

    return keys.size;
}

function showMissionsLoading() {
    const tbody = document.getElementById("missionsBody");
    if (!tbody) return;
    // Keep hydrate/cache paint; cold path stays empty until rows render.
    if (tbody.innerHTML.trim() && !isLoadingTableHtml(tbody.innerHTML)) {
        return;
    }
    tbody.innerHTML = "";
}

function updateDashboardStats(missions) {
    const totalEl = document.getElementById("totalMissions");
    const ongoingEl = document.getElementById("ongoingMissions");
    const pendingEl = document.getElementById("pendingMissions");

    const ongoingCount = missions.filter(
        (m) => normalizeMissionStatus(m.status) === "ongoing"
    ).length;

    const pendingCount = missions.filter(
        (m) => normalizeMissionStatus(m.status) === "pending"
    ).length;

    if (totalEl) totalEl.textContent = String(missions.length);
    if (ongoingEl) ongoingEl.textContent = String(ongoingCount);
    if (pendingEl) pendingEl.textContent = String(pendingCount);
}

function renderMissionsTable(missions) {
    const tbody = document.getElementById("missionsBody");
    if (!tbody) return;

    if (missions.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="7">
                    <div class="missions-empty">
                        <i class="bi bi-journal-x" aria-hidden="true"></i>
                        <h4>No missions found</h4>
                        <p>Try adjusting your search or filters.</p>
                    </div>
                </td>
            </tr>`;
        return;
    }

    tbody.innerHTML = missions
        .map((m) => {
            const statusLabel = m.status || "N/A";
            const needed = Math.max(0, parseInt(m.volunteersNeeded, 10) || 0);
            const signedUp = m.signedUp ?? 0;
            const detailsUrl = `/missions/details?id=${encodeURIComponent(m.id)}`;
            const autoAcceptBadge = m.autoAcceptVolunteers
                ? `<span class="mission-tag" title="Auto-accept volunteers">Auto-accept</span>`
                : "";

            const timeSub = m.timeLabel
                ? `<div class="mission-time-sub">${escapeMissionCell(m.timeLabel)}</div>`
                : "";

            return `
                <tr data-status="${escapeMissionCell(normalizeMissionStatus(statusLabel))}">
                    <td class="col-created">${renderCreatedAtCellHtml(
                        m.createdAtMs || m.createdAt
                    )}</td>
                    <td class="col-date">
                        <div class="mission-date-main">${escapeMissionCell(m.dateLabel)}</div>
                        ${timeSub}
                    </td>
                    <td class="col-mission">
                        <a href="${detailsUrl}" class="mission-name-link">${escapeMissionCell(m.missionName || "Untitled")}</a>
                        <div class="mission-location-sub">${escapeMissionCell(m.locationShort)}</div>
                    </td>
                    <td class="col-type">${escapeMissionCell(m.type || "—")}</td>
                    <td class="col-volunteers">
                        <div class="volunteers-cell">
                            <span class="volunteer-progress">${signedUp} / ${needed}</span>
                            ${autoAcceptBadge}
                        </div>
                    </td>
                    <td class="col-status">
                        <span class="mission-status ${getMissionStatusClass(statusLabel)}">${escapeMissionCell(statusLabel)}</span>
                    </td>
                    <td class="col-actions">
                        <a href="${detailsUrl}" class="btn btn-sm btn-outline-info" title="View mission">View</a>
                    </td>
                </tr>`;
        })
        .join("");
}

function ensureDashboardMissionsPagination() {
    if (dashboardMissionsPagination) return dashboardMissionsPagination;
    dashboardMissionsPagination = createOrgTablePagination({
        getItems: () => filteredDashboardMissions,
        renderPage: (pageItems) => renderMissionsTable(pageItems),
        pageSizeSelectId: "dashboardMissionsPageSize",
        prevBtnId: "dashboardMissionsPrevPage",
        nextBtnId: "dashboardMissionsNextPage",
        pageInfoId: "dashboardMissionsPageInfo",
        countTextId: "dashboardMissionsCountText",
        noun: "missions",
        initialPageSize: 10,
    });
    return dashboardMissionsPagination;
}

function applyMissionFilters({ keepPage = false } = {}) {
    const searchEl = document.getElementById("missionSearch");
    const filterEl = document.getElementById("missionStatusFilter");
    const term = (searchEl?.value || "").toLowerCase().trim();
    const statusFilter = (filterEl?.value || "all").toLowerCase();

    let list = [...allDashboardMissions];

    if (statusFilter !== "all") {
        list = list.filter(
            (m) => normalizeMissionStatus(m.status) === statusFilter
        );
    }

    if (term) {
        list = list.filter((m) => {
            const haystack = [
                m.missionName,
                m.type,
                m.locationShort,
                m.status,
            ]
                .join(" ")
                .toLowerCase();
            return haystack.includes(term);
        });
    }

    const sortDir =
        missionSortField === "created"
            ? missionCreatedSortDir
            : missionDateSortDir;
    list.sort((a, b) => {
        if (missionSortField === "created") {
            return compareDateMs(
                a.createdAtMs ?? getCreatedAtMs(a.createdAt),
                b.createdAtMs ?? getCreatedAtMs(b.createdAt),
                sortDir
            );
        }
        return compareDateMs(
            a.dateMs ?? parseSortableDateMs(a.date || a.dateLabel),
            b.dateMs ?? parseSortableDateMs(b.date || b.dateLabel),
            sortDir
        );
    });

    filteredDashboardMissions = list;
    ensureDashboardMissionsPagination().paint({ keepPage });
}

function initMissionDateSort() {
    wireDateSortHeader(document.getElementById("missionCreatedSortHeader"), {
        getDir: () => missionCreatedSortDir,
        setDir: (d) => {
            missionCreatedSortDir = d === "desc" ? "desc" : "asc";
            missionSortField = "created";
        },
        onSort: () => applyMissionFilters(),
    });
    wireDateSortHeader(document.getElementById("missionDateSortHeader"), {
        getDir: () => missionDateSortDir,
        setDir: (d) => {
            missionDateSortDir = d === "desc" ? "desc" : "asc";
            missionSortField = "date";
        },
        onSort: () => applyMissionFilters(),
    });
}

function initMissionFilters() {
    const searchEl = document.getElementById("missionSearch");
    const filterEl = document.getElementById("missionStatusFilter");

    if (searchEl && !searchEl.dataset.bound) {
        searchEl.dataset.bound = "1";
        searchEl.addEventListener("input", applyMissionFilters);
    }

    if (filterEl && !filterEl.dataset.bound) {
        filterEl.dataset.bound = "1";
        filterEl.addEventListener("change", applyMissionFilters);
    }
}

async function buildDashboardMission(user, docSnap, today, closedByReport = new Set()) {
    const mission = docSnap.data();
    const missionId = docSnap.id;
    const normalizedStatus = normalizeMissionStatus(mission.status);
    const statusSource = await missionWithSubmissionStatus(missionId, mission);
    const reportClosed =
        closedByReport.has(missionId) ||
        missionWasClosedByReport(mission) ||
        missionWasClosedByReport(statusSource);

    if (reportClosed) {
        void archiveReportClosedMission(user.uid, missionId, {
            ...mission,
            ...statusSource,
        });
        return null;
    }

    if (normalizedStatus === "rejected") {
        void moveMissionToHistory(user.uid, missionId, mission);
        return null;
    }

    if (shouldMoveMissionToHistory(mission, today)) {
        void moveMissionToHistory(user.uid, missionId, mission);
        return null;
    }

    const signedUp = await countApprovedForMission(missionId, user.uid);
    const createdAt = await resolveMissionCreatedAt(missionId, mission);

    return normalizeDashboardMission({
        id: missionId,
        orgId: user.uid,
        organizationId: user.uid,
        missionName: mission.missionName || mission.name || "Untitled",
        type: mission.type || "—",
        status: reportClosed ? "Closed" : resolveMissionDisplayStatus(statusSource),
        workflowStatus: reportClosed ? "closed" : mission.workflowStatus || "",
        volunteersNeeded: mission.volunteers ?? 0,
        volunteers: mission.volunteers ?? 0,
        signedUp,
        date: mission.date || mission.endDate || "",
        endDate: mission.endDate || mission.date || "",
        dateLabel: formatMissionDate(mission),
        dateMs: parseSortableDateMs(mission.date || mission.endDate || ""),
        startTime: mission.startTime || mission.start_time || "",
        endTime: mission.endTime || mission.end_time || "",
        timeLabel: formatMissionTimeRange(mission),
        location: mission.location || mission.address || "",
        locationShort: formatLocationShort(mission),
        latitude: mission.latitude,
        longitude: mission.longitude,
        coverageRadiusMeters: mission.coverageRadiusMeters,
        missionPoints: mission.missionPoints,
        pointsMultiplier: mission.pointsMultiplier,
        durationHours: mission.durationHours,
        autoAcceptVolunteers: mission.autoAcceptVolunteers === true,
        createdAt,
    });
}

function getDashboardStatsSnapshot(missions) {
    return {
        total: missions.length,
        ongoing: missions.filter(
            (m) => normalizeMissionStatus(m.status) === "ongoing"
        ).length,
        pending: missions.filter(
            (m) => normalizeMissionStatus(m.status) === "pending"
        ).length,
    };
}

function saveDashboardCache(orgId) {
    const tbody = document.getElementById("missionsBody");
    writeOrgCache(orgId, ORG_CACHE_KEYS.DASHBOARD, {
        missions: allDashboardMissions,
        tableHtml: tableHtmlForCache(tbody?.innerHTML),
        stats: getDashboardStatsSnapshot(allDashboardMissions),
    });

    // Seed mission-detail caches so View details paints instantly (keep ready payloads).
    for (const m of allDashboardMissions) {
        const missionId = m?.id;
        if (!missionId) continue;
        const key = missionDetailCacheKey(missionId);
        const existing = readOrgCache(orgId, key)?.payload || {};
        const hasReadyDetails =
            existing.ready === true && Boolean(existing.mission);
        const seededMission = hasReadyDetails
            ? existing.mission
            : {
                  ...(existing.mission || {}),
                  ...m,
                  id: missionId,
                  orgId: m.orgId || existing.mission?.orgId || orgId,
                  organizationId:
                      m.organizationId ||
                      existing.mission?.organizationId ||
                      orgId,
                  location:
                      existing.mission?.location ||
                      m.location ||
                      m.locationShort ||
                      "",
                  startTime:
                      existing.mission?.startTime ||
                      m.startTime ||
                      "",
                  endTime: existing.mission?.endTime || m.endTime || "",
                  missionPoints:
                      existing.mission?.missionPoints ?? m.missionPoints,
              };
        writeOrgCache(orgId, key, {
            missionId,
            mission: seededMission,
            inHistory: hasReadyDetails ? Boolean(existing.inHistory) : false,
            volunteers: Array.isArray(existing.volunteers)
                ? existing.volunteers
                : [],
            signedUp:
                existing.signedUp ??
                m.signedUp ??
                m.volunteersSignedUp ??
                0,
            announcements: existing.announcements,
            ready: hasReadyDetails,
        });
    }
}

function applyCachedDashboardMissions(payload) {
    allDashboardMissions = (payload.missions || []).map(normalizeDashboardMission);
    updateDashboardStats(allDashboardMissions);

    const tbody = document.getElementById("missionsBody");
    const cachedHtml = payload.tableHtml || "";
    if (
        tbody &&
        cachedHtml &&
        !isLoadingTableHtml(cachedHtml) &&
        cachedHtml.includes("col-created")
    ) {
        tbody.innerHTML = cachedHtml;
        return;
    }
    applyMissionFilters();
}

async function loadMissions(user, { silent = false, force = false, refresh = true } = {}) {
    const missionsTableBody = document.getElementById("missionsBody");
    if (!missionsTableBody) return;

    const cached = readOrgCache(user.uid, ORG_CACHE_KEYS.DASHBOARD);
    const hasCache = cached !== null;

    if (hasCache) {
        applyCachedDashboardMissions(cached.payload);
    } else if (!silent) {
        showMissionsLoading();
    }

    const stillShowingLoading =
        missionsTableBody &&
        isLoadingTableHtml(missionsTableBody.innerHTML);

    if (hasCache && !force && !refresh && !stillShowingLoading) {
        return;
    }

    if (
        hasCache &&
        !force &&
        !refresh &&
        !stillShowingLoading &&
        !isOrgCacheStale(user.uid, ORG_CACHE_KEYS.DASHBOARD)
    ) {
        return;
    }

    const missionsRef = collection(db, "organizations", user.uid, "missions");
    const today = new Date();
    const closedByReport = await loadReportClosedMissionIds(user.uid);

    const applySnapshot = async (snapshot) => {
        if (snapshot.empty) {
            allDashboardMissions = [];
            updateDashboardStats([]);
            renderMissionsTable([]);
            saveDashboardCache(user.uid);
            return;
        }

        const results = await Promise.all(
            snapshot.docs.map((docSnap) =>
                buildDashboardMission(user, docSnap, today, closedByReport)
            )
        );

        allDashboardMissions = sortMissionsByCreatedAt(results.filter(Boolean));
        updateDashboardStats(allDashboardMissions);
        applyMissionFilters();
        saveDashboardCache(user.uid);
        console.log(`[SUCCESS] Loaded ${allDashboardMissions.length} missions`);
    };

    try {
        const snapshot = await getDocs(
            query(missionsRef, orderBy("createdAt", "desc"))
        );
        await applySnapshot(snapshot);
    } catch (error) {
        console.warn("[WARN] orderBy(createdAt) failed, loading without index:", error);
        try {
            const snapshot = await getDocs(missionsRef);
            await applySnapshot(snapshot);
        } catch (fallbackError) {
            console.error("Error fetching missions: ", fallbackError);
            if (!hasCache || isLoadingTableHtml(missionsTableBody.innerHTML)) {
                missionsTableBody.innerHTML = `
            <tr>
                <td colspan="7" class="missions-error-cell">Could not load missions. Please refresh the page.</td>
            </tr>`;
            }
        }
    }
}

function shouldMoveMissionToHistory(mission, today) {
    const status = normalizeMissionStatus(mission.status);
    // Allow pending missions to move to history once end time has passed

    const endDate = mission.endDate || mission.date;
    if (!endDate || !mission.endTime) return false;

    try {
        let missionEndDateTime;

        if (mission.endTime.includes("AM") || mission.endTime.includes("PM")) {
            missionEndDateTime = parse12HourTime(endDate, mission.endTime);
        } else {
            missionEndDateTime = new Date(`${endDate}T${mission.endTime}`);
        }

        return today.getTime() > missionEndDateTime.getTime();
    } catch (error) {
        console.error("Error checking mission end time:", error);
        return false;
    }
}

function isMissionInFuture(mission) {
    if (!mission.date || !mission.startTime) return false;

    try {
        let missionStartDateTime;

        if (mission.startTime.includes("AM") || mission.startTime.includes("PM")) {
            missionStartDateTime = parse12HourTime(mission.date, mission.startTime);
        } else {
            missionStartDateTime = new Date(`${mission.date}T${mission.startTime}`);
        }

        return missionStartDateTime > new Date();
    } catch (error) {
        console.error("Error checking mission future status:", error);
        return false;
    }
}

function historyStatusForMove(mission = {}, orgData = null) {
    if (missionWasClosedByReport(mission) || missionWasClosedByReport(orgData || {})) {
        return "deactivated";
    }
    const current = orgData?.status || mission.status || "";
    if (String(current).toLowerCase() === "pending") return "Closed";
    return current;
}

async function archiveReportClosedMission(orgId, missionId, mission) {
    const closedMission = {
        ...mission,
        status: "deactivated",
        workflowStatus: "deactivated",
        reportEnforcement: mission.reportEnforcement || "deactivate",
        closedReason:
            mission.closedReason ||
            "Deactivated by an admin from a report.",
    };
    await persistReportClosure(orgId, missionId);
    await moveMissionToHistory(orgId, missionId, closedMission);
}

async function moveMissionToHistory(orgId, missionId, mission) {
    try {
        const historyRef = doc(db, "organizations", orgId, "history", missionId);

        let payload = {
            ...mission,
            status: historyStatusForMove(mission),
            movedToHistoryAt: new Date(),
        };

        try {
            const orgSnap = await getDoc(
                doc(db, "organizations", orgId, "missions", missionId)
            );
            if (orgSnap.exists()) {
                const orgData = orgSnap.data();
                payload = {
                    ...mission,
                    ...orgData,
                    status: historyStatusForMove(mission, orgData),
                    movedToHistoryAt: new Date(),
                };
            }
        } catch (e) {
            console.warn("[WARNING] Could not read org mission for merge:", missionId, e);
        }

        if (
            (payload.missionPoints == null || payload.missionPoints === "") &&
            payload.type
        ) {
            const pointsFields = await computeMissionPointsPayload(payload);
            const { basePoints: _legacyBase, ...withoutBase } = payload;
            payload = { ...withoutBase, ...pointsFields };
        } else if (payload.basePoints != null) {
            const { basePoints: _legacyBase, ...withoutBase } = payload;
            payload = withoutBase;
        }

        await setDoc(historyRef, payload);
        await awardMissionPoints(orgId, missionId, payload);

        await deleteDoc(doc(db, "organizations", orgId, "missions", missionId));

        invalidateOrgCache(orgId, ORG_CACHE_KEYS.DASHBOARD);
        invalidateOrgCache(orgId, ORG_CACHE_KEYS.HISTORY);
        invalidateOrgCache(orgId, ORG_CACHE_KEYS.VOLUNTEERS);
        invalidateOrgCache(orgId, ORG_CACHE_KEYS.ORG_MISSIONS_MAP);
        invalidateOrgCache(orgId, missionDetailCacheKey(missionId));

        console.log(`[SUCCESS] Mission "${mission.missionName}" moved to history`);
    } catch (error) {
        console.error("[ERROR] Error moving mission to history:", error);
    }
}
