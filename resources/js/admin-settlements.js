import { auth, db } from "./firebase.js";
import { adminAlert, adminPrompt } from "./admin-dialog.js";
import {
    collection,
    collectionGroup,
    doc,
    getDocs,
    limit,
    orderBy,
    query,
    serverTimestamp,
    updateDoc,
    where,
} from "firebase/firestore";
import { escapeHtml, formatCentavos } from "./donation-shared.js";
import {
    ORG_CLOUDINARY,
    uploadFileToCloudinary,
    uploadImageToCloudinary,
} from "./cloudinary-upload.js";
import {
    RECEIVING_ACCOUNT_STATUS,
    SETTLEMENT_STATUS,
    appendSettlementAudit,
    availableCentavosForCampaign,
    campaignRaisedCentavos,
    campaignSettledCentavos,
    maskAccountNumber,
    receivingAccountStatusLabel,
    settlementMethodLabel,
    settlementStatusLabel,
} from "./settlement-workflow.js";

let requestRows = [];
let accountRows = [];
let campaignById = new Map();
let activeRequestId = "";
let activeAccountPath = "";

function setText(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
}

function formatWhen(value) {
    try {
        const date =
            typeof value?.toDate === "function"
                ? value.toDate()
                : value
                  ? new Date(value)
                  : null;
        if (!date || Number.isNaN(date.getTime())) return "—";
        return date.toLocaleString("en-PH", {
            month: "short",
            day: "numeric",
            year: "numeric",
            hour: "numeric",
            minute: "2-digit",
        });
    } catch {
        return "—";
    }
}

async function loadCampaignMap(campaigns = []) {
    campaignById = new Map(
        (Array.isArray(campaigns) ? campaigns : []).map((c) => [c.id, c])
    );
}

async function loadSettlementRequests() {
    try {
        const snap = await getDocs(
            query(
                collection(db, "donation_settlements"),
                orderBy("createdAt", "desc"),
                limit(150)
            )
        );
        requestRows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    } catch (err) {
        console.warn("[WARN] settlement requests fallback:", err);
        const snap = await getDocs(
            query(collection(db, "donation_settlements"), limit(150))
        );
        requestRows = snap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .sort((a, b) => {
                const aMs =
                    a.createdAt?.toMillis?.() || Date.parse(a.createdAt || 0) || 0;
                const bMs =
                    b.createdAt?.toMillis?.() || Date.parse(b.createdAt || 0) || 0;
                return bMs - aMs;
            });
    }
}

async function loadPendingReceivingAccounts() {
    try {
        const snap = await getDocs(
            query(
                collectionGroup(db, "receiving_accounts"),
                where("verificationStatus", "==", RECEIVING_ACCOUNT_STATUS.PENDING),
                limit(100)
            )
        );
        accountRows = snap.docs.map((d) => {
            const orgId = d.ref.parent.parent?.id || d.data().orgId || "";
            return { id: d.id, orgId, path: d.ref.path, ...d.data() };
        });
    } catch (err) {
        console.warn("[WARN] receiving_accounts collectionGroup:", err);
        accountRows = [];
    }
}

function paintRequestStats() {
    const open = requestRows.filter((r) =>
        [
            SETTLEMENT_STATUS.PENDING,
            SETTLEMENT_STATUS.UNDER_REVIEW,
            SETTLEMENT_STATUS.REQUIRES_REVISION,
            SETTLEMENT_STATUS.APPROVED,
            SETTLEMENT_STATUS.PROCESSING,
            SETTLEMENT_STATUS.ON_HOLD,
        ].includes(String(r.status || ""))
    ).length;
    const completed = requestRows.filter(
        (r) => String(r.status || "") === SETTLEMENT_STATUS.COMPLETED
    ).length;
    setText("settlementRequestOpenCount", String(open));
    setText("settlementRequestCompletedCount", String(completed));
    setText("settlementAccountPendingCount", String(accountRows.length));
}

function paintRequestsTable() {
    const tbody = document.getElementById("settlementRequestsTableBody");
    if (!tbody) return;
    const filter =
        document.getElementById("settlementRequestFilter")?.value || "open";
    const q = (
        document.getElementById("settlementRequestSearch")?.value || ""
    )
        .toLowerCase()
        .trim();

    let rows = requestRows.slice();
    if (filter === "open") {
        rows = rows.filter((r) =>
            ![
                SETTLEMENT_STATUS.COMPLETED,
                SETTLEMENT_STATUS.REJECTED,
            ].includes(String(r.status || ""))
        );
    } else if (filter !== "all") {
        rows = rows.filter((r) => String(r.status || "") === filter);
    }
    if (q) {
        rows = rows.filter((r) =>
            [r.orgName, r.orgId, r.campaignTitle, r.campaignId, r.purpose]
                .filter(Boolean)
                .join(" ")
                .toLowerCase()
                .includes(q)
        );
    }

    if (!rows.length) {
        tbody.innerHTML =
            '<tr><td colspan="7" class="text-center">No settlement requests match this filter</td></tr>';
        return;
    }

    tbody.innerHTML = rows
        .map((row) => {
            const status = String(row.status || "pending");
            const campaign = campaignById.get(row.campaignId);
            const available = campaign
                ? availableCentavosForCampaign(
                      campaign,
                      requestRows.filter((r) => r.id !== row.id)
                  )
                : null;
            return `<tr>
        <td class="text-nowrap">${escapeHtml(formatWhen(row.createdAt || row.requestedAt))}</td>
        <td>
          <strong>${escapeHtml(row.orgName || row.orgId || "—")}</strong>
          <div class="small text-muted">${escapeHtml(row.campaignTitle || row.campaignId || "—")}</div>
        </td>
        <td>${escapeHtml(formatCentavos(row.amountCentavos))}</td>
        <td><span class="badge bg-warning text-dark">${escapeHtml(settlementStatusLabel(status))}</span></td>
        <td>${escapeHtml(row.purpose || "—")}</td>
        <td>${available == null ? "—" : escapeHtml(formatCentavos(available))}</td>
        <td class="text-nowrap">
          <button type="button" class="btn btn-sm btn-outline-info" data-review-request="${escapeHtml(row.id)}">View</button>
        </td>
      </tr>`;
        })
        .join("");
}

function paintAccountsTable() {
    const tbody = document.getElementById("receivingAccountsPendingBody");
    if (!tbody) return;
    if (!accountRows.length) {
        tbody.innerHTML =
            '<tr><td colspan="5" class="text-center">No receiving accounts awaiting verification</td></tr>';
        return;
    }
    tbody.innerHTML = accountRows
        .map((row) => {
            const proof = row.proof?.url
                ? `<a href="${escapeHtml(row.proof.url)}" target="_blank" rel="noopener">View proof</a>`
                : "—";
            return `<tr>
        <td>${escapeHtml(row.orgId || "—")}</td>
        <td>
          <strong>${escapeHtml(row.institution || "—")}</strong>
          <div class="small text-muted">${escapeHtml(row.accountName || "—")} · ${escapeHtml(maskAccountNumber(row.accountNumber))}</div>
        </td>
        <td>${escapeHtml(String(row.accountType || "bank"))}</td>
        <td>${proof}</td>
        <td class="text-nowrap">
          <button type="button" class="btn btn-sm btn-outline-info" data-view-account="${escapeHtml(row.path)}">View</button>
        </td>
      </tr>`;
        })
        .join("");
}

function openReviewModal(requestId) {
    const row = requestRows.find((r) => r.id === requestId);
    const modal = document.getElementById("settlementReviewModal");
    if (!row || !modal) return;
    activeRequestId = requestId;
    const account = row.receivingAccountSnapshot || {};
    const campaign = campaignById.get(row.campaignId);
    const available = campaign
        ? availableCentavosForCampaign(
              campaign,
              requestRows.filter((r) => r.id !== row.id)
          )
        : null;

    setText("reviewReqOrg", row.orgName || row.orgId || "—");
    setText("reviewReqCampaign", row.campaignTitle || row.campaignId || "—");
    setText("reviewReqAmount", formatCentavos(row.amountCentavos));
    setText("reviewReqStatus", settlementStatusLabel(row.status));
    setText("reviewReqPurpose", row.purpose || "—");
    setText("reviewReqPlan", row.utilizationPlan || "—");
    setText(
        "reviewReqAccount",
        `${account.institution || "—"} · ${account.accountName || "—"} · ${maskAccountNumber(account.accountNumber)}`
    );
    setText(
        "reviewReqAvailable",
        available == null ? "—" : formatCentavos(available)
    );

    const docs = Array.isArray(row.supportingDocs) ? row.supportingDocs : [];
    const docsEl = document.getElementById("reviewReqDocs");
    if (docsEl) {
        docsEl.innerHTML = docs.length
            ? docs
                  .map(
                      (d) =>
                          `<li><a href="${escapeHtml(d.url || "#")}" target="_blank" rel="noopener">${escapeHtml(d.name || "Document")}</a></li>`
                  )
                  .join("")
            : "<li>None uploaded</li>";
    }

    const note = document.getElementById("reviewAdminNote");
    const transferAmount = document.getElementById("reviewTransferAmount");
    const transferRef = document.getElementById("reviewTransferReference");
    const transferMethod = document.getElementById("reviewTransferMethod");
    const err = document.getElementById("settlementReviewError");
    if (note) note.value = row.adminNotes || "";
    if (transferAmount) {
        transferAmount.value = ((Number(row.amountCentavos) || 0) / 100).toFixed(2);
    }
    if (transferRef) transferRef.value = row.transfer?.reference || "";
    if (transferMethod) transferMethod.value = row.transfer?.method || "bank";
    if (err) err.textContent = "";
    modal.hidden = false;
}

function closeReviewModal() {
    const modal = document.getElementById("settlementReviewModal");
    if (modal) modal.hidden = true;
    activeRequestId = "";
}

function openAccountReviewModal(path) {
    const row = accountRows.find((r) => r.path === path);
    const modal = document.getElementById("receivingAccountReviewModal");
    if (!row || !modal) return;
    activeAccountPath = path;
    setText("reviewAccountOrg", row.orgId || "—");
    setText("reviewAccountInstitution", row.institution || "—");
    setText("reviewAccountName", row.accountName || "—");
    setText("reviewAccountNumber", maskAccountNumber(row.accountNumber));
    setText("reviewAccountType", String(row.accountType || "bank"));
    const proofEl = document.getElementById("reviewAccountProof");
    if (proofEl) {
        proofEl.innerHTML = row.proof?.url
            ? `<a href="${escapeHtml(row.proof.url)}" target="_blank" rel="noopener">View proof</a>`
            : "—";
    }
    modal.hidden = false;
}

function closeAccountReviewModal() {
    const modal = document.getElementById("receivingAccountReviewModal");
    if (modal) modal.hidden = true;
    activeAccountPath = "";
}

async function updateRequestStatus(nextStatus, extra = {}) {
    const row = requestRows.find((r) => r.id === activeRequestId);
    const err = document.getElementById("settlementReviewError");
    if (!row) return;
    const actor = auth.currentUser;
    const note = String(document.getElementById("reviewAdminNote")?.value || "").trim();

    try {
        const payload = {
            status: nextStatus,
            adminNotes: note,
            updatedAt: serverTimestamp(),
            audit: appendSettlementAudit(row.audit, {
                by: actor?.uid || "",
                byEmail: actor?.email || "",
                action: nextStatus,
                note: extra.auditNote || note,
            }),
            ...extra.fields,
        };
        if (nextStatus === SETTLEMENT_STATUS.REQUIRES_REVISION) {
            payload.revisionNotes = note || "Please revise and resubmit.";
        }
        if (nextStatus === SETTLEMENT_STATUS.REJECTED) {
            payload.rejectionReason = note || "Request rejected.";
        }
        await updateDoc(doc(db, "donation_settlements", row.id), payload);
        closeReviewModal();
        await refreshAdminSettlementWorkflow({ campaigns: [...campaignById.values()] });
    } catch (error) {
        console.error(error);
        if (err) err.textContent = error?.message || "Could not update request.";
    }
}

async function confirmTransfer() {
    const row = requestRows.find((r) => r.id === activeRequestId);
    const err = document.getElementById("settlementReviewError");
    if (!row) return;

    const method = String(
        document.getElementById("reviewTransferMethod")?.value || "bank"
    ).trim();
    const reference = String(
        document.getElementById("reviewTransferReference")?.value || ""
    ).trim();
    const pesos = Number(document.getElementById("reviewTransferAmount")?.value || 0);
    const amountCentavos = Math.round(pesos * 100);
    const proofFile = document.getElementById("reviewTransferProof")?.files?.[0];
    const actor = auth.currentUser;

    if (!reference) {
        if (err) err.textContent = "Enter the transfer reference / receipt number.";
        return;
    }
    if (!Number.isFinite(pesos) || amountCentavos < 100) {
        if (err) err.textContent = "Enter a valid transferred amount.";
        return;
    }
    if (!proofFile) {
        if (err) err.textContent = "Upload proof of transfer before completing.";
        return;
    }

    try {
        let proofUrl = "";
        if (String(proofFile.type || "").startsWith("image/")) {
            proofUrl = await uploadImageToCloudinary(proofFile, {
                folder: `${ORG_CLOUDINARY.folder}/settlement-proofs`,
                publicId: `${row.id}-${Date.now()}`,
                tags: ["settlement-proof", row.orgId || ""],
            });
        } else {
            const uploaded = await uploadFileToCloudinary(proofFile, {
                folder: `${ORG_CLOUDINARY.folder}/settlement-proofs`,
                publicId: `${row.id}-${Date.now()}`,
                tags: ["settlement-proof", row.orgId || ""],
                resourceType: "raw",
            });
            proofUrl = uploaded?.url || "";
        }
        if (!proofUrl) throw new Error("Proof upload failed.");

        const alreadyCompleted =
            String(row.status || "") === SETTLEMENT_STATUS.COMPLETED;
        await updateDoc(doc(db, "donation_settlements", row.id), {
            status: SETTLEMENT_STATUS.COMPLETED,
            method,
            reference,
            transfer: {
                amountCentavos,
                method,
                reference,
                proofUrl,
                confirmedAt: new Date().toISOString(),
                confirmedBy: actor?.uid || "",
                confirmedByEmail: actor?.email || "",
            },
            settledAt: serverTimestamp(),
            settledBy: actor?.uid || "",
            settledByEmail: actor?.email || "",
            updatedAt: serverTimestamp(),
            audit: appendSettlementAudit(row.audit, {
                by: actor?.uid || "",
                byEmail: actor?.email || "",
                action: "completed",
                note: `Transfer confirmed · ${reference}`,
            }),
        });

        if (!alreadyCompleted && row.campaignId) {
            const campaign = campaignById.get(row.campaignId);
            const nextSettled =
                campaignSettledCentavos(campaign) +
                Math.max(0, Math.floor(Number(row.amountCentavos) || 0));
            await updateDoc(doc(db, "donation_campaigns", row.campaignId), {
                settledAmountCentavos: nextSettled,
                lastSettledAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
            });
        }

        closeReviewModal();
        await refreshAdminSettlementWorkflow({
            campaigns: [...campaignById.values()],
            forceCampaignReload: true,
        });
    } catch (error) {
        console.error(error);
        if (err) err.textContent = error?.message || "Could not confirm transfer.";
    }
}

async function verifyAccount(path, approve) {
    if (!path) return;
    let reason = "";
    if (!approve) {
        const entered = await adminPrompt(
            "Reason for rejecting this receiving account?",
            {
                title: "Reject receiving account",
                confirmLabel: "Reject",
                required: true,
                danger: true,
                placeholder: "e.g. Invalid account details…",
            }
        );
        if (entered == null) return;
        reason = entered.trim();
        if (!reason) return;
    }
    try {
        await updateDoc(doc(db, path), {
            verificationStatus: approve
                ? RECEIVING_ACCOUNT_STATUS.VERIFIED
                : RECEIVING_ACCOUNT_STATUS.REJECTED,
            rejectionReason: approve ? "" : reason,
            verifiedAt: approve ? serverTimestamp() : null,
            verifiedBy: approve ? auth.currentUser?.uid || "" : "",
            verifiedByEmail: approve ? auth.currentUser?.email || "" : "",
            updatedAt: serverTimestamp(),
        });
        closeAccountReviewModal();
        await refreshAdminSettlementWorkflow({ campaigns: [...campaignById.values()] });
    } catch (error) {
        console.error(error);
        await adminAlert(error?.message || "Could not update receiving account.", {
            title: "Update failed",
        });
    }
}

export async function refreshAdminSettlementWorkflow({
    campaigns = [],
    forceCampaignReload = false,
} = {}) {
    await loadCampaignMap(campaigns);
    await Promise.all([loadSettlementRequests(), loadPendingReceivingAccounts()]);
    paintRequestStats();
    paintRequestsTable();
    paintAccountsTable();
    return {
        requests: requestRows,
        accounts: accountRows,
        forceCampaignReload,
    };
}

export function wireAdminSettlementWorkflow({ onNeedsCampaignReload } = {}) {
    document
        .getElementById("settlementRequestSearch")
        ?.addEventListener("input", paintRequestsTable);
    document
        .getElementById("settlementRequestFilter")
        ?.addEventListener("change", paintRequestsTable);
    document
        .getElementById("settlementRequestsTableBody")
        ?.addEventListener("click", (event) => {
            const btn = event.target.closest("[data-review-request]");
            if (!btn) return;
            openReviewModal(btn.getAttribute("data-review-request") || "");
        });
    document
        .getElementById("receivingAccountsPendingBody")
        ?.addEventListener("click", (event) => {
            const view = event.target.closest("[data-view-account]");
            if (!view) return;
            openAccountReviewModal(view.getAttribute("data-view-account") || "");
        });

    document
        .getElementById("settlementReviewCancel")
        ?.addEventListener("click", closeReviewModal);
    document.getElementById("settlementReviewModal")?.addEventListener("click", (e) => {
        if (e.target?.id === "settlementReviewModal") closeReviewModal();
    });
    document
        .getElementById("receivingAccountReviewCancel")
        ?.addEventListener("click", closeAccountReviewModal);
    document
        .getElementById("receivingAccountReviewModal")
        ?.addEventListener("click", (e) => {
            if (e.target?.id === "receivingAccountReviewModal") closeAccountReviewModal();
        });
    document
        .getElementById("receivingAccountVerifyBtn")
        ?.addEventListener("click", () => {
            void verifyAccount(activeAccountPath, true);
        });
    document
        .getElementById("receivingAccountRejectBtn")
        ?.addEventListener("click", () => {
            void verifyAccount(activeAccountPath, false);
        });

    const bind = (id, status, auditNote) => {
        document.getElementById(id)?.addEventListener("click", () => {
            void updateRequestStatus(status, { auditNote });
        });
    };
    bind("reviewMarkUnderReview", SETTLEMENT_STATUS.UNDER_REVIEW, "Marked under review");
    bind("reviewApprove", SETTLEMENT_STATUS.APPROVED, "Approved pending transfer");
    bind("reviewProcessing", SETTLEMENT_STATUS.PROCESSING, "Transfer processing");
    bind("reviewOnHold", SETTLEMENT_STATUS.ON_HOLD, "Placed on hold");
    bind("reviewNeedsRevision", SETTLEMENT_STATUS.REQUIRES_REVISION, "Returned for revision");
    bind("reviewReject", SETTLEMENT_STATUS.REJECTED, "Rejected");
    document
        .getElementById("reviewConfirmTransfer")
        ?.addEventListener("click", () => {
            void confirmTransfer().then(() => {
                if (typeof onNeedsCampaignReload === "function") {
                    onNeedsCampaignReload();
                }
            });
        });
}
