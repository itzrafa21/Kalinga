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

    document.getElementById("categoryAddBtn")?.addEventListener("click", () =>
        showAddCategoryForm()
    );
    document.getElementById("categoryAddConfirmBtn")?.addEventListener("click", () =>
        addCategoryFromForm()
    );
    document.getElementById("categoryAddCancelBtn")?.addEventListener("click", () =>
        hideAddCategoryForm()
    );
    document.getElementById("hotlineSearchInput")?.addEventListener("input", (e) => {
        const q = String(e.target.value || "").trim().toLowerCase();
        document.querySelectorAll("#hotline-categories .hotline-row").forEach((row) => {
            const categoryId = row.dataset.categoryId;
            const detail = getDetailRow(categoryId);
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
            const match = haystack.includes(q);
            row.hidden = !match;
            if (detail && !match) {
                detail.hidden = true;
                row.classList.remove("is-expanded");
                const expandBtn = row.querySelector("[data-expand]");
                if (expandBtn) expandBtn.setAttribute("aria-expanded", "false");
            }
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

function uniqueNumberId(category, base) {
    let id = base;
    let n = 1;
    const ids = new Set((category.numbers || []).map((num) => num.id));
    while (ids.has(id)) id = `${base}-${n++}`;
    return id;
}

function telHref(number) {
    return `tel:${String(number).replace(/[^\d+]/g, "")}`;
}

function contactValueHtml(num) {
    const number = String(num.number || "").trim();
    if (number) {
        return `<a href="${telHref(number)}" class="number-value">${escapeHtml(number)}</a>`;
    }
    return `<span class="number-value number-missing">No number yet</span>`;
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

function getDetailRow(categoryId) {
    if (!categoryId) return null;
    return document.querySelector(
        `#hotline-categories .hotline-detail-row[data-category-id="${CSS.escape(categoryId)}"]`
    );
}

function setRowExpanded(categoryId, expanded) {
    const row = document.getElementById("cat-" + categoryId);
    const detail = getDetailRow(categoryId);
    if (!row || !detail) return;
    row.classList.toggle("is-expanded", expanded);
    detail.hidden = !expanded;
    const expandBtn = row.querySelector("[data-expand]");
    if (expandBtn) expandBtn.setAttribute("aria-expanded", expanded ? "true" : "false");
}

function toggleRowExpand(categoryId) {
    const row = document.getElementById("cat-" + categoryId);
    if (!row) return;
    setRowExpanded(categoryId, !row.classList.contains("is-expanded"));
}

function createNumberRowHtml(categoryId, num) {
    const isActive = num.active !== false;
    return `
      <div class="number-row" data-category-id="${escapeHtml(categoryId)}" data-number-id="${escapeHtml(num.id)}">
        <div class="number-main">
          <span class="number-label">${escapeHtml(num.label)}</span>
          <div class="number-contacts">${contactValueHtml(num)}</div>
        </div>
        <div class="cfg-right">
          <span class="badge-pill ${isActive ? "bp-green" : "bp-gray"} num-status-pill">${isActive ? "Shown" : "Hidden"}</span>
          <div class="toggle num-toggle ${isActive ? "on" : ""}" role="switch" aria-checked="${isActive}" tabindex="0"></div>
          <button type="button" class="btn btn-edit btn-sm" data-edit-number aria-label="Edit contact"><i class="ti ti-pencil" style="font-size:12px"></i></button>
          <button type="button" class="btn btn-r btn-sm" data-remove-number aria-label="Remove contact"><i class="ti ti-trash" style="font-size:12px"></i></button>
        </div>
      </div>`;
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

    const primary = getPrimaryNumber(cat);
    const shown = primary ? primary.active !== false : false;
    const shownPill = row.querySelector(".num-shown-pill");
    if (shownPill) {
        shownPill.textContent = shown ? "Shown" : "Hidden";
        shownPill.classList.toggle("bp-green", shown);
        shownPill.classList.toggle("bp-gray", !shown);
    }

    const typeEl = row.querySelector(".hotline-type");
    if (typeEl && !row.classList.contains("is-editing-cat")) {
        typeEl.textContent = getHotlineType(cat);
    }

    const numberCell = row.querySelector(".hotline-number-cell");
    if (numberCell && !row.classList.contains("is-editing-cat")) {
        numberCell.innerHTML = primary
            ? contactValueHtml(primary)
            : `<span class="number-value number-missing">[Number]</span>`;
    }
}

function mapFieldIds(categoryId) {
    return {
        map: `hotline-map-${categoryId}`,
        search: `hotline-search-${categoryId}`,
        suggestions: `hotline-suggestions-${categoryId}`,
        location: `hotline-location-${categoryId}`,
        latitude: `hotline-lat-${categoryId}`,
        longitude: `hotline-lng-${categoryId}`,
    };
}

function destroyHotlineMap(categoryId) {
    const api = hotlineMapApis.get(categoryId);
    if (!api) return;
    try {
        if (typeof api.destroy === "function") api.destroy();
        else api.map?.remove();
    } catch {
        /* ignore */
    }
    hotlineMapApis.delete(categoryId);
}

function destroyHotlineMaps() {
    Array.from(hotlineMapApis.keys()).forEach((id) => destroyHotlineMap(id));
}

function categoryMapBlockHtml(cat) {
    const ids = mapFieldIds(cat.id);
    const coords = parseHotlineCoords(cat.latitude, cat.longitude);
    const latValue = coords.latitude != null ? String(coords.latitude) : "";
    const lngValue = coords.longitude != null ? String(coords.longitude) : "";
    return `
    <div class="hotline-map-block" data-edit-map-block hidden>
      <div class="hotline-map-title"><i class="ti ti-map-pin" aria-hidden="true"></i> Pin location</div>
      <div class="map-search-wrap">
        <input
          type="text"
          id="${escapeHtml(ids.search)}"
          class="hotline-map-search"
          placeholder="Search place, barangay, landmark…"
          autocomplete="off"
          aria-label="Search hotline location"
        />
        <ul id="${escapeHtml(ids.suggestions)}" class="hotline-map-suggestions" role="listbox" aria-label="Location suggestions"></ul>
      </div>
      <input type="hidden" id="${escapeHtml(ids.location)}" value="${escapeHtml(cat.location || "")}" />
      <input type="hidden" id="${escapeHtml(ids.latitude)}" value="${escapeHtml(latValue)}" />
      <input type="hidden" id="${escapeHtml(ids.longitude)}" value="${escapeHtml(lngValue)}" />
      <div class="map-wrap">
        <div id="${escapeHtml(ids.map)}" class="hotline-map" aria-label="Hotline location map for ${escapeHtml(cat.name)}"></div>
      </div>
      <div class="add-category-actions" style="margin-top:10px;border-top:1px solid #eef2f0;padding-top:10px;">
        <button type="button" class="btn btn-g btn-sm" data-save-category>Save</button>
        <button type="button" class="btn btn-sm" data-cancel-category>Cancel</button>
      </div>
    </div>`;
}

function syncCategoryLocationFromInputs(categoryId) {
    const cat = getCategoryById(categoryId);
    if (!cat) return;

    const ids = mapFieldIds(categoryId);
    const location = document.getElementById(ids.location)?.value.trim() || "";
    const coords = parseHotlineCoords(
        document.getElementById(ids.latitude)?.value,
        document.getElementById(ids.longitude)?.value
    );

    if (location) cat.location = location;
    cat.latitude = coords.latitude;
    cat.longitude = coords.longitude;

    const row = document.getElementById("cat-" + categoryId);
    const locEl = row?.querySelector(".category-location");
    if (locEl) {
        locEl.textContent = cat.location || "";
        locEl.hidden = !cat.location;
    } else if (cat.location && row && !row.classList.contains("is-editing-cat")) {
        const agencyText = row.querySelector(".hotline-agency-text");
        if (agencyText && !agencyText.querySelector(".category-location")) {
            const p = document.createElement("p");
            p.className = "category-location";
            p.textContent = cat.location;
            agencyText.appendChild(p);
        }
    }

    persistHotlines();
}

function bindHotlineMapPersistence(categoryId) {
    const ids = mapFieldIds(categoryId);
    const locationEl = document.getElementById(ids.location);
    if (!locationEl || locationEl.dataset.mapBound === "1") return;
    locationEl.dataset.mapBound = "1";
    locationEl.addEventListener("change", () => {
        syncCategoryLocationFromInputs(categoryId);
    });
}

async function initSingleHotlineMap(categoryId) {
    if (hotlineMapApis.has(categoryId)) return;
    const ids = mapFieldIds(categoryId);
    if (!document.getElementById(ids.map)) return;

    destroyCreateHotlineMap();
    // Keep only this edit map alive so WebGL contexts do not pile up.
    Array.from(hotlineMapApis.keys())
        .filter((id) => id !== categoryId)
        .forEach((id) => destroyHotlineMap(id));

    const ready = await ensureMapbox();
    if (!ready) {
        console.error("[ERROR] mapboxgl is not loaded for admin hotlines");
        return;
    }
    if (hotlineMapApis.has(categoryId) || !document.getElementById(ids.map)) return;

    const api = initLocationMap({
        map: ids.map,
        search: ids.search,
        suggestions: ids.suggestions,
        location: ids.location,
        latitude: ids.latitude,
        longitude: ids.longitude,
        restoreGlobalName: `restoreHotlineMapPin_${categoryId}`,
        autoInit: false,
    });
    if (!api) return;

    hotlineMapApis.set(categoryId, api);
    bindHotlineMapPersistence(categoryId);
    requestAnimationFrame(() => {
        api.resize();
        void api.restorePin?.();
    });
}

function createCategoryCardElement(cat) {
    const isActive = cat.active !== false;
    const numbers = cat.numbers || [];
    const primary = getPrimaryNumber(cat);
    const typeLabel = getHotlineType(cat);
    const shown = primary ? primary.active !== false : false;
    const fragment = document.createDocumentFragment();

    const row = document.createElement("tr");
    row.className = "hotline-row";
    row.id = "cat-" + cat.id;
    row.dataset.categoryId = cat.id;

    const numbersHtml =
        numbers.length > 0
            ? numbers.map((n) => createNumberRowHtml(cat.id, n)).join("")
            : `<p class="numbers-empty">No contacts yet. Add a phone number for this organization.</p>`;

    row.innerHTML = `
      <td>
        <div class="hotline-agency">
          <button type="button" class="hotline-expand-btn" data-expand aria-expanded="false" aria-label="Show contacts">
            <i class="ti ti-chevron-right" aria-hidden="true"></i>
          </button>
          <div class="hotline-agency-text">
            <div class="category-name">${escapeHtml(cat.name)}</div>
            ${cat.location ? `<p class="category-location">${escapeHtml(cat.location)}</p>` : `<p class="category-location" hidden></p>`}
          </div>
        </div>
      </td>
      <td class="hotline-type">${escapeHtml(typeLabel)}</td>
      <td class="hotline-number-cell">${
          primary
              ? contactValueHtml(primary)
              : `<span class="number-value number-missing">[Number]</span>`
      }</td>
      <td>
        <div class="hotline-status">
          <span class="badge-pill ${isActive ? "bp-green" : "bp-gray"} cat-status-pill">${isActive ? "Active" : "Hidden"}</span>
          <span class="badge-pill ${shown ? "bp-green" : "bp-gray"} num-shown-pill">${shown ? "Shown" : "Hidden"}</span>
        </div>
      </td>
      <td class="hotline-controls">
        <div class="cfg-right">
          <div class="toggle cat-toggle ${isActive ? "on" : ""}" role="switch" aria-checked="${isActive}" tabindex="0" aria-label="Toggle organization active"></div>
          <button type="button" class="btn btn-edit btn-sm" data-edit-category aria-label="Edit organization"><i class="ti ti-pencil" style="font-size:12px"></i></button>
          <button type="button" class="btn btn-r btn-sm" data-remove-category aria-label="Remove organization"><i class="ti ti-trash" style="font-size:12px"></i></button>
        </div>
      </td>`;

    const detail = document.createElement("tr");
    detail.className = "hotline-detail-row";
    detail.dataset.categoryId = cat.id;
    detail.hidden = true;
    detail.innerHTML = `
      <td colspan="5">
        <div class="hotline-detail">
          <div class="numbers-block">
            <div class="numbers-head">
              <span class="numbers-title">Contacts</span>
              <button type="button" class="btn btn-g btn-sm" data-add-number>
                <i class="ti ti-plus" style="font-size:12px"></i> Add contact
              </button>
            </div>
            <div class="numbers-list">${numbersHtml}</div>
            <div class="add-number-form" data-add-number-form hidden>
              <div class="add-row">
                <input type="text" class="an-label" placeholder="Label (e.g. Hospital)" aria-label="Contact label" />
                <input type="text" class="an-number" placeholder="Phone number" aria-label="Phone number" />
                <button type="button" class="btn btn-g btn-sm" data-confirm-add-number>Add</button>
                <button type="button" class="btn btn-sm" data-cancel-add-number>Cancel</button>
              </div>
            </div>
          </div>
        </div>
      </td>`;

    fragment.append(row, detail);
    return fragment;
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
    const detail = getDetailRow(categoryId);

    card.querySelector("[data-expand]")?.addEventListener("click", () =>
        toggleRowExpand(categoryId)
    );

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
    detail?.querySelector("[data-add-number]")?.addEventListener("click", () => {
        setRowExpanded(categoryId, true);
        showAddNumberForm(detail);
    });

    detail
        ?.querySelectorAll(".number-row")
        .forEach((row) => bindNumberRow(detail, row));

    const confirmAdd = detail?.querySelector("[data-confirm-add-number]");
    const cancelAdd = detail?.querySelector("[data-cancel-add-number]");
    confirmAdd?.addEventListener("click", () => confirmAddNumber(detail, categoryId));
    cancelAdd?.addEventListener("click", () => hideAddNumberForm(detail));
}

function bindNumberRow(scope, row) {
    const categoryId = row.dataset.categoryId;
    const numberId = row.dataset.numberId;

    row.querySelector(".num-toggle")?.addEventListener("click", (e) => {
        const toggle = e.currentTarget;
        toggle.classList.toggle("on");
        const on = toggle.classList.contains("on");
        toggle.setAttribute("aria-checked", on ? "true" : "false");
        const pill = row.querySelector(".num-status-pill");
        if (pill) {
            pill.textContent = on ? "Shown" : "Hidden";
            pill.classList.toggle("bp-green", on);
            pill.classList.toggle("bp-gray", !on);
        }
        const cat = getCategoryById(categoryId);
        const num = cat?.numbers?.find((n) => n.id === numberId);
        if (num) num.active = on;
        updateMainStatusPills(categoryId);
        persistHotlines();
    });

    row.querySelector("[data-edit-number]")?.addEventListener("click", () =>
        toggleNumberEdit(categoryId, numberId)
    );
    row.querySelector("[data-remove-number]")?.addEventListener("click", () =>
        removeNumber(categoryId, numberId)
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

function showAddCategoryForm() {
    // Close any open edit maps first so WebGL contexts stay free.
    destroyHotlineMaps();
    document
        .querySelectorAll("#hotline-categories .hotline-row.is-editing-cat")
        .forEach((card) => {
            const id = card.dataset.categoryId;
            if (id) cancelCategoryEdit(id);
        });

    const form = document.getElementById("add-category-form");
    if (form) {
        form.hidden = false;
        document.getElementById("nc-name")?.focus();
        // Wait a tick so the map container has layout before Mapbox init.
        requestAnimationFrame(() => {
            void initCreateHotlineMap();
        });
    }
}

function hideAddCategoryForm() {
    destroyCreateHotlineMap();
    const form = document.getElementById("add-category-form");
    if (form) form.hidden = true;
    ["nc-name", "nc-label", "nc-phone", "nc-search", "nc-location", "nc-lat", "nc-lng"].forEach(
        (id) => {
            const el = document.getElementById(id);
            if (el) el.value = "";
        }
    );
}

async function addCategoryFromForm() {
    const name = document.getElementById("nc-name")?.value.trim();
    const label =
        document.getElementById("nc-label")?.value.trim() || "Main line";
    const phone = document.getElementById("nc-phone")?.value.trim() || "";
    const location = document.getElementById("nc-location")?.value.trim() || "";
    const coords = parseHotlineCoords(
        document.getElementById("nc-lat")?.value,
        document.getElementById("nc-lng")?.value
    );

    if (!name) {
        await adminAlert(
            "Organization name is required (e.g. NDRRMC, Philippine Red Cross).",
            { title: "Missing name" }
        );
        return;
    }
    if (!phone) {
        await adminAlert("Phone number is required.", { title: "Missing phone" });
        return;
    }
    if (coords.latitude == null || coords.longitude == null) {
        await adminAlert("Pin the hotline location on the map.", {
            title: "Location required",
        });
        return;
    }

    const id = uniqueCategoryId(slugId(name));
    const contactId = slugId(label) || "main-line";
    hotlineCategories.push({
        id,
        name,
        location,
        latitude: coords.latitude,
        longitude: coords.longitude,
        active: true,
        sortOrder: hotlineCategories.length,
        numbers: [
            {
                id: contactId,
                label,
                number: phone,
                active: true,
                sortOrder: 0,
            },
        ],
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
    const card = document.getElementById("cat-" + categoryId);
    const detail = getDetailRow(categoryId);
    const cat = getCategoryById(categoryId);
    if (!card || !detail || !cat || card.classList.contains("is-editing-cat")) return;

    const agencyText = card.querySelector(".hotline-agency-text");
    if (!agencyText) return;

    agencyText.innerHTML = `
      <input type="text" class="cat-name-in" value="${escapeHtml(cat.name)}" aria-label="Organization name" />`;

    setRowExpanded(categoryId, true);

    const detailRoot = detail.querySelector(".hotline-detail");
    let mapBlock = detail.querySelector("[data-edit-map-block]");
    if (!mapBlock && detailRoot) {
        detailRoot.insertAdjacentHTML("afterbegin", categoryMapBlockHtml(cat));
        mapBlock = detail.querySelector("[data-edit-map-block]");
    }
    if (mapBlock) mapBlock.hidden = false;

    card.classList.add("is-editing-cat");
    const cfgRight = card.querySelector(".hotline-controls .cfg-right");
    if (cfgRight) cfgRight.hidden = true;

    mapBlock
        ?.querySelector("[data-save-category]")
        ?.addEventListener("click", () => saveCategoryEdit(categoryId));
    mapBlock
        ?.querySelector("[data-cancel-category]")
        ?.addEventListener("click", () => cancelCategoryEdit(categoryId));

    card.querySelector(".cat-name-in")?.focus();
    requestAnimationFrame(() => {
        void initSingleHotlineMap(categoryId);
    });
}

function cancelCategoryEdit(categoryId) {
    destroyHotlineMap(categoryId);
    renderHotlineCategories(hotlineCategories);
}

async function saveCategoryEdit(categoryId) {
    const card = document.getElementById("cat-" + categoryId);
    const cat = getCategoryById(categoryId);
    if (!card || !cat) return;

    const name = card.querySelector(".cat-name-in")?.value.trim();
    if (!name) {
        await adminAlert("Organization name is required.", { title: "Missing name" });
        return;
    }

    const ids = mapFieldIds(categoryId);
    const location = document.getElementById(ids.location)?.value.trim() || "";
    const coords = parseHotlineCoords(
        document.getElementById(ids.latitude)?.value,
        document.getElementById(ids.longitude)?.value
    );
    if (coords.latitude == null || coords.longitude == null) {
        await adminAlert("Pin the hotline location on the map.", {
            title: "Location required",
        });
        return;
    }

    cat.name = name;
    cat.location = location;
    cat.latitude = coords.latitude;
    cat.longitude = coords.longitude;
    delete cat.description;
    destroyHotlineMap(categoryId);
    renderHotlineCategories(hotlineCategories);
    persistHotlines();
    flashSaved();
}

function toggleCategoryEdit(categoryId) {
    const card = document.getElementById("cat-" + categoryId);
    if (!card) return;
    if (card.classList.contains("is-editing-cat")) return;
    startCategoryEdit(categoryId);
}

function showAddNumberForm(card) {
    const form = card.querySelector("[data-add-number-form]");
    if (form) {
        form.hidden = false;
        form.querySelector(".an-label")?.focus();
    }
}

function hideAddNumberForm(card) {
    const form = card.querySelector("[data-add-number-form]");
    if (!form) return;
    form.hidden = true;
    form.querySelector(".an-label").value = "";
    form.querySelector(".an-number").value = "";
}

async function confirmAddNumber(card, categoryId) {
    const form = card.querySelector("[data-add-number-form]");
    const label = form?.querySelector(".an-label")?.value.trim();
    const number = form?.querySelector(".an-number")?.value.trim() || "";
    if (!label) {
        await adminAlert("Label is required.", { title: "Missing label" });
        return;
    }
    if (!number) {
        await adminAlert("Phone number is required.", { title: "Missing phone" });
        return;
    }
    const cat = getCategoryById(categoryId);
    if (!cat) return;
    if (!cat.numbers) cat.numbers = [];
    cat.numbers.push({
        id: uniqueNumberId(cat, slugId(label)),
        label,
        number,
        active: true,
        sortOrder: cat.numbers.length,
    });
    renderHotlineCategories(hotlineCategories);
    hideAddNumberForm(card);
    persistHotlines();
    flashSaved();
}

async function removeNumber(categoryId, numberId) {
    const ok = await adminConfirm("Remove this contact?", {
        title: "Remove contact",
        confirmLabel: "Remove",
        danger: true,
    });
    if (!ok) return;
    const cat = getCategoryById(categoryId);
    if (!cat?.numbers) return;
    cat.numbers = cat.numbers.filter((n) => n.id !== numberId);
    renderHotlineCategories(hotlineCategories);
    persistHotlines();
}

function startNumberEdit(categoryId, numberId) {
    const row = document.querySelector(
        `.number-row[data-category-id="${categoryId}"][data-number-id="${numberId}"]`
    );
    const cat = getCategoryById(categoryId);
    const num = cat?.numbers?.find((n) => n.id === numberId);
    if (!row || !num || row.classList.contains("is-editing-num")) return;

    row.querySelector(".number-main").innerHTML = `
      <input type="text" class="num-label-in" value="${escapeHtml(num.label)}" aria-label="Label" />
      <input type="text" class="num-value-in" value="${escapeHtml(num.number || "")}" aria-label="Phone number" placeholder="Phone number" />`;
    row.classList.add("is-editing-num");
    const btn = row.querySelector("[data-edit-number]");
    if (btn) btn.innerHTML = '<i class="ti ti-check" style="font-size:12px"></i>';
    row.querySelector(".num-label-in")?.focus();
}

async function saveNumberEdit(categoryId, numberId) {
    const row = document.querySelector(
        `.number-row[data-category-id="${categoryId}"][data-number-id="${numberId}"]`
    );
    const cat = getCategoryById(categoryId);
    const num = cat?.numbers?.find((n) => n.id === numberId);
    if (!row || !num) return;

    const label = row.querySelector(".num-label-in")?.value.trim();
    const number = row.querySelector(".num-value-in")?.value.trim() || "";
    if (!label) {
        await adminAlert("Label is required.", { title: "Missing label" });
        return;
    }
    if (!number) {
        await adminAlert("Phone number is required.", { title: "Missing phone" });
        return;
    }
    num.label = label;
    num.number = number;
    delete num.email;
    renderHotlineCategories(hotlineCategories);
    persistHotlines();
    flashSaved();
}

function toggleNumberEdit(categoryId, numberId) {
    const row = document.querySelector(
        `.number-row[data-category-id="${categoryId}"][data-number-id="${numberId}"]`
    );
    if (!row) return;
    if (row.classList.contains("is-editing-num")) saveNumberEdit(categoryId, numberId);
    else startNumberEdit(categoryId, numberId);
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
                    number: String(num.number || "").trim(),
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
