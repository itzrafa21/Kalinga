<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>User Logs - Kalinga</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.1/font/bootstrap-icons.css">
  @vite([
    'resources/css/app.css',
    'resources/js/app.js',
    'resources/js/auth-guard.js',
    'resources/js/organization-sidebar.js',
    'resources/js/organization-logout.js',
    'resources/js/organization-user-logs.js',
  ])
  @include('partials.org-layout-styles')
  <style>
    .logs-toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      margin-bottom: 1.25rem;
    }
    .logs-toolbar p {
      margin: 0;
      color: #64748b;
      font-size: 0.92rem;
    }
    .logs-toolbar-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.65rem;
    }
    .logs-search {
      padding: 0.55rem 0.85rem;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      font-family: inherit;
      font-size: 0.88rem;
      min-width: 220px;
      background: #fff;
      color: #0f172a;
    }
    .logs-search:focus {
      outline: none;
      border-color: #386b57;
      box-shadow: 0 0 0 3px rgba(56, 107, 87, 0.14);
    }
    .btn-logs-back {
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
    .btn-logs-back:hover {
      background: #f8fafc;
    }
    .user-logs-table-wrap {
      background: #fff;
      border-radius: 12px;
      box-shadow: 0 2px 12px rgba(56, 107, 87, 0.08);
      border: 1px solid #d8e8df;
      overflow-x: auto;
    }
    .user-logs-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.9rem;
    }
    .user-logs-table thead th {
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
    .user-logs-table thead th:first-child {
      border-radius: 11px 0 0 0;
    }
    .user-logs-table thead th:last-child {
      border-radius: 0 11px 0 0;
    }
    .user-logs-table tbody td {
      padding: 12px 14px;
      color: #374151;
      background: #fff;
      border-bottom: 1px solid #c5d9ce;
      vertical-align: middle;
    }
    .user-logs-table tbody tr:last-child td {
      border-bottom: none;
    }
    .user-logs-table tbody tr:hover td {
      background: #f8fbf9;
    }
    .user-logs-empty {
      text-align: center;
      color: #64748b;
      padding: 2rem 1rem !important;
    }
  </style>
</head>
<body class="org-app">
  @include('partials.org-sidebar', ['activeNav' => 'users'])
  @include('partials.org-topbar', ['pageTitle' => 'User Logs'])

  <main class="org-main-content main-content">
    <div class="logs-toolbar">
      <p>Recent user account and access activity for this organization.</p>
      <div class="logs-toolbar-actions">
        <input
          type="search"
          id="userLogsSearch"
          class="logs-search"
          placeholder="Search user or action…"
          aria-label="Search user logs"
        >
        <a href="/organization/users" class="btn-logs-back">
          <i class="bi bi-arrow-left"></i> Back to Users
        </a>
      </div>
    </div>

    <div class="user-logs-table-wrap">
      <table class="user-logs-table">
        <thead>
          <tr>
            <th>User</th>
            <th>Time</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody id="userLogsTableBody">
          <tr><td colspan="3" class="user-logs-empty">Loading logs…</td></tr>
        </tbody>
      </table>
    </div>
  </main>
</body>
</html>
