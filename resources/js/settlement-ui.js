/** Shared Settlements UI helpers (pills, stats, toast, role switcher). */

import { formatPeso } from "./services/settlementService.js";

export const SETTLEMENT_STATUS_META = {
    pending: { label: "Pending", className: "stl-pill--pending" },
    approved: { label: "Approved", className: "stl-pill--approved" },
    sent: { label: "Sent", className: "stl-pill--sent" },
    rejected: { label: "Rejected", className: "stl-pill--rejected" },
    cancelled: { label: "Cancelled", className: "stl-pill--cancelled" },
};

export function statusPill(status) {
    const meta = SETTLEMENT_STATUS_META[status] || {
        label: String(status || "Unknown"),
        className: "stl-pill--cancelled",
    };
    return `<span class="stl-pill ${meta.className}" role="status">${escapeHtml(meta.label)}</span>`;
}

export function escapeHtml(text) {
    return String(text ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function toValidDate(value) {
    if (!value) return null;
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return null;
    return d;
}

export function formatDate(value) {
    const d = toValidDate(value);
    if (!d) return "—";
    return d.toLocaleDateString("en-PH", {
        month: "short",
        day: "numeric",
        year: "numeric",
    });
}

export function formatTime(value) {
    const d = toValidDate(value);
    if (!d) return "";
    return d.toLocaleTimeString("en-PH", {
        hour: "numeric",
        minute: "2-digit",
    });
}

/** Date with time on the next line (HTML). */
export function formatDateStacked(value) {
    const d = toValidDate(value);
    if (!d) return "—";
    const date = formatDate(d);
    const time = formatTime(d);
    return `${escapeHtml(date)}<div class="small text-muted">${escapeHtml(time)}</div>`;
}

export function formatDateTime(value) {
    const d = toValidDate(value);
    if (!d) return "—";
    return d.toLocaleString("en-PH", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
    });
}

export function statCard({ label, value, hint = "" }) {
    return `<article class="stl-stat">
      <p class="stl-stat__label">${escapeHtml(label)}</p>
      <p class="stl-stat__value">${escapeHtml(value)}</p>
      ${hint ? `<p class="stl-stat__hint">${escapeHtml(hint)}</p>` : ""}
    </article>`;
}

export function balanceSummaryHtml({ available, requesting, remaining }) {
    return `<div class="stl-balance-summary" aria-live="polite">
      <h3>Summary</h3>
      <div class="stl-balance-row"><span>Available</span><strong>${escapeHtml(formatPeso(available))}</strong></div>
      <div class="stl-balance-row"><span>Requesting</span><strong>${escapeHtml(formatPeso(requesting))}</strong></div>
      <div class="stl-balance-row stl-balance-row--remain"><span>Remaining</span><strong>${escapeHtml(formatPeso(remaining))}</strong></div>
    </div>`;
}

export function skeletonRows(cols = 6, rows = 4) {
    return Array.from({ length: rows })
        .map(
            () =>
                `<tr class="stl-skeleton-row">${Array.from({ length: cols })
                    .map(() => `<td><span class="stl-skel"></span></td>`)
                    .join("")}</tr>`
        )
        .join("");
}

export function emptyState(title, body, actionHtml = "") {
    return `<div class="stl-empty" role="status">
      <div class="stl-empty__icon" aria-hidden="true"><i class="bi bi-inbox"></i></div>
      <h3>${escapeHtml(title)}</h3>
      <p>${escapeHtml(body)}</p>
      ${actionHtml}
    </div>`;
}

export function errorState(message, retryId = "") {
    return `<div class="stl-error" role="alert">
      <p>${escapeHtml(message || "Something went wrong.")}</p>
      ${retryId ? `<button type="button" class="stl-btn stl-btn--secondary" id="${escapeHtml(retryId)}">Try again</button>` : ""}
    </div>`;
}

let toastTimer = null;
export function showToast(message, type = "success") {
    let el = document.getElementById("stlToast");
    if (!el) {
        el = document.createElement("div");
        el.id = "stlToast";
        el.className = "stl-toast";
        el.setAttribute("role", "status");
        document.body.appendChild(el);
    }
    el.className = `stl-toast stl-toast--${type} is-visible`;
    el.textContent = message;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
        el.classList.remove("is-visible");
    }, 2800);
}

export function payoutMethodLabel(method) {
    switch (String(method || "").toLowerCase()) {
        case "bank":
            return "Bank transfer";
        case "gcash":
            return "GCash";
        case "maya":
            return "Maya";
        default:
            return "Other";
    }
}

export { formatPeso };
