import { auth, db } from "./firebase.js";
import "./admin-theme.js";
import { adminAlert } from "./admin-dialog.js";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc, serverTimestamp, updateDoc } from "firebase/firestore";
import {
    CAMPAIGN_STATUS,
    campaignAcceptsGoods,
    campaignAcceptsMoney,
    campaignStatusLabel,
    donationModeLabel,
    escapeHtml,
    formatCentavos,
    normalizeInKindItems,
    resolveDonationMode,
} from "./donation-shared.js";
import {
    ADMIN_CACHE_KEYS,
    invalidateAdminCache,
    readAdminCache,
    writeAdminCache,
} from "./admin-data-cache.js";
import { setAdminLastUpdated } from "./admin-detail-meta.js";

const campaignId = document.body.dataset.campaignId || "";

function campaignDetailKey() {
    return `campaign-detail:${campaignId}`;
}

function detailBodyReady(bodyId) {
    const body = document.getElementById(bodyId);
    if (!body || body.hidden) return false;
    const html = body.innerHTML || "";
    if (!html.trim()) return false;
    if (html.toLowerCase().includes("loading campaign")) return false;
    return html.includes("camp-overview");
}

function persistCampaignDetail(record) {
    const body = document.getElementById("campaignPageBody");
    const actions = document.getElementById("campaignPageActions");
    const titleEl = document.getElementById("campaignDetailsTitle");
    const bodyHtml = body?.innerHTML || "";
    if (!bodyHtml.trim() || bodyHtml.toLowerCase().includes("loading campaign")) return;
    writeAdminCache(campaignDetailKey(), {
        bodyHtml,
        actionsHtml: actions?.innerHTML || "",
        title: titleEl?.textContent || "",
        record,
    });
}

function bindCampaignActions() {
    document.getElementById("campaignApproveBtn")?.addEventListener("click", approveCampaign);
    document.getElementById("campaignRejectBtn")?.addEventListener("click", openRejectModal);
}

function isAdminEmail(email) {
    const value = String(email || "");
    return value.includes("@admin.kalinga.com") || value.includes("admin@");
}

function setStatus(message, isError = false) {
    const el = document.getElementById("campaignPageStatus");
    const body = document.getElementById("campaignPageBody");
    const footer = document.getElementById("campaignPageFooter");
    if (body) body.hidden = true;
    if (footer) footer.hidden = true;
    if (!el) return;
    el.hidden = false;
    el.textContent = message;
    el.classList.toggle("is-error", isError);
}

function campInfoRow(label, valueHtml) {
    return `
      <div class="camp-info-row">
        <span class="camp-info-row__label">${escapeHtml(label)}</span>
        <div class="camp-info-row__value">${valueHtml}</div>
      </div>`;
}

function parseCampaignDate(value) {
    if (!value) return null;
    let raw = value;
    if (typeof raw?.toDate === "function") {
        try {
            raw = raw.toDate();
        } catch {
            return null;
        }
    } else if (typeof raw?.seconds === "number") {
        raw = new Date(raw.seconds * 1000);
    }
    const d = raw instanceof Date ? raw : new Date(raw);
    if (Number.isNaN(d.getTime())) return null;
    return d;
}

function formatCampaignDateBlock(value) {
    const d = parseCampaignDate(value);
    if (!d) {
        const text = String(value ?? "").trim();
        return text ? escapeHtml(text) : "—";
    }
    const datePart = d.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
    });
    const timePart = d.toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
    });
    return `<div class="camp-datetime"><div>${escapeHtml(datePart)}</div><div class="camp-datetime__time">${escapeHtml(timePart)}</div></div>`;
}

function formatCampaignSchedule(start, end) {
    const startBlock = formatCampaignDateBlock(start);
    const endBlock = formatCampaignDateBlock(end);
    if (startBlock === "—" && endBlock === "—") return "—";
    if (startBlock === "—") return endBlock;
    if (endBlock === "—") return startBlock;
    return `<div class="camp-schedule">${startBlock}<span class="camp-schedule__sep">—</span>${endBlock}</div>`;
}

function neededGoodsChipsHtml(items = []) {
    const list = normalizeInKindItems(items);
    if (!list.length) return "—";
    return `<div class="camp-goods-chips">${list
        .map(
            (item, index) =>
                `<span class="camp-goods-chip camp-goods-chip--${index % 2 === 0 ? "a" : "b"}">${escapeHtml(
                    `${item.label} × ${item.targetQuantity} ${item.unit}`
                )}</span>`
        )
        .join("")}</div>`;
}

function moneyProgressHtml(c) {
    if (!campaignAcceptsMoney(c)) return "";
    const raised = Math.max(0, Number(c.raisedAmountCentavos) || 0);
    const target = Math.max(0, Number(c.targetAmountCentavos) || 0);
    const donors = Math.max(0, Number(c.donorCount) || 0);
    const pct = target > 0 ? Math.min(100, Math.round((raised / target) * 100)) : 0;
    const donorLabel = donors === 1 ? "1 donor" : `${donors} donors`;
    return `
      <div class="camp-money">
        <div class="camp-money-top">
          <div class="camp-money-raised">${escapeHtml(formatCentavos(raised))}</div>
          <div class="camp-money-meta">of ${escapeHtml(formatCentavos(target))} · ${escapeHtml(donorLabel)}</div>
        </div>
        <div class="camp-money-bar" aria-hidden="true">
          <span class="camp-money-bar__fill" style="width:${pct}%"></span>
        </div>
      </div>`;
}

function openOverlay(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.hidden = false;
    el.classList.add("is-open");
}

function closeOverlay(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove("is-open");
    el.hidden = true;
}

function renderCampaign(c) {
    const status = String(c.status || "draft");
    const titleEl = document.getElementById("campaignDetailsTitle");
    if (titleEl) titleEl.textContent = "Campaigns";

    const body = document.getElementById("campaignPageBody");
    const footer = document.getElementById("campaignPageFooter");
    const actions = document.getElementById("campaignPageActions");
    const statusEl = document.getElementById("campaignPageStatus");

    const coverHtml = c.coverImageUrl
        ? `<div class="camp-cover"><img src="${escapeHtml(c.coverImageUrl)}" alt="" class="camp-cover__img"></div>`
        : `<div class="camp-cover camp-cover--empty">No cover image</div>`;

    const overviewRows = [
        campInfoRow("Organization", escapeHtml(c.orgName || c.orgId || "—")),
        campInfoRow("Category", escapeHtml(c.category || "—")),
        campInfoRow(
            "Donation type",
            escapeHtml(donationModeLabel(resolveDonationMode(c)))
        ),
        campInfoRow("Schedule", formatCampaignSchedule(c.startDate, c.endDate)),
        campInfoRow(
            "Related mission",
            escapeHtml(c.relatedMissionName || "—")
        ),
        campInfoRow(
            "Description",
            escapeHtml(c.description || "—").replace(/\n/g, "<br>")
        ),
        status === CAMPAIGN_STATUS.REJECTED && c.rejectionReason
            ? campInfoRow("Rejection reason", escapeHtml(c.rejectionReason))
            : "",
    ].join("");

    const logisticsRows = [
        campaignAcceptsGoods(c)
            ? campInfoRow(
                  "Person in charge",
                  escapeHtml(c.goodsPersonInCharge || "—")
              )
            : "",
        campaignAcceptsGoods(c)
            ? campInfoRow(
                  "Drop-off location",
                  escapeHtml(c.goodsDropoffLocation || "—")
              )
            : "",
        campaignAcceptsGoods(c)
            ? campInfoRow(
                  "Number to call",
                  escapeHtml(c.goodsContactNumber || "—")
              )
            : "",
        campaignAcceptsGoods(c)
            ? campInfoRow("Needed goods", neededGoodsChipsHtml(c.inKindItems))
            : "",
        !campaignAcceptsGoods(c) && campaignAcceptsMoney(c)
            ? campInfoRow("Target amount", escapeHtml(formatCentavos(c.targetAmountCentavos)))
            : "",
        !campaignAcceptsGoods(c) && campaignAcceptsMoney(c)
            ? campInfoRow("Raised so far", escapeHtml(formatCentavos(c.raisedAmountCentavos)))
            : "",
        !campaignAcceptsGoods(c) && campaignAcceptsMoney(c)
            ? campInfoRow("Donors", escapeHtml(String(Number(c.donorCount) || 0)))
            : "",
    ]
        .filter(Boolean)
        .join("");

    if (body) {
        body.innerHTML = `
          <div class="camp-overview">
            ${coverHtml}
            <div class="camp-hero">
              <div class="camp-hero__title-row">
                <h2 class="camp-hero__title">${escapeHtml(c.title || "Campaign")}</h2>
                <span class="org-status-badge ${escapeHtml(status)}">${escapeHtml(
                    campaignStatusLabel(status)
                )}</span>
              </div>
              ${moneyProgressHtml(c)}
            </div>
            <div class="camp-grid">
              <section class="camp-card">
                <h3 class="camp-card__title">Campaign overview</h3>
                <div class="camp-card__body">${overviewRows}</div>
              </section>
              <section class="camp-card">
                <h3 class="camp-card__title">Targets and logistics</h3>
                <div class="camp-card__body">${
                    logisticsRows ||
                    `<p class="camp-card__empty">No target or logistics details.</p>`
                }</div>
              </section>
            </div>
          </div>`;
        body.hidden = false;
    }

    if (actions) {
        actions.innerHTML =
            status === CAMPAIGN_STATUS.PENDING
                ? `<button type="button" class="org-action org-action--reject" id="campaignRejectBtn"><i class="fas fa-times"></i> Reject</button>
                   <button type="button" class="org-action org-action--verify" id="campaignApproveBtn"><i class="fas fa-check"></i> Approve</button>`
                : "";
        bindCampaignActions();
    }

    if (footer) footer.hidden = false;
    if (statusEl) statusEl.hidden = true;
    setAdminLastUpdated(
        document.getElementById("campaignPageUpdated"),
        c?.updatedAt,
        c?.publishedAt,
        c?.approvedAt,
        c?.createdAt,
        c?.submittedAt
    );
    persistCampaignDetail(c);
}

async function loadCampaign() {
    if (!campaignId) {
        setStatus("Missing campaign ID.", true);
        return;
    }
    const cached = readAdminCache(campaignDetailKey())?.payload;
    if (cached?.record && detailBodyReady("campaignPageBody")) {
        const statusEl = document.getElementById("campaignPageStatus");
        if (statusEl) statusEl.hidden = true;
        setAdminLastUpdated(
            document.getElementById("campaignPageUpdated"),
            cached.record?.updatedAt,
            cached.record?.publishedAt,
            cached.record?.approvedAt,
            cached.record?.createdAt,
            cached.record?.submittedAt
        );
        bindCampaignActions();
        return;
    }
    if (cached?.record) {
        renderCampaign(cached.record);
        return;
    }
    const listed = readAdminCache(ADMIN_CACHE_KEYS.CAMPAIGNS)?.payload;
    const fromList = Array.isArray(listed)
        ? listed.find((item) => item.id === campaignId)
        : null;
    if (fromList) {
        renderCampaign(fromList);
        return;
    }
    if (!detailBodyReady("campaignPageBody")) {
        setStatus("Loading campaign…");
    }
    try {
        const snap = await getDoc(doc(db, "donation_campaigns", campaignId));
        if (!snap.exists()) {
            setStatus("Campaign not found.", true);
            return;
        }
        renderCampaign({ id: snap.id, ...snap.data() });
    } catch (error) {
        console.error(error);
        setStatus("Could not load campaign.", true);
    }
}

async function approveCampaign() {
    const btn = document.getElementById("campaignApproveBtn");
    if (btn) btn.disabled = true;
    try {
        await updateDoc(doc(db, "donation_campaigns", campaignId), {
            status: CAMPAIGN_STATUS.PUBLISHED,
            publishedAt: serverTimestamp(),
            rejectionReason: "",
            updatedAt: serverTimestamp(),
        });
        invalidateAdminCache(campaignDetailKey());
        invalidateAdminCache(ADMIN_CACHE_KEYS.CAMPAIGNS);
        invalidateAdminCache(ADMIN_CACHE_KEYS.DASHBOARD_STATS);
        await loadCampaign();
        openOverlay("campaignApproveSuccessModal");
    } catch (error) {
        console.error(error);
        await adminAlert("Failed to approve campaign.", { title: "Approve failed" });
        if (btn) btn.disabled = false;
    }
}

function openRejectModal() {
    const textarea = document.getElementById("campaignRejectReasonInput");
    const err = document.getElementById("campaignRejectReasonError");
    if (textarea) textarea.value = "";
    if (err) err.textContent = "";
    openOverlay("campaignRejectModal");
    textarea?.focus();
}

async function confirmReject() {
    const textarea = document.getElementById("campaignRejectReasonInput");
    const err = document.getElementById("campaignRejectReasonError");
    const reason = (textarea?.value || "").trim();
    if (!reason) {
        if (err) err.textContent = "A rejection reason is required.";
        textarea?.focus();
        return;
    }
    if (err) err.textContent = "";
    closeOverlay("campaignRejectModal");

    try {
        await updateDoc(doc(db, "donation_campaigns", campaignId), {
            status: CAMPAIGN_STATUS.REJECTED,
            rejectionReason: reason,
            updatedAt: serverTimestamp(),
        });
        invalidateAdminCache(campaignDetailKey());
        invalidateAdminCache(ADMIN_CACHE_KEYS.CAMPAIGNS);
        invalidateAdminCache(ADMIN_CACHE_KEYS.DASHBOARD_STATS);
        await loadCampaign();
    } catch (error) {
        console.error(error);
        await adminAlert("Failed to reject campaign.", { title: "Reject failed" });
    }
}

document.getElementById("campaignApproveSuccessOk")?.addEventListener("click", () => {
    closeOverlay("campaignApproveSuccessModal");
});
document.getElementById("campaignRejectCancel")?.addEventListener("click", () => {
    closeOverlay("campaignRejectModal");
});
document.getElementById("campaignRejectConfirm")?.addEventListener("click", confirmReject);

onAuthStateChanged(auth, async (user) => {
    if (!user || !isAdminEmail(user.email)) {
        window.location.href = "/admin/login";
        return;
    }
    const emailEl = document.getElementById("adminEmailSidebar");
    if (emailEl) emailEl.textContent = user.email || "";
    await loadCampaign();
});
