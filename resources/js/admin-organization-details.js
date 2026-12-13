import { auth, db } from "./firebase.js";
import "./admin-theme.js";
import { adminAlert } from "./admin-dialog.js";
import { fetchSignInMethodsForEmail, onAuthStateChanged } from "firebase/auth";
import {
    collection,
    deleteDoc,
    deleteField,
    doc,
    getDoc,
    getDocs,
    limit,
    query,
    serverTimestamp,
    setDoc,
    updateDoc,
    where,
} from "firebase/firestore";
import { findMemberByUsername, sanitizeUsername } from "./org-team.js";
import {
    ADMIN_CACHE_KEYS,
    invalidateAdminCache,
    readAdminCache,
    writeAdminCache,
} from "./admin-data-cache.js";
import {
    appendOrgVerificationReviewHistory,
    getOrgVerificationKey,
    getOrgVerificationLabel,
    getOrgVerificationReviewHistory,
    orgHasVerificationReviewHistory,
    orgInactivityMonths,
    orgInactivityPeriodLabel,
    orgPreviousReviewReasonPatch,
    ORG_INACTIVITY_MONTH_OPTIONS,
    ORG_VERIFICATION_STATUS,
    syncOrganizationNameToSubmissions,
} from "./org-verification.js";
import { setAdminLastUpdated } from "./admin-detail-meta.js";
import { resolveMissionDisplayStatus } from "./mission-status.js";
import {
    ORG_CLOUDINARY,
    cloudinaryUrlWithTransform,
    sanitizeCloudinaryDocumentUrl,
    candidateCloudinaryDocumentUrls,
    preferredDocumentViewUrl,
    buildDocumentViewHref,
    openDocumentForView,
    uploadImageToCloudinary,
    uploadFileToCloudinary,
} from "./cloudinary-upload.js";

const orgId = document.body.dataset.orgId || "";

function orgDetailKey() {
    return `organization-detail:${orgId}`;
}

function detailBodyReady(bodyId) {
    const body = document.getElementById(bodyId);
    if (!body || body.hidden) return false;
    const html = body.innerHTML || "";
    if (!html.trim()) return false;
    return !html.toLowerCase().includes("loading organization");
}

function orgMissionsBodyIsPlaceholder(tbody = document.getElementById("orgMissionsTableBody")) {
    const html = (tbody?.innerHTML || "").toLowerCase();
    if (!html.trim()) return true;
    if (
        html.includes("loading mission") ||
        html.includes("open this tab to load") ||
        html.includes("failed to load missions")
    ) {
        return true;
    }
    // Force refresh when cached markup still uses the old 6-column layout.
    if (!html.includes("col-location") || !html.includes("mission-action-btn")) {
        return true;
    }
    return false;
}

function detailPageRoot(body) {
    return body?.closest?.(".org-page") || body;
}

function mountDetailTabsInToolbar(body) {
    const page = detailPageRoot(body);
    const toolbar = page?.querySelector?.(".org-detail-toolbar");
    if (!body || !toolbar) return;
    const tabs = body.querySelector(".org-detail-tabs");
    if (!tabs) return;
    toolbar.querySelectorAll(".org-detail-tabs").forEach((el) => {
        if (el !== tabs) el.remove();
    });
    const slot = toolbar.querySelector(".page-back-slot");
    if (slot) toolbar.insertBefore(tabs, slot);
    else toolbar.prepend(tabs);
}

function cachedDetailBodyHtml(body) {
    if (!body) return "";
    const page = detailPageRoot(body);
    const toolbarTabs = page?.querySelector?.(".org-detail-toolbar .org-detail-tabs");
    const panelsHtml = body.innerHTML || "";
    if (!toolbarTabs || body.contains(toolbarTabs)) return panelsHtml;
    return toolbarTabs.outerHTML + panelsHtml;
}

function persistOrganizationDetail(data = currentOrgData) {
    if (orgEditing || !data) return;
    const body = document.getElementById("orgPageBody");
    const actions = document.getElementById("orgPageActions");
    const bodyHtml = cachedDetailBodyHtml(body);
    if (!bodyHtml.trim() || bodyHtml.toLowerCase().includes("loading organization")) return;
    writeAdminCache(orgDetailKey(), {
        bodyHtml,
        actionsHtml: actions?.innerHTML || "",
        record: data,
    });
}

function bindOrganizationActions() {
    const data = currentOrgData || {};
    const name = data.name || data.orgName || "";
    document.getElementById("orgCancelEditBtn")?.addEventListener("click", () => {
        const tab = activeOrgTab();
        orgEditing = false;
        renderOrganization(currentOrgData, tab);
    });
    document.getElementById("orgSaveBtn")?.addEventListener("click", () => {
        void saveOrganizationEdits();
    });
    document.getElementById("orgEditBtn")?.addEventListener("click", () => {
        orgEditing = true;
        renderOrganization(currentOrgData, activeOrgTab());
    });
    document.getElementById("orgVerifyBtn")?.addEventListener("click", () => verifyOrganization(name));
    document.getElementById("orgRejectBtn")?.addEventListener("click", () => openRejectModal("reject"));
    document.getElementById("orgDeactivateBtn")?.addEventListener("click", () =>
        openRejectModal("deactivate")
    );
}

function restoreOrganizationPage(data) {
    currentOrgData = data || null;
    const body = document.getElementById("orgPageBody");
    const status = document.getElementById("orgPageStatus");
    const footer = document.getElementById("orgPageFooter");
    if (body) {
        mountDetailTabsInToolbar(body);
        const page = detailPageRoot(body);
        const activeTab =
            page.querySelector(".org-detail-tab.active")?.getAttribute("data-org-tab") ||
            "organization";
        wireOrganizationTabs(page, activeTab);
        ensureOrgMissionsTableHeader();
        wireOrganizationDocumentViews(body);
        wireOrganizationDocumentUploads(body);
        wireOrgMultiFields(body);
        syncOrgEditButtonForTab(activeTab);
    }
    if (status) status.hidden = true;
    if (footer) footer.hidden = false;
    setAdminLastUpdated(
        document.getElementById("orgPageUpdated"),
        data?.updatedAt,
        data?.verifiedAt,
        data?.deactivatedAt,
        data?.rejectedAt,
        data?.createdAt,
        data?.submittedAt
    );
    bindOrganizationActions();
}
let orgMissionsLoaded = false;
let orgMissionsLoading = false;
/** @type {any[]} */
let orgMissionsItems = [];
let orgMissionsPageSize = 10;
let orgMissionsCurrentPage = 1;
/** @type {Record<string, any>|null} */
let currentOrgData = null;
let orgEditing = false;
/** @type {"reject"|"deactivate"} */
let orgRejectModalMode = "reject";

const INACTIVITY_PERIOD_OPTIONS = ORG_INACTIVITY_MONTH_OPTIONS.map((months) => ({
    value: String(months),
    label: `${months} months`,
}));

function inactivityPeriodLabel(months) {
    const n = Number(months);
    if (!Number.isFinite(n) || n <= 0) return "—";
    return `${n} ${n === 1 ? "month" : "months"}`;
}

const ORG_TYPE_OPTIONS = [
    "Non-Government Organization",
    "Foundation",
    "Government Agency / Office",
    "Barangay",
    "Public / Private Hospital",
    "Medical Clinic",
    "Cooperative",
    "University",
];

const ORG_SCOPE_OPTIONS = ["Local", "Provincial", "Regional", "National"];

const ORG_DOC_FIELDS = [
    { key: "logo", label: "Organization Logo", publicId: "avatar", imageOnly: true },
    { key: "govIdFront", label: "ID Front Side", publicId: "gov-id-front" },
    { key: "govIdBack", label: "ID Back Side", publicId: "gov-id-back" },
    {
        key: "authorization",
        label: "Proof of Authorization",
        publicId: "authorization",
    },
    {
        key: "registration",
        label: "Certificate of Registration",
        publicId: "registration",
    },
    {
        key: "addressProof",
        label: "Proof of Official Address",
        publicId: "address-proof",
    },
    {
        key: "typeSpecific",
        label: "Type-specific Document",
        publicId: "type-specific",
    },
];

function escapeHtml(text) {
    return String(text ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function isAdminEmail(email) {
    const value = String(email || "");
    return value.includes("@admin.kalinga.com") || value.includes("admin@");
}

function showText(value) {
    const text = String(value ?? "").trim();
    return text ? escapeHtml(text) : "—";
}

function collectList(primary, extras) {
    const values = [];
    const add = (item) => {
        const text = String(item ?? "").trim();
        if (text && !values.includes(text)) values.push(text);
    };
    add(primary);
    if (Array.isArray(extras)) extras.forEach(add);
    return values;
}

function joinedList(primary, extras) {
    const values = collectList(primary, extras);
    return values.length ? escapeHtml(values.join(", ")) : "—";
}

function editControl(name, value, { multiline = false, type = "text", hint = "" } = {}) {
    const safeName = escapeHtml(name);
    const safeValue = escapeHtml(value ?? "");
    const field = multiline
        ? `<textarea class="org-edit-input" name="${safeName}" rows="4">${safeValue}</textarea>`
        : `<input class="org-edit-input" type="${escapeHtml(type)}" name="${safeName}" value="${safeValue}"${
              type === "number" ? ' min="1800" max="2100" inputmode="numeric"' : ""
          }>`;
    const hintHtml = hint
        ? `<span class="org-edit-hint">${escapeHtml(hint)}</span>`
        : "";
    return `${field}${hintHtml}`;
}

function editSelect(name, value, options, { placeholder = "Select an option" } = {}) {
    const current = String(value || "").trim();
    const normalized = options.map((opt) => {
        if (opt && typeof opt === "object") {
            return {
                value: String(opt.value ?? "").trim(),
                label: String(opt.label ?? opt.value ?? "").trim(),
            };
        }
        const raw = String(opt ?? "").trim();
        return { value: raw, label: raw };
    });
    const values = normalized.map((opt) => opt.value);
    const opts = normalized
        .map((opt) => {
            const selected = opt.value === current ? " selected" : "";
            return `<option value="${escapeHtml(opt.value)}"${selected}>${escapeHtml(opt.label)}</option>`;
        })
        .join("");
    const placeholderOpt = current
        ? ""
        : `<option value="" disabled selected>${escapeHtml(placeholder)}</option>`;
    const orphan =
        current && !values.includes(current)
            ? `<option value="${escapeHtml(current)}" selected>${escapeHtml(current)}</option>`
            : "";
    return `<select class="org-edit-input org-edit-select" name="${escapeHtml(name)}">${placeholderOpt}${orphan}${opts}</select>`;
}

function editMultiField(fieldKey, values, { type = "text", placeholder = "" } = {}) {
    const list = (Array.isArray(values) ? values : [values])
        .map((v) => String(v || "").trim())
        .filter(Boolean);
    const rows = (list.length ? list : [""]).map((value, index) => {
        const isPrimary = index === 0;
        return `
          <div class="org-multi-field-row">
            <input
              class="org-edit-input"
              type="${escapeHtml(type)}"
              name="${escapeHtml(fieldKey)}${isPrimary ? "" : "[]"}"
              ${isPrimary ? `id="orgEdit-${escapeHtml(fieldKey)}" data-multi-primary` : ""}
              value="${escapeHtml(value)}"
              placeholder="${escapeHtml(placeholder)}"
            >
            <button
              type="button"
              class="org-multi-field-action${isPrimary ? "" : " is-remove"}"
              data-multi-${isPrimary ? "add" : "remove"}
              aria-label="${isPrimary ? "Add another" : "Remove this field"}"
            >${isPrimary ? "+" : "−"}</button>
          </div>`;
    });
    return `
      <div class="org-multi-field" data-multi-field="${escapeHtml(fieldKey)}">
        <div class="org-multi-field-list">${rows.join("")}</div>
      </div>`;
}

function readEditValue(name) {
    const el = document.querySelector(
        `#orgPageBody [name="${CSS.escape(name)}"]:not([name$="[]"])`
    );
    if (el) return String(el.value || "").trim();
    const fallback = document.querySelector(`#orgPageBody [name="${CSS.escape(name)}"]`);
    return fallback ? String(fallback.value || "").trim() : "";
}

function readMultiEditValues(fieldKey) {
    const root = document.querySelector(
        `#orgPageBody [data-multi-field="${CSS.escape(fieldKey)}"]`
    );
    if (!root) {
        const single = readEditValue(fieldKey);
        return single ? [single] : [];
    }
    return Array.from(root.querySelectorAll(".org-multi-field-row input"))
        .map((input) => String(input.value || "").trim())
        .filter(Boolean);
}

function syncOrgMultiFieldActions(root) {
    const rows = root.querySelectorAll(".org-multi-field-row");
    rows.forEach((row, index) => {
        const btn = row.querySelector(".org-multi-field-action");
        const input = row.querySelector("input");
        if (!btn || !input) return;
        if (index === 0) {
            btn.classList.remove("is-remove");
            btn.setAttribute("data-multi-add", "");
            btn.removeAttribute("data-multi-remove");
            btn.setAttribute("aria-label", "Add another");
            btn.textContent = "+";
            input.setAttribute("data-multi-primary", "");
            input.name = root.dataset.multiField || input.name.replace(/\[\]$/, "");
        } else {
            btn.classList.add("is-remove");
            btn.setAttribute("data-multi-remove", "");
            btn.removeAttribute("data-multi-add");
            btn.setAttribute("aria-label", "Remove this field");
            btn.textContent = "−";
            input.removeAttribute("data-multi-primary");
            input.name = `${root.dataset.multiField || "field"}[]`;
        }
    });
}

function wireOrgMultiFields(root) {
    if (!root || root.dataset.multiFieldWired === "1") return;
    root.dataset.multiFieldWired = "1";

    root.addEventListener("click", (event) => {
        const fieldRoot = event.target.closest("[data-multi-field]");
        if (!fieldRoot || !root.contains(fieldRoot)) return;
        const list = fieldRoot.querySelector(".org-multi-field-list");
        if (!list) return;

        const addBtn = event.target.closest("[data-multi-add]");
        const removeBtn = event.target.closest("[data-multi-remove]");

        if (addBtn && fieldRoot.contains(addBtn)) {
            event.preventDefault();
            const template = fieldRoot.querySelector("[data-multi-primary]") ||
                fieldRoot.querySelector("input");
            const row = document.createElement("div");
            row.className = "org-multi-field-row";
            row.innerHTML = `
              <input
                class="org-edit-input"
                type="${escapeHtml(template?.type || "text")}"
                name="${escapeHtml(fieldRoot.dataset.multiField || "field")}[]"
                placeholder="${escapeHtml(template?.placeholder || "")}"
              >
              <button type="button" class="org-multi-field-action is-remove" data-multi-remove aria-label="Remove this field">−</button>`;
            list.appendChild(row);
            syncOrgMultiFieldActions(fieldRoot);
            row.querySelector("input")?.focus();
            return;
        }

        if (removeBtn && fieldRoot.contains(removeBtn)) {
            event.preventDefault();
            const rows = fieldRoot.querySelectorAll(".org-multi-field-row");
            if (rows.length <= 1) return;
            removeBtn.closest(".org-multi-field-row")?.remove();
            syncOrgMultiFieldActions(fieldRoot);
        }
    });
}

function activeOrgTab() {
    return (
        document
            .querySelector(".org-page .org-detail-tab.active")
            ?.getAttribute("data-org-tab") || "organization"
    );
}

function overlayPendingOrgEdits() {
    if (!orgEditing || !currentOrgData) return;
    const name = readEditValue("name");
    const websites = readMultiEditValues("orgWebsite");
    const emails = readMultiEditValues("orgEmail");
    const phones = readMultiEditValues("orgContactNumber");
    const address = readEditValue("completeAddress");
    currentOrgData = {
        ...currentOrgData,
        name,
        orgName: name,
        orgDescription: readEditValue("orgDescription"),
        orgType: readEditValue("orgType"),
        orgScope: readEditValue("orgScope"),
        yearEstablished: readEditValue("yearEstablished"),
        orgWebsite: websites[0] || "",
        orgWebsites: websites,
        orgEmail: emails[0] || "",
        orgEmails: emails,
        orgContactNumber: phones[0] || "",
        orgContactNumbers: phones,
        phone: phones[0] || "",
        completeAddress: address,
        address,
        username: sanitizeUsername(readEditValue("username")),
        email: normalizeSignInEmail(readEditValue("signInEmail")),
        inactivityDeactivateMonths: Number(
            readEditValue("inactivityDeactivateMonths") ||
                orgInactivityMonths(currentOrgData)
        ),
        representative: (() => {
            const firstName = readEditValue("repFirstName");
            const lastName = readEditValue("repLastName");
            return {
                ...(currentOrgData.representative || {}),
                firstName,
                lastName,
                fullName: [firstName, lastName].filter(Boolean).join(" "),
                position: readEditValue("repPosition"),
                email: readEditValue("repEmail"),
                contactNumber: readEditValue("repContactNumber"),
            };
        })(),
    };
}

const SIGN_IN_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeSignInEmail(value) {
    return String(value || "").trim().toLowerCase();
}

function orgEmailRegistryId(email) {
    const clean = normalizeSignInEmail(email).replace(/[^a-z0-9._@+-]+/g, "_");
    return `email_${clean}`.slice(0, 700);
}

async function storedOrgAuthEmail(signInEmail) {
    const current = normalizeSignInEmail(signInEmail);
    if (!current) return "";
    try {
        const snap = await getDoc(doc(db, "org_registry", orgEmailRegistryId(current)));
        const stored = normalizeSignInEmail(snap.data()?.authEmail);
        return stored || current;
    } catch (err) {
        console.warn("[WARN] org sign-in email lookup failed:", err);
        return current;
    }
}

async function isAdminOrgSignInEmailTaken(email, currentOrgId, previousEmail) {
    const clean = normalizeSignInEmail(email);
    if (!clean) return false;
    const ownAuthEmail = await storedOrgAuthEmail(previousEmail);
    if (clean === ownAuthEmail) return false;

    try {
        const regSnap = await getDoc(doc(db, "org_registry", orgEmailRegistryId(clean)));
        if (regSnap.exists()) {
            const owner = String(regSnap.data()?.uid || "").trim();
            if (owner && owner !== currentOrgId) return true;
            if (owner === currentOrgId) return false;
        }
    } catch (err) {
        console.warn("[WARN] org_registry email lookup failed:", err);
    }

    try {
        const snap = await getDocs(
            query(collection(db, "organizations"), where("email", "==", clean), limit(2))
        );
        if (snap.docs.some((d) => d.id !== currentOrgId)) return true;
    } catch (err) {
        console.warn("[WARN] organization email lookup failed:", err);
    }

    try {
        const methods = await fetchSignInMethodsForEmail(auth, clean);
        if (Array.isArray(methods) && methods.length > 0) return true;
    } catch (err) {
        console.warn("[WARN] sign-in email methods lookup failed:", err);
    }
    return false;
}

async function syncOrgSignInEmailRegistry(orgIdValue, previousEmail, nextEmail) {
    const prev = normalizeSignInEmail(previousEmail);
    const next = normalizeSignInEmail(nextEmail);
    if (!next || prev === next) return;
    const authEmail = (await storedOrgAuthEmail(prev)) || next;
    const now = new Date().toISOString();
    await setDoc(doc(db, "org_registry", orgEmailRegistryId(next)), {
        type: "email",
        value: next,
        authEmail,
        uid: orgIdValue,
        createdAt: now,
        updatedAt: now,
    });
    if (prev) {
        await deleteDoc(doc(db, "org_registry", orgEmailRegistryId(prev))).catch(() => {});
    }
}

function orgUsernameRegistryId(username) {
    const clean = String(username || "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9._@+-]+/g, "_");
    return `username_${clean}`.slice(0, 700);
}

async function isAdminOrgUsernameTaken(username, currentOrgId) {
    const clean = sanitizeUsername(username);
    if (!clean) return false;
    try {
        const regSnap = await getDoc(doc(db, "org_registry", orgUsernameRegistryId(clean)));
        if (regSnap.exists()) {
            const owner = String(regSnap.data()?.uid || "").trim();
            if (owner && owner !== currentOrgId) return true;
        }
    } catch (err) {
        console.warn("[WARN] org_registry username lookup failed:", err);
    }
    try {
        const member = await findMemberByUsername(clean);
        if (member) return true;
    } catch (err) {
        console.warn("[WARN] team username lookup failed:", err);
    }
    try {
        const snap = await getDocs(
            query(collection(db, "organizations"), where("username", "==", clean), limit(2))
        );
        return snap.docs.some((d) => d.id !== currentOrgId);
    } catch (err) {
        console.warn("[WARN] organization username lookup failed:", err);
    }
    return false;
}

async function syncOrgUsernameRegistry(orgIdValue, previousUsername, nextUsername) {
    const prev = sanitizeUsername(previousUsername);
    const next = sanitizeUsername(nextUsername);
    if (!next || prev === next) return;
    const writes = [
        setDoc(doc(db, "org_registry", orgUsernameRegistryId(next)), {
            type: "username",
            value: next,
            uid: orgIdValue,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
        }),
    ];
    if (prev) {
        writes.push(
            deleteDoc(doc(db, "org_registry", orgUsernameRegistryId(prev))).catch(() => {})
        );
    }
    await Promise.all(writes);
}

function websiteHtml(primary, extras) {
    const values = [];
    const add = (item) => {
        const text = String(item ?? "").trim();
        if (text && !values.includes(text)) values.push(text);
    };
    add(primary);
    if (Array.isArray(extras)) extras.forEach(add);
    if (!values.length) return "—";
    return values
        .map((site) => {
            const href = /^https?:\/\//i.test(site) ? site : `https://${site}`;
            return `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(site)}</a>`;
        })
        .join(", ");
}

function formatBytes(bytes) {
    const size = Number(bytes) || 0;
    if (size <= 0) return "";
    if (size < 1024) return `${size} B`;
    if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
    return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function formatRegisteredAt(value) {
    if (!value) return "—";
    if (value?.toDate) {
        try {
            return escapeHtml(value.toDate().toLocaleString());
        } catch {
            return "—";
        }
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return showText(value);
    return escapeHtml(date.toLocaleString());
}

function normalizeLogoSrc(src) {
    let raw = String(src ?? "").trim();
    if (!raw) return "";
    if (raw.startsWith("//")) return `https:${raw}`;
    if (/^https?:\/\//i.test(raw)) return raw;
    if (/cloudinary\.com/i.test(raw)) return `https://${raw.replace(/^\/+/, "")}`;
    if (raw.startsWith("data:image/") || raw.startsWith("data:application/octet-stream")) {
        return raw;
    }
    // Raw base64 payload without a data-URL prefix
    if (raw.length > 64 && /^[A-Za-z0-9+/=\s]+$/.test(raw.slice(0, 200))) {
        return `data:image/jpeg;base64,${raw.replace(/\s+/g, "")}`;
    }
    return "";
}

function guessCloudinaryLogoUrl(id = orgId) {
    const uid = String(id || "").trim();
    const cloud = String(ORG_CLOUDINARY?.cloudName || "").trim();
    const folder = String(ORG_CLOUDINARY?.folder || "kalinga/organizations").trim();
    const avatarId = String(ORG_CLOUDINARY?.avatarPublicId || "avatar").trim();
    if (!uid || !cloud) return "";
    return `https://res.cloudinary.com/${cloud}/image/upload/${folder}/${uid}/${avatarId}`;
}

function resolveOrgLogoSrc(data, { forDownload = false } = {}) {
    const docs = data?.documents || {};
    const logoDoc = docs?.logo && typeof docs.logo === "object" ? docs.logo : null;

    // Prefer embedded/base64 first (always available offline), then remote URLs.
    const candidates = [
        data?.profilePictureBase64,
        logoDoc?.base64,
        logoDoc?.dataUrl,
        logoDoc?.dataURL,
        data?.profilePictureURL,
        data?.logoURL,
        data?.logoUrl,
        data?.photoURL,
        data?.avatarURL,
        data?.avatarUrl,
        logoDoc?.url,
        logoDoc?.secure_url,
        typeof docs?.logo === "string" ? docs.logo : "",
        typeof data?.logo === "string" ? data.logo : "",
        guessCloudinaryLogoUrl(orgId),
    ];

    for (const candidate of candidates) {
        const normalized = normalizeLogoSrc(candidate);
        if (!normalized) continue;
        if (
            !forDownload &&
            (/res\.cloudinary\.com/i.test(normalized) || /cloudinary\.com/i.test(normalized))
        ) {
            return cloudinaryUrlWithTransform(
                normalized,
                ORG_CLOUDINARY.avatarTransform
            );
        }
        return normalized;
    }
    return "";
}

function viewableDocUrl(rawUrl) {
    const normalized = normalizeLogoSrc(rawUrl);
    if (!normalized) return "";
    if (normalized.startsWith("data:") || normalized.startsWith("blob:")) {
        return normalized;
    }
    const cleaned = sanitizeCloudinaryDocumentUrl(normalized);
    const candidates = candidateCloudinaryDocumentUrls(cleaned);
    return (
        candidates.find((u) => u.includes("/raw/upload/")) ||
        candidates.find((u) => u.includes("/image/upload/")) ||
        candidates[0] ||
        cleaned ||
        normalized
    );
}

function resolveDocMediaSrc(docItem) {
    if (!docItem || typeof docItem !== "object") return "";
    const candidates = [
        docItem.base64,
        docItem.dataUrl,
        docItem.dataURL,
        docItem.url,
        docItem.secure_url,
        docItem.downloadURL,
        docItem.href,
    ];
    for (const candidate of candidates) {
        const normalized = normalizeLogoSrc(candidate);
        if (normalized) return normalized;
    }
    return "";
}

function isImageDoc(docItem, url = "") {
    const type = String(docItem?.type || "").toLowerCase();
    const name = String(docItem?.name || "").toLowerCase();
    const src = String(url || resolveDocMediaSrc(docItem) || "").toLowerCase();
    if (type.startsWith("image/")) return true;
    if (/\.(png|jpe?g|gif|webp|bmp|svg)(?:$|\?)/i.test(name)) return true;
    if (src.startsWith("data:image/")) return true;
    if (/^data:application\/octet-stream;base64,/i.test(src) && type.startsWith("image/")) {
        return true;
    }
    if (/\/image\/upload\//i.test(src)) return true;
    if (/\.(png|jpe?g|gif|webp|bmp|svg)(?:$|\?)/i.test(src)) return true;
    return false;
}

function clickableImageHtml(src, title = "Image", viewUrl = "") {
    const previewSrc = String(src || "").trim();
    if (!previewSrc) return "";
    const openSrc =
        viewableDocUrl(viewUrl || previewSrc) ||
        String(viewUrl || "").trim() ||
        previewSrc;
    const label = String(title || "Image").trim() || "Image";
    return `
        <button type="button" class="org-identity-logo org-doc-view org-doc-view--image" data-doc-url="${escapeHtml(openSrc)}" data-doc-name="${escapeHtml(label)}" data-view-name="${escapeHtml(label)}" title="View image">
          <img class="org-logo-preview" src="${escapeHtml(previewSrc)}" alt="${escapeHtml(label)}" loading="lazy">
        </button>`;
}

function logoHtml(data) {
    const displaySrc = resolveOrgLogoSrc(data, { forDownload: false });
    const viewSrc = viewableDocUrl(
        resolveOrgLogoSrc(data, { forDownload: true }) || displaySrc
    );
    const previewSrc = displaySrc || viewSrc;
    const logoDoc =
        data?.documents?.logo && typeof data.documents.logo === "object"
            ? data.documents.logo
            : null;
    const fileName =
        String(logoDoc?.name || "").trim() ||
        (previewSrc ? "Organization logo" : "");

    if (orgEditing) {
        const image = previewSrc
            ? `<img class="org-logo-preview" src="${escapeHtml(previewSrc)}" alt="Organization logo">`
            : `<span class="org-identity-fallback" aria-hidden="true"><i class="fas fa-building"></i></span>`;
        return `
            <button type="button" class="org-identity-logo org-identity-logo--edit" data-org-logo-edit="1" title="Change logo" aria-label="Change organization logo">
              ${image}
              <span class="org-identity-logo__edit" aria-hidden="true"><i class="fas fa-camera"></i></span>
            </button>
            <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" data-org-doc-key="logo" hidden>`;
    }

    if (!previewSrc) return "";
    return clickableImageHtml(
        previewSrc,
        fileName || "Organization logo",
        viewSrc || previewSrc
    );
}

function orgIdentityCardHtml(data, name, statusKey, statusLabel) {
    const logo = logoHtml(data);
    const hasLogo = Boolean(
        resolveOrgLogoSrc(data, { forDownload: false }) ||
            resolveOrgLogoSrc(data, { forDownload: true })
    );
    const mark =
        logo ||
        `<div class="org-identity-fallback" aria-hidden="true"><i class="fas fa-building"></i></div>`;
    const description = String(data?.orgDescription || "").trim();
    const inactivityNote = orgInactivityPeriodLabel(data);
    const nameHtml = orgEditing
        ? editControl("name", name)
        : `<div class="org-identity-name">${showText(name)}</div>`;
    const aboutHtml = orgEditing
        ? editControl("orgDescription", description, { multiline: true })
        : `<p>${description ? escapeHtml(description) : "—"}</p>`;
    const logoUploadHtml =
        !orgEditing && !hasLogo
            ? documentUploadControlsHtml("logo", { hasFile: false, imageOnly: true })
            : "";

    return `
        <div class="org-identity-card">
            <span class="org-status-badge ${escapeHtml(statusKey)}">${escapeHtml(statusLabel)}</span>
            <div class="org-identity-top">
                <div class="org-identity-logo-wrap">
                  ${mark}
                  ${logoUploadHtml}
                </div>
                <div class="org-identity-copy">
                    ${nameHtml}
                    ${
                        inactivityNote
                            ? `<div class="org-identity-status-row"><span class="org-inactivity-note">${escapeHtml(inactivityNote)}</span></div>`
                            : ""
                    }
                    <div class="org-identity-description">
                        <span class="org-identity-label">About</span>
                        ${aboutHtml}
                    </div>
                </div>
            </div>
        </div>`;
}

function orgInfoRow(label, valueHtml) {
    return `
        <div class="org-info-row">
            <span class="org-info-row__label">${escapeHtml(label)}</span>
            <div class="org-info-row__value">${valueHtml}</div>
        </div>`;
}

function orgInfoCard(title, rowsHtml) {
    return `
        <section class="org-info-card">
            <h3 class="org-info-card__title">${escapeHtml(title)}</h3>
            <div class="org-info-card__body">${rowsHtml}</div>
        </section>`;
}

function organizationPanelHtml(data, name, address, statusKey, statusLabel) {
    const profileRows = [
        orgInfoRow(
            "Type",
            orgEditing
                ? editSelect("orgType", data.orgType || "", ORG_TYPE_OPTIONS, {
                      placeholder: "Select organization type",
                  })
                : showText(data.orgType)
        ),
        orgInfoRow(
            "Scope",
            orgEditing
                ? editSelect("orgScope", data.orgScope || "", ORG_SCOPE_OPTIONS, {
                      placeholder: "Select scope",
                  })
                : showText(data.orgScope)
        ),
        orgInfoRow(
            "Year established",
            orgEditing
                ? editControl("yearEstablished", data.yearEstablished || "", { type: "number" })
                : showText(data.yearEstablished)
        ),
        orgInfoRow("Registered at", formatRegisteredAt(data.createdAt)),
    ].join("");

    const contactRows = [
        orgInfoRow(
            "Website / social media",
            orgEditing
                ? editMultiField("orgWebsite", collectList(data.orgWebsite, data.orgWebsites), {
                      type: "url",
                      placeholder: "https://",
                  })
                : websiteHtml(data.orgWebsite, data.orgWebsites)
        ),
        orgInfoRow(
            "Email",
            orgEditing
                ? editMultiField("orgEmail", collectList(data.orgEmail, data.orgEmails), {
                      type: "email",
                      placeholder: "organization@email.com",
                  })
                : joinedList(data.orgEmail, data.orgEmails)
        ),
        orgInfoRow(
            "Contact number",
            orgEditing
                ? editMultiField(
                      "orgContactNumber",
                      collectList(data.orgContactNumber || data.phone, data.orgContactNumbers),
                      {
                          type: "tel",
                          placeholder: "Official telephone or mobile number",
                      }
                  )
                : joinedList(data.orgContactNumber || data.phone, data.orgContactNumbers)
        ),
        orgInfoRow(
            "Address",
            orgEditing
                ? editControl("completeAddress", address, { multiline: true })
                : showText(address)
        ),
    ].join("");

    const inactivityMonths = String(orgInactivityMonths(data));
    const accountRows = [
        orgInfoRow(
            "Username",
            orgEditing
                ? editControl("username", data.username || "")
                : showText(data.username)
        ),
        orgInfoRow(
            "Sign-in email",
            orgEditing
                ? editControl("signInEmail", data.email || "", { type: "email" })
                : showText(data.email)
        ),
        orgInfoRow(
            "Inactivity period",
            orgEditing
                ? editSelect(
                      "inactivityDeactivateMonths",
                      inactivityMonths,
                      INACTIVITY_PERIOD_OPTIONS,
                      { placeholder: "Select inactivity period" }
                  )
                : showText(inactivityPeriodLabel(inactivityMonths))
        ),
        orgInfoRow("Terms accepted", showText(yesNo(data.acceptedTerms))),
    ].join("");

    return `
        <div class="org-overview-layout">
            ${orgIdentityCardHtml(data, name, statusKey, statusLabel)}
            <div class="org-overview-grid">
                ${orgInfoCard("Profile", profileRows)}
                ${orgInfoCard("Contact and location", contactRows)}
                ${orgInfoCard("Account", accountRows)}
            </div>
        </div>`;
}

function documentUploadControlsHtml(docKey, { hasFile = false, imageOnly = false } = {}) {
    const key = String(docKey || "").trim();
    // Match registration: allow upload when missing, or replace while editing.
    if (!key || (hasFile && !orgEditing)) return "";
    const accept = imageOnly ? "image/*" : "image/*,.pdf,.doc,.docx";
    const label = hasFile ? "Replace file" : "Upload file";
    return `
        <div class="org-doc-upload">
          <input type="file" id="orgDocUpload-${escapeHtml(key)}" class="org-doc-upload-input" data-org-doc-key="${escapeHtml(key)}" accept="${accept}">
          <button type="button" class="org-doc-upload-btn" data-org-doc-trigger="${escapeHtml(key)}">
            <i class="fas fa-upload" aria-hidden="true"></i> ${label}
          </button>
          <span class="org-doc-upload-status" data-org-doc-status="${escapeHtml(key)}" hidden></span>
        </div>`;
}

function normalizeOrgDocList(docItem) {
    if (Array.isArray(docItem)) {
        return docItem.filter((item) => item && typeof item === "object");
    }
    if (docItem && typeof docItem === "object") return [docItem];
    return [];
}

function documentMetaHtml(docItem, docKey = "") {
    const key = String(docKey || "").trim();
    if (!docItem || typeof docItem !== "object") {
        return `
        <span class="org-doc-meta">
            <span class="org-doc-meta__sub">No file yet</span>
            ${documentUploadControlsHtml(key, { hasFile: false })}
        </span>`;
    }
    const name = String(docItem.name || "").trim();
    const mediaSrc = resolveDocMediaSrc(docItem);
    const url = viewableDocUrl(mediaSrc);
    const type = String(docItem.type || "").trim();
    const sizeLabel = formatBytes(docItem.size);
    const subParts = [type, sizeLabel].filter(Boolean);
    if (!name && !url && !mediaSrc) {
        return `
        <span class="org-doc-meta">
            <span class="org-doc-meta__sub">No file yet</span>
            ${documentUploadControlsHtml(key, { hasFile: false })}
        </span>`;
    }

    const title = name || "Document";
    const looksLikeImage = isImageDoc(docItem, url || mediaSrc || name);
    const hasFile = Boolean(url || mediaSrc);

    if (hasFile && looksLikeImage) {
        let previewSrc = mediaSrc || url;
        if (
            /res\.cloudinary\.com/i.test(previewSrc) &&
            !previewSrc.startsWith("data:")
        ) {
            previewSrc = cloudinaryUrlWithTransform(
                previewSrc,
                "w_320,h_320,c_limit,q_auto,f_auto"
            );
        }
        return `
        <span class="org-doc-meta">
            ${clickableImageHtml(previewSrc, title, url || mediaSrc)}
            ${documentUploadControlsHtml(key, { hasFile: true })}
        </span>`;
    }

    // Older registrations stored image metadata only (no file URL).
    if (looksLikeImage && !hasFile) {
        return `
        <span class="org-doc-meta">
            <span class="org-identity-fallback org-identity-fallback--missing" title="This image was not uploaded during registration">
              <i class="fas fa-image" aria-hidden="true"></i>
            </span>
            <span class="org-doc-meta__name">${escapeHtml(title)}</span>
            <span class="org-doc-meta__sub">File unavailable — upload it below</span>
            ${documentUploadControlsHtml(key, { hasFile: false })}
        </span>`;
    }

    const sourceUrl = url ? preferredDocumentViewUrl(url) : "";
    const href = sourceUrl ? buildDocumentViewHref(sourceUrl, title) : "";

    const titleHtml = href
        ? `<button type="button" class="org-doc-view" data-doc-url="${escapeHtml(sourceUrl)}" data-doc-name="${escapeHtml(title)}" data-doc-href="${escapeHtml(href)}" data-view-name="${escapeHtml(title)}">${escapeHtml(title)}</button>`
        : `<span class="org-doc-meta__name">${escapeHtml(title)}</span>`;
    if (!href && name) subParts.push("File unavailable — upload it below");

    return `
        <span class="org-doc-meta">
            ${titleHtml}
            ${subParts.length ? `<span class="org-doc-meta__sub">${escapeHtml(subParts.join(" · "))}</span>` : ""}
            ${documentUploadControlsHtml(key, { hasFile })}
        </span>`;
}

function fileToDataUrl(file, { maxSize = 720, quality = 0.82 } = {}) {
    return new Promise((resolve, reject) => {
        if (!file?.type?.startsWith("image/")) {
            resolve("");
            return;
        }
        const objectUrl = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            try {
                const scale = Math.min(
                    1,
                    maxSize / Math.max(img.width || 1, img.height || 1)
                );
                const width = Math.max(1, Math.round((img.width || 1) * scale));
                const height = Math.max(1, Math.round((img.height || 1) * scale));
                const canvas = document.createElement("canvas");
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext("2d");
                if (!ctx) {
                    reject(new Error("Could not process image."));
                    return;
                }
                ctx.drawImage(img, 0, 0, width, height);
                resolve(canvas.toDataURL("image/jpeg", quality));
            } catch (err) {
                reject(err);
            } finally {
                URL.revokeObjectURL(objectUrl);
            }
        };
        img.onerror = () => {
            URL.revokeObjectURL(objectUrl);
            reject(new Error("Could not read image."));
        };
        img.src = objectUrl;
    });
}

async function uploadOrganizationDocument(docKey, file) {
    const field = ORG_DOC_FIELDS.find((item) => item.key === docKey);
    if (!field || !orgId || !file) {
        throw new Error("Missing document upload details.");
    }

    if (field.imageOnly && !String(file.type || "").startsWith("image/")) {
        throw new Error("Please upload an image file for the logo.");
    }

    const record = {
        name: file.name,
        size: file.size,
        type: file.type || "",
        uploadedAt: new Date().toISOString(),
        uploadedBy: auth.currentUser?.email || auth.currentUser?.uid || "",
    };

    const isImage = String(file.type || "").startsWith("image/");
    const folder = ORG_CLOUDINARY.folder;
    const tags = ["organization", "document", field.publicId, orgId];

    if (isImage) {
        record.url = await uploadImageToCloudinary(file, {
            folder,
            publicId: `${orgId}/${field.publicId}`,
            tags,
        });
        try {
            record.base64 = await fileToDataUrl(file);
        } catch (err) {
            console.warn("[WARN] org doc preview embed failed:", err);
        }
    } else {
        const uploaded = await uploadFileToCloudinary(file, {
            folder,
            publicId: `${orgId}/${field.publicId}`,
            tags,
            resourceType: "raw",
        });
        record.url = uploaded?.url || "";
        if (uploaded?.format) record.format = uploaded.format;
        if (uploaded?.resourceType) record.resourceType = uploaded.resourceType;
    }

    if (!record.url && !record.base64) {
        throw new Error("Upload did not return a viewable file.");
    }

    const payload = {
        [`documents.${docKey}`]: record,
        updatedAt: serverTimestamp(),
    };
    if (docKey === "logo") {
        payload.profilePictureURL = record.url || "";
        payload.profilePictureBase64 = record.base64 || "";
    }

    await updateDoc(doc(db, "organizations", orgId), payload);

    currentOrgData = {
        ...(currentOrgData || {}),
        ...(docKey === "logo"
            ? {
                  profilePictureURL: record.url || "",
                  profilePictureBase64: record.base64 || "",
              }
            : {}),
        documents: {
            ...((currentOrgData && currentOrgData.documents) || {}),
            [docKey]: record,
        },
    };
    return record;
}

function wireOrganizationDocumentUploads(root) {
    if (!root || root.dataset.docUploadWired === "1") return;
    root.dataset.docUploadWired = "1";

    root.addEventListener("click", (event) => {
        const logoBtn = event.target.closest("[data-org-logo-edit]");
        if (logoBtn && root.contains(logoBtn)) {
            if (event.target.closest("input[type='file']")) return;
            event.preventDefault();
            logoBtn.parentElement
                ?.querySelector("input[data-org-doc-key='logo']")
                ?.click();
            return;
        }
        const trigger = event.target.closest("[data-org-doc-trigger]");
        if (!trigger || !root.contains(trigger)) return;
        const key = trigger.getAttribute("data-org-doc-trigger") || "";
        const input = root.querySelector(`#orgDocUpload-${CSS.escape(key)}`);
        input?.click();
    });

    root.addEventListener("change", async (event) => {
        const input = event.target.closest("input[data-org-doc-key]");
        if (!input || !root.contains(input)) return;
        const key = input.getAttribute("data-org-doc-key") || "";
        const file = input.files?.[0];
        if (!key || !file) return;

        const statusEl = root.querySelector(`[data-org-doc-status="${CSS.escape(key)}"]`);
        const trigger = root.querySelector(`[data-org-doc-trigger="${CSS.escape(key)}"]`);
        if (statusEl) {
            statusEl.hidden = false;
            statusEl.textContent = "Uploading…";
            statusEl.classList.remove("is-error");
        }
        if (trigger) trigger.disabled = true;

        try {
            await uploadOrganizationDocument(key, file);
            if (currentOrgData) {
                overlayPendingOrgEdits();
                renderOrganization(currentOrgData, activeOrgTab());
            }
        } catch (err) {
            console.error("[ERROR] org document upload:", err);
            if (statusEl) {
                statusEl.hidden = false;
                statusEl.textContent =
                    err?.message || "Upload failed. Try again.";
                statusEl.classList.add("is-error");
            }
            if (trigger) trigger.disabled = false;
        } finally {
            input.value = "";
        }
    });
}

function yesNo(value) {
    if (value === true) return "Yes";
    if (value === false) return "No";
    return "—";
}

function reviewHistoryActionMeta(action) {
    const key = String(action || "").trim().toLowerCase();
    if (key === "deactivated") {
        return {
            tone: "deactivated",
            label: "Deactivated",
            icon: "fa-ban",
            reasonLabel: "Deactivation reason",
        };
    }
    if (key === "verified" || key === "approved") {
        return {
            tone: "verified",
            label: "Verified",
            icon: "fa-check-circle",
            reasonLabel: "Note",
        };
    }
    return {
        tone: "rejected",
        label: "Rejected",
        icon: "fa-times-circle",
        reasonLabel: "Rejection reason",
    };
}

function reviewPanelHtml(data, statusKey) {
    const history = getOrgVerificationReviewHistory(data)
        .slice()
        .sort((a, b) => {
            const aMs = Date.parse(a.at) || 0;
            const bMs = Date.parse(b.at) || 0;
            if (aMs === bMs) return 0;
            return bMs - aMs;
        });
    const isDeactivated = statusKey === "deactivated";
    const isRejected = statusKey === "rejected";
    const tone = isDeactivated
        ? "deactivated"
        : isRejected
          ? "rejected"
          : "verified";
    const title = isDeactivated
        ? "Organization deactivated"
        : isRejected
          ? "Registration rejected"
          : "Review history";
    const summary = isDeactivated
        ? "This organization account was deactivated and cannot sign in until verified again."
        : isRejected
          ? "This organization registration was not approved and cannot sign in until reviewed again."
          : "Past rejection and deactivation decisions for this organization.";
    const icon =
        tone === "deactivated"
            ? "fa-ban"
            : tone === "rejected"
              ? "fa-times-circle"
              : "fa-history";
    const pillLabel = isDeactivated
        ? "Deactivated"
        : isRejected
          ? "Rejected"
          : "History";

    const historyHtml = history.length
        ? history
              .map((entry) => {
                  const meta = reviewHistoryActionMeta(entry.action);
                  const when = entry.at ? formatRegisteredAt(entry.at) : "—";
                  const reason =
                      entry.reason ||
                      (meta.tone === "verified"
                          ? "Organization was verified."
                          : "No reason provided.");
                  return `
              <article class="org-review-history__item org-review-history__item--${meta.tone}">
                <div class="org-review-history__item-head">
                  <span class="org-review-history__item-icon" aria-hidden="true"><i class="fas ${meta.icon}"></i></span>
                  <div class="org-review-history__item-copy">
                    <div class="org-review-history__item-title-row">
                      <strong>${escapeHtml(meta.label)}</strong>
                      <time class="org-review-history__item-time">${when}</time>
                    </div>
                    <span class="org-review-history__item-reason-label">${escapeHtml(
                        meta.reasonLabel
                    )}</span>
                    <p class="org-review-history__item-reason">${escapeHtml(reason)}</p>
                  </div>
                </div>
              </article>`;
              })
              .join("")
        : `<p class="org-review-history__empty">No review history yet.</p>`;

    return `
      <div class="org-review">
        <div class="org-review__banner org-review__banner--${tone}">
          <div class="org-review__banner-icon" aria-hidden="true"><i class="fas ${icon}"></i></div>
          <div class="org-review__banner-copy">
            <h3 class="org-review__title">${escapeHtml(title)}</h3>
            <p class="org-review__summary">${escapeHtml(summary)}</p>
          </div>
          <span class="org-review__status-pill org-review__status-pill--${tone}">${escapeHtml(
              pillLabel
          )}</span>
        </div>
        <section class="org-review-history" aria-label="Review history">
          <h4 class="org-review-history__heading">History</h4>
          <div class="org-review-history__list">
            ${historyHtml}
          </div>
        </section>
      </div>`;
}

function orgDocItemHasFile(docItem) {
    if (!docItem || typeof docItem !== "object") return false;
    const mediaSrc = resolveDocMediaSrc(docItem);
    const url = viewableDocUrl(mediaSrc);
    const name = String(docItem.name || "").trim();
    return Boolean(url || mediaSrc || name);
}

function verificationDocCardHtml({
    key,
    title,
    required = false,
    docItem = null,
    extras = null,
    imageOnly = false,
} = {}) {
    const docKey = String(key || "").trim();
    const list = [
        ...normalizeOrgDocList(docItem),
        ...normalizeOrgDocList(extras),
    ].filter((item, index, arr) => {
        const signature = `${item.name || ""}|${item.url || ""}|${item.base64 || ""}|${item.size || ""}`;
        return (
            arr.findIndex((other) => {
                const otherSig = `${other.name || ""}|${other.url || ""}|${other.base64 || ""}|${other.size || ""}`;
                return otherSig === signature;
            }) === index
        );
    });
    const primary = list[0] || null;
    const mediaSrc = resolveDocMediaSrc(primary);
    const url = viewableDocUrl(mediaSrc);
    const rawName = String(primary?.name || "").trim();
    const displayName = rawName || (url || mediaSrc ? "Document" : "");
    const sizeLabel = formatBytes(primary?.size);
    const hasFile = Boolean(url || mediaSrc || displayName);
    const statusText = hasFile
        ? [displayName, sizeLabel].filter(Boolean).join(" - ")
        : "No file yet";
    const badge = required
        ? `<span class="org-ver-doc-badge org-ver-doc-badge--required">Required</span>`
        : `<span class="org-ver-doc-badge org-ver-doc-badge--optional">Optional</span>`;
    const accept = imageOnly ? "image/*" : "image/*,.pdf,.doc,.docx";
    const sourceUrl = url ? preferredDocumentViewUrl(url) : "";
    const href = sourceUrl
        ? buildDocumentViewHref(sourceUrl, displayName || title)
        : "";

    let actionsHtml = `
        <input type="file" id="orgDocUpload-${escapeHtml(docKey)}" class="org-doc-upload-input" data-org-doc-key="${escapeHtml(docKey)}" accept="${accept}">`;
    if (hasFile && sourceUrl) {
        actionsHtml += `
        <button type="button" class="org-ver-doc-btn org-ver-doc-btn--ghost org-doc-view" data-doc-url="${escapeHtml(sourceUrl)}" data-doc-name="${escapeHtml(displayName || title)}" data-doc-href="${escapeHtml(href)}" data-view-name="${escapeHtml(displayName || title)}">View</button>
        <button type="button" class="org-ver-doc-btn org-ver-doc-btn--ghost" data-org-doc-trigger="${escapeHtml(docKey)}">Replace</button>`;
    } else if (hasFile) {
        actionsHtml += `
        <button type="button" class="org-ver-doc-btn org-ver-doc-btn--ghost" data-org-doc-trigger="${escapeHtml(docKey)}">Replace</button>`;
    } else {
        actionsHtml += `
        <button type="button" class="org-ver-doc-btn org-ver-doc-btn--upload" data-org-doc-trigger="${escapeHtml(docKey)}">
          <i class="fas fa-upload" aria-hidden="true"></i> Upload file
        </button>`;
    }
    actionsHtml += `
        <span class="org-doc-upload-status" data-org-doc-status="${escapeHtml(docKey)}" hidden></span>`;

    return `
        <article class="org-ver-doc-card${hasFile ? " has-file" : ""}">
            <div class="org-ver-doc-card__icon" aria-hidden="true"><i class="fas fa-file-alt"></i></div>
            <div class="org-ver-doc-card__copy">
                <div class="org-ver-doc-card__title-row">
                    <span class="org-ver-doc-card__title">${escapeHtml(title)}</span>
                    ${badge}
                </div>
                <span class="org-ver-doc-card__status">${escapeHtml(statusText)}</span>
            </div>
            <div class="org-ver-doc-card__actions">${actionsHtml}</div>
        </article>`;
}

function verificationDocumentsPanelHtml(docs = {}) {
    const requiredItems = [
        normalizeOrgDocList(docs.registration)[0] || null,
        normalizeOrgDocList(docs.addressProof)[0] || null,
    ];
    const uploadedRequired = requiredItems.filter((item) => orgDocItemHasFile(item)).length;
    const requiredTotal = requiredItems.length;
    const pct =
        requiredTotal > 0
            ? Math.max(0, Math.min(100, Math.round((uploadedRequired / requiredTotal) * 100)))
            : 0;

    return `
        <div class="org-ver-docs">
            <div class="org-ver-docs-progress">
                <div class="org-ver-docs-progress__head">
                    <h3 class="org-ver-docs-progress__title">Verification documents</h3>
                    <span class="org-ver-docs-progress__count">${uploadedRequired} of ${requiredTotal} required uploaded</span>
                </div>
                <div class="org-ver-docs-progress__bar" role="progressbar" aria-valuemin="0" aria-valuemax="${requiredTotal}" aria-valuenow="${uploadedRequired}" aria-label="Required documents uploaded">
                    <span style="width: ${pct}%"></span>
                </div>
            </div>
            <div class="org-ver-docs-list">
                ${verificationDocCardHtml({
                    key: "registration",
                    title: "Certificate of registration",
                    required: true,
                    docItem: docs.registration,
                })}
                ${verificationDocCardHtml({
                    key: "addressProof",
                    title: "Proof of official address",
                    required: true,
                    docItem: docs.addressProof,
                })}
                ${verificationDocCardHtml({
                    key: "typeSpecific",
                    title: "Additional documents",
                    required: false,
                    docItem: docs.typeSpecific,
                    extras: docs.typeSpecificFiles,
                })}
            </div>
        </div>`;
}

function repFieldHtml(label, valueHtml) {
    return `
        <div class="org-rep-field">
            <span class="org-rep-field__label">${escapeHtml(label)}</span>
            <div class="org-rep-field__value">${valueHtml}</div>
        </div>`;
}

function repIdSideHtml(docItem, docKey, placeholder) {
    const key = String(docKey || "").trim();
    const mediaSrc = resolveDocMediaSrc(docItem);
    const url = viewableDocUrl(mediaSrc);
    const name = String(docItem?.name || "").trim();
    const looksLikeImage = isImageDoc(docItem, url || mediaSrc || name);
    const hasFile = Boolean(url || mediaSrc);
    let previewInner = `<span class="org-rep-id-placeholder">${escapeHtml(placeholder)}</span>`;

    if (hasFile && looksLikeImage) {
        let previewSrc = mediaSrc || url;
        if (/res\.cloudinary\.com/i.test(previewSrc) && !previewSrc.startsWith("data:")) {
            previewSrc = cloudinaryUrlWithTransform(
                previewSrc,
                "w_480,h_300,c_limit,q_auto,f_auto"
            );
        }
        previewInner = clickableImageHtml(previewSrc, name || placeholder, url || mediaSrc);
    } else if (hasFile) {
        const sourceUrl = url ? preferredDocumentViewUrl(url) : "";
        const href = sourceUrl ? buildDocumentViewHref(sourceUrl, name || placeholder) : "";
        const title = name || "Document";
        previewInner = href
            ? `<button type="button" class="org-doc-view org-rep-id-file" data-doc-url="${escapeHtml(sourceUrl)}" data-doc-name="${escapeHtml(title)}" data-doc-href="${escapeHtml(href)}" data-view-name="${escapeHtml(title)}">${escapeHtml(title)}</button>`
            : `<span class="org-rep-id-placeholder">${escapeHtml(title)}</span>`;
    }

    return `
        <div class="org-rep-id-side">
            <span class="org-rep-field__label">${escapeHtml(
                key === "govIdBack" ? "ID back side" : "ID front side"
            )}</span>
            <div class="org-rep-id-preview">${previewInner}</div>
            ${documentUploadControlsHtml(key, { hasFile })}
        </div>`;
}

function representativePanelHtml(rep, docs) {
    const fullName = String(rep.fullName || "").trim();
    const firstName =
        String(rep.firstName || "").trim() ||
        fullName.split(/\s+/)[0] ||
        "";
    const lastName =
        String(rep.lastName || "").trim() ||
        fullName.split(/\s+/).slice(1).join(" ") ||
        "";
    const displayName = [firstName, lastName].filter(Boolean).join(" ") || fullName;
    const position = String(rep.position || "").trim();
    const email = String(rep.email || "").trim();
    const contact = String(rep.contactNumber || "").trim();

    const nameHtml = orgEditing
        ? `<div class="org-rep-name-edit">
            ${editControl("repFirstName", firstName, { hint: "First name" })}
            ${editControl("repLastName", lastName, { hint: "Last name" })}
          </div>`
        : escapeHtml(displayName || "—");
    const roleHtml = orgEditing
        ? editControl("repPosition", position)
        : escapeHtml(position || "—");
    const emailHtml = orgEditing
        ? editControl("repEmail", email, { type: "email" })
        : escapeHtml(email || "—");
    const contactHtml = orgEditing
        ? editControl("repContactNumber", contact, { type: "tel" })
        : escapeHtml(contact || "—");

    return `
        <div class="org-rep-layout">
            <div class="org-rep-left">
                <aside class="org-rep-card org-rep-card--profile">
                    <div class="org-rep-name">${nameHtml}</div>
                    <div class="org-rep-role">${roleHtml}</div>
                    ${repFieldHtml("Email address", emailHtml)}
                    ${repFieldHtml("Contact number", contactHtml)}
                </aside>
                <section class="org-rep-card org-rep-card--auth">
                    <h3 class="org-rep-id-title">Proof of Authorization</h3>
                    ${documentMetaHtml(docs.authorization, "authorization")}
                </section>
            </div>
            <section class="org-rep-card org-rep-card--id">
                <h3 class="org-rep-id-title">Government-issued ID</h3>
                <div class="org-rep-id-sides">
                    ${repIdSideHtml(docs.govIdFront, "govIdFront", "ID front side image")}
                    ${repIdSideHtml(docs.govIdBack, "govIdBack", "ID back side image")}
                </div>
            </section>
        </div>`;
}

function wireOrganizationDocumentViews(root) {
    if (!root || root.dataset.docViewWired === "1") return;
    root.dataset.docViewWired = "1";
    root.addEventListener("click", (event) => {
        const link = event.target.closest("a.org-doc-view, button.org-doc-view");
        if (!link || !root.contains(link)) return;
        if (link.classList.contains("org-doc-view--image")) {
            const imageUrl = String(
                link.getAttribute("data-doc-url") || link.getAttribute("href") || ""
            ).trim();
            if (!imageUrl) return;
            event.preventDefault();
            const name = String(
                link.getAttribute("data-doc-name") ||
                    link.getAttribute("data-view-name") ||
                    "Image"
            ).trim();
            openDocumentForView(imageUrl, name);
            return;
        }
        const sourceUrl = String(link.getAttribute("data-doc-url") || "").trim();
        if (!sourceUrl) return;
        event.preventDefault();
        const name = String(
            link.getAttribute("data-doc-name") ||
                link.getAttribute("data-view-name") ||
                link.textContent ||
                "document"
        ).trim();
        openDocumentForView(sourceUrl, name);
    });
}

function toOrgMissionDateMs(value) {
    if (!value) return 0;
    if (typeof value?.toDate === "function") {
        const ms = value.toDate().getTime();
        return Number.isNaN(ms) ? 0 : ms;
    }
    if (typeof value?.seconds === "number") return value.seconds * 1000;
    if (typeof value === "number") return value < 1e12 ? value * 1000 : value;
    const d = value instanceof Date ? value : new Date(value);
    const ms = d.getTime();
    return Number.isNaN(ms) ? 0 : ms;
}

function formatOrgMissionTimeLabel(t) {
    if (!t || t === "N/A") return "";
    const raw = String(t).trim();
    if (/am|pm/i.test(raw)) return raw;
    const match = raw.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
    if (!match) return raw;
    let h = parseInt(match[1], 10);
    const minutes = match[2];
    if (Number.isNaN(h) || h < 0 || h > 23) return raw;
    const period = h >= 12 ? "PM" : "AM";
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${minutes} ${period}`;
}

function getOrgMissionCreatedAtParts(value) {
    const ms = toOrgMissionDateMs(value);
    if (!ms) return { datePart: "—", timePart: "" };
    const d = new Date(ms);
    return {
        datePart: d.toLocaleDateString(undefined, {
            year: "numeric",
            month: "short",
            day: "numeric",
        }),
        timePart: d.toLocaleTimeString(undefined, {
            hour: "numeric",
            minute: "2-digit",
        }),
    };
}

function renderOrgMissionCreatedAtCellHtml(value) {
    const { datePart, timePart } = getOrgMissionCreatedAtParts(value);
    if (!timePart) {
        return `<div class="mission-date-main">${escapeHtml(datePart)}</div>`;
    }
    return `
        <div class="mission-date-main">${escapeHtml(datePart)}</div>
        <div class="mission-time-sub">${escapeHtml(timePart)}</div>`;
}

function renderOrgMissionScheduleCellHtml(mission) {
    const rawDate = mission.date || mission.endDate;
    if (!rawDate) {
        return `<div class="mission-date-main">N/A</div>`;
    }
    const parsed = new Date(`${rawDate}T12:00:00`);
    const datePart = Number.isNaN(parsed.getTime())
        ? String(rawDate)
        : parsed.toLocaleDateString(undefined, {
              year: "numeric",
              month: "short",
              day: "numeric",
          });
    const start = formatOrgMissionTimeLabel(mission.startTime);
    const end = formatOrgMissionTimeLabel(mission.endTime);
    let timePart = "";
    if (start && end) timePart = `${start} – ${end}`;
    else if (start) timePart = start;
    else if (end) timePart = end;
    if (!timePart) {
        return `<div class="mission-date-main">${escapeHtml(datePart)}</div>`;
    }
    return `
        <div class="mission-date-main">${escapeHtml(datePart)}</div>
        <div class="mission-time-sub">${escapeHtml(timePart)}</div>`;
}

function readOrgMissionVolunteerCount(mission = {}) {
    const keys = [
        "approvedVolunteers",
        "volunteersJoined",
        "actualVolunteers",
        "volunteerCount",
        "currentVolunteers",
        "acceptedCount",
        "approvedCount",
    ];
    for (const key of keys) {
        const n = Number(mission[key]);
        if (Number.isFinite(n) && n >= 0) return n;
    }
    return null;
}

function orgMissionStatusPill(status) {
    const normalized = String(status || "pending").trim().toLowerCase();
    let cls = "mission-status--default";
    if (normalized === "open" || normalized === "approved" || normalized === "published") {
        cls = "mission-status--open";
    } else if (normalized === "ongoing" || normalized === "active" || normalized === "upcoming") {
        cls = "mission-status--ongoing";
    } else if (normalized === "completed" || normalized === "done") {
        cls = "mission-status--completed";
    } else if (normalized === "pending" || normalized === "submitted") {
        cls = "mission-status--pending";
    } else if (
        normalized === "rejected" ||
        normalized === "cancelled" ||
        normalized === "canceled"
    ) {
        cls = "mission-status--rejected";
    } else if (normalized === "closed" || normalized === "full") {
        cls = "mission-status--default";
    }
    const label =
        normalized === "submitted"
            ? "Pending"
            : String(status || "Pending").replace(/^\w/, (c) => c.toUpperCase());
    return `<span class="mission-status ${cls}">${escapeHtml(label)}</span>`;
}

function getOrgMissionsTable() {
    return (
        document.getElementById("orgMissionsTable") ||
        document.querySelector("#orgPageBody table.org-missions-table") ||
        document.getElementById("orgMissionsTableBody")?.closest("table") ||
        null
    );
}

function ensureOrgMissionsFooter() {
    const panel =
        document.querySelector('#orgPageBody [data-org-panel="missions"]') ||
        document.querySelector('.org-page [data-org-panel="missions"]');
    if (!panel) return;
    const fields = panel.querySelector(".org-fields--missions") || panel;
    if (document.getElementById("orgMissionsPageSize")) {
        initOrgMissionsPaginationControls();
        return;
    }
    const footer = document.createElement("div");
    footer.className = "org-missions-footer";
    footer.innerHTML = `
        <span id="orgMissionsCountText">Showing 0 missions</span>
        <div class="org-missions-pagination">
          <label class="org-missions-page-size-label" for="orgMissionsPageSize">Rows per page</label>
          <select id="orgMissionsPageSize" class="org-missions-page-size" aria-label="Rows per page">
            <option value="10" selected>10</option>
            <option value="20">20</option>
            <option value="30">30</option>
            <option value="50">50</option>
          </select>
          <div class="org-missions-page-nav">
            <button type="button" class="org-missions-page-btn" id="orgMissionsPrevPage" disabled>Previous</button>
            <span id="orgMissionsPageInfo">Page 1 of 1</span>
            <button type="button" class="org-missions-page-btn" id="orgMissionsNextPage" disabled>Next</button>
          </div>
        </div>`;
    fields.appendChild(footer);
    initOrgMissionsPaginationControls();
}

function orgMissionsHeaderIsStale(table = getOrgMissionsTable()) {
    if (!table) return true;
    const headers = Array.from(table.querySelectorAll("thead th")).map((th) =>
        (th.textContent || "").trim().toLowerCase()
    );
    const expected = [
        "created at",
        "date",
        "mission",
        "location",
        "volunteers",
        "status",
        "actions",
    ];
    if (headers.length !== expected.length) return true;
    return expected.some((label, index) => headers[index] !== label);
}

function ensureOrgMissionsTableHeader() {
    const table = getOrgMissionsTable();
    if (!table) return false;
    table.id = "orgMissionsTable";
    table.classList.add("org-missions-table");

    let colgroup = table.querySelector("colgroup");
    if (!colgroup) {
        colgroup = document.createElement("colgroup");
        table.insertBefore(colgroup, table.firstChild);
    }
    colgroup.innerHTML = `
        <col style="width: 12%">
        <col style="width: 12%">
        <col style="width: 20%">
        <col style="width: 18%">
        <col style="width: 12%">
        <col style="width: 12%">
        <col style="width: 14%">`;

    let thead = table.querySelector("thead");
    if (!thead) {
        thead = document.createElement("thead");
        const tbody = table.querySelector("tbody");
        if (tbody) table.insertBefore(thead, tbody);
        else table.appendChild(thead);
    }
    thead.innerHTML = `
        <tr>
          <th class="col-created" scope="col">Created At</th>
          <th class="col-date" scope="col">Date</th>
          <th class="col-mission" scope="col">Mission</th>
          <th class="col-location" scope="col">Location</th>
          <th class="col-volunteers" scope="col">Volunteers</th>
          <th class="col-status" scope="col">Status</th>
          <th class="col-actions" scope="col">Actions</th>
        </tr>`;
    return true;
}

function updateOrgMissionsPaginationUi(total) {
    const totalPages = Math.max(1, Math.ceil(total / orgMissionsPageSize));
    if (orgMissionsCurrentPage > totalPages) orgMissionsCurrentPage = totalPages;
    if (orgMissionsCurrentPage < 1) orgMissionsCurrentPage = 1;

    const start = (orgMissionsCurrentPage - 1) * orgMissionsPageSize;
    const end = start + orgMissionsPageSize;
    const prevBtn = document.getElementById("orgMissionsPrevPage");
    const nextBtn = document.getElementById("orgMissionsNextPage");
    const pageInfo = document.getElementById("orgMissionsPageInfo");
    const countEl = document.getElementById("orgMissionsCountText");
    const sizeSelect = document.getElementById("orgMissionsPageSize");

    if (prevBtn) prevBtn.disabled = orgMissionsCurrentPage <= 1 || total === 0;
    if (nextBtn) nextBtn.disabled = orgMissionsCurrentPage >= totalPages || total === 0;
    if (pageInfo) {
        pageInfo.textContent = `Page ${orgMissionsCurrentPage} of ${totalPages}`;
    }
    if (sizeSelect && String(sizeSelect.value) !== String(orgMissionsPageSize)) {
        sizeSelect.value = String(orgMissionsPageSize);
    }
    if (countEl) {
        if (total === 0) {
            countEl.textContent = "Showing 0 missions";
        } else {
            const from = start + 1;
            const to = Math.min(end, total);
            countEl.textContent =
                total === 1
                    ? "Showing 1 mission"
                    : `Showing ${from}–${to} of ${total} missions`;
        }
    }
    return { start, end, totalPages };
}

function initOrgMissionsPaginationControls() {
    const sizeSelect = document.getElementById("orgMissionsPageSize");
    const prevBtn = document.getElementById("orgMissionsPrevPage");
    const nextBtn = document.getElementById("orgMissionsNextPage");

    if (sizeSelect && !sizeSelect.dataset.bound) {
        sizeSelect.dataset.bound = "1";
        sizeSelect.addEventListener("change", () => {
            orgMissionsPageSize = parseInt(sizeSelect.value, 10) || 10;
            orgMissionsCurrentPage = 1;
            renderOrgMissionsTable(orgMissionsItems);
        });
    }

    if (prevBtn && !prevBtn.dataset.bound) {
        prevBtn.dataset.bound = "1";
        prevBtn.addEventListener("click", () => {
            if (orgMissionsCurrentPage > 1) {
                orgMissionsCurrentPage--;
                renderOrgMissionsTable(orgMissionsItems);
            }
        });
    }

    if (nextBtn && !nextBtn.dataset.bound) {
        nextBtn.dataset.bound = "1";
        nextBtn.addEventListener("click", () => {
            const totalPages = Math.max(
                1,
                Math.ceil(orgMissionsItems.length / orgMissionsPageSize)
            );
            if (orgMissionsCurrentPage < totalPages) {
                orgMissionsCurrentPage++;
                renderOrgMissionsTable(orgMissionsItems);
            }
        });
    }
}

function renderOrgMissionsTable(missions) {
    const tbody = document.getElementById("orgMissionsTableBody");
    if (!tbody) return;
    ensureOrgMissionsTableHeader();
    ensureOrgMissionsFooter();
    orgMissionsItems = Array.isArray(missions) ? missions : [];
    const total = orgMissionsItems.length;
    const { start, end } = updateOrgMissionsPaginationUi(total);
    const pageItems = orgMissionsItems.slice(start, end);

    if (!total) {
        tbody.innerHTML =
            '<tr><td colspan="7" class="org-missions-empty">No missions found for this organization.</td></tr>';
        return;
    }
    tbody.innerHTML = pageItems
        .map((mission) => {
            const missionId = mission.id || "";
            const name = mission.missionName || mission.name || "Untitled mission";
            const status = resolveMissionDisplayStatus(mission);
            const statusKey = String(status || "").trim().toLowerCase();
            const totalNeeded = parseInt(mission.volunteers, 10) || 0;
            const actual =
                statusKey === "rejected"
                    ? null
                    : readOrgMissionVolunteerCount(mission);
            const volunteerDisplay =
                statusKey === "rejected"
                    ? "—"
                    : `${actual ?? 0}/${totalNeeded} volunteers`;
            const detailsUrl = `/admin/missions/${encodeURIComponent(missionId)}${
                mission.orgId || orgId
                    ? `?orgId=${encodeURIComponent(mission.orgId || orgId)}`
                    : ""
            }`;
            return `
              <tr class="history-mission-row" data-mission-id="${escapeHtml(missionId)}">
                <td class="col-created">${renderOrgMissionCreatedAtCellHtml(
                    mission.createdAt || mission.submittedAt || mission.approvedAt
                )}</td>
                <td class="col-date">${renderOrgMissionScheduleCellHtml(mission)}</td>
                <td class="col-mission">
                  <a href="${detailsUrl}" class="mission-name-link">${escapeHtml(name)}</a>
                </td>
                <td class="col-location">${escapeHtml(mission.location || "N/A")}</td>
                <td class="col-volunteers">
                  <span class="volunteer-progress">${escapeHtml(volunteerDisplay)}</span>
                </td>
                <td class="col-status">${orgMissionStatusPill(status)}</td>
                <td class="col-actions">
                  <a href="${detailsUrl}" class="mission-action-btn">View details</a>
                </td>
              </tr>`;
        })
        .join("");
}

async function loadOrganizationMissions({ force = false } = {}) {
    const tbody = document.getElementById("orgMissionsTableBody");
    if (!tbody || !orgId) return;
    ensureOrgMissionsTableHeader();
    const headerStale = orgMissionsHeaderIsStale();
    if (orgMissionsLoaded && !force && !headerStale) return;
    if (orgMissionsLoading) return;
    if (!force && !headerStale && !orgMissionsBodyIsPlaceholder(tbody)) {
        orgMissionsLoaded = true;
        return;
    }

    orgMissionsLoading = true;
    tbody.innerHTML =
        '<tr><td colspan="7" class="org-missions-empty">Loading missions…</td></tr>';

    try {
        const byId = new Map();
        const upsert = (id, data) => {
            if (!id) return;
            const prev = byId.get(id) || {};
            byId.set(id, {
                ...prev,
                ...data,
                id,
                orgId: data.orgId || data.organizationId || prev.orgId || orgId,
            });
        };

        const [submissionsResult, liveResult, historyResult] =
            await Promise.allSettled([
                getDocs(
                    query(
                        collection(db, "mission_submissions"),
                        where("orgId", "==", orgId)
                    )
                ),
                getDocs(collection(db, "organizations", orgId, "missions")),
                getDocs(collection(db, "organizations", orgId, "history")),
            ]);

        if (submissionsResult.status === "fulfilled") {
            submissionsResult.value.docs.forEach((d) =>
                upsert(d.id, d.data())
            );
        } else {
            console.warn(
                "[WARN] org mission submissions:",
                submissionsResult.reason
            );
        }

        if (liveResult.status === "fulfilled") {
            liveResult.value.docs.forEach((d) => upsert(d.id, d.data()));
        } else {
            console.warn("[WARN] org live missions:", liveResult.reason);
        }

        if (historyResult.status === "fulfilled") {
            historyResult.value.docs.forEach((d) =>
                upsert(d.id, { ...d.data(), inHistory: true })
            );
        } else {
            console.warn("[WARN] org history missions:", historyResult.reason);
        }

        const missions = Array.from(byId.values()).sort(
            (a, b) =>
                toOrgMissionDateMs(b.createdAt || b.submittedAt || b.approvedAt) -
                toOrgMissionDateMs(a.createdAt || a.submittedAt || a.approvedAt)
        );
        orgMissionsCurrentPage = 1;
        renderOrgMissionsTable(missions);
        orgMissionsLoaded = true;
        persistOrganizationDetail();
    } catch (error) {
        console.error("[ERROR] loadOrganizationMissions:", error);
        orgMissionsItems = [];
        updateOrgMissionsPaginationUi(0);
        tbody.innerHTML =
            '<tr><td colspan="7" class="org-missions-empty text-danger">Failed to load missions.</td></tr>';
    } finally {
        orgMissionsLoading = false;
    }
}

function syncOrgEditButtonForTab(tabKey) {
    const editBtn = document.getElementById("orgEditBtn");
    if (!editBtn) return;
    editBtn.hidden = tabKey === "missions";
}

function wireOrganizationTabs(root, initialTab = "organization") {
    const tabs = Array.from(root.querySelectorAll("[data-org-tab]"));
    const panels = Array.from(root.querySelectorAll("[data-org-panel]"));
    if (!tabs.length || !panels.length) return;

    const activate = (key) => {
        tabs.forEach((tab) => {
            const active = tab.getAttribute("data-org-tab") === key;
            tab.classList.toggle("active", active);
            tab.setAttribute("aria-selected", active ? "true" : "false");
        });
        panels.forEach((panel) => {
            const active = panel.getAttribute("data-org-panel") === key;
            panel.hidden = !active;
        });
        syncOrgEditButtonForTab(key);
        if (key === "missions") {
            ensureOrgMissionsTableHeader();
            ensureOrgMissionsFooter();
            void loadOrganizationMissions({
                force: orgMissionsHeaderIsStale(),
            });
        }
    };

    tabs.forEach((tab) => {
        tab.addEventListener("click", () => {
            activate(tab.getAttribute("data-org-tab") || "organization");
        });
    });

    const hasInitial = tabs.some((tab) => tab.getAttribute("data-org-tab") === initialTab);
    activate(hasInitial ? initialTab : tabs[0].getAttribute("data-org-tab") || "organization");
}

function renderOrganization(data, initialTab = "organization") {
    currentOrgData = data || null;
    const statusKey = getOrgVerificationKey(data);
    const statusLabel = getOrgVerificationLabel(data).toUpperCase();
    const rep = data.representative || {};
    const docs = data.documents || {};
    const name = data.name || data.orgName || "";
    const address = data.completeAddress || data.address || "";
    const hasReview =
        statusKey === "rejected" ||
        statusKey === "deactivated" ||
        orgHasVerificationReviewHistory(data);
    const reviewPanelMarkup = hasReview ? reviewPanelHtml(data, statusKey) : "";

    const tabsHtml = `
        <div class="org-detail-tabs" role="tablist" aria-label="Organization registration sections">
            <button type="button" class="org-detail-tab active" role="tab" aria-selected="true" data-org-tab="organization">Organization</button>
            <button type="button" class="org-detail-tab" role="tab" aria-selected="false" data-org-tab="representative">Representative</button>
            <button type="button" class="org-detail-tab" role="tab" aria-selected="false" data-org-tab="missions">Missions</button>
            <button type="button" class="org-detail-tab" role="tab" aria-selected="false" data-org-tab="documents">Documents</button>
            ${
                hasReview
                    ? `<button type="button" class="org-detail-tab" role="tab" aria-selected="false" data-org-tab="review">Review</button>`
                    : ""
            }
        </div>`;

    const missionsPanelHtml = `
        <section class="org-detail-panel" data-org-panel="missions" role="tabpanel" hidden>
            <h3 class="org-detail-panel__title">Missions</h3>
            <div class="org-fields org-fields--missions">
                <p class="org-missions-desc">Live, history, and submitted missions for this organization.</p>
                <div class="org-missions-table-wrap">
                  <table class="org-missions-table" id="orgMissionsTable">
                    <colgroup>
                      <col style="width: 12%">
                      <col style="width: 12%">
                      <col style="width: 20%">
                      <col style="width: 18%">
                      <col style="width: 12%">
                      <col style="width: 12%">
                      <col style="width: 14%">
                    </colgroup>
                    <thead>
                      <tr>
                        <th class="col-created" scope="col">Created At</th>
                        <th class="col-date" scope="col">Date</th>
                        <th class="col-mission" scope="col">Mission</th>
                        <th class="col-location" scope="col">Location</th>
                        <th class="col-volunteers" scope="col">Volunteers</th>
                        <th class="col-status" scope="col">Status</th>
                        <th class="col-actions" scope="col">Actions</th>
                      </tr>
                    </thead>
                    <tbody id="orgMissionsTableBody">
                      <tr><td colspan="7" class="org-missions-empty">Open this tab to load missions…</td></tr>
                    </tbody>
                  </table>
                </div>
                <div class="org-missions-footer">
                  <span id="orgMissionsCountText">Showing 0 missions</span>
                  <div class="org-missions-pagination">
                    <label class="org-missions-page-size-label" for="orgMissionsPageSize">Rows per page</label>
                    <select id="orgMissionsPageSize" class="org-missions-page-size" aria-label="Rows per page">
                      <option value="10" selected>10</option>
                      <option value="20">20</option>
                      <option value="30">30</option>
                      <option value="50">50</option>
                    </select>
                    <div class="org-missions-page-nav">
                      <button type="button" class="org-missions-page-btn" id="orgMissionsPrevPage" disabled>Previous</button>
                      <span id="orgMissionsPageInfo">Page 1 of 1</span>
                      <button type="button" class="org-missions-page-btn" id="orgMissionsNextPage" disabled>Next</button>
                    </div>
                  </div>
                </div>
            </div>
        </section>`;

    const startTab = initialTab === "account" ? "organization" : initialTab;

    const panelsHtml = `
        <section class="org-detail-panel" data-org-panel="organization" role="tabpanel">
            ${organizationPanelHtml(data, name, address, statusKey, statusLabel)}
        </section>
        <section class="org-detail-panel" data-org-panel="representative" role="tabpanel" hidden>
            ${representativePanelHtml(rep, docs)}
        </section>
        ${missionsPanelHtml}
        <section class="org-detail-panel" data-org-panel="documents" role="tabpanel" hidden>
            ${verificationDocumentsPanelHtml(docs)}
        </section>
        ${
            hasReview
                ? `<section class="org-detail-panel" data-org-panel="review" role="tabpanel" hidden>
                    ${reviewPanelMarkup}
                   </section>`
                : ""
        }`;

    const body = document.getElementById("orgPageBody");
    const status = document.getElementById("orgPageStatus");
    const footer = document.getElementById("orgPageFooter");
    const actions = document.getElementById("orgPageActions");
    orgMissionsLoaded = false;
    orgMissionsLoading = false;
    if (body) {
        body.hidden = false;
        body.innerHTML = `${tabsHtml}${panelsHtml}`;
        mountDetailTabsInToolbar(body);
        wireOrganizationTabs(detailPageRoot(body), startTab);
        wireOrganizationDocumentViews(body);
        wireOrganizationDocumentUploads(body);
        wireOrgMultiFields(body);
        body.querySelectorAll("[data-multi-field]").forEach((fieldRoot) => {
            syncOrgMultiFieldActions(fieldRoot);
        });
    }
    if (status) status.hidden = true;
    if (footer) footer.hidden = false;
    setAdminLastUpdated(
        document.getElementById("orgPageUpdated"),
        data?.updatedAt,
        data?.verifiedAt,
        data?.deactivatedAt,
        data?.rejectedAt,
        data?.createdAt,
        data?.submittedAt
    );

    if (actions) {
        const pendingApproval =
            statusKey === "pending" || statusKey === "submitted";
        if (orgEditing && pendingApproval) {
            orgEditing = false;
        }
        if (orgEditing) {
            const deactivateWhileEditing =
                statusKey === "verified"
                    ? `<button type="button" class="org-action org-action--reject" id="orgDeactivateBtn"><i class="fas fa-ban"></i> Deactivate</button>`
                    : "";
            actions.innerHTML = `
                ${deactivateWhileEditing}
                <button type="button" class="org-action org-action--ghost" id="orgCancelEditBtn">Cancel</button>
                <button type="button" class="org-action org-action--save" id="orgSaveBtn"><i class="fas fa-save"></i> Save changes</button>`;
            bindOrganizationActions();
        } else {
            const isPendingApproval =
                statusKey === "pending" || statusKey === "submitted";
            const verifyBtn =
                statusKey !== "verified"
                    ? `<button type="button" class="org-action org-action--verify" id="orgVerifyBtn"><i class="fas fa-check"></i> Verify organization</button>`
                    : "";
            const rejectBtn =
                isPendingApproval
                    ? `<button type="button" class="org-action org-action--reject" id="orgRejectBtn" data-org-action="reject"><i class="fas fa-times"></i> Reject</button>`
                    : "";
            const deactivateBtn =
                statusKey === "verified"
                    ? `<button type="button" class="org-action org-action--reject" id="orgDeactivateBtn"><i class="fas fa-ban"></i> Deactivate</button>`
                    : "";
            // Edit only after approval — not while still pending review.
            const editBtn =
                !isPendingApproval
                    ? `<button type="button" class="org-action org-action--edit" id="orgEditBtn"><i class="fas fa-pen"></i> Edit details</button>`
                    : "";
            actions.innerHTML = `${rejectBtn}${deactivateBtn}${verifyBtn}${editBtn}`;
            bindOrganizationActions();
            syncOrgEditButtonForTab(startTab);
        }
    }
    persistOrganizationDetail(data);
}

async function reloadOrganization(tab = "organization") {
    const snap = await getDoc(doc(db, "organizations", orgId));
    if (!snap.exists()) return;
    renderOrganization(snap.data(), tab);
}

async function saveOrganizationEdits() {
    const name = readEditValue("name");
    if (!name) {
        await adminAlert("Organization name is required.", { title: "Missing name" });
        return;
    }

    const websites = readMultiEditValues("orgWebsite");
    const emails = readMultiEditValues("orgEmail");
    const phones = readMultiEditValues("orgContactNumber");
    const address = readEditValue("completeAddress");
    const orgType = readEditValue("orgType");
    const orgScope = readEditValue("orgScope");
    const yearEstablished = readEditValue("yearEstablished");
    const username = sanitizeUsername(readEditValue("username"));
    const previousUsername = sanitizeUsername(currentOrgData?.username);
    const previousEmail = normalizeSignInEmail(currentOrgData?.email);
    const signInEmail = normalizeSignInEmail(readEditValue("signInEmail"));
    const inactivityMonthsRaw = Number(readEditValue("inactivityDeactivateMonths"));
    const inactivityDeactivateMonths = ORG_INACTIVITY_MONTH_OPTIONS.includes(
        inactivityMonthsRaw
    )
        ? inactivityMonthsRaw
        : orgInactivityMonths(currentOrgData);

    if (!orgType) {
        await adminAlert("Select an organization type.", { title: "Missing type" });
        return;
    }
    if (!orgScope) {
        await adminAlert("Select an organization scope.", { title: "Missing scope" });
        return;
    }
    if (!yearEstablished) {
        await adminAlert("Enter the year established.", { title: "Missing year" });
        return;
    }
    if (!username) {
        await adminAlert("Username is required.", { title: "Missing username" });
        return;
    }
    if (username !== previousUsername && (await isAdminOrgUsernameTaken(username, orgId))) {
        await adminAlert("This username is already used. Choose another.", {
            title: "Username taken",
        });
        return;
    }
    if (!SIGN_IN_EMAIL_RE.test(signInEmail)) {
        await adminAlert("Enter a valid sign-in email.", { title: "Invalid email" });
        return;
    }
    if (
        signInEmail !== previousEmail &&
        (await isAdminOrgSignInEmailTaken(signInEmail, orgId, previousEmail))
    ) {
        await adminAlert("This sign-in email is already used. Choose another.", {
            title: "Email taken",
        });
        return;
    }

    const previousName = String(
        currentOrgData?.name || currentOrgData?.orgName || ""
    ).trim();
    const payload = {
        name,
        orgName: name,
        orgDescription: readEditValue("orgDescription"),
        orgType,
        orgScope,
        yearEstablished,
        username,
        email: signInEmail,
        inactivityDeactivateMonths,
        orgWebsite: websites[0] || "",
        orgWebsites: websites,
        orgEmail: emails[0] || "",
        orgEmails: emails,
        orgContactNumber: phones[0] || "",
        orgContactNumbers: phones,
        phone: phones[0] || "",
        completeAddress: address,
        address,
        representative: (() => {
            const firstName = readEditValue("repFirstName");
            const lastName = readEditValue("repLastName");
            return {
                ...(currentOrgData?.representative || {}),
                firstName,
                lastName,
                fullName: [firstName, lastName].filter(Boolean).join(" "),
                position: readEditValue("repPosition"),
                email: readEditValue("repEmail"),
                contactNumber: readEditValue("repContactNumber"),
            };
        })(),
        updatedAt: serverTimestamp(),
    };

    const button = document.getElementById("orgSaveBtn");
    if (button) button.disabled = true;
    try {
        await syncOrgSignInEmailRegistry(orgId, previousEmail, signInEmail);
        await updateDoc(doc(db, "organizations", orgId), payload);
        await syncOrgUsernameRegistry(orgId, previousUsername, username);
        if (name !== previousName) {
            await syncOrganizationNameToSubmissions(orgId, name);
        }
        orgEditing = false;
        invalidateAdminCache(orgDetailKey());
        invalidateAdminCache(ADMIN_CACHE_KEYS.ORGANIZATIONS);
        await reloadOrganization(activeOrgTab());
        await adminAlert("Organization details were saved.", { title: "Saved" });
    } catch (error) {
        console.error("[ERROR] saveOrganizationEdits:", error);
        await adminAlert(
            error?.message || "Could not save organization details.",
            { title: "Save failed" }
        );
        if (button) button.disabled = false;
    }
}

function setStatus(message, isError = false) {
    const status = document.getElementById("orgPageStatus");
    const body = document.getElementById("orgPageBody");
    const footer = document.getElementById("orgPageFooter");
    if (body) body.hidden = true;
    if (footer) footer.hidden = true;
    if (!status) return;
    status.hidden = false;
    status.textContent = message;
    status.classList.toggle("is-error", isError);
}

async function loadOrganization() {
    if (!orgId) {
        setStatus("Organization not found.", true);
        return;
    }
    const cached = readAdminCache(orgDetailKey())?.payload;
    const bodyHtml = document.getElementById("orgPageBody")?.innerHTML || "";
    const hasRepLayout = bodyHtml.includes("org-rep-layout");
    const hasStaleRepAvatar = bodyHtml.includes("org-rep-avatar");
    const hasRepAuthUnderProfile =
        bodyHtml.includes("org-rep-left") &&
        bodyHtml.includes("org-rep-card--auth");
    const hasRepIdSidesRow = bodyHtml.includes("org-rep-id-sides");
    const hasOrgOverview = bodyHtml.includes("org-overview-layout");
    const hasVerificationDocs = bodyHtml.includes("org-ver-docs");
    const hasHistoryStyleMissions =
        bodyHtml.includes("col-location") &&
        bodyHtml.includes("mission-action-btn") &&
        /<th[^>]*>\s*Location\s*<\/th>/i.test(bodyHtml) &&
        !/>\s*Type\s*</i.test(bodyHtml);
    const canPaintCached =
        cached?.record &&
        detailBodyReady("orgPageBody") &&
        hasRepLayout &&
        !hasStaleRepAvatar &&
        hasRepAuthUnderProfile &&
        hasRepIdSidesRow &&
        hasOrgOverview &&
        hasVerificationDocs &&
        hasHistoryStyleMissions;

    // Paint quickly from cache/list, then always refresh from Firestore so
    // verificationReviewHistory / previous reasons are present.
    if (canPaintCached) {
        restoreOrganizationPage(cached.record);
    } else if (cached?.record) {
        renderOrganization(cached.record);
    } else {
        const listed = readAdminCache(ADMIN_CACHE_KEYS.ORGANIZATIONS)?.payload;
        const fromList = Array.isArray(listed)
            ? listed.find((item) => item.id === orgId)
            : null;
        if (fromList) {
            renderOrganization(fromList);
        } else if (!detailBodyReady("orgPageBody")) {
            setStatus("Loading organization…");
        }
    }

    try {
        const snap = await getDoc(doc(db, "organizations", orgId));
        if (!snap.exists()) {
            if (!detailBodyReady("orgPageBody")) {
                setStatus("Organization not found.", true);
            }
            return;
        }
        const live = snap.data() || {};
        const tab = activeOrgTab();
        renderOrganization(live, tab);
    } catch (error) {
        console.error(error);
        if (!detailBodyReady("orgPageBody")) {
            setStatus("Could not load organization.", true);
        }
    }
}

async function setOrganizationVerification(status, rejectionReason = "") {
    const ref = doc(db, "organizations", orgId);
    const adminUid = auth.currentUser?.uid || null;
    const snap = await getDoc(ref);
    const existing = snap.exists() ? snap.data() : currentOrgData || {};
    const at = new Date().toISOString();

    if (status === ORG_VERIFICATION_STATUS.APPROVED) {
        await updateDoc(ref, {
            verified: true,
            verificationStatus: ORG_VERIFICATION_STATUS.APPROVED,
            verifiedAt: serverTimestamp(),
            verifiedBy: adminUid,
            previouslyVerified: true,
            lastActiveAt: at,
            rejectedAt: deleteField(),
            rejectionReason: deleteField(),
            deactivatedAt: deleteField(),
            ...orgPreviousReviewReasonPatch(existing),
            verificationReviewHistory: appendOrgVerificationReviewHistory(
                existing,
                {
                    action: "verified",
                    reason: "Organization verified by admin.",
                    at,
                    by: adminUid || "",
                }
            ),
        });
        return;
    }

    if (
        status === ORG_VERIFICATION_STATUS.REJECTED ||
        status === ORG_VERIFICATION_STATUS.DEACTIVATED
    ) {
        const reason = String(rejectionReason || "").trim();
        const action =
            status === ORG_VERIFICATION_STATUS.DEACTIVATED
                ? "deactivated"
                : "rejected";
        const patch = {
            verified: false,
            verificationStatus: status,
            rejectedAt: serverTimestamp(),
            verifiedBy: adminUid,
            rejectionReason: reason || deleteField(),
            verificationReviewHistory: appendOrgVerificationReviewHistory(
                existing,
                {
                    action,
                    reason,
                    at,
                    by: adminUid || "",
                }
            ),
        };
        if (status === ORG_VERIFICATION_STATUS.DEACTIVATED) {
            patch.deactivatedAt = serverTimestamp();
        } else {
            patch.deactivatedAt = deleteField();
        }
        await updateDoc(ref, patch);
    }
}

function openOverlay(id) {
    const overlay = document.getElementById(id);
    if (!overlay) return;
    overlay.hidden = false;
    overlay.classList.add("is-open");
}

function closeOverlay(id) {
    const overlay = document.getElementById(id);
    if (!overlay) return;
    overlay.hidden = true;
    overlay.classList.remove("is-open");
}

async function verifyOrganization(orgName) {
    const button = document.getElementById("orgVerifyBtn");
    if (button) button.disabled = true;
    try {
        await setOrganizationVerification(ORG_VERIFICATION_STATUS.APPROVED);
        invalidateAdminCache(orgDetailKey());
        invalidateAdminCache(ADMIN_CACHE_KEYS.ORGANIZATIONS);
        await loadOrganization();
        const message = document.getElementById("orgVerifySuccessMessage");
        const name = String(orgName || "").trim();
        if (message) {
            message.textContent = name
                ? `${name} has been verified successfully. They can now sign in to the organization dashboard.`
                : "The organization has been verified successfully. They can now sign in to the dashboard.";
        }
        openOverlay("orgVerifySuccessModal");
    } catch (error) {
        console.error(error);
        await adminAlert("Could not verify organization.", { title: "Verify failed" });
        if (button) button.disabled = false;
    }
}

function syncOrgRejectModalCopy(mode = orgRejectModalMode) {
    const title = document.getElementById("orgRejectModalTitle");
    const help = document.getElementById("orgRejectModalHelp");
    const confirm = document.getElementById("orgRejectConfirm");
    const reasonInput = document.getElementById("orgRejectReasonInput");
    const reasonLabel = document.getElementById("orgRejectReasonLabel");
    const err = document.getElementById("orgRejectReasonError");
    const isDeactivate = mode === "deactivate";
    if (title) {
        title.textContent = isDeactivate
            ? "Deactivate organization"
            : "Reject organization";
    }
    if (help) {
        help.textContent = isDeactivate
            ? "Deactivate this organization? They will not be able to sign in until an administrator verifies them again."
            : "Reject this organization registration? They will not be able to sign in until an administrator approves them again.";
    }
    if (confirm) {
        confirm.textContent = isDeactivate
            ? "Deactivate organization"
            : "Reject organization";
    }
    if (reasonLabel) {
        reasonLabel.textContent = isDeactivate ? "Reason (required)" : "Reason (optional)";
    }
    if (reasonInput) {
        reasonInput.required = isDeactivate;
        reasonInput.placeholder = isDeactivate
            ? "e.g. Prolonged inactivity, policy violation…"
            : "e.g. Incomplete registration details…";
    }
    if (err) {
        err.hidden = true;
        err.textContent = "";
    }
}

function openRejectModal(mode = "reject") {
    orgRejectModalMode = mode === "deactivate" ? "deactivate" : "reject";
    syncOrgRejectModalCopy(orgRejectModalMode);
    const textarea = document.getElementById("orgRejectReasonInput");
    if (textarea) textarea.value = "";
    openOverlay("orgRejectModal");
    textarea?.focus();
}

async function confirmReject() {
    const textarea = document.getElementById("orgRejectReasonInput");
    const err = document.getElementById("orgRejectReasonError");
    const reason = String(textarea?.value || "").trim();
    const mode = orgRejectModalMode;
    if (mode === "deactivate" && !reason) {
        if (err) {
            err.hidden = false;
            err.textContent = "A deactivation reason is required.";
        }
        textarea?.focus();
        return;
    }
    if (err) {
        err.hidden = true;
        err.textContent = "";
    }
    closeOverlay("orgRejectModal");
    orgRejectModalMode = "reject";
    syncOrgRejectModalCopy("reject");
    try {
        await setOrganizationVerification(
            mode === "deactivate"
                ? ORG_VERIFICATION_STATUS.DEACTIVATED
                : ORG_VERIFICATION_STATUS.REJECTED,
            reason
        );
        invalidateAdminCache(orgDetailKey());
        invalidateAdminCache(ADMIN_CACHE_KEYS.ORGANIZATIONS);
        orgEditing = false;
        await loadOrganization();
    } catch (error) {
        console.error(error);
        await adminAlert(
            mode === "deactivate"
                ? "Could not deactivate organization. Please try again."
                : "Could not reject organization. Please try again.",
            {
                title: mode === "deactivate" ? "Deactivate failed" : "Reject failed",
            }
        );
    }
}

document.getElementById("orgVerifySuccessOk")?.addEventListener("click", () => {
    closeOverlay("orgVerifySuccessModal");
});
document.getElementById("orgVerifySuccessModal")?.addEventListener("click", (event) => {
    if (event.target === event.currentTarget) closeOverlay("orgVerifySuccessModal");
});
function closeRejectModal() {
    closeOverlay("orgRejectModal");
    orgRejectModalMode = "reject";
    syncOrgRejectModalCopy("reject");
}

document.getElementById("orgRejectCancel")?.addEventListener("click", closeRejectModal);
document.getElementById("orgRejectConfirm")?.addEventListener("click", confirmReject);
document.getElementById("orgRejectModal")?.addEventListener("click", (event) => {
    if (event.target === event.currentTarget) closeRejectModal();
});
document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    closeRejectModal();
    closeOverlay("orgVerifySuccessModal");
});

document.addEventListener("click", (event) => {
    if (event.target.closest("a, button")) return;
    const row = event.target.closest("#orgMissionsTableBody tr");
    const href = row?.querySelector("a.btn-outline-info")?.getAttribute("href");
    if (href) window.location.href = href;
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
    await loadOrganization();
});
