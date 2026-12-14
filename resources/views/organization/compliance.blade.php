<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Compliance Notices - Kalinga</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.1/font/bootstrap-icons.css">
  @vite([
    'resources/css/app.css',
    'resources/js/app.js',
    'resources/js/auth-guard.js',
    'resources/js/organization-sidebar.js',
    'resources/js/organization-logout.js',
    'resources/js/organization-compliance.js'
  ])
  @include('partials.org-layout-styles')
  <style>
    .stats {
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: 1rem;
      margin-bottom: 1.5rem;
    }
    @media (max-width: 1100px) {
      .stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (max-width: 560px) {
      .stats { grid-template-columns: 1fr; }
    }
    .stat-card {
      background: #fff;
      border-radius: 12px;
      border: 1px solid #d8e8df;
      box-shadow: 0 2px 12px rgba(56, 107, 87, 0.08);
      overflow: hidden;
    }
    .stat-card-header {
      padding: 1.25rem 1.25rem 1rem;
      position: relative;
      display: flex;
      flex-direction: column;
      justify-content: center;
      min-height: 90px;
      background: #fff;
    }
    .stat-card-header .stat-card-title {
      font-size: 0.9rem;
      font-weight: 500;
      margin-bottom: 0.35rem;
      color: #374151;
    }
    .stat-card-header .stat-card-value {
      font-size: 2.25rem;
      font-weight: 700;
      margin: 0;
      line-height: 1.2;
      color: #111827;
    }
    .stat-card-header .stat-card-icon {
      position: absolute;
      top: 1rem;
      right: 1rem;
      width: 40px;
      height: 40px;
      border-radius: 50%;
      border: 2px solid rgba(56, 107, 87, 0.35);
      background: rgba(56, 107, 87, 0.08);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 1.25rem;
      color: #386b57;
    }

    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 1rem;
      margin-bottom: 1.5rem;
    }
    .toolbar-search {
      flex: 1;
      min-width: 200px;
      padding: 8px 14px 8px 36px;
      border: 1px solid #ddd;
      border-radius: 8px;
      font-size: 0.95rem;
      background: #fff url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' fill='%23999' viewBox='0 0 16 16'%3E%3Cpath d='M11.742 10.344a6.5 6.5 0 1 0-1.397 1.398h-.001c.03.04.062.078.098.115l3.85 3.85a1 1 0 0 0 1.415-1.414l-3.85-3.85a1.007 1.007 0 0 0-.115-.1zM12 6.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0z'/%3E%3C/svg%3E") no-repeat 12px center;
    }
    .toolbar-filter {
      min-width: 180px;
      padding: 8px 12px;
      border: 1px solid #ddd;
      border-radius: 8px;
      font-size: 0.95rem;
      background: #fff;
    }

    .table-wrap {
      background: #fff;
      border-radius: 12px;
      box-shadow: 0 2px 12px rgba(56, 107, 87, 0.08);
      border: 1px solid #d8e8df;
      overflow-x: auto;
    }
    #complianceTable {
      width: 100%;
      border-collapse: collapse;
      table-layout: auto;
    }
    #complianceTable th,
    #complianceTable td {
      padding: 12px 14px;
      font-size: 0.85rem;
      vertical-align: middle;
    }
    #complianceTable thead th {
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
    #complianceTable .th-sort-btn:hover {
      color: #ffffff;
    }
    #complianceTable thead th:first-child { border-radius: 11px 0 0 0; }
    #complianceTable thead th:last-child { border-radius: 0 11px 0 0; }
    #complianceTable tbody td {
      font-weight: 400;
      color: #374151;
      text-align: left;
      word-break: break-word;
      background: #fff;
      border-bottom: 1px solid #c5d9ce;
      border-right: none;
    }
    #complianceTable tbody tr:nth-child(even) td { background: #f6faf8; }
    #complianceTable tbody tr.compliance-row {
      cursor: pointer;
    }
    #complianceTable tbody tr:hover td { background: #eef6f1; }
    #complianceTable th.col-date,
    #complianceTable td.col-date {
      white-space: nowrap;
      word-break: normal;
      text-align: left;
      vertical-align: middle;
    }
    #complianceTable th.col-status,
    #complianceTable td.col-status,
    #complianceTable th.col-actions,
    #complianceTable td.col-actions {
      text-align: center;
      white-space: nowrap;
    }
    #complianceTable td.col-actions { white-space: nowrap; }
    .compliance-report-id {
      font-size: 14px;
      font-weight: 600;
      color: #1e3a2f;
    }
    .compliance-type {
      font-weight: 600;
      color: #1e3a2f;
    }
    .compliance-content-link {
      appearance: none;
      border: 0;
      background: transparent;
      padding: 0;
      margin: 0;
      font: inherit;
      font-weight: 600;
      color: #166534;
      text-align: left;
      cursor: pointer;
      text-decoration: underline;
      text-underline-offset: 2px;
    }
    .compliance-content-link:hover,
    .compliance-content-link:focus-visible {
      color: #14532d;
    }
    .compliance-date-main {
      font-size: 12px;
      font-weight: 500;
      color: #1e3a2f;
    }
    .compliance-date-sub {
      font-size: 12px;
      font-weight: 400;
      color: #64748b;
      margin-top: 0.1rem;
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
    .mission-status--awaiting { background: #fef3c7; color: #92400e; }
    .mission-status--responded { background: #dbeafe; color: #1e40af; }
    .mission-status--resolved { background: #dcfce7; color: #166534; }
    .mission-status--overdue { background: #fee2e2; color: #991b1b; }
    .mission-status--accepted { background: #dcfce7; color: #166534; }
    .mission-status--dismissed { background: #e2e8f0; color: #475569; }
    .mission-status--deactivated { background: #ffedd5; color: #9a3412; }
    .mission-status--removed { background: #fee2e2; color: #991b1b; }
    .mission-action-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 6px 12px;
      border: none;
      border-radius: 6px;
      background: #275735;
      color: #fff;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      text-decoration: none;
      transition: background 0.2s;
    }
    .mission-action-btn:hover {
      background: #1d923e;
      color: #fff;
    }
    .missions-empty {
      text-align: center;
      padding: 2.5rem 1rem;
      color: #64748b;
    }
    .missions-empty i {
      font-size: 2rem;
      color: #94a3b8;
      display: block;
      margin-bottom: 0.65rem;
    }
    .missions-empty h4 {
      margin: 0 0 0.35rem;
      color: #1e3a2f;
      font-size: 1rem;
    }
    .missions-empty p {
      margin: 0;
      font-size: 0.9rem;
    }

    .cmp-modal-overlay {
      position: fixed; inset: 0; z-index: 2200;
      background: rgba(15, 36, 25, 0.55);
      display: none; align-items: center; justify-content: center;
      padding: 1rem;
    }
    .cmp-modal-overlay.is-open { display: flex; }
    .cmp-modal-overlay[hidden] { display: none !important; }
    .cmp-modal {
      background: #fff;
      border-radius: 16px;
      width: min(560px, 100%);
      max-height: min(90vh, 720px);
      overflow: auto;
      padding: 1.35rem 1.4rem 1.25rem;
      box-shadow: 0 20px 50px rgba(0,0,0,0.2);
    }
    .cmp-modal-head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 0.75rem;
      margin-bottom: 1.05rem;
    }
    .cmp-modal-head-main {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.55rem;
      min-width: 0;
    }
    .cmp-modal h2 {
      margin: 0;
      font-size: 1.2rem;
      color: #0f172a;
      font-weight: 700;
      line-height: 1.25;
    }
    .cmp-modal-close {
      width: 32px;
      height: 32px;
      border: none;
      border-radius: 8px;
      background: #f1f5f9;
      color: #64748b;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      font-size: 1rem;
      flex-shrink: 0;
    }
    .cmp-modal-close:hover { background: #e2e8f0; color: #0f172a; }
    .cmp-status-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: 999px;
      font-weight: 700;
      padding: 0.3rem 0.7rem;
      font-size: 11px;
      white-space: nowrap;
    }
    .cmp-status-badge--awaiting { background: #fef3c7; color: #92400e; }
    .cmp-status-badge--responded { background: #d1fae5; color: #065f46; }
    .cmp-status-badge--resolved { background: #dcfce7; color: #166534; }
    .cmp-status-badge--overdue { background: #fee2e2; color: #991b1b; }
    .cmp-kv {
      display: flex;
      flex-direction: column;
      gap: 0.7rem;
      margin-bottom: 0.95rem;
    }
    .cmp-kv-row {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 1rem;
      font-size: 13px;
    }
    .cmp-kv-label {
      flex: 0 0 auto;
      max-width: 42%;
      color: #94a3b8;
      font-weight: 500;
    }
    .cmp-kv-value {
      flex: 1 1 auto;
      color: #0f172a;
      font-weight: 650;
      text-align: right;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .cmp-reason-callout {
      margin: 0 0 1rem;
      padding: 0.85rem 1rem;
      border-radius: 12px;
      background: #fffbeb;
      border: 1px solid #fcd34d;
    }
    .cmp-reason-callout__label {
      display: block;
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: #b45309;
      margin-bottom: 0.25rem;
    }
    .cmp-reason-callout__value {
      font-size: 14px;
      font-weight: 700;
      color: #92400e;
      line-height: 1.35;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .cmp-modal-section {
      border-top: 1px solid #eef2f7;
      padding-top: 0.9rem;
      margin-top: 0.15rem;
    }
    .cmp-modal-section-title {
      font-size: 13px;
      font-weight: 700;
      color: #0f172a;
      margin: 0 0 0.35rem;
    }
    .cmp-modal-meta { display: none; }
    .cmp-form-field { margin-bottom: 0.85rem; }
    .cmp-form-field label {
      display: block;
      font-size: 0.82rem;
      font-weight: 600;
      color: #334155;
      margin-bottom: 0.35rem;
    }
    .cmp-form-field textarea,
    .cmp-form-field input[type="file"] {
      width: 100%;
      box-sizing: border-box;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      font: inherit;
      font-size: 0.9rem;
    }
    .cmp-form-field textarea {
      min-height: 110px;
      padding: 0.65rem 0.75rem;
      resize: vertical;
    }
    .cmp-form-field textarea:focus {
      outline: none;
      border-color: #386b57;
      box-shadow: 0 0 0 3px rgba(56,107,87,0.2);
    }
    .cmp-form-hint {
      margin: 0.35rem 0 0;
      font-size: 0.78rem;
      color: #64748b;
    }
    .cmp-form-error {
      min-height: 1.1rem;
      margin: 0 0 0.65rem;
      font-size: 0.82rem;
      color: #b91c1c;
    }
    .cmp-modal-actions {
      display: flex;
      gap: 0.6rem;
      align-items: center;
      justify-content: flex-end;
      flex-wrap: wrap;
      margin-top: 1.15rem;
    }
    .cmp-btn {
      border: none;
      border-radius: 10px;
      height: 40px;
      padding: 0 1.1rem;
      font-family: inherit;
      font-size: 0.85rem;
      font-weight: 650;
      line-height: 1;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      text-decoration: none;
      flex: 0 0 auto;
      white-space: nowrap;
      box-sizing: border-box;
    }
    .cmp-btn--ghost {
      background: #fff;
      color: #334155;
      border: 1px solid #cbd5e1;
    }
    .cmp-btn--ghost:hover { background: #f8fafc; color: #0f172a; }
    .cmp-btn--primary { background: #16a34a; color: #fff; }
    .cmp-btn--primary:hover { background: #15803d; color: #fff; }
    .cmp-btn[hidden] { display: none !important; }
    .cmp-response-box {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 0.75rem 0.85rem;
      font-size: 0.9rem;
      white-space: pre-wrap;
      word-break: break-word;
      color: #0f172a;
    }
    .cmp-decision-box {
      margin-top: 0.85rem;
      border-radius: 10px;
      padding: 0.75rem 0.85rem;
      border: 1px solid #fdba74;
      background: #fff7ed;
    }
    .cmp-decision-box[data-decision="dismissed"] {
      border-color: #cbd5e1;
      background: #f8fafc;
    }
    .cmp-decision-box__label {
      font-size: 0.78rem;
      font-weight: 700;
      color: #9a3412;
      margin-bottom: 0.35rem;
      text-transform: uppercase;
      letter-spacing: 0.02em;
    }
    .cmp-decision-box[data-decision="dismissed"] .cmp-decision-box__label { color: #475569; }
    .cmp-decision-box__body {
      font-size: 0.92rem;
      color: #0f172a;
      white-space: pre-wrap;
      word-break: break-word;
      line-height: 1.45;
    }
    .cmp-thread {
      display: flex;
      flex-direction: column;
      gap: 0.7rem;
      margin-top: 0.85rem;
    }
    .cmp-thread-item {
      border: 1px solid #e5ebe7;
      border-radius: 12px;
      padding: 0.75rem 0.85rem;
      background: #fff;
    }
    .cmp-thread-item--response {
      background: #f6faf8;
    }
    .cmp-thread-item__head {
      display: flex;
      justify-content: space-between;
      gap: 0.5rem;
      align-items: baseline;
      font-size: 0.78rem;
      font-weight: 700;
      color: #166534;
      margin-bottom: 0.35rem;
    }
    .cmp-thread-item__meta {
      font-weight: 500;
      color: #64748b;
      white-space: nowrap;
    }
    .cmp-thread-item__body {
      margin: 0;
      font-size: 0.9rem;
      color: #0f172a;
      white-space: pre-wrap;
      word-break: break-word;
      line-height: 1.45;
    }
    .cmp-evidence-list {
      margin: 0.5rem 0 0;
      padding-left: 1.1rem;
      font-size: 0.85rem;
    }
    .cmp-doc-view {
      color: #166534;
      text-decoration: underline;
      background: none;
      border: none;
      padding: 0;
      font: inherit;
      cursor: pointer;
      text-align: left;
    }
  </style>
</head>
<body class="org-app">
  @include('partials.org-sidebar', ['activeNav' => 'compliance'])
  @include('partials.org-topbar', ['pageTitle' => 'Compliance Notices'])

  <main class="org-main-content main-content" id="mainContent">
    <div id="orgComplianceStats" class="stats" aria-live="polite"></div>

    <div class="toolbar">
      <input
        type="search"
        class="toolbar-search"
        id="orgComplianceSearch"
        placeholder="Search by report, target, or message…"
        autocomplete="off"
        aria-label="Search compliance notices"
      >
          <select class="toolbar-filter" id="orgComplianceStatusFilter" aria-label="Filter by status">
            <option value="all">All</option>
            <option value="awaiting_response">Awaiting response</option>
            <option value="overdue">Overdue</option>
            <option value="responded">Responded</option>
            <option value="resolved">Resolved</option>
          </select>
    </div>

    <div class="table-wrap">
      <table id="complianceTable" aria-label="Compliance notices">
        <thead>
          <tr>
            <th scope="col" class="col-date th-sortable" id="complianceDateSortHeader" aria-sort="descending">
              <button type="button" class="th-sort-btn">
                Date reported <i class="bi bi-arrow-down-up th-sort-icon" aria-hidden="true"></i>
              </button>
            </th>
            <th scope="col">Report</th>
            <th scope="col">Type</th>
            <th scope="col">Content</th>
            <th scope="col" class="col-date">Deadline</th>
            <th scope="col" class="col-status">Status</th>
            <th scope="col" class="col-actions">Actions</th>
          </tr>
        </thead>
        <tbody id="orgComplianceBody"></tbody>
      </table>
    </div>

    <div class="org-table-footer">
      <span id="complianceCountText">Showing 0 notices</span>
      <div class="org-table-pagination">
        <label class="org-table-page-size-label" for="compliancePageSize">Rows per page</label>
        <select id="compliancePageSize" class="org-table-page-size" aria-label="Rows per page">
          <option value="10" selected>10</option>
          <option value="20">20</option>
          <option value="30">30</option>
          <option value="50">50</option>
        </select>
        <div class="org-table-page-nav">
          <button type="button" class="org-table-page-btn" id="compliancePrevPage" disabled>Previous</button>
          <span id="compliancePageInfo">Page 1 of 1</span>
          <button type="button" class="org-table-page-btn" id="complianceNextPage" disabled>Next</button>
        </div>
      </div>
    </div>
  </main>

  <div class="cmp-modal-overlay" id="orgComplianceModal" hidden>
    <div class="cmp-modal" role="dialog" aria-modal="true" aria-labelledby="orgComplianceModalTitle">
      <div class="cmp-modal-head">
        <div class="cmp-modal-head-main">
          <h2 id="orgComplianceModalTitle">Notice</h2>
          <span class="cmp-status-badge cmp-status-badge--awaiting" id="orgComplianceModalStatusBadge">Awaiting response</span>
        </div>
        <button type="button" class="cmp-modal-close" id="orgComplianceModalCloseX" aria-label="Close">
          <i class="bi bi-x-lg" aria-hidden="true"></i>
        </button>
      </div>
      <p class="cmp-modal-meta" id="orgComplianceModalMeta" hidden>—</p>
      <div class="cmp-kv" id="orgComplianceModalKv"></div>
      <div id="orgComplianceThread" hidden></div>
      <div class="cmp-reason-callout" id="orgComplianceReasonCallout" hidden>
        <span class="cmp-reason-callout__label" id="orgComplianceReasonLabel">Notice</span>
        <div class="cmp-reason-callout__value" id="orgComplianceReasonValue">—</div>
      </div>

      <div class="cmp-modal-section" id="orgComplianceRespondForm">
        <h3 class="cmp-modal-section-title">Your response</h3>
        <div class="cmp-form-field">
          <label for="orgComplianceResponse">Response *</label>
          <textarea id="orgComplianceResponse" placeholder="Explain the situation or describe the corrective action taken…"></textarea>
        </div>
        <div class="cmp-form-field">
          <label for="orgComplianceEvidence">Supporting evidence <span id="orgComplianceEvidenceOptional">(optional)</span></label>
          <input id="orgComplianceEvidence" type="file" accept=".pdf,.docx,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png,application/vnd.openxmlformats-officedocument.wordprocessingml.document" multiple>
          <p class="cmp-form-hint">PDF, DOCX, JPG, or PNG. Up to 5 files, 5MB each.</p>
        </div>
        <p class="cmp-form-error" id="orgComplianceFormError" role="alert"></p>
      </div>

      <div class="cmp-modal-section" id="orgComplianceRespondedView" hidden>
        <h3 class="cmp-modal-section-title">Your response</h3>
        <div class="cmp-response-box" id="orgComplianceSubmittedResponse">—</div>
        <div id="orgComplianceSubmittedEvidence"></div>
      </div>

      <div class="cmp-modal-section" id="orgComplianceAdminDecisionView" hidden></div>

      <div class="cmp-modal-actions">
        <button type="button" class="cmp-btn cmp-btn--ghost" id="orgComplianceModalClose">Close</button>
        <button type="button" class="cmp-btn cmp-btn--primary" id="orgComplianceSubmitBtn">Submit response</button>
        <a class="cmp-btn cmp-btn--primary" id="orgComplianceOpenTargetBtn" href="#" hidden>Open reported content</a>
      </div>
    </div>
  </div>
</body>
</html>
