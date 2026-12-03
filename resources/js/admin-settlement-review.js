import "./admin-theme.js";
import { auth } from "./firebase.js";
import { onAuthStateChanged } from "firebase/auth";
import {
    approveSettlement,
    computeCampaignBalance,
    formatPeso,
    generateSettlementRef,
    getSettlement,
    listCampaigns,
    listOrganizations,
    listSettlements,
    markSent,
    rejectSettlement,
} from "./services/settlementService.js";
import {
    escapeHtml,
    formatDateTime,
    payoutMethodLabel,
    showToast,
    statusPill,
} from "./settlement-ui.js";

const settlementId = document.body.dataset.settlementId || "";
let current = null;
let campaign = null;
let organization = null;
let allSettlements = [];

function isAdminEmail(email) {
    const value = String(email || "");
    return value.includes("@admin.kalinga.com") || value.includes("admin@");
}

function checksHtml() {
    const published = campaign?.status === "published";
    const availableExcludingThis = campaign
        ? computeCampaignBalance(
              campaign,
              allSettlements.filter((s) => s.id !== current.id)
          ).available
        : 0;
    const raised = Math.max(0, Math.floor(Number(campaign?.raisedCentavos) || 0));
    const amountWithinAvailable =
        current.amountCentavos <=
        availableExcludingThis +
            (["pending", "approved"].includes(current.status)
                ? current.amountCentavos
                : 0);
    const orgVerified = Boolean(organization?.verified);
    const item = (ok, label) =>
        `<li class="${ok ? "ok" : "bad"}"><i class="bi ${ok ? "bi-check-circle-fill" : "bi-x-circle-fill"}" aria-hidden="true"></i> <span>${escapeHtml(label)}</span></li>`;

    return `<ul class="stl-checks">
      ${item(published, "Campaign is published")}
      ${item(amountWithinAvailable, `Amount is within available funds (${formatPeso(availableExcludingThis)} free besides this request)`)}
      ${item(orgVerified, "Organization is verified")}
    </ul>
    <p class="sub" style="margin-top:0.75rem;">Campaign raised ${escapeHtml(formatPeso(raised))} · still available if this request is released: ${escapeHtml(formatPeso(availableExcludingThis))}</p>`;
}

function paint() {
    const root = document.getElementById("reviewRoot");
    if (!root || !current) return;
    const final = ["sent", "rejected", "cancelled"].includes(current.status);
    const canApprove = current.status === "pending";
    const canMarkSent = current.status === "pending" || current.status === "approved";
    const canReject = current.status === "pending" || current.status === "approved";

    root.innerHTML = `
      <div class="review-grid">
        <section class="stl-card">
          <div class="stl-toolbar">
            <div>
              <h2 style="margin:0;">${escapeHtml(current.ref)}</h2>
              <p class="sub" style="margin:0.35rem 0 0;">${escapeHtml(current.orgName)} · ${escapeHtml(current.campaignTitle)}</p>
            </div>
            ${statusPill(current.status)}
          </div>
          <dl class="detail-kv" style="margin-top:1rem;">
            <dt>Requested amount</dt><dd>${escapeHtml(formatPeso(current.amountCentavos))}</dd>
            <dt>Campaign raised</dt><dd>${escapeHtml(formatPeso(campaign?.raisedCentavos || 0))}</dd>
            <dt>Requested at</dt><dd>${escapeHtml(formatDateTime(current.requestedAt))}</dd>
            <dt>Payout method</dt><dd>${escapeHtml(payoutMethodLabel(current.payoutMethod))}</dd>
            <dt>Maya / number</dt><dd>${escapeHtml(current.mayaNumber || "—")}</dd>
            <dt>Account name</dt><dd>${escapeHtml(current.accountName || "—")}</dd>
            <dt>Org note</dt><dd>${escapeHtml(current.noteToAdmin || "—")}</dd>
            <dt>Maya reference</dt><dd>${escapeHtml(current.mayaReference || "—")}</dd>
          </dl>
          <div style="margin-top:1rem;">
            <h3 style="font-size:0.95rem;margin:0 0 0.5rem;">Checks</h3>
            ${checksHtml()}
          </div>
        </section>
        <section class="stl-card">
          <h2>Admin action</h2>
          ${
              final
                  ? `<p class="sub">This request is final (${escapeHtml(current.status)}). No further actions.</p>
                     ${current.adminNote ? `<div class="stl-banner">${escapeHtml(current.adminNote)}</div>` : ""}`
                  : `<div class="stl-field">
                       <label class="stl-label" for="adminNote">Note (optional)</label>
                       <textarea id="adminNote" class="stl-textarea" placeholder="Internal note for the organization or audit trail">${escapeHtml(current.adminNote || "")}</textarea>
                     </div>
                     <div class="stl-field">
                       <label class="stl-label" for="mayaRef">Maya reference number</label>
                       <input id="mayaRef" class="stl-input" maxlength="80" placeholder="Auto-generated on approve / sent if blank" value="${escapeHtml(current.mayaReference || generateSettlementRef())}">
                       <p class="sub" style="margin:0.35rem 0 0;">Auto-fills with STL + date + 3 digits. Edit if you have the real Maya transfer ID.</p>
                       <div class="stl-field-error" id="mayaRefError"></div>
                     </div>
                     <div style="display:flex;flex-wrap:wrap;gap:0.5rem;margin-top:0.75rem;">
                       ${canApprove ? `<button type="button" class="stl-btn stl-btn--secondary" id="btnApprove">Approve</button>` : ""}
                       ${canMarkSent ? `<button type="button" class="stl-btn stl-btn--primary" id="btnApproveSend">Approve &amp; mark as sent</button>` : ""}
                       ${canMarkSent && current.status === "approved" ? `<button type="button" class="stl-btn stl-btn--primary" id="btnMarkSent">Mark as sent</button>` : ""}
                       ${canReject ? `<button type="button" class="stl-btn stl-btn--danger" id="btnReject">Reject request</button>` : ""}
                     </div>`
          }
        </section>
      </div>`;

    document.getElementById("btnApprove")?.addEventListener("click", onApprove);
    document.getElementById("btnApproveSend")?.addEventListener("click", onApproveAndSend);
    document.getElementById("btnMarkSent")?.addEventListener("click", onMarkSent);
    document.getElementById("btnReject")?.addEventListener("click", () => {
        document.getElementById("rejectModal").hidden = false;
    });
}

async function reload() {
    const [row, campaigns, orgs, settlements] = await Promise.all([
        getSettlement(settlementId),
        listCampaigns(),
        listOrganizations(),
        listSettlements(),
    ]);
    current = row;
    campaign = campaigns.find((c) => c.id === row.campaignId) || null;
    organization = orgs.find((o) => o.id === row.orgId) || null;
    allSettlements = settlements;
    paint();
}

function readMayaRef() {
    const errEl = document.getElementById("mayaRefError");
    if (errEl) errEl.textContent = "";
    return (
        String(document.getElementById("mayaRef")?.value || "").trim() ||
        generateSettlementRef()
    );
}

async function onApprove() {
    try {
        await approveSettlement(settlementId, {
            adminNote: document.getElementById("adminNote")?.value || "",
            mayaReference: readMayaRef(),
        });
        showToast("Request approved.");
        await reload();
    } catch (err) {
        showToast(err?.message || "Could not approve.", "error");
    }
}

async function onMarkSent() {
    try {
        await markSent(settlementId, {
            mayaReference: readMayaRef(),
            adminNote: document.getElementById("adminNote")?.value || "",
        });
        showToast("Marked as sent.");
        await reload();
    } catch (err) {
        showToast(err?.message || "Could not mark as sent.", "error");
    }
}

async function onApproveAndSend() {
    const ref = readMayaRef();
    try {
        if (current.status === "pending") {
            await approveSettlement(settlementId, {
                adminNote: document.getElementById("adminNote")?.value || "",
                mayaReference: ref,
            });
        }
        await markSent(settlementId, {
            mayaReference: ref,
            adminNote: document.getElementById("adminNote")?.value || "",
        });
        showToast("Approved and marked as sent.");
        await reload();
    } catch (err) {
        showToast(err?.message || "Could not complete action.", "error");
    }
}

document.getElementById("rejectDismiss")?.addEventListener("click", () => {
    document.getElementById("rejectModal").hidden = true;
});
document.getElementById("rejectConfirm")?.addEventListener("click", async () => {
    const reason = String(document.getElementById("rejectReason")?.value || "").trim();
    const err = document.getElementById("rejectReasonError");
    if (!reason) {
        if (err) err.textContent = "A rejection reason is required.";
        return;
    }
    if (err) err.textContent = "";
    try {
        await rejectSettlement(settlementId, { reason });
        showToast("Request rejected.");
        window.location.href = "/admin/settlements";
    } catch (e) {
        showToast(e?.message || "Could not reject.", "error");
    }
});

onAuthStateChanged(auth, async (user) => {
    if (!user || !isAdminEmail(user.email)) {
        window.location.href = "/admin/login";
        return;
    }
    try {
        await reload();
    } catch (err) {
        document.getElementById("reviewRoot").innerHTML = `
      <div class="stl-card stl-error" role="alert">
        <p>${escapeHtml(err?.message || "Settlement not found.")}</p>
        <a class="stl-btn stl-btn--secondary" href="/admin/settlements">Back to queue</a>
      </div>`;
    }
});
