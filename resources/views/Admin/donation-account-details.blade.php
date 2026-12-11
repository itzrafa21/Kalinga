<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Donation Account - Kalinga Admin</title>
  <link href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css" rel="stylesheet">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@tabler/icons-webfont@3.19.0/dist/tabler-icons.min.css">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.1/font/bootstrap-icons.css">
  @vite(['resources/css/app.css', 'resources/js/admin-donation-account-details.js'])
  @include('partials.admin-topbar-styles')
  @include('partials.page-back-styles')
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      background: #f5f6f8;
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
    .nav-item.active { background: #aaf0ba; color: #000; font-weight: 500; }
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
    .main {
      flex: 1; overflow: hidden; background: #f5f6f8;
      display: flex; flex-direction: column; min-width: 0;
    }
    .content {
      padding: 0; flex: 1; min-height: 0; display: flex; background: #fff;
    }
    .org-page {
      background: #fff; display: flex; flex-direction: column;
      flex: 1; min-height: 0; width: 100%; height: 100%;
    }
    .org-page__status { padding: 2rem 1.5rem; color: #64748b; }
    .org-page__status.is-error { color: #b91c1c; }
    .org-page__status[hidden],
    .org-page__body[hidden],
    .org-page__footer[hidden] { display: none !important; }
    .org-page__body { overflow-y: auto; flex: 1; min-height: 0; background: #f8faf9; padding: 1.25rem 1.5rem; }
    .org-page__footer {
      border-top: 1px solid #e5e7eb; padding: 1rem 1.5rem;
      display: flex; gap: 0.75rem; justify-content: flex-end; flex-wrap: wrap;
      background: #fff; flex-shrink: 0;
    }
    .org-detail-toolbar { padding: 0.85rem 1.5rem 0; background: #fff; }
    .account-card {
      background: #fff; border: 1px solid #d8e8df; border-radius: 14px;
      padding: 1.25rem 1.35rem; box-shadow: 0 2px 12px rgba(56, 107, 87, 0.08);
    }
    .account-card h2 { margin: 0 0 0.35rem; font-size: 1.35rem; color: #14532d; }
    .account-meta { color: #64748b; margin-bottom: 1rem; font-size: 0.92rem; }
    .account-grid {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 1rem;
    }
    .account-field label {
      display: block; font-size: 0.75rem; font-weight: 700; color: #6b7280;
      text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 0.3rem;
    }
    .account-field div { font-weight: 650; color: #111827; word-break: break-word; }
    .org-status-badge {
      display: inline-block; padding: 0.25rem 0.75rem; border-radius: 999px;
      font-size: 12px; font-weight: 700; text-transform: uppercase; color: #fff;
    }
    .org-status-badge.pending { background: #f59e0b; }
    .org-status-badge.verified { background: #16a34a; }
    .org-status-badge.rejected { background: #dc2626; }
    .org-status-badge.registered { background: #6c757d; }
    .org-action {
      border-radius: 8px; padding: 0.65rem 1.15rem; font-weight: 600; font-size: 14px;
      cursor: pointer; font-family: inherit; display: inline-flex; align-items: center; gap: 0.4rem;
      border: 1px solid transparent;
    }
    .org-action--verify { background: #16a34a; color: #fff; }
    .org-action--reject { background: #fff; color: #dc2626; border-color: #fca5a5; }
    .org-action:disabled { opacity: 0.6; cursor: not-allowed; }
    .proof-btn {
      display: inline-flex; align-items: center; gap: 0.35rem;
      background: none; border: none; color: #166534; font-weight: 650;
      cursor: pointer; padding: 0; font: inherit; text-decoration: underline;
    }
    .reject-modal-overlay {
      position: fixed; inset: 0; background: rgba(15, 36, 25, 0.55);
      display: none; align-items: center; justify-content: center; z-index: 2000; padding: 1rem;
    }
    .reject-modal-overlay.is-open { display: flex; }
    .reject-modal-overlay[hidden] { display: none !important; }
    .reject-modal {
      background: #fff; border-radius: 16px; max-width: 460px; width: 100%; padding: 1.35rem 1.4rem;
    }
    .reject-modal h2 { margin: 0 0 0.5rem; }
    .reject-modal textarea {
      width: 100%; border: 1px solid #cbd5e1; border-radius: 10px; padding: 0.65rem 0.75rem;
      font: inherit; min-height: 110px; resize: vertical;
    }
    .reject-modal-error { min-height: 1.25rem; margin: 0.5rem 0 0; font-size: 13px; color: #b91c1c; }
    .reject-modal-actions { display: flex; gap: 0.65rem; justify-content: flex-end; margin-top: 1rem; }
    .reject-modal-actions button {
      border: none; border-radius: 10px; padding: 0.55rem 1rem; font-weight: 600; cursor: pointer;
    }
    .reject-modal-cancel { background: #f1f5f9; color: #334155; }
    .reject-modal-confirm { background: #ef4444; color: #fff; }
  </style>
</head>
<body
  class="admin-app"
  data-org-id="{{ $orgId }}"
  data-account-id="{{ $accountId }}"
>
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
      <a class="nav-item active" href="/admin/dashboard#campaigns"><i class="ti ti-gift"></i> Campaigns</a>
      <div class="sb-section">Admin</div>
      <a class="nav-item" href="/admin/config"><i class="ti ti-settings"></i> Config</a>
      <a class="nav-item" href="/admin/hotlines"><i class="ti ti-phone"></i> Hotlines</a>
      <a class="nav-item" href="/admin/reports"><i class="ti ti-flag"></i> Reports</a>
    </nav>
    <div class="sb-footer">
      <div class="sb-user" id="adminEmailSidebar">Admin</div>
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
      <section class="org-page" aria-label="Donation account details">
        <div class="org-detail-toolbar">
          <div class="page-back-slot">
            <a class="page-back" href="/admin/dashboard#campaigns"><i class="bi bi-arrow-left" aria-hidden="true"></i> Back</a>
          </div>
        </div>
        <div class="org-page__status" id="accountPageStatus">Loading account…</div>
        <div class="org-page__body" id="accountPageBody" hidden></div>
        <footer class="org-page__footer" id="accountPageFooter" hidden>
          <div class="org-page__actions" id="accountPageActions"></div>
        </footer>
      </section>
    </div>
  </div>
</div>

<div id="accountRejectModal" class="reject-modal-overlay" hidden aria-modal="true" role="dialog" aria-labelledby="accountRejectModalTitle">
  <div class="reject-modal" role="document">
    <h2 id="accountRejectModalTitle">Reject Maya wallet</h2>
    <p>Provide a reason for rejecting this registration. The organization will see this message.</p>
    <label for="accountRejectReasonInput">Reason (required)</label>
    <textarea id="accountRejectReasonInput" rows="4" placeholder="e.g. Proof does not match account name"></textarea>
    <p id="accountRejectReasonError" class="reject-modal-error" role="alert"></p>
    <div class="reject-modal-actions">
      <button type="button" class="reject-modal-cancel" id="accountRejectCancel">Cancel</button>
      <button type="button" class="reject-modal-confirm" id="accountRejectConfirm">Reject</button>
    </div>
  </div>
</div>
@include('partials.admin-logout-modal')
</body>
</html>
