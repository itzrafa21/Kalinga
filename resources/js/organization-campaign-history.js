import { auth, db } from "./firebase.js";
import { onAuthStateChanged } from "firebase/auth";
import { collection, getDocs, query, where } from "firebase/firestore";
import { assertOrgVerified } from "./org-verification.js";
import {
    blockPageContent,
    requireOrgPageAccess,
    sessionCan,
} from "./org-session.js";
import {
    CAMPAIGN_STATUS,
    campaignAcceptsGoods,
    campaignAcceptsMoney,
    campaignDateKey,
    campaignDisplayStatus,
    campaignStatusLabel,
    donationModeLabel,
    escapeHtml,
    formatCentavos,
    formatDisplayDate,
    formatInKindSummary,
    isCampaignEndDatePassed,
    isCampaignHistoryItem,
    resolveDonationMode,
} from "./donation-shared.js";
import {
    compareDateMs,
    parseSortableDateMs,
    wireDateSortHeader,
} from "./table-date-sort.js";
import {
    ORG_CACHE_KEYS,
    readOrgCache,
    writeOrgCache,
    tableHtmlForCache,
    campaignDetailCacheKey,
} from "./org-data-cache.js";
import {
    wireOrgTableRowClick,
    createOrgTablePagination,
} from "./org-table-behavior.js";

let orgId = null;
let historyCampaigns = [];
let filteredHistoryCampaigns = [];
let historyCreatedSortDir = "asc";
let historyDateSortDir = "desc";
let historySortField = "date";
let campaignHistoryPagination = null;

function statusPillInfo(c) {
    const status = campaignDisplayStatus(c);
    if (status === CAMPAIGN_STATUS.DEACTIVATED) {
        return { cls: "mission-status--deactivated", label: "Deactivated" };
    }
    if (status === CAMPAIGN_STATUS.REJECTED) {
        return { cls: "mission-status--rejected", label: campaignStatusLabel(status) };
    }
    if (status === CAMPAIGN_STATUS.CLOSED) {
        return { cls: "mission-status--closed", label: campaignStatusLabel(status) };
    }
    if (isCampaignEndDatePassed(c)) {
        return { cls: "mission-status--ended", label: "Ended" };
    }
    return { cls: "mission-status--default", label: campaignStatusLabel(status) };
}

function historyBodyAlreadyPainted(tbody = document.getElementById("campaignHistoryTableBody")) {
    const html = (tbody?.innerHTML || "").toLowerCase();
    if (!html.trim()) return false;
    return !html.includes("missions-loading") && !html.includes("loading campaign history");
}

function seedCampaignDetailCaches(campaigns = historyCampaigns) {
    if (!orgId || !Array.isArray(campaigns)) return;
    for (const c of campaigns) {
        const campaignId = c?.id;
        if (!campaignId) continue;
        const key = campaignDetailCacheKey(campaignId);
        const existing = readOrgCache(orgId, key)?.payload || {};
        const hasReadyDetails =
            existing.ready === true && Boolean(existing.campaign);
        writeOrgCache(orgId, key, {
            campaignId,
            campaign: hasReadyDetails
                ? existing.campaign
                : { ...(existing.campaign || {}), ...c, id: campaignId },
            ready: hasReadyDetails,
        });
    }
}

function persistCampaignHistoryTableHtml() {
    const query = (document.getElementById("campaignHistorySearch")?.value || "").trim();
    if (!orgId || query || historySortField !== "date" || historyDateSortDir !== "desc") return;
    const tbody = document.getElementById("campaignHistoryTableBody");
    const tableHtml = tableHtmlForCache(tbody?.innerHTML || "");
    if (!tableHtml) return;
    const existing = readOrgCache(orgId, ORG_CACHE_KEYS.CAMPAIGN_HISTORY)?.payload || {};
    writeOrgCache(orgId, ORG_CACHE_KEYS.CAMPAIGN_HISTORY, {
        ...existing,
        campaigns: historyCampaigns,
        tableHtml,
    });
    seedCampaignDetailCaches(historyCampaigns);
}

function ensureCampaignHistoryPagination() {
    if (campaignHistoryPagination) return campaignHistoryPagination;
    campaignHistoryPagination = createOrgTablePagination({
        getItems: () => filteredHistoryCampaigns,
        renderPage: (pageItems) => paintCampaignHistoryPage(pageItems),
        pageSizeSelectId: "campaignHistoryPageSize",
        prevBtnId: "campaignHistoryPrevPage",
        nextBtnId: "campaignHistoryNextPage",
        pageInfoId: "campaignHistoryPageInfo",
        countTextId: "campaignHistoryCountText",
        noun: "campaigns",
        initialPageSize: 10,
    });
    return campaignHistoryPagination;
}

function paintCampaignHistoryPage(list) {
    const tbody = document.getElementById("campaignHistoryTableBody");
    if (!tbody) return;
    if (!list.length) {
        tbody.innerHTML = `
          <tr>
            <td colspan="7">
              <div class="missions-empty">
                <i class="bi bi-clock-history"></i>
                <h4>No past campaigns found</h4>
                <p>Deactivated, closed, rejected, and ended campaigns will appear here.</p>
              </div>
            </td>
          </tr>`;
        persistCampaignHistoryTableHtml();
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
            const startLabel = formatDisplayDate(campaignDateKey(c.startDate) || c.startDate);
            const endLabel = formatDisplayDate(campaignDateKey(c.endDate) || c.endDate);
            const createdLabel = formatDisplayDate(
                campaignDateKey(c.createdAt || c.submittedAt || c.publishedAt) ||
                    c.createdAt ||
                    c.submittedAt ||
                    c.publishedAt
            );
            const modeLabel = donationModeLabel(resolveDonationMode(c));

            return `
              <tr>
                <td class="col-created">
                  <div class="campaign-date-main">${escapeHtml(createdLabel)}</div>
                </td>
                <td class="col-dates">
                  <div class="campaign-date-main">${escapeHtml(startLabel)}</div>
                  <div class="campaign-date-sub">to ${escapeHtml(endLabel)}</div>
                </td>
                <td class="col-campaign">
                  <a class="campaign-name-link" href="/donation/campaigns/${encodeURIComponent(c.id)}">${escapeHtml(c.title || "Untitled")}</a>
                  <div class="campaign-sub">${escapeHtml(c.category || "General")}</div>
                </td>
                <td>
                  <span class="campaign-tag">${escapeHtml(modeLabel)}</span>
                </td>
                <td class="col-progress">
                  <div class="campaign-progress">${escapeHtml(summary)}</div>
                </td>
                <td class="col-status">
                  <span class="mission-status ${pill.cls}">${escapeHtml(pill.label)}</span>
                </td>
                <td class="col-actions">
                  <a class="btn btn-sm btn-outline-info" href="/donation/campaigns/${encodeURIComponent(c.id)}" title="View campaign">View</a>
                </td>
              </tr>
            `;
        })
        .join("");
    persistCampaignHistoryTableHtml();
}

function renderHistory(list, { keepPage = false } = {}) {
    filteredHistoryCampaigns = Array.isArray(list) ? list : [];
    ensureCampaignHistoryPagination().paint({ keepPage });
}

function campaignCreatedAtMs(c) {
    return parseSortableDateMs(
        c.createdAt || c.submittedAt || c.publishedAt || campaignDateKey(c.createdAt)
    );
}

function campaignEndDateMs(c) {
    return parseSortableDateMs(campaignDateKey(c.endDate) || c.endDate || c.startDate);
}

function sortHistoryList(list) {
    const sorted = [...list];
    if (historySortField === "created") {
        sorted.sort((a, b) =>
            compareDateMs(campaignCreatedAtMs(a), campaignCreatedAtMs(b), historyCreatedSortDir)
        );
        return sorted;
    }
    sorted.sort((a, b) =>
        compareDateMs(campaignEndDateMs(a), campaignEndDateMs(b), historyDateSortDir)
    );
    return sorted;
}

function applySearch({ keepPage = false } = {}) {
    const q = (document.getElementById("campaignHistorySearch")?.value || "")
        .trim()
        .toLowerCase();
    let list = historyCampaigns;
    if (q) {
        list = historyCampaigns.filter((c) => {
            const title = String(c.title || "").toLowerCase();
            const category = String(c.category || "").toLowerCase();
            return title.includes(q) || category.includes(q);
        });
    }
    renderHistory(sortHistoryList(list), { keepPage });
}

function initHistoryDateSort() {
    wireDateSortHeader(document.getElementById("campaignHistoryCreatedSortHeader"), {
        getDir: () => historyCreatedSortDir,
        setDir: (d) => {
            historyCreatedSortDir = d === "desc" ? "desc" : "asc";
            historySortField = "created";
        },
        onSort: () => applySearch({ keepPage: true }),
    });
    wireDateSortHeader(document.getElementById("campaignHistoryDateSortHeader"), {
        getDir: () => historyDateSortDir,
        setDir: (d) => {
            historyDateSortDir = d === "desc" ? "desc" : "asc";
            historySortField = "date";
        },
        onSort: () => applySearch({ keepPage: true }),
    });
}

async function loadCampaignHistory() {
    const tbody = document.getElementById("campaignHistoryTableBody");
    if (!orgId) {
        if (tbody) {
            tbody.innerHTML = `
              <tr>
                <td colspan="7">
                  <div class="missions-error">Could not resolve organization.</div>
                </td>
              </tr>`;
        }
        return;
    }
    const cached = readOrgCache(orgId, ORG_CACHE_KEYS.CAMPAIGN_HISTORY);
    const hadCache = Array.isArray(cached?.payload?.campaigns);
    if (hadCache) {
        historyCampaigns = cached.payload.campaigns;
        applySearch({ keepPage: historyBodyAlreadyPainted() });
    }
    try {
        const snap = await getDocs(
            query(collection(db, "donation_campaigns"), where("orgId", "==", orgId))
        );
        const all = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        historyCampaigns = all.filter(isCampaignHistoryItem);
        writeOrgCache(orgId, ORG_CACHE_KEYS.CAMPAIGN_HISTORY, {
            campaigns: historyCampaigns,
        });
        seedCampaignDetailCaches(historyCampaigns);
        console.log(
            "[INFO] Campaign history:",
            historyCampaigns.length,
            "of",
            all.length,
            "campaigns"
        );
        applySearch();
    } catch (err) {
        console.error("[ERROR] loadCampaignHistory:", err);
        if (hadCache) return;
        if (tbody) {
            tbody.innerHTML = `
              <tr>
                <td colspan="7">
                  <div class="missions-error">Failed to load campaign history.</div>
                </td>
              </tr>`;
        }
    }
}

document
    .getElementById("campaignHistorySearch")
    ?.addEventListener("input", () => applySearch());

initHistoryDateSort();
ensureCampaignHistoryPagination();
wireOrgTableRowClick("#campaignHistoryTableBody");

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
    await loadCampaignHistory();
});
