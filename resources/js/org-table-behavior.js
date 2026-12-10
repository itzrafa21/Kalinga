/**
 * Shared organization list-table behaviors (aligned with admin dashboard tables):
 * - row click opens the row's View link
 * - optional client-side pagination helpers
 */

const DEFAULT_VIEW_LINK =
    "a.btn-outline-info, a.mission-action-btn, a.btn-table";

const wiredOrgRowClickKeys = new Set();

/**
 * @param {string|string[]} tbodySelectors
 * @param {{ viewLinkSelector?: string }} [options]
 */
export function wireOrgTableRowClick(tbodySelectors, options = {}) {
    const selectors = Array.isArray(tbodySelectors)
        ? tbodySelectors
        : [tbodySelectors];
    const joined = selectors.filter(Boolean).join(", ");
    if (!joined) return;
    const viewLinkSelector = options.viewLinkSelector || DEFAULT_VIEW_LINK;
    const key = `${joined}::${viewLinkSelector}`;
    if (wiredOrgRowClickKeys.has(key)) return;
    wiredOrgRowClickKeys.add(key);

    document.addEventListener("click", (event) => {
        if (event.target.closest("a, button, input, select, textarea, label")) {
            return;
        }
        const row = event.target.closest(`${joined} tr`);
        if (!row) return;
        const href = row.querySelector(viewLinkSelector)?.getAttribute("href");
        if (href && href !== "#") window.location.href = href;
    });
}

/**
 * @param {{
 *   getItems: () => any[],
 *   renderPage: (pageItems: any[], meta: { start: number, end: number, total: number, page: number, pageSize: number, totalPages: number }) => void,
 *   pageSizeSelectId?: string,
 *   prevBtnId?: string,
 *   nextBtnId?: string,
 *   pageInfoId?: string,
 *   countTextId?: string,
 *   noun?: string,
 *   initialPageSize?: number,
 * }} config
 */
export function createOrgTablePagination(config) {
    let pageSize = Math.max(1, Number(config.initialPageSize) || 10);
    let currentPage = 1;
    const noun = config.noun || "rows";

    function updateUi(total) {
        const totalPages = Math.max(1, Math.ceil(total / pageSize));
        if (currentPage > totalPages) currentPage = totalPages;
        if (currentPage < 1) currentPage = 1;

        const start = (currentPage - 1) * pageSize;
        const end = start + pageSize;
        const prevBtn = document.getElementById(config.prevBtnId || "");
        const nextBtn = document.getElementById(config.nextBtnId || "");
        const pageInfo = document.getElementById(config.pageInfoId || "");
        const countEl = document.getElementById(config.countTextId || "");
        const sizeSelect = document.getElementById(config.pageSizeSelectId || "");

        if (prevBtn) prevBtn.disabled = currentPage <= 1 || total === 0;
        if (nextBtn) nextBtn.disabled = currentPage >= totalPages || total === 0;
        if (pageInfo) {
            pageInfo.textContent = `Page ${currentPage} of ${totalPages}`;
        }
        if (sizeSelect && String(sizeSelect.value) !== String(pageSize)) {
            sizeSelect.value = String(pageSize);
        }
        if (countEl) {
            if (total === 0) {
                countEl.textContent = `Showing 0 ${noun}`;
            } else {
                const from = start + 1;
                const to = Math.min(end, total);
                countEl.textContent =
                    total === 1
                        ? `Showing 1 ${noun.replace(/s$/, "")}`
                        : `Showing ${from}–${to} of ${total} ${noun}`;
            }
        }
        return { start, end, totalPages, page: currentPage, pageSize, total };
    }

    function paint({ keepPage = false } = {}) {
        const items = typeof config.getItems === "function" ? config.getItems() : [];
        const list = Array.isArray(items) ? items : [];
        if (!keepPage) currentPage = 1;
        const meta = updateUi(list.length);
        const pageItems = list.slice(meta.start, meta.end);
        config.renderPage?.(pageItems, meta);
        return meta;
    }

    function bindControls() {
        const sizeSelect = document.getElementById(config.pageSizeSelectId || "");
        const prevBtn = document.getElementById(config.prevBtnId || "");
        const nextBtn = document.getElementById(config.nextBtnId || "");

        if (sizeSelect && !sizeSelect.dataset.bound) {
            sizeSelect.dataset.bound = "1";
            sizeSelect.addEventListener("change", () => {
                pageSize = parseInt(sizeSelect.value, 10) || 10;
                currentPage = 1;
                paint({ keepPage: true });
            });
        }
        if (prevBtn && !prevBtn.dataset.bound) {
            prevBtn.dataset.bound = "1";
            prevBtn.addEventListener("click", () => {
                if (currentPage > 1) {
                    currentPage -= 1;
                    paint({ keepPage: true });
                }
            });
        }
        if (nextBtn && !nextBtn.dataset.bound) {
            nextBtn.dataset.bound = "1";
            nextBtn.addEventListener("click", () => {
                const items =
                    typeof config.getItems === "function" ? config.getItems() : [];
                const totalPages = Math.max(
                    1,
                    Math.ceil((items?.length || 0) / pageSize)
                );
                if (currentPage < totalPages) {
                    currentPage += 1;
                    paint({ keepPage: true });
                }
            });
        }
    }

    bindControls();

    return {
        paint,
        resetPage() {
            currentPage = 1;
        },
        getPageSize: () => pageSize,
        getCurrentPage: () => currentPage,
    };
}
