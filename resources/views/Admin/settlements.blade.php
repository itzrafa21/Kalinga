<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Settlements - Admin Kalinga</title>
  <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.2/dist/css/bootstrap.min.css" rel="stylesheet">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@tabler/icons-webfont@3.19.0/dist/tabler-icons.min.css">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.1/font/bootstrap-icons.css">
  @vite(['resources/css/app.css', 'resources/js/admin-settlements-page.js'])
  <style>
    @include('partials.sidebar-logo-mark-styles')
  </style>
  @include('partials.admin-topbar-styles')
  @include('partials.admin-settlement-styles')
  <style>
    /* Match Mission Management card / table chrome */
    .admin-settlements-app .admin-card {
      border: 1px solid #eaecef;
      border-radius: 10px;
      box-shadow: none;
      margin-bottom: 14px;
      background: #fff;
    }
    .admin-settlements-app .admin-card:hover { transform: none; }
    .admin-settlements-app .admin-card .card-header {
      background: #fff;
      border-bottom: 1px solid #f0f2f5;
      font-size: 14px;
      font-weight: 600;
      padding: 0.85rem 1rem;
    }
    .admin-settlements-app .admin-card .card-header h5 {
      margin: 0;
      font-size: 14px;
      font-weight: 600;
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
    }
    .admin-settlements-app .admin-card .card-body {
      padding: 1rem;
    }
    .admin-settlements-app .table-responsive {
      border-radius: 10px;
      overflow: hidden;
    }
    .admin-settlements-app .admin-card .table {
      margin-bottom: 0;
      font-size: 0.88rem;
    }
    .admin-settlements-app .admin-card .table thead th {
      background: #fff;
      color: #64748b;
      font-size: 0.75rem;
      font-weight: 600;
      text-transform: none;
      letter-spacing: 0;
      border-bottom: 1px solid #eaecef;
      white-space: nowrap;
    }
    .admin-settlements-app .search-box,
    .admin-settlements-app .filter-dropdown {
      border-radius: 8px;
      border: 1px solid #e5e7eb;
      padding: 7px 12px;
      font-size: 12px;
      min-width: 0;
    }
    .admin-settlements-app .search-box {
      width: 220px;
    }
    .admin-settlements-app .filter-dropdown {
      width: auto;
      min-width: 150px;
    }
    .admin-settlements-app .search-box:focus,
    .admin-settlements-app .filter-dropdown:focus {
      border-color: #16a34a;
      box-shadow: 0 0 0 2px #dcfce7;
    }
    .admin-settlements-app .settlement-header-actions {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      flex-wrap: wrap;
    }
    .admin-settlements-app .stl-stats {
      margin-bottom: 14px;
    }
  </style>
</head>
<body class="admin-app admin-settlements-app">
  @include('partials.admin-settlement-shell-start', ['activeAdminNav' => 'settlements'])

  <div id="adminStats" class="stl-stats"></div>

  <div class="card admin-card" id="queueView">
    <div class="card-header d-flex justify-content-between align-items-center flex-wrap gap-2">
      <h5 class="mb-0"><i class="ti ti-cash"></i> Settlement Management</h5>
      <div class="settlement-header-actions">
        <input type="search" class="form-control search-box" id="adminSearch" placeholder="Search settlements..." aria-label="Search settlements">
        <select class="form-select filter-dropdown" id="adminStatusFilter" aria-label="Filter by status">
          <option value="all">All Settlements</option>
          <option value="pending" selected>Pending</option>
          <option value="approved">Approved</option>
          <option value="sent">Sent</option>
          <option value="rejected">Rejected</option>
        </select>
        <button type="button" class="btn btn-sm btn-outline-secondary" id="toggleBoardBtn">Status board</button>
        <button type="button" class="btn btn-sm btn-outline-secondary" id="exportCsvBtn">
          <i class="bi bi-download"></i> Export CSV
        </button>
      </div>
    </div>
    <div class="card-body">
      <div class="table-responsive">
        <table class="table table-hover" aria-label="Settlement request queue">
          <thead>
            <tr>
              <th>Ref</th>
              <th>Organization</th>
              <th>Campaign</th>
              <th>Amount</th>
              <th>Requested</th>
              <th>Payout</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody id="adminQueueBody"></tbody>
        </table>
      </div>
      <div id="adminQueueEmpty" class="mt-3" hidden></div>
    </div>
  </div>

  <div class="card admin-card" id="boardView" hidden>
    <div class="card-header d-flex justify-content-between align-items-center">
      <h5 class="mb-0"><i class="ti ti-layout-kanban"></i> Status board</h5>
      <button type="button" class="btn btn-sm btn-outline-secondary" id="toggleBoardBtnAlt">Queue view</button>
    </div>
    <div class="card-body">
      <div class="stl-board" id="adminBoard"></div>
    </div>
  </div>

  @include('partials.admin-settlement-shell-end')
  @include('partials.admin-logout-modal')
</body>
</html>
