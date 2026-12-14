import { auth, db } from "./firebase.js";
import { onAuthStateChanged } from "firebase/auth";
import {
    collection,
    getDocs,
    limit,
    query,
    where,
} from "firebase/firestore";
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
    CAMPAIGN_STATUS,
    campaignAcceptsGoods,
    campaignAcceptsMoney,
    campaignDisplayStatus,
    campaignProgressPercent,
    campaignStatusLabel,
    donationModeLabel,
    escapeHtml,
    formatCentavos,
    formatInKindSummary,
    inKindProgressPercent,
    isCampaignHistoryItem,
    isMayaWalletVerified,
    resolveDonationMode,
} from "./donation-shared.js";
import {
    ORG_CACHE_KEYS,
    readOrgCache,
    writeOrgCache,
    invalidateOrgCache,
    tableHtmlForCache,
    campaignDetailCacheKey,
} from "./org-data-cache.js";
import {
    parseSortableDateMs,
    compareDateMs,
    wireDateSortHeader,
} from "./table-date-sort.js";
import {
    wireOrgTableRowClick,
    createOrgTablePagination,
} from "./org-table-behavior.js";
import {
    loadOrgMayaAccount,
    mayaWalletCardHtml,
    wireMayaLinkModal,
} from "./donation-receiving-account.js";
import { orgAlert } from "./org-dialog.js";

let orgId = null;
let orgName = "";
let allCampaigns = [];
let filteredDonationCampaigns = [];
let campaignFilter = "all";
let primaryShareCampaignId = "";
/** @type {'asc'|'desc'} */
let donationDateSortDir = "asc";
let donationsPagination = null;
/** @type {object|null} */
let mayaAccount = null;
let mayaLinkApi = null;
let canCreateCampaigns = false;

function formatDisplayDate(iso) {
    const raw = String(iso || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw || "—";
    const date = new Date(`${raw}T12:00:00`);
    if (Number.isNaN(date.getTime())) return raw;
    return date.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
    });
}

function campaignDurationLabel(startDate, endDate) {
    if (!startDate || !endDate) return "—";
    const start = new Date(`${startDate}T12:00:00`);
    const end = new Date(`${endDate}T12:00:00`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return "—";
    const days = Math.max(1, Math.round((end - start) / 86400000) + 1);
    return days === 1 ? "1 day" : `${days} days`;
}

function campaignPublicUrl(campaignId) {
    return `${window.location.origin}/donation/campaigns/${encodeURIComponent(campaignId)}`;
}

async function copyText(text) {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        const input = document.createElement("textarea");
        input.value = text;
        document.body.appendChild(input);
        input.select();
        const ok = document.execCommand("copy");
        input.remove();
        return ok;
    }
}

function filteredCampaigns() {
    // Past / closed / rejected campaigns live on Campaign History instead.
    let list = allCampaigns.filter((c) => !isCampaignHistoryItem(c));
    if (campaignFilter === "published") {
        list = list.filter((c) => c.status === CAMPAIGN_STATUS.PUBLISHED);
    } else if (campaignFilter === "drafts") {
        list = list.filter(
            (c) =>
                c.status === CAMPAIGN_STATUS.DRAFT ||
                c.status === CAMPAIGN_STATUS.PENDING
        );
    }
    const term = (
        document.getElementById("donationCampaignSearch")?.value || ""
    )
        .trim()
        .toLowerCase();
    if (term) {
        list = list.filter((c) => {
            const haystack = [c.title, c.category, c.status, resolveDonationMode(c)]
                .join(" ")
                .toLowerCase();
            return haystack.includes(term);
        });
    }
    return list.sort((a, b) =>
        compareDateMs(
            parseSortableDateMs(a.startDate || a.endDate),
            parseSortableDateMs(b.startDate || b.endDate),
            donationDateSortDir
        )
    );
}

function closeAllMenus() {
    document.querySelectorAll(".more-menu.is-open").forEach((menu) => {
        menu.classList.remove("is-open");
    });
}

function campaignsBodyAlreadyPainted(tbody = document.getElementById("campaignsTableBody")) {
    const html = tbody?.innerHTML || "";
    const normalized = html.toLowerCase();
    if (!html.trim()) return false;
    return !(normalized.includes("empty-state") && normalized.includes("loading"));
}

function seedCampaignDetailCaches(campaigns = allCampaigns) {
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

function persistCampaignTableHtml() {
    if (!orgId || campaignFilter !== "all") return;
    const tbody = document.getElementById("campaignsTableBody");
    const tableHtml = tableHtmlForCache(tbody?.innerHTML || "");
    if (!tableHtml) return;
    const existing = readOrgCache(orgId, ORG_CACHE_KEYS.DONATIONS)?.payload || {};
    writeOrgCache(orgId, ORG_CACHE_KEYS.DONATIONS, {
        ...existing,
        campaigns: allCampaigns,
        tableHtml,
    });
    seedCampaignDetailCaches(allCampaigns);
}

function ensureDonationsPagination() {
    if (donationsPagination) return donationsPagination;
    donationsPagination = createOrgTablePagination({
        getItems: () => filteredDonationCampaigns,
        renderPage: (pageItems) => paintDonationCampaignPage(pageItems),
        pageSizeSelectId: "donationsPageSize",
        prevBtnId: "donationsPrevPage",
        nextBtnId: "donationsNextPage",
        pageInfoId: "donationsPageInfo",
        countTextId: "donationsCountText",
        noun: "campaigns",
        initialPageSize: 10,
    });
    return donationsPagination;
}

function paintDonationCampaignPage(campaigns) {
    const tbody = document.getElementById("campaignsTableBody");
    const shareCta = document.getElementById("shareCta");
    if (!tbody) return;

    if (!campaigns.length) {
        tbody.innerHTML =
            '<tr><td colspan="5" class="empty-state">No campaigns in this view yet. Create your first campaign.</td></tr>';
        if (shareCta) shareCta.classList.remove("is-visible");
        persistCampaignTableHtml();
        return;
    }

    tbody.innerHTML = campaigns
        .map((c) => {
            const acceptsMoney = campaignAcceptsMoney(c);
            const acceptsGoods = campaignAcceptsGoods(c);
            const moneyProgress = campaignProgressPercent(
                c.raisedAmountCentavos,
                c.targetAmountCentavos
            );
            const goodsProgress = inKindProgressPercent(c.inKindItems);
            const progress = acceptsMoney
                ? acceptsGoods
                    ? Math.round((moneyProgress + goodsProgress) / 2)
                    : moneyProgress
                : goodsProgress;
            const amountsLabel = acceptsMoney
                ? acceptsGoods
                    ? `${formatCentavos(c.raisedAmountCentavos)} of ${formatCentavos(c.targetAmountCentavos)} · ${formatInKindSummary(c.inKindItems)}`
                    : `${formatCentavos(c.raisedAmountCentavos)} of ${formatCentavos(c.targetAmountCentavos)}`
                : formatInKindSummary(c.inKindItems);
            const displayStatus = campaignDisplayStatus(c);
            const canEdit =
                c.status === CAMPAIGN_STATUS.DRAFT ||
                c.status === CAMPAIGN_STATUS.REJECTED;
            return `
        <tr data-campaign-id="${escapeHtml(c.id)}">
          <td>
            <p class="campaign-title">${escapeHtml(c.title || "Untitled")}</p>
            ${
                c.category
                    ? `<span class="category-chip">${escapeHtml(c.category)}</span>`
                    : ""
            }
            <!-- <div class="date-sub" style="margin-top:0.25rem">${escapeHtml(donationModeLabel(resolveDonationMode(c)))}</div> -->
          </td>
          <td><span class="status-pill status-${escapeHtml(displayStatus)}">${escapeHtml(campaignStatusLabel(displayStatus))}</span></td>
          <td>
            <div class="progress-amounts">${escapeHtml(amountsLabel)}</div>
            <div class="progress-line">
              <div class="progress-bar"><span style="width:${progress}%"></span></div>
              <span class="progress-pct">${progress}%</span>
            </div>
          </td>
          <td>
            <div class="date-main">${escapeHtml(formatDisplayDate(c.startDate))}</div>
            <div class="date-sub">${escapeHtml(campaignDurationLabel(c.startDate, c.endDate))}</div>
          </td>
          <td>
            <div class="row-actions">
              <a class="btn btn-sm btn-outline-info" href="/donation/campaigns/${encodeURIComponent(c.id)}" title="View campaign">View</a>
              <button type="button" class="btn-icon" data-more-toggle="${escapeHtml(c.id)}" aria-label="More actions">
                <i class="bi bi-three-dots"></i>
              </button>
              <div class="more-menu" data-more-menu="${escapeHtml(c.id)}">
                ${
                    canEdit
                        ? `<a href="/donation/campaigns/${encodeURIComponent(c.id)}/edit">Edit</a>`
                        : ""
                }
                <button type="button" data-copy-link="${escapeHtml(c.id)}">Copy link</button>
              </div>
            </div>
          </td>
        </tr>`;
        })
        .join("");

    syncShareCampaign(filteredDonationCampaigns, shareCta);
    persistCampaignTableHtml();
}

function renderCampaignRows({ keepPage = false } = {}) {
    filteredDonationCampaigns = filteredCampaigns();
    ensureDonationsPagination().paint({ keepPage });
}

function syncShareCampaign(campaigns = filteredCampaigns(), shareCta = document.getElementById("shareCta")) {
    const publishedZeroRaised = allCampaigns.find(
        (c) =>
            c.status === CAMPAIGN_STATUS.PUBLISHED &&
            !(Number(c.raisedAmountCentavos) > 0)
    );
    primaryShareCampaignId = publishedZeroRaised?.id || campaigns[0]?.id || "";
    if (shareCta) {
        shareCta.classList.toggle("is-visible", Boolean(publishedZeroRaised));
    }
}

function updateStats(campaigns, monthRaised, donors) {
    let raised = 0;
    let published = 0;
    let active = 0;
    for (const c of campaigns) {
        raised += Number(c.raisedAmountCentavos) || 0;
        if (c.status === CAMPAIGN_STATUS.PUBLISHED && !isCampaignHistoryItem(c)) {
            published += 1;
            active += 1;
        }
    }

    const monthName = new Date().toLocaleDateString("en-US", {
        month: "long",
        year: "numeric",
    });

    const totalEl = document.getElementById("totalDonations");
    const monthEl = document.getElementById("thisMonth");
    const donorsEl = document.getElementById("donorsCount");
    const activeEl = document.getElementById("activeCampaigns");
    const monthHint = document.getElementById("monthHint");
    const donorsHint = document.getElementById("donorsHint");
    const activeHint = document.getElementById("activeHint");

    if (totalEl) totalEl.textContent = formatCentavos(raised);
    if (monthEl) monthEl.textContent = formatCentavos(monthRaised);
    if (monthHint) monthHint.textContent = monthName;
    if (donorsEl) donorsEl.textContent = String(donors);
    if (donorsHint) {
        donorsHint.textContent = donors > 0 ? "Unique paid donors" : "No donations yet";
    }
    if (activeEl) activeEl.textContent = String(active);
    if (activeHint) {
        activeHint.textContent = `${published} published`;
    }
}

function applyDonationsPayload(payload) {
    allCampaigns = Array.isArray(payload?.campaigns) ? payload.campaigns : [];
    updateStats(
        allCampaigns,
        Number(payload?.monthRaised) || 0,
        Number(payload?.donors) || 0
    );
    renderCampaignRows({ keepPage: campaignsBodyAlreadyPainted() });
}

async function loadCampaigns({ force = false } = {}) {
    const cached = !force ? readOrgCache(orgId, ORG_CACHE_KEYS.DONATIONS) : null;
    if (cached?.payload) {
        applyDonationsPayload(cached.payload);
    }

    let snap;
    try {
        snap = await getDocs(
            query(collection(db, "donation_campaigns"), where("orgId", "==", orgId))
        );
    } catch (error) {
        console.error("[ERROR] loadCampaigns:", error);
        if (cached?.payload) return;
        throw error;
    }
    allCampaigns = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    allCampaigns.sort((a, b) =>
        String(b.updatedAt?.toDate?.() || b.updatedAt || "").localeCompare(
            String(a.updatedAt?.toDate?.() || a.updatedAt || "")
        )
    );

    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);
    let monthRaised = 0;
    let donors = allCampaigns.reduce(
        (sum, c) => sum + (Number(c.donorCount) || 0),
        0
    );

    // Prefer campaign aggregates; only sample recent paid donations when needed.
    const needsDonationScan = allCampaigns.some(
        (c) => Number(c.raisedAmountCentavos) > 0 || Number(c.donorCount) > 0
    );
    if (needsDonationScan) {
        try {
            const donationsSnap = await getDocs(
                query(
                    collection(db, "donations"),
                    where("orgId", "==", orgId),
                    where("status", "==", "paid"),
                    limit(200)
                )
            );
            const donorIds = new Set();
            donationsSnap.forEach((d) => {
                const data = d.data() || {};
                const paidAt =
                    data.paidAt?.toDate?.() ||
                    (data.paidAt ? new Date(data.paidAt) : null);
                if (paidAt && paidAt >= monthStart) {
                    monthRaised += Number(data.amountCentavos) || 0;
                }
                const donorName = String(
                    data.volunteerName || data.donorName || data.name || ""
                ).trim();
                const donorEmail = String(
                    data.volunteerEmail || data.donorEmail || data.email || ""
                ).trim();
                const isAnon =
                    data.anonymous === true ||
                    donorName.toLowerCase() === "anonymous" ||
                    (!donorName && !donorEmail);
                if (isAnon) donorIds.add(`anon:${d.id}`);
                else if (data.volunteerId) donorIds.add(data.volunteerId);
                else if (data.volunteerEmail) donorIds.add(data.volunteerEmail);
            });
            if (donorIds.size) donors = donorIds.size;
        } catch (error) {
            console.warn("Could not load donation totals", error);
        }
    }

    const payload = { campaigns: allCampaigns, monthRaised, donors };
    writeOrgCache(orgId, ORG_CACHE_KEYS.DONATIONS, payload);
    seedCampaignDetailCaches(allCampaigns);
    applyDonationsPayload(payload);
}

function syncCreateCampaignButton() {
    const btn = document.getElementById("createCampaignBtn");
    if (!btn) return;
    const walletOk = isMayaWalletVerified(mayaAccount);
    const allowed = canCreateCampaigns && walletOk;
    btn.classList.toggle("is-disabled", !allowed);
    btn.setAttribute("aria-disabled", allowed ? "false" : "true");
    btn.style.display = canCreateCampaigns ? "" : "none";
}

function renderMayaWalletCard() {
    const host = document.getElementById("mayaWalletCardHost");
    if (!host) return;
    host.innerHTML = mayaWalletCardHtml(mayaAccount, { canLink: true });
    const openWalletModal = () => mayaLinkApi?.open(mayaAccount);
    document
        .getElementById("linkMayaWalletBtn")
        ?.addEventListener("click", openWalletModal);
    document
        .getElementById("manageMayaWalletBtn")
        ?.addEventListener("click", openWalletModal);
    syncCreateCampaignButton();
}

async function refreshMayaWallet() {
    if (!orgId) return;
    mayaAccount = await loadOrgMayaAccount(orgId);
    writeOrgCache(orgId, ORG_CACHE_KEYS.MAYA_WALLET, mayaAccount || { empty: true });
    renderMayaWalletCard();
}

function wireUi() {
    ensureDonationsPagination();
    wireOrgTableRowClick("#campaignsTableBody");

    wireDateSortHeader(document.getElementById("donationDateSortHeader"), {
        getDir: () => donationDateSortDir,
        setDir: (d) => {
            donationDateSortDir = d === "desc" ? "desc" : "asc";
        },
        onSort: () => renderCampaignRows({ keepPage: true }),
    });

    document
        .getElementById("donationCampaignSearch")
        ?.addEventListener("input", () => renderCampaignRows());

    document.querySelectorAll("[data-campaign-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
            campaignFilter = btn.getAttribute("data-campaign-filter") || "all";
            document.querySelectorAll("[data-campaign-filter]").forEach((el) => {
                el.classList.toggle(
                    "active",
                    el.getAttribute("data-campaign-filter") === campaignFilter
                );
            });
            renderCampaignRows();
        });
    });

    const createBtn = document.getElementById("createCampaignBtn");
    createBtn?.addEventListener("click", async (event) => {
        if (isMayaWalletVerified(mayaAccount) && canCreateCampaigns) return;
        event.preventDefault();
        await orgAlert(
            !canCreateCampaigns
                ? "You do not have permission to create campaigns."
                : "Link and verify your Maya wallet before creating a campaign.",
            { title: "Create campaign locked" }
        );
    });

    document.getElementById("campaignsTableBody")?.addEventListener("click", async (event) => {
        const copyBtn = event.target.closest("[data-copy-link]");
        if (copyBtn) {
            const id = copyBtn.getAttribute("data-copy-link");
            const ok = await copyText(campaignPublicUrl(id));
            copyBtn.textContent = ok ? "Copied!" : "Copy failed";
            setTimeout(() => {
                copyBtn.innerHTML = '<i class="bi bi-link-45deg"></i> Copy link';
            }, 1200);
            return;
        }

        const moreBtn = event.target.closest("[data-more-toggle]");
        if (moreBtn) {
            const id = moreBtn.getAttribute("data-more-toggle");
            const menu = document.querySelector(`[data-more-menu="${id}"]`);
            const wasOpen = menu?.classList.contains("is-open");
            closeAllMenus();
            if (menu && !wasOpen) menu.classList.add("is-open");
        }
    });

    document.addEventListener("click", (event) => {
        if (!event.target.closest(".row-actions")) closeAllMenus();
    });

    document
        .getElementById("copyPrimaryCampaignLink")
        ?.addEventListener("click", async () => {
            if (!primaryShareCampaignId) return;
            const btn = document.getElementById("copyPrimaryCampaignLink");
            const ok = await copyText(campaignPublicUrl(primaryShareCampaignId));
            if (btn) {
                const prev = btn.innerHTML;
                btn.innerHTML = ok
                    ? '<i class="bi bi-check-lg"></i> Link copied'
                    : "Copy failed";
                setTimeout(() => {
                    btn.innerHTML = prev;
                }, 1400);
            }
        });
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
    canCreateCampaigns = sessionCan(access.session, "donations", "create");
    orgName = await fetchOrganizationDisplayName(orgId, "");
    wireUi();
    mayaLinkApi = wireMayaLinkModal({
        orgId,
        orgName,
        submittedBy: access.user?.email || auth.currentUser?.email || "",
        getExistingAccount: async () => mayaAccount,
        onSubmitted: async () => {
            invalidateOrgCache(orgId, ORG_CACHE_KEYS.MAYA_WALLET);
            await refreshMayaWallet();
        },
    });
    const cachedWallet = readOrgCache(orgId, ORG_CACHE_KEYS.MAYA_WALLET)?.payload;
    if (cachedWallet && !cachedWallet.empty) {
        mayaAccount = cachedWallet;
        renderMayaWalletCard();
    } else {
        renderMayaWalletCard();
    }
    await refreshMayaWallet();
    await loadCampaigns();
});
