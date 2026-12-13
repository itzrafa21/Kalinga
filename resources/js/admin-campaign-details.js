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
    formatPesoInputValue,
    normalizeInKindItems,
    pesosToCentavos,
    resolveDonationMode,
} from "./donation-shared.js";
import {
    ADMIN_CACHE_KEYS,
    invalidateAdminCache,
    readAdminCache,
    writeAdminCache,
} from "./admin-data-cache.js";
import {
    ORG_CACHE_KEYS,
    campaignDetailCacheKey,
    invalidateOrgCache,
} from "./org-data-cache.js";
import { setAdminLastUpdated } from "./admin-detail-meta.js";

const campaignId = document.body.dataset.campaignId || "";
/** @type {Record<string, any>|null} */
let currentCampaignData = null;
let campaignEditing = false;

const CAMPAIGN_CATEGORIES = [
    "Medical Mission",
    "Disaster Relief",
    "Education",
    "Environment",
    "Community",
    "General",
];

function campaignDetailKey() {
    return `campaign-detail:${campaignId}`;
}

function canAdminEditCampaign(campaign) {
    if (!campaign) return false;
    const status = String(campaign.status || "").toLowerCase();
    if (status === CAMPAIGN_STATUS.PENDING) return false;
    if (status === CAMPAIGN_STATUS.REJECTED) return false;
    if (status === CAMPAIGN_STATUS.DRAFT) return false;
    return true;
}

function editControl(name, value, { multiline = false, type = "text" } = {}) {
    const safeName = escapeHtml(name);
    const safeValue = escapeHtml(value ?? "");
    if (multiline) {
        return `<textarea class="org-edit-input" name="${safeName}" rows="4">${safeValue}</textarea>`;
    }
    return `<input class="org-edit-input" type="${escapeHtml(type)}" name="${safeName}" value="${safeValue}">`;
}

function editSelect(name, value, options, { placeholder = "Select an option" } = {}) {
    const current = String(value || "").trim();
    const opts = options
        .map((opt) => {
            const selected = opt === current ? " selected" : "";
            return `<option value="${escapeHtml(opt)}"${selected}>${escapeHtml(opt)}</option>`;
        })
        .join("");
    const placeholderOpt = current
        ? ""
        : `<option value="" disabled selected>${escapeHtml(placeholder)}</option>`;
    const orphan =
        current && !options.includes(current)
            ? `<option value="${escapeHtml(current)}" selected>${escapeHtml(current)}</option>`
            : "";
    return `<select class="org-edit-input org-edit-select" name="${escapeHtml(name)}">${placeholderOpt}${orphan}${opts}</select>`;
}

function readEditValue(name) {
    const el = document.querySelector(
        `#campaignPageBody [name="${CSS.escape(name)}"]`
    );
    if (!el) return "";
    if (el.type === "checkbox") return el.checked ? "1" : "";
    return String(el.value || "").trim();
}

function toDateInputValue(value) {
    const raw = String(value || "").trim();
    if (!raw) return "";
    const iso = raw.slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : raw;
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
    if (campaignEditing) return;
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
    document.getElementById("campaignEditBtn")?.addEventListener("click", () => {
        if (!canAdminEditCampaign(currentCampaignData)) {
            void adminAlert(
                "Campaigns pending approval cannot be edited yet. Approve the campaign first.",
                { title: "Editing locked" }
            );
            return;
        }
        campaignEditing = true;
        renderCampaign(currentCampaignData);
    });
    document.getElementById("campaignCancelEditBtn")?.addEventListener("click", () => {
        campaignEditing = false;
        renderCampaign(currentCampaignData);
    });
    document.getElementById("campaignSaveBtn")?.addEventListener("click", () => {
        void saveCampaignEdits();
    });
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
    currentCampaignData = c || null;
    const status = String(c?.status || "draft");
    const canEdit = canAdminEditCampaign(c);
    if (campaignEditing && !canEdit) {
        campaignEditing = false;
    }

    const titleEl = document.getElementById("campaignDetailsTitle");
    if (titleEl) titleEl.textContent = "Campaigns";

    const body = document.getElementById("campaignPageBody");
    const footer = document.getElementById("campaignPageFooter");
    const actions = document.getElementById("campaignPageActions");
    const statusEl = document.getElementById("campaignPageStatus");

    const coverHtml = c.coverImageUrl
        ? `<div class="camp-cover"><img src="${escapeHtml(c.coverImageUrl)}" alt="" class="camp-cover__img"></div>`
        : `<div class="camp-cover camp-cover--empty">No cover image</div>`;

    const titleHtml = campaignEditing
        ? editControl("title", c.title || "")
        : `<h2 class="camp-hero__title">${escapeHtml(c.title || "Campaign")}</h2>`;

    const scheduleHtml = campaignEditing
        ? `<div class="camp-schedule-edit">
            <div class="camp-schedule-edit__field">
              <span class="camp-schedule-edit__label">Start date</span>
              ${editControl("startDate", toDateInputValue(c.startDate), { type: "date" })}
            </div>
            <div class="camp-schedule-edit__field">
              <span class="camp-schedule-edit__label">End date</span>
              ${editControl("endDate", toDateInputValue(c.endDate), { type: "date" })}
            </div>
          </div>`
        : formatCampaignSchedule(c.startDate, c.endDate);

    const descriptionHtml = campaignEditing
        ? `${editControl("description", c.description || "", { multiline: true })}
           <span class="org-edit-hint">Max 500 characters</span>`
        : escapeHtml(c.description || "—").replace(/\n/g, "<br>");

    const overviewRows = [
        campInfoRow("Organization", escapeHtml(c.orgName || c.orgId || "—")),
        campInfoRow(
            "Category",
            campaignEditing
                ? editSelect("category", c.category || "", CAMPAIGN_CATEGORIES, {
                      placeholder: "Select a category",
                  })
                : escapeHtml(c.category || "—")
        ),
        campInfoRow(
            "Donation type",
            escapeHtml(donationModeLabel(resolveDonationMode(c)))
        ),
        `<div class="camp-info-row${campaignEditing ? " camp-info-row--stack" : ""}">
          <span class="camp-info-row__label">Schedule</span>
          <div class="camp-info-row__value">${scheduleHtml}</div>
        </div>`,
        campInfoRow(
            "Related mission",
            escapeHtml(c.relatedMissionName || "—")
        ),
        `<div class="camp-info-row${campaignEditing ? " camp-info-row--stack" : ""}">
          <span class="camp-info-row__label">Description</span>
          <div class="camp-info-row__value">${descriptionHtml}</div>
        </div>`,
        status === CAMPAIGN_STATUS.REJECTED && c.rejectionReason
            ? campInfoRow("Rejection reason", escapeHtml(c.rejectionReason))
            : "",
    ].join("");

    const targetPesoValue = formatPesoInputValue(
        (Number(c.targetAmountCentavos) || 0) / 100
    );
    const logisticsRows = [
        campaignAcceptsGoods(c)
            ? campInfoRow(
                  "Person in charge",
                  campaignEditing
                      ? editControl("goodsPersonInCharge", c.goodsPersonInCharge || "")
                      : escapeHtml(c.goodsPersonInCharge || "—")
              )
            : "",
        campaignAcceptsGoods(c)
            ? campInfoRow(
                  "Drop-off location",
                  campaignEditing
                      ? editControl("goodsDropoffLocation", c.goodsDropoffLocation || "")
                      : escapeHtml(c.goodsDropoffLocation || "—")
              )
            : "",
        campaignAcceptsGoods(c)
            ? campInfoRow(
                  "Number to call",
                  campaignEditing
                      ? editControl("goodsContactNumber", c.goodsContactNumber || "")
                      : escapeHtml(c.goodsContactNumber || "—")
              )
            : "",
        campaignAcceptsGoods(c)
            ? campInfoRow("Needed goods", neededGoodsChipsHtml(c.inKindItems))
            : "",
        campaignAcceptsMoney(c)
            ? campInfoRow(
                  "Target amount",
                  campaignEditing
                      ? `${editControl("targetAmount", targetPesoValue)}
                         <span class="org-edit-hint">Amount in pesos (e.g. 10,000.00)</span>`
                      : escapeHtml(formatCentavos(c.targetAmountCentavos))
              )
            : "",
        campaignAcceptsMoney(c)
            ? campInfoRow("Raised so far", escapeHtml(formatCentavos(c.raisedAmountCentavos)))
            : "",
        campaignAcceptsMoney(c)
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
                ${titleHtml}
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
        if (campaignEditing && canEdit) {
            actions.innerHTML = `
                <button type="button" class="org-action org-action--ghost" id="campaignCancelEditBtn">Cancel</button>
                <button type="button" class="org-action org-action--save" id="campaignSaveBtn"><i class="fas fa-save"></i> Save changes</button>`;
        } else if (status === CAMPAIGN_STATUS.PENDING) {
            actions.innerHTML = `
                <button type="button" class="org-action org-action--reject" id="campaignRejectBtn"><i class="fas fa-times"></i> Reject</button>
                <button type="button" class="org-action org-action--verify" id="campaignApproveBtn"><i class="fas fa-check"></i> Approve</button>`;
        } else if (canEdit) {
            actions.innerHTML = `
                <button type="button" class="org-action org-action--edit" id="campaignEditBtn"><i class="fas fa-pen"></i> Edit details</button>`;
        } else {
            actions.innerHTML = "";
        }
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

async function loadCampaign({ force = false } = {}) {
    if (!campaignId) {
        setStatus("Missing campaign ID.", true);
        return;
    }
    if (!force) {
        const cached = readAdminCache(campaignDetailKey())?.payload;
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

async function saveCampaignEdits() {
    if (!canAdminEditCampaign(currentCampaignData)) {
        campaignEditing = false;
        await adminAlert(
            "Campaigns pending approval cannot be edited yet. Approve the campaign first.",
            { title: "Editing locked" }
        );
        renderCampaign(currentCampaignData);
        return;
    }

    const title = readEditValue("title");
    if (!title) {
        await adminAlert("Campaign title is required.", { title: "Missing title" });
        return;
    }
    const category = readEditValue("category");
    if (!category) {
        await adminAlert("Category is required.", { title: "Missing category" });
        return;
    }
    const description = readEditValue("description");
    if (!description) {
        await adminAlert("Description is required.", { title: "Missing description" });
        return;
    }
    if (description.length > 500) {
        await adminAlert("Description must be 500 characters or fewer.", {
            title: "Description too long",
        });
        return;
    }
    const startDate = readEditValue("startDate");
    const endDate = readEditValue("endDate");
    if (!startDate || !endDate) {
        await adminAlert("Start and end dates are required.", {
            title: "Missing schedule",
        });
        return;
    }
    if (endDate < startDate) {
        await adminAlert("End date must be on or after the start date.", {
            title: "Invalid schedule",
        });
        return;
    }

    const acceptsGoods = campaignAcceptsGoods(currentCampaignData);
    const acceptsMoney = campaignAcceptsMoney(currentCampaignData);
    const goodsPersonInCharge = acceptsGoods
        ? readEditValue("goodsPersonInCharge")
        : String(currentCampaignData?.goodsPersonInCharge || "").trim();
    const goodsDropoffLocation = acceptsGoods
        ? readEditValue("goodsDropoffLocation")
        : String(currentCampaignData?.goodsDropoffLocation || "").trim();
    const goodsContactNumber = acceptsGoods
        ? readEditValue("goodsContactNumber")
        : String(currentCampaignData?.goodsContactNumber || "").trim();
    if (acceptsGoods && !goodsPersonInCharge) {
        await adminAlert("Person in charge is required for goods campaigns.", {
            title: "Missing contact",
        });
        return;
    }

    let targetAmountCentavos = Number(currentCampaignData?.targetAmountCentavos) || 0;
    if (acceptsMoney) {
        targetAmountCentavos = pesosToCentavos(readEditValue("targetAmount"));
        if (targetAmountCentavos < 1000) {
            await adminAlert("Target amount must be at least ₱10.00.", {
                title: "Invalid target",
            });
            return;
        }
    }

    const button = document.getElementById("campaignSaveBtn");
    if (button) button.disabled = true;
    try {
        const campaignRef = doc(db, "donation_campaigns", campaignId);
        const snap = await getDoc(campaignRef);
        if (!snap.exists()) {
            await adminAlert("Campaign not found.", { title: "Not found" });
            if (button) button.disabled = false;
            return;
        }
        const latest = { id: snap.id, ...snap.data() };
        if (!canAdminEditCampaign(latest)) {
            campaignEditing = false;
            await adminAlert(
                "Campaigns pending approval cannot be edited yet. Approve the campaign first.",
                { title: "Editing locked" }
            );
            await loadCampaign({ force: true });
            return;
        }

        const payload = {
            title,
            category,
            description,
            startDate,
            endDate,
            updatedAt: serverTimestamp(),
            updatedBy: auth.currentUser?.email || "",
        };
        if (acceptsGoods) {
            payload.goodsPersonInCharge = goodsPersonInCharge;
            payload.goodsDropoffLocation = goodsDropoffLocation;
            payload.goodsContactNumber = goodsContactNumber;
        }
        if (acceptsMoney) {
            payload.targetAmountCentavos = targetAmountCentavos;
        }

        await updateDoc(campaignRef, payload);

        const orgId = String(latest.orgId || currentCampaignData?.orgId || "").trim();
        if (orgId) {
            invalidateOrgCache(orgId, ORG_CACHE_KEYS.DONATIONS);
            invalidateOrgCache(orgId, ORG_CACHE_KEYS.CAMPAIGN_HISTORY);
            invalidateOrgCache(orgId, campaignDetailCacheKey(campaignId));
            invalidateOrgCache(orgId, ORG_CACHE_KEYS.DASHBOARD);
        }

        campaignEditing = false;
        invalidateAdminCache(campaignDetailKey());
        invalidateAdminCache(ADMIN_CACHE_KEYS.CAMPAIGNS);
        invalidateAdminCache(ADMIN_CACHE_KEYS.DASHBOARD_STATS);
        await loadCampaign({ force: true });
        await adminAlert("Campaign details were saved.", { title: "Saved" });
    } catch (error) {
        console.error("[ERROR] saveCampaignEdits:", error);
        await adminAlert(
            error?.message || "Could not save campaign details.",
            { title: "Save failed" }
        );
        if (button) button.disabled = false;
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
        const orgId = String(currentCampaignData?.orgId || "").trim();
        if (orgId) {
            invalidateOrgCache(orgId, ORG_CACHE_KEYS.DONATIONS);
            invalidateOrgCache(orgId, ORG_CACHE_KEYS.CAMPAIGN_HISTORY);
            invalidateOrgCache(orgId, campaignDetailCacheKey(campaignId));
        }
        await loadCampaign({ force: true });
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
        const orgId = String(currentCampaignData?.orgId || "").trim();
        if (orgId) {
            invalidateOrgCache(orgId, ORG_CACHE_KEYS.DONATIONS);
            invalidateOrgCache(orgId, ORG_CACHE_KEYS.CAMPAIGN_HISTORY);
            invalidateOrgCache(orgId, campaignDetailCacheKey(campaignId));
        }
        await loadCampaign({ force: true });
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
