import { auth } from "./firebase.js";
import { onAuthStateChanged } from "firebase/auth";
import { assertOrgVerified } from "./org-verification.js";
import {
    blockPageContent,
    requireOrgPageAccess,
    sessionCan,
} from "./org-session.js";
import {
    createSettlement,
    formatPeso,
    getCampaignBalances,
} from "./services/settlementService.js";
import {
    balanceSummaryHtml,
    escapeHtml,
    showToast,
} from "./settlement-ui.js";

let orgId = "";
let orgName = "";
/** @type {Array<any>} */
let campaigns = [];

function selectedCampaign() {
    const id = document.getElementById("reqCampaign")?.value || "";
    return campaigns.find((c) => c.id === id) || null;
}

function pesosToCentavos(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return 0;
    return Math.round(n * 100);
}

function paintSummary() {
    const campaign = selectedCampaign();
    const available = campaign?.available || 0;
    const requesting = pesosToCentavos(document.getElementById("reqAmount")?.value);
    const remaining = Math.max(0, available - requesting);
    const root = document.getElementById("reqSummary");
    if (!root) return;
    root.innerHTML = `<h2>Live summary</h2>
      ${
          campaign
              ? `<p class="sub">${escapeHtml(campaign.title)} · available ${escapeHtml(formatPeso(available))}</p>`
              : `<p class="sub">Select a campaign to see available funds.</p>`
      }
      ${balanceSummaryHtml({ available, requesting, remaining })}`;
}

function setFieldError(id, message) {
    const el = document.getElementById(id);
    if (el) el.textContent = message || "";
}

function validate() {
    let ok = true;
    setFieldError("errCampaign", "");
    setFieldError("errAmount", "");
    setFieldError("errMaya", "");
    setFieldError("errAccountName", "");

    const campaign = selectedCampaign();
    if (!campaign) {
        setFieldError("errCampaign", "Select a published campaign with available funds.");
        ok = false;
    }
    const amount = pesosToCentavos(document.getElementById("reqAmount")?.value);
    if (amount <= 0) {
        setFieldError("errAmount", "Amount must be greater than ₱0.00.");
        ok = false;
    } else if (campaign && amount > campaign.available) {
        setFieldError(
            "errAmount",
            `Amount cannot exceed available ${formatPeso(campaign.available)}.`
        );
        ok = false;
    }
    if (!String(document.getElementById("reqMaya")?.value || "").trim()) {
        setFieldError("errMaya", "Maya / payout number is required.");
        ok = false;
    }
    if (!String(document.getElementById("reqAccountName")?.value || "").trim()) {
        setFieldError("errAccountName", "Account name is required.");
        ok = false;
    }
    return ok;
}

async function loadCampaigns() {
    const select = document.getElementById("reqCampaign");
    try {
        const rows = await getCampaignBalances({ orgId });
        campaigns = rows.filter((c) => c.status === "published" && c.available > 0);
        if (!select) return;
        if (!campaigns.length) {
            select.innerHTML =
                '<option value="">No published campaigns with available funds</option>';
            select.disabled = true;
            const btn = document.getElementById("reqSubmitBtn");
            if (btn) btn.disabled = true;
            paintSummary();
            return;
        }
        select.innerHTML =
            `<option value="">Select campaign…</option>` +
            campaigns
                .map(
                    (c) =>
                        `<option value="${escapeHtml(c.id)}">${escapeHtml(c.title)} — available ${escapeHtml(formatPeso(c.available))}</option>`
                )
                .join("");
        paintSummary();
    } catch (err) {
        console.error(err);
        const box = document.getElementById("requestPageError");
        if (box) {
            box.hidden = false;
            box.textContent = err?.message || "Could not load campaigns.";
        }
    }
}

function setAmountToAvailable() {
    const campaign = selectedCampaign();
    const input = document.getElementById("reqAmount");
    if (!campaign || !input) return;
    input.value = (campaign.available / 100).toFixed(2);
    paintSummary();
}

async function onSubmit(event) {
    event.preventDefault();
    if (!validate()) return;
    const btn = document.getElementById("reqSubmitBtn");
    const campaign = selectedCampaign();
    if (btn) btn.disabled = true;
    try {
        await createSettlement({
            orgId,
            orgName,
            campaignId: campaign.id,
            amountCentavos: pesosToCentavos(document.getElementById("reqAmount")?.value),
            payoutMethod: document.getElementById("reqMethod")?.value || "maya",
            mayaNumber: document.getElementById("reqMaya")?.value,
            accountName: document.getElementById("reqAccountName")?.value,
            noteToAdmin: document.getElementById("reqNote")?.value,
        });
        showToast("Settlement request submitted.");
        window.location.href = "/donation/settlements";
    } catch (err) {
        console.error(err);
        showToast(err?.message || "Could not submit request.", "error");
        if (btn) btn.disabled = false;
    }
}

document.getElementById("reqCampaign")?.addEventListener("change", () => {
    paintSummary();
    const campaign = selectedCampaign();
    const amount = document.getElementById("reqAmount");
    if (campaign && amount && !amount.value) {
        amount.value = (campaign.available / 100).toFixed(2);
        paintSummary();
    }
});
document.getElementById("reqAmount")?.addEventListener("input", paintSummary);
document.getElementById("btnFull")?.addEventListener("click", setAmountToAvailable);
document.getElementById("settlementRequestForm")?.addEventListener("submit", onSubmit);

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
    orgName = String(access.session?.orgName || access.actor?.displayName || "");
    await loadCampaigns();
});
