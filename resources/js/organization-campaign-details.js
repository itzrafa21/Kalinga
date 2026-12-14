import { auth, db } from "./firebase.js";
import { onAuthStateChanged } from "firebase/auth";
import {
    addDoc,
    collection,
    doc,
    getDoc,
    getDocs,
    limit,
    orderBy,
    query,
    serverTimestamp,
    updateDoc,
    where,
} from "firebase/firestore";
import { assertOrgVerified } from "./org-verification.js";
import {
    blockPageContent,
    requireOrgPageAccess,
    sessionCan,
} from "./org-session.js";
import {
    invalidateOrgCache,
    ORG_CACHE_KEYS,
    LAST_ORG_UID_KEY,
    readOrgCache,
    writeOrgCache,
    campaignDetailCacheKey,
} from "./org-data-cache.js";
import { normalizePersonName } from "./volunteer-stats.js";
import {
    CAMPAIGN_STATUS,
    campaignAcceptsGoods,
    campaignAcceptsMoney,
    campaignDisplayStatus,
    campaignStatusLabel,
    campaignWasDeactivatedByReport,
    donationModeLabel,
    escapeHtml,
    formatCentavos,
    inKindProgressPercent,
    normalizeInKindItems,
    resolveDonationMode,
} from "./donation-shared.js";
import {
    buildMissionDocumentPublicId,
    isCloudinaryConfigured,
    openDocumentForView,
    preferredDocumentViewUrl,
    uploadFileToCloudinary,
    uploadImageToCloudinary,
} from "./cloudinary-upload.js";

const campaignId =
    document.body.dataset.campaignId ||
    window.location.pathname.match(/\/donation\/campaigns\/([^/]+)/)?.[1] ||
    "";

const UPDATE_DOC_EXT = new Set(["pdf", "doc", "docx", "xls", "xlsx"]);
const UPDATE_DOC_MAX_BYTES = 50 * 1024 * 1024;

let orgId = null;
let currentCampaign = null;
/** @type {File[]} */
let pendingUpdatePhotos = [];
/** @type {File[]} */
let pendingUpdateDocs = [];
/** @type {Array<Record<string, any>>} */
let campaignUpdatesCache = [];
let updateModalWired = false;
let updateViewModalWired = false;

function updateDocExtension(name) {
    const parts = String(name || "").toLowerCase().split(".");
    return parts.length > 1 ? parts.pop() : "";
}

function isUpdateDocFile(file) {
    const ext = updateDocExtension(file?.name);
    if (UPDATE_DOC_EXT.has(ext)) return true;
    const type = String(file?.type || "").toLowerCase();
    return (
        type.includes("pdf") ||
        type.includes("msword") ||
        type.includes("officedocument") ||
        type.includes("excel") ||
        type.includes("spreadsheet")
    );
}

function formatUpdateDocSize(bytes) {
    const size = Number(bytes) || 0;
    if (size < 1024) return `${size} B`;
    if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
    return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function setMessage(message, isError = false) {
    const el = document.getElementById("campaignDetailsStatus");
    if (!el) return;
    el.hidden = !message;
    el.textContent = message || "";
    el.classList.toggle("is-error", isError);
}

const SHORT_MONTHS = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
];

function parseCampaignDate(value) {
    if (!value) return null;
    const raw = String(value).trim();
    const date =
        typeof value?.toDate === "function"
            ? value.toDate()
            : new Date(/^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T00:00:00` : raw);
    if (Number.isNaN(date.getTime())) return null;
    return date;
}

function formatShortDate(value) {
    const date = parseCampaignDate(value);
    if (!date) return "";
    return `${SHORT_MONTHS[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}

function formatCampaignDateRange(start, end) {
    const startDate = parseCampaignDate(start);
    const endDate = parseCampaignDate(end);
    if (!startDate && !endDate) return "";
    if (!startDate) return formatShortDate(end);
    if (!endDate) return formatShortDate(start);
    const sameDay =
        startDate.getFullYear() === endDate.getFullYear() &&
        startDate.getMonth() === endDate.getMonth() &&
        startDate.getDate() === endDate.getDate();
    if (sameDay) return formatShortDate(end);
    if (startDate.getFullYear() === endDate.getFullYear()) {
        return `${SHORT_MONTHS[startDate.getMonth()]} ${startDate.getDate()} – ${SHORT_MONTHS[endDate.getMonth()]} ${endDate.getDate()}, ${endDate.getFullYear()}`;
    }
    return `${formatShortDate(start)} – ${formatShortDate(end)}`;
}

function donationDate(donation) {
    const raw =
        donation.donatedAt ||
        donation.paidAt ||
        donation.createdAt ||
        "";
    if (!raw) return null;
    if (typeof raw?.toDate === "function") return raw.toDate();
    const parsed = new Date(raw);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function donationWhen(donation) {
    const date = donationDate(donation);
    if (!date) return "—";
    let hours = date.getHours();
    const minutes = String(date.getMinutes()).padStart(2, "0");
    const ampm = hours >= 12 ? "PM" : "AM";
    hours = hours % 12;
    if (hours === 0) hours = 12;
    return `${SHORT_MONTHS[date.getMonth()]} ${date.getDate()}, ${hours}:${minutes} ${ampm}`;
}

function normalizeDonorDoc(id, data = {}) {
    const amountCentavos =
        Number(data.amountCentavos) ||
        (Number(data.amount) ? Math.round(Number(data.amount) * 100) : 0);
    const volunteerName = normalizePersonName(
        data.name || data.volunteerName || data.donorName || ""
    );
    return {
        id,
        volunteerName,
        volunteerEmail: data.email || data.volunteerEmail || data.donorEmail || "",
        volunteerId: data.userId || data.volunteerId || "",
        amountCentavos,
        status: data.status || "paid",
        donatedAt: data.donatedAt || "",
        paidAt: data.paidAt || data.donatedAt || "",
        createdAt: data.createdAt || data.donatedAt || "",
        anonymous: Boolean(data.anonymous),
        ...data,
        volunteerName,
        amountCentavos,
    };
}

function mergeDonationRows(...lists) {
    const byId = new Map();
    lists.flat().forEach((row) => {
        if (!row) return;
        const id = String(row.id || "").trim();
        if (!id) return;
        const prev = byId.get(id) || {};
        byId.set(id, { ...prev, ...row, id });
    });
    return Array.from(byId.values());
}

async function loadFirestoreDonations() {
    const rows = [];
    const errors = [];

    const queries = [
        getDocs(collection(db, "donation_campaigns", campaignId, "donors"))
            .then((snap) => {
                snap.docs.forEach((d) =>
                    rows.push(normalizeDonorDoc(d.id, d.data() || {}))
                );
            })
            .catch((error) => {
                console.warn("[WARN] campaign donors:", error);
                errors.push(error);
            }),
        getDocs(
            collection(db, "donation_campaigns", campaignId, "transactions")
        )
            .then((snap) => {
                snap.docs.forEach((d) =>
                    rows.push(normalizeDonorDoc(d.id, d.data() || {}))
                );
            })
            .catch((error) => {
                console.warn("[WARN] campaign transactions:", error);
                errors.push(error);
            }),
    ];

    if (orgId) {
        queries.push(
            getDocs(
                query(
                    collection(db, "donations"),
                    where("orgId", "==", orgId),
                    where("campaignId", "==", campaignId),
                    limit(100)
                )
            )
                .then((snap) => {
                    snap.docs.forEach((d) =>
                        rows.push(normalizeDonorDoc(d.id, d.data() || {}))
                    );
                })
                .catch((error) => {
                    console.warn("[WARN] donations orgId+campaignId:", error);
                    errors.push(error);
                })
        );
    }

    await Promise.all(queries);
    return { rows, errors };
}

async function loadApiDonations() {
    const user = auth.currentUser;
    if (!user) return { donations: [], raisedCentavos: null, donorCount: null };
    const token = await user.getIdToken();
    const response = await fetch(
        `/api/donations?campaignId=${encodeURIComponent(campaignId)}&orgId=${encodeURIComponent(orgId || "")}`,
        {
            headers: {
                Authorization: `Bearer ${token}`,
                Accept: "application/json",
            },
        }
    );
    if (!response.ok) {
        throw new Error(`Donation API failed (${response.status})`);
    }
    const payload = await response.json();
    return {
        donations: Array.isArray(payload.donations) ? payload.donations : [],
        raisedCentavos:
            typeof payload.raisedCentavos === "number" ? payload.raisedCentavos : null,
        donorCount: typeof payload.donorCount === "number" ? payload.donorCount : null,
    };
}

function formatCompactCentavos(centavos) {
    const cents = Math.round(Number(centavos) || 0);
    const whole = cents % 100 === 0;
    const amount = cents / 100;
    return `₱${amount.toLocaleString("en-US", {
        minimumFractionDigits: whole ? 0 : 2,
        maximumFractionDigits: whole ? 0 : 2,
    })}`;
}

function paintMoneySummary(raisedCentavos, donorCount) {
    const target = Number(currentCampaign?.targetAmountCentavos) || 0;
    const raised = Math.max(0, Math.round(Number(raisedCentavos) || 0));
    const donors = Math.max(0, Number(donorCount) || 0);
    const still = Math.max(0, target - raised);
    const pct =
        target > 0 ? Math.min(100, Math.round((raised / target) * 100)) : 0;

    const set = (id, text) => {
        const el = document.getElementById(id);
        if (el) el.textContent = text;
    };
    set("raisedAmount", formatCompactCentavos(raised));
    set("targetAmount", formatCompactCentavos(target));
    set("stillNeeded", formatCompactCentavos(still));
    set("fundedPercent", `${pct}%`);
    set("donorCount", String(donors));
    set("donorLabel", donors === 1 ? "donor" : "donors");
    const settled = Math.max(
        0,
        Math.round(Number(currentCampaign?.settledAmountCentavos) || 0)
    );
    set("settledAmount", formatCompactCentavos(Math.min(settled, raised)));

    const fill = document.getElementById("progressFill");
    if (fill) fill.style.width = `${pct}%`;
}

function isAnonymousDonation(d) {
    if (d?.anonymous === true) return true;
    const name = String(d?.volunteerName || d?.donorName || d?.name || "").trim();
    const email = String(d?.volunteerEmail || d?.donorEmail || d?.email || "").trim();
    return name.toLowerCase() === "anonymous" || (!name && !email);
}

function paintRaisedFromRows(rows) {
    if (!rows.length) return;

    const raised = rows.reduce(
        (sum, d) => sum + (Number(d.amountCentavos) || 0),
        0
    );
    const donors = new Set(
        rows
            .map((d) =>
                isAnonymousDonation(d)
                    ? `anon:${d.id}`
                    : d.volunteerId || d.volunteerEmail || d.id
            )
            .filter(Boolean)
    );
    paintMoneySummary(raised, donors.size);
}

function campaignRecentDonations() {
    const list = currentCampaign?.recentDonations;
    if (!Array.isArray(list)) return [];
    return list
        .filter((item) => item && typeof item === "object")
        .map((item, index) => ({
            id: String(item.id || `recent-${index}`),
            volunteerId: item.userId || item.volunteerId || "",
            volunteerName: normalizePersonName(
                item.volunteerName || item.donorName || item.name || ""
            ),
            volunteerEmail: item.volunteerEmail || item.donorEmail || item.email || "",
            amountCentavos: Number(item.amountCentavos) || 0,
            status: item.status || "paid",
            paidAt: item.paidAt || item.createdAt || "",
            createdAt: item.createdAt || item.paidAt || "",
            anonymous: Boolean(item.anonymous),
        }));
}

const donorProfileCache = new Map();

function normalizeDonorPhotoUrl(value) {
    let raw = String(value ?? "").trim();
    if (!raw) return "";
    if (raw.startsWith("//")) return `https:${raw}`;
    if (/^https?:\/\//i.test(raw)) return raw;
    if (/cloudinary\.com/i.test(raw)) return `https://${raw.replace(/^\/+/, "")}`;
    return raw;
}

function donorPhotoFromUser(data = {}) {
    const candidates = [
        data.photoUrl,
        data.photoURL,
        data.profilePictureURL,
        data.profilePictureUrl,
        data.avatarURL,
        data.avatarUrl,
    ];
    for (const value of candidates) {
        const url = normalizeDonorPhotoUrl(value);
        if (url) return url;
    }
    return "";
}

async function resolveDonorProfile(userId) {
    const id = String(userId || "").trim();
    if (!id) return { name: "", photoUrl: "" };
    if (donorProfileCache.has(id)) return donorProfileCache.get(id);
    try {
        const snap = await getDoc(doc(db, "users", id));
        const data = snap.exists() ? snap.data() || {} : {};
        const profile = {
            name: normalizePersonName(data.name || data.displayName || ""),
            photoUrl: donorPhotoFromUser(data),
        };
        donorProfileCache.set(id, profile);
        return profile;
    } catch (err) {
        console.warn("[WARN] donor profile:", id, err);
        const empty = { name: "", photoUrl: "" };
        donorProfileCache.set(id, empty);
        return empty;
    }
}

async function enrichDonationDonorNames(rows = []) {
    const jobs = rows.map(async (row) => {
        if (!row || row.anonymous === true) return row;
        const userId = String(row.volunteerId || row.userId || "").trim();
        if (!userId) {
            return {
                ...row,
                volunteerName: normalizePersonName(
                    row.volunteerName || row.donorName || row.name || ""
                ),
            };
        }
        const profile = await resolveDonorProfile(userId);
        return {
            ...row,
            volunteerName:
                profile.name ||
                normalizePersonName(
                    row.volunteerName || row.donorName || row.name || ""
                ),
            photoUrl: profile.photoUrl || row.photoUrl || "",
        };
    });
    return Promise.all(jobs);
}

function renderDonationRows(rows) {
    const list = document.getElementById("donationsList");
    const total = document.getElementById("donationTotal");
    if (total) total.textContent = `${rows.length} total`;
    if (!list) return;

    if (!rows.length) {
        const counted = Number(currentCampaign?.donorCount) || 0;
        list.innerHTML = counted
            ? `<li class="donation-empty">Totals show ${counted} donor(s), but no donor names were saved for those payments.</li>`
            : `<li class="donation-empty">No donations yet.</li>`;
        return;
    }

    list.innerHTML = rows
        .map((d) => {
            const goods = normalizeInKindItems(d.inKindItems || []);
            const amountLabel = goods.length
                ? goods
                      .map(
                          (item) =>
                              `${item.label} × ${item.targetQuantity || item.quantity || 0}`
                      )
                      .join(", ")
                : formatCentavos(d.amountCentavos);
            const name = normalizePersonName(
                d.volunteerName || d.donorName || d.name || ""
            );
            const email = String(
                d.volunteerEmail || d.donorEmail || d.email || ""
            ).trim();
            const displayName = name || (email ? email : "Anonymous");
            const anonymous =
                d.anonymous === true || displayName === "Anonymous";
            const initial = anonymous
                ? "?"
                : displayName.charAt(0).toUpperCase();
            const photoUrl = anonymous
                ? ""
                : normalizeDonorPhotoUrl(d.photoUrl || d.photoURL || "");
            const photo = photoUrl
                ? `<img class="donor-avatar__img" src="${escapeHtml(photoUrl)}" alt="" loading="lazy" onerror="this.remove()">`
                : "";
            return `<li class="donation-row">
        <span class="donor-avatar${anonymous ? " is-anon" : ""}" aria-hidden="true">${escapeHtml(initial)}${photo}</span>
        <div class="donor-copy">
          <strong>${escapeHtml(displayName)}</strong>
          <span>${escapeHtml(donationWhen(d))}</span>
        </div>
        <span class="donation-amount">${escapeHtml(amountLabel)}</span>
      </li>`;
        })
        .join("");
}

function isSuccessfulDonation(row) {
    const status = String(row?.status || "paid").toLowerCase();
    return (
        status === "" ||
        status === "paid" ||
        status === "success" ||
        status === "successful" ||
        status === "payment_success"
    );
}

async function loadTransactions() {
    const list = document.getElementById("donationsList");
    if (!list) return;
    list.innerHTML = '<li class="donation-empty">Loading…</li>';

    const [apiResult, firestoreResult] = await Promise.allSettled([
        loadApiDonations(),
        loadFirestoreDonations(),
    ]);

    const apiRows =
        apiResult.status === "fulfilled" ? apiResult.value.donations || [] : [];
    if (apiResult.status === "rejected") {
        console.warn("Donation API unavailable:", apiResult.reason);
    }

    const firestoreRows =
        firestoreResult.status === "fulfilled"
            ? firestoreResult.value.rows || []
            : [];
    if (firestoreResult.status === "rejected") {
        console.warn("Firestore donations unavailable:", firestoreResult.reason);
    }

    const recentRows = campaignRecentDonations();
    const merged = mergeDonationRows(firestoreRows, apiRows, recentRows)
        .filter(isSuccessfulDonation)
        .sort((a, b) => {
            const aTime = donationDate(a)?.getTime() || 0;
            const bTime = donationDate(b)?.getTime() || 0;
            return bTime - aTime;
        });

    // Prefer live users/{id} names (profiles may have been updated after donate).
    const rows = await enrichDonationDonorNames(merged);

    if (rows.length) {
        paintRaisedFromRows(rows);
    }

    renderDonationRows(rows);
}

function paintCampaignChrome(c, { skipOwnershipCheck = false } = {}) {
    if (!c) return false;
    if (!skipOwnershipCheck && orgId && c.orgId && c.orgId !== orgId) {
        setMessage("You do not own this campaign.", true);
        return false;
    }

    currentCampaign = c;
    const acceptsMoney = campaignAcceptsMoney(c);
    const acceptsGoods = campaignAcceptsGoods(c);
    const goods = normalizeInKindItems(c.inKindItems || []);

    document.getElementById("campaignTitle").textContent = c.title || "Campaign";
    document.getElementById("campaignCategory").textContent = c.category || "";
    document.getElementById("campaignDescription").textContent =
        c.description || "";
    const displayStatus = campaignDisplayStatus(c);
    document.getElementById("campaignStatus").textContent =
        campaignStatusLabel(displayStatus);
    document.getElementById("campaignStatus").className =
        `status-pill status-${displayStatus}`;
    const modeEl = document.getElementById("campaignMode");
    if (modeEl) modeEl.textContent = donationModeLabel(resolveDonationMode(c));
    document.getElementById("campaignDates").textContent =
        formatCampaignDateRange(c.startDate, c.endDate);
    document.getElementById("campaignMission").textContent =
        c.relatedMissionName || "none";

    const moneyBlock = document.getElementById("moneyBlock");
    if (moneyBlock) moneyBlock.hidden = !acceptsMoney;
    if (acceptsMoney) {
        paintMoneySummary(c.raisedAmountCentavos, Number(c.donorCount) || 0);
    }

    const goodsPanel = document.getElementById("goodsPanel");
    const goodsList = document.getElementById("goodsList");
    if (goodsPanel && goodsList) {
        if (acceptsGoods && goods.length) {
            goodsPanel.hidden = false;
            const goodsPct = inKindProgressPercent(goods);
            const dropoffRows = [
                c.goodsPersonInCharge
                    ? `<li><span>Person in charge</span><strong>${escapeHtml(c.goodsPersonInCharge)}</strong></li>`
                    : "",
                c.goodsDropoffLocation
                    ? `<li><span>Drop-off location</span><strong>${escapeHtml(c.goodsDropoffLocation)}</strong></li>`
                    : "",
                c.goodsContactNumber
                    ? `<li><span>Number to call</span><strong>${escapeHtml(c.goodsContactNumber)}</strong></li>`
                    : "",
            ]
                .filter(Boolean)
                .join("");
            goodsList.innerHTML = `
        ${goods
            .map(
                (item) => `<li>
            <span>${escapeHtml(item.label)}</span>
            <strong>${item.receivedQuantity}/${item.targetQuantity} ${escapeHtml(item.unit)}</strong>
          </li>`
            )
            .join("")}
        <li>
          <span>Goods progress</span>
          <strong>${goodsPct}%</strong>
        </li>
        ${dropoffRows}`;
        } else {
            goodsPanel.hidden = true;
            goodsList.innerHTML = "";
        }
    }

    const cover = document.getElementById("campaignCover");
    const coverWrap = cover?.closest(".cover-wrap");
    if (cover) {
        if (c.coverImageUrl) {
            cover.hidden = false;
            cover.src = c.coverImageUrl;
            if (coverWrap) coverWrap.hidden = false;
        } else {
            cover.hidden = true;
            if (coverWrap) coverWrap.hidden = true;
        }
    }

    const actions = document.getElementById("campaignActions");
    if (actions) {
        const bits = [];
        if (
            c.status === CAMPAIGN_STATUS.DRAFT ||
            c.status === CAMPAIGN_STATUS.REJECTED
        ) {
            bits.push(
                `<a class="btn btn-outline" href="/donation/campaigns/${encodeURIComponent(campaignId)}/edit">Edit</a>`
            );
            bits.push(
                `<button type="button" class="btn btn-primary" id="submitForApprovalBtn">Submit for approval</button>`
            );
        }
        actions.hidden = bits.length === 0;
        actions.innerHTML = bits.join(" ");
        document
            .getElementById("submitForApprovalBtn")
            ?.addEventListener("click", submitForApproval);
    }

    const deactivated = campaignDisplayStatus(c) === CAMPAIGN_STATUS.DEACTIVATED;
    const addBtn = document.getElementById("addCampaignUpdateBtn");
    if (addBtn) addBtn.hidden = deactivated;

    if (deactivated) {
        const reason = String(c.closedReason || c.rejectionReason || "").trim();
        setMessage(
            reason ? `Deactivated: ${reason}` : "This campaign has been deactivated.",
            true
        );
    } else if (c.status === CAMPAIGN_STATUS.REJECTED && c.rejectionReason) {
        setMessage(`Rejected: ${c.rejectionReason}`, true);
    }

    wireUpdateModal();
    return true;
}

function persistCampaignDetailCache(c) {
    if (!orgId || !campaignId || !c) return;
    writeOrgCache(orgId, campaignDetailCacheKey(campaignId), {
        campaignId,
        campaign: { ...c, id: campaignId },
        ready: true,
    });
}

function tryEarlyCampaignDetailPaint() {
    if (!campaignId || currentCampaign) return Boolean(currentCampaign);
    let uid = "";
    try {
        uid = sessionStorage.getItem(LAST_ORG_UID_KEY) || "";
    } catch {
        uid = "";
    }
    if (!uid) return false;

    const cached = readOrgCache(uid, campaignDetailCacheKey(campaignId));
    if (cached?.payload?.campaign) {
        return paintCampaignChrome(cached.payload.campaign, {
            skipOwnershipCheck: true,
        });
    }

    for (const listKey of [
        ORG_CACHE_KEYS.DONATIONS,
        ORG_CACHE_KEYS.CAMPAIGN_HISTORY,
    ]) {
        const listed = readOrgCache(uid, listKey)?.payload?.campaigns;
        const fromList = Array.isArray(listed)
            ? listed.find((item) => item.id === campaignId)
            : null;
        if (fromList) {
            return paintCampaignChrome(fromList, { skipOwnershipCheck: true });
        }
    }
    return false;
}

async function campaignClosedByReport(ownerOrgId, id) {
    if (!ownerOrgId || !id) return false;
    try {
        const snap = await getDocs(
            query(collection(db, "reports"), where("orgId", "==", ownerOrgId))
        );
        return snap.docs.some((reportDoc) => {
            const data = reportDoc.data() || {};
            const decision = String(data.decision || "").trim().toLowerCase();
            if (decision !== "deactivate" && decision !== "deactivated") return false;
            const kind = String(data.targetType || data.type || "")
                .trim()
                .toLowerCase()
                .replace(/[\s_-]/g, "");
            if (
                kind &&
                kind !== "campaign" &&
                kind !== "donation" &&
                kind !== "donationcampaign"
            ) {
                return false;
            }
            return String(data.targetId || "").trim() === id;
        });
    } catch (err) {
        console.warn("[WARN] campaign report status:", err);
        return false;
    }
}

/** Show and store Deactivated when an admin closed this campaign from a report. */
async function applyDeactivatedCampaignStatus(campaign) {
    const ownerOrgId = campaign.orgId || orgId;
    const reported =
        campaignWasDeactivatedByReport(campaign) ||
        (await campaignClosedByReport(ownerOrgId, campaign.id || campaignId));
    if (!reported) return campaign;

    const storedStatus = String(campaign.status || "").toLowerCase();
    const next = {
        ...campaign,
        status: CAMPAIGN_STATUS.DEACTIVATED,
        reportEnforcement: campaign.reportEnforcement || "deactivate",
        closedReason:
            campaign.closedReason || "Deactivated by an admin from a report.",
    };
    if (storedStatus === CAMPAIGN_STATUS.DEACTIVATED) return next;

    const payload = {
        status: CAMPAIGN_STATUS.DEACTIVATED,
        reportEnforcement: next.reportEnforcement,
        closedReason: next.closedReason,
        updatedAt: serverTimestamp(),
    };
    try {
        await updateDoc(doc(db, "donation_campaigns", campaign.id || campaignId), payload);
        if (orgId) {
            invalidateOrgCache(orgId, ORG_CACHE_KEYS.DONATIONS);
            invalidateOrgCache(orgId, ORG_CACHE_KEYS.CAMPAIGN_HISTORY);
        }
    } catch (err) {
        console.warn("[WARN] persist deactivated campaign status:", err);
    }
    return { ...next, ...payload, status: CAMPAIGN_STATUS.DEACTIVATED };
}

async function loadCampaign() {
    const snap = await getDoc(doc(db, "donation_campaigns", campaignId));
    if (!snap.exists()) {
        setMessage("Campaign not found.", true);
        return;
    }
    const c = await applyDeactivatedCampaignStatus({
        id: campaignId,
        ...(snap.data() || {}),
    });
    if (!paintCampaignChrome(c)) return;
    persistCampaignDetailCache(c);
    await Promise.all([loadTransactions(), loadCampaignUpdates()]);
}

function formatUpdateWhen(value) {
    if (!value) return "Just now";
    try {
        const date =
            typeof value?.toDate === "function"
                ? value.toDate()
                : value instanceof Date
                  ? value
                  : new Date(value);
        if (Number.isNaN(date.getTime())) return "Just now";
        return date.toLocaleString("en-PH", {
            month: "short",
            day: "numeric",
            year: "numeric",
            hour: "numeric",
            minute: "2-digit",
        });
    } catch {
        return "Just now";
    }
}

function sortUpdatesNewestFirst(rows) {
    return rows.slice().sort((a, b) => {
        const am =
            a.createdAt?.toMillis?.() ||
            a.createdAt?.seconds * 1000 ||
            Date.parse(a.createdAt) ||
            0;
        const bm =
            b.createdAt?.toMillis?.() ||
            b.createdAt?.seconds * 1000 ||
            Date.parse(b.createdAt) ||
            0;
        return bm - am;
    });
}

function updateAttachmentSummary(update = {}) {
    const photos = Array.isArray(update.imageUrls)
        ? update.imageUrls.filter(Boolean).length
        : 0;
    const docs = Array.isArray(update.documents)
        ? update.documents.filter((d) => d && d.url).length
        : 0;
    const bits = [];
    if (photos) bits.push(`${photos} photo${photos === 1 ? "" : "s"}`);
    if (docs) bits.push(`${docs} document${docs === 1 ? "" : "s"}`);
    return bits.join(" · ");
}

function previewUpdateBody(body, max = 90) {
    const text = String(body || "").replace(/\s+/g, " ").trim();
    if (!text) return "Campaign update";
    if (text.length <= max) return text;
    return `${text.slice(0, max - 1)}…`;
}

function renderUpdateDocumentsHtml(documents = []) {
    const docs = Array.isArray(documents) ? documents.filter((d) => d && d.url) : [];
    if (!docs.length) return "";
    const items = docs
        .map((docItem) => {
            const name = String(docItem.name || "Document");
            const sourceUrl = preferredDocumentViewUrl(docItem.url) || docItem.url;
            if (!sourceUrl) return "";
            const size =
                Number(docItem.size) > 0
                    ? ` · ${formatUpdateDocSize(docItem.size)}`
                    : "";
            return `<li>
        <button
          type="button"
          class="update-doc-btn"
          data-doc-url="${escapeHtml(sourceUrl)}"
          data-doc-name="${escapeHtml(name)}"
        >
          <i class="bi bi-file-earmark-text" aria-hidden="true"></i>
          <span>${escapeHtml(name)}${escapeHtml(size)}</span>
        </button>
      </li>`;
        })
        .filter(Boolean)
        .join("");
    return items ? `<ul class="update-view-docs">${items}</ul>` : "";
}

function renderUpdatePhotosHtml(imageUrls = []) {
    const urls = Array.isArray(imageUrls)
        ? imageUrls.map((u) => String(u || "").trim()).filter(Boolean)
        : [];
    if (!urls.length) return "";
    return `<div class="update-view-photos">${urls
        .map(
            (url) => `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">
        <img src="${escapeHtml(url)}" alt="Campaign update photo" loading="lazy">
      </a>`
        )
        .join("")}</div>`;
}

function closeCampaignUpdateViewModal() {
    const modal = document.getElementById("campaignUpdateViewModal");
    if (!modal) return;
    modal.classList.remove("is-open");
    modal.hidden = true;
}

function openCampaignUpdateViewModal(update) {
    const modal = document.getElementById("campaignUpdateViewModal");
    const content = document.getElementById("campaignUpdateViewContent");
    if (!modal || !content || !update) return;

    const body = String(update.body || "").trim() || "—";
    const title = String(update.title || "").trim();
    content.innerHTML = `
      <p class="update-view-when">${escapeHtml(formatUpdateWhen(update.createdAt))}</p>
      ${title ? `<h3 class="update-view-title">${escapeHtml(title)}</h3>` : ""}
      <p class="update-view-body">${escapeHtml(body)}</p>
      ${renderUpdatePhotosHtml(update.imageUrls)}
      ${renderUpdateDocumentsHtml(update.documents)}
    `;

    modal.hidden = false;
    modal.classList.add("is-open");
    wireCampaignUpdateViewModal();
}

function wireCampaignUpdateViewModal() {
    const modal = document.getElementById("campaignUpdateViewModal");
    const content = document.getElementById("campaignUpdateViewContent");
    if (!modal) return;

    if (!updateViewModalWired) {
        updateViewModalWired = true;
        document
            .getElementById("campaignUpdateViewClose")
            ?.addEventListener("click", closeCampaignUpdateViewModal);
        modal.addEventListener("click", (event) => {
            if (event.target?.id === "campaignUpdateViewModal") {
                closeCampaignUpdateViewModal();
            }
        });
        document.addEventListener("keydown", (event) => {
            if (
                event.key === "Escape" &&
                modal.classList.contains("is-open") &&
                !modal.hidden
            ) {
                closeCampaignUpdateViewModal();
            }
        });
    }

    if (content && content.dataset.docViewWired !== "1") {
        content.dataset.docViewWired = "1";
        content.addEventListener("click", (event) => {
            const btn = event.target.closest(".update-doc-btn");
            if (!btn || !content.contains(btn)) return;
            const sourceUrl = String(btn.getAttribute("data-doc-url") || "").trim();
            if (!sourceUrl) return;
            event.preventDefault();
            const name = String(
                btn.getAttribute("data-doc-name") ||
                    btn.querySelector("span")?.textContent ||
                    "document"
            ).trim();
            void openDocumentForView(sourceUrl, name);
        });
    }
}

function wireCampaignUpdatesList() {
    const list = document.getElementById("campaignUpdatesList");
    if (!list || list.dataset.updateViewWired === "1") return;
    list.dataset.updateViewWired = "1";
    list.addEventListener("click", (event) => {
        const btn = event.target.closest("[data-view-update]");
        if (!btn || !list.contains(btn)) return;
        const id = String(btn.getAttribute("data-view-update") || "");
        const update =
            campaignUpdatesCache.find((item) => String(item.id) === id) ||
            campaignUpdatesCache[Number(id)];
        if (!update) return;
        openCampaignUpdateViewModal(update);
    });
}

function renderCampaignUpdates(rows) {
    const list = document.getElementById("campaignUpdatesList");
    const empty = document.getElementById("campaignUpdatesEmpty");
    const countEl = document.getElementById("campaignUpdatesCount");
    if (!list || !empty) return;

    const updates = Array.isArray(rows) ? rows : [];
    campaignUpdatesCache = updates;
    if (countEl) {
        countEl.textContent = updates.length
            ? `${updates.length} post${updates.length === 1 ? "" : "s"}`
            : "";
    }

    if (!updates.length) {
        list.hidden = true;
        list.innerHTML = "";
        empty.hidden = false;
        empty.textContent =
            "No updates yet. Use Add update to share progress, photos, or documents.";
        return;
    }

    empty.hidden = true;
    list.hidden = false;
    list.innerHTML = updates
        .map((update, index) => {
            const body = String(update.body || "").trim();
            const title = String(update.title || "").trim();
            const meta = updateAttachmentSummary(update);
            const key = update.id || String(index);
            return `<li>
        <button type="button" class="update-row" data-view-update="${escapeHtml(String(key))}">
          <span class="update-row__copy">
            <span class="update-row__when">${escapeHtml(formatUpdateWhen(update.createdAt))}</span>
            ${title ? `<span class="update-row__title">${escapeHtml(title)}</span>` : ""}
            <span class="update-row__preview">${escapeHtml(previewUpdateBody(body))}</span>
            ${meta ? `<span class="update-row__meta">${escapeHtml(meta)}</span>` : ""}
          </span>
          <span class="update-row__action"><i class="bi bi-eye" aria-hidden="true"></i> View</span>
        </button>
      </li>`;
        })
        .join("");
    wireCampaignUpdatesList();
}

async function loadCampaignUpdates() {
    const empty = document.getElementById("campaignUpdatesEmpty");
    if (empty) {
        empty.hidden = false;
        empty.textContent = "Loading updates…";
    }

    if (!campaignId) {
        renderCampaignUpdates([]);
        return;
    }

    const col = collection(db, "donation_campaigns", campaignId, "updates");
    try {
        let rows = [];
        try {
            const snap = await getDocs(
                query(col, orderBy("createdAt", "desc"), limit(50))
            );
            rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        } catch (orderErr) {
            console.warn("[WARN] updates orderBy unavailable:", orderErr);
            const snap = await getDocs(query(col, limit(50)));
            rows = sortUpdatesNewestFirst(
                snap.docs.map((d) => ({ id: d.id, ...d.data() }))
            );
        }
        renderCampaignUpdates(rows);
    } catch (error) {
        console.error("[ERROR] loadCampaignUpdates:", error);
        if (empty) {
            empty.hidden = false;
            empty.textContent =
                error?.code === "permission-denied"
                    ? "Could not load updates (permission denied)."
                    : "Could not load updates.";
        }
        const list = document.getElementById("campaignUpdatesList");
        if (list) {
            list.hidden = true;
            list.innerHTML = "";
        }
    }
}

function setUpdateModalError(message = "") {
    const el = document.getElementById("campaignUpdateError");
    if (el) el.textContent = message || "";
}

function renderUpdatePhotoPreviews() {
    const root = document.getElementById("campaignUpdatePhotoPreviews");
    if (!root) return;
    if (!pendingUpdatePhotos.length) {
        root.innerHTML = "";
        return;
    }
    root.innerHTML = pendingUpdatePhotos
        .map((file, index) => {
            const url = URL.createObjectURL(file);
            return `<div class="preview">
        <img src="${escapeHtml(url)}" alt="Selected photo ${index + 1}">
        <button type="button" data-remove-photo="${index}" aria-label="Remove photo">×</button>
      </div>`;
        })
        .join("");
}

function renderUpdateDocList() {
    const root = document.getElementById("campaignUpdateDocList");
    if (!root) return;
    if (!pendingUpdateDocs.length) {
        root.innerHTML = "";
        return;
    }
    root.innerHTML = pendingUpdateDocs
        .map((file, index) => {
            return `<li>
        <span class="doc-meta">
          <i class="bi bi-file-earmark-text" aria-hidden="true"></i>
          ${escapeHtml(file.name || "Document")}
          <small>· ${escapeHtml(formatUpdateDocSize(file.size))}</small>
        </span>
        <button type="button" data-remove-doc="${index}" aria-label="Remove document">Remove</button>
      </li>`;
        })
        .join("");
}

function addPendingUpdateDocs(fileList) {
    const incoming = Array.from(fileList || []);
    let error = "";
    for (const file of incoming) {
        if (!isUpdateDocFile(file)) {
            error = `${file.name || "File"} is not a supported document.`;
            continue;
        }
        if (file.size > UPDATE_DOC_MAX_BYTES) {
            error = `${file.name || "File"} must be smaller than 50MB.`;
            continue;
        }
        const duplicate = pendingUpdateDocs.some(
            (existing) =>
                existing.name === file.name && existing.size === file.size
        );
        if (duplicate) continue;
        if (pendingUpdateDocs.length >= 8) {
            error = "You can attach up to 8 documents.";
            break;
        }
        pendingUpdateDocs.push(file);
    }
    renderUpdateDocList();
    return error;
}

function openUpdateModal() {
    const modal = document.getElementById("campaignUpdateModal");
    const text = document.getElementById("campaignUpdateText");
    const titleInput = document.getElementById("campaignUpdateTitle");
    const fileInput = document.getElementById("campaignUpdatePhotos");
    const docsInput = document.getElementById("campaignUpdateDocs");
    pendingUpdatePhotos = [];
    pendingUpdateDocs = [];
    if (titleInput) titleInput.value = "";
    if (text) text.value = "";
    if (fileInput) fileInput.value = "";
    if (docsInput) docsInput.value = "";
    setUpdateModalError("");
    renderUpdatePhotoPreviews();
    renderUpdateDocList();
    if (modal) {
        modal.hidden = false;
        modal.classList.add("is-open");
    }
    text?.focus();
}

function closeUpdateModal() {
    const modal = document.getElementById("campaignUpdateModal");
    if (modal) {
        modal.classList.remove("is-open");
        modal.hidden = true;
    }
    pendingUpdatePhotos = [];
    pendingUpdateDocs = [];
    const fileInput = document.getElementById("campaignUpdatePhotos");
    const docsInput = document.getElementById("campaignUpdateDocs");
    if (fileInput) fileInput.value = "";
    if (docsInput) docsInput.value = "";
    renderUpdatePhotoPreviews();
    renderUpdateDocList();
    setUpdateModalError("");
}

function onAddCampaignUpdate() {
    openUpdateModal();
}

async function saveCampaignUpdate() {
    const titleEl = document.getElementById("campaignUpdateTitle");
    const textEl = document.getElementById("campaignUpdateText");
    const saveBtn = document.getElementById("campaignUpdateSave");
    const title = String(titleEl?.value || "").trim();
    const body = String(textEl?.value || "").trim();
    if (!title) {
        setUpdateModalError("Please add a title for this update.");
        titleEl?.focus();
        return;
    }
    if (!body) {
        setUpdateModalError("Please write a short update about the campaign.");
        textEl?.focus();
        return;
    }
    if (!pendingUpdatePhotos.length && !pendingUpdateDocs.length) {
        setUpdateModalError(
            "Please add at least one picture or document from the campaign."
        );
        return;
    }
    if (!isCloudinaryConfigured()) {
        setUpdateModalError("File upload is not configured.");
        return;
    }

    if (saveBtn) saveBtn.disabled = true;
    const uploadingLabel = [
        pendingUpdatePhotos.length ? "photos" : "",
        pendingUpdateDocs.length ? "documents" : "",
    ]
        .filter(Boolean)
        .join(" & ");
    setUpdateModalError(`Uploading ${uploadingLabel}…`);

    try {
        const folder = `kalinga/campaigns/${campaignId}/updates`;
        const imageUrls = [];
        for (const file of pendingUpdatePhotos) {
            const url = await uploadImageToCloudinary(file, {
                folder,
                tags: ["campaign-update", campaignId],
            });
            if (url) imageUrls.push(url);
        }

        const documents = [];
        for (let i = 0; i < pendingUpdateDocs.length; i += 1) {
            const file = pendingUpdateDocs[i];
            const result = await uploadFileToCloudinary(file, {
                folder,
                publicId: buildMissionDocumentPublicId(file, i),
                maxBytes: UPDATE_DOC_MAX_BYTES,
                resourceType: "raw",
                tags: ["campaign-update", campaignId, "document"],
            });
            if (!result?.url) continue;
            documents.push({
                name: file.name || `document-${i + 1}`,
                size: file.size || result.bytes || 0,
                type: file.type || "",
                url: result.url,
                publicId: result.publicId || "",
                format: result.format || updateDocExtension(file.name),
                kind: "document",
                resourceType: result.resourceType || "raw",
                uploadedAt: new Date().toISOString(),
            });
        }

        if (!imageUrls.length && !documents.length) {
            throw new Error("Could not upload attachments. Please try again.");
        }

        setUpdateModalError("Saving update…");
        await addDoc(collection(db, "donation_campaigns", campaignId, "updates"), {
            title,
            body,
            imageUrls,
            documents,
            orgId: orgId || "",
            createdBy: auth.currentUser?.uid || "",
            createdAt: serverTimestamp(),
        });

        closeUpdateModal();
        setMessage("Campaign update posted.", false);
        await loadCampaignUpdates();
    } catch (error) {
        console.error("[ERROR] saveCampaignUpdate:", error);
        setUpdateModalError(
            error?.message || "Could not post the update. Please try again."
        );
    } finally {
        if (saveBtn) saveBtn.disabled = false;
    }
}

function wireUpdateModal() {
    if (updateModalWired) return;
    updateModalWired = true;

    document
        .getElementById("addCampaignUpdateBtn")
        ?.addEventListener("click", onAddCampaignUpdate);
    document
        .getElementById("campaignUpdateCancel")
        ?.addEventListener("click", closeUpdateModal);
    document
        .getElementById("campaignUpdateSave")
        ?.addEventListener("click", () => {
            void saveCampaignUpdate();
        });
    document
        .getElementById("campaignUpdateModal")
        ?.addEventListener("click", (event) => {
            if (event.target?.id === "campaignUpdateModal") closeUpdateModal();
        });
    document
        .getElementById("campaignUpdatePhotos")
        ?.addEventListener("change", (event) => {
            const files = Array.from(event.target.files || []).filter((file) =>
                String(file.type || "").startsWith("image/")
            );
            pendingUpdatePhotos = [...pendingUpdatePhotos, ...files].slice(0, 8);
            renderUpdatePhotoPreviews();
            setUpdateModalError("");
            event.target.value = "";
        });
    document
        .getElementById("campaignUpdateDocs")
        ?.addEventListener("change", (event) => {
            const error = addPendingUpdateDocs(event.target.files);
            setUpdateModalError(error || "");
            event.target.value = "";
        });
    document
        .getElementById("campaignUpdatePhotoPreviews")
        ?.addEventListener("click", (event) => {
            const btn = event.target.closest("[data-remove-photo]");
            if (!btn) return;
            const index = Number(btn.getAttribute("data-remove-photo"));
            if (!Number.isFinite(index)) return;
            pendingUpdatePhotos.splice(index, 1);
            renderUpdatePhotoPreviews();
        });
    document
        .getElementById("campaignUpdateDocList")
        ?.addEventListener("click", (event) => {
            const btn = event.target.closest("[data-remove-doc]");
            if (!btn) return;
            const index = Number(btn.getAttribute("data-remove-doc"));
            if (!Number.isFinite(index)) return;
            pendingUpdateDocs.splice(index, 1);
            renderUpdateDocList();
        });
}

async function submitForApproval() {
    if (campaignAcceptsMoney(currentCampaign || {})) {
        await updateDoc(doc(db, "donation_campaigns", campaignId), {
            status: CAMPAIGN_STATUS.PENDING,
            submittedAt: serverTimestamp(),
            rejectionReason: "",
            updatedAt: serverTimestamp(),
        });
    } else {
        await updateDoc(doc(db, "donation_campaigns", campaignId), {
            status: CAMPAIGN_STATUS.PENDING,
            submittedAt: serverTimestamp(),
            rejectionReason: "",
            updatedAt: serverTimestamp(),
        });
    }
    if (orgId) {
        invalidateOrgCache(orgId, ORG_CACHE_KEYS.DONATIONS);
        invalidateOrgCache(orgId, ORG_CACHE_KEYS.CAMPAIGN_HISTORY);
    }
    await loadCampaign();
}

tryEarlyCampaignDetailPaint();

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
    orgId = access.session?.orgId || access.actor?.uid || "";
    if (!campaignId) {
        setMessage("Missing campaign id.", true);
        return;
    }
    await loadCampaign();
});
