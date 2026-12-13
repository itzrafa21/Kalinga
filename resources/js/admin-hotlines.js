import { auth, db } from "./firebase.js";
import "./admin-theme.js";
import { adminAlert, adminConfirm } from "./admin-dialog.js";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc, setDoc, serverTimestamp, deleteField } from "firebase/firestore";
import { SEED_HOTLINE_CATEGORIES } from "./hotlines-seed.js";
import {
    hotlineContactHasValue,
    parseHotlineCoords,
    readHotlinesFromDocData,
} from "./hotlines-data.js";
import { initLocationMap } from "./mission-map.js";
import { ensureMapbox } from "./lazy-cdn.js";

const SEED_HOTLINE_IDS = new Set(SEED_HOTLINE_CATEGORIES.map((c) => c.id));

function isOnlyAutoSeedHotlines(hotlines) {
    if (!Array.isArray(hotlines) || hotlines.length === 0) return false;
    return hotlines.every((c) => SEED_HOTLINE_IDS.has(c.id));
}

const HOTLINES_DOC = ["platform_config", "hotlines"];

/** @type {import('./hotlines-data.js').HotlineEntry[]} */
let hotlineCategories = [];

/** @type {Map<string, { map: import("mapbox-gl").Map, resize: () => void, restorePin: () => Promise<void>, destroy?: () => void }>} */
const hotlineMapApis = new Map();

/** @type {{ map: import("mapbox-gl").Map, resize: () => void, restorePin: () => Promise<void>, destroy?: () => void } | null} */
let createHotlineMapApi = null;

/** Guards overlapping async map inits when opening the add form repeatedly. */
let createHotlineMapToken = 0;

document.addEventListener("DOMContentLoaded", () => {
    checkAdminAuth();
    wireAddHotlineModal();

    document.getElementById("hotlineSearchInput")?.addEventListener("input", (e) => {
        const q = String(e.target.value || "").trim().toLowerCase();
        document.querySelectorAll("#hotline-categories .hotline-row").forEach((row) => {
            const categoryId = row.dataset.categoryId;
            const cat = getCategoryById(categoryId);
            if (!q || !cat) {
                row.hidden = false;
                return;
            }
            const haystack = [
                cat.name,
                cat.location,
                getHotlineType(cat),
                ...(cat.numbers || []).flatMap((n) => [n.label, n.number]),
            ]
                .filter(Boolean)
                .join(" ")
                .toLowerCase();
            row.hidden = !haystack.includes(q);
        });
    });
});

function checkAdminAuth() {
    onAuthStateChanged(auth, async (user) => {
        if (!user) {
            window.location.href = "/admin/login";
            return;
        }
        if (
            !user.email.includes("@admin.kalinga.com") &&
            !user.email.includes("admin@")
        ) {
            await adminAlert("Access denied. Admin credentials required.", {
                title: "Access denied",
            });
            window.location.href = "/admin/login";
            return;
        }
        const email = user.email;
        const top = document.getElementById("adminEmail");
        const side = document.getElementById("adminEmailSidebar");
        if (top) top.textContent = email;
        if (side) side.textContent = email;
        loadHotlinesFromFirestore();
    });
}

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function slugId(name) {
    const base = String(name)
        .trim()
        .replace(/\s+/g, "-")
        .replace(/[^a-zA-Z0-9-]/g, "")
        .toLowerCase();
    return base || `id-${Date.now()}`;
}

function uniqueCategoryId(base) {
    let id = base;
    let n = 1;
    const ids = new Set(hotlineCategories.map((c) => c.id));
    while (ids.has(id)) id = `${base}-${n++}`;
    return id;
}

function telHref(number) {
    return `tel:${String(number).replace(/[^\d+]/g, "")}`;
}

function sanitizeContactNumber(value) {
    return String(value || "").replace(/\D+/g, "");
}

function contactValueHtml(num) {
    const number = sanitizeContactNumber(num.number);
    if (number) {
        return `<a href="${telHref(number)}" class="number-value">${escapeHtml(number)}</a>`;
    }
    return `<span class="number-value number-missing">No number yet</span>`;
}

function contactsCellHtml(cat) {
    const numbers = [...(cat?.numbers || [])]
        .filter(hotlineContactHasValue)
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    if (!numbers.length) {
        return `<span class="number-value number-missing">No number yet</span>`;
    }
    return `<div class="hotline-number-list">${numbers
        .map((num) => {
            const label = String(num.label || "").trim();
            return `<div class="hotline-number-item">
          ${label ? `<span class="number-label">${escapeHtml(label)}</span>` : ""}
          ${contactValueHtml(num)}
        </div>`;
        })
        .join("")}</div>`;
}

function uniqueNumberId(categoryNumbers, base) {
    let id = base || `contact-${Date.now()}`;
    let n = 1;
    const ids = new Set((categoryNumbers || []).map((num) => num.id));
    while (ids.has(id)) id = `${base}-${n++}`;
    return id;
}

function renderModalContactRows(contacts = [{ id: "", label: "Main line", number: "" }]) {
    const list = document.getElementById("nc-contacts-list");
    if (!list) return;
    const rows = contacts.length
        ? contacts
        : [{ id: "", label: "Main line", number: "" }];
    list.innerHTML = rows
        .map((contact, index) => {
            const label = String(
                contact.label || (index === 0 ? "Main line" : `Contact ${index + 1}`)
            );
            const number = String(contact.number || "");
            const canRemove = rows.length > 1;
            return `<div class="hotline-contact-row" data-contact-row>
          <input type="text" data-contact-label placeholder="Label (optional)" value="${escapeHtml(label)}" aria-label="Contact label" autocomplete="off">
          <input type="text" data-contact-number inputmode="numeric" pattern="[0-9]*" placeholder="Contact number" value="${escapeHtml(sanitizeContactNumber(number))}" aria-label="Contact number" autocomplete="off" required>
          <button type="button" class="hotline-contact-remove" data-remove-contact ${canRemove ? "" : "disabled"} aria-label="Remove contact">
            <i class="ti ti-trash" style="font-size:14px" aria-hidden="true"></i>
          </button>
        </div>`;
        })
        .join("");
    syncModalContactRemoveState();
}

function syncModalContactRemoveState() {
    const rows = document.querySelectorAll("#nc-contacts-list [data-contact-row]");
    rows.forEach((row) => {
        const btn = row.querySelector("[data-remove-contact]");
        if (btn) btn.disabled = rows.length <= 1;
    });
}

function collectModalContacts() {
    return Array.from(document.querySelectorAll("#nc-contacts-list [data-contact-row]"))
        .map((row, index) => {
            const label =
                row.querySelector("[data-contact-label]")?.value.trim() ||
                (index === 0 ? "Main line" : `Contact ${index + 1}`);
            const number = sanitizeContactNumber(
                row.querySelector("[data-contact-number]")?.value || ""
            );
            return {
                label,
                number,
                active: true,
                sortOrder: index,
            };
        })
        .filter((c) => c.number);
}

function addModalContactRow() {
    const current = Array.from(
        document.querySelectorAll("#nc-contacts-list [data-contact-row]")
    ).map((row, index) => ({
        label:
            row.querySelector("[data-contact-label]")?.value.trim() ||
            (index === 0 ? "Main line" : `Contact ${index + 1}`),
        number: sanitizeContactNumber(
            row.querySelector("[data-contact-number]")?.value || ""
        ),
    }));
    current.push({
        label: `Contact ${current.length + 1}`,
        number: "",
    });
    renderModalContactRows(current);
    const rows = document.querySelectorAll("#nc-contacts-list [data-contact-row]");
    rows[rows.length - 1]?.querySelector("[data-contact-number]")?.focus();
}

function sortCategories(categories) {
    return [...categories]
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
        .map((c) => ({
            ...c,
            numbers: [...(c.numbers || [])].sort(
                (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
            ),
        }));
}

function getPrimaryNumber(cat) {
    const numbers = [...(cat?.numbers || [])].sort(
        (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
    );
    return (
        numbers.find((n) => hotlineContactHasValue(n) && n.active !== false) ||
        numbers.find((n) => hotlineContactHasValue(n)) ||
        numbers[0] ||
        null
    );
}

function getHotlineType(cat) {
    const typed = String(cat?.type || "").trim();
    if (typed) return typed;
    const primary = getPrimaryNumber(cat);
    return String(primary?.label || "").trim() || "—";
}

function updateMainStatusPills(categoryId) {
    const row = document.getElementById("cat-" + categoryId);
    const cat = getCategoryById(categoryId);
    if (!row || !cat) return;

    const isActive = cat.active !== false;
    const catPill = row.querySelector(".cat-status-pill");
    if (catPill) {
        catPill.textContent = isActive ? "Active" : "Hidden";
        catPill.classList.toggle("bp-green", isActive);
        catPill.classList.toggle("bp-gray", !isActive);
    }

    const typeEl = row.querySelector(".hotline-type");
    if (typeEl) typeEl.textContent = getHotlineType(cat);

    const numberCell = row.querySelector(".hotline-number-cell");
    if (numberCell) numberCell.innerHTML = contactsCellHtml(cat);
}

function destroyHotlineMaps() {
    Array.from(hotlineMapApis.keys()).forEach((categoryId) => {
        const api = hotlineMapApis.get(categoryId);
        if (!api) return;
        try {
            if (typeof api.destroy === "function") api.destroy();
            else api.map?.remove();
        } catch {
            /* ignore */
        }
        hotlineMapApis.delete(categoryId);
    });
}

function createCategoryCardElement(cat) {
    const isActive = cat.active !== false;
    const typeLabel = getHotlineType(cat);

    const row = document.createElement("tr");
    row.className = "hotline-row";
    row.id = "cat-" + cat.id;
    row.dataset.categoryId = cat.id;

    row.innerHTML = `
      <td>
        <div class="hotline-agency">
          <div class="hotline-agency-text">
            <div class="category-name">${escapeHtml(cat.name)}</div>
            ${cat.location ? `<p class="category-location">${escapeHtml(cat.location)}</p>` : `<p class="category-location" hidden></p>`}
          </div>
        </div>
      </td>
      <td class="hotline-type">${escapeHtml(typeLabel)}</td>
      <td class="hotline-number-cell">${contactsCellHtml(cat)}</td>
      <td class="col-status">
        <div class="hotline-status">
          <span class="badge-pill ${isActive ? "bp-green" : "bp-gray"} cat-status-pill">${isActive ? "Active" : "Hidden"}</span>
        </div>
      </td>
      <td class="col-actions hotline-controls">
        <div class="cfg-right">
          <div class="toggle cat-toggle ${isActive ? "on" : ""}" role="switch" aria-checked="${isActive}" tabindex="0" aria-label="Toggle agency active"></div>
          <button type="button" class="btn btn-edit btn-sm" data-edit-category aria-label="Edit agency"><i class="ti ti-pencil" style="font-size:12px"></i></button>
          <button type="button" class="btn btn-r btn-sm" data-remove-category aria-label="Remove agency"><i class="ti ti-trash" style="font-size:12px"></i></button>
        </div>
      </td>`;

    return row;
}

function renderHotlineCategories(categories) {
    destroyHotlineMaps();
    hotlineCategories = sortCategories(categories);
    const root = document.getElementById("hotline-categories");
    const empty = document.getElementById("hotline-empty");
    const tableWrap = document.querySelector(".hotline-table-wrap");
    if (!root) return;

    root.innerHTML = "";

    if (hotlineCategories.length === 0) {
        if (empty) empty.hidden = false;
        if (tableWrap) tableWrap.hidden = true;
    } else {
        if (empty) empty.hidden = true;
        if (tableWrap) tableWrap.hidden = false;
        hotlineCategories.forEach((cat) => {
            root.appendChild(createCategoryCardElement(cat));
        });
    }

    bindAllCategoryCards();
}

function getCategoryById(id) {
    return hotlineCategories.find((c) => c.id === id);
}

function bindCategoryCard(card) {
    const categoryId = card.dataset.categoryId;

    card.querySelector(".cat-toggle")?.addEventListener("click", (e) => {
        const toggle = e.currentTarget;
        toggle.classList.toggle("on");
        const on = toggle.classList.contains("on");
        toggle.setAttribute("aria-checked", on ? "true" : "false");
        const cat = getCategoryById(categoryId);
        if (cat) cat.active = on;
        updateMainStatusPills(categoryId);
        persistHotlines();
    });

    card.querySelector("[data-edit-category]")?.addEventListener("click", () =>
        toggleCategoryEdit(categoryId)
    );
    card.querySelector("[data-remove-category]")?.addEventListener("click", () =>
        removeCategory(categoryId)
    );
}

function bindAllCategoryCards() {
    document.querySelectorAll("#hotline-categories .hotline-row").forEach(bindCategoryCard);
}

function destroyCreateHotlineMap() {
    createHotlineMapToken += 1;
    if (!createHotlineMapApi) return;
    try {
        if (typeof createHotlineMapApi.destroy === "function") {
            createHotlineMapApi.destroy();
        } else {
            createHotlineMapApi.map?.remove();
        }
    } catch {
        /* ignore */
    }
    createHotlineMapApi = null;
}

async function initCreateHotlineMap() {
    if (!document.getElementById("nc-map")) return;

    const token = ++createHotlineMapToken;
    // Only one live Mapbox instance at a time — frees WebGL before creating another.
    destroyHotlineMaps();
    destroyCreateHotlineMap();
    // destroyCreateHotlineMap bumped the token; keep this init as the current one.
    createHotlineMapToken = token;

    const ready = await ensureMapbox();
    if (!ready) {
        console.error("[ERROR] mapboxgl is not loaded for new hotline form");
        return;
    }
    if (token !== createHotlineMapToken || !document.getElementById("nc-map")) return;

    createHotlineMapApi = initLocationMap({
        map: "nc-map",
        search: "nc-search",
        suggestions: "nc-suggestions",
        location: "nc-location",
        latitude: "nc-lat",
        longitude: "nc-lng",
        restoreGlobalName: "restoreCreateHotlineMapPin",
        autoInit: false,
    });
    requestAnimationFrame(() => {
        if (token !== createHotlineMapToken) return;
        createHotlineMapApi?.resize();
        void createHotlineMapApi?.restorePin?.();
    });
}

function setAddHotlineError(message = "") {
    const el = document.getElementById("addHotlineError");
    if (el) el.textContent = message || "";
}

function resetHotlineModalFields() {
    document.getElementById("addHotlineForm")?.reset();
    ["nc-edit-key", "nc-name", "nc-search", "nc-location", "nc-lat", "nc-lng"].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.value = "";
    });
    renderModalContactRows([{ id: "", label: "Main line", number: "" }]);
    setAddHotlineError("");
}

function setHotlineModalChrome({ editing = false } = {}) {
    const title = document.getElementById("addHotlineModalTitle");
    const sub = document.getElementById("addHotlineModalSub");
    const submit = document.getElementById("categoryAddConfirmBtn");
    if (title) title.textContent = editing ? "Edit emergency hotline" : "Add emergency hotline";
    if (sub) {
        sub.textContent = editing
            ? "Update this agency’s contact numbers and map pin."
            : "Add an agency with contact numbers and a map pin.";
    }
    if (submit) submit.textContent = editing ? "Save changes" : "Add emergency hotline";
}

function openHotlineModal() {
    const overlay = document.getElementById("addHotlineModal");
    if (!overlay) return;
    destroyHotlineMaps();
    overlay.hidden = false;
    overlay.classList.add("is-open");
    document.getElementById("nc-name")?.focus();
    requestAnimationFrame(() => {
        void initCreateHotlineMap();
    });
}

function showAddCategoryForm() {
    resetHotlineModalFields();
    setHotlineModalChrome({ editing: false });
    openHotlineModal();
}

function showEditCategoryForm(categoryId) {
    const cat = getCategoryById(categoryId);
    if (!cat) return;

    resetHotlineModalFields();
    setHotlineModalChrome({ editing: true });

    const coords = parseHotlineCoords(cat.latitude, cat.longitude);
    const editKey = document.getElementById("nc-edit-key");
    const nameEl = document.getElementById("nc-name");
    const locationEl = document.getElementById("nc-location");
    const latEl = document.getElementById("nc-lat");
    const lngEl = document.getElementById("nc-lng");
    const searchEl = document.getElementById("nc-search");

    if (editKey) editKey.value = categoryId;
    if (nameEl) nameEl.value = cat.name || "";
    if (locationEl) locationEl.value = cat.location || "";
    if (latEl) latEl.value = coords.latitude != null ? String(coords.latitude) : "";
    if (lngEl) lngEl.value = coords.longitude != null ? String(coords.longitude) : "";
    if (searchEl) searchEl.value = cat.location || "";

    const contacts = [...(cat.numbers || [])]
        .filter(hotlineContactHasValue)
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    renderModalContactRows(
        contacts.length
            ? contacts
            : [{ id: "", label: "Main line", number: "" }]
    );

    openHotlineModal();
}

function hideAddCategoryForm() {
    destroyCreateHotlineMap();
    const overlay = document.getElementById("addHotlineModal");
    if (overlay) {
        overlay.classList.remove("is-open");
        overlay.hidden = true;
    }
    resetHotlineModalFields();
    setHotlineModalChrome({ editing: false });
}

function wireAddHotlineModal() {
    const overlay = document.getElementById("addHotlineModal");
    const form = document.getElementById("addHotlineForm");
    if (!overlay || overlay.dataset.wired === "1") return;
    overlay.dataset.wired = "1";

    document.getElementById("categoryAddBtn")?.addEventListener("click", () =>
        showAddCategoryForm()
    );
    document.getElementById("categoryAddCancelBtn")?.addEventListener("click", () =>
        hideAddCategoryForm()
    );
    document.getElementById("addHotlineCloseX")?.addEventListener("click", () =>
        hideAddCategoryForm()
    );
    document.getElementById("ncAddContactBtn")?.addEventListener("click", () =>
        addModalContactRow()
    );
    document.getElementById("nc-contacts-list")?.addEventListener("click", (e) => {
        const removeBtn = e.target.closest("[data-remove-contact]");
        if (!removeBtn || removeBtn.disabled) return;
        const row = removeBtn.closest("[data-contact-row]");
        row?.remove();
        syncModalContactRemoveState();
    });
    document.getElementById("nc-contacts-list")?.addEventListener("input", (e) => {
        const input = e.target.closest("[data-contact-number]");
        if (!input) return;
        const cleaned = sanitizeContactNumber(input.value);
        if (input.value !== cleaned) input.value = cleaned;
    });
    document.getElementById("nc-contacts-list")?.addEventListener("paste", (e) => {
        const input = e.target.closest("[data-contact-number]");
        if (!input) return;
        e.preventDefault();
        const pasted = sanitizeContactNumber(
            e.clipboardData?.getData("text") || ""
        );
        const start = input.selectionStart ?? input.value.length;
        const end = input.selectionEnd ?? input.value.length;
        const next = sanitizeContactNumber(
            input.value.slice(0, start) + pasted + input.value.slice(end)
        );
        input.value = next;
        const cursor = Math.min(start + pasted.length, next.length);
        input.setSelectionRange(cursor, cursor);
    });
    overlay.addEventListener("click", (e) => {
        if (e.target === overlay) hideAddCategoryForm();
    });
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && overlay.classList.contains("is-open")) {
            hideAddCategoryForm();
        }
    });
    form?.addEventListener("submit", (e) => {
        e.preventDefault();
        void addCategoryFromForm();
    });
    renderModalContactRows([{ id: "", label: "Main line", number: "" }]);
}

async function addCategoryFromForm() {
    const editKey = document.getElementById("nc-edit-key")?.value?.trim() || "";
    const name = document.getElementById("nc-name")?.value.trim();
    const contacts = collectModalContacts();
    const location = document.getElementById("nc-location")?.value.trim() || "";
    const coords = parseHotlineCoords(
        document.getElementById("nc-lat")?.value,
        document.getElementById("nc-lng")?.value
    );

    if (!name) {
        setAddHotlineError("Agency name is required.");
        document.getElementById("nc-name")?.focus();
        return;
    }
    if (!contacts.length) {
        setAddHotlineError("Add at least one contact number.");
        document
            .querySelector("#nc-contacts-list [data-contact-number]")
            ?.focus();
        return;
    }
    if (coords.latitude == null || coords.longitude == null) {
        setAddHotlineError("Pin the hotline location on the map.");
        document.getElementById("nc-search")?.focus();
        return;
    }

    // Keep contact ids unique within this agency.
    const usedIds = new Set();
    const numbers = contacts.map((contact, index) => {
        let id = slugId(contact.label) || `contact-${index + 1}`;
        if (usedIds.has(id)) id = uniqueNumberId([...usedIds].map((x) => ({ id: x })), id);
        usedIds.add(id);
        return {
            id,
            label: contact.label,
            number: contact.number,
            active: true,
            sortOrder: index,
        };
    });

    if (editKey) {
        const cat = getCategoryById(editKey);
        if (!cat) {
            setAddHotlineError("Hotline not found.");
            return;
        }
        cat.name = name;
        cat.location = location;
        cat.latitude = coords.latitude;
        cat.longitude = coords.longitude;
        cat.numbers = numbers;
        delete cat.description;
        renderHotlineCategories(hotlineCategories);
        hideAddCategoryForm();
        persistHotlines();
        flashSaved();
        return;
    }

    const id = uniqueCategoryId(slugId(name));
    hotlineCategories.push({
        id,
        name,
        location,
        latitude: coords.latitude,
        longitude: coords.longitude,
        active: true,
        sortOrder: hotlineCategories.length,
        numbers,
    });
    renderHotlineCategories(hotlineCategories);
    hideAddCategoryForm();
    void saveHotlinesToFirestore({ silent: false });
}

async function removeCategory(categoryId) {
    const cat = getCategoryById(categoryId);
    const ok = await adminConfirm(
        `Remove "${cat?.name || "this organization"}" and all of its contacts?`,
        {
            title: "Remove organization",
            confirmLabel: "Remove",
            danger: true,
        }
    );
    if (!ok) return;
    hotlineCategories = hotlineCategories.filter((c) => c.id !== categoryId);
    renderHotlineCategories(hotlineCategories);
    persistHotlines();
}

function startCategoryEdit(categoryId) {
    showEditCategoryForm(categoryId);
}

function cancelCategoryEdit(categoryId) {
    if (document.getElementById("nc-edit-key")?.value === categoryId) {
        hideAddCategoryForm();
    }
}

function toggleCategoryEdit(categoryId) {
    showEditCategoryForm(categoryId);
}

function normalizeCategory(cat, i) {
    const { description, ...rest } = cat;
    const coords = parseHotlineCoords(cat.latitude, cat.longitude);
    return {
        ...rest,
        location: String(cat.location || description || "").trim(),
        latitude: coords.latitude,
        longitude: coords.longitude,
        sortOrder: i,
        numbers: (cat.numbers || [])
            .map((num, j) => {
                const { email: _email, ...rest } = num;
                return {
                    ...rest,
                    number: sanitizeContactNumber(num.number),
                    sortOrder: j,
                };
            })
            .filter(hotlineContactHasValue),
    };
}

function collectCategoriesFromState() {
    return sortCategories(hotlineCategories).map(normalizeCategory);
}

function flashSaved() {
    const toast = document.getElementById("hotlinesSaveToast");
    if (!toast) return;
    toast.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => {
        toast.hidden = true;
    }, 2500);
}

async function saveHotlinesToFirestore(options = {}) {
    const { silent = false } = options;
    const hotlines = collectCategoriesFromState();
    hotlineCategories = hotlines;
    try {
        // Single doc: platform_config/hotlines — field is `hotlines[]`, not a collection.
        // Clear legacy `categories` / `items` so Firestore stays clean.
        await setDoc(
            doc(db, ...HOTLINES_DOC),
            {
                hotlines,
                categories: deleteField(),
                items: deleteField(),
                updatedAt: serverTimestamp(),
            },
            { merge: true }
        );
        console.log(
            "[SUCCESS] Hotlines saved to Firestore platform_config/hotlines:",
            hotlines.length,
            "entries"
        );
        if (!silent) flashSaved();
        return true;
    } catch (err) {
        console.error("[ERROR] save hotlines:", err);
        await adminAlert(
            "Could not save hotlines to Firestore. Sign in as admin and check rules for platform_config/hotlines.\n\n" +
                (err?.message || String(err)),
            { title: "Save failed" }
        );
        return false;
    }
}

function persistHotlines() {
    void saveHotlinesToFirestore({ silent: true });
}

async function saveEmptyHotlinesDoc() {
    await setDoc(
        doc(db, ...HOTLINES_DOC),
        {
            hotlines: [],
            categories: deleteField(),
            items: deleteField(),
            updatedAt: serverTimestamp(),
        },
        { merge: true }
    );
    return [];
}

async function normalizeLoadedData(data) {
    const list = readHotlinesFromDocData(data || {});
    if (list.length > 0) {
        // Clear old auto-seeded sample hotlines so admins can enter real details.
        if (isOnlyAutoSeedHotlines(list)) {
            return saveEmptyHotlinesDoc();
        }
        const normalized = list.map((cat, i) => normalizeCategory(cat, i));
        // Migrate legacy categories/items → hotlines on load.
        if (
            Array.isArray(data?.categories) ||
            Array.isArray(data?.items) ||
            !Array.isArray(data?.hotlines)
        ) {
            await setDoc(
                doc(db, ...HOTLINES_DOC),
                {
                    hotlines: normalized,
                    categories: deleteField(),
                    items: deleteField(),
                    updatedAt: serverTimestamp(),
                },
                { merge: true }
            );
        }
        return normalized;
    }
    // Do not auto-seed sample hotlines — admins add their own.
    return saveEmptyHotlinesDoc();
}

async function loadHotlinesFromFirestore() {
    try {
        const ref = doc(db, ...HOTLINES_DOC);
        const snap = await getDoc(ref);
        const hotlines = snap.exists()
            ? await normalizeLoadedData(snap.data())
            : await normalizeLoadedData({});
        renderHotlineCategories(hotlines);
    } catch (err) {
        console.warn("[WARN] load hotlines:", err);
        renderHotlineCategories([]);
    }
}
