import { auth } from "./firebase.js";
import { onAuthStateChanged } from "firebase/auth";
import { assertOrgVerified } from "./org-verification.js";
import {
    blockPageContent,
    requireOrgPageAccess,
    sessionCan,
} from "./org-session.js";
import {
    cancelSettlement,
    formatPeso,
    getSettlement,
} from "./services/settlementService.js";
import {
    escapeHtml,
    formatDateTime,
    payoutMethodLabel,
    showToast,
    statusPill,
} from "./settlement-ui.js";

const settlementId = document.body.dataset.settlementId || "";
let orgId = "";

function timelineHtml(row) {
    const steps = [
        { key: "requested", label: "Requested", at: row.requestedAt },
        { key: "approved", label: "Approved", at: row.approvedAt },
        { key: "sent", label: "Sent", at: row.sentAt },
    ];
    if (row.status === "rejected") {
        steps.push({ key: "rejected", label: "Rejected", at: row.rejectedAt });
    }
    if (row.status === "cancelled") {
        steps.push({ key: "cancelled", label: "Cancelled", at: row.cancelledAt });
    }

    const order = ["requested", "approved", "sent", "rejected", "cancelled"];
    const current =
        row.status === "pending"
            ? "requested"
            : row.status === "approved"
              ? "approved"
              : row.status;

    return `<ul class="stl-timeline">
      ${steps
          .map((step) => {
              const done =
                  Boolean(step.at) ||
                  order.indexOf(step.key) < order.indexOf(current);
              const isCurrent = step.key === current && row.status !== "pending";
              const cls = [
                  done || step.key === "requested" ? "is-done" : "",
                  isCurrent ? "is-current" : "",
              ]
                  .filter(Boolean)
                  .join(" ");
              return `<li class="${cls}">
            <strong>${escapeHtml(step.label)}</strong>
            <span>${escapeHtml(formatDateTime(step.at || (step.key === "requested" ? row.requestedAt : null)))}</span>
          </li>`;
          })
          .join("")}
    </ul>`;
}

function paint(row) {
    const root = document.getElementById("detailRoot");
    const actions = document.getElementById("detailActions");
    if (!root) return;

    root.innerHTML = `
      <div class="detail-grid">
        <section class="stl-card">
          <div class="stl-toolbar">
            <div>
              <h2 style="margin:0;">${escapeHtml(row.ref)}</h2>
              <p class="sub" style="margin:0.35rem 0 0;">${escapeHtml(row.campaignTitle)}</p>
            </div>
            ${statusPill(row.status)}
          </div>
          <dl class="detail-kv" style="margin-top:1rem;">
            <dt>Amount</dt><dd>${escapeHtml(formatPeso(row.amountCentavos))}</dd>
            <dt>Requested</dt><dd>${escapeHtml(formatDateTime(row.requestedAt))}</dd>
            <dt>Payout method</dt><dd>${escapeHtml(payoutMethodLabel(row.payoutMethod))}</dd>
            <dt>Maya / number</dt><dd>${escapeHtml(row.mayaNumber || "—")}</dd>
            <dt>Account name</dt><dd>${escapeHtml(row.accountName || "—")}</dd>
            <dt>Note to admin</dt><dd>${escapeHtml(row.noteToAdmin || "—")}</dd>
            <dt>Maya reference</dt><dd>${escapeHtml(row.mayaReference || (row.status === "sent" ? "—" : "Available after sent"))}</dd>
          </dl>
          ${
              row.status === "rejected" && row.adminNote
                  ? `<div class="stl-banner" style="margin-top:1rem;border-color:#fecaca;background:#fef2f2;color:#991b1b;">
                      <i class="bi bi-exclamation-triangle" aria-hidden="true"></i>
                      <div><strong>Admin note</strong><div>${escapeHtml(row.adminNote)}</div></div>
                    </div>`
                  : ""
          }
        </section>
        <section class="stl-card">
          <h2>Status timeline</h2>
          ${timelineHtml(row)}
        </section>
      </div>`;

    if (actions) {
        actions.innerHTML =
            row.status === "pending"
                ? `<button type="button" class="stl-btn stl-btn--danger" id="btnCancelRequest">Cancel request</button>`
                : "";
        document.getElementById("btnCancelRequest")?.addEventListener("click", () => {
            const modal = document.getElementById("cancelModal");
            if (modal) modal.hidden = false;
        });
    }
}

async function load() {
    try {
        const row = await getSettlement(settlementId);
        if (orgId && row.orgId && row.orgId !== orgId) {
            throw new Error("This settlement belongs to another organization.");
        }
        paint(row);
    } catch (err) {
        document.getElementById("detailRoot").innerHTML = `
          <div class="stl-card stl-error" role="alert">
            <p>${escapeHtml(err?.message || "Settlement not found.")}</p>
            <a class="page-back" href="/donation/settlements"><i class="bi bi-arrow-left" aria-hidden="true"></i> Back</a>
          </div>`;
    }
}

document.getElementById("cancelDismiss")?.addEventListener("click", () => {
    const modal = document.getElementById("cancelModal");
    if (modal) modal.hidden = true;
});
document.getElementById("cancelConfirm")?.addEventListener("click", async () => {
    const btn = document.getElementById("cancelConfirm");
    if (btn) btn.disabled = true;
    try {
        await cancelSettlement(settlementId);
        showToast("Settlement request cancelled.");
        window.location.href = "/donation/settlements";
    } catch (err) {
        showToast(err?.message || "Could not cancel.", "error");
        if (btn) btn.disabled = false;
    }
});

onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.href = "/organization/login";
        return;
    }
    if (!(await assertOrgVerified(user))) return;
    const access = await requireOrgPageAccess(user);
    if (!access) return;
    if (!sessionCan(access.session, "donations")) {
        blockPageContent(
            "Your account does not include Donation access. Ask the organization owner to update your rights."
        );
        return;
    }
    orgId = access.actor.uid;
    await load();
});
