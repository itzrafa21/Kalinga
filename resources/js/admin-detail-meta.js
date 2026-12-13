/**
 * Shared “Last updated” formatting for admin detail footers.
 */

function toDate(value) {
    if (!value) return null;
    if (typeof value?.toDate === "function") {
        try {
            return value.toDate();
        } catch {
            return null;
        }
    }
    if (typeof value?.seconds === "number") {
        return new Date(value.seconds * 1000);
    }
    if (typeof value?._seconds === "number") {
        return new Date(value._seconds * 1000);
    }
    const d = value instanceof Date ? value : new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * @param {...any} candidates timestamp-like values (first valid wins)
 * @returns {string}
 */
export function formatAdminLastUpdated(...candidates) {
    for (const value of candidates) {
        const d = toDate(value);
        if (!d) continue;
        const datePart = d.toLocaleDateString(undefined, {
            month: "long",
            day: "numeric",
            year: "numeric",
        });
        const timePart = d.toLocaleTimeString(undefined, {
            hour: "numeric",
            minute: "2-digit",
            hour12: true,
        });
        return `Last updated ${datePart} ${timePart}`;
    }
    return "";
}

/**
 * @param {HTMLElement|null|undefined} el
 * @param {...any} candidates
 */
export function setAdminLastUpdated(el, ...candidates) {
    if (!el) return;
    const text = formatAdminLastUpdated(...candidates);
    if (!text) {
        el.hidden = true;
        el.textContent = "";
        return;
    }
    el.hidden = false;
    el.textContent = text;
}
