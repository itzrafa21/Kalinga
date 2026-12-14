<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Campaign Details - Kalinga Admin</title>
  <link href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css" rel="stylesheet">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@tabler/icons-webfont@3.19.0/dist/tabler-icons.min.css">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.1/font/bootstrap-icons.css">
  @vite(['resources/css/app.css', 'resources/js/admin-campaign-details.js'])
  @include('partials.admin-topbar-styles')
  @include('partials.page-back-styles')
  @include('partials.admin-detail-actions-styles')
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: 'Poppins', Arial, sans-serif;
      background: #effff4;
      height: 100vh;
      color: #111;
    }
    .shell { display: flex; height: 100vh; overflow: hidden; }
    .sidebar {
      width: 210px; min-width: 210px; background: #fff;
      border-right: 1px solid #eaecef;
      display: flex; flex-direction: column; height: 100vh;
    }
    .sb-header { padding: 20px 16px 16px; border-bottom: 1px solid #f0f2f5; }
    @include('partials.sidebar-logo-mark-styles')
    @include('partials.admin-sidebar-campaigns-nav-styles')
    .sb-nav { flex: 1; padding: 12px 10px; overflow-y: auto; }
    .sb-section {
      font-size: 10px; color: #c8c8c8; padding: 10px 8px 5px;
      letter-spacing: .07em; text-transform: uppercase; font-weight: 500;
    }
    .nav-item {
      display: flex; align-items: center; gap: 9px;
      padding: 9px 11px; border-radius: 8px; font-size: 13px; color: #666;
      text-decoration: none; margin-bottom: 2px;
    }
    .nav-item:hover { background: #f4f5f7; color: #222; }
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
      flex: 1; overflow: hidden; background: #effff4;
      display: flex; flex-direction: column; min-width: 0;
    }
    .content {
      padding: 0;
      flex: 1;
      min-height: 0;
      display: flex;
      background: #effff4;
    }
    .org-page {
      background: #effff4;
      border: none;
      border-radius: 0;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      flex: 1;
      min-height: 0;
      width: 100%;
      height: 100%;
    }
    .org-page__header {
      background: #386b57;
      color: #fff;
      padding: 1.1rem 1.5rem;
      display: flex;
      align-items: center;
      gap: 0.7rem;
      flex-shrink: 0;
    }
    .org-page__header h1 {
      margin: 0;
      font-size: 18px;
      font-weight: 700;
      letter-spacing: 0.02em;
    }
    .org-page__body {
      padding: 0;
      overflow-y: auto;
      flex: 1;
      min-height: 0;
      background: #effff4;
      display: block;
    }
    .org-page__status[hidden],
    .org-page__body[hidden],
    .org-page__footer[hidden] { display: none !important; }
    .org-page__status {
      padding: 2.5rem 1.5rem;
      text-align: center;
      color: #6b7280;
      font-size: 15px;
      flex: 1;
    }
    .org-page__status.is-error { color: #b91c1c; }
    .camp-overview {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      padding: 1.15rem 1.5rem 1.5rem;
    }
    .camp-cover {
      width: 100%;
      border-radius: 14px;
      overflow: hidden;
      border: 1px solid #e5ebe7;
      background: #eef5f1;
      min-height: 180px;
    }
    .camp-cover--empty {
      display: flex;
      align-items: center;
      justify-content: center;
      color: #64748b;
      font-size: 14px;
      font-weight: 500;
      min-height: 160px;
    }
    .camp-cover__img {
      width: 100%;
      max-height: 280px;
      object-fit: cover;
      display: block;
    }
    .camp-hero {
      background: #fff;
      border: 1px solid #e5ebe7;
      border-radius: 14px;
      box-shadow: 0 1px 4px rgba(56, 107, 87, 0.05);
      padding: 1.15rem 1.25rem 1.25rem;
    }
    .camp-hero__title-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.65rem 0.85rem;
    }
    .camp-hero__title {
      margin: 0;
      color: #0f172a;
      font-size: 24px;
      font-weight: 700;
      line-height: 1.25;
      word-break: break-word;
    }
    .camp-hero__title-row .org-edit-input[name="title"] {
      flex: 1 1 220px;
      min-width: 0;
      font-size: 20px;
      font-weight: 700;
    }
    .org-edit-input {
      width: 100%;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 0.55rem 0.7rem;
      font: inherit;
      color: #0f172a;
      background: #fff;
      box-sizing: border-box;
    }
    .org-edit-input:focus {
      outline: none;
      border-color: #86efac;
      box-shadow: 0 0 0 3px rgba(34, 197, 94, 0.15);
    }
    textarea.org-edit-input { resize: vertical; min-height: 5rem; }
    .camp-info-row__value .org-edit-input {
      text-align: left;
      font-weight: 500;
    }
    .camp-info-row--stack {
      flex-direction: column;
      align-items: stretch;
      gap: 0.45rem;
    }
    .camp-info-row--stack .camp-info-row__value {
      max-width: none;
      text-align: left;
      width: 100%;
    }
    .camp-schedule-edit {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.55rem;
      width: 100%;
    }
    .camp-schedule-edit__field {
      display: flex;
      flex-direction: column;
      gap: 0.3rem;
      min-width: 0;
    }
    .camp-schedule-edit__label {
      color: #64748b;
      font-size: 12px;
      font-weight: 500;
    }
    .org-edit-hint {
      display: block;
      margin-top: 0.35rem;
      font-size: 12px;
      color: #64748b;
      font-weight: 500;
    }
    @media (max-width: 640px) {
      .camp-schedule-edit { grid-template-columns: 1fr; }
    }
    .camp-money {
      margin-top: 0.95rem;
    }
    .camp-money-top {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: space-between;
      gap: 0.5rem 1rem;
    }
    .camp-money-raised {
      color: #166534;
      font-size: 28px;
      font-weight: 700;
      line-height: 1.15;
    }
    .camp-money-meta {
      color: #64748b;
      font-size: 13px;
      font-weight: 500;
    }
    .camp-money-bar {
      margin-top: 0.65rem;
      width: 100%;
      height: 8px;
      border-radius: 999px;
      background: #e8eee9;
      overflow: hidden;
    }
    .camp-money-bar__fill {
      display: block;
      height: 100%;
      border-radius: inherit;
      background: #166534;
      min-width: 0;
    }
    .camp-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 1rem;
      align-items: start;
    }
    .camp-card {
      background: #fff;
      border: 1px solid #e5ebe7;
      border-radius: 14px;
      box-shadow: 0 1px 4px rgba(56, 107, 87, 0.05);
      padding: 1.15rem 1.25rem 1.2rem;
      min-width: 0;
    }
    .camp-card__title {
      margin: 0 0 0.65rem;
      color: #0f172a;
      font-size: 16px;
      font-weight: 700;
      line-height: 1.3;
    }
    .camp-card__body {
      display: flex;
      flex-direction: column;
    }
    .camp-card__empty {
      margin: 0;
      color: #64748b;
      font-size: 14px;
    }
    .camp-donor-list {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .camp-donor-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      padding: 0.7rem 0;
      border-top: 1px solid #eef2f0;
    }
    .camp-donor-row:first-child {
      border-top: 0;
      padding-top: 0;
    }
    .camp-donor-copy {
      display: flex;
      flex-direction: column;
      gap: 0.15rem;
      min-width: 0;
    }
    .camp-donor-copy strong {
      color: #1e3a2f;
      font-size: 14px;
      font-weight: 650;
    }
    .camp-donor-copy span {
      color: #64748b;
      font-size: 12px;
    }
    .camp-donor-amount {
      color: #166534;
      font-size: 14px;
      font-weight: 700;
      white-space: nowrap;
    }
    .camp-info-row {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 1rem;
      padding: 0.7rem 0;
      border-top: 1px solid #eef2f0;
    }
    .camp-info-row:first-child {
      border-top: none;
      padding-top: 0.15rem;
    }
    .camp-info-row__label {
      color: #64748b;
      font-size: 13px;
      font-weight: 500;
      line-height: 1.4;
      flex: 0 1 auto;
    }
    .camp-info-row__value {
      color: #0f172a;
      font-size: 14px;
      font-weight: 700;
      line-height: 1.45;
      text-align: right;
      word-break: break-word;
      min-width: 0;
      max-width: 65%;
    }
    .camp-schedule {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: flex-end;
      gap: 0.45rem 0.55rem;
    }
    .camp-datetime {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 0.1rem;
      line-height: 1.25;
    }
    .camp-datetime__time {
      color: #64748b;
      font-size: 12px;
      font-weight: 500;
    }
    .camp-schedule__sep {
      color: #94a3b8;
      font-weight: 600;
      line-height: 1.25;
      padding-top: 0.05rem;
    }
    .camp-goods-chips {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 0.4rem;
    }
    .camp-goods-chip {
      display: inline-flex;
      align-items: center;
      border-radius: 999px;
      padding: 0.28rem 0.7rem;
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
    }
    .camp-goods-chip--a {
      background: #dcfce7;
      color: #166534;
    }
    .camp-goods-chip--b {
      background: #e2e8f0;
      color: #334155;
    }
    @media (max-width: 900px) {
      .camp-grid { grid-template-columns: 1fr; }
      .camp-overview { padding: 1rem; }
      .camp-hero__title { font-size: 20px; }
      .camp-money-raised { font-size: 24px; }
    }
    .reject-modal-overlay, .success-modal-overlay {
      position: fixed;
      inset: 0;
      background: rgba(15, 36, 25, 0.55);
      display: none;
      align-items: center;
      justify-content: center;
      z-index: 2000;
      padding: 1rem;
    }
    .reject-modal-overlay.is-open, .success-modal-overlay.is-open { display: flex; }
    .reject-modal, .success-modal {
      background: #fff;
      border-radius: 14px;
      max-width: 440px;
      width: 100%;
      padding: 1.5rem;
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.2);
    }
    .success-modal { text-align: center; }
    .success-modal-icon { font-size: 48px; color: #16a34a; margin-bottom: 0.75rem; line-height: 1; }
    .reject-modal h2, .success-modal h2 { margin: 0 0 0.5rem; font-size: 19px; color: #0f2419; }
    .reject-modal-help, .success-modal-message { margin: 0 0 1rem; font-size: 14px; color: #64748b; line-height: 1.5; }
    .reject-modal label { display: block; font-size: 14px; font-weight: 600; color: #334155; margin-bottom: 0.35rem; }
    .reject-modal textarea {
      width: 100%; border: 1px solid #cbd5e1; border-radius: 10px;
      padding: 0.65rem 0.75rem; font-size: 14px; font-family: inherit; resize: vertical;
    }
    .reject-modal-error { min-height: 1.1rem; margin: 0.35rem 0 0.75rem; font-size: 13px; color: #dc2626; }
    .reject-modal-actions { display: flex; justify-content: flex-end; gap: 0.5rem; }
    .reject-modal-cancel {
      border: none; border-radius: 8px; padding: 0.5rem 1rem;
      font-size: 14px; font-weight: 600; cursor: pointer; background: #f1f5f9; color: #334155;
    }
    .reject-modal-confirm {
      border: none; border-radius: 8px; padding: 0.5rem 1.1rem;
      font-size: 14px; font-weight: 600; cursor: pointer; background: #ef4444; color: #fff;
    }
    .success-modal-confirm {
      border: none; border-radius: 10px; padding: 0.6rem 1.75rem;
      font-size: 15px; font-weight: 600; cursor: pointer; background: #275735; color: #fff;
    }
  </style>
</head>
<body class="admin-app" data-campaign-id="{{ $campaignId }}">
<div class="shell">
  <aside class="sidebar">
    <div class="sb-header">
      <div class="sb-brand">
        @include('partials.sidebar-logo-mark')
      </div>
    </div>
    <nav class="sb-nav">
      <div class="sb-section">Main</div>
      <a class="nav-item" href="/admin/dashboard#dashboard"><i class="ti ti-layout-dashboard"></i> Dashboard</a>
      <a class="nav-item" href="/admin/dashboard#organizations"><i class="ti ti-building"></i> Organizations</a>
      <a class="nav-item" href="/admin/dashboard#missions"><i class="ti ti-target"></i> Missions</a>
      <a class="nav-item" href="/admin/dashboard#volunteers"><i class="ti ti-users"></i> Volunteers</a>
      @include('partials.admin-sidebar-campaigns-nav', ['campaignNavActive' => 'campaigns'])
      <div class="sb-section">Admin</div>
      <a class="nav-item" href="/admin/config"><i class="ti ti-adjustments-horizontal"></i> Rules &amp; Rewards</a>
      <a class="nav-item" href="/admin/hotlines"><i class="ti ti-phone"></i> Hotlines</a>
      <a class="nav-item" href="/admin/reports"><i class="ti ti-flag"></i> Report Management</a>
    </nav>
    <div class="sb-footer">
      <div class="sb-user" id="adminEmailSidebar"></div>
      <button type="button" class="logout-btn" id="adminLogoutBtn">
        <i class="ti ti-logout"></i> Logout
      </button>
    </div>
  </aside>

  <div class="main">
    @include('partials.admin-topbar', [
      'pageTitle' => 'Campaigns',
      'titleHref' => '/admin/dashboard#campaigns',
    ])
    <div class="content">
      <section class="org-page" aria-label="Campaign details">
        <div class="page-back-slot">
          <a class="page-back" href="/admin/dashboard#campaigns"><i class="bi bi-arrow-left" aria-hidden="true"></i> Back</a>
        </div>
        <div class="org-page__status" id="campaignPageStatus" hidden>Loading campaign…</div>
        <div class="org-page__body" id="campaignPageBody" hidden></div>
        <footer class="org-page__footer" id="campaignPageFooter" hidden>
          <p class="org-page__updated" id="campaignPageUpdated" hidden></p>
          <div class="org-page__actions" id="campaignPageActions"></div>
        </footer>
      </section>
      <script>
        (function () {
          var id = document.body.getAttribute("data-campaign-id") || "";
          if (!id) return;
          var key = "kalinga-admin:campaign-detail:" + id;
          var raw = null;
          try { raw = localStorage.getItem(key); } catch (e) {}
          if (!raw) {
            try { raw = sessionStorage.getItem(key); } catch (e) {}
          }
          if (!raw) return;
          var payload = null;
          try {
            var entry = JSON.parse(raw);
            payload = entry && entry.payload ? entry.payload : null;
          } catch (e) {}
          var html = payload && typeof payload.bodyHtml === "string" ? payload.bodyHtml : "";
          if (!html.trim() || html.toLowerCase().indexOf("loading campaign") !== -1) return;
          var body = document.getElementById("campaignPageBody");
          var status = document.getElementById("campaignPageStatus");
          var footer = document.getElementById("campaignPageFooter");
          var actions = document.getElementById("campaignPageActions");
          var title = document.getElementById("campaignDetailsTitle");
          if (body) {
            body.innerHTML = html;
            body.hidden = false;
          }
          if (actions && typeof payload.actionsHtml === "string") actions.innerHTML = payload.actionsHtml;
          if (footer) footer.hidden = false;
          if (status) status.hidden = true;
          if (title && payload.title) title.textContent = payload.title;
        })();
      </script>
    </div>
  </div>
</div>

<div id="campaignApproveSuccessModal" class="success-modal-overlay" hidden aria-modal="true" role="dialog" aria-labelledby="campaignApproveSuccessTitle">
  <div class="success-modal" role="document">
    <div class="success-modal-icon" aria-hidden="true"><i class="fas fa-check-circle"></i></div>
    <h2 id="campaignApproveSuccessTitle">Campaign approved</h2>
    <p class="success-modal-message">The campaign was approved and published. Donors can now contribute to it.</p>
    <button type="button" class="success-modal-confirm" id="campaignApproveSuccessOk">OK</button>
  </div>
</div>

<div id="campaignRejectModal" class="reject-modal-overlay" hidden aria-modal="true" role="dialog" aria-labelledby="campaignRejectModalTitle">
  <div class="reject-modal" role="document">
    <h2 id="campaignRejectModalTitle">Reject campaign</h2>
    <p class="reject-modal-help">Please provide a reason for rejecting this campaign. The organization may see this message.</p>
    <label for="campaignRejectReasonInput">Reason (required)</label>
    <textarea id="campaignRejectReasonInput" rows="4" placeholder="e.g. Incomplete details, policy violation�" autocomplete="off"></textarea>
    <p id="campaignRejectReasonError" class="reject-modal-error" role="alert"></p>
    <div class="reject-modal-actions">
      <button type="button" class="reject-modal-cancel" id="campaignRejectCancel">Cancel</button>
      <button type="button" class="reject-modal-confirm" id="campaignRejectConfirm">Reject campaign</button>
    </div>
  </div>
</div>
@include('partials.admin-logout-modal')
</body>
</html>
