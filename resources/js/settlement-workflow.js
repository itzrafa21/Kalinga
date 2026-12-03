/** Shared settlement request + receiving-account helpers. */

export const SETTLEMENT_STATUS = {
    PENDING: "pending",
    UNDER_REVIEW: "under_review",
    REQUIRES_REVISION: "requires_revision",
    APPROVED: "approved",
    PROCESSING: "processing",
    COMPLETED: "completed",
    REJECTED: "rejected",
    ON_HOLD: "on_hold",
};

/** Statuses that reserve available balance until completed/rejected. */
export const SETTLEMENT_RESERVING_STATUSES = new Set([
    SETTLEMENT_STATUS.PENDING,
    SETTLEMENT_STATUS.UNDER_REVIEW,
    SETTLEMENT_STATUS.APPROVED,
    SETTLEMENT_STATUS.PROCESSING,
    SETTLEMENT_STATUS.ON_HOLD,
]);

export const RECEIVING_ACCOUNT_STATUS = {
    PENDING: "pending",
    VERIFIED: "verified",
    REJECTED: "rejected",
};

export function settlementStatusLabel(status) {
    switch (String(status || "").toLowerCase()) {
        case SETTLEMENT_STATUS.UNDER_REVIEW:
            return "Under review";
        case SETTLEMENT_STATUS.REQUIRES_REVISION:
            return "Requires revision";
        case SETTLEMENT_STATUS.APPROVED:
            return "Approved";
        case SETTLEMENT_STATUS.PROCESSING:
            return "Processing";
        case SETTLEMENT_STATUS.COMPLETED:
            return "Completed";
        case SETTLEMENT_STATUS.REJECTED:
            return "Rejected";
        case SETTLEMENT_STATUS.ON_HOLD:
            return "On hold";
        default:
            return "Pending";
    }
}

export function receivingAccountStatusLabel(status) {
    switch (String(status || "").toLowerCase()) {
        case RECEIVING_ACCOUNT_STATUS.VERIFIED:
            return "Verified";
        case RECEIVING_ACCOUNT_STATUS.REJECTED:
            return "Rejected";
        default:
            return "Pending verification";
    }
}

export function settlementMethodLabel(method) {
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

export function accountTypeLabel(type) {
    switch (String(type || "").toLowerCase()) {
        case "ewallet":
        case "e-wallet":
            return "E-wallet";
        default:
            return "Bank account";
    }
}

export function pesosToCentavos(pesos) {
    const n = Number(pesos);
    if (!Number.isFinite(n)) return 0;
    return Math.round(n * 100);
}

export function campaignRaisedCentavos(campaign) {
    return Math.max(0, Math.floor(Number(campaign?.raisedAmountCentavos) || 0));
}

export function campaignSettledCentavos(campaign) {
    return Math.max(0, Math.floor(Number(campaign?.settledAmountCentavos) || 0));
}

export function reservedCentavosForCampaign(settlements = [], campaignId) {
    const id = String(campaignId || "");
    if (!id) return 0;
    return settlements.reduce((sum, row) => {
        if (String(row?.campaignId || "") !== id) return sum;
        if (!SETTLEMENT_RESERVING_STATUSES.has(String(row?.status || ""))) {
            return sum;
        }
        return sum + Math.max(0, Math.floor(Number(row?.amountCentavos) || 0));
    }, 0);
}

export function availableCentavosForCampaign(campaign, settlements = []) {
    const raised = campaignRaisedCentavos(campaign);
    const settled = Math.min(campaignSettledCentavos(campaign), raised);
    const reserved = reservedCentavosForCampaign(settlements, campaign?.id);
    return Math.max(0, raised - settled - reserved);
}

export function maskAccountNumber(value) {
    const raw = String(value || "").replace(/\s+/g, "");
    if (raw.length <= 4) return raw || "—";
    return `${"•".repeat(Math.min(8, raw.length - 4))}${raw.slice(-4)}`;
}

export function receivingAccountLabel(account) {
    if (!account) return "—";
    const institution = String(account.institution || "").trim() || "Account";
    const name = String(account.accountName || "").trim();
    const masked = maskAccountNumber(account.accountNumber);
    return name ? `${institution} · ${name} · ${masked}` : `${institution} · ${masked}`;
}

export function appendSettlementAudit(existing = [], entry) {
    const list = Array.isArray(existing) ? existing.slice() : [];
    list.push({
        at: entry?.at || new Date().toISOString(),
        by: String(entry?.by || ""),
        byEmail: String(entry?.byEmail || ""),
        action: String(entry?.action || ""),
        note: String(entry?.note || ""),
    });
    return list.slice(-40);
}
