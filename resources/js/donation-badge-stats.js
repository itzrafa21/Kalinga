import { collection, collectionGroup, getDocs } from "firebase/firestore";
import { db } from "./firebase.js";

/** Same successful statuses the volunteer activity lists already count. */
export function isSuccessfulDonationRecord(data = {}) {
    const status = String(data.status || "paid").toLowerCase();
    return (
        !status ||
        status === "paid" ||
        status === "completed" ||
        status === "success" ||
        status === "successful" ||
        status === "payment_success"
    );
}

function donorUserId(data = {}) {
    return String(data.volunteerId || data.userId || "").trim();
}

function paymentKey(id, data = {}) {
    return String(data.donationId || data.mayaCheckoutId || id || "").trim();
}

/** @type {Map<string, number> | null} */
let cachedCounts = null;

/**
 * Successful donations per user id.
 * One payment is counted once even if it also exists under a campaign donors list.
 * @returns {Promise<Map<string, number> | null>} null when the donations read failed
 */
export async function loadDonationCountsByUser({ force = false } = {}) {
    if (cachedCounts && !force) return cachedCounts;

    const counts = new Map();
    const seen = new Set();
    let donationsRead = false;

    const add = (id, data) => {
        if (!isSuccessfulDonationRecord(data)) return;
        const userId = donorUserId(data);
        if (!userId) return;
        const key = paymentKey(id, data);
        if (!key || seen.has(key)) return;
        seen.add(key);
        counts.set(userId, (counts.get(userId) || 0) + 1);
    };

    try {
        const snap = await getDocs(collection(db, "donations"));
        snap.forEach((row) => add(row.id, row.data() || {}));
        donationsRead = true;
    } catch (err) {
        console.warn("[WARN] donation badge counts:", err);
    }

    try {
        const snap = await getDocs(collectionGroup(db, "donors"));
        snap.forEach((row) => add(row.id, row.data() || {}));
        donationsRead = true;
    } catch (err) {
        console.warn("[WARN] donor badge counts:", err);
    }

    if (!donationsRead) return null;
    cachedCounts = counts;
    return counts;
}

/** Competition rank: people with the same count share a rank. */
export function donationRankForUser(counts, userId) {
    const mine = counts.get(userId) || 0;
    if (mine <= 0) return null;
    let ahead = 0;
    counts.forEach((count) => {
        if (count > mine) ahead += 1;
    });
    return ahead + 1;
}

export async function donationBadgeStatsForUser(userId, options = {}) {
    const id = String(userId || "").trim();
    if (!id) return { donationCount: null, donationRank: null };
    const counts = await loadDonationCountsByUser(options);
    if (!counts) return { donationCount: null, donationRank: null };
    const donationCount = counts.get(id) || 0;
    return {
        donationCount,
        donationRank:
            donationCount > 0 ? donationRankForUser(counts, id) : null,
    };
}
