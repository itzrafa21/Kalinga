/** Shared helpers for Kalinga donation campaigns. */

export const CAMPAIGN_STATUS = {
    DRAFT: "draft",
    PENDING: "pending_approval",
    PUBLISHED: "published",
    REJECTED: "rejected",
    CLOSED: "closed",
    DEACTIVATED: "deactivated",
};

export const DONATION_STATUS = {
    PENDING: "pending",
    PAID: "paid",
    FAILED: "failed",
    EXPIRED: "expired",
    CANCELLED: "cancelled",
};

export const DONATION_MODE = {
    MONEY: "money",
    GOODS: "goods",
    BOTH: "both",
};

/** Org Maya receiving-account verification statuses. */
export const WALLET_STATUS = {
    PENDING: "pending",
    VERIFIED: "verified",
    REJECTED: "rejected",
};

export const MAYA_MOBILE_RE = /^09\d{9}$/;

export function isValidMayaMobile(value) {
    return MAYA_MOBILE_RE.test(String(value || "").trim());
}

/** Mask Maya mobile for org-facing tables (**** 1234). */
export function maskMayaMobile(mobile) {
    const digits = String(mobile || "").replace(/\D/g, "");
    if (!digits) return "—";
    const last4 = digits.slice(-4);
    return `**** ${last4}`;
}

export function walletStatusLabel(status) {
    switch (String(status || "").toLowerCase()) {
        case WALLET_STATUS.PENDING:
            return "Pending Verification";
        case WALLET_STATUS.VERIFIED:
            return "Verified";
        case WALLET_STATUS.REJECTED:
            return "Rejected";
        default:
            return "Not Linked";
    }
}

export function walletStatusKey(status) {
    const raw = String(status || "").toLowerCase();
    if (
        raw === WALLET_STATUS.PENDING ||
        raw === WALLET_STATUS.VERIFIED ||
        raw === WALLET_STATUS.REJECTED
    ) {
        return raw;
    }
    return "unlinked";
}

export function isMayaWalletVerified(account) {
    return (
        String(account?.verificationStatus || "").toLowerCase() ===
        WALLET_STATUS.VERIFIED
    );
}

/** Catalog of in-kind donation item choices orgs can request. */
export const IN_KIND_ITEM_OPTIONS = [
    { id: "water", label: "Water", unit: "bottles" },
    { id: "food", label: "Food", unit: "packs" },
    { id: "medical_supplies", label: "Medical Supplies", unit: "kits" },
    { id: "clothing", label: "Clothes", unit: "packs" },
    { id: "hygiene_kits", label: "Hygiene Kits", unit: "kits" },
    { id: "baby_supplies", label: "Baby Supplies", unit: "packs" },
];

/** Map legacy item ids from earlier drafts onto the current catalog. */
const LEGACY_IN_KIND_IDS = {
    health_kit: "medical_supplies",
    hygiene_kit: "hygiene_kits",
};

export function donationModeLabel(mode) {
    switch (String(mode || "").toLowerCase()) {
        case DONATION_MODE.GOODS:
            return "Goods";
        case DONATION_MODE.BOTH:
            return "Money & goods";
        default:
            return "Money";
    }
}

export function normalizeInKindItems(items = []) {
    if (!Array.isArray(items)) return [];
    return items
        .map((item) => {
            const rawId = String(item?.id || "").trim();
            const id = LEGACY_IN_KIND_IDS[rawId] || rawId;
            const catalog = IN_KIND_ITEM_OPTIONS.find((opt) => opt.id === id);
            const targetQuantity = Math.max(0, Math.floor(Number(item?.targetQuantity) || 0));
            const receivedQuantity = Math.max(
                0,
                Math.floor(Number(item?.receivedQuantity) || 0)
            );
            if (!id || targetQuantity <= 0) return null;
            return {
                id,
                label: String(item?.label || catalog?.label || id),
                unit: String(item?.unit || catalog?.unit || "pcs"),
                targetQuantity,
                receivedQuantity,
            };
        })
        .filter(Boolean);
}

export function resolveDonationMode(campaign = {}) {
    const raw = String(campaign?.donationMode || "").toLowerCase();
    if (
        raw === DONATION_MODE.MONEY ||
        raw === DONATION_MODE.GOODS ||
        raw === DONATION_MODE.BOTH
    ) {
        return raw;
    }
    if (campaign?.acceptsGoods && campaign?.acceptsMoney) return DONATION_MODE.BOTH;
    if (campaign?.acceptsGoods) return DONATION_MODE.GOODS;
    return DONATION_MODE.MONEY;
}

export function campaignAcceptsMoney(campaign = {}) {
    const mode = resolveDonationMode(campaign);
    return mode === DONATION_MODE.MONEY || mode === DONATION_MODE.BOTH;
}

export function campaignAcceptsGoods(campaign = {}) {
    const mode = resolveDonationMode(campaign);
    return mode === DONATION_MODE.GOODS || mode === DONATION_MODE.BOTH;
}

export function inKindProgressPercent(items = []) {
    const list = normalizeInKindItems(items);
    if (!list.length) return 0;
    let totalTarget = 0;
    let totalReceived = 0;
    for (const item of list) {
        totalTarget += item.targetQuantity;
        totalReceived += Math.min(item.receivedQuantity, item.targetQuantity);
    }
    if (totalTarget <= 0) return 0;
    return Math.min(100, Math.round((totalReceived / totalTarget) * 100));
}

export function formatInKindSummary(items = [], { withReceived = false } = {}) {
    const list = normalizeInKindItems(items);
    if (!list.length) return "No goods selected";
    return list
        .map((item) => {
            if (withReceived) {
                return `${item.label}: ${item.receivedQuantity}/${item.targetQuantity} ${item.unit}`;
            }
            return `${item.label} × ${item.targetQuantity} ${item.unit}`;
        })
        .join(" · ");
}

export function escapeHtml(text) {
    return String(text ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

export function pesosToCentavos(pesos) {
    const n = Number(String(pesos).replace(/[^\d.]/g, ""));
    if (!Number.isFinite(n) || n < 0) return 0;
    return Math.round(n * 100);
}

export function formatCentavos(centavos) {
    const amount = (Number(centavos) || 0) / 100;
    // Always: ₱12,345.00 (comma thousands + 2 decimals)
    return `₱${amount.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}

/** Format peso input display like 50,000.00 (no currency symbol). */
export function formatPesoInputValue(pesos) {
    const n = Number(String(pesos ?? "").replace(/[^\d.]/g, ""));
    if (!Number.isFinite(n) || n < 0) return "";
    return n.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}

export function campaignStatusLabel(status) {
    switch (String(status || "").toLowerCase()) {
        case CAMPAIGN_STATUS.DRAFT:
            return "Draft";
        case CAMPAIGN_STATUS.PENDING:
            return "Pending";
        case CAMPAIGN_STATUS.PUBLISHED:
            return "Published";
        case CAMPAIGN_STATUS.REJECTED:
            return "Rejected";
        case CAMPAIGN_STATUS.CLOSED:
            return "Closed";
        case CAMPAIGN_STATUS.DEACTIVATED:
            return "Deactivated";
        default:
            return "Unknown";
    }
}

/** True when an admin deactivated this campaign from a report. */
export function campaignWasDeactivatedByReport(campaign = {}) {
    const status = String(campaign?.status || "").toLowerCase();
    const enforcement = String(campaign?.reportEnforcement || "").toLowerCase();
    return (
        status === CAMPAIGN_STATUS.DEACTIVATED ||
        enforcement === "deactivate" ||
        enforcement === "deactivated"
    );
}

/** Status shown in lists and details. Report deactivation is Deactivated, not Closed. */
export function campaignDisplayStatus(campaign = {}) {
    if (campaignWasDeactivatedByReport(campaign)) return CAMPAIGN_STATUS.DEACTIVATED;
    return String(campaign?.status || "").toLowerCase();
}

/** Display helper for campaign date fields (YYYY-MM-DD or already formatted). */
export function formatDisplayDate(iso) {
    const key = campaignDateKey(iso);
    const raw = key || String(iso || "").trim();
    if (!raw) return "—";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    const date = new Date(`${raw}T12:00:00`);
    if (Number.isNaN(date.getTime())) return raw;
    return date.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
    });
}

export function campaignProgressPercent(raisedCentavos, targetCentavos) {
    const target = Number(targetCentavos) || 0;
    if (target <= 0) return 0;
    return Math.min(100, Math.round(((Number(raisedCentavos) || 0) / target) * 100));
}

export function parseDateInput(value) {
    const raw = String(value || "").trim();
    if (!raw) return "";
    // Accept YYYY-MM-DD from <input type="date">
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return raw;
    return d.toISOString().slice(0, 10);
}

/** Normalize campaign date fields (string, Date, or Firestore Timestamp) to YYYY-MM-DD. */
export function campaignDateKey(value) {
    if (value == null || value === "") return "";
    if (typeof value?.toDate === "function") {
        const d = value.toDate();
        if (Number.isNaN(d.getTime())) return "";
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");
        return `${y}-${m}-${day}`;
    }
    if (typeof value?.seconds === "number") {
        const d = new Date(value.seconds * 1000);
        if (Number.isNaN(d.getTime())) return "";
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");
        return `${y}-${m}-${day}`;
    }
    if (value instanceof Date) {
        if (Number.isNaN(value.getTime())) return "";
        const y = value.getFullYear();
        const m = String(value.getMonth() + 1).padStart(2, "0");
        const day = String(value.getDate()).padStart(2, "0");
        return `${y}-${m}-${day}`;
    }
    const raw = String(value).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return "";
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
}

/** True when the campaign end date is before today (local calendar day). */
export function isCampaignEndDatePassed(campaign = {}) {
    const end = campaignDateKey(campaign.endDate);
    if (!end) return false;
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    return today > end;
}

/**
 * Campaigns that belong on Campaign History:
 * closed / rejected, or any campaign whose end date has already passed.
 */
export function isCampaignHistoryItem(campaign = {}) {
    const status = String(campaign.status || "").toLowerCase();
    if (
        status === CAMPAIGN_STATUS.CLOSED ||
        status === CAMPAIGN_STATUS.REJECTED ||
        status === CAMPAIGN_STATUS.DEACTIVATED ||
        campaignWasDeactivatedByReport(campaign)
    ) {
        return true;
    }
    return isCampaignEndDatePassed(campaign);
}

export function isCampaignAcceptingDonations(campaign) {
    if (!campaign || campaign.status !== CAMPAIGN_STATUS.PUBLISHED) return false;
    const today = (() => {
        const now = new Date();
        return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    })();
    const start = campaignDateKey(campaign.startDate);
    const end = campaignDateKey(campaign.endDate);
    if (start && today < start) return false;
    if (end && today > end) return false;
    return true;
}
