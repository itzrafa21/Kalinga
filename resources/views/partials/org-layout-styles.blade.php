@include('partials.org-theme-boot')
<style>
  * { box-sizing: border-box; }
  body.org-app {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    margin: 0;
    background: #effff4;
    color: #333;
  }
  .org-sidebar {
    width: 210px;
    min-width: 210px;
    background: #ffffff;
    height: 100vh;
    position: fixed;
    left: 0;
    top: 0;
    padding: 0;
    z-index: 200;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    border-right: 1px solid #eaecef;
    box-shadow: none;
  }
  .org-sidebar-logo {
    padding: 20px 16px 16px;
    border-bottom: 1px solid #f0f2f5;
    margin-bottom: 0;
  }
  .org-sidebar-logo-link {
    display: block;
    text-decoration: none;
    color: inherit;
  }
  .org-sidebar-footer {
    margin-top: auto;
    padding-top: 12px;
  }
  .org-sidebar-welcome {
    margin: 0 8px 8px;
    font-size: 0.85rem;
    font-weight: 500;
    line-height: 1.35;
    color: #1e3a2f;
    word-break: break-word;
  }
  @include('partials.sidebar-logo-mark-styles')
  .org-sidebar-nav {
    padding: 12px 10px;
    display: flex;
    flex-direction: column;
    flex: 1;
    gap: 0;
    overflow-y: auto;
  }
  .org-sidebar-section {
    font-size: 10px;
    font-weight: 500;
    text-transform: uppercase;
    letter-spacing: 0.07em;
    color: #c8c8c8;
    padding: 10px 8px 5px;
  }
  .org-sidebar a {
    display: flex;
    align-items: center;
    gap: 9px;
    color: #666;
    text-decoration: none;
    padding: 9px 11px;
    border-radius: 8px;
    font-weight: 500;
    font-size: 13px;
    margin-bottom: 2px;
    transition: background 0.12s, color 0.12s;
  }
  /* Instantly hide modules denied in cached access rights (set by org-theme-boot). */
  html[data-org-owner="0"][data-deny-missions] .org-sidebar a[data-access-module="missions"],
  html[data-org-owner="0"][data-deny-history] .org-sidebar a[data-access-module="history"],
  html[data-org-owner="0"][data-deny-volunteers] .org-sidebar a[data-access-module="volunteers"],
  html[data-org-owner="0"][data-deny-donations] .org-sidebar a[data-access-module="donations"],
  html[data-org-owner="0"][data-deny-account] .org-sidebar a[data-access-module="account"],
  html[data-org-owner="0"][data-deny-compliance] .org-sidebar a[data-access-module="compliance"] {
    display: none !important;
  }
  .org-sidebar a:hover {
    background: #f4f5f7;
    color: #222;
  }
  .org-sidebar a.active {
    background: #aaf0ba;
    color: #000000;
  }
  .org-sidebar a i {
    font-size: 17px;
    width: auto;
    text-align: center;
    color: inherit;
  }
  #logoutBtn.org-sidebar-logout-link {
    display: flex;
    align-items: center;
    gap: 9px;
    margin-top: 0;
    margin-bottom: 4px;
    padding: 9px 11px;
    border: none;
    border-radius: 8px;
    background: transparent;
    color: #666;
    font-weight: 500;
    font-size: 13px;
    font-family: inherit;
    cursor: pointer;
    text-align: left;
    width: 100%;
    transition: background 0.12s, color 0.12s;
  }
  #logoutBtn.org-sidebar-logout-link:hover {
    background: #f4f5f7;
    color: #222;
  }
  #logoutBtn.org-sidebar-logout-link i {
    font-size: 17px;
    width: auto;
    text-align: center;
  }
  .org-topbar {
    position: fixed;
    top: 0;
    left: 210px;
    right: 0;
    z-index: 190;
    height: 65px;
    background: #ffffff;
    color: #166534;
    border-bottom: 1px solid #e5e7eb;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 0 1.5rem;
    box-sizing: border-box;
  }
  .org-topbar-title {
    margin: 0;
    font-size: 1.05rem;
    font-weight: 700;
    color: #166534;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .org-topbar-theme-btn {
    margin-left: auto;
    flex-shrink: 0;
    width: 40px;
    height: 40px;
    border: none;
    border-radius: 10px;
    background: transparent;
    color: #166534;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: background 0.15s, color 0.15s;
  }
  .org-topbar-theme-btn:hover {
    background: #f0fdf4;
    color: #14532d;
  }
  .org-topbar-theme-btn i {
    font-size: 1.25rem;
    line-height: 1;
  }
  .org-topbar-theme-btn .org-theme-icon-sun {
    color: #ca8a04;
  }
  .org-main-content,
  .org-main-content.main-content {
    margin-left: 210px;
    padding: calc(65px + 1.5rem) 2rem 2rem;
    min-height: 100vh;
    background: #effff4;
    color: #1f2937;
  }
  @media (max-width: 768px) {
    .org-sidebar {
      transform: translateX(-100%);
      transition: transform 0.25s ease;
    }
    .org-sidebar.open { transform: translateX(0); }
    .org-main-content,
    .org-main-content.main-content { margin-left: 0; }
    .org-topbar { left: 0; }
  }
  .org-logout-modal-overlay {
    position: fixed;
    inset: 0;
    background: rgba(15, 36, 25, 0.55);
    display: none;
    align-items: center;
    justify-content: center;
    z-index: 4000;
    padding: 1rem;
  }
  .org-logout-modal-overlay.is-open { display: flex; }
  .org-logout-modal-overlay[hidden] { display: none !important; }
  .org-logout-modal {
    background: #fff;
    border-radius: 14px;
    max-width: 400px;
    width: 100%;
    padding: 1.35rem 1.5rem 1.25rem;
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.2);
  }
  .org-logout-modal h2 {
    margin: 0 0 0.5rem;
    font-size: 1.15rem;
    color: #111827;
  }
  .org-logout-modal-message {
    margin: 0 0 1.25rem;
    font-size: 0.92rem;
    color: #64748b;
    line-height: 1.45;
  }
  .org-logout-modal-actions {
    display: flex;
    justify-content: flex-end;
    gap: 0.65rem;
  }
  .org-logout-modal-cancel,
  .org-logout-modal-confirm {
    border: none;
    border-radius: 10px;
    padding: 0.55rem 1rem;
    font-size: 0.88rem;
    font-weight: 600;
    cursor: pointer;
    font-family: inherit;
  }
  .org-logout-modal-cancel {
    background: #f1f5f9;
    color: #334155;
  }
  .org-logout-modal-cancel:hover { background: #e2e8f0; }
  .org-logout-modal-confirm {
    background: #dc2626;
    color: #fff;
  }
  .org-logout-modal-confirm:hover { background: #b91c1c; }
  .org-logout-modal-confirm:disabled {
    opacity: 0.65;
    cursor: not-allowed;
  }

  .org-access-denied {
    min-height: calc(100vh - 65px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 2rem 1.25rem;
  }
  .org-access-denied__card {
    width: 100%;
    max-width: 420px;
    text-align: center;
    padding: 2rem 1.5rem;
    background: #fff;
    border: 1px solid #e5e7eb;
    border-radius: 14px;
    box-shadow: 0 8px 24px rgba(15, 23, 42, 0.06);
  }
  .org-access-denied__title {
    margin: 0;
    font-size: 1.5rem;
    font-weight: 700;
    letter-spacing: -0.02em;
    color: #0f172a;
  }
  .org-access-denied__detail {
    margin: 0.75rem 0 0;
    color: #64748b;
    font-size: 0.95rem;
    line-height: 1.5;
  }
  html[data-theme="dark"] .org-access-denied__card {
    background: #111827;
    border-color: #1f2937;
    box-shadow: none;
  }
  html[data-theme="dark"] .org-access-denied__title {
    color: #f8fafc;
  }
  html[data-theme="dark"] .org-access-denied__detail {
    color: #94a3b8;
  }

  /* Sortable date column headers */
  th.th-sortable {
    white-space: nowrap;
  }
  .th-sort-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    margin: 0;
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    font-weight: inherit;
    letter-spacing: inherit;
    text-transform: inherit;
    cursor: pointer;
  }
  .th-sort-btn:hover {
    color: #166534;
  }
  .th-sort-icon {
    font-size: 0.85em;
    opacity: 0.7;
  }
  .th-sort-btn:hover .th-sort-icon {
    opacity: 1;
  }
  html[data-theme="dark"] .th-sort-btn:hover {
    color: #86efac;
  }

  /* List tables: match admin row-click + View button behavior */
  body.org-app #missionsBody tr:has(a.btn-outline-info),
  body.org-app #historyMissionsBody tr:has(a.btn-outline-info),
  body.org-app #volunteerTableBody tr:has(a.btn-outline-info),
  body.org-app #campaignsTableBody tr:has(a.btn-outline-info),
  body.org-app #campaignHistoryTableBody tr:has(a.btn-outline-info),
  body.org-app #orgComplianceBody tr:has(.btn-outline-info) {
    cursor: pointer;
  }
  body.org-app a.btn-outline-info,
  body.org-app button.btn-outline-info {
    --bs-btn-color: #15803d;
    --bs-btn-border-color: #16a34a;
    --bs-btn-hover-color: #fff;
    --bs-btn-hover-bg: #16a34a;
    --bs-btn-hover-border-color: #15803d;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0.25rem 0.65rem;
    border-radius: 6px;
    border: 1px solid #16a34a;
    background: transparent;
    color: #15803d !important;
    font-size: 12px;
    font-weight: 600;
    line-height: 1.2;
    text-decoration: none;
    white-space: nowrap;
    font-family: inherit;
    cursor: pointer;
  }
  body.org-app a.btn-outline-info:hover,
  body.org-app a.btn-outline-info:focus,
  body.org-app button.btn-outline-info:hover,
  body.org-app button.btn-outline-info:focus {
    color: #fff !important;
    background: #16a34a !important;
    border-color: #15803d !important;
    text-decoration: none;
  }
  html[data-theme="dark"] body.org-app a.btn-outline-info,
  html[data-theme="dark"] body.org-app button.btn-outline-info {
    color: #86efac !important;
    border-color: #4ade80 !important;
    background: transparent !important;
  }
  html[data-theme="dark"] body.org-app a.btn-outline-info:hover,
  html[data-theme="dark"] body.org-app a.btn-outline-info:focus,
  html[data-theme="dark"] body.org-app button.btn-outline-info:hover,
  html[data-theme="dark"] body.org-app button.btn-outline-info:focus {
    color: #fff !important;
    background: #16a34a !important;
    border-color: #4ade80 !important;
  }
  body.org-app .org-table-footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    margin-top: 1rem;
    font-size: 0.85rem;
    color: #64748b;
  }
  body.org-app .org-table-pagination {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem;
  }
  body.org-app .org-table-page-size-label {
    font-size: 0.85rem;
    color: #64748b;
  }
  body.org-app .org-table-page-size,
  body.org-app .org-table-page-btn {
    padding: 6px 12px;
    border: 1px solid #ddd;
    border-radius: 6px;
    font-size: 0.85rem;
    background: #fff;
    font-family: inherit;
  }
  body.org-app .org-table-page-btn {
    font-weight: 600;
    cursor: pointer;
    color: #1e3a2f;
  }
  body.org-app .org-table-page-btn:hover:not(:disabled) {
    background: #eef6f1;
    border-color: #86efac;
  }
  body.org-app .org-table-page-btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
  body.org-app .org-table-page-nav {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
  }
  html[data-theme="dark"] body.org-app .org-table-footer,
  html[data-theme="dark"] body.org-app .org-table-page-size-label {
    color: #94a3b8;
  }
  html[data-theme="dark"] body.org-app .org-table-page-size,
  html[data-theme="dark"] body.org-app .org-table-page-btn {
    background: #1e293b;
    border-color: #475569;
    color: #e2e8f0;
  }

  .org-nav-group { margin-bottom: 2px; }
  .org-nav-group__toggle {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 9px 11px;
    border-radius: 8px;
    font-size: 13px;
    color: #666;
    background: none;
    border: none;
    font-family: inherit;
    cursor: pointer;
    text-align: left;
  }
  .org-nav-group__toggle:hover { background: #f4f5f7; color: #222; }
  .org-nav-group__toggle.is-active {
    background: #aaf0ba;
    color: #000;
    font-weight: 500;
  }
  .org-nav-group__toggle .org-nav-chevron {
    margin-left: auto;
    font-size: 12px;
    transition: transform 0.15s ease;
  }
  .org-nav-group.is-open .org-nav-chevron { transform: rotate(180deg); }
  .org-nav-group__menu {
    display: none;
    padding: 2px 0 6px 1.35rem;
  }
  .org-nav-group.is-open .org-nav-group__menu { display: block; }
  .org-nav-group__menu a {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 7px 10px;
    border-radius: 8px;
    font-size: 12.5px;
    color: #555;
    text-decoration: none;
    margin-bottom: 2px;
  }
  .org-nav-group__menu a:hover { background: #f4f5f7; color: #222; }
  .org-nav-group__menu a.active {
    color: #166534;
    font-weight: 650;
    background: #f0fdf4;
  }
  html[data-theme="dark"] .org-nav-group__toggle.is-active {
    background: #14532d;
    color: #ecfdf5;
  }
  html[data-theme="dark"] .org-nav-group__menu a.active {
    background: #14532d;
    color: #bbf7d0;
  }

</style>
@include('partials.page-back-styles')
