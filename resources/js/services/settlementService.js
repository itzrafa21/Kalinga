/**
 * Settlements data access — Firestore-backed.
 * UI statuses: pending | approved | sent | rejected | cancelled
 * Legacy status "completed" is treated as "sent" when reading.
 */

import { auth, db } from "../firebase.js";
import {
    addDoc,
    collection,
    doc,
    getDoc,
    getDocs,
    limit,
    orderBy,
    query,
    serverTimestamp,
    updateDoc,
    where,
} from "firebase/firestore";
import { campaignAcceptsMoney } from "../donation-shared.js";

const IN_REVIEW = new Set(["pending", "approved"]);

function toMs(value) {
    if (!value) return 0;
    if (typeof value?.toDate === "function") return value.toDate().getTime();
    if (typeof value?.seconds === "number") return value.seconds * 1000;
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? 0 : d.getTime();
}

function toIso(value) {
    const ms = toMs(value);
    return ms ? new Date(ms).toISOString() : null;
}

export function formatPeso(centavos) {
    const n = Math.max(0, Math.floor(Number(centavos) || 0)) / 100;
    return `₱${n.toLocaleString("en-PH", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}

export function normalizeSettlementStatus(status) {
    const s = String(status || "").toLowerCase();
    if (s === "completed") return "sent";
    return s || "pending";
}

function mapSettlementDoc(id, data = {}) {
    const status = normalizeSettlementStatus(data.status);
    return {
        id,
        ref: data.ref || `STL-${String(id).slice(0, 8).toUpperCase()}`,
        orgId: data.orgId || "",
        orgName: data.orgName || "",
        campaignId: data.campaignId || "",
        campaignTitle: data.campaignTitle || "",
        amountCentavos: Math.max(0, Math.floor(Number(data.amountCentavos) || 0)),
        status,
        payoutMethod: data.payoutMethod || data.method || "maya",
        mayaNumber: data.mayaNumber || data.receivingAccountSnapshot?.accountNumber || "",
        accountName: data.accountName || data.receivingAccountSnapshot?.accountName || "",
        noteToAdmin: data.noteToAdmin || data.notes || "",
        adminNote: data.adminNote || data.rejectionReason || data.revisionNotes || "",
        mayaReference: data.mayaReference || data.reference || data.transfer?.reference || "",
        requestedAt: toIso(data.requestedAt || data.createdAt),
        updatedAt: toIso(data.updatedAt),
        approvedAt: toIso(data.approvedAt),
        sentAt: toIso(data.sentAt || data.settledAt),
        rejectedAt: toIso(data.rejectedAt),
        cancelledAt: toIso(data.cancelledAt),
        _raw: data,
    };
}

function mapCampaignDoc(id, data = {}) {
    return {
        id,
        orgId: data.orgId || "",
        orgName: data.orgName || "",
        title: data.title || "Untitled campaign",
        status: data.status || "draft",
        raisedCentavos: Math.max(0, Math.floor(Number(data.raisedAmountCentavos) || 0)),
        settledCentavos: Math.max(0, Math.floor(Number(data.settledAmountCentavos) || 0)),
        createdAt: toIso(data.createdAt || data.publishedAt),
        acceptsMoney: campaignAcceptsMoney(data),
    };
}

/** available = raised − settled − in_review(pending|approved) */
export function computeCampaignBalance(campaign, allSettlements = []) {
    const raised = Math.max(0, Math.floor(Number(campaign?.raisedCentavos) || 0));
    const related = (allSettlements || []).filter(
        (s) => String(s.campaignId) === String(campaign?.id)
    );
    let sentSum = 0;
    let inReview = 0;
    related.forEach((s) => {
        const amount = Math.max(0, Math.floor(Number(s.amountCentavos) || 0));
        const status = normalizeSettlementStatus(s.status);
        if (status === "sent") sentSum += amount;
        else if (IN_REVIEW.has(status)) inReview += amount;
    });
    // Campaign field is source of truth for completed payouts (includes legacy direct settlements).
    const settled = Math.max(
        sentSum,
        Math.max(0, Math.floor(Number(campaign?.settledCentavos) || 0))
    );
    const available = Math.max(0, raised - settled - inReview);
    return { raised, settled, inReview, available };
}

async function fetchCampaigns({ orgId = null } = {}) {
    let snap;
    try {
        if (orgId) {
            snap = await getDocs(
                query(collection(db, "donation_campaigns"), where("orgId", "==", orgId))
            );
        } else {
            snap = await getDocs(query(collection(db, "donation_campaigns"), limit(300)));
        }
    } catch (err) {
        console.warn("[WARN] campaigns query:", err);
        snap = await getDocs(collection(db, "donation_campaigns"));
    }
    return snap.docs
        .map((d) => mapCampaignDoc(d.id, d.data()))
        .filter((c) => c.acceptsMoney !== false);
}

async function fetchSettlements({ orgId = null } = {}) {
    let docs = [];
    try {
        if (orgId) {
            try {
                const snap = await getDocs(
                    query(
                        collection(db, "donation_settlements"),
                        where("orgId", "==", orgId),
                        orderBy("createdAt", "desc"),
                        limit(200)
                    )
                );
                docs = snap.docs;
            } catch {
                const snap = await getDocs(
                    query(
                        collection(db, "donation_settlements"),
                        where("orgId", "==", orgId),
                        limit(200)
                    )
                );
                docs = snap.docs;
            }
        } else {
            try {
                const snap = await getDocs(
                    query(
                        collection(db, "donation_settlements"),
                        orderBy("createdAt", "desc"),
                        limit(300)
                    )
                );
                docs = snap.docs;
            } catch {
                const snap = await getDocs(
                    query(collection(db, "donation_settlements"), limit(300))
                );
                docs = snap.docs;
            }
        }
    } catch (err) {
        console.error("[ERROR] fetchSettlements:", err);
        throw err;
    }

    return docs
        .map((d) => mapSettlementDoc(d.id, d.data()))
        .sort((a, b) => toMs(b.requestedAt) - toMs(a.requestedAt));
}

export async function listOrganizations() {
    // Lightweight org names from campaigns/settlements for admin checks.
    const [campaigns, settlements] = await Promise.all([
        fetchCampaigns(),
        fetchSettlements(),
    ]);
    const map = new Map();
    campaigns.forEach((c) => {
        if (!c.orgId) return;
        map.set(c.orgId, {
            id: c.orgId,
            name: c.orgName || c.orgId,
            verified: true,
        });
    });
    settlements.forEach((s) => {
        if (!s.orgId) return;
        if (!map.has(s.orgId)) {
            map.set(s.orgId, {
                id: s.orgId,
                name: s.orgName || s.orgId,
                verified: true,
            });
        }
    });
    // Enrich verification from organizations/{id} when possible.
    await Promise.all(
        [...map.keys()].slice(0, 40).map(async (orgId) => {
            try {
                const snap = await getDoc(doc(db, "organizations", orgId));
                if (!snap.exists()) return;
                const data = snap.data() || {};
                const name = data.name || data.orgName || map.get(orgId).name;
                const verified =
                    String(data.verificationStatus || "").toLowerCase() === "verified" ||
                    Boolean(data.verifiedAt);
                map.set(orgId, { id: orgId, name, verified });
            } catch {
                /* ignore */
            }
        })
    );
    return [...map.values()];
}

export async function listCampaigns({ orgId = null, publishedOnly = false } = {}) {
    let list = await fetchCampaigns({ orgId });
    if (publishedOnly) list = list.filter((c) => c.status === "published");
    return list;
}

export async function getCampaignBalances({ orgId = null } = {}) {
    const [campaigns, settlements] = await Promise.all([
        fetchCampaigns({ orgId }),
        fetchSettlements({ orgId }),
    ]);
    return campaigns.map((c) => {
        const balance = computeCampaignBalance(c, settlements);
        return { ...c, ...balance };
    });
}

export async function listSettlements({
    orgId = null,
    status = null,
    search = "",
} = {}) {
    let list = await fetchSettlements({ orgId });
    if (status && status !== "all") {
        const want = normalizeSettlementStatus(status);
        list = list.filter((s) => normalizeSettlementStatus(s.status) === want);
    }
    const q = String(search || "")
        .toLowerCase()
        .trim();
    if (q) {
        list = list.filter((s) =>
            [s.orgName, s.campaignTitle, s.ref, s.mayaNumber, s.accountName]
                .filter(Boolean)
                .join(" ")
                .toLowerCase()
                .includes(q)
        );
    }
    return list;
}

export async function getSettlement(id) {
    const snap = await getDoc(doc(db, "donation_settlements", id));
    if (!snap.exists()) {
        throw Object.assign(new Error("Settlement not found."), { code: "NOT_FOUND" });
    }
    return mapSettlementDoc(snap.id, snap.data());
}

/** STL-YYYYMMDD-### — used for request refs and admin Maya refs. */
export function generateSettlementRef() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const datePart = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
    const rand = Math.floor(Math.random() * 900 + 100);
    return `STL-${datePart}-${rand}`;
}

function nextRef() {
    return generateSettlementRef();
}

export async function createSettlement(payload) {
    const campaignId = String(payload.campaignId || "");
    const campaignSnap = await getDoc(doc(db, "donation_campaigns", campaignId));
    if (!campaignSnap.exists()) {
        throw Object.assign(new Error("Campaign not found."), { code: "INVALID_CAMPAIGN" });
    }
    const campaign = mapCampaignDoc(campaignSnap.id, campaignSnap.data());
    if (campaign.status !== "published") {
        throw Object.assign(new Error("Only published campaigns can be settled."), {
            code: "INVALID_CAMPAIGN",
        });
    }

    const orgId = String(payload.orgId || campaign.orgId || "");
    if (!orgId) {
        throw Object.assign(new Error("Missing organization."), { code: "MISSING_ORG" });
    }

    const amount = Math.floor(Number(payload.amountCentavos) || 0);
    if (amount <= 0) {
        throw Object.assign(new Error("Amount must be greater than ₱0.00."), {
            code: "INVALID_AMOUNT",
        });
    }

    const settlements = await fetchSettlements({ orgId });
    const { available } = computeCampaignBalance(campaign, settlements);
    if (amount > available) {
        throw Object.assign(
            new Error(`Amount cannot exceed available ${formatPeso(available)}.`),
            { code: "AMOUNT_EXCEEDS_AVAILABLE" }
        );
    }

    const mayaNumber = String(payload.mayaNumber || "").trim();
    const accountName = String(payload.accountName || "").trim();
    if (!mayaNumber || !accountName) {
        throw Object.assign(new Error("Maya number and account name are required."), {
            code: "MISSING_PAYOUT",
        });
    }

    const actor = auth.currentUser;
    const ref = nextRef();
    const docRef = await addDoc(collection(db, "donation_settlements"), {
        ref,
        orgId,
        orgName: campaign.orgName || payload.orgName || "",
        campaignId: campaign.id,
        campaignTitle: campaign.title,
        amountCentavos: amount,
        currency: "PHP",
        status: "pending",
        payoutMethod: payload.payoutMethod || "maya",
        mayaNumber,
        accountName,
        noteToAdmin: String(payload.noteToAdmin || "").trim(),
        adminNote: "",
        mayaReference: "",
        requestedAt: serverTimestamp(),
        requestedBy: actor?.uid || orgId,
        requestedByEmail: actor?.email || "",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
    });

    return getSettlement(docRef.id);
}

export async function cancelSettlement(id) {
    const row = await getSettlement(id);
    if (row.status !== "pending") {
        throw Object.assign(new Error("Only pending requests can be cancelled."), {
            code: "INVALID_TRANSITION",
        });
    }
    await updateDoc(doc(db, "donation_settlements", id), {
        status: "cancelled",
        cancelledAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
    });
    return getSettlement(id);
}

export async function approveSettlement(id, { adminNote = "", mayaReference = "" } = {}) {
    const row = await getSettlement(id);
    if (row.status !== "pending") {
        throw Object.assign(new Error("Only pending requests can be approved."), {
            code: "INVALID_TRANSITION",
        });
    }
    const actor = auth.currentUser;
    const ref = String(mayaReference || row.mayaReference || "").trim() || generateSettlementRef();
    await updateDoc(doc(db, "donation_settlements", id), {
        status: "approved",
        adminNote: String(adminNote || row.adminNote || "").trim(),
        mayaReference: ref,
        reference: ref,
        approvedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        reviewedBy: actor?.uid || "",
        reviewedByEmail: actor?.email || "",
    });
    return getSettlement(id);
}

export async function markSent(id, { mayaReference, adminNote = "" } = {}) {
    const row = await getSettlement(id);
    const ref =
        String(mayaReference || row.mayaReference || "").trim() || generateSettlementRef();
    if (!["pending", "approved"].includes(row.status)) {
        throw Object.assign(new Error("Only pending or approved requests can be marked sent."), {
            code: "INVALID_TRANSITION",
        });
    }
    const actor = auth.currentUser;
    const alreadySent = row.status === "sent";

    const payload = {
        status: "sent",
        mayaReference: ref,
        reference: ref,
        method: row.payoutMethod || "maya",
        adminNote: String(adminNote || row.adminNote || "").trim(),
        sentAt: serverTimestamp(),
        settledAt: serverTimestamp(),
        settledBy: actor?.uid || "",
        settledByEmail: actor?.email || "",
        updatedAt: serverTimestamp(),
    };
    if (!row.approvedAt) payload.approvedAt = serverTimestamp();
    await updateDoc(doc(db, "donation_settlements", id), payload);

    if (!alreadySent && row.campaignId) {
        const campaignSnap = await getDoc(doc(db, "donation_campaigns", row.campaignId));
        if (campaignSnap.exists()) {
            const current = Math.max(
                0,
                Math.floor(Number(campaignSnap.data()?.settledAmountCentavos) || 0)
            );
            await updateDoc(doc(db, "donation_campaigns", row.campaignId), {
                settledAmountCentavos: current + row.amountCentavos,
                lastSettledAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
            });
        }
    }

    return getSettlement(id);
}

export async function rejectSettlement(id, { reason } = {}) {
    const note = String(reason || "").trim();
    if (!note) {
        throw Object.assign(new Error("A rejection reason is required."), {
            code: "MISSING_REASON",
        });
    }
    const row = await getSettlement(id);
    if (!["pending", "approved"].includes(row.status)) {
        throw Object.assign(new Error("This request can no longer be rejected."), {
            code: "INVALID_TRANSITION",
        });
    }
    const actor = auth.currentUser;
    await updateDoc(doc(db, "donation_settlements", id), {
        status: "rejected",
        adminNote: note,
        rejectionReason: note,
        rejectedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        reviewedBy: actor?.uid || "",
        reviewedByEmail: actor?.email || "",
    });
    return getSettlement(id);
}

export async function getAdminSettlementStats() {
    const settlements = await fetchSettlements();
    const month = new Date().getMonth();
    const year = new Date().getFullYear();
    let awaiting = 0;
    let totalRequestedOpen = 0;
    let releasedThisMonth = 0;
    settlements.forEach((s) => {
        const status = normalizeSettlementStatus(s.status);
        if (status === "pending") {
            awaiting += 1;
            totalRequestedOpen += s.amountCentavos;
        } else if (status === "approved") {
            totalRequestedOpen += s.amountCentavos;
        } else if (status === "sent" && s.sentAt) {
            const d = new Date(s.sentAt);
            if (d.getMonth() === month && d.getFullYear() === year) {
                releasedThisMonth += s.amountCentavos;
            }
        }
    });

    // Maya merchant balance is external; show raised-not-yet-sent across campaigns as proxy.
    const campaigns = await fetchCampaigns();
    let raised = 0;
    let settled = 0;
    campaigns.forEach((c) => {
        raised += c.raisedCentavos;
        settled += Math.min(c.settledCentavos, c.raisedCentavos);
    });

    return {
        mayaBalanceCentavos: Math.max(0, raised - settled),
        awaitingReview: awaiting,
        totalRequestedCentavos: totalRequestedOpen,
        releasedThisMonthCentavos: releasedThisMonth,
        pendingCount: awaiting,
    };
}

export async function getOrgSettlementStats(orgId) {
    if (!orgId) {
        return { raised: 0, settled: 0, inReview: 0, available: 0 };
    }
    const balances = await getCampaignBalances({ orgId });
    const published = balances.filter((c) => c.status === "published");
    return {
        raised: published.reduce((s, b) => s + b.raised, 0),
        settled: published.reduce((s, b) => s + b.settled, 0),
        inReview: published.reduce((s, b) => s + b.inReview, 0),
        available: published.reduce((s, b) => s + b.available, 0),
    };
}

export function isFinalStatus(status) {
    return ["sent", "rejected", "cancelled"].includes(normalizeSettlementStatus(status));
}

/** @deprecated mock helper — kept so older imports don't crash */
export function getMockOrgId() {
    return "";
}
