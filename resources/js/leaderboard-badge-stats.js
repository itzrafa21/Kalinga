import { collection, getDocs } from "firebase/firestore";
import { db } from "./firebase.js";

/** @type {Map<string, number> | null} */
let cachedScores = null;

/**
 * Point totals already stored on user documents.
 * @returns {Promise<Map<string, number> | null>} null when the user list could not be read
 */
export async function loadPointScoresByUser({ force = false } = {}) {
    if (cachedScores && !force) return cachedScores;
    try {
        const snap = await getDocs(collection(db, "users"));
        const scores = new Map();
        snap.forEach((row) => {
            const points = Number(row.data()?.totalPoints) || 0;
            if (points > 0) scores.set(row.id, points);
        });
        cachedScores = scores;
        return scores;
    } catch (err) {
        console.warn("[WARN] leaderboard ranks:", err);
        return null;
    }
}

/** Competition rank. Ties share a rank. Zero points is unranked. */
export function pointRankForUser(scores, userId, pendingPoints = 0) {
    if (!scores || !userId) return null;
    const extra = Number(pendingPoints) || 0;
    const mine = (Number(scores.get(userId)) || 0) + (extra > 0 ? extra : 0);
    if (mine <= 0) return null;
    let ahead = 0;
    scores.forEach((score, id) => {
        if (id === userId) return;
        if (score > mine) ahead += 1;
    });
    return ahead + 1;
}

export async function leaderboardRanksForUser(userId, options = {}) {
    const id = String(userId || "").trim();
    if (!id) return { quarterly: null, yearly: null };
    const scores = await loadPointScoresByUser(options);
    if (!scores) return { quarterly: null, yearly: null };
    const rank = pointRankForUser(scores, id, options.pendingPoints);
    return { quarterly: rank, yearly: rank };
}
