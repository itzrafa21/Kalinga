import { db } from "./firebase.js";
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
import {
    applicationDedupeKey,
    resolveMissionIdFromApplication,
} from "./application-storage.js";
import {
    computeMissionDurationHours,
    getLevelForPoints,
    loadPlatformConfig,
    resolveMissionPoints,
} from "./platform-config.js";
import { calculateMissionScheduleStatus } from "./mission-status.js";

const missionHoursCache = new Map();

/** Capitalize the first letter of each word in a person name. */
export function normalizePersonName(name) {
    const raw = String(name ?? "")
        .trim()
        .replace(/\s+/g, " ");
    if (!raw) return "";
    if (raw === "N/A" || raw === "—" || raw === "-") return raw;
    if (/^User\s+/i.test(raw)) return raw;
    return raw
        .split(/(\s+|-)/)
        .map((part) => {
            if (!part || part === "-" || /^\s+$/.test(part)) return part;
            const lower = part.toLowerCase();
            return lower.charAt(0).toUpperCase() + lower.slice(1);
        })
        .join("");
}

function isParticipationStatus(status) {
    const s = String(status || "").trim().toLowerCase();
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

function timestampToMs(value) {
    if (!value) return 0;
    if (typeof value?.toMillis === "function") return value.toMillis() || 0;
    if (typeof value?.seconds === "number") return value.seconds * 1000;
    const t = new Date(value).getTime();
    return Number.isFinite(t) ? t : 0;
}

function pickAttendanceStamp(data = {}, kind = "in") {
    if (kind === "out") {
        return (
            data.timeOutAt ||
            data.checkOutAt ||
            data.checkedOutAt ||
            data.time_out ||
            data.checkoutAt ||
            null
        );
    }
    return (
        data.timeInAt ||
        data.checkInAt ||
        data.checkedInAt ||
        data.time_in ||
        data.timeIn ||
        data.checkinAt ||
        data.check_in_at ||
        null
    );
}

function hoursStayed(data = {}) {
    const start = timestampToMs(pickAttendanceStamp(data, "in"));
    const end = timestampToMs(pickAttendanceStamp(data, "out"));
    if (!start || !end || end <= start) return 0;
    return Math.round(((end - start) / (1000 * 60 * 60)) * 10) / 10;
}

function pointsFromRecord(data = {}, mission = null) {
    const stored =
        Number(data?.points) ||
        Number(data?.missionPointsAwarded) ||
        Number(data?.missionPoints) ||
        Number(data?.rewardPoints) ||
        0;
    if (stored > 0) return stored;
    return Number(resolveMissionPoints(mission)) || 0;
}

function isMissionDataCompleted(mission) {
    if (!mission) return false;
    const st = (mission.status || "").toLowerCase();
    if (
        st === "completed" ||
        st === "done" ||
        st === "history" ||
        mission.movedToHistoryAt != null ||
        mission.pointsAwarded === true
    ) {
        return true;
    }
    return calculateMissionScheduleStatus(mission) === "Completed";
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

    const results = await Promise.all(
        refs.map(async (ref) => {
            try {
                const snap = await getDoc(ref);
                return snap.exists() ? snap : null;
            } catch (err) {
                console.warn("[WARN] volunteer-stats fetch:", ref.path, err);
                return null;
            }
        })
    );

    for (const snap of results) {
        if (snap) return normalizeMissionDoc(snap.data(), oid || orgId);
    }
    return null;
}

function missionHasSchedule(mission) {
    if (!mission) return false;
    if (Number(mission.durationHours) > 0) return true;
    const startTime = mission.startTime || mission.start_time || "";
    const endTime = mission.endTime || mission.end_time || "";
    const date = mission.date || mission.endDate || "";
    return Boolean(date && startTime && endTime);
}

async function fetchMissionDocExpanded(missionId, primaryOrgId, orgHints = []) {
    const hints = new Set();
    const addHint = (id) => {
        const s = String(id || "").trim();
        if (s) hints.add(s);
    };
    addHint(primaryOrgId);
    for (const h of orgHints) addHint(h);

    let submissionData = null;
    try {
        const subSnap = await getDoc(doc(db, "mission_submissions", missionId));
        if (subSnap.exists()) {
            submissionData = subSnap.data();
            addHint(submissionData.orgId || submissionData.organizationId);
        }
    } catch (err) {
        console.warn("[WARN] volunteer-stats submission:", missionId, err);
    }

    // Always try org mission/history for schedule fields — submissions often
    // mark completed without start/end times, which made Hours Volunteered 0.
    const hintList = [...hints];
    let orgMission = null;
    if (hintList.length) {
        const found = await Promise.all(
            hintList.map((oid) => fetchMissionDoc(oid, missionId))
        );
        orgMission = found.find(Boolean) || null;
    }

    if (orgMission && submissionData) {
        const merged = normalizeMissionDoc(
            { ...submissionData, ...orgMission },
            orgMission.orgId || primaryOrgId
        );
        if (!missionHasSchedule(merged) && missionHasSchedule(orgMission)) {
            return normalizeMissionDoc(orgMission, orgMission.orgId || primaryOrgId);
        }
        return merged;
    }
    if (orgMission) return orgMission;
    return submissionData ? normalizeMissionDoc(submissionData) : null;
}

function userIdFromApplicationPath(refPath = "") {
    const parts = refPath.split("/");
    if (parts[0] === "users" && parts[2] === "applications") {
        return parts[1];
    }
    return "";
}

function hoursFromApplicationOrMission(data, mission) {
    const stayed = hoursStayed(data);
    if (stayed > 0) return stayed;
    const fromApp = Number(
        data?.durationHours ??
            data?.missionDurationHours ??
            data?.hours ??
            data?.totalHours ??
            data?.volunteerHours
    );
    if (Number.isFinite(fromApp) && fromApp > 0) return fromApp;
    if (!mission) return 0;
    const stored = Number(
        mission.durationHours ?? mission.missionDurationHours ?? mission.hours
    );
    if (Number.isFinite(stored) && stored > 0) return stored;
    return computeMissionDurationHours(mission) || 0;
}

export function readStoredProfileStats(userData = {}) {
    const missionFields = [
        "missionsCompleted",
        "missions_completed",
        "completedMissions",
        "missionCount",
    ];
    const hourFields = [
        "totalVolunteerHours",
        "hoursVolunteered",
        "volunteerHours",
        "totalHours",
        "hours",
    ];
    let missionsCompleted = 0;
    let totalHours = 0;
    for (const key of missionFields) {
        missionsCompleted = Math.max(
            missionsCompleted,
            Number(userData[key]) || 0
        );
    }
    for (const key of hourFields) {
        totalHours = Math.max(totalHours, Number(userData[key]) || 0);
    }
    return { missionsCompleted, totalHours };
}

function applicationCountsAsCompleted(data, mission) {
    if ((data?.status || "").toLowerCase() === "completed") return true;
    if (data?.missionCompleted === true || data?.attended === true) {
        return true;
    }
    return isMissionDataCompleted(mission);
}

async function resolveMissionDurationHours(missionId, orgId, orgHints = []) {
    if (missionHoursCache.has(missionId)) {
        return missionHoursCache.get(missionId);
    }
    const mission = await fetchMissionDocExpanded(missionId, orgId, orgHints);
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

export async function collectOrgIdHints(userId, coordinatorOrgId = null) {
    const hints = new Set();
    if (coordinatorOrgId) hints.add(coordinatorOrgId);

    try {
        const ledgerSnap = await getDocs(
            collection(db, "users", userId, "pointsLedger")
        );
        ledgerSnap.docs.forEach((d) => {
            const data = d.data();
            const oid = data.orgId || data.organizationId;
            if (oid) hints.add(oid);
        });
    } catch (err) {
        console.warn("[WARN] ledger org hints:", err);
    }

    try {
        const appsSnap = await getDocs(
            collection(db, "users", userId, "applications")
        );
        appsSnap.docs.forEach((d) => {
            const data = d.data();
            const oid = data.orgId || data.organizationId;
            if (oid) hints.add(oid);
        });
    } catch (err) {
        console.warn("[WARN] user applications org hints:", err);
    }

    return hints;
}

function directHoursFromRecord(data) {
    const fromApp = Number(
        data?.durationHours ??
            data?.missionDurationHours ??
            data?.hours ??
            data?.totalHours ??
            data?.volunteerHours
    );
    return Number.isFinite(fromApp) && fromApp > 0 ? fromApp : 0;
}

async function loadUserScopedApplicationDocs(userId) {
    const docs = [];
    const seen = new Set();

    const pushUnique = (snap) => {
        if (!snap?.docs) return;
        snap.docs.forEach((docSnap) => {
            const key = docSnap.ref?.path || docSnap.id;
            if (!key || seen.has(key)) return;
            seen.add(key);
            docs.push(docSnap);
        });
    };

    try {
        const appsSnap = await getDocs(
            collection(db, "users", userId, "applications")
        );
        pushUnique(appsSnap);
    } catch (err) {
        console.warn("[WARN] users applications stats:", err);
    }

    // Prefer indexed userId query over scanning every applications subcollection.
    try {
        const scopedSnap = await getDocs(
            query(
                collectionGroup(db, "applications"),
                where("userId", "==", userId)
            )
        );
        pushUnique(scopedSnap);
    } catch (err) {
        console.warn("[WARN] scoped collectionGroup applications stats:", err);
    }

    return docs;
}

/** Global completed missions + hours (all orgs), aligned with mobile profile. */
export async function computeGlobalVolunteerStats(
    userId,
    coordinatorOrgId = null
) {
    await loadPlatformConfig();
    const hoursByMission = new Map();
    const pointsByMission = new Map();
    const joinedIds = new Set();
    const orgHints = new Set();
    if (coordinatorOrgId) orgHints.add(coordinatorOrgId);

    const pending = [];

    const queueHours = (missionId, hours, points = 0) => {
        if (!missionId) return;
        joinedIds.add(missionId);
        const nextHours = Number(hours) || 0;
        if (!hoursByMission.has(missionId) || (!(hoursByMission.get(missionId) > 0) && nextHours > 0)) {
            hoursByMission.set(missionId, nextHours);
        }
        const nextPoints = Number(points) || 0;
        if (nextPoints > (pointsByMission.get(missionId) || 0)) {
            pointsByMission.set(missionId, nextPoints);
        }
    };

    const queueOrQueue = (missionId, orgId, data) => {
        if (!missionId || hoursByMission.has(missionId)) return;
        if (orgId) orgHints.add(orgId);
        const direct = directHoursFromRecord(data);
        const points = pointsFromRecord(data);
        if (direct > 0) {
            queueHours(missionId, direct, points);
            return;
        }
        pending.push({ missionId, orgId: orgId || "", data });
    };

    const [ledgerSnap, applicationDocs] = await Promise.all([
        getDocs(collection(db, "users", userId, "pointsLedger")).catch(
            (err) => {
                console.warn("[WARN] pointsLedger stats:", err);
                return { docs: [] };
            }
        ),
        loadUserScopedApplicationDocs(userId),
    ]);

    for (const ledgerDoc of ledgerSnap.docs || []) {
        const data = ledgerDoc.data() || {};
        const missionId = ledgerDoc.id;
        if (missionId) joinedIds.add(missionId);
        queueOrQueue(
            missionId,
            data.orgId || data.organizationId || "",
            data
        );
    }

    await Promise.all(
        applicationDocs.map(async (docSnap) => {
            const data = docSnap.data() || {};
            const pathUserId =
                data.userId || userIdFromApplicationPath(docSnap.ref.path);
            if (pathUserId && pathUserId !== userId) return;
            if (!isParticipationStatus(data.status)) return;

            let missionId = resolveMissionIdFromApplication(
                data,
                docSnap.ref.path
            );
            if (!missionId && docSnap.id) missionId = docSnap.id;
            if (!missionId) return;
            joinedIds.add(missionId);
            if (hoursByMission.has(missionId)) {
                queueHours(missionId, 0, pointsFromRecord(data));
                return;
            }

            const orgId = data.orgId || data.organizationId || "";
            const direct = directHoursFromRecord(data);
            const completedLocally =
                (data?.status || "").toLowerCase() === "completed" ||
                data?.missionCompleted === true ||
                data?.attended === true;

            if (completedLocally) {
                if (orgId) orgHints.add(orgId);
                if (direct > 0) {
                    queueHours(missionId, direct);
                    return;
                }
                queueOrQueue(missionId, orgId, data);
                return;
            }

            // Approved/accepted: confirm the mission is completed before counting.
            const mission = await fetchMissionDocExpanded(
                missionId,
                orgId,
                [...orgHints]
            );
            if (!applicationCountsAsCompleted(data, mission)) return;
            if (orgId) orgHints.add(orgId);
            const hours = hoursFromApplicationOrMission(data, mission);
            const points = pointsFromRecord(data, mission);
            if (hours > 0) queueHours(missionId, hours, points);
            else queueOrQueue(missionId, orgId, data);
        })
    );

    const hintList = [...orgHints];
    await Promise.all(
        pending.map(async ({ missionId, orgId, data }) => {
            if (hoursByMission.has(missionId)) return;
            const hours = await resolveMissionDurationHours(
                missionId,
                orgId,
                hintList
            );
            queueHours(
                missionId,
                hours || directHoursFromRecord(data),
                pointsFromRecord(data)
            );
        })
    );

    return finalizeHoursMap(hoursByMission, pointsByMission, joinedIds);
}

function finalizeHoursMap(hoursByMission, pointsByMission = null, joinedIds = null) {
    let totalHours = 0;
    for (const hours of hoursByMission.values()) {
        totalHours += hours;
    }
    let totalPoints = 0;
    if (pointsByMission) {
        for (const points of pointsByMission.values()) {
            totalPoints += Number(points) || 0;
        }
    }
    const missionsCompleted = hoursByMission.size;
    const missionsJoined = Math.max(
        missionsCompleted,
        joinedIds?.size || 0
    );
    return {
        missionsCompleted,
        missionsJoined,
        totalHours: Math.round(totalHours * 10) / 10,
        totalPoints,
    };
}

/**
 * One collectionGroup scan + ledger reads for listed users (admin table).
 * @returns {Map<string, { missionsCompleted: number, totalHours: number }>}
 */
export async function buildGlobalVolunteerStatsIndex(userIds = []) {
    await loadPlatformConfig();
    const filterSet =
        userIds.length > 0 ? new Set(userIds) : null;
    const hoursByUser = new Map();
    const pointsByUser = new Map();
    const joinedByUser = new Map();

    const ensureMap = (uid) => {
        if (!hoursByUser.has(uid)) hoursByUser.set(uid, new Map());
        return hoursByUser.get(uid);
    };
    const markJoined = (uid, missionId) => {
        if (!uid || !missionId) return;
        if (!joinedByUser.has(uid)) joinedByUser.set(uid, new Set());
        joinedByUser.get(uid).add(missionId);
    };
    const rememberPoints = (uid, missionId, points) => {
        const next = Number(points) || 0;
        if (!uid || !missionId || !(next > 0)) return;
        if (!pointsByUser.has(uid)) pointsByUser.set(uid, new Map());
        const byMission = pointsByUser.get(uid);
        if (next > (byMission.get(missionId) || 0)) byMission.set(missionId, next);
    };

    const recordForUser = async (uid, missionId, orgId, data, mission) => {
        if (!uid || !missionId) return;
        markJoined(uid, missionId);
        rememberPoints(uid, missionId, pointsFromRecord(data, mission));
        const hoursByMission = ensureMap(uid);
        if (hoursByMission.has(missionId) && hoursByMission.get(missionId) > 0) return;
        let hours = hoursFromApplicationOrMission(data, mission);
        if (!(hours > 0)) {
            hours = await resolveMissionDurationHours(missionId, orgId, []);
        }
        if (!(hours > 0)) {
            hours = directHoursFromRecord(data);
        }
        hoursByMission.set(missionId, hours);
    };

    try {
        const cgSnap = await getDocs(collectionGroup(db, "applications"));
        await Promise.all(
            cgSnap.docs.map(async (docSnap) => {
                const data = docSnap.data();
                const uid =
                    data.userId || userIdFromApplicationPath(docSnap.ref.path);
                if (!uid || (filterSet && !filterSet.has(uid))) return;
                if (!isParticipationStatus(data.status)) return;

                let missionId = resolveMissionIdFromApplication(
                    data,
                    docSnap.ref.path
                );
                if (!missionId && docSnap.id) missionId = docSnap.id;
                if (!missionId) return;
                markJoined(uid, missionId);

                const orgId = data.orgId || data.organizationId || "";
                const mission = await fetchMissionDocExpanded(
                    missionId,
                    orgId,
                    []
                );
                if (!applicationCountsAsCompleted(data, mission)) return;

                await recordForUser(uid, missionId, orgId, data, mission);
            })
        );
    } catch (err) {
        console.warn("[WARN] batch collectionGroup stats:", err);
    }

    const idsToScan = filterSet ? [...filterSet] : [...hoursByUser.keys()];

    await Promise.all(
        idsToScan.map(async (uid) => {
            try {
                const hints = await collectOrgIdHints(uid);
                const hintList = [...hints];
                const ledgerSnap = await getDocs(
                    collection(db, "users", uid, "pointsLedger")
                );
                for (const ledgerDoc of ledgerSnap.docs) {
                    const data = ledgerDoc.data();
                    const missionId = ledgerDoc.id;
                    markJoined(uid, missionId);
                    const orgId = data.orgId || data.organizationId || "";
                    const mission = await fetchMissionDocExpanded(
                        missionId,
                        orgId,
                        hintList
                    );
                    await recordForUser(uid, missionId, orgId, data, mission);
                }
            } catch (err) {
                console.warn("[WARN] batch ledger stats:", uid, err);
            }
        })
    );

    const index = new Map();
    for (const uid of idsToScan) {
        index.set(
            uid,
            finalizeHoursMap(
                hoursByUser.get(uid) || new Map(),
                pointsByUser.get(uid) || new Map(),
                joinedByUser.get(uid) || new Set()
            )
        );
    }
    return index;
}

/**
 * Write missions, hours, and points onto the user when the live count is higher.
 * Returns the totals that should be shown.
 */
export async function persistVolunteerLiveTotals(userId, data = {}, live = {}) {
    const missionsJoined = Math.max(
        Number(data.missionsCompleted ?? data.missionsJoined) || 0,
        Number(live.missionsJoined || live.missionsCompleted) || 0
    );
    const hours = Math.max(
        Number(data.totalVolunteerHours ?? data.hoursVolunteered) || 0,
        Number(live.totalHours) || 0
    );
    const points = Math.max(
        Number(data.totalPoints) || 0,
        Number(live.totalPoints) || 0
    );
    const roundedHours = Math.round(hours * 10) / 10;
    const storedMissions = Number(data.missionsCompleted ?? data.missionsJoined) || 0;
    const storedHours = Number(data.totalVolunteerHours ?? data.hoursVolunteered) || 0;
    const storedPoints = Number(data.totalPoints) || 0;
    const next = {
        ...data,
        missionsCompleted: missionsJoined,
        missionsJoined,
        totalVolunteerHours: roundedHours,
        hoursVolunteered: roundedHours,
        totalPoints: points,
    };
    if (
        !userId ||
        (missionsJoined === storedMissions &&
            roundedHours === storedHours &&
            points === storedPoints)
    ) {
        return next;
    }
    try {
        await loadPlatformConfig();
        const level = getLevelForPoints(points);
        const volunteerLevel = level.name || data.volunteerLevel || "";
        await updateDoc(doc(db, "users", userId), {
            missionsCompleted: missionsJoined,
            missionsJoined,
            totalVolunteerHours: roundedHours,
            hoursVolunteered: roundedHours,
            totalPoints: points,
            volunteerLevel,
            updatedAt: new Date().toISOString(),
        });
        next.volunteerLevel = volunteerLevel;
    } catch (err) {
        console.warn("[WARN] persist volunteer live totals:", userId, err);
    }
    return next;
}

function missionBelongsToOrg(missionId, data, mission, orgId, orgMissionById) {
    if (!orgId || !missionId) return false;
    if (orgMissionById?.has(missionId)) return true;
    const oid =
        data?.orgId ||
        data?.organizationId ||
        mission?.orgId ||
        mission?.organizationId ||
        "";
    return oid === orgId;
}

async function recordOrgMissionHours(
    hoursByMission,
    missionId,
    data,
    orgId,
    orgMissionById
) {
    if (!missionId || hoursByMission.has(missionId)) return;

    const status = (data?.status || "approved").toLowerCase();
    if (!isParticipationStatus(status)) return;

    let mission = orgMissionById.get(missionId);
    if (!mission) {
        mission = await fetchMissionDocExpanded(missionId, orgId, [orgId]);
        if (mission) orgMissionById.set(missionId, mission);
    }

    if (!missionBelongsToOrg(missionId, data, mission, orgId, orgMissionById)) {
        return;
    }

    let hours = hoursFromApplicationOrMission(data, mission);
    if (!Number.isFinite(hours) || hours <= 0) {
        hours = await resolveMissionDurationHours(missionId, orgId, [orgId]);
    }
    if (hours > 0) {
        hoursByMission.set(missionId, hours);
    }
}

/**
 * Org-scoped volunteer hours for one user (ledger + applications + loaded rows).
 */
export async function computeOrgVolunteerHoursForUser(
    userId,
    orgId,
    orgMissionById,
    volunteerRowsForUser = []
) {
    const hoursByMission = new Map();
    if (!userId || !orgId) {
        return { totalHours: 0 };
    }

    const map = orgMissionById || new Map();

    for (const row of volunteerRowsForUser) {
        await recordOrgMissionHours(
            hoursByMission,
            row.missionId,
            row,
            orgId,
            map
        );
    }

    try {
        const ledgerSnap = await getDocs(
            collection(db, "users", userId, "pointsLedger")
        );
        for (const ledgerDoc of ledgerSnap.docs) {
            const data = ledgerDoc.data();
            const missionId = ledgerDoc.id;
            const ledgerOrgId = data.orgId || data.organizationId || "";
            if (ledgerOrgId && ledgerOrgId !== orgId) continue;
            await recordOrgMissionHours(
                hoursByMission,
                missionId,
                data,
                orgId,
                map
            );
        }
    } catch (err) {
        console.warn("[WARN] org hours ledger:", userId, err);
    }

    try {
        const appsSnap = await getDocs(
            collection(db, "users", userId, "applications")
        );
        for (const docSnap of appsSnap.docs) {
            const data = docSnap.data();
            let missionId = resolveMissionIdFromApplication(
                data,
                docSnap.ref.path
            );
            if (!missionId && docSnap.id) missionId = docSnap.id;
            if (!missionId) continue;

            const appOrg = data.orgId || data.organizationId || "";
            if (appOrg && appOrg !== orgId && !map.has(missionId)) continue;

            await recordOrgMissionHours(
                hoursByMission,
                missionId,
                data,
                orgId,
                map
            );
        }
    } catch (err) {
        console.warn("[WARN] org hours user apps:", userId, err);
    }

    let totalHours = 0;
    for (const hours of hoursByMission.values()) {
        totalHours += hours;
    }

    return {
        totalHours: Math.round(totalHours * 10) / 10,
        missionsCounted: hoursByMission.size,
    };
}

/**
 * Sum org volunteer hours across all unique volunteers on the page.
 */
export async function computeOrgVolunteersTotalHours(
    orgId,
    orgMissionById,
    volunteerRows = []
) {
    if (!orgId || !volunteerRows.length) {
        return 0;
    }

    const map = orgMissionById || new Map();
    const byUser = new Map();

    for (const row of volunteerRows) {
        const uid = String(row.userId || "").trim();
        if (!uid) continue;
        if (!byUser.has(uid)) byUser.set(uid, []);
        byUser.get(uid).push(row);
    }

    if (byUser.size === 0) return 0;

    await loadPlatformConfig();

    let total = 0;
    for (const [uid, rows] of byUser) {
        const { totalHours } = await computeOrgVolunteerHoursForUser(
            uid,
            orgId,
            map,
            rows
        );
        total += totalHours;
    }

    return Math.round(total * 10) / 10;
}
