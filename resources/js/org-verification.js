import { db } from "./firebase.js";
import { getAuth, signOut } from "firebase/auth";
import {
    collection,
    doc,
    getDoc,
    getDocs,
    query,
    updateDoc,
    where,
} from "firebase/firestore";
import {
    ORG_CACHE_KEYS,
    NAV_FRESH_MS,
    readOrgCache,
    writeOrgCache,
    isOrgCacheFresh,
    invalidateOrgCache,
} from "./org-data-cache.js";

const orgProfileMemory = new Map();
const orgProfileInflight = new Map();

/**
 * Load organizations/{uid} once per navigation window.
 * Shared by verification, sidebar, and page scripts.
 */
export async function getOrgProfileOnce(uid, { force = false } = {}) {
    if (!uid) return null;

    if (!force) {
        const mem = orgProfileMemory.get(uid);
        if (mem && Date.now() - mem.at < NAV_FRESH_MS) {
            return mem.data;
        }
        if (isOrgCacheFresh(uid, ORG_CACHE_KEYS.ORG_DOC)) {
            const entry = readOrgCache(uid, ORG_CACHE_KEYS.ORG_DOC);
            if (entry?.payload) {
                orgProfileMemory.set(uid, {
                    data: entry.payload,
                    at: entry.cachedAt || Date.now(),
                });
                return entry.payload;
            }
        }
    }

    if (!force && orgProfileInflight.has(uid)) {
        return orgProfileInflight.get(uid);
    }

    const promise = (async () => {
        const snap = await getDoc(doc(db, "organizations", uid));
        if (!snap.exists()) {
            orgProfileMemory.set(uid, { data: null, at: Date.now() });
            return null;
        }
        const data = snap.data();
        writeOrgCache(uid, ORG_CACHE_KEYS.ORG_DOC, data);
        const displayName =
            organizationDisplayNameFromData(data) || "";
        writeOrgCache(uid, ORG_CACHE_KEYS.SIDEBAR, {
            displayName: displayName || "Organization",
            orgData: data,
        });
        orgProfileMemory.set(uid, { data, at: Date.now() });
        return data;
    })().finally(() => {
        orgProfileInflight.delete(uid);
    });

    orgProfileInflight.set(uid, promise);
    return promise;
}

export function invalidateOrgProfileCache(uid) {
    if (!uid) return;
    orgProfileMemory.delete(uid);
    orgProfileInflight.delete(uid);
    invalidateOrgCache(uid, ORG_CACHE_KEYS.ORG_DOC);
    invalidateOrgCache(uid, ORG_CACHE_KEYS.SIDEBAR);
}

export const ORG_VERIFICATION_STATUS = {
    PENDING: "pending",
    APPROVED: "approved",
    REJECTED: "rejected",
    DEACTIVATED: "deactivated",
};

/** Allowed org-chosen inactivity windows before auto-deactivation. */
export const ORG_INACTIVITY_MONTH_OPTIONS = [3, 6, 12, 24];
export const ORG_INACTIVITY_DEFAULT_MONTHS = 3;
/** @deprecated Prefer orgInactivityMs(data); kept for callers that need a fixed fallback. */
export const ORG_INACTIVITY_MS =
    ORG_INACTIVITY_DEFAULT_MONTHS * 30 * 24 * 60 * 60 * 1000;
const ORG_ACTIVITY_TOUCH_MS = 12 * 60 * 60 * 1000;
export const ORG_INACTIVITY_REASON =
    "Automatically deactivated after inactivity without use.";

/** Max review history entries kept on the organization document. */
const ORG_REVIEW_HISTORY_LIMIT = 40;

/**
 * Normalize stored verification review history (newest last).
 * @param {Record<string, any>|null|undefined} data
 * @returns {Array<{action: string, reason: string, at: string, by: string}>}
 */
function normalizeReviewHistoryEntry(item) {
    if (!item || typeof item !== "object") return null;
    const action = String(item.action || "").trim().toLowerCase();
    if (!action) return null;
    return {
        action,
        reason: String(item.reason || "").trim(),
        at: String(item.at || "").trim(),
        by: String(item.by || "").trim(),
    };
}

function reviewHistoryDayKey(at) {
    const ms = Date.parse(String(at || "").trim());
    if (!Number.isFinite(ms) || ms <= 0) return "";
    return new Date(ms).toISOString().slice(0, 10);
}

function reviewHistoryDedupeKey(entry) {
    const action = String(entry?.action || "").trim().toLowerCase();
    const reason = String(entry?.reason || "")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, " ");
    const day = reviewHistoryDayKey(entry?.at);
    // Verified notes are generic — collapse same-day repeats.
    if (action === "verified" || action === "approved") {
        return `verified|${reason || "verified"}|${day}`;
    }
    // Collapse history + previousReason copies of the same event (same day).
    if (action === "rejected" || action === "deactivated") {
        return `${action}|${reason}|${day}`;
    }
    return `${action}|${reason}|${day || String(entry?.at || "").trim()}`;
}

function mergeReviewHistoryEntries(entries) {
    const byKey = new Map();
    for (const entry of entries) {
        if (!entry) continue;
        const key = reviewHistoryDedupeKey(entry);
        const prev = byKey.get(key);
        if (!prev) {
            byKey.set(key, entry);
            continue;
        }
        // Prefer the copy that has a timestamp / actor.
        const prevScore = (prev.at ? 2 : 0) + (prev.by ? 1 : 0);
        const nextScore = (entry.at ? 2 : 0) + (entry.by ? 1 : 0);
        if (nextScore > prevScore) byKey.set(key, entry);
        else if (nextScore === prevScore && entry.at && prev.at) {
            const prevMs = Date.parse(prev.at) || 0;
            const nextMs = Date.parse(entry.at) || 0;
            if (nextMs >= prevMs) byKey.set(key, entry);
        }
    }
    return Array.from(byKey.values());
}

function hasReviewReason(entries, action, reason, at = "") {
    const normalized = String(reason || "")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, " ");
    if (!normalized) return false;
    const day = reviewHistoryDayKey(at);
    return entries.some((item) => {
        const itemAction = String(item.action || "").trim().toLowerCase();
        const itemReason = String(item.reason || "")
            .trim()
            .toLowerCase()
            .replace(/\s+/g, " ");
        if (itemReason !== normalized) return false;
        const actionMatch =
            action === "rejected" || action === "deactivated"
                ? itemAction === "rejected" || itemAction === "deactivated"
                : itemAction === action;
        if (!actionMatch) return false;
        if (!day) return true;
        const itemDay = reviewHistoryDayKey(item.at);
        return !itemDay || itemDay === day;
    });
}

export function getOrgVerificationReviewHistory(data) {
    const raw = Array.isArray(data?.verificationReviewHistory)
        ? data.verificationReviewHistory
        : [];
    const entries = mergeReviewHistoryEntries(
        raw.map(normalizeReviewHistoryEntry).filter(Boolean)
    );

    const key = getOrgVerificationKey(data);
    const currentReason = String(
        data?.rejectionReason || data?.deactivationReason || ""
    ).trim();
    const previousReason = String(
        data?.previousRejectionReason || data?.previousDeactivationReason || ""
    ).trim();
    const atMs =
        orgDeactivatedAtMs(data) ||
        timestampToMs(data?.rejectedAt) ||
        timestampToMs(data?.updatedAt) ||
        null;
    const at = atMs ? new Date(atMs).toISOString() : "";
    const by = String(data?.verifiedBy || "").trim();

    // Only synthesize the live reason when history does not already include it.
    if (
        currentReason &&
        (key === "rejected" || key === "deactivated") &&
        !hasReviewReason(entries, key, currentReason)
    ) {
        entries.push({
            action: key === "deactivated" ? "deactivated" : "rejected",
            reason: currentReason,
            at,
            by,
        });
    }

    // Previous reason is a fallback for re-verified orgs before history existed.
    // Skip when history already has that reason.
    const previousAction =
        String(data?.previousReviewAction || "").trim().toLowerCase() ===
        "deactivated"
            ? "deactivated"
            : "rejected";
    const previousAt = String(data?.previousRejectedAt || "").trim();
    if (
        previousReason &&
        !hasReviewReason(entries, previousAction, previousReason, previousAt)
    ) {
        entries.push({
            action: previousAction,
            reason: previousReason,
            at: previousAt,
            by: String(data?.previousReviewedBy || "").trim(),
        });
    }

    return mergeReviewHistoryEntries(entries);
}

export function orgHasVerificationReviewHistory(data) {
    return getOrgVerificationReviewHistory(data).length > 0;
}

/**
 * Build the next history array after a verify / reject / deactivate action.
 * @param {Record<string, any>|null|undefined} data
 * @param {{ action: string, reason?: string, by?: string, at?: string }} entry
 */
export function appendOrgVerificationReviewHistory(data, entry) {
    const action = String(entry?.action || "").trim().toLowerCase();
    if (!action) return [];

    let existing = Array.isArray(data?.verificationReviewHistory)
        ? data.verificationReviewHistory
              .map(normalizeReviewHistoryEntry)
              .filter(Boolean)
        : [];

    // Persist a one-time backfill from legacy rejectionReason before appending.
    if (!existing.length) {
        const legacyReason = String(
            data?.rejectionReason || data?.deactivationReason || ""
        ).trim();
        const legacyKey = getOrgVerificationKey(data);
        if (
            legacyReason &&
            (legacyKey === "rejected" || legacyKey === "deactivated")
        ) {
            const atMs =
                orgDeactivatedAtMs(data) ||
                timestampToMs(data?.rejectedAt) ||
                null;
            existing = [
                {
                    action:
                        legacyKey === "deactivated" ? "deactivated" : "rejected",
                    reason: legacyReason,
                    at: atMs ? new Date(atMs).toISOString() : "",
                    by: String(data?.verifiedBy || "").trim(),
                },
            ];
        }
    }

    const nextEntry = {
        action,
        reason: String(entry?.reason || "").trim(),
        at: String(entry?.at || new Date().toISOString()).trim(),
        by: String(entry?.by || "").trim(),
    };
    // Avoid writing an immediate duplicate of the latest matching event.
    const last = existing[existing.length - 1];
    if (
        last &&
        reviewHistoryDedupeKey(last) === reviewHistoryDedupeKey(nextEntry)
    ) {
        return mergeReviewHistoryEntries(existing).slice(
            -ORG_REVIEW_HISTORY_LIMIT
        );
    }
    return mergeReviewHistoryEntries([...existing, nextEntry]).slice(
        -ORG_REVIEW_HISTORY_LIMIT
    );
}

/**
 * Fields that preserve the latest rejection/deactivation reason across re-verify.
 * @param {Record<string, any>|null|undefined} data
 */
export function orgPreviousReviewReasonPatch(data) {
    const reason = String(
        data?.rejectionReason || data?.deactivationReason || ""
    ).trim();
    if (!reason) return {};
    const key = getOrgVerificationKey(data);
    const atMs =
        orgDeactivatedAtMs(data) || timestampToMs(data?.rejectedAt) || null;
    return {
        previousRejectionReason: reason,
        previousReviewAction:
            key === "deactivated" ? "deactivated" : "rejected",
        previousRejectedAt: atMs ? new Date(atMs).toISOString() : "",
        previousReviewedBy: String(data?.verifiedBy || "").trim(),
    };
}

function timestampToMs(value) {
    if (!value) return null;
    if (typeof value.toDate === "function") {
        const ms = value.toDate().getTime();
        return Number.isNaN(ms) ? null : ms;
    }
    if (typeof value.seconds === "number") return value.seconds * 1000;
    if (typeof value.__ts === "string") {
        const ms = new Date(value.__ts).getTime();
        return Number.isNaN(ms) ? null : ms;
    }
    const ms = new Date(value).getTime();
    return Number.isNaN(ms) ? null : ms;
}

/** Last sign-in or portal visit, otherwise the verification or registration date. */
export function orgLastUsedMs(data) {
    if (!data) return null;
    return (
        timestampToMs(data.lastActiveAt) ||
        timestampToMs(data.verifiedAt) ||
        timestampToMs(data.createdAt) ||
        timestampToMs(data.registeredAt) ||
        timestampToMs(data.submittedAt)
    );
}

const DAY_MS = 24 * 60 * 60 * 1000;
const MONTH_MS = 30 * DAY_MS;

/** Org-selected inactivity months (3 / 6 / 12 / 24), or the default. */
export function orgInactivityMonths(data) {
    const n = Number(data?.inactivityDeactivateMonths);
    if (ORG_INACTIVITY_MONTH_OPTIONS.includes(n)) return n;
    return ORG_INACTIVITY_DEFAULT_MONTHS;
}

/** True when the org explicitly saved a deactivation period. */
export function orgHasInactivityPeriod(data) {
    const n = Number(data?.inactivityDeactivateMonths);
    return ORG_INACTIVITY_MONTH_OPTIONS.includes(n);
}

/** Scheduled deactivation timestamp from last use + chosen inactivity months. */
export function orgScheduledDeactivationMs(data) {
    if (!orgHasInactivityPeriod(data)) return null;
    const last = orgLastUsedMs(data);
    if (!last) return null;
    return last + orgInactivityMs(data);
}

function formatOrgDeactivationDate(ms) {
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
    });
}

/** Actual deactivation timestamp for a deactivated org. */
export function orgDeactivatedAtMs(data) {
    if (!data) return null;
    return (
        timestampToMs(data.deactivatedAt) ||
        timestampToMs(data.rejectedAt) ||
        null
    );
}

/**
 * Admin status note:
 * - Deactivated orgs: show when the account was deactivated.
 * - Verified orgs inactive ≥ 1 month with a chosen period: show scheduled date.
 */
export function orgInactivityPeriodLabel(data) {
    if (!data) return "";

    if (getOrgVerificationKey(data) === "deactivated") {
        const deactivatedMs = orgDeactivatedAtMs(data);
        if (!deactivatedMs) return "";
        const dateLabel = formatOrgDeactivationDate(deactivatedMs);
        return dateLabel ? `Deactivated ${dateLabel}` : "";
    }

    if (!orgHasInactivityPeriod(data)) return "";
    if (!isOrgVerified(data)) return "";

    const last = orgLastUsedMs(data);
    if (!last) return "";

    const inactiveForMs = Date.now() - last;
    if (inactiveForMs < MONTH_MS) return "";

    const deactivationMs = orgScheduledDeactivationMs(data);
    if (!deactivationMs) return "";

    const dateLabel = formatOrgDeactivationDate(deactivationMs);
    if (!dateLabel) return "";

    const months = orgInactivityMonths(data);
    const unit = months === 1 ? "month" : "months";
    return `Deactivates ${dateLabel} (${months} ${unit} inactivity)`;
}

export function orgInactivityMs(data) {
    return orgInactivityMonths(data) * MONTH_MS;
}

function orgInactivityReason(data) {
    const months = orgInactivityMonths(data);
    const unit = months === 1 ? "month" : "months";
    return `Automatically deactivated after ${months} ${unit} without use.`;
}

/**
 * Deactivate a verified organization that has not been used for its configured inactivity period.
 * When recordUse is true, a current visit refreshes lastActiveAt if the org is still active.
 * Admin views do not call this — only organization portal access applies the chosen period.
 */
export async function applyOrgInactivity(orgId, data, { recordUse = false } = {}) {
    if (!orgId || !data || !isOrgVerified(data)) return data;

    const now = Date.now();
    const last = orgLastUsedMs(data);
    if (last && now - last >= orgInactivityMs(data)) {
        const reason = orgInactivityReason(data);
        const at = new Date(now).toISOString();
        const patch = {
            verified: false,
            verificationStatus: ORG_VERIFICATION_STATUS.DEACTIVATED,
            rejectedAt: at,
            deactivatedAt: at,
            rejectionReason: reason,
            verificationReviewHistory: appendOrgVerificationReviewHistory(data, {
                action: "deactivated",
                reason,
                at,
                by: "system",
            }),
        };
        try {
            await updateDoc(doc(db, "organizations", orgId), patch);
        } catch (err) {
            console.warn("[WARN] inactivity deactivation:", orgId, err);
        }
        invalidateOrgProfileCache(orgId);
        return { ...data, ...patch };
    }

    if (!recordUse) return data;

    const activeMs = timestampToMs(data.lastActiveAt);
    if (activeMs && now - activeMs < ORG_ACTIVITY_TOUCH_MS) return data;

    const lastActiveAt = new Date(now).toISOString();
    try {
        await updateDoc(doc(db, "organizations", orgId), { lastActiveAt });
        const next = { ...data, lastActiveAt };
        writeOrgCache(orgId, ORG_CACHE_KEYS.ORG_DOC, next);
        orgProfileMemory.set(orgId, { data: next, at: now });
        return next;
    } catch (err) {
        console.warn("[WARN] lastActiveAt:", orgId, err);
        return data;
    }
}

const ORG_LOGIN_PATH = "/organization/login";

function hasVerifiedHistory(data) {
    return Boolean(data?.verifiedAt || data?.previouslyVerified === true);
}

/** @returns {boolean} */
export function isOrgVerified(data) {
    if (!data) return false;
    const status = String(data.verificationStatus || "").toLowerCase();
    if (
        status === ORG_VERIFICATION_STATUS.REJECTED ||
        status === ORG_VERIFICATION_STATUS.DEACTIVATED
    ) {
        return false;
    }
    if (data.verified === true) return true;
    if (status === ORG_VERIFICATION_STATUS.APPROVED) return true;
    if (status === ORG_VERIFICATION_STATUS.PENDING || data.verified === false) {
        return false;
    }
    // Organizations registered before verification was added
    return true;
}

export function getOrgVerificationKey(data) {
    if (!data) return "unknown";
    if (isOrgVerified(data)) return "verified";
    const status = String(data.verificationStatus || "").toLowerCase();
    if (status === ORG_VERIFICATION_STATUS.DEACTIVATED) return "deactivated";
    // Legacy: deactivate previously wrote "rejected" while keeping verifiedAt
    if (status === ORG_VERIFICATION_STATUS.REJECTED) {
        return hasVerifiedHistory(data) ? "deactivated" : "rejected";
    }
    return "pending";
}

export function getOrgVerificationLabel(data) {
    const key = getOrgVerificationKey(data);
    if (key === "verified") return "Verified";
    if (key === "deactivated") return "Deactivated";
    if (key === "rejected") return "Rejected";
    return "Pending approval";
}

export function getVerificationBlockMessage(reason) {
    switch (reason) {
        case "deactivated":
            return "Your organization account has been deactivated. Please contact the administrator for assistance.";
        case "rejected":
            return "Your organization registration was not approved. Please contact the administrator for assistance.";
        case "no_profile":
            return "Organization profile not found. Please contact support.";
        default:
            return "Your organization is pending admin approval. You can sign in after an administrator verifies your account.";
    }
}

export async function fetchOrgVerification(uid, { force = false } = {}) {
    const loaded = await getOrgProfileOnce(uid, { force });
    if (!loaded) {
        return { ok: false, reason: "no_profile", data: null };
    }
    const data = await applyOrgInactivity(uid, loaded, { recordUse: true });
    if (isOrgVerified(data)) {
        return { ok: true, reason: "verified", data };
    }
    const key = getOrgVerificationKey(data);
    if (key === "deactivated") {
        return { ok: false, reason: "deactivated", data };
    }
    if (key === "rejected") {
        return { ok: false, reason: "rejected", data };
    }
    return { ok: false, reason: "pending", data };
}

export function getVerificationBlockMessageForData(data, reason) {
    if (reason === "deactivated" && data?.rejectionReason) {
        return `Your organization account has been deactivated: ${data.rejectionReason}`;
    }
    if (reason === "rejected" && data?.rejectionReason) {
        return `Your organization registration was not approved: ${data.rejectionReason}`;
    }
    return getVerificationBlockMessage(reason);
}

/**
 * Redirects and signs out when the org is not verified. Returns true when access is allowed.
 */
export async function assertOrgVerified(user) {
    if (!user) {
        window.location.href = ORG_LOGIN_PATH;
        return false;
    }

    const email = user.email || "";
    if (
        email.includes("@admin.kalinga.com") ||
        email.includes("admin@")
    ) {
        window.location.href = "/admin/dashboard";
        return false;
    }

    try {
        // Prefer cache for fast nav; if it would block, recheck live so a recent
        // admin approval is not hidden behind a stale "pending" org-doc cache.
        let check = await fetchOrgVerification(user.uid);
        if (!check.ok) {
            invalidateOrgProfileCache(user.uid);
            check = await fetchOrgVerification(user.uid, { force: true });
        }
        if (check.ok) return true;

        // Team users are stored under the owner org, not organizations/{theirUid}.
        if (check.reason === "no_profile") {
            const { findTeamMembership } = await import("./org-team.js");
            const membership = await findTeamMembership(user);
            if (membership?.orgId) {
                if (membership.member?.status === "disabled") {
                    const auth = getAuth();
                    try {
                        await signOut(auth);
                    } catch {
                        /* ignore */
                    }
                    sessionStorage.setItem(
                        "orgLoginBlockReason",
                        "Your organization access has been disabled. Contact the account owner."
                    );
                    window.location.href = ORG_LOGIN_PATH;
                    return false;
                }

                let orgCheck = await fetchOrgVerification(membership.orgId);
                if (!orgCheck.ok) {
                    invalidateOrgProfileCache(membership.orgId);
                    orgCheck = await fetchOrgVerification(membership.orgId, {
                        force: true,
                    });
                }
                if (orgCheck.ok) return true;

                const auth = getAuth();
                try {
                    await signOut(auth);
                } catch {
                    /* ignore */
                }
                sessionStorage.setItem(
                    "orgLoginBlockReason",
                    getVerificationBlockMessageForData(
                        orgCheck.data,
                        orgCheck.reason
                    )
                );
                window.location.href = ORG_LOGIN_PATH;
                return false;
            }
        }

        const auth = getAuth();
        try {
            await signOut(auth);
        } catch {
            /* ignore */
        }

        sessionStorage.setItem(
            "orgLoginBlockReason",
            getVerificationBlockMessageForData(check.data, check.reason)
        );
        window.location.href = ORG_LOGIN_PATH;
        return false;
    } catch (err) {
        console.error("[ERROR] org verification check:", err);
        sessionStorage.setItem(
            "orgLoginBlockReason",
            "Unable to verify your organization status. Please try again later."
        );
        window.location.href = ORG_LOGIN_PATH;
        return false;
    }
}

/** Current display name from an organizations/{id} document. */
export function organizationDisplayNameFromData(data) {
    if (!data) return "";
    return String(data.name || data.orgName || "").trim();
}

/** Live organization name from Firestore (falls back to snapshot on mission docs). */
export async function fetchOrganizationDisplayName(orgId, fallback = "") {
    if (!orgId) return fallback || "Unknown";
    try {
        const data = await getOrgProfileOnce(orgId);
        if (data) {
            const name = organizationDisplayNameFromData(data);
            if (name) return name;
        }
    } catch (err) {
        console.warn("[WARN] fetchOrganizationDisplayName:", orgId, err);
    }
    return fallback || "Unknown";
}

/** @returns {Promise<Map<string, string>>} */
export async function buildOrganizationNameMap(orgIds = []) {
    const map = new Map();
    const unique = [...new Set(orgIds.filter(Boolean))];
    await Promise.all(
        unique.map(async (orgId) => {
            const name = await fetchOrganizationDisplayName(orgId, "");
            if (name && name !== "Unknown") map.set(orgId, name);
        })
    );
    return map;
}

/** Keep mission_submissions org labels in sync after a profile rename. */
export async function syncOrganizationNameToSubmissions(orgId, orgName) {
    const trimmed = String(orgName || "").trim();
    if (!orgId || !trimmed) return;

    try {
        const snap = await getDocs(
            query(
                collection(db, "mission_submissions"),
                where("orgId", "==", orgId)
            )
        );
        if (snap.empty) return;

        await Promise.all(
            snap.docs.map((docSnap) =>
                updateDoc(docSnap.ref, { orgName: trimmed })
            )
        );
        console.log(
            "[INFO] Synced organization name on",
            snap.size,
            "mission submission(s)"
        );
    } catch (err) {
        console.warn("[WARN] syncOrganizationNameToSubmissions:", err);
    }
}
