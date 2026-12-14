import { auth, db } from "./firebase.js";
import "./admin-theme.js";
import { adminAlert, adminConfirm } from "./admin-dialog.js";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc, setDoc, serverTimestamp, deleteField } from "firebase/firestore";
import {
    clearPlatformConfigCache,
    parseDurationBoundsFromSub,
    normalizeVolunteerLevelBands,
    validateVolunteerLevels,
} from "./platform-config.js";
import {
    badgesFromLevels,
    buildInitialPlatformConfigSeed,
} from "./platform-config-seed.js";
import { recalculateVolunteerLevelsFromConfig } from "./volunteer-recognition.js";
import { uploadFileToCloudinary } from "./cloudinary-upload.js";

const CONFIG_DOC = ["platform_config", "settings"];

/** @type {File|null} */
let pendingLevelImageFile = null;
/** @type {File|null} */
let pendingBadgeImageFile = null;
/** @type {"level"|"badge"} */
let recognitionModalType = "level";

document.addEventListener("DOMContentLoaded", () => {
    checkAdminAuth();
    wireAddLevelModal();
    wireMissionTypeModal();
    wireMultipliersModal();
});

function setMultipliersModalError(message = "") {
    const el = document.getElementById("dmError");
    if (el) el.textContent = message || "";
}

function openMultipliersModal() {
    const overlay = document.getElementById("multipliersModal");
    if (!overlay) return;
    const inputs = Array.from(document.querySelectorAll("#tab-mission .mult-row .mult-in"));
    const shortEl = document.getElementById("dm-short");
    const halfEl = document.getElementById("dm-half");
    const fullEl = document.getElementById("dm-full");
    if (shortEl) shortEl.value = inputs[0]?.value || "1";
    if (halfEl) halfEl.value = inputs[1]?.value || "2";
    if (fullEl) fullEl.value = inputs[2]?.value || "3";
    setMultipliersModalError("");
    overlay.hidden = false;
    overlay.classList.add("is-open");
    shortEl?.focus();
}

function closeMultipliersModal() {
    const overlay = document.getElementById("multipliersModal");
    if (!overlay) return;
    overlay.classList.remove("is-open");
    overlay.hidden = true;
    setMultipliersModalError("");
}

function applyMultipliersFromModal() {
    const short = parseFloat(document.getElementById("dm-short")?.value);
    const half = parseFloat(document.getElementById("dm-half")?.value);
    const full = parseFloat(document.getElementById("dm-full")?.value);
    if (![short, half, full].every((n) => Number.isFinite(n) && n >= 1)) {
        setMultipliersModalError("Each multiplier must be 1 or greater.");
        return false;
    }
    const inputs = Array.from(document.querySelectorAll("#tab-mission .mult-row .mult-in"));
    if (inputs[0]) inputs[0].value = String(short);
    if (inputs[1]) inputs[1].value = String(half);
    if (inputs[2]) inputs[2].value = String(full);
    rebuildCalcMultOptions(
        Array.from(document.querySelectorAll("#tab-mission .mult-row")).map((row, i) => ({
            id: row.dataset.tierId || `tier-${i}`,
            label: row.querySelector(".mult-label")?.textContent?.trim() || "",
            sub: row.querySelector(".mult-sub")?.textContent?.trim() || "",
            multiplier: parseFloat(row.querySelector(".mult-in")?.value) || 1,
        }))
    );
    flashSaved();
    persistConfig();
    closeMultipliersModal();
    return true;
}

function wireMultipliersModal() {
    const overlay = document.getElementById("multipliersModal");
    const form = document.getElementById("multipliersForm");
    if (!overlay || overlay.dataset.wired === "1") return;
    overlay.dataset.wired = "1";

    document.getElementById("editMultipliersBtn")?.addEventListener("click", openMultipliersModal);
    document.getElementById("multipliersCancel")?.addEventListener("click", closeMultipliersModal);
    document.getElementById("multipliersCloseX")?.addEventListener("click", closeMultipliersModal);
    overlay.addEventListener("click", (e) => {
        if (e.target === overlay) closeMultipliersModal();
    });
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && overlay.classList.contains("is-open")) {
            closeMultipliersModal();
        }
    });
    form?.addEventListener("submit", (e) => {
        e.preventDefault();
        applyMultipliersFromModal();
    });
}

function wireMissionTypeModal() {
    const overlay = document.getElementById("missionTypeModal");
    const form = document.getElementById("missionTypeForm");
    if (!overlay || overlay.dataset.wired === "1") return;
    overlay.dataset.wired = "1";

    document.getElementById("missionTypeCancel")?.addEventListener("click", closeMissionTypeOverlay);
    document.getElementById("missionTypeCloseX")?.addEventListener("click", closeMissionTypeOverlay);
    overlay.addEventListener("click", (e) => {
        if (e.target === overlay) closeMissionTypeOverlay();
    });
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && overlay.classList.contains("is-open")) {
            closeMissionTypeOverlay();
        }
    });
    form?.addEventListener("submit", (e) => {
        e.preventDefault();
        applyMissionTypeFromForm();
    });
}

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
        const side = document.getElementById("adminEmailSidebar");
        if (side) side.textContent = user.email;
        loadConfigFromFirestore();
    });
}

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

window.switchTab = function (id, el) {
    document.querySelectorAll(".main-tab").forEach((t) => {
        t.classList.remove("active");
        // Drop leftover dark-mode inline patches so active green can show.
        t.style.removeProperty("background-color");
        t.style.removeProperty("color");
        t.style.removeProperty("border-color");
        delete t.dataset.darkPatched;
    });
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
    el.classList.add("active");
    const panel = document.getElementById("tab-" + id);
    if (panel) panel.classList.add("active");
};

window.flashSaved = function () {
    const el = document.getElementById("pts-saved");
    if (!el) return;
    el.style.display = "inline-flex";
    clearTimeout(el._t);
    el._t = setTimeout(() => {
        el.style.display = "none";
    }, 1800);
};

window.calcPoints = function () {
    const base = parseFloat(document.getElementById("calc-type").value) || 5;
    const mult = parseFloat(document.getElementById("calc-mult").value) || 1;
    document.getElementById("calc-result").textContent = Math.round(base * mult);
};

function openMissionTypeOverlay() {
    const overlay = document.getElementById("missionTypeModal");
    if (!overlay) return;
    overlay.hidden = false;
    overlay.classList.add("is-open");
}

function closeMissionTypeOverlay() {
    const overlay = document.getElementById("missionTypeModal");
    if (!overlay) return;
    overlay.classList.remove("is-open");
    overlay.hidden = true;
    resetMissionTypeForm();
}

function setMissionTypeModalError(message = "") {
    const el = document.getElementById("mtError");
    if (el) el.textContent = message || "";
}

function resetMissionTypeForm() {
    const form = document.getElementById("missionTypeForm");
    if (form) form.reset();
    const keyEl = document.getElementById("mt-edit-key");
    if (keyEl) keyEl.value = "";
    const ptsEl = document.getElementById("mt-pts");
    if (ptsEl) ptsEl.value = "5";
    const activeEl = document.getElementById("mt-active");
    if (activeEl) activeEl.checked = true;
    setMissionTypeModalError("");
}

function fillMissionTypeForm({ key = "", name = "", description = "", basePoints = 5, active = true } = {}) {
    resetMissionTypeForm();
    const keyEl = document.getElementById("mt-edit-key");
    const nameEl = document.getElementById("mt-name");
    const descEl = document.getElementById("mt-desc");
    const ptsEl = document.getElementById("mt-pts");
    const activeEl = document.getElementById("mt-active");
    const titleEl = document.getElementById("missionTypeModalTitle");
    const subEl = document.getElementById("missionTypeModalSub");
    const submitEl = document.getElementById("missionTypeSubmit");

    if (keyEl) keyEl.value = key;
    if (nameEl) nameEl.value = name;
    if (descEl) descEl.value = description;
    if (ptsEl) ptsEl.value = String(parseInt(basePoints, 10) || 5);
    if (activeEl) activeEl.checked = active !== false;

    const editing = Boolean(key);
    if (titleEl) titleEl.textContent = editing ? "Edit mission type" : "Add mission type";
    if (subEl) {
        subEl.textContent = editing
            ? "Update this category’s name, description, and base points."
            : "Create a category and base point value for new missions.";
    }
    if (submitEl) submitEl.textContent = editing ? "Save changes" : "Add type";
}

window.showAddType = function () {
    fillMissionTypeForm();
    openMissionTypeOverlay();
    document.getElementById("mt-name")?.focus();
};

window.openEditType = function (key) {
    const row = document.getElementById("mt-" + key);
    if (!row) return;
    fillMissionTypeForm({
        key,
        name: row.querySelector(".cfg-label")?.textContent?.trim() || key,
        description: getTypeRowDescription(row),
        basePoints: getTypeRowBasePts(row),
        active: row.querySelector(".toggle")?.classList.contains("on") ?? true,
    });
    openMissionTypeOverlay();
    document.getElementById("mt-name")?.focus();
};

function missionTypeKeyFromName(name) {
    return String(name || "")
        .trim()
        .replace(/[^a-zA-Z0-9]+/g, "")
        .replace(/^\d+/, "") || `Type${Date.now()}`;
}

function createTypeRowElement({ id, name, description, basePoints, active }) {
    const key = id || missionTypeKeyFromName(name);
    const pts = parseInt(basePoints, 10) || 5;
    const isActive = active !== false;
    const row = document.createElement("div");
    row.className = "cfg-row";
    row.id = "mt-" + key;
    row.dataset.basePts = String(pts);
    row.innerHTML = `
    <div><div class="cfg-label">${escapeHtml(name)}</div><div class="cfg-sub">${escapeHtml(description || "Custom type")}</div></div>
    <div class="cfg-right">
      <span class="type-pts-display">${pts}</span>
      <input type="number" class="pts-in type-pts-in" value="${pts}" min="0" disabled aria-label="Base points for ${escapeHtml(name)}" />
      <span class="pts-unit">pts</span>
      <span class="badge-pill ${isActive ? "bp-green" : "bp-gray"} status-pill">${isActive ? "Active" : "Inactive"}</span>
      <div class="toggle ${isActive ? "on" : ""}" role="switch" aria-checked="${isActive}" tabindex="0"></div>
      <button type="button" class="btn btn-edit btn-sm" data-edit-type="${escapeHtml(key)}" aria-label="Edit mission type"><i class="ti ti-pencil" style="font-size:12px"></i></button>
      <button type="button" class="btn btn-r btn-sm" data-remove-type="${escapeHtml(key)}"><i class="ti ti-trash" style="font-size:12px"></i></button>
    </div>`;
    return row;
}

function renderMissionTypesList(types) {
    const list = document.getElementById("type-list");
    if (!list) return;

    list.querySelectorAll(".cfg-row[id^='mt-']").forEach((row) => row.remove());

    types.forEach((t) => {
        list.appendChild(createTypeRowElement(t));
    });

    rebuildCalcTypeOptions();
}

function applyMissionTypeFromForm() {
    const editKey = document.getElementById("mt-edit-key")?.value?.trim() || "";
    const name = document.getElementById("mt-name")?.value?.trim() || "";
    const description = document.getElementById("mt-desc")?.value?.trim() || "";
    const pts = parseInt(document.getElementById("mt-pts")?.value, 10);
    const active = Boolean(document.getElementById("mt-active")?.checked);

    if (!name) {
        setMissionTypeModalError("Type name is required.");
        document.getElementById("mt-name")?.focus();
        return false;
    }
    if (!Number.isFinite(pts) || pts < 0) {
        setMissionTypeModalError("Base points must be 0 or greater.");
        document.getElementById("mt-pts")?.focus();
        return false;
    }

    if (editKey) {
        const row = document.getElementById("mt-" + editKey);
        if (!row) {
            setMissionTypeModalError("Mission type not found.");
            return false;
        }
        const label = row.querySelector(".cfg-label");
        const sub = row.querySelector(".cfg-sub");
        if (label) label.textContent = name;
        if (sub) sub.textContent = description || "Custom type";

        const toggle = row.querySelector(".toggle");
        const pill = row.querySelector(".status-pill");
        if (toggle) {
            toggle.classList.toggle("on", active);
            toggle.setAttribute("aria-checked", active ? "true" : "false");
        }
        if (pill) {
            pill.textContent = active ? "Active" : "Inactive";
            pill.classList.toggle("bp-green", active);
            pill.classList.toggle("bp-gray", !active);
        }

        const ptsInput = row.querySelector(".type-pts-in");
        if (ptsInput) {
            ptsInput.value = String(pts);
            ptsInput.setAttribute("aria-label", `Base points for ${name}`);
        }
        syncTypeBasePts(editKey, pts);
        setTypePtsDisplay(row, pts);
        rebuildCalcTypeOptions();
        populateMissionCategoryOptions();
    } else {
        const key = missionTypeKeyFromName(name);
        if (document.getElementById("mt-" + key)) {
            setMissionTypeModalError("A mission type with this name already exists.");
            document.getElementById("mt-name")?.focus();
            return false;
        }
        const row = createTypeRowElement({
            id: key,
            name,
            description: description || "Custom type",
            basePoints: pts,
            active,
        });
        bindTypeRow(row, key);
        document.getElementById("type-list")?.appendChild(row);
        rebuildCalcTypeOptions();
        populateMissionCategoryOptions();
    }

    flashSaved();
    persistConfig();
    closeMissionTypeOverlay();
    return true;
}

function getTypeRowBasePts(row) {
    const input = row.querySelector(".type-pts-in");
    if (input) return parseInt(input.value, 10) || 0;
    return parseInt(row.dataset.basePts || row.getAttribute("data-base-pts") || "5", 10);
}

function getTypeRowDescription(row) {
    return row.querySelector(".cfg-sub")?.textContent?.trim() || "";
}

function setTypePtsDisplay(row, pts) {
    const display = row.querySelector(".type-pts-display");
    if (display) display.textContent = String(pts);
}

function renderDurationMultipliers(multipliers) {
    const tiers = Array.isArray(multipliers) ? multipliers : [];
    document.querySelectorAll("#tab-mission .mult-row").forEach((row, i) => {
        const tier = tiers[i];
        const labelEl = row.querySelector(".mult-label");
        const subEl = row.querySelector(".mult-sub");
        const input = row.querySelector(".mult-in");

        if (!tier) {
            if (input) input.value = "";
            delete row.dataset.tierId;
            delete row.dataset.minHours;
            delete row.dataset.maxHours;
            return;
        }

        if (labelEl && tier.label) labelEl.textContent = tier.label;
        if (subEl && tier.sub) subEl.textContent = tier.sub;
        if (input) input.value = tier.multiplier ?? "";

        row.dataset.tierId = tier.id || `tier-${i}`;
        if (tier.minHours != null && tier.minHours !== "") {
            row.dataset.minHours = String(tier.minHours);
        } else {
            delete row.dataset.minHours;
        }
        if (tier.maxHours != null && tier.maxHours !== "") {
            row.dataset.maxHours = String(tier.maxHours);
        } else {
            delete row.dataset.maxHours;
        }
    });
    rebuildCalcMultOptions(tiers);
}

function rebuildCalcMultOptions(tiers) {
    const sel = document.getElementById("calc-mult");
    if (!sel) return;
    const list = Array.isArray(tiers) ? tiers : [];
    sel.innerHTML = "";
    if (list.length === 0) {
        const opt = document.createElement("option");
        opt.value = "";
        opt.disabled = true;
        opt.selected = true;
        opt.textContent = "No duration tiers configured";
        sel.appendChild(opt);
        calcPoints();
        return;
    }
    list.forEach((tier) => {
        const opt = document.createElement("option");
        opt.value = String(tier.multiplier ?? 1);
        const label = tier.sub || tier.label || tier.id || "";
        opt.textContent = label ? `${label} (×${tier.multiplier})` : `×${tier.multiplier}`;
        sel.appendChild(opt);
    });
    calcPoints();
}

function rebuildCalcTypeOptions() {
    const sel = document.getElementById("calc-type");
    if (!sel) return;
    sel.innerHTML = "";
    document.querySelectorAll("#type-list .cfg-row[id^='mt-']").forEach((row) => {
        const key = row.id.replace(/^mt-/, "");
        const label = row.querySelector(".cfg-label")?.textContent?.trim() || key;
        const pts = getTypeRowBasePts(row);
        const opt = document.createElement("option");
        opt.value = String(pts);
        opt.dataset.typeKey = key;
        opt.textContent = `${label} (${pts} pts)`;
        sel.appendChild(opt);
    });
    calcPoints();
}

function bindTypeRow(row, key) {
    if (!row || row.dataset.wired === "1") return;
    row.dataset.wired = "1";
    const toggle = row.querySelector(".toggle");
    const pill = row.querySelector(".status-pill");
    toggle?.addEventListener("click", () => {
        toggle.classList.toggle("on");
        const on = toggle.classList.contains("on");
        toggle.setAttribute("aria-checked", on ? "true" : "false");
        if (pill) {
            pill.textContent = on ? "Active" : "Inactive";
            pill.classList.toggle("bp-green", on);
            pill.classList.toggle("bp-gray", !on);
        }
        persistConfig();
    });
    row.querySelector("[data-edit-type]")?.addEventListener("click", () => openEditType(key));
    row.querySelector("[data-remove-type]")?.addEventListener("click", () => removeType(key));
}

function syncTypeBasePts(key, pts) {
    const row = document.getElementById("mt-" + key);
    if (!row) return;
    const value = String(parseInt(pts, 10) || 0);
    row.dataset.basePts = value;
    const input = row.querySelector(".type-pts-in");
    if (input) input.value = value;
    setTypePtsDisplay(row, value);
    const opt = document.querySelector(`#calc-type option[data-type-key="${key}"]`);
    if (opt) {
        opt.value = value;
        const label = row.querySelector(".cfg-label")?.textContent || key;
        opt.textContent = `${label} (${value} pts)`;
    }
    calcPoints();
}

window.removeType = async function (k) {
    const confirmed = await adminConfirm("Are you sure you want to delete this mission type?", {
        title: "Delete mission type",
        confirmLabel: "Delete",
        danger: true,
    });
    if (!confirmed) return;
    const e = document.getElementById("mt-" + k);
    if (e) e.remove();
    rebuildCalcTypeOptions();
    persistConfig();
};

function normalizeStoredLevelColor(color) {
    const raw = String(color || "").trim();
    if (!raw) return "#94a3b8";
    const hex = raw.match(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);
    if (hex) {
        const h = hex[1];
        if (h.length === 3) {
            return `#${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}`.toLowerCase();
        }
        return `#${h}`.toLowerCase();
    }
    const rgb = raw.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    if (rgb) {
        const toHex = (n) =>
            Math.max(0, Math.min(255, Number(n) || 0))
                .toString(16)
                .padStart(2, "0");
        return `#${toHex(rgb[1])}${toHex(rgb[2])}${toHex(rgb[3])}`;
    }
    return "#94a3b8";
}

function levelMediaHtml({ imageUrl = "", color = "#94a3b8", special = false } = {}) {
    const col = normalizeStoredLevelColor(color);
    const img = String(imageUrl || "").trim();
    if (img) {
        return `<img class="level-thumb" src="${escapeHtml(img)}" alt="" data-level-image="${escapeHtml(img)}" data-level-color="${escapeHtml(col)}">`;
    }
    const icon = special ? "ti-award" : "ti-medal";
    const specialClass = special ? " level-icon--special" : "";
    return `<span class="level-icon${specialClass}" data-level-color="${escapeHtml(col)}" style="background:${escapeHtml(col)};"><i class="ti ${icon}" aria-hidden="true"></i></span>`;
}

function createLevelRowElement({ id, name, description, min, max, color, imageUrl }) {
    const key = id || String(name).replace(/\s+/g, "");
    const col = normalizeStoredLevelColor(color);
    const minVal = min ?? 0;
    const maxVal = max === null || max === undefined ? "" : String(max);
    const img = String(imageUrl || "").trim();
    const row = document.createElement("div");
    row.className = "level-row";
    row.id = "lv-" + key;
    row.dataset.color = col;
    if (img) row.dataset.imageUrl = img;
    else delete row.dataset.imageUrl;
    row.innerHTML = `
      <div class="level-info">
        ${levelMediaHtml({ imageUrl: img, color: col })}
        <div><div class="level-name">${escapeHtml(name)}</div><div class="level-sub">${escapeHtml(description || "Custom level")}</div></div>
      </div>
      <div class="range-row">
        <input class="range-in" type="number" value="${escapeHtml(String(minVal))}" min="0" readonly tabindex="-1" aria-label="Min points" />
        <span class="range-sep">–</span>
        <input class="range-in" type="number" value="${escapeHtml(maxVal)}" min="0" placeholder="Max" readonly tabindex="-1" aria-label="Max points" />
        <span class="pts-unit" style="margin-left:2px;">pts</span>
        <button type="button" class="btn btn-edit btn-sm" style="margin-left:6px;" data-edit-level="${escapeHtml(key)}" aria-label="Edit volunteer level"><i class="ti ti-pencil" style="font-size:11px"></i></button>
        <button type="button" class="btn btn-r btn-sm" data-remove-level="${escapeHtml(key)}"><i class="ti ti-trash" style="font-size:11px"></i></button>
      </div>`;
    return row;
}

function renderLevelsList(levels) {
    const list = document.getElementById("level-list");
    if (!list) return;

    list.innerHTML = "";
    (levels || []).forEach((lv) => {
        list.appendChild(createLevelRowElement(lv));
    });
}

function bindLevelRow(row, key) {
    if (!row || row.dataset.wired === "1") return;
    row.dataset.wired = "1";
    row.querySelector("[data-edit-level]")?.addEventListener("click", () => openEditLevel(key));
    row.querySelector("[data-remove-level]")?.addEventListener("click", () => removeLevel(key));
}

function setLevelModalError(message) {
    const err = document.getElementById("nlError");
    if (!err) return;
    err.textContent = String(message || "").trim();
}

function isAllowedRecognitionImage(file) {
    if (!file) return false;
    const type = String(file.type || "").toLowerCase();
    const name = String(file.name || "").toLowerCase();
    return (
        /^image\/(jpeg|jpg|png|svg\+xml)$/i.test(type) ||
        /\.(jpe?g|png|svg)$/i.test(name)
    );
}

function resetImageDropzone(prefix, hintText) {
    if (prefix === "nl") pendingLevelImageFile = null;
    else pendingBadgeImageFile = null;
    const input = document.getElementById(`${prefix}-image`);
    const preview = document.getElementById(
        prefix === "nl" ? "nlImagePreview" : "nbImagePreview"
    );
    const icon = document.getElementById(
        prefix === "nl" ? "nlImageIcon" : "nbImageIcon"
    );
    const label = document.getElementById(
        prefix === "nl" ? "nlImageLabel" : "nbImageLabel"
    );
    const hint = document.getElementById(
        prefix === "nl" ? "nlImageHint" : "nbImageHint"
    );
    if (input) input.value = "";
    if (preview) {
        preview.hidden = true;
        preview.removeAttribute("src");
    }
    if (icon) icon.hidden = false;
    if (label) label.textContent = "Upload image";
    if (hint) hint.textContent = hintText || "JPG, PNG or validated SVG";
}

function resetLevelImageUi() {
    resetImageDropzone("nl", "JPG, PNG or validated SVG");
}

function resetBadgeImageUi() {
    resetImageDropzone("nb", "JPG, PNG or validated SVG");
}

function syncRecognitionTypeUi() {
    const levelPanel = document.getElementById("nlLevelPanel");
    const badgePanel = document.getElementById("nlBadgePanel");
    const hintText = document.getElementById("nlTypeHintText");
    const submit = document.getElementById("addLevelSubmit");
    const typeSelect = document.getElementById("nl-type");
    const typeField = document.getElementById("nlTypeField");
    const editing = Boolean(document.getElementById("nl-edit-key")?.value?.trim());
    const isLevel = recognitionModalType !== "badge";
    if (typeSelect) typeSelect.value = isLevel ? "level" : "badge";
    if (typeField) typeField.hidden = editing;
    if (levelPanel) levelPanel.hidden = !isLevel;
    if (badgePanel) badgePanel.hidden = isLevel;
    if (hintText) {
        hintText.textContent = isLevel
            ? "Volunteer levels are determined by accumulated points."
            : "Special badges are earned by fulfilling specific achievement requirements.";
    }
    if (!editing) {
        const title = document.getElementById("addLevelModalTitle");
        const sub = document.querySelector("#addLevelModal .level-modal__sub");
        if (title) title.textContent = isLevel ? "Add volunteer level" : "Add special badge";
        if (sub) {
            sub.textContent = isLevel
                ? "Create a volunteer level based on accumulated points."
                : "Create a special achievement badge.";
        }
        if (submit) submit.textContent = isLevel ? "Add level" : "Add badge";
    }
    syncBadgeTriggerUi();
}

const BADGE_TRIGGER_META = {
    completed_missions: {
        label: "Completed missions",
        thresholdLabel: "Required missions",
        panel: "count",
        awarding: "automatic",
    },
    mission_category: {
        label: "Mission category",
        panel: "category",
        awarding: "automatic",
    },
    volunteer_service_hours: {
        label: "Volunteer service hours",
        thresholdLabel: "Required hours",
        panel: "count",
        awarding: "automatic",
    },
    attendance_rate: {
        label: "Attendance rate",
        thresholdLabel: "Required attendance rate (%)",
        panel: "count",
        awarding: "automatic",
    },
    consecutive_missions: {
        label: "Consecutive missions",
        thresholdLabel: "Required consecutive missions",
        panel: "count",
        awarding: "automatic",
    },
    early_checkins: {
        label: "Early check-ins",
        thresholdLabel: "Required early check-ins",
        panel: "count",
        awarding: "automatic",
    },
    different_organizations: {
        label: "Different organizations",
        thresholdLabel: "Required organizations",
        panel: "count",
        awarding: "automatic",
    },
    leaderboard_ranking: {
        label: "Leaderboard ranking",
        panel: "leaderboard",
        awarding: "automatic",
    },
    first_donation: {
        label: "First donation",
        panel: "firstDonation",
        awarding: "automatic",
    },
    most_donations: {
        label: "Most donations",
        panel: "mostDonations",
        awarding: "automatic",
    },
    manual_recognition: {
        label: "Manual recognition",
        panel: "none",
        awarding: "manual",
    },
};

function populateMissionCategoryOptions() {
    const select = document.getElementById("nb-category");
    if (!select) return;
    const previous = select.value;
    const options = [];
    document.querySelectorAll("#type-list .cfg-row[id^='mt-']").forEach((row) => {
        const id = row.id.replace(/^mt-/, "");
        const name = row.querySelector(".cfg-label")?.textContent?.trim() || id;
        options.push({ id, name });
    });
    if (!options.length) {
        options.push(
            { id: "General", name: "General" },
            { id: "HealthMedical", name: "Health/Medical" },
            { id: "Environment", name: "Environment" },
            { id: "Education", name: "Education" },
            { id: "DisasterRelief", name: "Disaster Relief" }
        );
    }
    select.innerHTML = options
        .map(
            (opt) =>
                `<option value="${escapeHtml(opt.id)}">${escapeHtml(opt.name)}</option>`
        )
        .join("");
    if (previous && options.some((o) => o.id === previous)) {
        select.value = previous;
    }
}

function setBadgeTriggerValue(value, { close = true } = {}) {
    const trigger = BADGE_TRIGGER_META[value] ? value : "completed_missions";
    const hidden = document.getElementById("nb-trigger");
    const label = document.getElementById("nbTriggerLabel");
    const meta = BADGE_TRIGGER_META[trigger];
    if (hidden) hidden.value = trigger;
    if (label) label.textContent = meta.label;

    document.querySelectorAll("#nbTriggerMenu .recog-select__option").forEach((btn) => {
        const selected = btn.dataset.value === trigger;
        btn.classList.toggle("is-selected", selected);
        btn.setAttribute("aria-selected", selected ? "true" : "false");
    });

    if (close) closeTriggerSelect();
    syncBadgeTriggerUi();
}

function openTriggerSelect() {
    const menu = document.getElementById("nbTriggerMenu");
    const btn = document.getElementById("nbTriggerBtn");
    if (!menu || !btn) return;
    populateMissionCategoryOptions();
    menu.hidden = false;
    btn.setAttribute("aria-expanded", "true");
}

function closeTriggerSelect() {
    const menu = document.getElementById("nbTriggerMenu");
    const btn = document.getElementById("nbTriggerBtn");
    if (menu) menu.hidden = true;
    if (btn) btn.setAttribute("aria-expanded", "false");
}

function syncBadgeTriggerUi() {
    const trigger =
        document.getElementById("nb-trigger")?.value || "completed_missions";
    const meta = BADGE_TRIGGER_META[trigger] || BADGE_TRIGGER_META.completed_missions;
    const count = document.getElementById("nbCountFields");
    const category = document.getElementById("nbCategoryFields");
    const board = document.getElementById("nbLeaderboardFields");
    const firstDonation = document.getElementById("nbFirstDonationFields");
    const mostDonations = document.getElementById("nbMostDonationsFields");
    const thresholdLabel = document.getElementById("nbThresholdLabel");
    const award = document.getElementById("nbAwardingMethod");
    const awardIcon = document.getElementById("nbAwardingIcon");
    const awardText = document.getElementById("nbAwardingText");

    if (count) count.hidden = meta.panel !== "count";
    if (category) category.hidden = meta.panel !== "category";
    if (board) board.hidden = meta.panel !== "leaderboard";
    if (firstDonation) firstDonation.hidden = meta.panel !== "firstDonation";
    if (mostDonations) mostDonations.hidden = meta.panel !== "mostDonations";
    if (thresholdLabel && meta.thresholdLabel) {
        thresholdLabel.innerHTML = `${escapeHtml(meta.thresholdLabel)} <span class="req">*</span>`;
    }
    if (meta.panel === "category") populateMissionCategoryOptions();

    const isManual = meta.awarding === "manual";
    if (award) award.classList.toggle("is-manual", isManual);
    if (awardIcon) {
        awardIcon.className = isManual ? "ti ti-hand-stop" : "ti ti-bolt";
    }
    if (awardText) {
        awardText.textContent = isManual ? "Manual awarding" : "Automatic awarding";
    }
}

function setExistingLevelImagePreview(imageUrl = "") {
    const url = String(imageUrl || "").trim();
    resetLevelImageUi();
    if (!url) return;
    const preview = document.getElementById("nlImagePreview");
    const icon = document.getElementById("nlImageIcon");
    const label = document.getElementById("nlImageLabel");
    const hint = document.getElementById("nlImageHint");
    if (preview) {
        preview.hidden = false;
        preview.src = url;
    }
    if (icon) icon.hidden = true;
    if (label) label.textContent = "Current image";
    if (hint) hint.textContent = "Upload a new file to replace";
}

function closeAddLevelModal() {
    const overlay = document.getElementById("addLevelModal");
    if (!overlay) return;
    overlay.hidden = true;
    overlay.classList.remove("is-open");
    document.getElementById("addLevelForm")?.reset();
    const editKey = document.getElementById("nl-edit-key");
    if (editKey) editKey.value = "";
    recognitionModalType = "level";
    resetLevelImageUi();
    resetBadgeImageUi();
    setLevelModalError("");
    setBadgeTriggerValue("completed_missions", { close: true });
    syncRecognitionTypeUi();
    const title = document.getElementById("addLevelModalTitle");
    const sub = document.querySelector("#addLevelModal .level-modal__sub");
    if (title) title.textContent = "Add volunteer level";
    if (sub) {
        sub.textContent = "Create a volunteer level based on accumulated points.";
    }
    const submit = document.getElementById("addLevelSubmit");
    if (submit) {
        submit.disabled = false;
        submit.textContent = "Add level";
    }
}

function openRecognitionModal(defaultType = "level") {
    const overlay = document.getElementById("addLevelModal");
    if (!overlay) return;
    const isBadge = defaultType === "badge";
    document.getElementById("addLevelForm")?.reset();
    const editKey = document.getElementById("nl-edit-key");
    if (editKey) editKey.value = "";
    recognitionModalType = isBadge ? "badge" : "level";
    const typeSelect = document.getElementById("nl-type");
    if (typeSelect) typeSelect.value = recognitionModalType;
    resetLevelImageUi();
    resetBadgeImageUi();
    setLevelModalError("");
    const minInput = document.getElementById("nl-min");
    if (minInput) minInput.value = "0";
    const rankInput = document.getElementById("nb-rank");
    if (rankInput) rankInput.value = "1";
    const threshold = document.getElementById("nb-threshold");
    if (threshold) threshold.value = "1";
    const categoryCount = document.getElementById("nb-category-count");
    if (categoryCount) categoryCount.value = "1";
    setBadgeTriggerValue("completed_missions", { close: true });
    syncRecognitionTypeUi();
    const submit = document.getElementById("addLevelSubmit");
    if (submit) submit.disabled = false;
    overlay.hidden = false;
    overlay.classList.add("is-open");
    if (isBadge) document.getElementById("nb-name")?.focus();
    else document.getElementById("nl-name")?.focus();
}

window.showAddRecognition = function () {
    openRecognitionModal("level");
};

window.openEditLevel = function (key) {
    const row = document.getElementById("lv-" + key);
    const overlay = document.getElementById("addLevelModal");
    if (!row || !overlay) return;

    document.getElementById("addLevelForm")?.reset();
    resetBadgeImageUi();
    setLevelModalError("");

    const editKey = document.getElementById("nl-edit-key");
    if (editKey) editKey.value = key;
    recognitionModalType = "level";

    const name = row.querySelector(".level-name")?.textContent?.trim() || key;
    const description = row.querySelector(".level-sub")?.textContent?.trim() || "";
    const inputs = row.querySelectorAll(".range-in");
    const imageUrl =
        row.dataset.imageUrl ||
        row.querySelector("[data-level-image]")?.getAttribute("data-level-image") ||
        "";

    const nameEl = document.getElementById("nl-name");
    const descEl = document.getElementById("nl-desc");
    const minEl = document.getElementById("nl-min");
    const maxEl = document.getElementById("nl-max");
    if (nameEl) nameEl.value = name;
    if (descEl) descEl.value = description;
    if (minEl) minEl.value = inputs[0]?.value ?? "0";
    if (maxEl) maxEl.value = inputs[1]?.value ?? "";
    setExistingLevelImagePreview(imageUrl);

    syncRecognitionTypeUi();
    const title = document.getElementById("addLevelModalTitle");
    const sub = document.querySelector("#addLevelModal .level-modal__sub");
    const submit = document.getElementById("addLevelSubmit");
    if (title) title.textContent = "Edit volunteer level";
    if (sub) sub.textContent = "Update this level’s details and image.";
    if (submit) {
        submit.disabled = false;
        submit.textContent = "Save changes";
    }

    overlay.hidden = false;
    overlay.classList.add("is-open");
    document.getElementById("nl-name")?.focus();
};

function wireImageDropzone(dropzoneId, inputId, prefix) {
    const dropzone = document.getElementById(dropzoneId);
    const fileInput = document.getElementById(inputId);
    dropzone?.addEventListener("click", () => fileInput?.click());
    fileInput?.addEventListener("change", () => {
        const file = fileInput.files?.[0] || null;
        if (prefix === "nl") pendingLevelImageFile = file;
        else pendingBadgeImageFile = file;
        const preview = document.getElementById(
            prefix === "nl" ? "nlImagePreview" : "nbImagePreview"
        );
        const icon = document.getElementById(
            prefix === "nl" ? "nlImageIcon" : "nbImageIcon"
        );
        const label = document.getElementById(
            prefix === "nl" ? "nlImageLabel" : "nbImageLabel"
        );
        const hint = document.getElementById(
            prefix === "nl" ? "nlImageHint" : "nbImageHint"
        );
        if (!file) {
            resetImageDropzone(prefix);
            return;
        }
        if (!isAllowedRecognitionImage(file)) {
            if (prefix === "nl") pendingLevelImageFile = null;
            else pendingBadgeImageFile = null;
            fileInput.value = "";
            setLevelModalError("Image must be JPG, PNG, or SVG.");
            return;
        }
        setLevelModalError("");
        if (label) label.textContent = file.name;
        if (hint) hint.textContent = `${Math.round(file.size / 1024)} KB`;
        if (preview) {
            preview.hidden = false;
            preview.src = URL.createObjectURL(file);
        }
        if (icon) icon.hidden = true;
    });
}

function wireAddLevelModal() {
    const overlay = document.getElementById("addLevelModal");
    const form = document.getElementById("addLevelForm");
    const cancelBtn = document.getElementById("addLevelCancel");
    const closeX = document.getElementById("addLevelCloseX");
    if (!overlay || overlay.dataset.wired === "1") return;
    overlay.dataset.wired = "1";

    cancelBtn?.addEventListener("click", closeAddLevelModal);
    closeX?.addEventListener("click", closeAddLevelModal);
    overlay.addEventListener("click", (e) => {
        if (e.target === overlay) closeAddLevelModal();
    });
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && overlay.classList.contains("is-open")) {
            closeAddLevelModal();
        }
    });
    document.getElementById("nl-type")?.addEventListener("change", () => {
        recognitionModalType =
            document.getElementById("nl-type")?.value === "badge" ? "badge" : "level";
        syncRecognitionTypeUi();
        if (recognitionModalType === "badge") document.getElementById("nb-name")?.focus();
        else document.getElementById("nl-name")?.focus();
    });
    const triggerBtn = document.getElementById("nbTriggerBtn");
    const triggerMenu = document.getElementById("nbTriggerMenu");
    triggerBtn?.addEventListener("click", (e) => {
        e.preventDefault();
        const open = triggerMenu && !triggerMenu.hidden;
        if (open) closeTriggerSelect();
        else openTriggerSelect();
    });
    triggerMenu?.querySelectorAll(".recog-select__option").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.preventDefault();
            setBadgeTriggerValue(btn.dataset.value || "completed_missions");
        });
    });
    document.addEventListener("click", (e) => {
        const wrap = document.getElementById("nbTriggerSelect");
        if (!wrap || wrap.contains(e.target)) return;
        closeTriggerSelect();
    });
    wireImageDropzone("nlImageDropzone", "nl-image", "nl");
    wireImageDropzone("nbImageDropzone", "nb-image", "nb");
    form?.addEventListener("submit", (e) => {
        e.preventDefault();
        void addRecognitionFromModal();
    });
    setBadgeTriggerValue("completed_missions", { close: true });
    syncRecognitionTypeUi();
}

async function uploadRecognitionImage(file, folder, tag) {
    if (!file) return "";
    const uploaded = await uploadFileToCloudinary(file, {
        folder,
        resourceType: "image",
        maxBytes: 5 * 1024 * 1024,
        tags: [tag],
    });
    return uploaded.url || "";
}

async function addRecognitionFromModal() {
    if (recognitionModalType === "badge") {
        await addSpecialBadgeFromModal();
        return;
    }
    await addLevelFromModal();
}

async function addLevelFromModal() {
    const editKey = document.getElementById("nl-edit-key")?.value?.trim() || "";
    const name = document.getElementById("nl-name")?.value.trim() || "";
    const desc = document.getElementById("nl-desc")?.value.trim() || "";
    const mn = document.getElementById("nl-min")?.value;
    const mx = document.getElementById("nl-max")?.value || "";
    const submit = document.getElementById("addLevelSubmit");
    const submitLabel = editKey ? "Save changes" : "Add level";
    if (!name) {
        setLevelModalError("Level name is required.");
        document.getElementById("nl-name")?.focus();
        return;
    }
    if (mn === "" || mn == null || Number.isNaN(Number(mn))) {
        setLevelModalError("Min points is required.");
        document.getElementById("nl-min")?.focus();
        return;
    }

    const key = editKey || name.replace(/\s+/g, "");
    if (!editKey && document.getElementById("lv-" + key)) {
        setLevelModalError("A level with this name already exists.");
        return;
    }
    if (editKey && !document.getElementById("lv-" + editKey)) {
        setLevelModalError("Volunteer level not found.");
        return;
    }

    const existingRow = editKey ? document.getElementById("lv-" + editKey) : null;
    let imageUrl =
        existingRow?.dataset.imageUrl ||
        existingRow?.querySelector("[data-level-image]")?.getAttribute("data-level-image") ||
        "";

    if (pendingLevelImageFile) {
        if (submit) {
            submit.disabled = true;
            submit.textContent = "Uploading…";
        }
        try {
            imageUrl = await uploadRecognitionImage(
                pendingLevelImageFile,
                "kalinga/platform/levels",
                "volunteer-level"
            );
        } catch (err) {
            console.error(err);
            setLevelModalError(err?.message || "Could not upload image.");
            if (submit) {
                submit.disabled = false;
                submit.textContent = submitLabel;
            }
            return;
        }
    }

    const colors = ["#94a3b8", "#3b82f6", "#10b981", "#8b5cf6", "#f59e0b", "#a78bfa"];
    const existingColor =
        existingRow?.dataset.color ||
        existingRow?.querySelector("[data-level-color]")?.getAttribute("data-level-color") ||
        "";
    const col = normalizeStoredLevelColor(
        existingColor || colors[Math.floor(Math.random() * colors.length)]
    );

    const nextRow = createLevelRowElement({
        id: key,
        name,
        description: desc || "Custom level",
        min: parseFloat(mn) || 0,
        max: mx === "" ? null : parseFloat(mx),
        color: col,
        imageUrl,
    });

    if (existingRow) {
        existingRow.replaceWith(nextRow);
    } else {
        document.getElementById("level-list")?.appendChild(nextRow);
    }
    bindLevelRow(nextRow, key);
    closeAddLevelModal();
    await persistLevelsAndRecalculate();
}

function createSpecialBadgeRowElement(badge) {
    const key = String(badge.id || badge.name || "")
        .replace(/\s+/g, "")
        .trim();
    const name = badge.name || key;
    const description = badge.description || "Special badge";
    const triggerKey = badge.triggerType || "completed_missions";
    const trigger =
        BADGE_TRIGGER_META[triggerKey]?.label ||
        String(triggerKey).replace(/_/g, " ");
    const rarity = badge.rarity || "epic";
    const imageUrl = badge.imageUrl || "";
    const row = document.createElement("div");
    row.className = "level-row";
    row.id = "sb-" + key;
    row.dataset.description = description;
    row.dataset.triggerType = badge.triggerType || "completed_missions";
    row.dataset.missionCategory = badge.missionCategory || "";
    row.dataset.leaderboardPeriod = badge.leaderboardPeriod || "quarterly";
    row.dataset.requiredRank = String(badge.requiredRank ?? 1);
    row.dataset.requiredValue = String(
        badge.requiredValue == null ? "" : badge.requiredValue
    );
    row.dataset.rarity = rarity;
    row.dataset.awardingMethod = badge.awardingMethod || "automatic";
    row.dataset.color = badge.color || "#8b5cf6";
    if (imageUrl) row.dataset.imageUrl = imageUrl;
    const media = imageUrl
        ? `<img class="level-thumb" src="${escapeHtml(imageUrl)}" alt="" data-badge-image="${escapeHtml(imageUrl)}" data-level-color="${escapeHtml(badge.color || "#8b5cf6")}">`
        : levelMediaHtml({
              imageUrl: "",
              color: badge.color || "#8b5cf6",
              special: true,
          });
    row.innerHTML = `
      <div class="level-info">
        ${media}
        <div>
          <div class="level-name">${escapeHtml(name)}</div>
          <div class="level-sub">${escapeHtml(description)} · ${escapeHtml(trigger)}</div>
        </div>
      </div>
      <div class="range-row">
        <span class="preview-chip" style="border-color:#c4b5fd;color:#6d28d9;background:#f5f3ff;">Special</span>
        <button type="button" class="btn btn-r btn-sm" style="margin-left:6px;" data-remove-badge="${escapeHtml(key)}"><i class="ti ti-trash" style="font-size:11px"></i></button>
      </div>`;
    return row;
}

function bindSpecialBadgeRow(row, key) {
    row.querySelector("[data-remove-badge]")?.addEventListener("click", () => {
        void removeSpecialBadge(key);
    });
}

function renderSpecialBadgesList(badges) {
    const list = document.getElementById("special-badge-list");
    const hint = document.getElementById("specialBadgeEmptyHint");
    if (!list) return;
    list.innerHTML = "";
    (badges || []).forEach((badge) => {
        const row = createSpecialBadgeRowElement(badge);
        const key = row.id.replace(/^sb-/, "");
        bindSpecialBadgeRow(row, key);
        list.appendChild(row);
    });
    if (hint) hint.hidden = Boolean(badges?.length);
}

async function addSpecialBadgeFromModal() {
    const name = document.getElementById("nb-name")?.value.trim() || "";
    const desc = document.getElementById("nb-desc")?.value.trim() || "";
    const triggerType =
        document.getElementById("nb-trigger")?.value || "completed_missions";
    const meta = BADGE_TRIGGER_META[triggerType] || BADGE_TRIGGER_META.completed_missions;
    const leaderboardPeriod =
        document.getElementById("nb-period")?.value || "quarterly";
    const requiredRank = Number(document.getElementById("nb-rank")?.value || 1);
    const missionCategory = document.getElementById("nb-category")?.value || "";
    const categoryCount = Number(
        document.getElementById("nb-category-count")?.value || 1
    );
    const requiredValue = Number(
        triggerType === "mission_category"
            ? categoryCount
            : document.getElementById("nb-threshold")?.value || 0
    );
    const rarity = "epic";
    const awardingMethod = meta.awarding === "manual" ? "manual" : "automatic";
    const submit = document.getElementById("addLevelSubmit");

    if (!name) {
        setLevelModalError("Badge name is required.");
        document.getElementById("nb-name")?.focus();
        return;
    }
    if (triggerType === "leaderboard_ranking" && (!requiredRank || requiredRank < 1)) {
        setLevelModalError("Required rank must be at least 1.");
        document.getElementById("nb-rank")?.focus();
        return;
    }
    if (triggerType === "mission_category" && !missionCategory) {
        setLevelModalError("Mission category is required.");
        document.getElementById("nb-category")?.focus();
        return;
    }
    if (
        meta.panel === "count" &&
        (!Number.isFinite(requiredValue) || requiredValue < 1)
    ) {
        setLevelModalError("Required value must be at least 1.");
        document.getElementById("nb-threshold")?.focus();
        return;
    }
    if (
        meta.panel === "category" &&
        (!Number.isFinite(requiredValue) || requiredValue < 1)
    ) {
        setLevelModalError("Required missions in category must be at least 1.");
        document.getElementById("nb-category-count")?.focus();
        return;
    }

    const key = name.replace(/\s+/g, "");
    if (document.getElementById("sb-" + key) || document.getElementById("lv-" + key)) {
        setLevelModalError("A recognition with this name already exists.");
        return;
    }

    let imageUrl = "";
    if (pendingBadgeImageFile) {
        if (submit) {
            submit.disabled = true;
            submit.textContent = "Uploading…";
        }
        try {
            imageUrl = await uploadRecognitionImage(
                pendingBadgeImageFile,
                "kalinga/platform/badges",
                "special-badge"
            );
        } catch (err) {
            console.error(err);
            setLevelModalError(err?.message || "Could not upload image.");
            if (submit) {
                submit.disabled = false;
                submit.textContent = "Add badge";
            }
            return;
        }
    }

    const badge = {
        id: key,
        name,
        description: desc || "Special badge",
        type: "special",
        triggerType,
        missionCategory: triggerType === "mission_category" ? missionCategory : "",
        leaderboardPeriod,
        requiredRank: triggerType === "most_donations" ? 1 : requiredRank,
        requiredValue:
            meta.panel === "count" || meta.panel === "category"
                ? requiredValue
                : triggerType === "first_donation"
                  ? 1
                  : null,
        rarity,
        awardingMethod,
        color: "#8b5cf6",
        imageUrl,
        active: true,
    };
    const row = createSpecialBadgeRowElement(badge);
    bindSpecialBadgeRow(row, key);
    document.getElementById("special-badge-list")?.appendChild(row);
    const hint = document.getElementById("specialBadgeEmptyHint");
    if (hint) hint.hidden = true;
    closeAddLevelModal();
    await saveConfigToFirestore({ silent: true, recalculateLevels: true });
}

window.removeSpecialBadge = async function (k) {
    const confirmed = await adminConfirm("Are you sure you want to delete this badge?", {
        title: "Delete badge",
        confirmLabel: "Delete",
        danger: true,
    });
    if (!confirmed) return;
    const e = document.getElementById("sb-" + k);
    if (e) e.remove();
    const list = document.getElementById("special-badge-list");
    const hint = document.getElementById("specialBadgeEmptyHint");
    if (hint) hint.hidden = Boolean(list?.children?.length);
    await saveConfigToFirestore({ silent: true, recalculateLevels: true });
};

window.removeLevel = async function (k) {
    const confirmed = await adminConfirm("Are you sure you want to delete this level?", {
        title: "Delete level",
        confirmLabel: "Delete",
        danger: true,
    });
    if (!confirmed) return;
    const e = document.getElementById("lv-" + k);
    if (e) e.remove();
    await persistLevelsAndRecalculate();
};

function collectConfigFromDom() {
    const missionTypes = [];
    document.querySelectorAll("#type-list .cfg-row[id^='mt-']").forEach((row) => {
        const id = row.id.replace(/^mt-/, "");
        missionTypes.push({
            id,
            name: row.querySelector(".cfg-label")?.textContent?.trim() || id,
            description: getTypeRowDescription(row),
            basePoints: getTypeRowBasePts(row),
            active: row.querySelector(".toggle")?.classList.contains("on") ?? true,
        });
    });

    const durationMultipliers = [];
    document.querySelectorAll("#tab-mission .mult-row").forEach((row, i) => {
        const sub = row.querySelector(".mult-sub")?.textContent?.trim() || "";
        let minHours =
            row.dataset.minHours !== undefined && row.dataset.minHours !== ""
                ? parseFloat(row.dataset.minHours)
                : null;
        let maxHours =
            row.dataset.maxHours !== undefined && row.dataset.maxHours !== ""
                ? parseFloat(row.dataset.maxHours)
                : null;

        if (minHours == null && maxHours == null && sub) {
            const parsed = parseDurationBoundsFromSub(sub);
            minHours = parsed.minHours;
            maxHours = parsed.maxHours;
        }
        durationMultipliers.push({
            id: row.dataset.tierId || `tier-${i}`,
            label: row.querySelector(".mult-label")?.textContent?.trim() || "",
            sub,
            minHours: Number.isFinite(minHours) ? minHours : null,
            maxHours: Number.isFinite(maxHours) ? maxHours : null,
            multiplier: parseFloat(row.querySelector(".mult-in")?.value) || 1,
        });
    });

    const levels = [];
    document.querySelectorAll("#level-list .level-row[id^='lv-']").forEach((row) => {
        const inputs = row.querySelectorAll(".range-in");
        const imageUrl =
            row.dataset.imageUrl ||
            row.querySelector("[data-level-image]")?.getAttribute("data-level-image") ||
            "";
        const minRaw = parseFloat(inputs[0]?.value);
        const maxRaw =
            inputs[1]?.value === "" || inputs[1]?.value == null
                ? null
                : parseFloat(inputs[1]?.value);
        levels.push({
            id: row.id.replace(/^lv-/, ""),
            name: row.querySelector(".level-name")?.textContent?.trim() || "",
            description: row.querySelector(".level-sub")?.textContent?.trim() || "",
            min: Number.isFinite(minRaw) ? minRaw : 0,
            max: Number.isFinite(maxRaw) ? maxRaw : null,
            color: normalizeStoredLevelColor(
                row.dataset.color ||
                    row.querySelector("[data-level-color]")?.getAttribute("data-level-color") ||
                    row.querySelector(".level-dot")?.style.background ||
                    "#94a3b8"
            ),
            imageUrl: String(imageUrl || "").trim(),
        });
    });

    const specialBadges = [];
    document.querySelectorAll("#special-badge-list .level-row[id^='sb-']").forEach((row) => {
        const id = row.id.replace(/^sb-/, "");
        const imageUrl =
            row.dataset.imageUrl ||
            row.querySelector("[data-badge-image]")?.getAttribute("data-badge-image") ||
            "";
        specialBadges.push({
            id,
            name: row.querySelector(".level-name")?.textContent?.trim() || id,
            description: row.dataset.description || "Special badge",
            type: "special",
            triggerType: row.dataset.triggerType || "completed_missions",
            missionCategory: row.dataset.missionCategory || "",
            leaderboardPeriod: row.dataset.leaderboardPeriod || "quarterly",
            requiredRank: Number(row.dataset.requiredRank || 1),
            requiredValue:
                row.dataset.requiredValue === ""
                    ? null
                    : Number(row.dataset.requiredValue),
            rarity: row.dataset.rarity || "epic",
            awardingMethod: row.dataset.awardingMethod || "automatic",
            color: row.dataset.color || "#8b5cf6",
            imageUrl: String(imageUrl || "").trim(),
            active: true,
        });
    });

    const normalizedLevels = normalizeVolunteerLevelBands(levels);

    // Level badges stay in sync for unlocks; special badges append alongside them.
    return {
        missionTypes,
        durationMultipliers,
        levels: normalizedLevels,
        specialBadges,
        badges: [...badgesFromLevels(normalizedLevels), ...specialBadges],
    };
}

function applyNormalizedLevelsToDom(levels) {
    (levels || []).forEach((lv) => {
        const row = document.getElementById("lv-" + lv.id);
        if (!row) return;
        const inputs = row.querySelectorAll(".range-in");
        if (inputs[0]) inputs[0].value = String(Number(lv.min) || 0);
        if (inputs[1]) {
            inputs[1].value =
                lv.max == null || lv.max === "" ? "" : String(lv.max);
        }
    });
}

function showConfigSaveToast(updatedVolunteers = 0) {
    flashSaved();
    const toast = document.getElementById("configSaveToast");
    if (!toast) return;
    toast.hidden = false;
    toast.innerHTML = `<i class="ti ti-check"></i> Saved${
        updatedVolunteers
            ? ` · ${updatedVolunteers} volunteer${
                  updatedVolunteers === 1 ? "" : "s"
              } updated`
            : ""
    }`;
    setTimeout(() => {
        toast.hidden = true;
    }, 3500);
}

async function saveConfigToFirestore(options = {}) {
    const { silent = false, recalculateLevels = !silent } = options;
    const collected = collectConfigFromDom();
    const levelCheck = validateVolunteerLevels(collected.levels);
    if (!levelCheck.ok) {
        console.warn("[WARN] invalid volunteer levels:", levelCheck.errors);
        if (!silent || recalculateLevels) {
            await adminAlert(levelCheck.errors.join("\n"), {
                title: "Invalid volunteer levels",
            });
        }
        return false;
    }

    collected.levels = levelCheck.levels || collected.levels;
    applyNormalizedLevelsToDom(collected.levels);
    collected.badges = [
        ...badgesFromLevels(collected.levels),
        ...(collected.specialBadges || []),
    ];

    const payload = {
        ...collected,
        basePointsByType: deleteField(),
        updatedAt: serverTimestamp(),
    };
    try {
        await setDoc(doc(db, ...CONFIG_DOC), payload, { merge: true });
        clearPlatformConfigCache();

        let updatedVolunteers = 0;
        if (recalculateLevels) {
            try {
                updatedVolunteers = await recalculateVolunteerLevelsFromConfig(
                    collected.levels
                );
            } catch (recalcErr) {
                console.error("[ERROR] recalculate volunteer levels:", recalcErr);
                await adminAlert(
                    "Levels were saved, but volunteer levels could not be recalculated. They will update the next time volunteers earn points.",
                    { title: "Partial save" }
                );
            }
        }

        if (!silent || recalculateLevels) {
            showConfigSaveToast(updatedVolunteers);
        }
        return true;
    } catch (err) {
        console.error("[ERROR] save config:", err);
        if (!silent || recalculateLevels) {
            await adminAlert(
                "Could not save config. Check Firestore rules for platform_config/settings.",
                { title: "Save failed" }
            );
        }
        return false;
    }
}

function persistConfig() {
    saveConfigToFirestore({ silent: true });
}

/** Save levels and reassign volunteerLevel from totalPoints for all volunteers. */
async function persistLevelsAndRecalculate() {
    return saveConfigToFirestore({ silent: true, recalculateLevels: true });
}

async function loadConfigFromFirestore() {
    try {
        const ref = doc(db, ...CONFIG_DOC);
        const snap = await getDoc(ref);
        const data = snap.exists() ? snap.data() : {};

        let missionTypes =
            Array.isArray(data.missionTypes) && data.missionTypes.length > 0
                ? data.missionTypes
                : null;
        let durationMultipliers =
            Array.isArray(data.durationMultipliers) &&
            data.durationMultipliers.length > 0
                ? data.durationMultipliers
                : null;
        let levels = Array.isArray(data.levels) && data.levels.length > 0 ? data.levels : null;
        let specialBadges = Array.isArray(data.specialBadges) ? data.specialBadges : null;
        if (!specialBadges && Array.isArray(data.badges)) {
            specialBadges = data.badges.filter(
                (b) => String(b?.type || "").toLowerCase() === "special"
            );
        }

        const needsSeed = !missionTypes || !durationMultipliers || !levels;
        if (needsSeed) {
            const initial = buildInitialPlatformConfigSeed();
            const seedPayload = {
                basePointsByType: deleteField(),
                updatedAt: serverTimestamp(),
            };
            if (!missionTypes) {
                missionTypes = initial.missionTypes;
                seedPayload.missionTypes = missionTypes;
            }
            if (!durationMultipliers) {
                durationMultipliers = initial.durationMultipliers;
                seedPayload.durationMultipliers = durationMultipliers;
            }
            if (!levels) {
                levels = initial.levels;
                seedPayload.levels = levels;
                seedPayload.badges = badgesFromLevels(levels);
                seedPayload.specialBadges = [];
            }
            await setDoc(ref, seedPayload, { merge: true });
            clearPlatformConfigCache();
        }

        renderMissionTypesList(missionTypes || []);
        renderDurationMultipliers(durationMultipliers || []);
        renderLevelsList(levels || []);
        renderSpecialBadgesList(specialBadges || []);
    } catch (err) {
        console.warn("[WARN] load config:", err);
        renderMissionTypesList([]);
        renderDurationMultipliers([]);
        renderLevelsList([]);
        renderSpecialBadgesList([]);
    }
    bindAllConfigRows();
}

function bindAllConfigRows() {
    document.querySelectorAll("#type-list .cfg-row[id^='mt-']").forEach((row) => {
        const key = row.id.replace(/^mt-/, "");
        bindTypeRow(row, key);
    });
    rebuildCalcTypeOptions();

    document.querySelectorAll("#level-list .level-row[id^='lv-']").forEach((row) => {
        const key = row.id.replace(/^lv-/, "");
        bindLevelRow(row, key);
    });

    document.querySelectorAll("#special-badge-list .level-row[id^='sb-']").forEach((row) => {
        const key = row.id.replace(/^sb-/, "");
        bindSpecialBadgeRow(row, key);
    });
}
