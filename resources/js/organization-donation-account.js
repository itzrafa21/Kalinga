import { auth } from "./firebase.js";
import { onAuthStateChanged } from "firebase/auth";
import {
    assertOrgVerified,
    fetchOrganizationDisplayName,
} from "./org-verification.js";
import {
    blockPageContent,
    requireOrgPageAccess,
    sessionCan,
} from "./org-session.js";
import {
    escapeHtml,
    maskMayaMobile,
    walletStatusLabel,
} from "./donation-shared.js";
import {
    ORG_CACHE_KEYS,
    invalidateOrgCache,
    readOrgCache,
    writeOrgCache,
} from "./org-data-cache.js";
import {
    loadOrgMayaAccount,
    mayaWalletCardHtml,
    wireMayaLinkModal,
    wireMayaProofView,
} from "./donation-receiving-account.js";

let orgId = null;
let orgName = "";
/** @type {object|null} */
let mayaAccount = null;
let mayaLinkApi = null;

function detailHtml(account) {
    if (!account?.mobileNumber && !account?.accountHolderName) {
        return "";
    }
    const proof = account.proof || {};
    const proofBtn = proof.url
        ? `<button type="button" class="maya-proof-link" data-maya-proof-url="${escapeHtml(proof.url)}" data-maya-proof-name="${escapeHtml(proof.name || "proof")}">
            <i class="bi bi-file-earmark"></i> ${escapeHtml(proof.name || "View proof")}
           </button>`
        : "—";
    return `
      <section class="maya-account-detail">
        <h2>Submission details</h2>
        <div class="maya-account-grid">
          <div class="maya-account-field">
            <label>Account holder</label>
            <div>${escapeHtml(account.accountHolderName || "—")}</div>
          </div>
          <div class="maya-account-field">
            <label>Maya wallet</label>
            <div>${escapeHtml(maskMayaMobile(account.mobileNumber))}</div>
          </div>
          <div class="maya-account-field">
            <label>Status</label>
            <div>${escapeHtml(walletStatusLabel(account.verificationStatus))}</div>
          </div>
          <div class="maya-account-field">
            <label>Proof</label>
            <div>${proofBtn}</div>
          </div>
        </div>
      </section>`;
}

function render() {
    const cardHost = document.getElementById("mayaWalletCardHost");
    const detailHost = document.getElementById("mayaAccountDetailHost");
    if (cardHost) {
        cardHost.innerHTML = mayaWalletCardHtml(mayaAccount, { canLink: true });
        const openWalletModal = () => mayaLinkApi?.open(mayaAccount);
        document
            .getElementById("linkMayaWalletBtn")
            ?.addEventListener("click", openWalletModal);
        document
            .getElementById("manageMayaWalletBtn")
            ?.addEventListener("click", openWalletModal);
    }
    if (detailHost) {
        detailHost.innerHTML = detailHtml(mayaAccount);
        wireMayaProofView(detailHost);
    }
}

async function refresh() {
    mayaAccount = await loadOrgMayaAccount(orgId);
    writeOrgCache(orgId, ORG_CACHE_KEYS.MAYA_WALLET, mayaAccount || { empty: true });
    render();
}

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
    orgName = await fetchOrganizationDisplayName(orgId, "");
    mayaLinkApi = wireMayaLinkModal({
        orgId,
        orgName,
        submittedBy: access.user?.email || user.email || "",
        getExistingAccount: async () => mayaAccount,
        onSubmitted: async () => {
            invalidateOrgCache(orgId, ORG_CACHE_KEYS.MAYA_WALLET);
            await refresh();
        },
    });
    const cached = readOrgCache(orgId, ORG_CACHE_KEYS.MAYA_WALLET)?.payload;
    if (cached && !cached.empty) {
        mayaAccount = cached;
        render();
    } else {
        render();
    }
    await refresh();
});
