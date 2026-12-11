/**
 * Org Maya receiving-account helpers (Firestore + link modal).
 * Path: organizations/{orgId}/receiving_accounts/maya
 */

import {
    collection,
    collectionGroup,
    doc,
    getDoc,
    getDocs,
    serverTimestamp,
    setDoc,
    updateDoc,
} from "firebase/firestore";
import { db } from "./firebase.js";
import {
    WALLET_STATUS,
    isValidMayaMobile,
    maskMayaMobile,
    walletStatusKey,
    walletStatusLabel,
    isMayaWalletVerified,
    escapeHtml,
} from "./donation-shared.js";
import {
    ORG_CLOUDINARY,
    uploadFileToCloudinary,
    openDocumentForView,
} from "./cloudinary-upload.js";
import { orgAlert } from "./org-dialog.js";

export const MAYA_ACCOUNT_DOC_ID = "maya";

export function receivingAccountRef(orgId, accountId = MAYA_ACCOUNT_DOC_ID) {
    return doc(db, "organizations", orgId, "receiving_accounts", accountId);
}

export function receivingAccountsCol(orgId) {
    return collection(db, "organizations", orgId, "receiving_accounts");
}

export async function loadOrgMayaAccount(orgId) {
    if (!orgId) return null;
    try {
        const snap = await getDoc(receivingAccountRef(orgId));
        if (!snap.exists()) return null;
        return { id: snap.id, ...snap.data() };
    } catch (err) {
        console.warn("[WARN] loadOrgMayaAccount:", err);
        return null;
    }
}

function mapReceivingAccountDoc(d, fallbackOrgId = "") {
    const data = d.data() || {};
    const pathParts = String(d.ref.path || "").split("/");
    const orgIdFromPath =
        pathParts[0] === "organizations" ? pathParts[1] : "";
    return {
        id: d.id,
        path: d.ref.path,
        orgId: data.orgId || orgIdFromPath || fallbackOrgId || "",
        ...data,
    };
}

/**
 * Prefer collectionGroup; fall back to scanning each org's maya doc so admin
 * still sees pending wallets when the group query is empty/unavailable.
 */
export async function loadAllReceivingAccounts() {
    try {
        const snap = await getDocs(collectionGroup(db, "receiving_accounts"));
        const fromGroup = snap.docs.map((d) => mapReceivingAccountDoc(d));
        if (fromGroup.length) return fromGroup;
    } catch (err) {
        console.warn("[WARN] collectionGroup(receiving_accounts):", err);
    }

    const orgsSnap = await getDocs(collection(db, "organizations"));
    const results = await Promise.all(
        orgsSnap.docs.map(async (orgDoc) => {
            try {
                const accountSnap = await getDoc(receivingAccountRef(orgDoc.id));
                if (!accountSnap.exists()) return null;
                return mapReceivingAccountDoc(accountSnap, orgDoc.id);
            } catch (err) {
                console.warn(
                    "[WARN] load receiving account for org",
                    orgDoc.id,
                    err
                );
                return null;
            }
        })
    );
    return results.filter(Boolean);
}

function proofFromUpload(file, uploaded) {
    return {
        url: uploaded.url || "",
        name: String(file?.name || "proof").trim() || "proof",
        format: uploaded.format || "",
        publicId: uploaded.publicId || "",
        resourceType: uploaded.resourceType || "raw",
        size: Number(uploaded.bytes) || Number(file?.size) || 0,
    };
}

/**
 * Create or resubmit Maya wallet as pending verification.
 * Orgs may only write verificationStatus: pending (Firestore rules).
 */
export async function submitMayaWalletForVerification({
    orgId,
    orgName = "",
    accountHolderName,
    mobileNumber,
    proofFile,
    existingProof = null,
    submittedBy = "",
}) {
    const name = String(accountHolderName || "").trim();
    const mobile = String(mobileNumber || "").replace(/\s+/g, "").trim();
    if (!orgId) throw new Error("Organization id is required.");
    if (!name) throw new Error("Account holder name is required.");
    if (!isValidMayaMobile(mobile)) {
        throw new Error("Maya mobile number must be 11 digits starting with 09.");
    }

    let proof = existingProof && existingProof.url ? existingProof : null;
    if (proofFile) {
        const isImage = /^image\/(jpeg|jpg|png)$/i.test(proofFile.type);
        const isPdf =
            proofFile.type === "application/pdf" ||
            /\.pdf$/i.test(proofFile.name || "");
        if (!isImage && !isPdf) {
            throw new Error("Proof must be JPG, PNG, or PDF.");
        }
        const uploaded = await uploadFileToCloudinary(proofFile, {
            folder: `${ORG_CLOUDINARY.folder}/${orgId}/maya-proof`,
            resourceType: isPdf ? "raw" : "image",
            maxBytes: 10 * 1024 * 1024,
            tags: ["maya-proof", orgId],
        });
        proof = proofFromUpload(proofFile, uploaded);
    }
    if (!proof?.url) {
        throw new Error("Proof of account ownership is required.");
    }

    const ref = receivingAccountRef(orgId);
    const existing = await getDoc(ref);
    const payload = {
        orgId,
        orgName: orgName || existing.data()?.orgName || "",
        provider: "maya",
        accountHolderName: name,
        mobileNumber: mobile,
        proof,
        verificationStatus: WALLET_STATUS.PENDING,
        rejectionReason: "",
        submittedAt: serverTimestamp(),
        submittedBy: submittedBy || "",
        updatedAt: serverTimestamp(),
        verifiedBy: "",
        rejectedBy: "",
    };

    if (existing.exists()) {
        await setDoc(ref, payload, { merge: true });
    } else {
        await setDoc(ref, payload);
    }
    return { id: MAYA_ACCOUNT_DOC_ID, ...payload };
}

export async function adminVerifyMayaAccount(orgId, accountId, adminEmail) {
    await updateDoc(receivingAccountRef(orgId, accountId), {
        verificationStatus: WALLET_STATUS.VERIFIED,
        rejectionReason: "",
        verifiedAt: serverTimestamp(),
        verifiedBy: adminEmail || "",
        rejectedAt: null,
        rejectedBy: "",
        updatedAt: serverTimestamp(),
    });
}

export async function adminRejectMayaAccount(
    orgId,
    accountId,
    reason,
    adminEmail
) {
    const rejectionReason = String(reason || "").trim();
    if (!rejectionReason) throw new Error("A rejection reason is required.");
    await updateDoc(receivingAccountRef(orgId, accountId), {
        verificationStatus: WALLET_STATUS.REJECTED,
        rejectionReason,
        rejectedAt: serverTimestamp(),
        rejectedBy: adminEmail || "",
        updatedAt: serverTimestamp(),
    });
}

export {
    WALLET_STATUS,
    maskMayaMobile,
    walletStatusKey,
    walletStatusLabel,
    isMayaWalletVerified,
    isValidMayaMobile,
};

const PROOF_ACCEPT = ".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf";

/**
 * Ensure link-modal markup exists; injects into document.body if missing.
 */
export function ensureMayaLinkModal() {
    let overlay = document.getElementById("mayaLinkModal");
    if (overlay) return overlay;
    overlay = document.createElement("div");
    overlay.id = "mayaLinkModal";
    overlay.className = "maya-link-modal-overlay";
    overlay.hidden = true;
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-labelledby", "mayaLinkModalTitle");
    overlay.innerHTML = `
      <div class="maya-link-modal" role="document">
        <div class="maya-link-modal__head">
          <div>
            <h2 id="mayaLinkModalTitle">Link Maya Wallet</h2>
            <p class="maya-link-modal__sub">Register your organization's Maya account for monetary donations.</p>
          </div>
          <span class="maya-link-modal__brand" aria-hidden="true">maya</span>
        </div>
        <form id="mayaLinkForm" class="maya-link-form" novalidate>
          <label class="maya-link-field">
            <span>Account Holder Name <abbr title="required">*</abbr></span>
            <input type="text" id="mayaAccountHolderName" name="accountHolderName" required placeholder="Enter registered account name" autocomplete="organization">
          </label>
          <label class="maya-link-field">
            <span>Maya Mobile Number <abbr title="required">*</abbr></span>
            <input type="tel" id="mayaMobileNumber" name="mobileNumber" required placeholder="09XXXXXXXXX" inputmode="numeric" maxlength="11" autocomplete="tel">
          </label>
          <div class="maya-link-field">
            <span>Proof of Account Ownership <abbr title="required">*</abbr></span>
            <button type="button" class="maya-proof-dropzone" id="mayaProofDropzone">
              <i class="bi bi-cloud-upload" aria-hidden="true"></i>
              <strong id="mayaProofLabel">Upload Proof of Ownership</strong>
              <span id="mayaProofHint">JPG, PNG, or PDF</span>
            </button>
            <input type="file" id="mayaProofInput" accept="${PROOF_ACCEPT}" hidden>
          </div>
          <p class="maya-link-error" id="mayaLinkError" role="alert" hidden></p>
          <div class="maya-link-actions">
            <button type="button" class="maya-btn maya-btn--ghost" id="mayaLinkCancel">Cancel</button>
            <button type="submit" class="maya-btn maya-btn--primary" id="mayaLinkSubmit" disabled>Submit for Verification</button>
          </div>
        </form>
      </div>`;
    document.body.appendChild(overlay);
    return overlay;
}

/**
 * Wire modal open/close/submit. Returns { open, close, refreshValidity }.
 */
export function wireMayaLinkModal({
    orgId,
    orgName = "",
    submittedBy = "",
    getExistingAccount = async () => null,
    onSubmitted = async () => {},
} = {}) {
    const overlay = ensureMayaLinkModal();
    const form = document.getElementById("mayaLinkForm");
    const nameInput = document.getElementById("mayaAccountHolderName");
    const mobileInput = document.getElementById("mayaMobileNumber");
    const proofInput = document.getElementById("mayaProofInput");
    const dropzone = document.getElementById("mayaProofDropzone");
    const proofLabel = document.getElementById("mayaProofLabel");
    const proofHint = document.getElementById("mayaProofHint");
    const errEl = document.getElementById("mayaLinkError");
    const submitBtn = document.getElementById("mayaLinkSubmit");
    const cancelBtn = document.getElementById("mayaLinkCancel");

    /** @type {File|null} */
    let proofFile = null;
    /** @type {object|null} */
    let existingProof = null;

    function setError(message) {
        if (!errEl) return;
        const text = String(message || "").trim();
        errEl.hidden = !text;
        errEl.textContent = text;
    }

    function refreshValidity() {
        const nameOk = Boolean(String(nameInput?.value || "").trim());
        const mobileOk = isValidMayaMobile(mobileInput?.value || "");
        const proofOk = Boolean(proofFile) || Boolean(existingProof?.url);
        if (submitBtn) submitBtn.disabled = !(nameOk && mobileOk && proofOk);
    }

    function close() {
        overlay.hidden = true;
        overlay.classList.remove("is-open");
        setError("");
        proofFile = null;
        if (form) form.reset();
        if (proofLabel) proofLabel.textContent = "Upload Proof of Ownership";
        if (proofHint) proofHint.textContent = "JPG, PNG, or PDF";
        if (proofInput) proofInput.value = "";
        refreshValidity();
    }

    async function open(prefill = null) {
        const account = prefill || (await getExistingAccount());
        const rejected =
            walletStatusKey(account?.verificationStatus) ===
            WALLET_STATUS.REJECTED;

        // Rejected wallets must be entered fresh — do not keep old details/proof.
        if (rejected || !account) {
            existingProof = null;
            if (nameInput) nameInput.value = "";
            if (mobileInput) mobileInput.value = "";
            proofFile = null;
            if (proofInput) proofInput.value = "";
            if (proofLabel) proofLabel.textContent = "Upload Proof of Ownership";
            if (proofHint) proofHint.textContent = "JPG, PNG, or PDF";
        } else {
            existingProof = account?.proof?.url ? account.proof : null;
            if (nameInput) {
                nameInput.value = account?.accountHolderName || "";
            }
            if (mobileInput) {
                mobileInput.value = account?.mobileNumber || "";
            }
            proofFile = null;
            if (proofInput) proofInput.value = "";
            if (existingProof?.url) {
                if (proofLabel) {
                    proofLabel.textContent = existingProof.name || "Proof on file";
                }
                if (proofHint) {
                    proofHint.textContent = "Optional: upload a new file to replace";
                }
            } else {
                if (proofLabel) proofLabel.textContent = "Upload Proof of Ownership";
                if (proofHint) proofHint.textContent = "JPG, PNG, or PDF";
            }
        }
        setError("");
        refreshValidity();
        overlay.hidden = false;
        overlay.classList.add("is-open");
        nameInput?.focus();
    }

    if (!overlay.dataset.wired) {
        overlay.dataset.wired = "1";
        cancelBtn?.addEventListener("click", close);
        overlay.addEventListener("click", (e) => {
            if (e.target === overlay) close();
        });
        document.addEventListener("keydown", (e) => {
            if (e.key === "Escape" && overlay.classList.contains("is-open")) {
                close();
            }
        });
        dropzone?.addEventListener("click", () => proofInput?.click());
        proofInput?.addEventListener("change", () => {
            const file = proofInput.files?.[0] || null;
            proofFile = file;
            if (file) {
                if (proofLabel) proofLabel.textContent = file.name;
                if (proofHint) {
                    proofHint.textContent = `${Math.round(file.size / 1024)} KB`;
                }
            }
            refreshValidity();
        });
        nameInput?.addEventListener("input", refreshValidity);
        mobileInput?.addEventListener("input", () => {
            if (mobileInput) {
                mobileInput.value = mobileInput.value.replace(/\D/g, "").slice(0, 11);
            }
            refreshValidity();
        });
        form?.addEventListener("submit", async (e) => {
            e.preventDefault();
            if (!orgId) {
                setError("Not signed in as an organization.");
                return;
            }
            if (submitBtn) submitBtn.disabled = true;
            setError("");
            try {
                await submitMayaWalletForVerification({
                    orgId,
                    orgName,
                    accountHolderName: nameInput?.value,
                    mobileNumber: mobileInput?.value,
                    proofFile,
                    existingProof,
                    submittedBy,
                });
                close();
                await onSubmitted();
                await orgAlert(
                    "Your Maya wallet was submitted for verification.",
                    { title: "Submitted" }
                );
            } catch (err) {
                console.error(err);
                setError(err?.message || "Could not submit for verification.");
                refreshValidity();
            }
        });
    }

    return { open, close, refreshValidity };
}

/** Compact status card HTML for donation dashboard / account page. */
export function mayaWalletCardHtml(account, { canLink = true } = {}) {
    const status = account?.verificationStatus || "";
    const key = walletStatusKey(status);
    const label = walletStatusLabel(status);
    const linked = Boolean(account?.mobileNumber);
    const masked = linked ? maskMayaMobile(account.mobileNumber) : "No Maya account linked.";
    const verified = isMayaWalletVerified(account);
    const pending = key === WALLET_STATUS.PENDING;
    const rejected = key === WALLET_STATUS.REJECTED;

    let helper = "Link your Maya account to enable donation campaign creation.";
    let cta = "";
    if (verified) {
        helper = "Your Maya wallet is verified. You can create donation campaigns.";
        if (canLink) {
            cta = `<button type="button" class="maya-wallet-manage-btn" id="manageMayaWalletBtn"><i class="bi bi-gear"></i> Manage Wallet</button>`;
        }
    } else if (pending) {
        helper = "Your submission is awaiting admin verification.";
        if (canLink) {
            cta = `<button type="button" class="maya-wallet-manage-btn" id="manageMayaWalletBtn"><i class="bi bi-gear"></i> Manage Wallet</button>`;
        }
    } else if (rejected) {
        helper =
            account?.rejectionReason
                ? `Rejected: ${escapeHtml(account.rejectionReason)}`
                : "Your previous submission was rejected. Please resubmit.";
        if (canLink) {
            cta = `<button type="button" class="btn-primary maya-wallet-link-btn" id="linkMayaWalletBtn"><i class="bi bi-plus-lg"></i> Resubmit Maya Wallet</button>`;
        }
    } else if (canLink) {
        cta = `<button type="button" class="btn-primary maya-wallet-link-btn" id="linkMayaWalletBtn"><i class="bi bi-plus-lg"></i> Link Maya Wallet</button>`;
    }

    return `
      <section class="maya-wallet-card" aria-label="Linked Maya Wallet">
        <div class="maya-wallet-card__row">
          <div class="maya-wallet-card__icon" aria-hidden="true"><i class="bi bi-wallet2"></i></div>
          <div class="maya-wallet-card__copy">
            <div class="maya-wallet-card__title">Linked Maya Wallet</div>
            <div class="maya-wallet-card__sub">${escapeHtml(masked)}</div>
          </div>
          <span class="maya-wallet-badge maya-wallet-badge--${escapeHtml(key)}">${escapeHtml(label)}</span>
        </div>
        <p class="maya-wallet-card__help">${helper}</p>
        ${cta}
      </section>`;
}

export function wireMayaProofView(root) {
    if (!root || root.dataset.mayaProofWired === "1") return;
    root.dataset.mayaProofWired = "1";
    root.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-maya-proof-url]");
        if (!btn || !root.contains(btn)) return;
        e.preventDefault();
        const url = btn.getAttribute("data-maya-proof-url") || "";
        const name = btn.getAttribute("data-maya-proof-name") || "proof";
        if (url) openDocumentForView(url, name);
    });
}
