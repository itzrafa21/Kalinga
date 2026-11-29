import { auth, db } from "./firebase.js";
import { onAuthStateChanged } from "firebase/auth";
import { collection, getDocs, query, where } from "firebase/firestore";
import { assertOrgVerified } from "./org-verification.js";
import { requireOrgPageAccess } from "./org-session.js";
import {
    CAMPAIGN_STATUS,
    campaignAcceptsGoods,
    campaignAcceptsMoney,
    campaignStatusLabel,
    donationModeLabel,
    escapeHtml,
    formatCentavos,
    formatDisplayDate,
    formatInKindSummary,
    resolveDonationMode,
} from "./donation-shared.js";

let orgId = null;
let historyCampaigns = [];

function isPastCampaign(c) {
    const status = String(c.status || "").toLowerCase();
    if (status === CAMPAIGN_STATUS.CLOSED || status === CAMPAIGN_STATUS.REJECTED) {
        return true;
    }
    if (c.endDate) {
        const end = new Date(`${c.endDate}T23:59:59`);
        if (!Number.isNaN(end.getTime()) && end < new Date()) {
            return true;
        }
    }
    return false;
}

function statusPillInfo(c) {
    const status = String(c.status || "").toLowerCase();
    if (status === CAMPAIGN_STATUS.REJECTED) {
        return { cls: "rejected", label: campaignStatusLabel(status) };
    }
    if (status === CAMPAIGN_STATUS.CLOSED) {
        return { cls: "closed", label: campaignStatusLabel(status) };
    }
    return { cls: "ended", label: "Ended" };
}

function renderHistory(list) {
    const tbody = document.getElementById("campaignHistoryTableBody");
    if (!tbody) return;
    if (!list.length) {
        tbody.innerHTML =
            '<tr><td colspan="5" class="empty-state">No past campaigns found.</td></tr>';
        return;
    }

    tbody.innerHTML = list
        .map((c) => {
            const pill = statusPillInfo(c);
            const acceptsMoney = campaignAcceptsMoney(c);
            const acceptsGoods = campaignAcceptsGoods(c);
            const raisedText = acceptsMoney
                ? `${formatCentavos(c.raisedAmountCentavos)} of ${formatCentavos(c.targetAmountCentavos)}`
                : "";
            const goodsText = acceptsGoods
                ? formatInKindSummary(c.inKindItems)
                : "";
            const summary = [raisedText, goodsText].filter(Boolean).join(" · ") || "—";

            return `
              <tr>
                <td>
                  <div class="history-title">${escapeHtml(c.title || "Untitled")}</div>
                  <div class="history-sub">${escapeHtml(c.category || "General")} · ${escapeHtml(donationModeLabel(resolveDonationMode(c)))}</div>
                </td>
                <td><span class="status-pill ${pill.cls}">${escapeHtml(pill.label)}</span></td>
                <td>${escapeHtml(summary)}</td>
                <td style="white-space: nowrap;">${escapeHtml(formatDisplayDate(c.startDate))} → ${escapeHtml(formatDisplayDate(c.endDate))}</td>
                <td>
                  <a class="btn-view" href="/donation/campaigns/${encodeURIComponent(c.id)}">View</a>
                </td>
              </tr>
            `;
        })
        .join("");
}

function applySearch() {
    const q = (document.getElementById("campaignHistorySearch")?.value || "")
        .trim()
        .toLowerCase();
    if (!q) {
        renderHistory(historyCampaigns);
        return;
    }
    const filtered = historyCampaigns.filter((c) => {
        const title = String(c.title || "").toLowerCase();
        const category = String(c.category || "").toLowerCase();
        return title.includes(q) || category.includes(q);
    });
    renderHistory(filtered);
}

async function loadCampaignHistory() {
    const tbody = document.getElementById("campaignHistoryTableBody");
    if (tbody) {
        tbody.innerHTML =
            '<tr><td colspan="5" class="empty-state">Loading campaign history…</td></tr>';
    }
    try {
        const snap = await getDocs(
            query(collection(db, "donation_campaigns"), where("orgId", "==", orgId))
        );
        const all = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        historyCampaigns = all
            .filter(isPastCampaign)
            .sort((a, b) => String(b.endDate || "").localeCompare(String(a.endDate || "")));
        applySearch();
    } catch (err) {
        console.error("[ERROR] loadCampaignHistory:", err);
        if (tbody) {
            tbody.innerHTML =
                '<tr><td colspan="5" class="empty-state">Failed to load campaign history.</td></tr>';
        }
    }
}

document
    .getElementById("campaignHistorySearch")
    ?.addEventListener("input", applySearch);

onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.href = "/organization/login";
        return;
    }
    if (!(await assertOrgVerified(user))) return;
    const actor = await requireOrgPageAccess(user, "donation", "view");
    if (!actor) return;
    orgId = actor.orgId;
    await loadCampaignHistory();
});
