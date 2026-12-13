import { auth } from "./firebase.js";
import "./admin-theme.js";
import { adminAlert } from "./admin-dialog.js";
import { onAuthStateChanged } from "firebase/auth";
import { getDoc } from "firebase/firestore";
import {
    WALLET_STATUS,
    escapeHtml,
    walletStatusLabel,
} from "./donation-shared.js";
import {
    adminRejectMayaAccount,
    adminVerifyMayaAccount,
    receivingAccountRef,
} from "./donation-receiving-account.js";
import {
    ADMIN_CACHE_KEYS,
    invalidateAdminCache,
} from "./admin-data-cache.js";
import {
    ORG_CACHE_KEYS,
    invalidateOrgCache,
} from "./org-data-cache.js";
import { fetchOrganizationDisplayName } from "./org-verification.js";
import { openDocumentForView } from "./cloudinary-upload.js";
import { setAdminLastUpdated } from "./admin-detail-meta.js";

const orgId = document.body.dataset.orgId || "";
const accountId = document.body.dataset.accountId || "maya";

function isAdminEmail(email) {
    const value = String(email || "");
    return value.includes("@admin.kalinga.com") || value.includes("admin@");
}

function setStatus(message, isError = false) {
    const status = document.getElementById("accountPageStatus");
    const body = document.getElementById("accountPageBody");
    const footer = document.getElementById("accountPageFooter");
    if (body) body.hidden = true;
    if (footer) footer.hidden = true;
    if (!status) return;
    status.hidden = false;
    status.textContent = message;
    status.classList.toggle("is-error", isError);
}

function statusBadge(status) {
    const key = String(status || "").toLowerCase() || "registered";
    return `<span class="org-status-badge ${escapeHtml(key)}">${escapeHtml(
        walletStatusLabel(status)
    )}</span>`;
}

function openRejectModal() {
    const textarea = document.getElementById("accountRejectReasonInput");
    const err = document.getElementById("accountRejectReasonError");
    if (textarea) textarea.value = "";
    if (err) err.textContent = "";
    const overlay = document.getElementById("accountRejectModal");
    if (!overlay) return;
    overlay.hidden = false;
    overlay.classList.add("is-open");
    textarea?.focus();
}

function closeRejectModal() {
    const overlay = document.getElementById("accountRejectModal");
    if (!overlay) return;
    overlay.hidden = true;
    overlay.classList.remove("is-open");
}

function renderAccount(account, orgDisplayName) {
    const body = document.getElementById("accountPageBody");
    const status = document.getElementById("accountPageStatus");
    const footer = document.getElementById("accountPageFooter");
    const actions = document.getElementById("accountPageActions");
    const proof = account.proof || {};
    const proofHtml = proof.url
        ? `<button type="button" class="proof-btn" id="accountProofBtn" data-url="${escapeHtml(
              proof.url
          )}" data-name="${escapeHtml(proof.name || "proof")}">
            <i class="bi bi-file-earmark"></i> ${escapeHtml(proof.name || "View proof")}
           </button>`
        : "—";

    if (body) {
        body.hidden = false;
        body.innerHTML = `
          <article class="account-card">
            <h2>${escapeHtml(orgDisplayName || account.orgName || orgId)}</h2>
            <div class="account-meta">Maya wallet registration · ${statusBadge(
                account.verificationStatus
            )}</div>
            <div class="account-grid">
              <div class="account-field">
                <label>Account holder</label>
                <div>${escapeHtml(account.accountHolderName || "—")}</div>
              </div>
              <div class="account-field">
                <label>Maya mobile number</label>
                <div>${escapeHtml(account.mobileNumber || "—")}</div>
              </div>
              <div class="account-field">
                <label>Provider</label>
                <div>${escapeHtml(account.provider || "maya")}</div>
              </div>
              <div class="account-field">
                <label>Proof of ownership</label>
                <div>${proofHtml}</div>
              </div>
              ${
                  account.rejectionReason
                      ? `<div class="account-field" style="grid-column:1/-1">
                          <label>Rejection reason</label>
                          <div>${escapeHtml(account.rejectionReason)}</div>
                        </div>`
                      : ""
              }
            </div>
          </article>`;
        document.getElementById("accountProofBtn")?.addEventListener("click", (e) => {
            const btn = e.currentTarget;
            openDocumentForView(
                btn.getAttribute("data-url") || "",
                btn.getAttribute("data-name") || "proof"
            );
        });
    }
    if (status) status.hidden = true;
    if (footer) footer.hidden = false;
    setAdminLastUpdated(
        document.getElementById("accountPageUpdated"),
        account?.updatedAt,
        account?.verifiedAt,
        account?.rejectedAt,
        account?.submittedAt,
        account?.createdAt
    );

    const pending =
        String(account.verificationStatus || "").toLowerCase() ===
        WALLET_STATUS.PENDING;
    if (actions) {
        actions.innerHTML = pending
            ? `<button type="button" class="org-action org-action--reject" id="accountRejectBtn"><i class="fas fa-times"></i> Reject</button>
               <button type="button" class="org-action org-action--verify" id="accountVerifyBtn"><i class="fas fa-check"></i> Verify</button>`
            : "";
        document
            .getElementById("accountVerifyBtn")
            ?.addEventListener("click", verifyAccount);
        document
            .getElementById("accountRejectBtn")
            ?.addEventListener("click", openRejectModal);
    }
}

async function loadAccount() {
    if (!orgId || !accountId) {
        setStatus("Account not found.", true);
        return;
    }
    try {
        const snap = await getDoc(receivingAccountRef(orgId, accountId));
        if (!snap.exists()) {
            setStatus("Donation account not found.", true);
            return;
        }
        const account = { id: snap.id, ...snap.data(), orgId };
        const orgName = await fetchOrganizationDisplayName(
            orgId,
            account.orgName || ""
        );
        renderAccount(account, orgName);
    } catch (error) {
        console.error(error);
        setStatus("Could not load donation account.", true);
    }
}

async function verifyAccount() {
    const button = document.getElementById("accountVerifyBtn");
    if (button) button.disabled = true;
    try {
        await adminVerifyMayaAccount(orgId, accountId, auth.currentUser?.email || "");
        invalidateAdminCache(ADMIN_CACHE_KEYS.DONATION_ACCOUNTS);
        invalidateOrgCache(orgId, ORG_CACHE_KEYS.MAYA_WALLET);
        await adminAlert("Maya wallet verified.", { title: "Verified" });
        await loadAccount();
    } catch (error) {
        console.error(error);
        await adminAlert(error?.message || "Could not verify account.", {
            title: "Verify failed",
        });
        if (button) button.disabled = false;
    }
}

async function confirmReject() {
    const textarea = document.getElementById("accountRejectReasonInput");
    const err = document.getElementById("accountRejectReasonError");
    const reason = (textarea?.value || "").trim();
    if (!reason) {
        if (err) err.textContent = "A rejection reason is required.";
        textarea?.focus();
        return;
    }
    if (err) err.textContent = "";
    closeRejectModal();
    try {
        await adminRejectMayaAccount(
            orgId,
            accountId,
            reason,
            auth.currentUser?.email || ""
        );
        invalidateAdminCache(ADMIN_CACHE_KEYS.DONATION_ACCOUNTS);
        invalidateOrgCache(orgId, ORG_CACHE_KEYS.MAYA_WALLET);
        await loadAccount();
    } catch (error) {
        console.error(error);
        await adminAlert(error?.message || "Could not reject account.", {
            title: "Reject failed",
        });
    }
}

document
    .getElementById("accountRejectCancel")
    ?.addEventListener("click", closeRejectModal);
document
    .getElementById("accountRejectConfirm")
    ?.addEventListener("click", confirmReject);
document
    .getElementById("accountRejectModal")
    ?.addEventListener("click", (event) => {
        if (event.target === event.currentTarget) closeRejectModal();
    });
document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeRejectModal();
});

onAuthStateChanged(auth, async (user) => {
    if (!user || !isAdminEmail(user.email)) {
        window.location.href = "/admin/login";
        return;
    }
    const email = user.email || "";
    const topbar = document.getElementById("adminEmail");
    const sidebar = document.getElementById("adminEmailSidebar");
    if (topbar) topbar.textContent = email;
    if (sidebar) sidebar.textContent = email;
    await loadAccount();
});
