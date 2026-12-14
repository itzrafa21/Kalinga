import { auth, db } from "./firebase";
import { onAuthStateChanged } from "firebase/auth";
import {
    assertOrgVerified,
    getOrgProfileOnce,
} from "./org-verification.js";
import {
    blockPageContent,
    requireOrgPageAccess,
    sessionCan,
} from "./org-session.js";
import {
    collection,
    collectionGroup,
    doc,
    getDoc,
    getDocs,
    query,
    updateDoc,
    where,
} from "firebase/firestore";
import { orgAlert } from "./org-dialog.js";
import { uploadImageToCloudinary } from "./cloudinary-upload.js";
import {
    STORAGE_MISSIONS_SUB,
    STORAGE_USERS_SUB,
    inferMissionIdForOrg,
    applicationBelongsToOrg,
    resolveMissionIdFromApplication,
} from "./application-storage.js";
import {
    computeMissionDurationHours,
    loadPlatformConfig,
    resolveMissionPoints,
    resolveUnlockedBadges,
    resolveVolunteerLevel,
} from "./platform-config.js";
import { donationBadgeStatsForUser } from "./donation-badge-stats.js";
import { leaderboardRanksForUser } from "./leaderboard-badge-stats.js";
import {
    computeGlobalVolunteerStats,
    readStoredProfileStats,
    collectOrgIdHints,
    normalizePersonName,
} from "./volunteer-stats.js";
import {
    readOrgCache,
    writeOrgCache,
    isOrgCacheFresh,
    volunteerDetailCacheKey,
    tableHtmlForCache,
    NAV_FRESH_MS,
    LAST_ORG_UID_KEY,
    ORG_CACHE_KEYS,
} from "./org-data-cache.js";
import {
    parseSortableDateMs,
    compareDateMs,
    wireDateSortHeader,
} from "./table-date-sort.js";

let applicantUserId = null;
let coordinatorOrgId = null;
let cachedVolunteerProfile = null;
/** @type {'asc'|'desc'} */
let vdDateSortDir = "asc";
let orgMissionById = new Map();
let historyMissionIds = new Set();
let applicantApplications = [];
let volunteerStats = {
    missionsCompleted: 0,
    totalHours: 0,
    volunteerLevel: "",
    totalPoints: 0,
    badges: [],
};
const missionHoursCache = new Map();
let volunteerDetailTab = "overview";
let volunteerActivityFilter = "all";
/** @type {'asc'|'desc'} */
let activityDateSortDir = "desc";
let volunteerActivityItems = [];
let volunteerActivityLoading = false;
let cachedOrgDisplayName = "";
let volunteerDetailUiWired = false;

function getUserIdFromUrl() {
    return new URLSearchParams(window.location.search).get("userId");
}

function escapeHtml(text) {
    const s = String(text ?? "");
    return s
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function formatMissionDate(mission) {
    if (!mission) return "—";
    const raw = mission.date || mission.endDate;
    if (!raw) return "—";
    if (typeof raw === "string" && raw.trim()) return raw.trim();
    let d;
    if (typeof raw.toDate === "function") d = raw.toDate();
    else if (raw.seconds != null) d = new Date(raw.seconds * 1000);
    else d = new Date(raw);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
    });
}

function truncateDescription(text, maxLen = 160) {
    const s = String(text ?? "").trim();
    if (!s) return "—";
    if (s.length <= maxLen) return s;
    return `${s.slice(0, maxLen)}…`;
}

function isApprovedStatus(status) {
    const s = (status || "").toLowerCase();
    return s === "approved" || s === "accepted";
}

function isParticipationStatus(status) {
    const s = String(status || "").trim().toLowerCase();
    if (!s) return false;
    return (
        s === "approved" ||
        s === "accepted" ||
        s === "completed" ||
        s === "attended" ||
        s === "joined" ||
        s === "active" ||
        s === "present"
    );
}

function applicationMatchesUser(data = {}, docId = "", userId = "") {
    const uid = String(userId || "").trim();
    if (!uid) return false;
    const candidates = [
        data.userId,
        data.volunteerId,
        data.applicantId,
        data.uid,
        docId,
    ];
    return candidates.some((v) => String(v || "").trim() === uid);
}

function isMissionDataCompleted(mission) {
    if (!mission) return false;
    const st = (mission.status || "").toLowerCase();
    return (
        st === "completed" ||
        mission.movedToHistoryAt != null ||
        mission.pointsAwarded === true
    );
}

/** Mission is finished: in org history, marked completed, or moved to history. */
function isMissionCompleted(missionId) {
    if (historyMissionIds.has(missionId)) return true;
    const mission = orgMissionById.get(missionId);
    if (!mission) return false;
    const st = (mission.status || "").toLowerCase();
    return st === "completed" || mission.movedToHistoryAt != null;
}

function missionBelongsToOrg(mission, orgId) {
    if (!mission || !orgId) return false;
    const oid = mission.orgId || mission.organizationId || "";
    return !oid || oid === orgId;
}

function normalizeMissionDoc(data, fallbackOrgId = "") {
    return {
        ...data,
        missionName:
            data.missionName || data.name || data.title || "Mission",
        orgId:
            data.orgId || data.organizationId || fallbackOrgId || "",
    };
}

async function fetchMissionDoc(orgId, missionId) {
    const oid = String(orgId || "").trim();
    const refs = [];
    if (oid) {
        refs.push(
            doc(db, "organizations", oid, "missions", missionId),
            doc(db, "organizations", oid, "history", missionId)
        );
    }
    refs.push(doc(db, "mission_submissions", missionId));
    for (const ref of refs) {
        try {
            const snap = await getDoc(ref);
            if (snap.exists()) {
                const data = snap.data();
                if (ref.path.includes("/history/")) {
                    historyMissionIds.add(missionId);
                }
                return normalizeMissionDoc(data, oid || orgId);
            }
        } catch (err) {
            console.warn("[WARN] fetchMissionDoc:", ref.path, err);
        }
    }
    return null;
}

/** Try submission + every known org (history/missions) — completed docs often live only under org. */
async function fetchMissionDocExpanded(missionId, primaryOrgId, orgHints = []) {
    const hints = new Set();
    const addHint = (id) => {
        const s = String(id || "").trim();
        if (s) hints.add(s);
    };
    addHint(primaryOrgId);
    for (const h of orgHints) addHint(h);

    try {
        const subSnap = await getDoc(doc(db, "mission_submissions", missionId));
        if (subSnap.exists()) {
            const data = subSnap.data();
            addHint(data.orgId || data.organizationId);
            if (isMissionDataCompleted(data)) {
                return normalizeMissionDoc(data);
            }
        }
    } catch (err) {
        console.warn("[WARN] fetchMissionDocExpanded submission:", missionId, err);
    }

    for (const oid of hints) {
        const mission = await fetchMissionDoc(oid, missionId);
        if (mission) return mission;
    }

    try {
        const subSnap = await getDoc(doc(db, "mission_submissions", missionId));
        if (subSnap.exists()) {
            return normalizeMissionDoc(subSnap.data());
        }
    } catch {
        /* ignore */
    }

    return null;
}

function userIdFromApplicationPath(refPath = "") {
    const parts = refPath.split("/");
    if (parts[0] === "users" && parts[2] === "applications") {
        return parts[1];
    }
    return "";
}

function hoursFromApplicationOrMission(data, mission) {
    const fromApp = Number(
        data?.durationHours ?? data?.missionDurationHours ?? data?.hours
    );
    if (Number.isFinite(fromApp) && fromApp > 0) return fromApp;
    if (!mission) return 0;
    const stored = Number(mission.durationHours);
    if (Number.isFinite(stored) && stored > 0) return stored;
    return computeMissionDurationHours(mission) || 0;
}

function applicationCountsAsCompleted(data, mission, missionId, orgMissionMap) {
    if ((data?.status || "").toLowerCase() === "completed") return true;
    if (data?.missionCompleted === true || data?.attended === true) {
        return true;
    }
    if (mission && isMissionDataCompleted(mission)) return true;
    if (orgMissionMap && missionId && orgMissionMap.has(missionId)) {
        const m = orgMissionMap.get(missionId);
        const st = (m?.status || "").toLowerCase();
        if (st === "completed" || m?.movedToHistoryAt != null) return true;
    }
    return false;
}

async function resolveMissionDurationHours(missionId, orgId, orgHints = []) {
    if (missionHoursCache.has(missionId)) {
        return missionHoursCache.get(missionId);
    }
    let mission = orgMissionById.get(missionId);
    if (!mission) {
        mission = await fetchMissionDocExpanded(missionId, orgId, orgHints);
        if (mission) orgMissionById.set(missionId, mission);
    }
    let hours = 0;
    if (mission) {
        const stored = Number(mission.durationHours);
        hours = Number.isFinite(stored) && stored > 0
            ? stored
            : computeMissionDurationHours(mission);
    }
    missionHoursCache.set(missionId, hours);
    return hours;
}

/** Profile stats after org context is loaded — matches mobile app totals. */
async function loadVolunteerStats(userId, coordinatorOrgId) {
    const defaults = {
        missionsCompleted: 0,
        totalHours: 0,
        volunteerLevel: "",
        totalPoints: 0,
        badges: [],
    };
    try {
        const [, userSnap, global, donationStats, leaderboardRanks] = await Promise.all([
            loadPlatformConfig(),
            getDoc(doc(db, "users", userId)),
            computeGlobalVolunteerStats(userId, coordinatorOrgId),
            donationBadgeStatsForUser(userId),
            leaderboardRanksForUser(userId),
        ]);
        const u = userSnap.exists() ? userSnap.data() : {};
        const stored = readStoredProfileStats(u);
        const totalPoints = Number(u.totalPoints) || 0;

        const missionsCompleted = Math.max(
            Number(u.missionsCompleted ?? u.missionsJoined) || 0,
            Number(stored.missionsCompleted) || 0,
            Number(global.missionsCompleted) || 0
        );
        const totalHours = Math.max(
            Number(u.totalVolunteerHours ?? u.hoursVolunteered) || 0,
            Number(stored.totalHours) || 0,
            Number(global.totalHours) || 0
        );
        const levelMeta = resolveVolunteerLevel({ totalPoints });
        const volunteerLevel = levelMeta.name || u.volunteerLevel || "";
        const badges = resolveUnlockedBadges({
            ...u,
            totalPoints,
            missionsCompleted,
            missionsJoined: missionsCompleted,
            totalVolunteerHours: totalHours,
            hoursVolunteered: totalHours,
            volunteerLevel,
            donationCount: donationStats.donationCount,
            donationRank: donationStats.donationRank,
            leaderboardRanks,
        });

        return {
            missionsCompleted,
            totalHours,
            volunteerLevel,
            totalPoints,
            badges,
        };
    } catch (err) {
        console.warn("[WARN] loadVolunteerStats:", err);
        return defaults;
    }
}

/** Completed missions for this org from points ledger (authoritative after award). */
async function mergeLedgerCompletedMissions(orgId, userId) {
    const byMission = new Map(
        applicantApplications.map((a) => [a.missionId, a])
    );

    try {
        const ledgerSnap = await getDocs(
            collection(db, "users", userId, "pointsLedger")
        );
        for (const ledgerDoc of ledgerSnap.docs) {
            const data = ledgerDoc.data();
            const missionId = ledgerDoc.id;
            const ledgerOrgId = data.orgId || "";

            const matchesOrg =
                !ledgerOrgId ||
                ledgerOrgId === orgId ||
                String(data.organizationId || "") === orgId;
            if (!matchesOrg) continue;

            let mission = orgMissionById.get(missionId);
            if (!mission) {
                mission = await fetchMissionDoc(orgId, missionId);
                if (mission) orgMissionById.set(missionId, mission);
            }
            if (mission && !missionBelongsToOrg(mission, orgId)) continue;

            const existing = byMission.get(missionId);
            const record = {
                orgId,
                id: existing?.id || missionId,
                userApplicationId: existing?.userApplicationId || "",
                storage: existing?.storage || STORAGE_MISSIONS_SUB,
                userId,
                name: existing?.name || "",
                email: existing?.email || "",
                phone: existing?.phone || "",
                occupation: existing?.occupation || "",
                status: "approved",
                missionId,
                missionName:
                    existing?.missionName ||
                    data.missionName ||
                    mission?.missionName ||
                    mission?.name ||
                    "Mission",
                points: Number(data.points) || Number(existing?.points) || 0,
                durationHours:
                    Number(data.durationHours ?? data.hours) ||
                    Number(existing?.durationHours) ||
                    0,
                fromPointsLedger: true,
            };
            byMission.set(missionId, record);
        }
    } catch (err) {
        console.warn("[WARN] pointsLedger:", err);
    }

    applicantApplications = Array.from(byMission.values());
}

/** All completed missions for the table (every org), same scope as mobile profile stats. */
async function mergeGlobalCompletedMissionsForTable(userId, orgId) {
    const byMission = new Map();
    for (const app of applicantApplications) {
        byMission.set(app.missionId, app);
    }

    const orgHints = await collectOrgIdHints(userId, orgId);
    const hintList = [...orgHints];

    const upsertRecord = (missionId, patch) => {
        const existing = byMission.get(missionId);
        byMission.set(missionId, {
            orgId: orgId || "",
            id: missionId,
            userApplicationId: "",
            storage: STORAGE_USERS_SUB,
            userId,
            name: "",
            email: "",
            phone: "",
            occupation: "",
            status: "approved",
            missionId,
            missionName: "Mission",
            ...existing,
            ...patch,
        });
    };

    try {
        const ledgerSnap = await getDocs(
            collection(db, "users", userId, "pointsLedger")
        );
        for (const ledgerDoc of ledgerSnap.docs) {
            const data = ledgerDoc.data();
            const missionId = ledgerDoc.id;
            const ledgerOrgId = data.orgId || data.organizationId || "";
            const mission = await fetchMissionDocExpanded(
                missionId,
                ledgerOrgId,
                hintList
            );
            if (mission) orgMissionById.set(missionId, mission);
            upsertRecord(missionId, {
                orgId: ledgerOrgId || mission?.orgId || orgId,
                missionName:
                    mission?.missionName ||
                    mission?.name ||
                    "Mission",
                fromPointsLedger: true,
                status: "approved",
            });
        }
    } catch (err) {
        console.warn("[WARN] global ledger table merge:", err);
    }

    const processApp = async (docSnap) => {
        const data = docSnap.data();
        const pathUserId =
            data.userId || userIdFromApplicationPath(docSnap.ref.path);
        if (pathUserId !== userId) return;
        if (!isParticipationStatus(data.status)) return;

        let missionId = resolveMissionIdFromApplication(
            data,
            docSnap.ref.path
        );
        if (!missionId && docSnap.id) {
            missionId = docSnap.id;
        }
        if (!missionId) return;

        const appOrgId = data.orgId || data.organizationId || "";
        const mission = await fetchMissionDocExpanded(
            missionId,
            appOrgId,
            hintList
        );
        if (
            !applicationCountsAsCompleted(
                data,
                mission,
                missionId,
                orgMissionById
            )
        ) {
            return;
        }

        if (mission) orgMissionById.set(missionId, mission);

        upsertRecord(missionId, {
            orgId: appOrgId || mission?.orgId || orgId,
            userApplicationId: docSnap.id,
            id: docSnap.id,
            storage: docSnap.ref.path.startsWith("users/")
                ? STORAGE_USERS_SUB
                : STORAGE_MISSIONS_SUB,
            status: data.status || "approved",
            missionName:
                data.missionName ||
                mission?.missionName ||
                mission?.name ||
                "Mission",
            name: data.displayName || data.name || "",
            email: data.email || "",
            phone: data.mobileNumber || data.phone || data.mobile || "",
            fromGlobalTable: true,
        });
    };

    try {
        const appsSnap = await getDocs(
            collection(db, "users", userId, "applications")
        );
        await Promise.all(appsSnap.docs.map((docSnap) => processApp(docSnap)));
    } catch (err) {
        console.warn("[WARN] global user apps table merge:", err);
    }

    try {
        const cgSnap = await getDocs(
            query(
                collectionGroup(db, "applications"),
                where("userId", "==", userId)
            )
        );
        await Promise.all(cgSnap.docs.map((docSnap) => processApp(docSnap)));
    } catch (err) {
        console.warn("[WARN] scoped collectionGroup table merge:", err);
    }

    applicantApplications = Array.from(byMission.values());
}

function applicationBelongsToCoordinatorOrg(app, orgId = coordinatorOrgId) {
    const oid = String(orgId || "").trim();
    if (!oid) return true;
    const appOrg = String(app?.orgId || app?.organizationId || "").trim();
    if (appOrg && appOrg === oid) return true;
    const missionId = String(app?.missionId || "").trim();
    if (missionId && orgMissionById.has(missionId)) {
        const mission = orgMissionById.get(missionId) || {};
        return missionBelongsToOrg(mission, oid) || historyMissionIds.has(missionId);
    }
    if (missionId && historyMissionIds.has(missionId)) return true;
    return !appOrg;
}

/** Missions this volunteer joined for the current org (approved / accepted / completed). */
function getAttendedMissions() {
    const orgId = String(coordinatorOrgId || "").trim();
    return applicantApplications
        .filter((a) => {
            if (!isParticipationStatus(a.status)) return false;
            if (!applicationBelongsToCoordinatorOrg(a, orgId)) return false;
            // Activity shows joined missions for this org — not only completed ones.
            return true;
        })
        .map((a) => {
            const mission = orgMissionById.get(a.missionId) || {};
            return {
                ...a,
                missionName:
                    a.missionName ||
                    mission.missionName ||
                    mission.name ||
                    "Mission",
                missionDate: formatMissionDate(mission),
                missionDescription: mission.description || a.missionDescription || "",
                sortDate:
                    mission.date ||
                    mission.endDate ||
                    a.approvedAt ||
                    a.completedAt ||
                    a.appliedAt ||
                    "",
            };
        })
        .sort((a, b) =>
            compareDateMs(
                parseSortableDateMs(a.sortDate),
                parseSortableDateMs(b.sortDate),
                vdDateSortDir
            )
        );
}

function formatActivityDate(value) {
    if (!value) return "—";
    let d = null;
    if (typeof value?.toDate === "function") {
        try {
            d = value.toDate();
        } catch {
            d = null;
        }
    } else if (typeof value?.seconds === "number") {
        d = new Date(value.seconds * 1000);
    } else {
        d = value instanceof Date ? value : new Date(value);
    }
    if (!d || Number.isNaN(d.getTime())) {
        const raw = String(value).trim();
        return raw || "—";
    }
    return d.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
    });
}

function normalizeSkillsInterests(value) {
    if (Array.isArray(value)) {
        return value
            .map((item) => String(item ?? "").trim())
            .filter(Boolean)
            .join(", ");
    }
    return String(value ?? "").trim();
}

function formatGenderLabel(value) {
    const raw = String(value ?? "").trim();
    if (!raw) return "";
    return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
}

function formatAddressLabel(value) {
    const raw = String(value ?? "").trim();
    if (!raw) return "";
    return raw
        .split("\n")
        .map((line) => {
            const text = String(line || "").trim();
            if (!text) return "";
            return text
                .toLowerCase()
                .replace(
                    /(^|[\s,./#-])([a-z])/g,
                    (_, lead, ch) => `${lead}${ch.toUpperCase()}`
                );
        })
        .filter(Boolean)
        .join("\n");
}

function formatBirthdateDisplay(value) {
    if (!value) return "";
    const raw = String(value).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return formatActivityDate(raw);
    const formatted = formatActivityDate(value);
    return formatted === "—" ? raw : formatted;
}

function profileValueOrFallback(value, fallback = "Not provided") {
    const text = String(value ?? "").trim();
    return text || fallback;
}

async function buildOrgMissionMap(orgId) {
    const map = new Map();
    historyMissionIds = new Set();

    const addMission = (id, data, inHistory = false) => {
        map.set(id, {
            ...data,
            missionName: data.missionName || data.name || data.title || "Mission",
            orgId: data.orgId || data.organizationId || orgId,
        });
        if (inHistory) historyMissionIds.add(id);
    };

    const [orgMissionsResult, historyResult, submissionsResult] =
        await Promise.allSettled([
            getDocs(collection(db, "organizations", orgId, "missions")),
            getDocs(collection(db, "organizations", orgId, "history")),
            getDocs(
                query(
                    collection(db, "mission_submissions"),
                    where("orgId", "==", orgId)
                )
            ),
        ]);

    if (orgMissionsResult.status === "fulfilled") {
        orgMissionsResult.value.docs.forEach((missionDoc) => {
            addMission(missionDoc.id, missionDoc.data());
        });
    } else {
        console.warn("[WARN] organizations/missions:", orgMissionsResult.reason);
    }

    if (historyResult.status === "fulfilled") {
        historyResult.value.docs.forEach((missionDoc) => {
            addMission(missionDoc.id, missionDoc.data(), true);
        });
    } else {
        console.warn("[WARN] organizations/history:", historyResult.reason);
    }

    // Include submission-only missions so join lookups still find orphan apps/rosters.
    if (submissionsResult.status === "fulfilled") {
        submissionsResult.value.docs.forEach((missionDoc) => {
            if (map.has(missionDoc.id)) return;
            const data = missionDoc.data() || {};
            addMission(missionDoc.id, {
                ...data,
                orgId: data.orgId || data.organizationId || orgId,
            });
        });
    } else {
        console.warn(
            "[WARN] mission_submissions for org map:",
            submissionsResult.reason
        );
    }

    return map;
}

function buildApplicationRecord(
    docSnap,
    data,
    missionId,
    mission,
    storage,
    userId,
    orgId
) {
    return {
        orgId: orgId || data.orgId || data.organizationId || mission?.orgId || "",
        id: docSnap.id,
        userApplicationId: data.userApplicationId || docSnap.id || "",
        storage,
        userId: data.userId || userId,
        name: data.displayName || data.name || "",
        email: data.email || "",
        phone: data.mobileNumber || data.phone || data.mobile || "",
        occupation: data.occupation || "",
        status: data.status || "pending",
        missionId,
        missionName:
            data.missionName || mission?.missionName || mission?.name || "Mission",
        points:
            Number(data.points ?? data.missionPoints ?? data.missionPointsAwarded) ||
            0,
        durationHours:
            Number(
                data.durationHours ??
                    data.missionDurationHours ??
                    data.hours ??
                    data.totalHours
            ) || 0,
        approvedAt: data.approvedAt || data.acceptedAt || null,
        completedAt: data.completedAt || data.attendedAt || null,
        appliedAt: data.appliedAt || data.createdAt || null,
        missionDescription: data.missionDescription || mission?.description || "",
    };
}

function mergeJoinedMissionRecord(byMission, missionId, record) {
    if (!missionId || !record) return;
    const existing = byMission.get(missionId);
    if (!existing) {
        byMission.set(missionId, record);
        return;
    }
    const existingJoined = isParticipationStatus(existing.status);
    const incomingJoined = isParticipationStatus(record.status);
    if (incomingJoined && !existingJoined) {
        byMission.set(missionId, record);
        return;
    }
    byMission.set(missionId, {
        ...existing,
        ...record,
        status: incomingJoined ? record.status : existing.status,
        points: Number(record.points) || Number(existing.points) || 0,
        durationHours:
            Number(record.durationHours) || Number(existing.durationHours) || 0,
        missionName:
            (record.missionName && record.missionName !== "Mission"
                ? record.missionName
                : existing.missionName) || "Mission",
        fromPointsLedger:
            Boolean(existing.fromPointsLedger) || Boolean(record.fromPointsLedger),
    });
}

async function ensureOrgMissionInMap(orgId, missionId) {
    if (!missionId) return null;
    if (orgMissionById.has(missionId)) return orgMissionById.get(missionId);
    const fetched = await fetchMissionDoc(orgId, missionId);
    if (fetched && missionBelongsToOrg(fetched, orgId)) {
        orgMissionById.set(missionId, fetched);
        return fetched;
    }
    return null;
}

async function ingestApplicationDoc(byMission, docSnap, orgId, userId, storageHint = "") {
    const data = docSnap.data() || {};
    const path = String(docSnap.ref?.path || "");
    const underUserApps = Boolean(
        userId && path.startsWith(`users/${userId}/applications/`)
    );
    if (
        !underUserApps &&
        !applicationMatchesUser(data, docSnap.id, userId)
    ) {
        return;
    }
    // Missing status on roster/app copies is treated as approved/joined.
    const status = data.status || "approved";
    if (!isParticipationStatus(status)) return;

    let missionId = inferMissionIdForOrg(
        data,
        orgMissionById,
        path,
        orgId
    );
    if (!missionId) {
        missionId = resolveMissionIdFromApplication(data, path);
    }
    if (!missionId && path) {
        // organizations/{org}/missions|history/{missionId}/applications/{id}
        const parts = path.split("/");
        const mIdx = parts.findIndex(
            (p) => p === "missions" || p === "history"
        );
        if (mIdx >= 0 && parts[mIdx + 1]) missionId = parts[mIdx + 1];
    }
    if (!missionId && data.missionId) missionId = String(data.missionId).trim();
    if (!missionId) return;

    await ensureOrgMissionInMap(orgId, missionId);

    const underThisOrgPath = Boolean(
        orgId && path.startsWith(`organizations/${orgId}/`)
    );
    const belongs =
        underThisOrgPath ||
        applicationBelongsToOrg(
            data,
            missionId,
            orgMissionById,
            orgId,
            path
        ) ||
        orgMissionById.has(missionId) ||
        historyMissionIds.has(missionId) ||
        String(data.orgId || data.organizationId || "") === String(orgId);
    if (!belongs) return;

    let storage = storageHint || STORAGE_MISSIONS_SUB;
    if (path.startsWith("users/")) storage = STORAGE_USERS_SUB;
    else if (path.startsWith("applications/")) storage = STORAGE_USERS_SUB;

    const mission = orgMissionById.get(missionId);
    mergeJoinedMissionRecord(
        byMission,
        missionId,
        buildApplicationRecord(
            docSnap,
            {
                ...data,
                status,
                userApplicationId: data.userApplicationId || docSnap.id,
            },
            missionId,
            mission,
            storage,
            userId,
            orgId
        )
    );
}

/** Load all apps under a mission applications col; filter to this user client-side. */
async function loadMissionApplicationsForUser(orgId, missionId, userId, sub = "missions") {
    try {
        const snap = await getDocs(
            collection(db, "organizations", orgId, sub, missionId, "applications")
        );
        return snap.docs.filter((d) =>
            applicationMatchesUser(d.data() || {}, d.id, userId)
        );
    } catch (err) {
        console.warn(
            "[WARN] mission applications scan:",
            orgId,
            sub,
            missionId,
            err
        );
        return [];
    }
}

async function loadApplicantApplications(orgId, userId) {
    const byMission = new Map();

    // A) users/{userId}/applications
    try {
        const userAppsSnap = await getDocs(
            collection(db, "users", userId, "applications")
        );
        for (const docSnap of userAppsSnap.docs) {
            await ingestApplicationDoc(
                byMission,
                docSnap,
                orgId,
                userId,
                STORAGE_USERS_SUB
            );
        }
    } catch (err) {
        console.warn("[WARN] users applications:", err);
    }

    // B) collectionGroup(applications) for this user (org mission apps, legacy)
    try {
        const cgSnap = await getDocs(
            query(
                collectionGroup(db, "applications"),
                where("userId", "==", userId)
            )
        );
        for (const docSnap of cgSnap.docs) {
            await ingestApplicationDoc(
                byMission,
                docSnap,
                orgId,
                userId,
                STORAGE_MISSIONS_SUB
            );
        }
    } catch (err) {
        console.warn("[WARN] collectionGroup applications:", err);
    }

    // C) Per-mission org applications — full scan + client filter (same as
    // volunteers list). Catches missing userId indexes / volunteerId fields.
    const missionIds = [...orgMissionById.keys()];
    await Promise.all(
        missionIds.map(async (missionId) => {
            for (const sub of ["missions", "history"]) {
                const docs = await loadMissionApplicationsForUser(
                    orgId,
                    missionId,
                    userId,
                    sub
                );
                for (const docSnap of docs) {
                    await ingestApplicationDoc(
                        byMission,
                        docSnap,
                        orgId,
                        userId,
                        STORAGE_MISSIONS_SUB
                    );
                }
            }
        })
    );

    // D) Legacy root applications/{id}
    try {
        const rootSnap = await getDocs(
            query(collection(db, "applications"), where("userId", "==", userId))
        );
        for (const docSnap of rootSnap.docs) {
            await ingestApplicationDoc(
                byMission,
                docSnap,
                orgId,
                userId,
                STORAGE_USERS_SUB
            );
        }
    } catch (err) {
        console.warn("[WARN] root applications:", err);
    }

    return Array.from(byMission.values());
}

/** Org roster is the primary source on the volunteers list; merge it for the detail page. */
async function mergeApplicantFromOrgRosters(orgId, userId) {
    const byMission = new Map();
    for (const app of applicantApplications) {
        byMission.set(app.missionId, app);
    }

    // Check live + history missions for this org — volunteer may be on roster
    // even when the mission is still open.
    const missionIdsToCheck = [...orgMissionById.keys()];

    await Promise.all(
        missionIdsToCheck.map(async (missionId) => {
            const mission = orgMissionById.get(missionId);
            try {
                let rosterData = null;
                const rosterPaths = [
                    ["missions", missionId, "volunteers", userId],
                    ["history", missionId, "volunteers", userId],
                ];
                for (const parts of rosterPaths) {
                    try {
                        const rosterSnap = await getDoc(
                            doc(db, "organizations", orgId, ...parts)
                        );
                        if (rosterSnap.exists()) {
                            rosterData = rosterSnap.data();
                            break;
                        }
                    } catch {
                        /* try next */
                    }
                }

                if (!rosterData) {
                    for (const sub of ["missions", "history"]) {
                        try {
                            const rosterQuery = await getDocs(
                                query(
                                    collection(
                                        db,
                                        "organizations",
                                        orgId,
                                        sub,
                                        missionId,
                                        "volunteers"
                                    ),
                                    where("userId", "==", userId)
                                )
                            );
                            if (!rosterQuery.empty) {
                                rosterData = rosterQuery.docs[0].data();
                                break;
                            }
                        } catch {
                            /* try next */
                        }
                    }
                }

                if (!rosterData) return;

                const rosterStatus = rosterData.status || "approved";
                if (!isParticipationStatus(rosterStatus)) return;

                mergeJoinedMissionRecord(byMission, missionId, {
                    orgId,
                    id: rosterData.applicationId || missionId,
                    userApplicationId: rosterData.userApplicationId || "",
                    storage: STORAGE_MISSIONS_SUB,
                    userId,
                    name: rosterData.displayName || rosterData.name || "",
                    email: rosterData.email || "",
                    phone:
                        rosterData.mobileNumber ||
                        rosterData.phone ||
                        rosterData.mobile ||
                        "",
                    occupation: rosterData.occupation || "",
                    status: rosterStatus,
                    missionId,
                    missionName:
                        rosterData.missionName ||
                        mission?.missionName ||
                        mission?.name ||
                        "Mission",
                    points:
                        Number(
                            rosterData.points ??
                                rosterData.missionPoints ??
                                rosterData.missionPointsAwarded
                        ) || 0,
                    durationHours:
                        Number(
                            rosterData.durationHours ??
                                rosterData.hours ??
                                rosterData.totalHours
                        ) || 0,
                    approvedAt: rosterData.approvedAt || null,
                    completedAt: rosterData.completedAt || null,
                    appliedAt: rosterData.appliedAt || rosterData.createdAt || null,
                    missionDescription: mission?.description || "",
                });
            } catch (err) {
                console.warn(
                    "[WARN] roster",
                    orgId,
                    missionId,
                    userId,
                    err
                );
            }
        })
    );

    applicantApplications = Array.from(byMission.values());
}

function initialsFromName(name) {
    const parts = String(name || "")
        .trim()
        .split(/\s+/)
        .filter(Boolean);
    if (parts.length === 0) return "?";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function renderBadgeIcon(badge) {
    const isSpecial = badge.type === "special";
    const color = badge.color || (isSpecial ? "#8b5cf6" : "#94a3b8");
    const iconClass = isSpecial ? "ti ti-award" : "ti ti-medal";
    const fallback = `<span class="vol-badge-icon__fallback" style="background:${escapeHtml(color)}"><i class="${iconClass}" aria-hidden="true"></i></span>`;
    const tipFallback = `<span class="vol-badge-icon__fallback" style="background:${escapeHtml(color)};width:100%;height:100%;"><i class="${iconClass}" aria-hidden="true"></i></span>`;
    const media = badge.imageUrl
        ? `<img src="${escapeHtml(badge.imageUrl)}" alt="">`
        : fallback;
    const tipMedia = badge.imageUrl
        ? `<img src="${escapeHtml(badge.imageUrl)}" alt="">`
        : tipFallback;
    const kind = isSpecial
        ? `Special badge${badge.rarity ? ` · ${escapeHtml(String(badge.rarity))}` : ""}`
        : "Volunteer level";
    return `
    <button type="button" class="vol-badge-icon${isSpecial ? " vol-badge-icon--special" : ""}" aria-label="${escapeHtml(badge.name || "Badge")}">
      ${media}
      <span class="vol-badge-tip" role="tooltip">
        <span class="vol-badge-tip__media">${tipMedia}</span>
        <span class="vol-badge-tip__kind">${kind}</span>
        <span class="vol-badge-tip__name">${escapeHtml(badge.name || "Badge")}</span>
        ${
            badge.description
                ? `<p class="vol-badge-tip__desc">${escapeHtml(badge.description)}</p>`
                : ""
        }
      </span>
    </button>`;
}

function renderVolunteerBadges() {
    const host = document.getElementById("applicantBadges");
    if (!host) return;
    const badges = Array.isArray(volunteerStats.badges)
        ? volunteerStats.badges
        : [];
    if (!badges.length) {
        host.innerHTML = "";
        host.hidden = true;
        host.setAttribute("hidden", "");
        return;
    }
    host.hidden = false;
    host.removeAttribute("hidden");
    host.innerHTML = badges.map((badge) => renderBadgeIcon(badge)).join("");
}

function setProfileField(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
}

function activityAmountHtml(item) {
    if (item.kind !== "donation") return "—";
    const amount = Number(item.amount) || 0;
    if (!(amount > 0)) return "—";
    return escapeHtml(`₱${amount.toLocaleString()}`);
}

function activityHoursHtml(item) {
    if (item.kind === "donation") return "—";
    const hours = Number(item.hours) || 0;
    return escapeHtml(hours > 0 ? `${hours}h` : "0h");
}

function activityPointsHtml(item) {
    if (item.kind === "donation") return "—";
    const points = Number(item.points) || 0;
    return escapeHtml(String(points));
}

function activityDetailHref(item = {}) {
    const kind = String(item.kind || "");
    if (kind === "donation") {
        const campaignId = String(item.campaignId || "").trim();
        if (!campaignId) return "";
        return `/donation/campaigns/${encodeURIComponent(campaignId)}`;
    }
    if (kind === "mission") {
        const missionId = String(item.id || "").trim();
        if (!missionId) return "";
        return `/missions/details?id=${encodeURIComponent(missionId)}`;
    }
    return "";
}

function activityTitleHtml(item = {}) {
    const label = item.title || item.name || "—";
    const href = activityDetailHref(item);
    if (!href) return escapeHtml(label);
    return `<a class="vol-activity-title-link" href="${escapeHtml(href)}">${escapeHtml(label)}</a>`;
}

function activityRowsHtml(filter = volunteerActivityFilter) {
    if (volunteerActivityLoading && !volunteerActivityItems.length) {
        return `<tr><td colspan="6" class="vol-activity-empty">Loading activity…</td></tr>`;
    }
    const rows = volunteerActivityItems
        .filter((item) => {
            if (filter === "missions") return item.kind === "mission";
            if (filter === "donations") return item.kind === "donation";
            return true;
        })
        .sort((a, b) =>
            compareDateMs(a.sortMs || 0, b.sortMs || 0, activityDateSortDir)
        );
    if (!rows.length) {
        return `<tr><td colspan="6" class="vol-activity-empty">No activity yet</td></tr>`;
    }
    return rows
        .map((item) => {
            const fullDesc = String(item.description || "").trim();
            const desc = truncateDescription(fullDesc, 120);
            return `
      <tr data-activity-kind="${escapeHtml(item.kind)}">
        <td class="text-nowrap">${escapeHtml(formatActivityDate(item.date))}</td>
        <td>${activityTitleHtml(item)}</td>
        <td ${fullDesc ? `title="${escapeHtml(fullDesc)}"` : ""}>${escapeHtml(desc)}</td>
        <td class="text-nowrap vol-activity-num">${activityAmountHtml(item)}</td>
        <td class="text-nowrap vol-activity-num">${activityHoursHtml(item)}</td>
        <td class="text-nowrap vol-activity-num">${activityPointsHtml(item)}</td>
      </tr>`;
        })
        .join("");
}

function renderActivityTable() {
    document.querySelectorAll("[data-vol-activity-body]").forEach((tbody) => {
        tbody.innerHTML = activityRowsHtml(volunteerActivityFilter);
    });
}

function wireVolunteerDetailUi() {
    const root = document.getElementById("detailContent");
    if (!root || volunteerDetailUiWired) return;
    volunteerDetailUiWired = true;

    wireDateSortHeader(document.getElementById("volActivityDateSortHeader"), {
        getDir: () => activityDateSortDir,
        setDir: (dir) => {
            activityDateSortDir = dir === "asc" ? "asc" : "desc";
        },
        onSort: () => renderActivityTable(),
    });

    root.querySelectorAll("[data-vol-activity-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
            volunteerActivityFilter =
                btn.getAttribute("data-vol-activity-filter") || "all";
            root.querySelectorAll("[data-vol-activity-filter]").forEach((other) => {
                const active =
                    other.getAttribute("data-vol-activity-filter") ===
                    volunteerActivityFilter;
                other.classList.toggle("active", active);
                other.setAttribute("aria-pressed", active ? "true" : "false");
            });
            renderActivityTable();
        });
    });

    const tabs = Array.from(root.querySelectorAll("[data-vol-tab]"));
    const panels = Array.from(root.querySelectorAll("[data-vol-panel]"));
    const activate = (name) => {
        volunteerDetailTab = name || "overview";
        tabs.forEach((tab) => {
            const active = tab.getAttribute("data-vol-tab") === volunteerDetailTab;
            tab.classList.toggle("active", active);
            tab.setAttribute("aria-selected", active ? "true" : "false");
        });
        panels.forEach((panel) => {
            panel.hidden =
                panel.getAttribute("data-vol-panel") !== volunteerDetailTab;
        });
    };
    tabs.forEach((tab) => {
        tab.addEventListener("click", () => {
            activate(tab.getAttribute("data-vol-tab") || "overview");
        });
    });
    activate(volunteerDetailTab);
}

function wireVolunteerPhotoEdit() {
    const wrap = document.getElementById("applicantAvatarWrap");
    const input = document.getElementById("applicantAvatarFile");
    if (!wrap || !input || wrap.dataset.photoWired === "1") return;
    wrap.dataset.photoWired = "1";
    wrap.addEventListener("click", (event) => {
        if (event.target.closest("input[type='file']")) return;
        input.click();
    });
    input.addEventListener("change", () => {
        const file = input.files?.[0] || null;
        input.value = "";
        if (file) void uploadVolunteerPhoto(file);
    });
}

async function uploadVolunteerPhoto(file) {
    if (!applicantUserId || !file) return;
    if (!String(file.type || "").startsWith("image/")) {
        await orgAlert("Please select an image file.", { title: "Invalid file" });
        return;
    }
    const wrap = document.getElementById("applicantAvatarWrap");
    if (wrap) wrap.disabled = true;
    try {
        const url = await uploadImageToCloudinary(file, {
            folder: "kalinga/volunteers",
            publicId: `${applicantUserId}/avatar`,
            tags: ["volunteer", "avatar", applicantUserId],
        });
        await updateDoc(doc(db, "users", applicantUserId), {
            photoUrl: url,
            photoURL: url,
            updatedAt: new Date().toISOString(),
        });
        cachedVolunteerProfile = {
            ...(cachedVolunteerProfile || {}),
            photoUrl: url,
        };
        renderProfile(cachedVolunteerProfile);
        const orgId = auth.currentUser?.uid;
        if (orgId) saveVolunteerDetailCache(orgId, applicantUserId);
    } catch (error) {
        console.error("[ERROR] uploadVolunteerPhoto:", error);
        await orgAlert(error?.message || "Could not update the volunteer photo.", {
            title: "Upload failed",
        });
    } finally {
        if (wrap) wrap.disabled = false;
    }
}

function renderProfile(profile) {
    const nameEl = document.getElementById("applicantName");
    const avatarWrap = document.getElementById("applicantAvatarWrap");
    const avatarImg = document.getElementById("applicantAvatarImg");
    const avatarInitial = document.getElementById("applicantAvatarInitial");
    if (!nameEl) return;

    const first = applicantApplications[0];
    const profileName = normalizePersonName(
        profile?.name ||
            first?.name ||
            nameEl.dataset?.fallback ||
            "Volunteer"
    );
    const email = profile?.email || first?.email || "";
    const phone = profile?.phone || first?.phone || "";
    const occupation = profile?.occupation || first?.occupation || "";
    const address = profile?.address || "";
    const birthdate = profile?.birthdate || "";
    const gender = profile?.gender || "";
    const skills = profile?.skillsInterests || "";
    const photoUrl = profile?.photoUrl || "";

    nameEl.textContent = profileName;
    nameEl.dataset.fallback = profileName;

    const levelEl = document.getElementById("applicantLevel");
    if (levelEl) {
        const level =
            volunteerStats.volunteerLevel || profile?.volunteerLevel || "";
        if (level) {
            levelEl.textContent = level;
            levelEl.hidden = false;
            levelEl.removeAttribute("hidden");
        } else {
            levelEl.hidden = true;
            levelEl.setAttribute("hidden", "");
        }
    }

    setProfileField("profileFieldName", profileValueOrFallback(profileName, "—"));
    setProfileField("profileFieldEmail", profileValueOrFallback(email, "—"));
    setProfileField("profileFieldPhone", profileValueOrFallback(phone));
    setProfileField(
        "profileFieldAddress",
        profileValueOrFallback(formatAddressLabel(address))
    );
    setProfileField(
        "profileFieldBirthdate",
        profileValueOrFallback(formatBirthdateDisplay(birthdate))
    );
    setProfileField(
        "profileFieldGender",
        profileValueOrFallback(formatGenderLabel(gender))
    );
    setProfileField("profileFieldOccupation", profileValueOrFallback(occupation));
    setProfileField(
        "profileFieldSkills",
        profileValueOrFallback(normalizeSkillsInterests(skills))
    );

    renderVolunteerBadges();

    if (avatarInitial) {
        avatarInitial.textContent = initialsFromName(profileName);
    }

    if (avatarWrap && avatarImg) {
        avatarImg.onerror = () => {
            console.warn("[WARN] Failed to load photoUrl image");
            avatarImg.removeAttribute("src");
            avatarImg.setAttribute("hidden", "");
            avatarWrap.classList.remove("has-photo");
        };

        if (photoUrl) {
            avatarImg.alt = profileName;
            avatarImg.src = photoUrl;
            avatarImg.removeAttribute("hidden");
            avatarWrap.classList.add("has-photo");
        } else {
            avatarImg.alt = "";
            avatarImg.removeAttribute("src");
            avatarImg.setAttribute("hidden", "");
            avatarWrap.classList.remove("has-photo");
        }
    }
    wireVolunteerPhotoEdit();
}

function renderVolunteerStats() {
    const missionsEl = document.getElementById("vdMissionsCount");
    const hoursEl = document.getElementById("vdHoursCount");
    const hours = Number(volunteerStats.totalHours) || 0;

    if (missionsEl) {
        missionsEl.textContent = String(volunteerStats.missionsCompleted || 0);
    }
    if (hoursEl) {
        hoursEl.textContent = String(hours);
    }
    renderVolunteerBadges();
}

async function resolveOrgDisplayName(orgId) {
    if (cachedOrgDisplayName) return cachedOrgDisplayName;
    const oid = String(orgId || coordinatorOrgId || "").trim();
    if (!oid) return "Organization";
    try {
        const data = (await getOrgProfileOnce(oid)) || {};
        cachedOrgDisplayName =
            data.name ||
            data.orgName ||
            data.organizationName ||
            data.displayName ||
            "Organization";
    } catch {
        cachedOrgDisplayName = "Organization";
    }
    return cachedOrgDisplayName;
}

async function loadPointsLedgerByMission(userId, orgId = "") {
    const byMission = new Map();
    if (!userId) return byMission;
    const oid = String(orgId || coordinatorOrgId || "").trim();
    try {
        const ledgerSnap = await getDocs(
            collection(db, "users", userId, "pointsLedger")
        );
        ledgerSnap.docs.forEach((ledgerDoc) => {
            const data = ledgerDoc.data() || {};
            const missionId = ledgerDoc.id;
            if (!missionId) return;
            const ledgerOrg = String(
                data.orgId || data.organizationId || ""
            ).trim();
            if (oid && ledgerOrg && ledgerOrg !== oid) return;
            // If ledger has no orgId, keep only when mission is in this org map/history.
            if (oid && !ledgerOrg) {
                const inOrgMap = orgMissionById.has(missionId);
                const inHistory = historyMissionIds.has(missionId);
                if (!inOrgMap && !inHistory) return;
            }
            byMission.set(missionId, {
                points: Number(data.points) || 0,
                hours:
                    Number(
                        data.durationHours ??
                            data.missionDurationHours ??
                            data.hours ??
                            data.totalHours
                    ) || 0,
                missionName: data.missionName || data.name || data.title || "",
                awardedAt:
                    data.awardedAt || data.createdAt || data.updatedAt || null,
                orgId: ledgerOrg || oid,
            });
        });
    } catch (err) {
        console.warn("[WARN] loadPointsLedgerByMission:", err);
    }
    return byMission;
}

async function buildMissionActivityFromAttended() {
    await loadPlatformConfig();
    const orgId = String(coordinatorOrgId || "").trim();
    const attended = getAttendedMissions();
    const ledgerByMission = await loadPointsLedgerByMission(
        applicantUserId,
        orgId
    );

    // Also surface ledger-only org missions the volunteer earned points on.
    for (const [missionId, ledger] of ledgerByMission.entries()) {
        if (attended.some((row) => row.missionId === missionId)) continue;
        if (!orgMissionById.has(missionId)) {
            const fetched = await fetchMissionDoc(orgId, missionId);
            if (fetched) orgMissionById.set(missionId, fetched);
        }
        const mission = orgMissionById.get(missionId) || {};
        attended.push({
            missionId,
            orgId: orgId || ledger.orgId,
            status: "approved",
            fromPointsLedger: true,
            points: ledger.points,
            durationHours: ledger.hours,
            missionName:
                ledger.missionName ||
                mission.missionName ||
                mission.name ||
                "Mission",
            missionDescription: mission.description || "",
            sortDate:
                ledger.awardedAt || mission.date || mission.endDate || "",
            missionDate: formatMissionDate(mission),
        });
    }

    const items = [];
    for (const row of attended) {
        const missionId = row.missionId;
        if (!missionId) continue;
        if (!orgMissionById.has(missionId)) {
            const fetched = await fetchMissionDoc(
                orgId || row.orgId || "",
                missionId
            );
            if (fetched) orgMissionById.set(missionId, fetched);
        }
        const mission = orgMissionById.get(missionId) || {};
        const ledger = ledgerByMission.get(missionId) || null;

        let hours =
            Number(ledger?.hours) ||
            Number(row.durationHours) ||
            hoursFromApplicationOrMission(row, mission) ||
            0;
        if (!(hours > 0)) {
            try {
                hours = await resolveMissionDurationHours(
                    missionId,
                    orgId || row.orgId || ledger?.orgId || ""
                );
            } catch {
                hours = computeMissionDurationHours(mission) || 0;
            }
        }
        hours = Math.round((Number(hours) || 0) * 10) / 10;

        let points =
            Number(ledger?.points) ||
            Number(row.points) ||
            0;
        if (!(points > 0)) {
            points = Number(resolveMissionPoints(mission)) || 0;
        }

        const description =
            mission.description || row.missionDescription || "";
        const date =
            ledger?.awardedAt ||
            row.sortDate ||
            row.missionDate ||
            mission.date ||
            mission.endDate ||
            null;
        const title =
            row.missionName ||
            ledger?.missionName ||
            mission.missionName ||
            mission.name ||
            "Mission";

        items.push({
            kind: "mission",
            id: missionId,
            title,
            name: title,
            description,
            date,
            hours,
            points,
            sortMs: parseSortableDateMs(date) || 0,
        });
    }
    return items;
}

async function loadVolunteerDonationActivity(userId) {
    const donationById = new Map();
    const email = String(cachedVolunteerProfile?.email || "")
        .trim()
        .toLowerCase();
    const campaignTitleCache = new Map();

    const campaignIdFromPath = (path = "") => {
        const parts = String(path || "").split("/");
        const idx = parts.indexOf("donation_campaigns");
        return idx >= 0 ? String(parts[idx + 1] || "").trim() : "";
    };

    const resolveCampaignMeta = async (campaignId) => {
        const id = String(campaignId || "").trim();
        if (!id) return { orgName: "", title: "", orgId: "", description: "" };
        if (campaignTitleCache.has(id)) return campaignTitleCache.get(id);
        try {
            const snap = await getDoc(doc(db, "donation_campaigns", id));
            const data = snap.exists() ? snap.data() || {} : {};
            const meta = {
                orgName: data.orgName || data.organizationName || "",
                title: data.title || data.campaignTitle || data.name || "",
                orgId: data.orgId || data.organizationId || "",
                description:
                    data.description ||
                    data.campaignDescription ||
                    data.details ||
                    "",
            };
            campaignTitleCache.set(id, meta);
            return meta;
        } catch {
            const empty = {
                orgName: "",
                title: "",
                orgId: "",
                description: "",
            };
            campaignTitleCache.set(id, empty);
            return empty;
        }
    };

    const pushDonation = async (id, data = {}, path = "") => {
        const status = String(data.status || "paid").toLowerCase();
        const successful =
            !status ||
            status === "paid" ||
            status === "completed" ||
            status === "success" ||
            status === "successful" ||
            status === "payment_success";
        if (!successful) return;

        const campaignId =
            data.campaignId || data.campaign_id || campaignIdFromPath(path) || "";
        let orgName = data.orgName || data.organizationName || "";
        let title = data.campaignTitle || data.campaignName || data.title || "";
        let orgId = data.orgId || data.organizationId || "";
        let description = data.campaignDescription || "";
        if (campaignId) {
            const meta = await resolveCampaignMeta(campaignId);
            orgName = orgName || meta.orgName || "";
            title = title || meta.title || "";
            orgId = orgId || meta.orgId || "";
            description = meta.description || description || "";
        }

        // Org portal: only show donations tied to this organization when possible.
        if (
            coordinatorOrgId &&
            orgId &&
            String(orgId) !== String(coordinatorOrgId)
        ) {
            return;
        }

        if (!title) title = "Campaign";
        const date =
            data.paidAt || data.donatedAt || data.createdAt || data.updatedAt || null;
        const amount =
            Number(data.amount) ||
            (Number(data.amountCentavos)
                ? Number(data.amountCentavos) / 100
                : 0) ||
            0;
        const next = {
            kind: "donation",
            id,
            campaignId: campaignId || "",
            orgName: orgName || (await resolveOrgDisplayName(coordinatorOrgId)),
            title,
            name: title,
            description: description || "—",
            date,
            amount,
            sortMs: parseSortableDateMs(date) || 0,
        };
        const prev = donationById.get(id);
        if (!prev || (next.amount || 0) >= (prev.amount || 0)) {
            donationById.set(id, next);
        }
    };

    const donationQueries = [
        getDocs(
            query(collectionGroup(db, "donors"), where("userId", "==", userId))
        ),
        getDocs(
            query(
                collectionGroup(db, "donors"),
                where("volunteerId", "==", userId)
            )
        ),
        getDocs(
            query(collection(db, "donations"), where("volunteerId", "==", userId))
        ),
    ];
    if (email) {
        donationQueries.push(
            getDocs(
                query(
                    collection(db, "donations"),
                    where("volunteerEmail", "==", email)
                )
            )
        );
    }

    const results = await Promise.allSettled(donationQueries);
    const jobs = [];
    results.forEach((result, index) => {
        if (result.status !== "fulfilled") {
            console.warn("[WARN] org volunteer donations:", index, result.reason);
            return;
        }
        result.value.docs.forEach((donationDoc) => {
            jobs.push(
                pushDonation(
                    donationDoc.id,
                    donationDoc.data() || {},
                    donationDoc.ref?.path || ""
                )
            );
        });
    });
    await Promise.all(jobs);
    return [...donationById.values()];
}

async function refreshVolunteerActivity() {
    if (!applicantUserId) return;
    volunteerActivityLoading = true;
    renderActivityTable();
    try {
        const [missions, donations] = await Promise.all([
            buildMissionActivityFromAttended(),
            loadVolunteerDonationActivity(applicantUserId),
        ]);
        volunteerActivityItems = [...missions, ...donations].sort(
            (a, b) => (b.sortMs || 0) - (a.sortMs || 0)
        );
    } catch (err) {
        console.warn("[WARN] refreshVolunteerActivity:", err);
        volunteerActivityItems = await buildMissionActivityFromAttended();
    }
    volunteerActivityLoading = false;
    // Keep Missions / Hours from loadVolunteerStats — do not overwrite after activity.
    renderActivityTable();
}

function renderAttendedMissionsTable() {
    renderVolunteerStats();
    void refreshVolunteerActivity();
}

/** photoUrl from users/{id} — Cloudinary (or any https) URL used as-is after normalize. */
function normalizephotoUrl(photoUrl) {
    let raw = String(photoUrl ?? "").trim();
    if (!raw) return "";

    // Protocol-relative Cloudinary URLs: //res.cloudinary.com/...
    if (raw.startsWith("//")) {
        return `https:${raw}`;
    }

    if (/^https?:\/\//i.test(raw)) {
        return raw;
    }

    // Stored without protocol, e.g. res.cloudinary.com/...
    if (/cloudinary\.com/i.test(raw)) {
        return `https://${raw.replace(/^\/+/, "")}`;
    }

    return raw;
}

async function loadApplicantProfile(userId) {
    try {
        const snap = await getDoc(doc(db, "users", userId));
        if (!snap.exists()) {
            console.warn("[WARN] users/", userId, "not found");
            return null;
        }
        const u = snap.data();
        const photoUrl = normalizephotoUrl(u.photoUrl);

        return {
            name: normalizePersonName(u.name || u.displayName || "Volunteer"),
            email: u.email || "",
            phone:
                u.phone ||
                u.mobileNumber ||
                u.contactNumber ||
                u.mobile ||
                "",
            occupation: u.occupation || "",
            address: u.address || u.completeAddress || "",
            birthdate: u.birthdate || u.birthDate || u.dateOfBirth || "",
            gender: u.gender || "",
            skillsInterests: normalizeSkillsInterests(u.skillsInterests),
            volunteerLevel: u.volunteerLevel || "",
            photoUrl,
        };
    } catch (err) {
        console.error("[ERROR] loadApplicantProfile:", err);
        return null;
    }
}

function showDetailContent() {
    const content = document.getElementById("detailContent");
    const loading = document.getElementById("detailLoading");
    if (content) {
        content.hidden = false;
        content.removeAttribute("hidden");
    }
    if (loading) {
        loading.hidden = true;
        loading.setAttribute("hidden", "");
        loading.innerHTML = "";
    }
}

function showDetailError(message) {
    const loading = document.getElementById("detailLoading");
    if (!loading) return;
    loading.hidden = false;
    loading.removeAttribute("hidden");
    loading.innerHTML = `<p class="detail-loading-error">${escapeHtml(
        message
    )}</p>`;
}

function slimAttendedForCache() {
    return getAttendedMissions().map((row) => ({
        missionId: row.missionId || "",
        missionName: row.missionName || "Mission",
        missionDate: row.missionDate || "—",
        missionDescription: row.missionDescription || "",
        status: row.status || "approved",
        sortDate: row.sortDate || "",
        points: Number(row.points) || 0,
    }));
}

function saveVolunteerDetailCache(orgId, userId) {
    if (!orgId || !userId) return;
    const tbody = document.getElementById("volActivityTableBody");
    // Keep payload small — full mission maps blow past sessionStorage.
    writeOrgCache(orgId, volunteerDetailCacheKey(userId), {
        userId,
        profile: cachedVolunteerProfile,
        volunteerStats,
        attended: slimAttendedForCache(),
        activityItems: volunteerActivityItems.slice(0, 80),
        tableHtml: tableHtmlForCache(tbody?.innerHTML || ""),
        ready: true,
    });
}

function isReadyVolunteerDetailCache(payload) {
    return Boolean(
        payload?.userId &&
            payload.ready === true &&
            (payload.tableHtml || Array.isArray(payload.attended))
    );
}

function restoreOrgMissionMapFromCache(orgId) {
    const cachedMap = readOrgCache(orgId, ORG_CACHE_KEYS.ORG_MISSIONS_MAP);
    if (!cachedMap?.payload?.entries?.length) return false;
    const map = new Map();
    const historyIds = new Set();
    cachedMap.payload.entries.forEach(([id, data]) => {
        map.set(id, {
            ...data,
            missionName:
                data.missionName || data.name || data.title || "Mission",
            orgId: data.orgId || data.organizationId || orgId,
        });
        const st = String(data?.status || "").toLowerCase();
        if (st === "completed" || data?.movedToHistoryAt != null) {
            historyIds.add(id);
        }
    });
    orgMissionById = map;
    historyMissionIds = historyIds;
    return true;
}

function applyVolunteerDetailCache(payload) {
    if (!payload || !payload.userId) return false;

    cachedVolunteerProfile = payload.profile || null;
    volunteerStats = {
        missionsCompleted: Number(payload.volunteerStats?.missionsCompleted) || 0,
        totalHours: Number(payload.volunteerStats?.totalHours) || 0,
        volunteerLevel: payload.volunteerStats?.volunteerLevel || "",
        totalPoints: Number(payload.volunteerStats?.totalPoints) || 0,
        badges: Array.isArray(payload.volunteerStats?.badges)
            ? payload.volunteerStats.badges
            : [],
    };

    if (Array.isArray(payload.applications)) {
        applicantApplications = payload.applications;
    }
    if (payload.missionMap && typeof payload.missionMap === "object") {
        orgMissionById = new Map(
            Object.entries(payload.missionMap).map(([id, data]) => [id, data])
        );
    }
    if (Array.isArray(payload.historyMissionIds)) {
        historyMissionIds = new Set(payload.historyMissionIds);
    }

    const nameEl = document.getElementById("applicantName");
    if (nameEl && cachedVolunteerProfile?.name) {
        nameEl.dataset.fallback = cachedVolunteerProfile.name;
    }

    renderProfile(cachedVolunteerProfile);
    renderVolunteerStats();

    if (Array.isArray(payload.activityItems) && payload.activityItems.length) {
        volunteerActivityItems = payload.activityItems;
        volunteerActivityLoading = false;
        renderActivityTable();
    } else {
        const tbody = document.getElementById("volActivityTableBody");
        const cachedHtml = payload.tableHtml || "";
        if (
            tbody &&
            cachedHtml &&
            /data-activity-kind|vol-activity-empty/i.test(cachedHtml)
        ) {
            tbody.innerHTML = cachedHtml;
        } else {
            void refreshVolunteerActivity();
        }
    }

    wireVolunteerDetailUi();
    showDetailContent();
    return true;
}

function tryEarlyVolunteerDetailPaint() {
    const userId = getUserIdFromUrl();
    if (!userId) return false;
    let uid = "";
    try {
        uid = sessionStorage.getItem(LAST_ORG_UID_KEY) || "";
    } catch {
        uid = "";
    }
    if (!uid) return false;
    const cached = readOrgCache(uid, volunteerDetailCacheKey(userId));
    if (!cached?.payload?.userId) return false;
    applicantUserId = userId;
    coordinatorOrgId = uid;
    return applyVolunteerDetailCache(cached.payload);
}

async function refreshVolunteerDetails(
    user,
    { refresh = true, background = false } = {}
) {
    applicantUserId = getUserIdFromUrl();
    if (!applicantUserId) {
        window.location.href = "/organization/volunteers";
        return;
    }

    const orgId = user?.uid || null;
    const cacheKey = volunteerDetailCacheKey(applicantUserId);
    const cached = orgId ? readOrgCache(orgId, cacheKey) : null;
    const hasCache = Boolean(cached?.payload?.userId);
    const hasReadyCache = isReadyVolunteerDetailCache(cached?.payload);

    // Never show a loading spinner — paint cache/seed immediately.
    if (hasCache && !background) {
        applyVolunteerDetailCache(cached.payload);
    } else if (!hasCache && !background) {
        showDetailContent();
    }

    // Ready cache + soft nav: keep painted content, skip network.
    if (hasReadyCache && !refresh && !background) {
        return;
    }
    if (
        hasReadyCache &&
        background &&
        orgId &&
        isOrgCacheFresh(orgId, cacheKey, NAV_FRESH_MS) &&
        !refresh
    ) {
        return;
    }

    try {
        coordinatorOrgId = user.uid;
        missionHoursCache.clear();

        // 1) Profile + mission map + stats together, then paint Missions/Hours once.
        const profile = await loadApplicantProfile(applicantUserId);
        cachedVolunteerProfile = profile;
        const nameEl = document.getElementById("applicantName");
        if (nameEl && profile?.name) {
            nameEl.dataset.fallback = profile.name;
        }

        restoreOrgMissionMapFromCache(user.uid);
        orgMissionById = await buildOrgMissionMap(user.uid);

        applicantApplications = await loadApplicantApplications(
            user.uid,
            applicantUserId
        );
        const [, , stats] = await Promise.all([
            mergeApplicantFromOrgRosters(user.uid, applicantUserId),
            mergeLedgerCompletedMissions(user.uid, applicantUserId),
            loadVolunteerStats(applicantUserId, user.uid),
        ]);
        volunteerStats = stats;

        if (profile && applicantApplications.length > 0) {
            applicantApplications[0].name =
                applicantApplications[0].name || profile.name;
            applicantApplications[0].email =
                applicantApplications[0].email || profile.email;
            applicantApplications[0].phone =
                applicantApplications[0].phone || profile.phone;
            applicantApplications[0].occupation =
                applicantApplications[0].occupation || profile.occupation;
        }

        renderProfile(profile);
        renderVolunteerStats();
        showDetailContent();
        void refreshVolunteerActivity();
        saveVolunteerDetailCache(user.uid, applicantUserId);

        // Keep activity scoped to this organization (joined missions + hours/points).
        // Do not merge other orgs' missions into the org volunteer details activity.
    } catch (err) {
        console.error("[ERROR] refreshVolunteerDetails:", err);
        if (!hasCache) {
            showDetailError(
                "Could not load volunteer details. Please refresh the page."
            );
        }
    }
}

function bootVolunteerDetailsPage() {
    // Paint immediately if hydrate already ran or cache is available.
    tryEarlyVolunteerDetailPaint();
    wireVolunteerDetailUi();

    onAuthStateChanged(auth, async (user) => {
        if (!user) {
            window.location.href = "/organization/login";
            return;
        }
        if (!(await assertOrgVerified(user))) return;
        const access = await requireOrgPageAccess(user);
        if (!access) return;
        if (!sessionCan(access.session, "volunteers")) {
            blockPageContent(
                "Your account does not include Volunteers access. Ask the organization owner to update your rights."
            );
            return;
        }

        const actor = access.actor;
        const orgId = actor?.uid;
        const userId = getUserIdFromUrl();
        const cached = orgId && userId
            ? readOrgCache(orgId, volunteerDetailCacheKey(userId))
            : null;
        // Always force a network refresh so activity joins are not stuck on a
        // stale cache that under-counted missions.
        void refreshVolunteerDetails(actor, {
            refresh: true,
            background: false,
        });
    });
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootVolunteerDetailsPage);
} else {
    bootVolunteerDetailsPage();
}
