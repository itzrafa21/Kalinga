import { auth, db } from "./firebase.js";
import "./admin-theme.js";
import { adminAlert, adminConfirm } from "./admin-dialog.js";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc, setDoc, serverTimestamp, deleteField } from "firebase/firestore";
import { clearPlatformConfigCache, parseDurationBoundsFromSub } from "./platform-config.js";
import {
    badgesFromLevels,
    buildInitialPlatformConfigSeed,
} from "./platform-config-seed.js";
import { uploadFileToCloudinary } from "./cloudinary-upload.js";

const CONFIG_DOC = ["platform_config", "settings"];

/** @type {File|null} */
let pendingLevelImageFile = null;

document.addEventListener("DOMContentLoaded", () => {
    checkAdminAuth();

    const saveBtn = document.getElementById("configSaveAllBtn");
    if (saveBtn) {
        saveBtn.addEventListener("click", () => saveConfigToFirestore());
    }
    wireAddLevelModal();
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

window.showAddType = function () {
    document.getElementById("add-type-form").style.display = "block";
    document.getElementById("nt-name").focus();
};

function createTypeRowElement({ id, name, description, basePoints, active }) {
    const key = id || String(name).replace(/\s+/g, "");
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
    const form = document.getElementById("add-type-form");
    if (!list || !form) return;

    list.querySelectorAll(".cfg-row[id^='mt-']").forEach((row) => row.remove());

    types.forEach((t) => {
        const row = createTypeRowElement(t);
        list.insertBefore(row, form);
    });

    rebuildCalcTypeOptions();
}

window.addType = function () {
    const name = document.getElementById("nt-name").value.trim();
    const desc = document.getElementById("nt-desc").value.trim();
    const pts = parseInt(document.getElementById("nt-pts").value, 10) || 5;
    if (!name) return;
    const key = name.replace(/\s+/g, "");
    const row = createTypeRowElement({
        id: key,
        name,
        description: desc || "Custom type",
        basePoints: pts,
        active: true,
    });
    bindTypeRow(row, key);
    document.getElementById("type-list").insertBefore(row, document.getElementById("add-type-form"));
    rebuildCalcTypeOptions();

    document.getElementById("nt-name").value = "";
    document.getElementById("nt-desc").value = "";
    document.getElementById("nt-pts").value = "";
    document.getElementById("add-type-form").style.display = "none";

    persistConfig();
};

function getTypeRowBasePts(row) {
    const input = row.querySelector(".type-pts-in");
    if (input) return parseInt(input.value, 10) || 0;
    return parseInt(row.dataset.basePts || row.getAttribute("data-base-pts") || "5", 10);
}

function getTypeRowDescription(row) {
    const input = row.querySelector(".type-desc-in");
    if (input) return input.value.trim();
    return row.querySelector(".cfg-sub")?.textContent?.trim() || "";
}

function setTypePtsDisplay(row, pts) {
    const display = row.querySelector(".type-pts-display");
    if (display) display.textContent = String(pts);
}

function startTypeEdit(key) {
    const row = document.getElementById("mt-" + key);
    if (!row || row.classList.contains("is-editing")) return;

    const sub = row.querySelector(".cfg-sub");
    const desc = sub?.textContent?.trim() || "";
    const pts = getTypeRowBasePts(row);

    row.dataset.editDesc = desc;
    row.dataset.editPts = String(pts);

    if (sub) {
        const input = document.createElement("input");
        input.type = "text";
        input.className = "type-desc-in";
        input.value = desc;
        input.setAttribute("aria-label", "Mission type description");
        sub.replaceWith(input);
    }

    const ptsInput = row.querySelector(".type-pts-in");
    if (ptsInput) {
        ptsInput.disabled = false;
        ptsInput.value = String(pts);
    }

    row.classList.add("is-editing");

    const btn = row.querySelector("[data-edit-type]");
    if (btn) {
        btn.innerHTML = '<i class="ti ti-check" style="font-size:12px"></i>';
        btn.setAttribute("aria-label", "Save mission type");
    }

    (row.querySelector(".type-desc-in") || ptsInput)?.focus();
}

function saveTypeEdit(key) {
    const row = document.getElementById("mt-" + key);
    if (!row) return;

    const descInput = row.querySelector(".type-desc-in");
    const desc = descInput?.value.trim() || row.dataset.editDesc || "";
    const pts = getTypeRowBasePts(row);

    if (descInput) {
        const sub = document.createElement("div");
        sub.className = "cfg-sub";
        sub.textContent = desc;
        descInput.replaceWith(sub);
    }

    const ptsInput = row.querySelector(".type-pts-in");
    if (ptsInput) ptsInput.disabled = true;

    syncTypeBasePts(key, pts);
    setTypePtsDisplay(row, pts);
    row.classList.remove("is-editing");

    const btn = row.querySelector("[data-edit-type]");
    if (btn) {
        btn.innerHTML = '<i class="ti ti-pencil" style="font-size:12px"></i>';
        btn.setAttribute("aria-label", "Edit mission type");
    }

    flashSaved();
    persistConfig();
}

function cancelTypeEdit(key) {
    const row = document.getElementById("mt-" + key);
    if (!row || !row.classList.contains("is-editing")) return;

    const desc = row.dataset.editDesc || "";
    const pts = row.dataset.editPts || "5";
    const descInput = row.querySelector(".type-desc-in");

    if (descInput) {
        const sub = document.createElement("div");
        sub.className = "cfg-sub";
        sub.textContent = desc;
        descInput.replaceWith(sub);
    }

    const ptsInput = row.querySelector(".type-pts-in");
    if (ptsInput) {
        ptsInput.value = pts;
        ptsInput.disabled = true;
    }

    setTypePtsDisplay(row, pts);
    row.classList.remove("is-editing");

    const btn = row.querySelector("[data-edit-type]");
    if (btn) {
        btn.innerHTML = '<i class="ti ti-pencil" style="font-size:12px"></i>';
        btn.setAttribute("aria-label", "Edit mission type");
    }
}

window.toggleTypeEdit = function (key) {
    const row = document.getElementById("mt-" + key);
    if (!row) return;
    if (row.classList.contains("is-editing")) saveTypeEdit(key);
    else startTypeEdit(key);
};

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
    const toggle = row.querySelector(".toggle");
    const pill = row.querySelector(".status-pill");
    toggle.addEventListener("click", () => {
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
    row.querySelector("[data-edit-type]")?.addEventListener("click", () => toggleTypeEdit(key));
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

function createLevelRowElement({ id, name, description, min, max, color, imageUrl }) {
    const key = id || String(name).replace(/\s+/g, "");
    const col = normalizeStoredLevelColor(color);
    const minVal = min ?? 0;
    const maxVal = max === null || max === undefined ? "" : String(max);
    const img = String(imageUrl || "").trim();
    const media = img
        ? `<img class="level-thumb" src="${escapeHtml(img)}" alt="" data-level-image="${escapeHtml(img)}" data-level-color="${escapeHtml(col)}">`
        : `<div class="level-dot" data-level-color="${escapeHtml(col)}" style="background:${escapeHtml(col)};"></div>`;
    const row = document.createElement("div");
    row.className = "level-row";
    row.id = "lv-" + key;
    if (img) row.dataset.imageUrl = img;
    row.innerHTML = `
      <div class="level-info">
        ${media}
        <div><div class="level-name">${escapeHtml(name)}</div><div class="level-sub">${escapeHtml(description || "Custom level")}</div></div>
      </div>
      <div class="range-row">
        <input class="range-in" type="number" value="${escapeHtml(String(minVal))}" min="0" />
        <span class="range-sep">–</span>
        <input class="range-in" type="number" value="${escapeHtml(maxVal)}" min="0" placeholder="Max" />
        <span class="pts-unit" style="margin-left:2px;">pts</span>
        <button type="button" class="btn btn-r btn-sm" style="margin-left:6px;" data-remove-level="${escapeHtml(key)}"><i class="ti ti-trash" style="font-size:11px"></i></button>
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
    row.querySelectorAll(".range-in").forEach((input) => {
        input.addEventListener("change", () => persistConfig());
    });
    row.querySelector("[data-remove-level]")?.addEventListener("click", () => removeLevel(key));
}

function setLevelModalError(message) {
    const err = document.getElementById("nlError");
    if (!err) return;
    err.textContent = String(message || "").trim();
}

function resetLevelImageUi() {
    pendingLevelImageFile = null;
    const input = document.getElementById("nl-image");
    const preview = document.getElementById("nlImagePreview");
    const icon = document.getElementById("nlImageIcon");
    const label = document.getElementById("nlImageLabel");
    const hint = document.getElementById("nlImageHint");
    if (input) input.value = "";
    if (preview) {
        preview.hidden = true;
        preview.removeAttribute("src");
    }
    if (icon) icon.hidden = false;
    if (label) label.textContent = "Upload image";
    if (hint) hint.textContent = "JPG or PNG, optional";
}

function closeAddLevelModal() {
    const overlay = document.getElementById("addLevelModal");
    if (!overlay) return;
    overlay.hidden = true;
    overlay.classList.remove("is-open");
    document.getElementById("addLevelForm")?.reset();
    resetLevelImageUi();
    setLevelModalError("");
    const submit = document.getElementById("addLevelSubmit");
    if (submit) {
        submit.disabled = false;
        submit.textContent = "Add level";
    }
}

window.showAddLevel = function () {
    const overlay = document.getElementById("addLevelModal");
    if (!overlay) return;
    document.getElementById("addLevelForm")?.reset();
    resetLevelImageUi();
    setLevelModalError("");
    overlay.hidden = false;
    overlay.classList.add("is-open");
    document.getElementById("nl-name")?.focus();
};

window.closeAddLevelModal = closeAddLevelModal;

function wireAddLevelModal() {
    const overlay = document.getElementById("addLevelModal");
    const form = document.getElementById("addLevelForm");
    const dropzone = document.getElementById("nlImageDropzone");
    const fileInput = document.getElementById("nl-image");
    const cancelBtn = document.getElementById("addLevelCancel");
    if (!overlay || overlay.dataset.wired === "1") return;
    overlay.dataset.wired = "1";

    cancelBtn?.addEventListener("click", closeAddLevelModal);
    overlay.addEventListener("click", (e) => {
        if (e.target === overlay) closeAddLevelModal();
    });
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && overlay.classList.contains("is-open")) {
            closeAddLevelModal();
        }
    });
    dropzone?.addEventListener("click", () => fileInput?.click());
    fileInput?.addEventListener("change", () => {
        const file = fileInput.files?.[0] || null;
        pendingLevelImageFile = file;
        const preview = document.getElementById("nlImagePreview");
        const icon = document.getElementById("nlImageIcon");
        const label = document.getElementById("nlImageLabel");
        const hint = document.getElementById("nlImageHint");
        if (!file) {
            resetLevelImageUi();
            return;
        }
        if (!/^image\/(jpeg|jpg|png)$/i.test(file.type)) {
            pendingLevelImageFile = null;
            fileInput.value = "";
            setLevelModalError("Image must be JPG or PNG.");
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
    form?.addEventListener("submit", (e) => {
        e.preventDefault();
        void addLevelFromModal();
    });
}

async function addLevelFromModal() {
    const name = document.getElementById("nl-name")?.value.trim() || "";
    const desc = document.getElementById("nl-desc")?.value.trim() || "";
    const mn = document.getElementById("nl-min")?.value || "0";
    const mx = document.getElementById("nl-max")?.value || "";
    const submit = document.getElementById("addLevelSubmit");
    if (!name) {
        setLevelModalError("Level name is required.");
        document.getElementById("nl-name")?.focus();
        return;
    }

    const key = name.replace(/\s+/g, "");
    if (document.getElementById("lv-" + key)) {
        setLevelModalError("A level with this name already exists.");
        return;
    }

    let imageUrl = "";
    if (pendingLevelImageFile) {
        if (submit) {
            submit.disabled = true;
            submit.textContent = "Uploading…";
        }
        try {
            const uploaded = await uploadFileToCloudinary(pendingLevelImageFile, {
                folder: "kalinga/platform/levels",
                resourceType: "image",
                maxBytes: 5 * 1024 * 1024,
                tags: ["volunteer-level", key],
            });
            imageUrl = uploaded.url || "";
        } catch (err) {
            console.error(err);
            setLevelModalError(err?.message || "Could not upload image.");
            if (submit) {
                submit.disabled = false;
                submit.textContent = "Add level";
            }
            return;
        }
    }

    const colors = ["#94a3b8", "#3b82f6", "#10b981", "#8b5cf6", "#f59e0b", "#a78bfa"];
    const col = colors[Math.floor(Math.random() * colors.length)];
    const row = createLevelRowElement({
        id: key,
        name,
        description: desc || "Custom level",
        min: parseFloat(mn) || 0,
        max: mx === "" ? null : parseFloat(mx),
        color: col,
        imageUrl,
    });
    bindLevelRow(row, key);
    document.getElementById("level-list")?.appendChild(row);
    closeAddLevelModal();
    persistConfig();
}

window.addLevel = function () {
    void addLevelFromModal();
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
    persistConfig();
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
        levels.push({
            id: row.id.replace(/^lv-/, ""),
            name: row.querySelector(".level-name")?.textContent?.trim() || "",
            description: row.querySelector(".level-sub")?.textContent?.trim() || "",
            min: parseFloat(inputs[0]?.value) || 0,
            max: inputs[1]?.value === "" ? null : parseFloat(inputs[1]?.value),
            color: normalizeStoredLevelColor(
                row.querySelector("[data-level-color]")?.getAttribute("data-level-color") ||
                    row.querySelector(".level-dot")?.style.background ||
                    "#94a3b8"
            ),
            imageUrl: String(imageUrl || "").trim(),
        });
    });

    // Levels are the single recognition source; badges stay in sync for unlocks.
    return {
        missionTypes,
        durationMultipliers,
        levels,
        badges: badgesFromLevels(levels),
    };
}

async function saveConfigToFirestore(options = {}) {
    const { silent = false } = options;
    const payload = {
        ...collectConfigFromDom(),
        basePointsByType: deleteField(),
        updatedAt: serverTimestamp(),
    };
    try {
        await setDoc(doc(db, ...CONFIG_DOC), payload, { merge: true });
        clearPlatformConfigCache();
        if (!silent) {
            flashSaved();
            const toast = document.getElementById("configSaveToast");
            if (toast) {
                toast.hidden = false;
                setTimeout(() => {
                    toast.hidden = true;
                }, 2500);
            }
        }
    } catch (err) {
        console.error("[ERROR] save config:", err);
        if (!silent) {
            await adminAlert(
                "Could not save config. Check Firestore rules for platform_config/settings.",
                { title: "Save failed" }
            );
        }
    }
}

function persistConfig() {
    saveConfigToFirestore({ silent: true });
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
            }
            await setDoc(ref, seedPayload, { merge: true });
            clearPlatformConfigCache();
        }

        renderMissionTypesList(missionTypes || []);
        renderDurationMultipliers(durationMultipliers || []);
        renderLevelsList(levels || []);
    } catch (err) {
        console.warn("[WARN] load config:", err);
        renderMissionTypesList([]);
        renderDurationMultipliers([]);
        renderLevelsList([]);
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
}
