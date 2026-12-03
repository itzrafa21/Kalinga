import { auth } from "./firebase.js";
import { onAuthStateChanged } from "firebase/auth";
import { assertOrgVerified } from "./org-verification.js";
import {
    blockPageContent,
    requireOrgPageAccess,
    sessionCan,
} from "./org-session.js";
import {
    formatPeso,
    getOrgSettlementStats,
    listSettlements,
} from "./services/settlementService.js";
import {
    emptyState,
    errorState,
    escapeHtml,
    formatDateStacked,
    showToast,
    skeletonRows,
    statCard,
    statusPill,
} from "./settlement-ui.js";

let orgId = "";
let statusFilter = "all";
let searchQuery = "";

function paintStats(stats) {
    const root = document.getElementById("orgSettlementStats");
    if (!root) return;
    root.innerHTML = [
        statCard({ label: "Available to settle", value: formatPeso(stats.available) }),
        statCard({ label: "In review", value: formatPeso(stats.inReview) }),
        statCard({ label: "Settled so far", value: formatPeso(stats.settled) }),
        statCard({ label: "Total raised", value: formatPeso(stats.raised) }),
    ].join("");
}

async function loadPage() {
    const tbody = document.getElementById("orgSettlementsBody");
    const empty = document.getElementById("orgSettlementsEmpty");
    if (!tbody || !orgId) return;
    tbody.innerHTML = skeletonRows(6, 5);
    if (empty) {
        empty.hidden = true;
        empty.innerHTML = "";
    }

    try {
        const [stats, rows] = await Promise.all([
            getOrgSettlementStats(orgId),
            listSettlements({
                orgId,
                status: statusFilter === "all" ? null : statusFilter,
                search: searchQuery,
            }),
        ]);
        paintStats(stats);

        if (!rows.length) {
            tbody.innerHTML = "";
            if (empty) {
                empty.hidden = false;
                const hasSearch = Boolean(String(searchQuery || "").trim());
                empty.innerHTML = emptyState(
                    hasSearch ? "No matching settlements" : "No settlement requests",
                    hasSearch
                        ? "Try another search or clear the filter."
                        : statusFilter === "all"
                          ? "When you request a payout, it will show up here."
                          : `No ${statusFilter} settlements yet.`,
                    hasSearch
                        ? ""
                        : `<a class="stl-btn stl-btn--primary stl-btn--sm" href="/donation/settlements/request"><i class="bi bi-plus-lg" aria-hidden="true"></i> Request settlement</a>`
                );
            }
            return;
        }

        tbody.innerHTML = rows
            .map(
                (row) => `<tr>
          <td><strong>${escapeHtml(row.ref)}</strong></td>
          <td>${escapeHtml(row.campaignTitle)}</td>
          <td>${escapeHtml(formatPeso(row.amountCentavos))}</td>
          <td>${formatDateStacked(row.requestedAt)}</td>
          <td>${statusPill(row.status)}</td>
          <td><a class="stl-btn stl-btn--ghost" href="/donation/settlements/${encodeURIComponent(row.id)}">View</a></td>
        </tr>`
            )
            .join("");
    } catch (err) {
        console.error(err);
        tbody.innerHTML = "";
        if (empty) {
            empty.hidden = false;
            empty.innerHTML = errorState(
                err?.message || "Could not load settlements.",
                "orgRetryLoad"
            );
            document.getElementById("orgRetryLoad")?.addEventListener("click", loadPage);
        }
        showToast(err?.message || "Failed to load settlements", "error");
    }
}

function wireStatusFilter() {
    const filterEl = document.getElementById("orgStatusFilter");
    if (!filterEl) return;
    filterEl.addEventListener("change", () => {
        statusFilter = filterEl.value || "all";
        void loadPage();
    });
}

let searchTimer = null;
function wireSearch() {
    const searchEl = document.getElementById("orgSettlementSearch");
    if (!searchEl) return;
    searchEl.addEventListener("input", () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => {
            searchQuery = searchEl.value || "";
            void loadPage();
        }, 250);
    });
}

wireStatusFilter();
wireSearch();

onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.href = "/organization/login";
        return;
    }
    if (!(await assertOrgVerified(user))) return;
    const access = await requireOrgPageAccess(user);
    if (!access) return;
    if (!sessionCan(access.session, "donations")) {
        blockPageContent(
            "Your account does not include Donation access. Ask the organization owner to update your rights."
        );
        return;
    }
    orgId = access.actor.uid;
    await loadPage();
});
