<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Admin Dashboard - Kalinga</title>
  <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.2/dist/css/bootstrap.min.css" rel="stylesheet">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@tabler/icons-webfont@3.19.0/dist/tabler-icons.min.css">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.1/font/bootstrap-icons.css">
  @vite([
    'resources/css/app.css',
    'resources/js/admin-dashboard.js'
  ])
  @include('partials.admin-topbar-styles')
  <script>
    (function () {
      var tab = (window.location.hash || "").replace(/^#/, "");
      var allowed = { dashboard: 1, organizations: 1, missions: 1, volunteers: 1, campaigns: 1, settlements: 1 };
      if (!allowed[tab]) tab = "dashboard";
      document.documentElement.setAttribute("data-admin-tab", tab);
    })();
  </script>
  <style>
    /* Show the hash tab immediately so returning from details does not flash Dashboard */
    html[data-admin-tab] .tab-content { display: none !important; }
    html[data-admin-tab="dashboard"] #dashboard-tab,
    html[data-admin-tab="organizations"] #organizations-tab,
    html[data-admin-tab="missions"] #missions-tab,
    html[data-admin-tab="volunteers"] #volunteers-tab,
    html[data-admin-tab="campaigns"] #campaigns-tab,
    html[data-admin-tab="settlements"] #settlements-tab {
      display: block !important;
    }
    /* Active tab comes only from data-admin-tab so hover/focus cannot stick on another item */
    html[data-admin-tab] .nav-item[data-tab],
    html[data-admin-tab] .nav-item[data-tab].active,
    html[data-admin-tab] .nav-item[data-tab]:hover,
    html[data-admin-tab] .nav-item[data-tab]:focus,
    html[data-admin-tab] .nav-item[data-tab]:focus-visible {
      background: transparent;
      color: #666;
      font-weight: 500;
      outline: none;
      box-shadow: none;
    }
    @media (hover: hover) {
      html[data-admin-tab] .nav-item[data-tab]:hover {
        background: #f4f5f7;
        color: #222;
      }
    }
    html[data-admin-tab="dashboard"] .nav-item[data-tab="dashboard"],
    html[data-admin-tab="dashboard"] .nav-item[data-tab="dashboard"]:hover,
    html[data-admin-tab="dashboard"] .nav-item[data-tab="dashboard"]:focus,
    html[data-admin-tab="organizations"] .nav-item[data-tab="organizations"],
    html[data-admin-tab="organizations"] .nav-item[data-tab="organizations"]:hover,
    html[data-admin-tab="organizations"] .nav-item[data-tab="organizations"]:focus,
    html[data-admin-tab="missions"] .nav-item[data-tab="missions"],
    html[data-admin-tab="missions"] .nav-item[data-tab="missions"]:hover,
    html[data-admin-tab="missions"] .nav-item[data-tab="missions"]:focus,
    html[data-admin-tab="volunteers"] .nav-item[data-tab="volunteers"],
    html[data-admin-tab="volunteers"] .nav-item[data-tab="volunteers"]:hover,
    html[data-admin-tab="volunteers"] .nav-item[data-tab="volunteers"]:focus,
    html[data-admin-tab="campaigns"] .nav-item[data-tab="campaigns"],
    html[data-admin-tab="campaigns"] .nav-item[data-tab="campaigns"]:hover,
    html[data-admin-tab="campaigns"] .nav-item[data-tab="campaigns"]:focus,
    html[data-admin-tab="settlements"] .nav-item[data-tab="settlements"],
    html[data-admin-tab="settlements"] .nav-item[data-tab="settlements"]:hover,
    html[data-admin-tab="settlements"] .nav-item[data-tab="settlements"]:focus {
      background: #aaf0ba;
      color: #000;
      font-weight: 500;
    }
    .stl-badge-count {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 1.25rem;
      height: 1.25rem;
      padding: 0 0.35rem;
      margin-left: 0.35rem;
      border-radius: 999px;
      background: #dc2626;
      color: #fff;
      font-size: 0.7rem;
      font-weight: 800;
    }
    .settlement-stats {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 0.85rem;
      margin-bottom: 1rem;
    }
    .settlement-stat {
      background: #fff;
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      padding: 0.9rem 1rem;
    }
    .settlement-stat .label {
      margin: 0;
      font-size: 0.8rem;
      color: #6b7280;
    }
    .settlement-stat .value {
      margin: 0.2rem 0 0;
      font-size: 1.25rem;
      font-weight: 700;
      color: #111827;
    }
    @media (max-width: 800px) {
      .settlement-stats { grid-template-columns: 1fr; }
    }
    .org-modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.45);
  z-index: 1040;
}
.org-modal-backdrop:not([hidden]) { display: block; }

.org-details-modal {
  position: fixed;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: min(520px, 92vw);
  max-height: 90vh;
  background: #fff;
  border-radius: 12px;
  overflow: hidden;
  z-index: 1050;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.2);
  display: flex;
  flex-direction: column;
}
#volunteerDetailsModal {
  z-index: 1062;
}
#volunteerDetailsBackdrop {
  z-index: 1061;
}
/* Mission reject modal */
.reject-modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(15, 36, 25, 0.55);
  display: none;
  align-items: center;
  justify-content: center;
  z-index: 2000;
  padding: 1rem;
}
.reject-modal-overlay.is-open {
  display: flex;
}
.reject-modal-overlay[hidden] {
  display: none !important;
}
.reject-modal {
  background: #fff;
  border-radius: 16px;
  max-width: 440px;
  width: 100%;
  padding: 1.5rem 1.5rem 1.25rem;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.2);
}
.reject-modal h2 {
  margin: 0 0 0.35rem;
  font-size: 1.15rem;
  color: #0f2419;
}
.reject-modal-help {
  margin: 0 0 1rem;
  font-size: 0.9rem;
  color: #64748b;
  line-height: 1.45;
}
.reject-modal label {
  display: block;
  font-size: 0.82rem;
  font-weight: 600;
  color: #334155;
  margin-bottom: 0.4rem;
}
.reject-modal textarea {
  width: 100%;
  min-height: 100px;
  padding: 0.65rem 0.75rem;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  font-family: inherit;
  font-size: 0.9rem;
  resize: vertical;
  box-sizing: border-box;
}
.reject-modal textarea:focus {
  outline: none;
  border-color: #16a34a;
  box-shadow: 0 0 0 3px rgba(22, 163, 74, 0.2);
}
.reject-modal-error {
  min-height: 1.25rem;
  margin: 0.5rem 0 0;
  font-size: 0.82rem;
  color: #b91c1c;
}
.reject-modal-actions {
  display: flex;
  gap: 0.65rem;
  justify-content: flex-end;
  margin-top: 1.15rem;
}
.reject-modal-actions button {
  border: none;
  border-radius: 10px;
  padding: 0.55rem 1rem;
  font-size: 0.88rem;
  font-weight: 600;
  cursor: pointer;
}
.reject-modal-cancel {
  background: #f1f5f9;
  color: #334155;
}
.reject-modal-cancel:hover {
  background: #e2e8f0;
}
.reject-modal-confirm {
  background: #ef4444;
  color: #fff;
}
.reject-modal-confirm:hover {
  background: #dc2626;
}

/* Mission approve success modal */
.success-modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(15, 36, 25, 0.55);
  display: none;
  align-items: center;
  justify-content: center;
  z-index: 2100;
  padding: 1rem;
}
.success-modal-overlay.is-open {
  display: flex;
}
.success-modal-overlay[hidden] {
  display: none !important;
}
.success-modal {
  background: #fff;
  border-radius: 16px;
  max-width: 420px;
  width: 100%;
  padding: 1.75rem 1.5rem 1.25rem;
  text-align: center;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.2);
}
.success-modal-icon {
  font-size: 3rem;
  color: #16a34a;
  margin-bottom: 0.75rem;
  line-height: 1;
}
.success-modal h2 {
  margin: 0 0 0.5rem;
  font-size: 1.25rem;
  color: #0f2419;
}
.success-modal-message {
  margin: 0 0 1.25rem;
  font-size: 0.95rem;
  color: #64748b;
  line-height: 1.5;
}
.success-modal-actions {
  display: flex;
  justify-content: center;
}
.success-modal-confirm {
  border: none;
  border-radius: 10px;
  padding: 0.6rem 1.75rem;
  font-size: 0.95rem;
  font-weight: 600;
  cursor: pointer;
  background: #16a34a;
  color: #fff;
}
.success-modal-confirm:hover {
  background: #15803d;
}
.org-details-modal[hidden] { display: none !important; }

.org-details-modal__header {
  background: #16a34a;
  color: #fff;
  padding: 1rem 1.25rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.org-details-modal__title-wrap {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  font-size: 0.95rem;
}
.org-details-modal__title-wrap h2 {
  margin: 0;
  font-size: 1rem;
  font-weight: 700;
}
.org-details-modal__close-x {
  background: none;
  border: none;
  color: #fff;
  font-size: 1.5rem;
  line-height: 1;
  cursor: pointer;
  opacity: 0.9;
}
.org-details-modal__close-x:hover { opacity: 1; }

.org-details-modal__body {
  padding: 0;
  overflow-y: auto;
  flex: 1;
}
.org-detail-row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.85rem 1.25rem;
  border-bottom: 1px solid #eee;
}
.org-detail-row__icon {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: #e8f5ee;
  color: #16a34a;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  font-size: 0.9rem;
}
.org-detail-row__content {
  flex: 1;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  min-width: 0;
}
.org-detail-row__label {
  font-weight: 600;
  color: #333;
  font-size: 0.9rem;
}
.org-detail-row__value {
  color: #555;
  font-size: 0.9rem;
  text-align: right;
  word-break: break-word;
}
.org-status-badge {
  display: inline-block;
  padding: 0.25rem 0.75rem;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 700;
  text-transform: uppercase;
  background: #28a745;
  color: #fff;
}
.org-status-badge.registered { background: #6c757d; }

.org-details-modal__footer {
  padding: 1.25rem;
  text-align: center;
  border-top: 1px solid #eee;
}
.org-details-modal__close-btn {
  background: #16a34a;
  color: #fff;
  border: none;
  border-radius: 8px;
  padding: 0.65rem 2.5rem;
  font-weight: 600;
  cursor: pointer;
}
.org-details-modal__close-btn:hover { background: #15803d; }

    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      background: #effff4;
      height: 100vh;
    }
    .shell { display: flex; height: 100vh; overflow: hidden; }

    .sidebar {
      width: 210px; min-width: 210px; background: #fff;
      border-right: 1px solid #eaecef;
      display: flex; flex-direction: column; height: 100vh;
    }
    .sb-header { padding: 20px 16px 16px; border-bottom: 1px solid #f0f2f5; }
    @include('partials.sidebar-logo-mark-styles')
    .sb-nav { flex: 1; padding: 12px 10px; overflow-y: auto; }
    .sb-nav.is-tab-switching .nav-item { pointer-events: none; }
    .sb-section {
      font-size: 10px; color: #c8c8c8; padding: 10px 8px 5px;
      letter-spacing: .07em; text-transform: uppercase; font-weight: 500;
    }
    .nav-item {
      display: flex; align-items: center; gap: 9px;
      padding: 9px 11px; border-radius: 8px; font-size: 13px; color: #666;
      cursor: pointer; margin-bottom: 2px; text-decoration: none;
      transition: background .12s, color .12s;
    }
    @media (hover: hover) {
      .nav-item:hover { background: #f4f5f7; color: #222; }
    }
    .nav-item:focus,
    .nav-item:focus-visible {
      outline: none;
      box-shadow: none;
    }
    .nav-item.active { background: #aaf0ba; color: #000000; font-weight: 500; }
    .nav-item i { font-size: 17px; }
    .sb-footer { padding: 14px; border-top: 1px solid #f0f2f5; }
    .sb-user {
      font-size: 11px; color: #b0b0b0; margin-bottom: 8px;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .logout-btn {
      display: flex; align-items: center; gap: 6px; font-size: 12px;
      color: #ef4444; cursor: pointer; background: none; border: none;
      padding: 0; font-family: inherit;
    }
    .logout-btn:hover { color: #dc2626; }

    .main {
      flex: 1; overflow-y: auto; background: #effff4;
      display: flex; flex-direction: column;
    }
    .content { padding: 24px; flex: 1; background: #effff4; }

    .stat-grid {
      display: grid; grid-template-columns: repeat(5, 1fr);
      gap: 12px; margin-bottom: 20px;
    }
    @media (max-width: 1100px) { .stat-grid { grid-template-columns: repeat(3, 1fr); } }
    @media (max-width: 768px) { .stat-grid { grid-template-columns: repeat(2, 1fr); } }
    @media (max-width: 576px) { .stat-grid { grid-template-columns: 1fr; } }
    .stat-card {
      background: #fff; border: 1px solid #eaecef;
      border-radius: 10px; padding: 16px 18px;
    }
    .stat-icon { font-size: 20px; color: #16a34a; margin-bottom: 8px; }
    .stat-val { font-size: 26px; font-weight: 600; color: #111; line-height: 1; }
    .stat-label { font-size: 11px; color: #aaa; margin-top: 4px; }

    .chart-row {
      display: grid; grid-template-columns: 1fr 1fr;
      gap: 14px; margin-bottom: 20px;
    }
    @media (max-width: 768px) { .chart-row { grid-template-columns: 1fr; } }
    .chart-card {
      background: #fff; border: 1px solid #eaecef;
      border-radius: 10px; padding: 18px;
    }
    .chart-title { font-size: 13px; font-weight: 500; color: #444; margin-bottom: 10px; }

    .dashboard-chart-card {
      display: flex;
      flex-direction: column;
      height: 100%;
    }
    .dashboard-chart-card .card-body {
      flex: 1;
      display: flex;
      align-items: stretch;
      padding: 1rem 1.25rem 1.15rem;
    }
    .dashboard-chart-wrap {
      position: relative;
      width: 100%;
      height: 220px;
      min-height: 220px;
      max-height: 220px;
    }
    .dashboard-chart-wrap canvas {
      display: block;
      width: 100% !important;
      height: 100% !important;
    }

    .admin-card {
      border: none;
      border-radius: 0;
      box-shadow: none;
      margin-bottom: 14px;
      background: transparent;
    }
    .admin-card:hover { transform: none; }
    .admin-card .card-header {
      background: transparent;
      border-bottom: none;
      font-size: 14px;
      font-weight: 600;
      padding: 0 0 1rem;
    }
    .admin-card > .card-body {
      padding: 0;
      background: transparent;
    }
    .admin-card.dashboard-chart-card {
      background: #fff;
      border: 1px solid #d8e8df;
      border-radius: 12px;
      box-shadow: 0 2px 12px rgba(56, 107, 87, 0.08);
    }
    .admin-card.dashboard-chart-card > .card-header {
      padding: 0.85rem 1rem;
      background: #fff;
      border-bottom: 1px solid #e8f0ec;
      border-radius: 12px 12px 0 0;
    }
    .admin-card.dashboard-chart-card > .card-body {
      padding: 1rem;
    }
    .table-responsive { border-radius: 10px; overflow: hidden; }
    .search-box, .filter-dropdown {
      border-radius: 8px; border: 1px solid #e5e7eb; padding: 7px 12px; font-size: 12px;
    }
    /* Keep mission Date column on one line (Created At, Name, Org, Type, Date) */
    #missions-tab .table th:nth-child(5),
    #missions-tab .table td:nth-child(5) {
      white-space: nowrap;
      min-width: 7.5rem;
    }
.admin-missions-footer {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      margin-top: 0;
      padding: 0.85rem 1rem;
      border-top: 1px solid #c5d9ce;
      font-size: 0.9rem;
      color: #666;
      background: #fff;
    }
    .admin-missions-pagination {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 1rem;
    }
    .admin-missions-page-size {
      padding: 0.35rem 0.5rem;
      border: 1px solid #e5e7eb;
      border-radius: 8px;
      font-size: 0.85rem;
      background: #fff;
    }
    .admin-missions-page-btn {
      padding: 0.4rem 0.85rem;
      border: 1px solid #e5e7eb;
      border-radius: 8px;
      background: #fff;
      font-size: 0.85rem;
      cursor: pointer;
    }
    .admin-missions-page-btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    th.th-sortable,
    .admin-sortable-th {
      white-space: nowrap;
      user-select: none;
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
      color: inherit;
      opacity: 0.92;
    }
    .th-sort-icon {
      font-size: 0.85em;
      font-weight: normal;
      opacity: 0.85;
      line-height: 1;
    }
    .th-sort-btn:hover .th-sort-icon {
      opacity: 1;
    }
    tr.admin-mission-row.admin-row-paged-out {
      display: none;
    }
    .search-box:focus, .filter-dropdown:focus {
      border-color: #16a34a; box-shadow: 0 0 0 2px #dcfce7;
    }
    .btn-admin {
      background: #16a34a; border: none; color: #fff; border-radius: 8px;
      padding: 8px 16px; font-weight: 500;
    }
    .btn-admin:hover { background: #15803d; transform: none; box-shadow: none; }
    .org-action {
      border-radius: 8px;
      padding: 0.55rem 1rem;
      font-weight: 600;
      font-size: 0.88rem;
      cursor: pointer;
      font-family: inherit;
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      text-decoration: none;
    }
    .org-action--reject {
      background: #fff;
      color: #dc2626;
      border: 1px solid #fca5a5;
    }
    .org-action--reject:hover { background: #fef2f2; }
    .org-action--verify {
      background: #16a34a;
      color: #fff;
      border: none;
    }
    .org-action--verify:hover { background: #15803d; }
    .org-action:disabled { opacity: 0.6; cursor: not-allowed; }
  </style>
</head>
<body class="admin-app">
<div class="shell">
  <aside class="sidebar">
    <div class="sb-header">
      <div class="sb-brand">
        @include('partials.sidebar-logo-mark')
      </div>
    </div>
    <nav class="sb-nav">
      <div class="sb-section">Main</div>
      <a class="nav-item active" href="#dashboard" data-tab="dashboard">
        <i class="ti ti-layout-dashboard"></i> Dashboard
      </a>
      <a class="nav-item" href="#organizations" data-tab="organizations">
        <i class="ti ti-building"></i> Organizations
      </a>
      <a class="nav-item" href="#missions" data-tab="missions">
        <i class="ti ti-target"></i> Missions
      </a>
      <a class="nav-item" href="#volunteers" data-tab="volunteers">
        <i class="ti ti-users"></i> Volunteers
      </a>
      <a class="nav-item" href="#campaigns" data-tab="campaigns">
        <i class="ti ti-gift"></i> Campaigns
      </a>
      <a class="nav-item" href="/admin/settlements">
        <i class="ti ti-cash"></i> Settlements
        <span class="stl-badge-count" id="dashboardSettlementBadge" hidden>0</span>
      </a>
      <div class="sb-section">Admin</div>
      <a class="nav-item" href="/admin/config">
        <i class="ti ti-adjustments-horizontal"></i> Rules &amp; Rewards
      </a>
      <a class="nav-item" href="/admin/hotlines">
        <i class="ti ti-phone"></i> Hotlines
      </a>
    </nav>
    <div class="sb-footer">
      <div class="sb-user" id="adminEmailSidebar"></div>
      <button type="button" class="logout-btn" id="adminLogoutBtn">
        <i class="ti ti-logout"></i> Logout
      </button>
    </div>
  </aside>

  <div class="main">
    @include('partials.admin-topbar', ['pageTitle' => 'Dashboard', 'titleId' => 'topbarTitle'])
    <script>
      (function () {
        var titles = {
          dashboard: "Dashboard",
          organizations: "Organizations",
          missions: "Missions",
          volunteers: "Volunteers",
          campaigns: "Campaigns",
          settlements: "Settlements"
        };
        var tab = document.documentElement.getAttribute("data-admin-tab") || "dashboard";
        var el = document.getElementById("topbarTitle");
        if (el && titles[tab]) el.textContent = titles[tab];
      })();
    </script>
    <div class="content">

    <div id="dashboard-tab" class="tab-content">
      <div class="stat-grid">
        <div class="stat-card">
          <div class="stat-icon"><i class="ti ti-users"></i></div>
          <div class="stat-val" id="totalUsers">-</div>
          <div class="stat-label">Total users</div>
        </div>
        <div class="stat-card">
          <div class="stat-icon"><i class="ti ti-building"></i></div>
          <div class="stat-val" id="totalOrganizations">-</div>
          <div class="stat-label">Organizations</div>
        </div>
        <div class="stat-card">
          <div class="stat-icon"><i class="ti ti-target"></i></div>
          <div class="stat-val" id="totalMissions">-</div>
          <div class="stat-label">Total Missions</div>
        </div>
        <div class="stat-card">
          <div class="stat-icon"><i class="ti ti-award"></i></div>
          <div class="stat-val" id="totalVolunteers">-</div>
          <div class="stat-label">Volunteers</div>
        </div>
        <div class="stat-card">
          <div class="stat-icon"><i class="ti ti-gift"></i></div>
          <div class="stat-val" id="totalCampaigns">-</div>
          <div class="stat-label">Total campaigns</div>
        </div>
      </div>

      <div class="row mt-2 align-items-stretch">
        <div class="col-md-6 mb-4 d-flex">
          <div class="card admin-card dashboard-chart-card flex-fill">
            <div class="card-header">
              <h5 class="mb-0"><i class="ti ti-chart-bar"></i> Activity Analytics</h5>
            </div>
            <div class="card-body">
              <div class="dashboard-chart-wrap">
                <canvas id="activityChart"></canvas>
              </div>
            </div>
          </div>
        </div>
        <div class="col-md-6 mb-4 d-flex">
          <div class="card admin-card dashboard-chart-card flex-fill">
            <div class="card-header">
              <h5 class="mb-0"><i class="ti ti-chart-pie"></i> Mission Types</h5>
            </div>
            <div class="card-body">
              <div class="dashboard-chart-wrap">
                <canvas id="missionTypesChart"></canvas>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="row">
        <div class="col-12">
          <div class="card admin-card dashboard-chart-card">
            <div class="card-header d-flex justify-content-between align-items-center">
              <h5 class="mb-0"><i class="ti ti-download"></i> Export Reports</h5>
              <div class="d-flex gap-2">
                <button type="button" class="btn btn-admin" data-export-format="csv">
                  <i class="ti ti-file-type-csv"></i> Export CSV
                </button>
                <button type="button" class="btn btn-admin" data-export-format="pdf">
                  <i class="ti ti-file-type-pdf"></i> Export PDF
                </button>
              </div>
            </div>
            <div class="card-body">
              <div class="row">
                <div class="col-md-4 mb-3">
                  <div class="form-group">
                    <label>Report Type</label>
                    <select class="form-select" id="reportType">
                      <option value="users">Users Report</option>
                      <option value="missions">Missions Report</option>
                      <option value="volunteers">Volunteers Report</option>
                      <option value="donations">Donations Report</option>
                      <option value="attendance">Attendance Report</option>
                    </select>
                  </div>
                </div>
                <div class="col-md-4 mb-3">
                  <div class="form-group">
                    <label>Date From</label>
                    <input type="date" class="form-control" id="dateFrom">
                  </div>
                </div>
                <div class="col-md-4 mb-3">
                  <div class="form-group">
                    <label>Date To</label>
                    <input type="date" class="form-control" id="dateTo">
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Organizations Tab -->
    <div id="organizations-tab" class="tab-content" style="display: none;">
      <div class="card admin-card">
        <div class="card-header d-flex justify-content-end align-items-center">
          <div class="d-flex gap-2">
            <input type="text" class="form-control search-box" id="orgSearch" placeholder="Search organizations...">
            <select class="form-select filter-dropdown" id="orgFilter">
              <option value="all">All organizations</option>
              <option value="pending">Pending approval</option>
              <option value="verified">Verified</option>
              <option value="rejected">Rejected</option>
              <option value="deactivated">Deactivated</option>
            </select>
          </div>
        </div>
        <div class="card-body">
          <div class="table-responsive">
            <table class="table table-hover">
              <thead>
                <tr>
                  <th class="th-sortable admin-sortable-th" data-created-sort="organizations" role="button" tabindex="0" title="Sort by Created At"><button type="button" class="th-sort-btn">Created At <i class="bi bi-arrow-down-up th-sort-icon" aria-hidden="true"></i></button></th>
                  <th>Organization</th>
                  <th>Contact email</th>
                  <th>Phone</th>
                  <th>Location</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody id="organizationsTableBody">
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>

    <!-- Missions Tab -->
    <div id="missions-tab" class="tab-content" style="display: none;">
      <div class="card admin-card">
        <div class="card-header d-flex justify-content-end align-items-center">
          <div class="d-flex gap-2">
            <input type="text" class="form-control search-box" id="missionSearch" placeholder="Search missions...">
            <select class="form-select filter-dropdown" id="missionFilter">
              <option value="all">All Missions</option>
              <option value="pending">Pending Approval</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="active">Active</option>
              <option value="completed">Completed</option>
            </select>
          </div>
        </div>
        <div class="card-body">
          <div class="table-responsive">
            <table class="table table-hover">
              <thead>
                <tr>
                  <th class="th-sortable admin-sortable-th" data-created-sort="missions" role="button" tabindex="0" title="Sort by Created At"><button type="button" class="th-sort-btn">Created At <i class="bi bi-arrow-down-up th-sort-icon" aria-hidden="true"></i></button></th>
                  <th>Mission Name</th>
                  <th>Organization</th>
                  <th>Type</th>
                  <th>Date</th>
                  <th>Location</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody id="missionsTableBody">
              </tbody>
            </table>
            <div class="admin-missions-footer">
            <span id="adminMissionsCountText">Showing 0 missions</span>
            <div class="admin-missions-pagination">
              <label for="adminMissionsPageSize" class="me-1">Rows per page</label>
              <select id="adminMissionsPageSize" class="admin-missions-page-size" aria-label="Rows per page">
                <option value="10" selected>10</option>
                <option value="20">20</option>
                <option value="30">30</option>
                <option value="50">50</option>
              </select>
              <div class="d-flex align-items-center gap-2">
                <button type="button" class="admin-missions-page-btn" id="adminMissionsPrevPage" disabled>Previous</button>
                <span id="adminMissionsPageInfo">Page 1 of 1</span>
                <button type="button" class="admin-missions-page-btn" id="adminMissionsNextPage" disabled>Next</button>
              </div>
            </div>
          </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Volunteers Tab -->
    <div id="volunteers-tab" class="tab-content" style="display: none;">
      <div class="card admin-card">
        <div class="card-header d-flex justify-content-end align-items-center">
          <div class="d-flex gap-2">
            <input type="text" class="form-control search-box" id="volunteerSearch" placeholder="Search volunteers...">
            <select class="form-select filter-dropdown" id="volunteerFilter">
              <option value="all">All Volunteers</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="top">Top Performers</option>
            </select>
          </div>
        </div>
        <div class="card-body">
          <div class="table-responsive">
            <table class="table table-hover">
              <thead>
                <tr>
                  <th class="th-sortable admin-sortable-th" data-created-sort="volunteers" role="button" tabindex="0" title="Sort by Created At"><button type="button" class="th-sort-btn">Created At <i class="bi bi-arrow-down-up th-sort-icon" aria-hidden="true"></i></button></th>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Missions Joined</th>
                  <th>Hours Volunteered</th>
                  <th>Levels</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody id="volunteersTableBody">
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>

    <!-- Donation Campaigns Tab -->
    <div id="campaigns-tab" class="tab-content" style="display: none;">
      <div class="card admin-card">
        <div class="card-header d-flex justify-content-end align-items-center">
          <div class="d-flex gap-2">
            <input type="text" class="form-control search-box" id="campaignSearch" placeholder="Search campaigns...">
            <select class="form-select filter-dropdown" id="campaignFilter">
              <option value="all">All campaigns</option>
              <option value="pending_approval">Pending approval</option>
              <option value="published">Published</option>
              <option value="rejected">Rejected</option>
              <option value="closed">Closed</option>
            </select>
          </div>
        </div>
        <div class="card-body">
          <div class="table-responsive">
            <table class="table table-hover">
              <thead>
                <tr>
                  <th class="th-sortable admin-sortable-th" data-created-sort="campaigns" role="button" tabindex="0" title="Sort by Created At"><button type="button" class="th-sort-btn">Created At <i class="bi bi-arrow-down-up th-sort-icon" aria-hidden="true"></i></button></th>
                  <th>Campaign</th>
                  <th>Organization</th>
                  <th>Target</th>
                  <th>Raised</th>
                  <th>Start Date</th>
                  <th>End Date</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody id="campaignsTableBody">
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>

    <!-- Settlements Tab -->
    <div id="settlements-tab" class="tab-content" style="display: none;">
      <div class="settlement-stats">
        <article class="settlement-stat">
          <p class="label">Raised (paid donations)</p>
          <p class="value" id="settlementRaisedTotal">₱0.00</p>
        </article>
        <article class="settlement-stat">
          <p class="label">Already settled to orgs</p>
          <p class="value" id="settlementSettledTotal">₱0.00</p>
        </article>
        <article class="settlement-stat">
          <p class="label">Available (after reservations)</p>
          <p class="value" id="settlementOutstandingTotal">₱0.00</p>
        </article>
      </div>

      <div class="settlement-stats mb-3">
        <article class="settlement-stat">
          <p class="label">Open requests</p>
          <p class="value" id="settlementRequestOpenCount">0</p>
        </article>
        <article class="settlement-stat">
          <p class="label">Completed requests</p>
          <p class="value" id="settlementRequestCompletedCount">0</p>
        </article>
        <article class="settlement-stat">
          <p class="label">Accounts awaiting verification</p>
          <p class="value" id="settlementAccountPendingCount">0</p>
        </article>
      </div>

      <div class="card admin-card mb-3">
        <div class="card-header d-flex justify-content-end align-items-center">
          <div class="d-flex gap-2">
            <input type="text" class="form-control search-box" id="settlementRequestSearch" placeholder="Search settlements...">
            <select class="form-select filter-dropdown" id="settlementRequestFilter">
              <option value="open">Open</option>
              <option value="pending">Pending</option>
              <option value="under_review">Under review</option>
              <option value="requires_revision">Requires revision</option>
              <option value="approved">Approved</option>
              <option value="processing">Processing</option>
              <option value="on_hold">On hold</option>
              <option value="completed">Completed</option>
              <option value="rejected">Rejected</option>
              <option value="all">All</option>
            </select>
          </div>
        </div>
        <div class="card-body">
          <div class="table-responsive">
            <table class="table table-hover">
              <thead>
                <tr>
                  <th>Requested</th>
                  <th>Organization / Campaign</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Purpose</th>
                  <th>Campaign available</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody id="settlementRequestsTableBody"></tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="card admin-card mb-3">
        <div class="card-body">
          <div class="table-responsive">
            <table class="table table-hover">
              <thead>
                <tr>
                  <th>Org ID</th>
                  <th>Account</th>
                  <th>Type</th>
                  <th>Proof</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody id="receivingAccountsPendingBody"></tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="card admin-card mb-3">
        <div class="card-header d-flex justify-content-end align-items-center">
          <div class="d-flex gap-2">
            <input type="text" class="form-control search-box" id="settlementSearch" placeholder="Search org or campaign...">
            <select class="form-select filter-dropdown" id="settlementFilter">
              <option value="outstanding">Has available balance</option>
              <option value="settled">Fully settled</option>
              <option value="all">All money campaigns</option>
            </select>
          </div>
        </div>
        <div class="card-body">
          <div class="table-responsive">
            <table class="table table-hover">
              <thead>
                <tr>
                  <th class="th-sortable admin-sortable-th" data-created-sort="settlements" role="button" tabindex="0" title="Sort by Created At"><button type="button" class="th-sort-btn">Created At <i class="bi bi-arrow-down-up th-sort-icon" aria-hidden="true"></i></button></th>
                  <th>Campaign</th>
                  <th>Organization</th>
                  <th>Raised</th>
                  <th>Settled</th>
                  <th>Available</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody id="settlementsTableBody"></tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="card admin-card">
        <div class="card-body">
          <div class="table-responsive">
            <table class="table table-hover">
              <thead>
                <tr>
                  <th class="th-sortable admin-sortable-th" data-created-sort="settlementHistory" role="button" tabindex="0" title="Sort by Created At"><button type="button" class="th-sort-btn">Created At <i class="bi bi-arrow-down-up th-sort-icon" aria-hidden="true"></i></button></th>
                  <th>Campaign</th>
                  <th>Organization</th>
                  <th>Amount</th>
                  <th>Method</th>
                  <th>Reference</th>
                  <th>By</th>
                </tr>
              </thead>
              <tbody id="settlementHistoryBody"></tbody>
            </table>
          </div>
        </div>
      </div>
    </div>

    </div>
  </div>
</div>

<!-- Mission approve success modal -->
<div
  id="missionApproveSuccessModal"
  class="success-modal-overlay"
  hidden
  aria-modal="true"
  role="dialog"
  aria-labelledby="missionApproveSuccessTitle"
>
  <div class="success-modal" role="document">
    <div class="success-modal-icon" aria-hidden="true">
      <i class="ti ti-circle-check"></i>
  </div>
    <h2 id="missionApproveSuccessTitle">Mission approved</h2>
    <p class="success-modal-message">
      The mission was approved and published. It is now visible to volunteers.
    </p>
    <div class="success-modal-actions">
      <button type="button" class="success-modal-confirm" id="missionApproveSuccessOk">OK</button>
    </div>
  </div>
</div>

<!-- Campaign approve success modal -->
<div
  id="campaignApproveSuccessModal"
  class="success-modal-overlay"
  hidden
  aria-modal="true"
  role="dialog"
  aria-labelledby="campaignApproveSuccessTitle"
>
  <div class="success-modal" role="document">
    <div class="success-modal-icon" aria-hidden="true">
      <i class="ti ti-circle-check"></i>
    </div>
    <h2 id="campaignApproveSuccessTitle">Campaign approved</h2>
    <p class="success-modal-message">
      The campaign was approved and published. Donors can now contribute to it.
    </p>
    <div class="success-modal-actions">
      <button type="button" class="success-modal-confirm" id="campaignApproveSuccessOk">OK</button>
    </div>
  </div>
</div>

<!-- Organization verify success modal -->
<div
  id="orgVerifySuccessModal"
  class="success-modal-overlay"
  hidden
  aria-modal="true"
  role="dialog"
  aria-labelledby="orgVerifySuccessTitle"
>
  <div class="success-modal" role="document">
    <div class="success-modal-icon" aria-hidden="true">
      <i class="ti ti-circle-check"></i>
    </div>
    <h2 id="orgVerifySuccessTitle">Organization verified</h2>
    <p class="success-modal-message" id="orgVerifySuccessMessage">
      The organization has been verified successfully. They can now sign in to the dashboard.
    </p>
    <div class="success-modal-actions">
      <button type="button" class="success-modal-confirm" id="orgVerifySuccessOk">OK</button>
    </div>
  </div>
</div>

<!-- Organization reject modal -->
<div
  id="orgRejectModal"
  class="reject-modal-overlay"
  hidden
  aria-modal="true"
  role="dialog"
  aria-labelledby="orgRejectModalTitle"
>
  <div class="reject-modal" role="document">
    <h2 id="orgRejectModalTitle">Reject organization</h2>
    <p id="orgRejectModalHelp" class="reject-modal-help">
      Reject this organization registration? They will not be able to sign in until an administrator approves them again.
    </p>
    <label for="orgRejectReasonInput">Reason (optional)</label>
    <textarea
      id="orgRejectReasonInput"
      rows="4"
      placeholder="e.g. Incomplete registration details…"
      autocomplete="off"
    ></textarea>
    <p id="orgRejectReasonError" class="reject-modal-error" role="alert"></p>
    <div class="reject-modal-actions">
      <button type="button" class="reject-modal-cancel" id="orgRejectCancel">Cancel</button>
      <button type="button" class="reject-modal-confirm" id="orgRejectConfirm">Reject organization</button>
    </div>
  </div>
</div>

<!-- Mission reject reason modal -->
<div
  id="missionRejectModal"
  class="reject-modal-overlay"
  hidden
  aria-modal="true"
  role="dialog"
  aria-labelledby="missionRejectModalTitle"
>
<div class="reject-modal" role="document">
    <h2 id="missionRejectModalTitle">Reject mission</h2>
    <p class="reject-modal-help">Please provide a reason for rejecting this mission. The organization may see this message.</p>
    <label for="missionRejectReasonInput">Reason (required)</label>
    <textarea
      id="missionRejectReasonInput"
      rows="4"
      placeholder="e.g. Incomplete details, policy violation…"
      autocomplete="off"
    ></textarea>
    <p id="missionRejectReasonError" class="reject-modal-error" role="alert"></p>
    <div class="reject-modal-actions">
      <button type="button" class="reject-modal-cancel" id="missionRejectCancel">Cancel</button>
      <button type="button" class="reject-modal-confirm" id="missionRejectConfirm">Reject mission</button>
    </div>
    </div>
</div>

<!-- Record settlement modal -->
<div
  id="settlementModal"
  class="reject-modal-overlay"
  hidden
  aria-modal="true"
  role="dialog"
  aria-labelledby="settlementModalTitle"
>
  <div class="reject-modal" role="document">
    <h2 id="settlementModalTitle">Record settlement</h2>
    <p class="reject-modal-help" id="settlementModalHelp">
      Mark funds as paid out to the organization after you transfer them outside the app.
    </p>
    <input type="hidden" id="settlementCampaignId" value="">
    <label for="settlementAmountPesos">Amount (₱)</label>
    <input
      type="number"
      id="settlementAmountPesos"
      min="1"
      step="0.01"
      class="form-control mb-2"
      autocomplete="off"
    >
    <label for="settlementMethod">Method</label>
    <select id="settlementMethod" class="form-select mb-2">
      <option value="bank">Bank transfer</option>
      <option value="gcash">GCash</option>
      <option value="maya">Maya</option>
      <option value="cash">Cash</option>
      <option value="other">Other</option>
    </select>
    <label for="settlementReference">Reference / receipt #</label>
    <input
      type="text"
      id="settlementReference"
      class="form-control mb-2"
      maxlength="120"
      placeholder="Optional transfer reference"
      autocomplete="off"
    >
    <label for="settlementNotes">Notes</label>
    <textarea
      id="settlementNotes"
      rows="3"
      placeholder="Optional notes for audit trail…"
      autocomplete="off"
    ></textarea>
    <p id="settlementModalError" class="reject-modal-error" role="alert"></p>
    <div class="reject-modal-actions">
      <button type="button" class="reject-modal-cancel" id="settlementModalCancel">Cancel</button>
      <button type="button" class="reject-modal-confirm" id="settlementModalConfirm">Save settlement</button>
    </div>
  </div>
</div>

<!-- Settlement request review modal -->
<div id="settlementReviewModal" class="reject-modal-overlay" hidden>
  <div class="reject-modal" style="max-width:720px;" role="dialog" aria-modal="true" aria-labelledby="settlementReviewTitle">
    <h2 id="settlementReviewTitle">Review settlement request</h2>
    <p class="small text-muted mb-2">Approve only after checking balance, receiving account, and supporting documents. Mark completed only with transfer proof.</p>
    <div class="mb-2"><strong>Organization:</strong> <span id="reviewReqOrg">—</span></div>
    <div class="mb-2"><strong>Campaign:</strong> <span id="reviewReqCampaign">—</span></div>
    <div class="mb-2"><strong>Requested:</strong> <span id="reviewReqAmount">—</span> · <span id="reviewReqStatus">—</span></div>
    <div class="mb-2"><strong>Campaign available (excl. this request):</strong> <span id="reviewReqAvailable">—</span></div>
    <div class="mb-2"><strong>Purpose:</strong> <span id="reviewReqPurpose">—</span></div>
    <div class="mb-2"><strong>Utilization plan:</strong> <div id="reviewReqPlan">—</div></div>
    <div class="mb-2"><strong>Receiving account:</strong> <span id="reviewReqAccount">—</span></div>
    <div class="mb-3">
      <strong>Supporting documents</strong>
      <ul id="reviewReqDocs" class="mb-0"></ul>
    </div>
    <label for="reviewAdminNote">Admin note / reason</label>
    <textarea id="reviewAdminNote" rows="2" placeholder="Required for rejection or revision…"></textarea>
    <hr>
    <h3 style="font-size:1rem;margin:0.75rem 0 0.5rem;">Confirm transfer</h3>
    <label for="reviewTransferAmount">Amount transferred (₱)</label>
    <input type="number" id="reviewTransferAmount" class="form-control mb-2" min="1" step="0.01">
    <label for="reviewTransferMethod">Method</label>
    <select id="reviewTransferMethod" class="form-select mb-2">
      <option value="bank">Bank transfer</option>
      <option value="gcash">GCash</option>
      <option value="maya">Maya</option>
      <option value="cash">Cash</option>
      <option value="other">Other</option>
    </select>
    <label for="reviewTransferReference">Transaction reference</label>
    <input type="text" id="reviewTransferReference" class="form-control mb-2" maxlength="120">
    <label for="reviewTransferProof">Proof of transfer</label>
    <input type="file" id="reviewTransferProof" class="form-control mb-2" accept="image/*,.pdf">
    <p id="settlementReviewError" class="reject-modal-error" role="alert"></p>
    <div class="reject-modal-actions" style="flex-wrap:wrap;">
      <button type="button" class="reject-modal-cancel" id="settlementReviewCancel">Close</button>
      <button type="button" class="btn btn-sm btn-outline-secondary" id="reviewMarkUnderReview">Under review</button>
      <button type="button" class="btn btn-sm btn-outline-warning" id="reviewNeedsRevision">Needs revision</button>
      <button type="button" class="btn btn-sm btn-outline-dark" id="reviewOnHold">On hold</button>
      <button type="button" class="btn btn-sm btn-outline-secondary" id="reviewProcessing">Processing</button>
      <button type="button" class="org-action org-action--reject" id="reviewReject"><i class="ti ti-x"></i> Reject</button>
      <button type="button" class="org-action org-action--verify" id="reviewApprove"><i class="ti ti-check"></i> Approve</button>
      <button type="button" class="org-action org-action--verify" id="reviewConfirmTransfer"><i class="ti ti-check"></i> Confirm transfer</button>
    </div>
  </div>
</div>

<!-- Receiving account review modal -->
<div id="receivingAccountReviewModal" class="reject-modal-overlay" hidden>
  <div class="reject-modal" style="max-width:520px;" role="dialog" aria-modal="true" aria-labelledby="receivingAccountReviewTitle">
    <h2 id="receivingAccountReviewTitle">Review receiving account</h2>
    <p class="reject-modal-help">Verify account details and proof before approving payouts to this organization.</p>
    <div class="mb-2"><strong>Organization ID:</strong> <span id="reviewAccountOrg">—</span></div>
    <div class="mb-2"><strong>Institution:</strong> <span id="reviewAccountInstitution">—</span></div>
    <div class="mb-2"><strong>Account name:</strong> <span id="reviewAccountName">—</span></div>
    <div class="mb-2"><strong>Account number:</strong> <span id="reviewAccountNumber">—</span></div>
    <div class="mb-2"><strong>Type:</strong> <span id="reviewAccountType">—</span></div>
    <div class="mb-3"><strong>Proof:</strong> <span id="reviewAccountProof">—</span></div>
    <div class="reject-modal-actions">
      <button type="button" class="reject-modal-cancel" id="receivingAccountReviewCancel">Close</button>
      <button type="button" class="org-action org-action--reject" id="receivingAccountRejectBtn"><i class="ti ti-x"></i> Reject</button>
      <button type="button" class="org-action org-action--verify" id="receivingAccountVerifyBtn"><i class="ti ti-check"></i> Verify</button>
    </div>
  </div>
</div>

<!-- Admin Campaign Details Modal -->
<div id="adminCampaignDetailsBackdrop" class="org-modal-backdrop" hidden onclick="closeAdminCampaignModal()"></div>
<div id="adminCampaignDetailsModal" class="org-details-modal" hidden role="dialog" aria-modal="true" aria-labelledby="adminCampaignModalTitle">
  <div class="org-details-modal__header">
    <div class="org-details-modal__title-wrap">
      <i class="ti ti-gift"></i>
      <h2 id="adminCampaignModalTitle">Campaign Details</h2>
    </div>
    <button type="button" class="org-details-modal__close-x" aria-label="Close" onclick="closeAdminCampaignModal()">&times;</button>
  </div>
  <div class="org-details-modal__body" id="adminCampaignModalBody"></div>
  <div class="org-details-modal__footer" id="adminCampaignModalFooter">
    <button type="button" class="org-details-modal__close-btn" onclick="closeAdminCampaignModal()">Close</button>
  </div>
</div>

@include('partials.admin-logout-modal')
</body>
</html>
