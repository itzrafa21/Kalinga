import { db } from "./firebase.js";
import { doc, getDoc } from "firebase/firestore";

const CONFIG_PATH = ["platform_config", "settings"];

let cachedConfig = null;
let pointsByTypeName = {};

function emptyConfig() {
    return {
        missionTypes: [],
        durationMultipliers: [],
        levels: [],
        badges: [],
        specialBadges: [],
    };
}

function normalizeConfig(data = {}) {
    const levels = Array.isArray(data.levels) ? data.levels : [];
    const badges = Array.isArray(data.badges) ? data.badges : [];
    let specialBadges = Array.isArray(data.specialBadges)
        ? data.specialBadges
        : [];
    if (!specialBadges.length && badges.length) {
        specialBadges = badges.filter(
            (b) => String(b?.type || "").toLowerCase() === "special"
        );
    }
    return {
        ...data,
        missionTypes: Array.isArray(data.missionTypes) ? data.missionTypes : [],
        durationMultipliers: Array.isArray(data.durationMultipliers)
            ? data.durationMultipliers
            : [],
        levels,
        badges,
        specialBadges,
    };
}

function rebuildPointsMap() {
    pointsByTypeName = {};
    const types = cachedConfig?.missionTypes || [];
    types.forEach((t) => {
        const name = (t.name || t.id || "").trim();
        if (!name) return;
        pointsByTypeName[name] = Number(t.basePoints) || 0;
    });
}

/** Parse "1 – 3 hours" or "7+ hours" when minHours/maxHours are not stored. */
export function parseDurationBoundsFromSub(sub) {
    const text = String(sub || "").trim();
    if (!text) return { minHours: 0, maxHours: null };

    const plus = text.match(/(\d+)\s*\+/);
    if (plus) {
        return { minHours: parseInt(plus[1], 10), maxHours: null };
    }

    const range = text.match(/(\d+)\s*[–-]\s*(\d+)/);
    if (range) {
        return {
            minHours: parseInt(range[1], 10),
            maxHours: parseInt(range[2], 10),
        };
    }

    return { minHours: 0, maxHours: null };
}

function resolveTierBounds(tier) {
    let minHours = tier.minHours;
    let maxHours = tier.maxHours;

    if (
        (minHours == null || minHours === "") &&
        (maxHours == null || maxHours === "")
    ) {
        const parsed = parseDurationBoundsFromSub(tier.sub);
        minHours = parsed.minHours;
        maxHours = parsed.maxHours;
    }

    return {
        ...tier,
        minHours: Number(minHours) || 0,
        maxHours:
            maxHours == null || maxHours === "" ? Infinity : Number(maxHours),
        multiplier: Number(tier.multiplier) || 1,
    };
}

export function getDurationMultipliers() {
    return cachedConfig?.durationMultipliers || [];
}

export async function loadPlatformConfig(force = false) {
    if (cachedConfig && !force) {
        return cachedConfig;
    }

    try {
        const snap = await getDoc(doc(db, ...CONFIG_PATH));
        if (snap.exists()) {
            cachedConfig = normalizeConfig(snap.data());
        } else {
            cachedConfig = emptyConfig();
        }
    } catch (err) {
        console.warn("[WARN] Could not load platform config:", err);
        cachedConfig = emptyConfig();
    }

    rebuildPointsMap();
    return cachedConfig;
}

export function getMissionTypes(includeInactive = false) {
    const types = cachedConfig?.missionTypes || [];
    if (includeInactive) return types;
    return types.filter((t) => t.active !== false);
}

/** @deprecated use getMissionTypes */
export function getActiveMissionTypes() {
    return getMissionTypes(false);
}

export function getBasePointsForType(typeName) {
    if (!typeName) return 0;
    if (pointsByTypeName[typeName] !== undefined) {
        return pointsByTypeName[typeName];
    }
    return 0;
}

function parse12HourTime(date, time12hr) {
    const [time, period] = time12hr.split(" ");
    const [hours, minutes] = time.split(":");
    let hour24 = parseInt(hours, 10);
    if (period === "AM") {
        if (hour24 === 12) hour24 = 0;
    } else if (period === "PM") {
        if (hour24 !== 12) hour24 += 12;
    }
    return new Date(`${date}T${hour24.toString().padStart(2, "0")}:${minutes}`);
}

/** @param {object} mission — date/endDate, startTime/endTime (or snake_case variants) */
export function parseMissionDateTime(dateStr, timeStr) {
    if (!dateStr || !timeStr) return null;
    try {
        if (timeStr.includes("AM") || timeStr.includes("PM")) {
            return parse12HourTime(dateStr, timeStr);
        }
        return new Date(`${dateStr}T${timeStr}`);
    } catch {
        return null;
    }
}

/** Duration in hours from mission schedule fields. */
export function computeMissionDurationHours(mission) {
    const startDate = mission?.date || "";
    const endDate = mission?.endDate || mission?.date || "";
    const startTime = mission?.startTime || mission?.start_time || "";
    const endTime = mission?.endTime || mission?.end_time || "";

    const start = parseMissionDateTime(startDate, startTime);
    let end = parseMissionDateTime(endDate, endTime);
    if (!start || !end) return 0;

    if (end < start) {
        end = new Date(end.getTime() + 24 * 60 * 60 * 1000);
    }

    const ms = end.getTime() - start.getTime();
    return Math.max(0, ms / (1000 * 60 * 60));
}

/** Pick tier multiplier from Firestore durationMultipliers (uses minHours/maxHours or sub). */
export function getDurationMultiplier(hours, tiers = null) {
    const raw = tiers || getDurationMultipliers();
    const list = raw.map(resolveTierBounds).sort((a, b) => a.minHours - b.minHours);
    const h = Math.max(0, Number(hours) || 0);

    if (list.length === 0) return 1;

    for (const tier of list) {
        if (h >= tier.minHours && h <= tier.maxHours) {
            return tier.multiplier;
        }
    }

    if (h < list[0].minHours) return list[0].multiplier;
    return list[list.length - 1].multiplier;
}

/**
 * Compute fields to store on a mission document.
 * missionPoints = platform missionTypes[].basePoints × durationMultipliers.multiplier
 * (type base points are read from platform_config only, not stored on the mission as basePoints)
 */
export async function computeMissionPointsPayload(fields) {
    await loadPlatformConfig();
    const type = (fields?.type || "").trim();
    const typeBasePoints = getBasePointsForType(type);
    const durationHours = computeMissionDurationHours(fields);
    const tiers = getDurationMultipliers();
    const pointsMultiplier = getDurationMultiplier(durationHours, tiers);
    const missionPoints = Math.round(typeBasePoints * pointsMultiplier);

    return {
        missionPoints,
        pointsMultiplier,
        durationHours: Math.round(durationHours * 100) / 100,
    };
}

/** Points to award / display — always uses mission.missionPoints when present. */
export function resolveMissionPoints(mission) {
    if (mission == null) return 0;

    const savedRaw =
        mission.missionPoints ?? mission.points ?? mission.rewardPoints;
    if (savedRaw != null && savedRaw !== "") {
        const saved = Number(savedRaw);
        if (Number.isFinite(saved)) return saved;
    }

    if (
        cachedConfig &&
        mission.type &&
        mission.date &&
        (mission.startTime || mission.start_time)
    ) {
        const typeBasePoints = getBasePointsForType(mission.type);
        const hours = computeMissionDurationHours(mission);
        const mult = getDurationMultiplier(hours);
        return Math.round(typeBasePoints * mult);
    }

    return 0;
}

export function getLevels() {
    return Array.isArray(cachedConfig?.levels) ? cachedConfig.levels.slice() : [];
}

/** Normalize #rgb / #rrggbb / rgb() / rgba() into #rrggbb. */
export function normalizeLevelColor(color, fallback = "#94a3b8") {
    const raw = String(color || "").trim();
    if (!raw) return fallback;

    const hexMatch = raw.match(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);
    if (hexMatch) {
        const h = hexMatch[1];
        if (h.length === 3) {
            return `#${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}`.toLowerCase();
        }
        return `#${h}`.toLowerCase();
    }

    const rgbMatch = raw.match(
        /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i
    );
    if (rgbMatch) {
        const toHex = (n) =>
            Math.max(0, Math.min(255, Number(n) || 0))
                .toString(16)
                .padStart(2, "0");
        return `#${toHex(rgbMatch[1])}${toHex(rgbMatch[2])}${toHex(rgbMatch[3])}`;
    }

    return fallback;
}

export function getLevelForPoints(totalPoints, levels = null) {
    const list = (levels || cachedConfig?.levels || [])
        .slice()
        .sort((a, b) => (Number(a.min) || 0) - (Number(b.min) || 0));
    const pts = Number(totalPoints) || 0;

    for (const lv of list) {
        const min = Number(lv.min) || 0;
        const max =
            lv.max == null || lv.max === "" ? Infinity : Number(lv.max);
        if (pts >= min && pts <= max) {
            return {
                id: lv.id,
                name: lv.name || lv.id,
                color: normalizeLevelColor(lv.color),
                imageUrl: lv.imageUrl || "",
            };
        }
    }

    if (list.length > 0) {
        const first = list[0];
        return {
            id: first.id,
            name: first.name || first.id,
            color: normalizeLevelColor(first.color),
            imageUrl: first.imageUrl || "",
        };
    }

    return { id: "", name: "", color: "#94a3b8", imageUrl: "" };
}

/**
 * Validate volunteer level bands before save.
 * Requires unique ids/names, non-negative mins, valid maxes, no overlaps,
 * and contiguous bands (next.min === prev.max + 1 when max is finite).
 */
/**
 * Sort by min and fill each finite max as next.min - 1 so bands stay contiguous.
 * The top level keeps an open max (null) unless a valid max was already set above min.
 */
export function normalizeVolunteerLevelBands(levels = []) {
    const list = (Array.isArray(levels) ? levels : [])
        .map((lv) => {
            const min = Number(lv?.min);
            const maxRaw = lv?.max;
            const maxNum =
                maxRaw == null || maxRaw === "" ? null : Number(maxRaw);
            return {
                ...lv,
                min: Number.isFinite(min) ? min : 0,
                max: Number.isFinite(maxNum) ? maxNum : null,
            };
        })
        .sort((a, b) => a.min - b.min || String(a.name || "").localeCompare(String(b.name || "")));

    return list.map((lv, i) => {
        if (i >= list.length - 1) {
            if (lv.max != null && lv.max < lv.min) {
                return { ...lv, max: null };
            }
            return { ...lv, max: lv.max };
        }
        const nextMin = list[i + 1].min;
        const max = Math.max(lv.min, nextMin - 1);
        return { ...lv, max };
    });
}

export function validateVolunteerLevels(levels = []) {
    const list = normalizeVolunteerLevelBands(levels);
    const errors = [];
    if (!list.length) {
        return { ok: true, errors: [], levels: list };
    }

    const ids = new Set();
    const names = new Set();

    for (const lv of list) {
        const id = String(lv?.id || "").trim();
        const name = String(lv?.name || "").trim();
        const min = Number(lv?.min);
        const maxRaw = lv?.max;
        const max =
            maxRaw == null || maxRaw === "" ? null : Number(maxRaw);

        if (!id) errors.push("Each level needs an id.");
        if (!name) errors.push("Each level needs a name.");
        if (id) {
            const key = id.toLowerCase();
            if (ids.has(key)) errors.push(`Duplicate level id: ${id}`);
            ids.add(key);
        }
        if (name) {
            const key = name.toLowerCase();
            if (names.has(key)) errors.push(`Duplicate level name: ${name}`);
            names.add(key);
        }
        if (!Number.isFinite(min) || min < 0) {
            errors.push(`Invalid min points for "${name || id || "level"}".`);
        }
        if (max != null && (!Number.isFinite(max) || max < min)) {
            errors.push(
                `Invalid max points for "${name || id || "level"}" (must be ≥ min).`
            );
        }
    }

    for (let i = 0; i < list.length; i++) {
        const cur = list[i];
        const curName = cur.name || cur.id || `level ${i + 1}`;
        const curMin = Number(cur.min) || 0;
        const curMax =
            cur.max == null || cur.max === "" ? Infinity : Number(cur.max);

        if (i < list.length - 1) {
            const next = list[i + 1];
            const nextName = next.name || next.id || `level ${i + 2}`;
            const nextMin = Number(next.min) || 0;
            if (nextMin === curMin) {
                errors.push(
                    `Duplicate starting points for "${curName}" and "${nextName}".`
                );
            } else if (nextMin <= curMin) {
                errors.push(
                    `Level "${nextName}" must start after "${curName}".`
                );
            } else if (Number.isFinite(curMax) && nextMin !== curMax + 1) {
                // normalizeVolunteerLevelBands should have fixed this; keep as safety net
                errors.push(
                    `Point ranges for "${curName}" and "${nextName}" are not contiguous.`
                );
            }
        }

        for (let j = i + 1; j < list.length; j++) {
            const other = list[j];
            const otherName = other.name || other.id || `level ${j + 1}`;
            const oMin = Number(other.min) || 0;
            const oMax =
                other.max == null || other.max === ""
                    ? Infinity
                    : Number(other.max);
            if (curMin <= oMax && oMin <= curMax) {
                errors.push(
                    `Overlapping point ranges: "${curName}" and "${otherName}".`
                );
            }
        }
    }

    const unique = [...new Set(errors)];
    return { ok: unique.length === 0, errors: unique, levels: list };
}

/**
 * Resolve level label + color from Rules & Rewards config.
 * Points-first: totalPoints maps to the live ladder; levelName is only a fallback.
 */
export function resolveVolunteerLevel({
    totalPoints = 0,
    levelName = "",
    levels = null,
} = {}) {
    const list = levels || cachedConfig?.levels || [];
    const fromPoints = getLevelForPoints(totalPoints, list);
    if (fromPoints.name) {
        return fromPoints;
    }

    const needle = String(levelName || "").trim().toLowerCase();
    if (needle) {
        const match = list.find((lv) => {
            const id = String(lv?.id || "").trim().toLowerCase();
            const name = String(lv?.name || "").trim().toLowerCase();
            return id === needle || name === needle;
        });
        if (match) {
            return {
                id: match.id,
                name: match.name || match.id || levelName,
                color: normalizeLevelColor(match.color),
                imageUrl: match.imageUrl || "",
            };
        }
        return { id: "", name: levelName, color: "#94a3b8", imageUrl: "" };
    }

    return fromPoints;
}

export function getSpecialBadges() {
    if (Array.isArray(cachedConfig?.specialBadges) && cachedConfig.specialBadges.length) {
        return cachedConfig.specialBadges.slice();
    }
    return (cachedConfig?.badges || []).filter(
        (b) => String(b?.type || "").toLowerCase() === "special"
    );
}

/** Level badges + special achievement badges from Rules & Rewards. */
export function getRecognitionBadges() {
    const levels = Array.isArray(cachedConfig?.levels) ? cachedConfig.levels : [];
    const levelBadges = levels.map((lv) => ({
        id: lv.id,
        name: lv.name,
        description: lv.description || `Reach ${lv.name}`,
        type: "Level up",
        requiredPoints: Number(lv.min) || 0,
        color: lv.color || "#94a3b8",
        imageUrl: lv.imageUrl || "",
        active: true,
    }));
    const special = getSpecialBadges().map((b) => ({
        ...b,
        type: "special",
        active: b.active !== false,
    }));
    const seen = new Set();
    const out = [];
    [...levelBadges, ...special].forEach((badge) => {
        const id = String(badge.id || badge.name || "").trim();
        if (!id || seen.has(id)) return;
        seen.add(id);
        out.push(badge);
    });
    return out;
}

function specialBadgeUnlocked(badge, userStats, alreadyHas) {
    const trigger = String(badge.triggerType || "").toLowerCase();
    const requiredValue = Number(badge.requiredValue);
    const missionsCompleted = Number(
        userStats?.missionsCompleted ?? userStats?.missionsJoined
    ) || 0;
    const hours =
        Number(
            userStats?.totalVolunteerHours ??
                userStats?.hoursVolunteered ??
                userStats?.totalHours
        ) || 0;
    const totalPoints = Number(userStats?.totalPoints) || 0;
    const attendanceRate = Number(userStats?.attendanceRate);
    const consecutive = Number(userStats?.consecutiveMissions);
    const earlyCheckins = Number(userStats?.earlyCheckins);
    const orgCount = Number(userStats?.differentOrganizations);
    const donationCount = Number(userStats?.donationCount);

    if (trigger === "manual_recognition" || trigger === "leaderboard_ranking") {
        return alreadyHas;
    }
    if (trigger === "donation") {
        if (userStats?.donationCount == null || userStats.donationCount === "") {
            return alreadyHas;
        }
        return (
            Number.isFinite(requiredValue) &&
            Number.isFinite(donationCount) &&
            donationCount >= requiredValue
        );
    }
    if (trigger === "completed_missions") {
        return Number.isFinite(requiredValue) && missionsCompleted >= requiredValue;
    }
    if (trigger === "volunteer_service_hours") {
        return Number.isFinite(requiredValue) && hours >= requiredValue;
    }
    if (trigger === "attendance_rate") {
        return (
            Number.isFinite(requiredValue) &&
            Number.isFinite(attendanceRate) &&
            attendanceRate >= requiredValue
        );
    }
    if (trigger === "consecutive_missions") {
        return (
            Number.isFinite(requiredValue) &&
            Number.isFinite(consecutive) &&
            consecutive >= requiredValue
        );
    }
    if (trigger === "early_checkins") {
        return (
            Number.isFinite(requiredValue) &&
            Number.isFinite(earlyCheckins) &&
            earlyCheckins >= requiredValue
        );
    }
    if (trigger === "different_organizations") {
        return (
            Number.isFinite(requiredValue) &&
            Number.isFinite(orgCount) &&
            orgCount >= requiredValue
        );
    }
    if (trigger === "mission_category") {
        const category = String(badge.missionCategory || "").trim().toLowerCase();
        const byCategory = userStats?.missionsByCategory || {};
        const count = Number(
            byCategory[category] ??
                byCategory[badge.missionCategory] ??
                userStats?.categoryMissionCount
        );
        return Number.isFinite(requiredValue) && Number.isFinite(count) && count >= requiredValue;
    }

    const requiredPoints = Number(badge.requiredPoints ?? badge.min);
    if (Number.isFinite(requiredPoints)) {
        return totalPoints >= requiredPoints;
    }
    return alreadyHas;
}

function isFirstMissionLevelName(value) {
    const key = String(value || "")
        .trim()
        .toLowerCase()
        .replace(/[\s_-]+/g, "");
    return key === "firstmission";
}

export function evaluateBadgeUnlocks(userStats, badges = null) {
    const levels = Array.isArray(cachedConfig?.levels) ? cachedConfig.levels : [];
    const recognition = getRecognitionBadges();
    const provided = Array.isArray(badges) ? badges : null;
    const list = provided
        ? (() => {
              const seen = new Set(
                  provided.map((b) => String(b.id || b.name || "").trim()).filter(Boolean)
              );
              const merged = provided.slice();
              recognition.forEach((badge) => {
                  const id = String(badge.id || badge.name || "").trim();
                  if (!id || seen.has(id)) return;
                  seen.add(id);
                  merged.push(badge);
              });
              return merged;
          })()
        : recognition;

    const existing = new Set(
        (Array.isArray(userStats?.badges) ? userStats.badges : []).map((b) =>
            typeof b === "string" ? b : b.id || b.name
        )
    );
    const catalogKeys = new Set();
    recognition.forEach((badge) => {
        [badge.id, badge.name].forEach((value) => {
            const key = String(value || "").trim().toLowerCase();
            if (key) catalogKeys.add(key);
        });
    });
    const totalPoints = Number(userStats?.totalPoints) || 0;
    const levelName = (userStats?.volunteerLevel || "").toLowerCase();

    const unlocked = [...existing].filter((id) => {
        const key = String(id || "").trim().toLowerCase();
        return key && catalogKeys.has(key) && !isFirstMissionLevelName(id);
    });

    const add = (id) => {
        if (!id || isFirstMissionLevelName(id) || unlocked.includes(id)) return;
        unlocked.push(id);
    };

    list.forEach((badge) => {
        if (badge.active === false) return;
        const id = badge.id || badge.name;
        const type = (badge.type || "").toLowerCase();
        const name = (badge.name || "").toLowerCase();
        const alreadyHas = existing.has(id) || existing.has(badge.name);
        const requiredPoints = Number(badge.requiredPoints ?? badge.min);

        if (type === "special") {
            if (!specialBadgeUnlocked(badge, userStats, alreadyHas)) return;
            if (!id || unlocked.includes(id)) return;
            unlocked.push(id);
            return;
        }

        if (isFirstMissionLevelName(id) || isFirstMissionLevelName(badge.name)) return;

        if (Number.isFinite(requiredPoints) && totalPoints >= requiredPoints) {
            add(id);
        }
        if (type === "level up" && levelName && name.includes(levelName)) {
            add(id);
        }
    });

    // Also unlock every level whose min the volunteer has reached.
    levels.forEach((lv) => {
        if (isFirstMissionLevelName(lv.id) || isFirstMissionLevelName(lv.name)) return;
        const min = Number(lv.min) || 0;
        if (totalPoints >= min) add(lv.id || lv.name);
    });

    return unlocked.filter((id) => {
        const key = String(id || "").trim().toLowerCase();
        return catalogKeys.has(key);
    });
}

/** Map unlocked badge ids to display cards (level + special). */
export function resolveUnlockedBadges(userStats = {}) {
    const unlockedIds = evaluateBadgeUnlocks(userStats);
    const catalog = getRecognitionBadges();
    const byId = new Map();
    catalog.forEach((badge) => {
        const id = String(badge.id || "").trim();
        const name = String(badge.name || "").trim();
        if (id) {
            byId.set(id, badge);
            byId.set(id.toLowerCase(), badge);
        }
        if (name) {
            byId.set(name, badge);
            byId.set(name.toLowerCase(), badge);
        }
    });

    return unlockedIds
        .map((raw) => {
            const key = String(raw || "").trim();
            if (!key) return null;
            const badge = byId.get(key) || byId.get(key.toLowerCase());
            if (!badge) return null;
            return {
                id: badge.id || key,
                name: badge.name || key,
                description: badge.description || "",
                type:
                    String(badge.type || "").toLowerCase() === "special"
                        ? "special"
                        : "level",
                rarity: badge.rarity || "",
                color: badge.color || "#94a3b8",
                imageUrl: badge.imageUrl || "",
                triggerType: badge.triggerType || "",
            };
        })
        .filter(Boolean);
}

export function populateMissionTypeSelect(selectEl, options = {}) {
    if (!selectEl) return;

    const types = getMissionTypes(false);
    const selected = options.selectedValue ?? selectEl.value ?? "";

    selectEl.innerHTML = "";

    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.disabled = true;
    placeholder.textContent = options.placeholder || "Select mission type";
    if (!selected) placeholder.selected = true;
    selectEl.appendChild(placeholder);

    types.forEach((t) => {
        const opt = document.createElement("option");
        opt.value = t.name;
        opt.textContent = t.name;
        if (t.name === selected) {
            opt.selected = true;
            placeholder.selected = false;
        }
        selectEl.appendChild(opt);
    });

    if (types.length === 0) {
        placeholder.textContent =
            options.emptyMessage || "No mission types in platform config";
    }
}

export function updateBasePointsDisplay(selectEl, displayEl) {
    updateMissionPointsDisplay(selectEl, displayEl);
}

export async function updateMissionPointsDisplay(selectEl, displayEl, schedule = {}) {
    if (!displayEl) return;
    const type = selectEl?.value || schedule.type || "";
    if (!type) {
        displayEl.textContent = "Select a type and schedule to see earned points";
        return;
    }

    await loadPlatformConfig();
    const types = getMissionTypes(false);
    if (types.length === 0) {
        displayEl.textContent =
            "Platform config has no mission types. Ask an admin to configure them.";
        return;
    }

    const tiers = getDurationMultipliers();
    if (tiers.length === 0) {
        displayEl.textContent =
            "Platform config has no duration multipliers. Ask an admin to configure them.";
        return;
    }

    const payload = await computeMissionPointsPayload({
        type,
        date: schedule.date || "",
        endDate: schedule.endDate || schedule.date || "",
        startTime: schedule.startTime || "",
        endTime: schedule.endTime || "",
    });
    const typeBase = getBasePointsForType(type);
    displayEl.textContent = `Earned points for this mission: ${payload.missionPoints} (${typeBase} × ${payload.pointsMultiplier})`;
}

export function getConfigDocPath() {
    return CONFIG_PATH;
}

export function clearPlatformConfigCache() {
    cachedConfig = null;
    pointsByTypeName = {};
}

export function isPlatformConfigReady() {
    return (
        (cachedConfig?.missionTypes?.length || 0) > 0 &&
        (cachedConfig?.durationMultipliers?.length || 0) > 0
    );
}
