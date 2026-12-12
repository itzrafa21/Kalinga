/**
 * One-time seed payloads written to Firestore by the admin config page
 * when a section is missing. Not used as runtime fallbacks elsewhere.
 */

export const SEED_MISSION_TYPES = [
    { id: "General", name: "General", description: "General volunteer missions", basePoints: 5, active: true },
    { id: "HealthMedical", name: "Health/Medical", description: "Health and medical missions", basePoints: 10, active: true },
    { id: "Environment", name: "Environment", description: "Environmental programs", basePoints: 5, active: true },
    { id: "Education", name: "Education", description: "Educational outreach", basePoints: 5, active: true },
    { id: "DisasterRelief", name: "Disaster Relief", description: "Emergency response", basePoints: 10, active: true },
];

export const SEED_DURATION_MULTIPLIERS = [
    { id: "short", label: "Short shift", sub: "1 – 3 hours", minHours: 0, maxHours: 3, multiplier: 1 },
    { id: "half", label: "Half day", sub: "4 – 6 hours", minHours: 4, maxHours: 6, multiplier: 2 },
    { id: "full", label: "Full day", sub: "7+ hours", minHours: 7, maxHours: null, multiplier: 3 },
];

export const SEED_LEVELS = [
    { id: "Newcomer", name: "Newcomer", description: "Starting level", min: 0, max: 50, color: "#94a3b8" },
    { id: "Helper", name: "Helper", description: "Early volunteer", min: 51, max: 150, color: "#3b82f6" },
    { id: "Volunteer", name: "Volunteer", description: "Regular contributor", min: 151, max: 500, color: "#10b981" },
    { id: "Champion", name: "Champion", description: "Dedicated volunteer", min: 501, max: 1200, color: "#8b5cf6" },
    { id: "Guardian", name: "Guardian", description: "Elite volunteer", min: 1201, max: 2500, color: "#f59e0b" },
    { id: "Eternal", name: "Eternal", description: "Above all odds", min: 2501, max: null, color: "#a78bfa" },
];

/** Levels double as badges — keep badges array in sync for unlock evaluation. */
export function badgesFromLevels(levels = SEED_LEVELS) {
    return (levels || []).map((lv) => ({
        id: lv.id,
        name: lv.name,
        description: lv.description || `Reach ${lv.name}`,
        type: "Level up",
        requiredPoints: Number(lv.min) || 0,
        color: lv.color || "#94a3b8",
        imageUrl: lv.imageUrl || "",
        active: true,
    }));
}

export const SEED_BADGES = badgesFromLevels(SEED_LEVELS);

export function buildInitialPlatformConfigSeed() {
    const levels = [...SEED_LEVELS];
    return {
        missionTypes: [...SEED_MISSION_TYPES],
        durationMultipliers: [...SEED_DURATION_MULTIPLIERS],
        levels,
        badges: badgesFromLevels(levels),
    };
}
