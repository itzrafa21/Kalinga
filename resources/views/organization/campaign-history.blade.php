<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Campaign History - Kalinga</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.1/font/bootstrap-icons.css">
  @vite([
    'resources/css/app.css',
    'resources/js/app.js',
    'resources/js/auth-guard.js',
    'resources/js/organization-sidebar.js',
    'resources/js/organization-logout.js',
    'resources/js/organization-campaign-history.js',
  ])
  @include('partials.org-layout-styles')
  <style>
    .history-toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      margin-bottom: 1.25rem;
    }
    .history-toolbar p {
      margin: 0;
      color: #64748b;
      font-size: 0.92rem;
    }
    .history-toolbar-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.65rem;
    }
    .history-search {
      padding: 0.55rem 0.85rem;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      font-family: inherit;
      font-size: 0.88rem;
      min-width: 220px;
      background: #fff;
      color: #0f172a;
    }
    .history-search:focus {
      outline: none;
      border-color: #386b57;
      box-shadow: 0 0 0 3px rgba(56, 107, 87, 0.14);
    }
    .btn-history-back {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      padding: 0.55rem 1rem;
      border-radius: 10px;
      border: 1px solid #cbd5e1;
      background: #fff;
      color: #1e293b;
      font-size: 0.88rem;
      font-weight: 600;
      text-decoration: none;
    }
    .btn-history-back:hover {
      background: #f8fafc;
    }
    .table-wrap {
      background: #fff;
      border-radius: 12px;
      box-shadow: 0 2px 12px rgba(56, 107, 87, 0.08);
      border: 1px solid #d8e8df;
      overflow-x: auto;
    }
    table.history-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.9rem;
    }
    table.history-table thead th {
      background: #386b57;
      color: #ffffff;
      font-size: 13px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      padding: 12px 14px;
      text-align: left;
      white-space: nowrap;
      border-bottom: 2px solid #163d30;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12);
    }
    table.history-table thead th:first-child {
      border-radius: 11px 0 0 0;
    }
    table.history-table thead th:last-child {
      border-radius: 0 11px 0 0;
    }
    table.history-table tbody td {
      padding: 12px 14px;
      color: #374151;
      background: #fff;
      border-bottom: 1px solid #c5d9ce;
      vertical-align: middle;
    }
    table.history-table tbody tr:last-child td {
      border-bottom: none;
    }
    table.history-table tbody tr:hover td {
      background: #f8fbf9;
    }
    .history-title {
      font-weight: 700;
      color: #111827;
      margin: 0 0 0.2rem;
    }
    .history-sub {
      color: #6b7280;
      font-size: 0.8rem;
    }
    .status-pill {
      display: inline-flex;
      align-items: center;
      padding: 0.2rem 0.65rem;
      border-radius: 999px;
      font-size: 0.78rem;
      font-weight: 700;
    }
    .status-pill.closed { background: #e5e7eb; color: #374151; }
    .status-pill.rejected { background: #fee2e2; color: #b91c1c; }
    .status-pill.ended { background: #fef3c7; color: #92400e; }
    .btn-view {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 0.4rem 0.8rem;
      border-radius: 8px;
      background: #166534;
      color: #fff;
      font-size: 0.82rem;
      font-weight: 650;
      text-decoration: none;
    }
    .btn-view:hover {
      background: #14532d;
      color: #fff;
    }
    .empty-state {
      text-align: center;
      color: #64748b;
      padding: 2rem 1rem !important;
    }
  </style>
</head>
<body class="org-app">
  @include('partials.org-sidebar', ['activeNav' => 'donation'])
  @include('partials.org-topbar', ['pageTitle' => 'Campaign History'])

  <main class="org-main-content main-content">
    <div class="history-toolbar">
      <p>Past, closed, ended, and rejected fundraising campaigns.</p>
      <div class="history-toolbar-actions">
        <input
          type="search"
          id="campaignHistorySearch"
          class="history-search"
          placeholder="Search campaigns…"
          aria-label="Search campaign history"
        >
        <a href="/donation" class="btn-history-back">
          <i class="bi bi-arrow-left"></i> Back to Donation
        </a>
      </div>
    </div>

    <div class="table-wrap">
      <table class="history-table">
        <thead>
          <tr>
            <th>Campaign</th>
            <th>Status</th>
            <th>Raised / Target</th>
            <th>Dates</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody id="campaignHistoryTableBody">
          <tr><td colspan="5" class="empty-state">Loading campaign history…</td></tr>
        </tbody>
      </table>
    </div>
  </main>
</body>
</html>
