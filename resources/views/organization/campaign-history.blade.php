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
    .table-wrap {
      background: #fff;
      border-radius: 12px;
      box-shadow: 0 2px 12px rgba(56, 107, 87, 0.08);
      border: 1px solid #d8e8df;
      overflow-x: auto;
    }
    #campaignHistoryTable {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
    }
    #campaignHistoryTable th,
    #campaignHistoryTable td {
      padding: 8px 10px;
      font-size: 0.85rem;
      vertical-align: middle;
    }
    #campaignHistoryTable thead th {
      padding: 12px 14px;
      background: #386b57;
      font-weight: 600;
      color: #ffffff;
      text-align: left;
      white-space: nowrap;
      letter-spacing: 0.03em;
      text-transform: uppercase;
      font-size: 14px;
      border-bottom: 2px solid #163d30;
      border-right: none;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12);
    }
    #campaignHistoryTable thead th:first-child {
      border-radius: 11px 0 0 0;
    }
    #campaignHistoryTable thead th:last-child {
      border-radius: 0 11px 0 0;
    }
    #campaignHistoryTable tbody td {
      font-weight: 400;
      color: #374151;
      text-align: left;
      word-break: break-word;
      background: #fff;
      border-bottom: 1px solid #c5d9ce;
      border-right: none;
    }
    #campaignHistoryTable th.col-status,
    #campaignHistoryTable td.col-status,
    #campaignHistoryTable th.col-actions,
    #campaignHistoryTable td.col-actions,
    #campaignHistoryTable th.col-progress,
    #campaignHistoryTable td.col-progress {
      text-align: center;
    }
    #campaignHistoryTable td.col-actions {
      white-space: nowrap;
    }
    #campaignHistoryTable td.col-campaign {
      color: #1e3a2f;
    }
    .campaign-name-link {
      color: #166534;
      font-size: 14px;
      font-weight: 600;
      text-transform: uppercase;
      text-decoration: none;
      display: block;
    }
    .campaign-name-link:hover {
      color: #15803d;
      text-decoration: underline;
    }
    .campaign-sub {
      font-size: 12px;
      font-weight: 400;
      color: #64748b;
      margin-top: 0.1rem;
      text-transform: none;
    }
    #campaignHistoryTable td.col-created,
    #campaignHistoryTable td.col-dates {
      font-weight: 500;
      color: #1e3a2f;
      white-space: normal;
    }
    .campaign-date-main {
      font-size: 12px;
      font-weight: 500;
      color: #1e3a2f;
    }
    .campaign-date-sub {
      font-size: 12px;
      font-weight: 400;
      color: #64748b;
      margin-top: 0.1rem;
    }
    .campaign-tag {
      display: inline-block;
      margin: 0;
      padding: 0.12rem 0.45rem;
      border-radius: 999px;
      background: #ecfdf5;
      color: #047857;
      font-size: 12px;
      font-weight: 600;
    }
    .campaign-progress {
      font-size: 12px;
      font-weight: 600;
      color: #1e3a2f;
    }
    .mission-action-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 6px 12px;
      border-radius: 6px;
      background: #275735;
      color: #fff;
      font-size: 12px;
      font-weight: 600;
      text-decoration: none;
      transition: background 0.2s;
    }
    .mission-action-btn:hover {
      background: #1d923e;
      color: #fff;
    }
    .mission-status {
      display: inline-block;
      padding: 4px 10px;
      border-radius: 999px;
      font-size: 0.78rem;
      font-weight: 600;
      line-height: 1.2;
      white-space: nowrap;
    }
    .mission-status--ended { background: #fef3c7; color: #b45309; }
    .mission-status--closed { background: #f3f4f6; color: #4b5563; }
    .mission-status--rejected { background: #fee2e2; color: #b91c1c; }
    .mission-status--default { background: #f3f4f6; color: #4b5563; }

    #campaignHistoryTable tbody tr:hover td {
      background: #eef6f1;
    }
    #campaignHistoryTable tbody tr:nth-child(even) td {
      background: #f6faf8;
    }
    #campaignHistoryTable tbody tr:nth-child(even):hover td {
      background: #e8f3ec;
    }
    #campaignHistoryTable tbody tr:last-child td:first-child {
      border-radius: 0 0 0 11px;
    }
    #campaignHistoryTable tbody tr:last-child td:last-child {
      border-radius: 0 0 11px 0;
    }
    #campaignHistoryTable tbody tr:has(.missions-empty) td,
    #campaignHistoryTable tbody tr:has(.missions-loading) td,
    #campaignHistoryTable tbody tr:has(.missions-error) td {
      text-align: center !important;
      padding: 2rem 1rem !important;
    }
    .missions-empty,
    .missions-loading,
    .missions-error {
      text-align: center;
      padding: 2rem 1rem;
      color: #64748b;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.5rem;
      width: 100%;
      margin: 0 auto;
    }
    .missions-empty i {
      font-size: 2rem;
      color: #94a3b8;
      display: block;
      margin-bottom: 0.5rem;
    }
    .missions-empty h4 {
      margin: 0 0 0.35rem;
      color: #334155;
      font-size: 1rem;
    }
    .missions-empty p {
      margin: 0;
      font-size: 0.88rem;
    }
  </style>
</head>
<body class="org-app">
  @include('partials.org-sidebar', ['activeNav' => 'donation'])
  @include('partials.org-topbar', ['pageTitle' => 'Campaign History'])

  <main class="org-main-content main-content">
    <a class="page-back" href="/donation"><i class="bi bi-arrow-left" aria-hidden="true"></i> Back</a>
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
      </div>
    </div>

    <div class="table-wrap">
      <table id="campaignHistoryTable">
        <colgroup>
          <col style="width: 14%">
          <col style="width: 16%">
          <col style="width: 24%">
          <col style="width: 12%">
          <col style="width: 16%">
          <col style="width: 10%">
          <col style="width: 8%">
        </colgroup>
        <thead>
          <tr>
            <th class="col-created th-sortable" id="campaignHistoryCreatedSortHeader" aria-sort="ascending">
              <button type="button" class="th-sort-btn">
                Created At <i class="bi bi-arrow-down-up th-sort-icon" aria-hidden="true"></i>
              </button>
            </th>
            <th class="col-dates th-sortable" id="campaignHistoryDateSortHeader" aria-sort="descending">
              <button type="button" class="th-sort-btn">
                Date <i class="bi bi-arrow-down-up th-sort-icon" aria-hidden="true"></i>
              </button>
            </th>
            <th>Campaign</th>
            <th>Type</th>
            <th class="col-progress">Raised / Target</th>
            <th class="col-status">Status</th>
            <th class="col-actions">Actions</th>
          </tr>
        </thead>
        <tbody id="campaignHistoryTableBody">
          <tr>
            <td colspan="7">
              <div class="missions-loading">
                <i class="bi bi-arrow-repeat"></i>
                <span>Loading campaign history…</span>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="org-table-footer">
      <span id="campaignHistoryCountText">Showing 0 campaigns</span>
      <div class="org-table-pagination">
        <label class="org-table-page-size-label" for="campaignHistoryPageSize">Rows per page</label>
        <select id="campaignHistoryPageSize" class="org-table-page-size" aria-label="Rows per page">
          <option value="10" selected>10</option>
          <option value="20">20</option>
          <option value="30">30</option>
          <option value="50">50</option>
        </select>
        <div class="org-table-page-nav">
          <button type="button" class="org-table-page-btn" id="campaignHistoryPrevPage" disabled>Previous</button>
          <span id="campaignHistoryPageInfo">Page 1 of 1</span>
          <button type="button" class="org-table-page-btn" id="campaignHistoryNextPage" disabled>Next</button>
        </div>
      </div>
    </div>
    @include('partials.org-cache-hydrate')
  </main>
</body>
</html>
