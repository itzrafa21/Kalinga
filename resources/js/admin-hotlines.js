import { auth, db } from "./firebase.js";
import "./admin-theme.js";
import { onAuthStateChanged, signOut } from "firebase/auth";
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

/** @type {Map<string, { map: import("mapbox-gl").Map, resize: () => void, restorePin: () => Promise<void> }>} */
const hotlineMapApis = new Map();

/** @type {{ map: import("mapbox-gl").Map, resize: () => void, restorePin: () => Promise<void> } | null} */
let createHotlineMapApi = null;

/** @type {IntersectionObserver | null} */
let hotlineMapObserver = null;

document.addEventListener("DOMContentLoaded", () => {
    checkAdminAuth();

    document.getElementById("adminLogoutBtn")?.addEventListener("click", (e) => {
        e.preventDefault();
        signOut(auth).then(() => {
            window.location.href = "/admin/login";
        });
    });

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
        document.querySelectorAll("#hotline-categories .hotline-category").forEach((card) => {
            const cat = getCategoryById(card.dataset.categoryId);
            if (!q || !cat) {
                card.hidden = false;
                return;
            }
            const haystack = [
                cat.name,
                cat.location,
                ...(cat.numbers || []).flatMap((n) => [n.label, n.number, n.email]),
            ]
                .filter(Boolean)
                .join(" ")
                .toLowerCase();
            card.hidden = !haystack.includes(q);
        });
    });
});

function checkAdminAuth() {
    onAuthStateChanged(auth, (user) => {
        if (!user) {
            window.location.href = "/admin/login";
            return;
        }
        if (
            !user.email.includes("@admin.kalinga.com") &&
            !user.email.includes("admin@")
        ) {
            alert("Access denied. Admin credentials required.");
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

function mailtoHref(email) {
    return `mailto:${String(email).trim()}`;
}

function isValidEmail(email) {
    const value = String(email || "").trim();
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function contactValueHtml(num) {
    const parts = [];
    const number = String(num.number || "").trim();
    const email = String(num.email || "").trim();
    if (number) {
        parts.push(
            `<a href="${telHref(number)}" class="number-value">${escapeHtml(number)}</a>`
        );
    }
    if (email) {
        parts.push(
            `<a href="${mailtoHref(email)}" class="number-value number-email">${escapeHtml(email)}</a>`
        );
    }
    if (!parts.length) {
        parts.push(`<span class="number-value number-missing">No contact yet</span>`);
    }
    return parts.join("");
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

function destroyHotlineMaps() {
    if (hotlineMapObserver) {
        hotlineMapObserver.disconnect();
        hotlineMapObserver = null;
    }
    hotlineMapApis.forEach((api) => {
        try {
            api.map?.remove();
        } catch {
            /* ignore */
        }
    });
    hotlineMapApis.clear();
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

    const card = document.getElementById("cat-" + categoryId);
    const locEl = card?.querySelector(".category-location");
    if (locEl) {
        locEl.textContent = cat.location || "";
        locEl.hidden = !cat.location;
    } else if (cat.location && card && !card.classList.contains("is-editing-cat")) {
        const headText = card.querySelector(".category-head-text");
        if (headText && !headText.querySelector(".category-location")) {
            const p = document.createElement("p");
            p.className = "category-location";
            p.textContent = cat.location;
            headText.appendChild(p);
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

function scheduleHotlineMaps() {
    if (hotlineMapObserver) {
        hotlineMapObserver.disconnect();
        hotlineMapObserver = null;
    }

    const maps = hotlineCategories
        .map((cat) => document.getElementById(mapFieldIds(cat.id).map))
        .filter(Boolean);
    if (!maps.length) return;

    hotlineMapObserver = new IntersectionObserver(
        (entries) => {
            entries.forEach((entry) => {
                if (!entry.isIntersecting) return;
                const categoryId = entry.target
                    .closest("[data-category-id]")
                    ?.getAttribute("data-category-id");
                if (!categoryId) return;
                hotlineMapObserver?.unobserve(entry.target);
                void initSingleHotlineMap(categoryId);
            });
        },
        { rootMargin: "120px 0px", threshold: 0.01 }
    );

    maps.forEach((el) => hotlineMapObserver.observe(el));
}

function createCategoryCardElement(cat) {
    const isActive = cat.active !== false;
    const numbers = cat.numbers || [];
    const card = document.createElement("article");
    card.className = "hotline-category";
    card.id = "cat-" + cat.id;
    card.dataset.categoryId = cat.id;

    const ids = mapFieldIds(cat.id);
    const coords = parseHotlineCoords(cat.latitude, cat.longitude);
    const latValue = coords.latitude != null ? String(coords.latitude) : "";
    const lngValue = coords.longitude != null ? String(coords.longitude) : "";

    const numbersHtml =
        numbers.length > 0
            ? numbers.map((n) => createNumberRowHtml(cat.id, n)).join("")
            : `<p class="numbers-empty">No contacts yet. Add a phone number and email for this organization.</p>`;

    card.innerHTML = `
    <header class="category-head">
      <div class="category-head-text">
        <h3 class="category-name">${escapeHtml(cat.name)}</h3>
        ${cat.location ? `<p class="category-location">${escapeHtml(cat.location)}</p>` : `<p class="category-location" hidden></p>`}
      </div>
      <div class="cfg-right">
        <span class="badge-pill ${isActive ? "bp-green" : "bp-gray"} cat-status-pill">${isActive ? "Active" : "Hidden"}</span>
        <div class="toggle cat-toggle ${isActive ? "on" : ""}" role="switch" aria-checked="${isActive}" tabindex="0"></div>
        <button type="button" class="btn btn-edit btn-sm" data-edit-category aria-label="Edit organization"><i class="ti ti-pencil" style="font-size:12px"></i></button>
        <button type="button" class="btn btn-r btn-sm" data-remove-category aria-label="Remove organization"><i class="ti ti-trash" style="font-size:12px"></i></button>
      </div>
    </header>
    <div class="hotline-map-block">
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
    </div>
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
          <input type="text" class="an-label" placeholder="Label (e.g. Operations Center)" aria-label="Contact label" />
          <input type="text" class="an-number" placeholder="Phone number" aria-label="Phone number" />
          <input type="email" class="an-email" placeholder="Email" aria-label="Email" required />
          <button type="button" class="btn btn-g btn-sm" data-confirm-add-number>Add</button>
          <button type="button" class="btn btn-sm" data-cancel-add-number>Cancel</button>
        </div>
      </div>
    </div>`;

    return card;
}

function renderHotlineCategories(categories) {
    destroyHotlineMaps();
    hotlineCategories = sortCategories(categories);
    const root = document.getElementById("hotline-categories");
    const empty = document.getElementById("hotline-empty");
    if (!root) return;

    root.innerHTML = "";

    if (hotlineCategories.length === 0) {
        if (empty) empty.hidden = false;
    } else {
        if (empty) empty.hidden = true;
        hotlineCategories.forEach((cat) => {
            root.appendChild(createCategoryCardElement(cat));
        });
    }

    bindAllCategoryCards();
    scheduleHotlineMaps();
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
        const pill = card.querySelector(".cat-status-pill");
        if (pill) {
            pill.textContent = on ? "Active" : "Hidden";
            pill.classList.toggle("bp-green", on);
            pill.classList.toggle("bp-gray", !on);
        }
        const cat = getCategoryById(categoryId);
        if (cat) cat.active = on;
        persistHotlines();
    });

    card.querySelector("[data-edit-category]")?.addEventListener("click", () =>
        toggleCategoryEdit(categoryId)
    );
    card.querySelector("[data-remove-category]")?.addEventListener("click", () =>
        removeCategory(categoryId)
    );
    card.querySelector("[data-add-number]")?.addEventListener("click", () =>
        showAddNumberForm(card)
    );

    card.querySelectorAll(".number-row").forEach((row) => bindNumberRow(card, row));

    const confirmAdd = card.querySelector("[data-confirm-add-number]");
    const cancelAdd = card.querySelector("[data-cancel-add-number]");
    confirmAdd?.addEventListener("click", () => confirmAddNumber(card, categoryId));
    cancelAdd?.addEventListener("click", () => hideAddNumberForm(card));
}

function bindNumberRow(card, row) {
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
    document.querySelectorAll("#hotline-categories .hotline-category").forEach(bindCategoryCard);
}

function destroyCreateHotlineMap() {
    if (!createHotlineMapApi) return;
    try {
        createHotlineMapApi.map?.remove();
    } catch {
        /* ignore */
    }
    createHotlineMapApi = null;
}

async function initCreateHotlineMap() {
    if (!document.getElementById("nc-map")) return;

    const ready = await ensureMapbox();
    if (!ready) {
        console.error("[ERROR] mapboxgl is not loaded for new hotline form");
        return;
    }
    if (!document.getElementById("nc-map")) return;

    destroyCreateHotlineMap();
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
        createHotlineMapApi?.resize();
        void createHotlineMapApi?.restorePin?.();
    });
}

function showAddCategoryForm() {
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
    ["nc-name", "nc-label", "nc-phone", "nc-email", "nc-search", "nc-location", "nc-lat", "nc-lng"].forEach(
        (id) => {
            const el = document.getElementById(id);
            if (el) el.value = "";
        }
    );
}

function addCategoryFromForm() {
    const name = document.getElementById("nc-name")?.value.trim();
    const label =
        document.getElementById("nc-label")?.value.trim() || "Main line";
    const phone = document.getElementById("nc-phone")?.value.trim() || "";
    const email = document.getElementById("nc-email")?.value.trim() || "";
    const location = document.getElementById("nc-location")?.value.trim() || "";
    const coords = parseHotlineCoords(
        document.getElementById("nc-lat")?.value,
        document.getElementById("nc-lng")?.value
    );

    if (!name) {
        alert("Organization name is required (e.g. NDRRMC, Philippine Red Cross).");
        return;
    }
    if (!phone) {
        alert("Phone number is required.");
        return;
    }
    if (!email) {
        alert("Email is required.");
        return;
    }
    if (!isValidEmail(email)) {
        alert("Enter a valid email address.");
        return;
    }
    if (coords.latitude == null || coords.longitude == null) {
        alert("Pin the hotline location on the map.");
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
                email,
                active: true,
                sortOrder: 0,
            },
        ],
    });
    renderHotlineCategories(hotlineCategories);
    hideAddCategoryForm();
    void saveHotlinesToFirestore({ silent: false });
}

function removeCategory(categoryId) {
    const cat = getCategoryById(categoryId);
    if (
        !confirm(
            `Remove "${cat?.name || "this organization"}" and all of its contacts?`
        )
    ) {
        return;
    }
    hotlineCategories = hotlineCategories.filter((c) => c.id !== categoryId);
    renderHotlineCategories(hotlineCategories);
    persistHotlines();
}

function startCategoryEdit(categoryId) {
    const card = document.getElementById("cat-" + categoryId);
    const cat = getCategoryById(categoryId);
    if (!card || !cat || card.classList.contains("is-editing-cat")) return;

    const headText = card.querySelector(".category-head-text");
    if (!headText) return;

    headText.innerHTML = `
      <input type="text" class="cat-name-in" value="${escapeHtml(cat.name)}" aria-label="Organization name" />
      <input type="text" class="cat-location-in" value="${escapeHtml(cat.location || cat.description || "")}" placeholder="Location (e.g. Metro Manila)" aria-label="Location" />`;

    card.classList.add("is-editing-cat");
    const cfgRight = card.querySelector(".category-head .cfg-right");
    if (cfgRight) cfgRight.hidden = true;
    const btn = card.querySelector("[data-edit-category]");
    if (btn) {
        btn.innerHTML = '<i class="ti ti-check" style="font-size:12px"></i>';
    }
    card.querySelector(".cat-name-in")?.focus();
}

function saveCategoryEdit(categoryId) {
    const card = document.getElementById("cat-" + categoryId);
    const cat = getCategoryById(categoryId);
    if (!card || !cat) return;

    const name = card.querySelector(".cat-name-in")?.value.trim();
    const location = card.querySelector(".cat-location-in")?.value.trim() || "";
    if (!name) {
        alert("Organization name is required.");
        return;
    }

    cat.name = name;
    cat.location = location;
    delete cat.description;
    renderHotlineCategories(hotlineCategories);
    persistHotlines();
    flashSaved();
}

function toggleCategoryEdit(categoryId) {
    const card = document.getElementById("cat-" + categoryId);
    if (!card) return;
    if (card.classList.contains("is-editing-cat")) saveCategoryEdit(categoryId);
    else startCategoryEdit(categoryId);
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
    const emailIn = form.querySelector(".an-email");
    if (emailIn) emailIn.value = "";
}

function confirmAddNumber(card, categoryId) {
    const form = card.querySelector("[data-add-number-form]");
    const label = form?.querySelector(".an-label")?.value.trim();
    const number = form?.querySelector(".an-number")?.value.trim() || "";
    const email = form?.querySelector(".an-email")?.value.trim() || "";
    if (!label) {
        alert("Label is required.");
        return;
    }
    if (!number) {
        alert("Phone number is required.");
        return;
    }
    if (!email) {
        alert("Email is required.");
        return;
    }
    if (!isValidEmail(email)) {
        alert("Enter a valid email address.");
        return;
    }
    const cat = getCategoryById(categoryId);
    if (!cat) return;
    if (!cat.numbers) cat.numbers = [];
    cat.numbers.push({
        id: uniqueNumberId(cat, slugId(label)),
        label,
        number,
        email,
        active: true,
        sortOrder: cat.numbers.length,
    });
    renderHotlineCategories(hotlineCategories);
    hideAddNumberForm(card);
    persistHotlines();
    flashSaved();
}

function removeNumber(categoryId, numberId) {
    if (!confirm("Remove this contact?")) return;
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
      <input type="text" class="num-value-in" value="${escapeHtml(num.number || "")}" aria-label="Phone number" placeholder="Phone number" />
      <input type="email" class="num-email-in" value="${escapeHtml(num.email || "")}" aria-label="Email" placeholder="Email" required />`;
    row.classList.add("is-editing-num");
    const btn = row.querySelector("[data-edit-number]");
    if (btn) btn.innerHTML = '<i class="ti ti-check" style="font-size:12px"></i>';
    row.querySelector(".num-label-in")?.focus();
}

function saveNumberEdit(categoryId, numberId) {
    const row = document.querySelector(
        `.number-row[data-category-id="${categoryId}"][data-number-id="${numberId}"]`
    );
    const cat = getCategoryById(categoryId);
    const num = cat?.numbers?.find((n) => n.id === numberId);
    if (!row || !num) return;

    const label = row.querySelector(".num-label-in")?.value.trim();
    const number = row.querySelector(".num-value-in")?.value.trim() || "";
    const email = row.querySelector(".num-email-in")?.value.trim() || "";
    if (!label) {
        alert("Label is required.");
        return;
    }
    if (!number) {
        alert("Phone number is required.");
        return;
    }
    if (!email) {
        alert("Email is required.");
        return;
    }
    if (!isValidEmail(email)) {
        alert("Enter a valid email address.");
        return;
    }
    num.label = label;
    num.number = number;
    num.email = email;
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
            .map((num, j) => ({
                ...num,
                number: String(num.number || "").trim(),
                email: String(num.email || "").trim(),
                sortOrder: j,
            }))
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
        alert(
            "Could not save hotlines to Firestore. Sign in as admin and check rules for platform_config/hotlines.\n\n" +
                (err?.message || String(err))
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
