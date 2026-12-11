<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Volunteer Details - Kalinga Admin</title>
  <link href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css" rel="stylesheet">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@tabler/icons-webfont@3.19.0/dist/tabler-icons.min.css">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.1/font/bootstrap-icons.css">
  @vite(['resources/css/app.css', 'resources/js/admin-volunteer-details.js'])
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
      flex: 1; overflow: hidden; background: #f5f6f8;
      display: flex; flex-direction: column; min-width: 0;
    }
    .content {
      padding: 0;
      flex: 1;
      min-height: 0;
      display: flex;
      background: #fff;
    }
    .org-page {
      background: #fff;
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
      background: #16a34a;
      color: #fff;
      padding: 1.1rem 1.5rem;
      display: flex;
      align-items: center;
      gap: 0.75rem;
      flex-shrink: 0;
    }
    .org-page__header h1 {
      margin: 0;
      font-size: 17px;
      font-weight: 700;
      letter-spacing: 0.04em;
    }
    .org-page__header i { font-size: 18px; }
    .org-page__status[hidden],
    .org-page__body[hidden],
    .org-page__footer[hidden] { display: none !important; }
    .org-page__status {
      padding: 2rem 1.5rem;
      color: #64748b;
    }
    .org-page__status.is-error { color: #b91c1c; }
    .org-page__body {
      overflow-y: auto;
      flex: 1;
      min-height: 0;
      background: #f5f6f8;
    }
    .vol-overview {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      padding: 1.15rem 1.5rem 1.5rem;
    }
    .vol-hero-card,
    .vol-stat-card,
    .vol-profile-card,
    .vol-activity-card {
      background: #fff;
      border: 1px solid #e5ebe7;
      border-radius: 14px;
      box-shadow: 0 1px 4px rgba(56, 107, 87, 0.05);
    }
    .vol-hero-card {
      display: flex;
      align-items: center;
      gap: 1rem;
      padding: 1.25rem 1.35rem;
    }
    .vol-hero-avatar {
      width: 64px;
      height: 64px;
      border-radius: 50%;
      background: #e8f5ee;
      color: #166534;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 24px;
      font-weight: 700;
      flex-shrink: 0;
    }
    .vol-hero-copy {
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 0.45rem;
    }
    .vol-hero-name {
      color: #0f172a;
      font-size: 24px;
      font-weight: 700;
      line-height: 1.2;
      word-break: break-word;
    }
    .vol-hero-badges {
      display: flex;
      flex-wrap: wrap;
      gap: 0.45rem;
    }
    .vol-stats-row {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 0.85rem;
    }
    .vol-stat-card {
      padding: 1rem 1.1rem;
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
      min-width: 0;
    }
    .vol-stat-card__label {
      color: #64748b;
      font-size: 13px;
      font-weight: 500;
    }
    .vol-stat-card__value {
      color: #166534;
      font-size: 28px;
      font-weight: 700;
      line-height: 1.15;
    }
    .vol-profile-card,
    .vol-activity-card {
      padding: 1.15rem 1.25rem 1.25rem;
    }
    .vol-section-title {
      margin: 0;
      color: #0f172a;
      font-size: 16px;
      font-weight: 700;
      line-height: 1.3;
    }
    .vol-profile-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 1rem 1.5rem;
      margin-top: 0.95rem;
    }
    .vol-profile-field {
      display: flex;
      flex-direction: column;
      gap: 0.2rem;
      min-width: 0;
    }
    .vol-profile-field__label {
      color: #64748b;
      font-size: 12px;
      font-weight: 500;
    }
    .vol-profile-field__value {
      color: #0f172a;
      font-size: 14px;
      font-weight: 700;
      line-height: 1.4;
      word-break: break-word;
    }
    .vol-activity-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      margin-bottom: 0.85rem;
    }
    .vol-activity-filters {
      display: inline-flex;
      flex-wrap: wrap;
      gap: 0.4rem;
    }
    .vol-activity-filter {
      border: 1px solid #dbe4dc;
      background: #fff;
      color: #64748b;
      border-radius: 999px;
      padding: 0.35rem 0.85rem;
      font: inherit;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .vol-activity-filter:hover {
      color: #166534;
      border-color: #86efac;
      background: #f8faf9;
    }
    .vol-activity-filter.active {
      background: #166534;
      border-color: #166534;
      color: #fff;
    }
    .vol-activity-table-wrap {
      overflow-x: auto;
    }
    .vol-activity-table {
      width: 100%;
      border-collapse: collapse;
      min-width: 560px;
    }
    .vol-activity-table th,
    .vol-activity-table td {
      padding: 0.7rem 0.55rem;
      text-align: left;
      border-bottom: 1px solid #eef2f0;
      font-size: 13px;
      vertical-align: middle;
    }
    .vol-activity-table th {
      color: #64748b;
      font-weight: 600;
      white-space: nowrap;
    }
    .vol-activity-table td {
      color: #0f172a;
      font-weight: 500;
    }
    .vol-activity-empty {
      text-align: center;
      color: #64748b !important;
      font-weight: 500 !important;
      padding: 1.25rem 0.75rem !important;
    }
    .vol-activity-type {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: 999px;
      padding: 0.25rem 0.65rem;
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
    }
    .vol-activity-type--mission {
      background: #dcfce7;
      color: #166534;
    }
    .vol-activity-type--donation {
      background: #ffedd5;
      color: #c2410c;
    }
    .vol-status-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 0.25rem 0.75rem;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.02em;
    }
    .vol-status-badge.top-performer { background: #D1FAE5; color: #065F46; }
    .vol-status-badge.active { background: #DBEAFE; color: #1E40AF; }
    .vol-status-badge.inactive { background: #FEE2E2; color: #991B1B; }
    .vol-level-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 0.25rem 0.75rem;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 700;
      background: #dbeafe;
      color: #1d4ed8;
    }
    @media (max-width: 900px) {
      .vol-stats-row {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      .vol-overview {
        padding: 1rem;
      }
    }
    @media (max-width: 640px) {
      .vol-profile-grid {
        grid-template-columns: 1fr;
      }
      .vol-stats-row {
        grid-template-columns: 1fr;
      }
      .vol-hero-card {
        align-items: flex-start;
      }
    }
    .org-page__footer {
      padding: 1rem 1.5rem;
      border-top: 1px solid #eee;
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
      justify-content: space-between;
      align-items: center;
      flex-shrink: 0;
      background: #fff;
    }
    .vol-page-actions-slot {
      justify-content: flex-end;
      align-items: center;
      gap: 0.65rem;
    }
    .vol-page-actions-slot .page-back {
      margin: 0;
      min-height: 0;
      padding: 0.65rem 1.15rem;
      font-size: 14px;
      line-height: 1.2;
      align-self: center;
    }
    .vol-page-actions-slot .org-page__actions,
    .vol-page-actions-slot .org-action {
      align-items: center;
    }
    .org-page__actions { display: flex; flex-wrap: wrap; gap: 0.65rem; }
    .org-edit-input {
      width: 100%;
      box-sizing: border-box;
      border: 1px solid #d1d5db;
      border-radius: 8px;
      padding: 0.5rem 0.65rem;
      font: inherit;
      font-size: 15px;
      color: #111;
      background: #fff;
    }
    .org-edit-input:focus {
      outline: none;
      border-color: #16a34a;
      box-shadow: 0 0 0 3px rgba(22, 163, 74, 0.15);
    }
    .org-action {
      border-radius: 8px;
      padding: 0.65rem 1.15rem;
      font-weight: 600;
      font-size: 14px;
      cursor: pointer;
      font-family: inherit;
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      text-decoration: none;
    }
    .org-action--save {
      background: #16a34a;
      color: #fff;
      border: none;
      padding: 0.65rem 1.15rem;
    }
    .org-action--save:hover { background: #15803d; color: #fff; }
    .org-action--edit {
      background: #166534;
      color: #fff;
      border: none;
    }
    .org-action--edit:hover { background: #14532d; color: #fff; }
    .org-action--ghost {
      background: #fff;
      color: #334155;
      border: 1px solid #cbd5e1;
    }
    .org-action--ghost:hover { background: #f8fafc; }
    .org-action:disabled { opacity: 0.6; cursor: not-allowed; }
  </style>
</head>
<body class="admin-app" data-volunteer-id="{{ $volunteerId }}">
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
      <a class="nav-item active" href="/admin/dashboard#volunteers"><i class="ti ti-users"></i> Volunteers</a>
      <a class="nav-item" href="/admin/dashboard#campaigns"><i class="ti ti-gift"></i> Campaigns</a>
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
      'pageTitle' => 'Volunteers',
      'titleHref' => '/admin/dashboard#volunteers',
    ])
    <div class="content">
      <section class="org-page" aria-label="Volunteer details">
        <div class="page-back-slot vol-page-actions-slot">
          <a class="page-back" href="/admin/dashboard#volunteers"><i class="bi bi-arrow-left" aria-hidden="true"></i> Back</a>
          <div class="org-page__actions" id="volunteerPageActions"></div>
        </div>
        <div class="org-page__status" id="volunteerPageStatus">Loading volunteer…</div>
        <div class="org-page__body" id="volunteerPageBody" hidden></div>
        <footer class="org-page__footer" id="volunteerPageFooter" hidden></footer>
      </section>
      <script>
        (function () {
          var id = document.body.getAttribute("data-volunteer-id") || "";
          if (!id) return;
          var key = "kalinga-admin:volunteer-detail:" + id;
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
          if (!html.trim() || html.toLowerCase().indexOf("loading volunteer") !== -1) return;
          var body = document.getElementById("volunteerPageBody");
          var status = document.getElementById("volunteerPageStatus");
          var footer = document.getElementById("volunteerPageFooter");
          var actions = document.getElementById("volunteerPageActions");
          if (body) {
            body.innerHTML = html;
            body.hidden = false;
          }
          if (actions && typeof payload.footerHtml === "string" && payload.footerHtml.trim()) {
            actions.innerHTML = payload.footerHtml;
          }
          if (footer) footer.hidden = true;
          if (status) status.hidden = true;
        })();
      </script>
    </div>
  </div>
</div>
@include('partials.admin-logout-modal')
</body>
</html>
