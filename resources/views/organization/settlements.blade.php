<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Settlements - Kalinga</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.1/font/bootstrap-icons.css">
  @vite([
    'resources/css/app.css',
    'resources/js/app.js',
    'resources/js/auth-guard.js',
    'resources/js/organization-sidebar.js',
    'resources/js/organization-logout.js',
    'resources/js/organization-settlements.js'
  ])
  @include('partials.org-layout-styles')
  @include('partials.org-settlement-styles')
  <style>
    html, body.org-app { height: 100%; overflow: hidden; background: #ecfdf3; }
    body.org-app { display: flex; }
    .org-main-content.main-content.settlement-page {
      margin-left: 210px;
      width: calc(100% - 210px);
      height: 100vh;
      padding: 65px 0 0;
      background: #ecfdf3;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .settlement-page__body {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      padding: 1.5rem 1.5rem 2.25rem;
    }
    .page-top {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: flex-start;
      gap: 1rem;
      margin-bottom: 1rem;
    }
    .page-top p { max-width: 40rem; }
    .stl-stats-head {
      display: flex;
      justify-content: flex-end;
      margin: 0 0 0.55rem;
    }
  </style>
</head>
<body class="org-app stl-page-wrap">
  @include('partials.org-sidebar', ['activeNav' => 'settlements'])
  @include('partials.org-topbar', ['pageTitle' => 'Settlements'])

  <main class="org-main-content main-content settlement-page" id="mainContent">
    <div class="settlement-page__body">
      <div class="page-top">
        <div>
          <h1>Settlements</h1>
        </div>
      </div>

      <div class="stl-stats-head">
        <a class="stl-btn stl-btn--primary stl-btn--sm" href="/donation/settlements/request">
          <i class="bi bi-plus-lg" aria-hidden="true"></i> Request settlement
        </a>
      </div>
      <div id="orgSettlementStats" class="stl-stats" aria-live="polite"></div>
      <section class="stl-card">
        <div class="stl-toolbar">
          <input
            type="search"
            class="stl-search"
            id="orgSettlementSearch"
            placeholder="Search ref or campaign…"
            aria-label="Search settlements by reference or campaign"
          >
          <select class="toolbar-filter" id="orgStatusFilter" aria-label="Filter by status">
            <option value="all">All</option>
            <option value="approved">Approved</option>
            <option value="sent">Sent</option>
            <option value="rejected">Rejected</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
        <div class="stl-table-wrap">
          <table class="stl-table" aria-label="Settlement requests">
            <thead>
              <tr>
                <th scope="col">Ref</th>
                <th scope="col">Campaign</th>
                <th scope="col">Amount</th>
                <th scope="col">Requested</th>
                <th scope="col">Status</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody id="orgSettlementsBody"></tbody>
          </table>
        </div>
        <div id="orgSettlementsEmpty" hidden></div>
      </section>
    </div>
  </main>
</body>
</html>
