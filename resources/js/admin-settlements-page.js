import "./admin-theme.js";
import { auth } from "./firebase.js";
import { onAuthStateChanged } from "firebase/auth";
import {
    formatPeso,
    getAdminSettlementStats,
    listSettlements,
} from "./services/settlementService.js";
import {
    emptyState,
    errorState,
    escapeHtml,
    formatDate,
    formatDateStacked,
    payoutMethodLabel,
    showToast,
    skeletonRows,
    statCard,
} from "./settlement-ui.js";

let statusFilter = "pending";
let search = "";
let allForCounts = [];
let boardMode = false;
let ready = false;

function isAdminEmail(email) {
    const value = String(email || "");
    return value.includes("@admin.kalinga.com") || value.includes("admin@");
}

function paintStats(stats) {
    const root = document.getElementById("adminStats");
    if (!root) return;
    root.innerHTML = [
        statCard({ label: "Maya balance", value: formatPeso(stats.mayaBalanceCentavos) }),
        statCard({ label: "Awaiting review", value: String(stats.awaitingReview) }),
        statCard({
            label: "Total requested (open)",
            value: formatPeso(stats.totalRequestedCentavos),
        }),
        statCard({
            label: "Released this month",
            value: formatPeso(stats.releasedThisMonthCentavos),
        }),
    ].join("");

    const badge = document.getElementById("adminPendingBadge");
    if (badge) {
        const n = Number(stats.pendingCount || 0);
        badge.hidden = n <= 0;
        badge.textContent = String(n);
    }
}

function statusBadge(status) {
    const key = String(status || "").toLowerCase();
    const classMap = {
        pending: "bg-warning text-dark",
        approved: "bg-success",
        sent: "bg-info text-dark",
        rejected: "bg-danger",
        cancelled: "bg-secondary",
    };
    const labelMap = {
        pending: "Pending",
        approved: "Approved",
        sent: "Sent",
        rejected: "Rejected",
        cancelled: "Cancelled",
    };
    const cls = classMap[key] || "bg-secondary";
    const label = labelMap[key] || String(status || "Unknown");
    return `<span class="badge ${cls}">${escapeHtml(label)}</span>`;
}

function paintCounts(rows) {
    const filterEl = document.getElementById("adminStatusFilter");
    if (!filterEl) return;
    const count = (status) => rows.filter((r) => r.status === status).length;
    const labels = {
        all: `All Settlements (${rows.length})`,
        pending: `Pending (${count("pending")})`,
        approved: `Approved (${count("approved")})`,
        sent: `Sent (${count("sent")})`,
        rejected: `Rejected (${count("rejected")})`,
    };
    Array.from(filterEl.options).forEach((opt) => {
        if (labels[opt.value]) opt.textContent = labels[opt.value];
    });
}

function paintBoard(rows) {
    const root = document.getElementById("adminBoard");
    if (!root) return;
    const cols = [
        { status: "pending", label: "Pending" },
        { status: "approved", label: "Approved" },
        { status: "sent", label: "Sent" },
        { status: "rejected", label: "Rejected" },
    ];
    root.innerHTML = cols
        .map(({ status, label }) => {
            const items = rows.filter((r) => r.status === status);
            return `<div class="stl-board-col stl-board-col--${status}">
          <h3><span class="stl-board-dot" aria-hidden="true"></span>${escapeHtml(label)} (${items.length})</h3>
          ${
              items.length
                  ? items
                        .map(
                            (r) => `<a class="stl-board-card" href="/admin/settlements/${encodeURIComponent(r.id)}">
                  <strong>${escapeHtml(r.orgName)}</strong>
                  <div class="meta">${escapeHtml(r.campaignTitle)}</div>
                  <div class="meta">${escapeHtml(formatPeso(r.amountCentavos))} · ${escapeHtml(formatDate(r.requestedAt))}</div>
                </a>`
                        )
                        .join("")
                  : `<div class="meta stl-board-empty">No items</div>`
          }
        </div>`;
        })
        .join("");
}

async function loadQueue() {
    const tbody = document.getElementById("adminQueueBody");
    const empty = document.getElementById("adminQueueEmpty");
    if (!tbody) return;
    tbody.innerHTML = skeletonRows(8, 5);
    if (empty) {
        empty.hidden = true;
        empty.innerHTML = "";
    }

    try {
        const [stats, rows, allRows] = await Promise.all([
            getAdminSettlementStats(),
            listSettlements({
                status: statusFilter === "all" ? null : statusFilter,
                search,
            }),
            listSettlements({ status: null, search: "" }),
        ]);
        allForCounts = allRows;
        paintStats(stats);
        paintCounts(allRows);
        paintBoard(allRows);

        if (!rows.length) {
            tbody.innerHTML = "";
            if (empty) {
                empty.hidden = false;
                empty.innerHTML = emptyState(
                    "No requests for this filter",
                    "Try another status or clear the search."
                );
            }
            return;
        }

        tbody.innerHTML = rows
            .map(
                (row) => `<tr>
          <td class="text-nowrap"><strong>${escapeHtml(row.ref)}</strong></td>
          <td>${escapeHtml(row.orgName)}</td>
          <td>${escapeHtml(row.campaignTitle)}</td>
          <td class="text-nowrap">${escapeHtml(formatPeso(row.amountCentavos))}</td>
          <td class="text-nowrap">${formatDateStacked(row.requestedAt)}</td>
          <td>${escapeHtml(payoutMethodLabel(row.payoutMethod))}<div class="small text-muted">${escapeHtml(row.mayaNumber || "")}</div></td>
          <td>${statusBadge(row.status)}</td>
          <td class="text-nowrap">
            <a class="btn btn-sm btn-outline-info" href="/admin/settlements/${encodeURIComponent(row.id)}">View</a>
          </td>
        </tr>`
            )
            .join("");
    } catch (err) {
        console.error(err);
        tbody.innerHTML = "";
        if (empty) {
            empty.hidden = false;
            empty.innerHTML = errorState(err?.message || "Could not load queue.", "adminRetry");
            document.getElementById("adminRetry")?.addEventListener("click", loadQueue);
        }
        showToast(err?.message || "Failed to load settlements", "error");
    }
}

function exportCsv() {
    const rows = allForCounts.length ? allForCounts : [];
    const header = [
        "Ref",
        "Organization",
        "Campaign",
        "Amount",
        "Status",
        "Requested",
        "PayoutMethod",
        "MayaNumber",
        "MayaReference",
    ];
    const lines = [header.join(",")];
    rows.forEach((r) => {
        const vals = [
            r.ref,
            r.orgName,
            r.campaignTitle,
            (Number(r.amountCentavos) / 100).toFixed(2),
            r.status,
            r.requestedAt,
            r.payoutMethod,
            r.mayaNumber,
            r.mayaReference || "",
        ].map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`);
        lines.push(vals.join(","));
    });
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `kalinga-settlements-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("CSV exported from mock data.");
}

document.getElementById("adminStatusFilter")?.addEventListener("change", (e) => {
    statusFilter = e.target.value || "pending";
    void loadQueue();
});

let searchTimer = null;
document.getElementById("adminSearch")?.addEventListener("input", (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
        search = e.target.value || "";
        void loadQueue();
    }, 250);
});

function setBoardMode(next) {
    boardMode = Boolean(next);
    const queue = document.getElementById("queueView");
    const board = document.getElementById("boardView");
    if (queue) queue.hidden = boardMode;
    if (board) board.hidden = !boardMode;
    const toggle = document.getElementById("toggleBoardBtn");
    if (toggle) toggle.textContent = boardMode ? "Queue view" : "Status board";
}

document.getElementById("exportCsvBtn")?.addEventListener("click", exportCsv);
document.getElementById("toggleBoardBtn")?.addEventListener("click", () => {
    setBoardMode(!boardMode);
});
document.getElementById("toggleBoardBtnAlt")?.addEventListener("click", () => {
    setBoardMode(false);
});

onAuthStateChanged(auth, async (user) => {
    if (!user || !isAdminEmail(user.email)) {
        window.location.href = "/admin/login";
        return;
    }
    if (ready) return;
    ready = true;
    await loadQueue();
});
