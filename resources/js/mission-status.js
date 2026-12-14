/**
 * Shared mission schedule/status helpers for admin + org views.
 */

function parseMissionDateTime(dateStr, timeStr) {
    if (!dateStr || !timeStr) return null;
    try {
        const raw = String(timeStr).trim();
        if (/am|pm/i.test(raw)) {
            const [time, period] = raw.split(/\s+/);
            const [hours, minutes] = time.split(":");
            let hour24 = parseInt(hours, 10);
            const p = String(period || "").toUpperCase();
            if (p === "AM" && hour24 === 12) hour24 = 0;
            if (p === "PM" && hour24 !== 12) hour24 += 12;
            return new Date(
                `${dateStr}T${String(hour24).padStart(2, "0")}:${String(minutes || "00").padStart(2, "0")}`
            );
        }
        const t = raw.length === 5 ? `${raw}:00` : raw;
        return new Date(`${dateStr}T${t}`);
    } catch {
        return null;
    }
}

/**
 * Schedule-based status for approved missions.
 * @returns {"Open"|"Ongoing"|"Completed"|null}
 */
export function calculateMissionScheduleStatus(mission) {
    const startDate = mission?.date;
    const endDate = mission?.endDate || mission?.date;
    const startTime = mission?.startTime || mission?.start_time;
    const endTime = mission?.endTime || mission?.end_time;

    if (!startDate || !endDate || !startTime || !endTime) return null;

    const start = parseMissionDateTime(startDate, startTime);
    let end = parseMissionDateTime(endDate, endTime);
    if (!start || !end || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
        return null;
    }
    if (end < start) {
        end = new Date(end.getTime() + 24 * 60 * 60 * 1000);
    }

    const now = new Date();
    if (now < start) return "Open";
    if (now >= start && now <= end) return "Ongoing";
    return "Completed";
}

function titleCaseStatus(value) {
    const raw = String(value || "").trim();
    if (!raw) return "Pending";
    return raw
        .replace(/_/g, " ")
        .split(/\s+/)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
        .join(" ");
}

/**
 * Display status for admin lists/details.
 * Completed schedule wins over stored "Open" / "Approved".
 */
function isApprovedMission(mission, statusKey) {
    const workflow = String(mission?.workflowStatus || "").trim().toLowerCase();
    if (workflow === "approved") return true;
    return (
        statusKey === "open" ||
        statusKey === "ongoing" ||
        statusKey === "approved" ||
        statusKey === "published" ||
        statusKey === "in progress" ||
        statusKey === "in_progress" ||
        statusKey === "completed" ||
        statusKey === "done"
    );
}

export function resolveMissionDisplayStatus(mission) {
    const workflow = String(mission?.workflowStatus || "").trim().toLowerCase();
    const enforcement = String(mission?.reportEnforcement || "").trim().toLowerCase();
    const stored = String(
        mission?.status || mission?.workflowStatus || "pending"
    ).trim();
    const key = stored.toLowerCase();

    if (
        enforcement === "deactivate" ||
        enforcement === "deactivated" ||
        key === "deactivated" ||
        workflow === "deactivated"
    ) {
        return "Deactivated";
    }

    if (workflow === "closed" || key === "closed") {
        return "Closed";
    }

    const approved = isApprovedMission(mission, key);

    if (
        !approved &&
        (key === "pending" ||
            key === "pending_approval" ||
            key === "submitted" ||
            key === "rejected" ||
            key === "cancelled" ||
            key === "canceled" ||
            key === "closed")
    ) {
        if (key === "submitted" || key === "pending_approval") return "Pending";
        return titleCaseStatus(stored);
    }

    if (key === "completed" || key === "done") return "Completed";

    const scheduled = calculateMissionScheduleStatus(mission);
    if (scheduled) return scheduled;

    if (key === "approved" || key === "published") return "Open";
    if (key === "ongoing" || key === "in progress" || key === "in_progress") {
        return "Ongoing";
    }
    return titleCaseStatus(stored);
}
