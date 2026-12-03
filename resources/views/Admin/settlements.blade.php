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
</head>
<body class="admin-app admin-settlements-app">
  @include('partials.admin-settlement-shell-start', ['activeAdminNav' => 'settlements'])

  <div class="stl-toolbar">
    <div>
      <h1 class="page-title">Settlement requests</h1>
    </div>
    <div style="display:flex;gap:0.5rem;flex-wrap:wrap;">
      <button type="button" class="stl-btn stl-btn--secondary" id="toggleBoardBtn">Status board</button>
      <button type="button" class="stl-btn stl-btn--ghost" id="exportCsvBtn"><i class="bi bi-download"></i> Export CSV</button>
    </div>
  </div>

  <div id="adminStats" class="stl-stats"></div>

  <section class="stl-card" id="queueView">
    <div class="stl-toolbar">
      <input type="search" class="stl-search" id="adminSearch" placeholder="Search organization…" aria-label="Search by organization">
      <select class="stl-select toolbar-filter" id="adminStatusFilter" aria-label="Filter by status">
        <option value="all">All</option>
        <option value="pending" selected>Pending</option>
        <option value="approved">Approved</option>
        <option value="sent">Sent</option>
        <option value="rejected">Rejected</option>
      </select>
    </div>
    <div class="stl-table-wrap">
      <table class="stl-table" aria-label="Settlement request queue">
        <thead>
          <tr>
            <th>Ref</th>
            <th>Organization</th>
            <th>Campaign</th>
            <th>Amount</th>
            <th>Requested</th>
            <th>Payout</th>
            <th>Status</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody id="adminQueueBody"></tbody>
      </table>
    </div>
    <div id="adminQueueEmpty" hidden></div>
  </section>

  <section class="stl-card" id="boardView" hidden>
    <h2>Status board</h2>
    <p class="sub">Overview of requests by status.</p>
    <div class="stl-board" id="adminBoard"></div>
  </section>

  @include('partials.admin-settlement-shell-end')
@include('partials.admin-logout-modal')
</body>
</html>
