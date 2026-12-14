import { db } from "./firebase.js";
import {
    collection,
    doc,
    getDoc,
    getDocs,
    setDoc,
    updateDoc,
    serverTimestamp,
} from "firebase/firestore";
import {
    loadPlatformConfig,
    resolveMissionPoints,
    getLevelForPoints,
    getLevels,
    evaluateBadgeUnlocks,
    computeMissionPointsPayload,
    computeMissionDurationHours,
} from "./platform-config.js";
import {
    donationRankForUser,
    loadDonationCountsByUser,
} from "./donation-badge-stats.js";
import {
    leaderboardRanksForUser,
    loadPointScoresByUser,
    pointRankForUser,
} from "./leaderboard-badge-stats.js";

async function listApprovedVolunteerUserIds(orgId, missionId) {
    const userIds = new Set();

    if (orgId) {
        try {
            const rosterSnap = await getDocs(
                collection(db, "organizations", orgId, "missions", missionId, "volunteers")
            );
            rosterSnap.forEach((d) => {
                const st = (d.data().status || "").toLowerCase();
                if (st === "approved" || st === "accepted") {
                    userIds.add(d.id);
                }
            });
        } catch (err) {
            console.warn("[WARN] roster for points award:", err);
        }
    }

    if (userIds.size === 0 && orgId) {
        try {
            const appsSnap = await getDocs(
                collection(
                    db,
                    "organizations",
                    orgId,
                    "missions",
                    missionId,
                    "applications"
                )
            );
            appsSnap.forEach((d) => {
                const data = d.data();
                const st = (data.status || "").toLowerCase();
                if ((st === "approved" || st === "accepted") && data.userId) {
                    userIds.add(data.userId);
                }
            });
        } catch (err) {
            console.warn("[WARN] applications for points award:", err);
        }
    }

    return [...userIds];
}

/**
 * Award missionPoints to approved volunteers when a mission ends.
 * Idempotent via users/{uid}/pointsLedger/{missionId}.
 */
export async function awardMissionPoints(orgId, missionId, mission) {
    if (!missionId || !mission) return;

    let missionDoc = { ...mission };
    if (
        (missionDoc.missionPoints == null || missionDoc.missionPoints === "") &&
        missionDoc.type
    ) {
        const computed = await computeMissionPointsPayload(missionDoc);
        missionDoc = { ...missionDoc, ...computed };
    }

    if (missionDoc.pointsAwarded === true) return;

    const points = resolveMissionPoints(missionDoc);
    if (!points) return;

    await loadPlatformConfig();

    const userIds = await listApprovedVolunteerUserIds(orgId, missionId);
    if (userIds.length === 0) return;

    for (const uid of userIds) {
        const ledgerRef = doc(db, "users", uid, "pointsLedger", missionId);
        const ledgerSnap = await getDoc(ledgerRef);
        if (ledgerSnap.exists()) continue;

        const userRef = doc(db, "users", uid);
        const userSnap = await getDoc(userRef);
        const user = userSnap.exists() ? userSnap.data() : {};

        const totalPoints = (Number(user.totalPoints) || 0) + points;
        const missionsCompleted = (Number(user.missionsCompleted) || 0) + 1;
        const level = getLevelForPoints(totalPoints);
        const leaderboardRanks = await leaderboardRanksForUser(uid, {
            pendingPoints: points,
        });
        const badges = evaluateBadgeUnlocks({
            ...user,
            totalPoints,
            missionsCompleted,
            volunteerLevel: level.name,
            leaderboardRanks,
        });

        const durationHours =
            Number(missionDoc.durationHours) ||
            computeMissionDurationHours(missionDoc) ||
            0;
        const totalVolunteerHours =
            (Number(user.totalVolunteerHours ?? user.hoursVolunteered) || 0) +
            (durationHours > 0 ? durationHours : 0);

        await setDoc(ledgerRef, {
            missionId,
            orgId: orgId || missionDoc.orgId || "",
            points,
            durationHours: durationHours > 0 ? durationHours : 0,
            hours: durationHours > 0 ? durationHours : 0,
            awardedAt: serverTimestamp(),
        });

        await setDoc(
            userRef,
            {
                totalPoints,
                missionsCompleted,
                totalVolunteerHours:
                    Math.round(totalVolunteerHours * 10) / 10,
                hoursVolunteered: Math.round(totalVolunteerHours * 10) / 10,
                volunteerLevel: level.name,
                badges,
                updatedAt: serverTimestamp(),
            },
            { merge: true }
        );

        if (orgId) {
            try {
                await setDoc(
                    doc(db, "organizations", orgId, "missions", missionId, "volunteers", uid),
                    { missionPointsAwarded: points, updatedAt: serverTimestamp() },
                    { merge: true }
                );
            } catch {
                /* mission may already be deleted from org missions */
            }
        }
    }

    const awardedUpdate = {
        pointsAwarded: true,
        pointsAwardedAt: serverTimestamp(),
        missionPoints: points,
    };

    if (orgId) {
        try {
            await updateDoc(
                doc(db, "organizations", orgId, "history", missionId),
                awardedUpdate
            );
        } catch {
            /* history doc may not exist yet */
        }
    }

    if (orgId) {
        try {
            await updateDoc(
                doc(db, "organizations", orgId, "missions", missionId),
                awardedUpdate
            );
        } catch {
            /* live mission may already be in history */
        }
    }

    try {
        await updateDoc(doc(db, "mission_submissions", missionId), awardedUpdate);
    } catch {
        /* submission may not exist */
    }
}

/**
 * Recalculate volunteerLevel (and badges) for users from the current levels ladder.
 * Call after Rules & Rewards levels are saved so custom bands apply immediately.
 * @returns {Promise<number>} number of user docs updated
 */
export async function recalculateVolunteerLevelsFromConfig(levels = null) {
    const list = Array.isArray(levels) && levels.length ? levels : null;
    if (!list) {
        await loadPlatformConfig(true);
    }
    const ladder = list || getLevels();
    if (!ladder.length) return 0;

    const snap = await getDocs(collection(db, "users"));
    const [donationCounts, pointScores] = await Promise.all([
        loadDonationCountsByUser({ force: true }),
        loadPointScoresByUser({ force: true }),
    ]);
    let updated = 0;

    for (const d of snap.docs) {
        const data = d.data() || {};
        const donationCount = donationCounts?.get(d.id) || 0;
        const hasVolunteerSignal =
            data.totalPoints != null ||
            data.volunteerLevel ||
            data.missionsCompleted != null ||
            data.applicationCount != null ||
            Array.isArray(data.badges) ||
            donationCount > 0;
        if (!hasVolunteerSignal) continue;

        const totalPoints = Number(data.totalPoints) || 0;
        const level = getLevelForPoints(totalPoints, ladder);
        const nextName = level.name || "";
        const badges = evaluateBadgeUnlocks({
            ...data,
            totalPoints,
            missionsCompleted:
                Number(data.missionsCompleted) ||
                Number(data.applicationCount) ||
                0,
            totalVolunteerHours:
                Number(data.totalVolunteerHours ?? data.hoursVolunteered) || 0,
            volunteerLevel: nextName,
            donationCount: donationCounts ? donationCount : null,
            donationRank:
                donationCounts && donationCount > 0
                    ? donationRankForUser(donationCounts, d.id)
                    : null,
            leaderboardRanks: pointScores
                ? {
                      quarterly: pointRankForUser(pointScores, d.id),
                      yearly: pointRankForUser(pointScores, d.id),
                  }
                : null,
        });

        const prevBadges = Array.isArray(data.badges) ? data.badges : [];
        const badgesUnchanged =
            prevBadges.length === badges.length &&
            prevBadges.every((b, i) => String(b) === String(badges[i]));

        if (String(data.volunteerLevel || "") === nextName && badgesUnchanged) {
            continue;
        }

        await updateDoc(d.ref, {
            volunteerLevel: nextName,
            badges,
            updatedAt: serverTimestamp(),
        });
        updated += 1;
    }

    return updated;
}
