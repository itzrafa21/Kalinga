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
  @include('partials.admin-detail-actions-styles')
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
      background: #f5f6f8;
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
      position: relative;
      display: flex;
      align-items: flex-start;
      gap: 1rem;
      padding: 1.25rem 1.35rem;
    }
    .vol-hero-card > .vol-status-badge {
      position: absolute;
      top: 1rem;
      right: 1.1rem;
      z-index: 2;
    }
    .vol-hero-avatar {
      position: relative;
      width: 112px;
      height: 112px;
      padding: 0.4rem;
      border-radius: 14px;
      border: 2px solid #16a34a;
      background: #fff;
      color: #166534;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 34px;
      font-weight: 700;
      flex-shrink: 0;
      overflow: hidden;
      box-sizing: border-box;
      line-height: 0;
    }
    button.vol-hero-avatar {
      cursor: pointer;
      font: inherit;
      font-size: 34px;
      font-weight: 700;
      color: #166534;
      padding: 0.4rem;
    }
    button.vol-hero-avatar:hover {
      box-shadow: 0 0 0 2px rgba(22, 101, 52, 0.2);
    }
    .vol-hero-avatar__img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
      border-radius: 10px;
      background: #e8f5ee;
      position: relative;
      z-index: 1;
    }
    .vol-hero-avatar__initials {
      position: absolute;
      inset: 0;
      z-index: 0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      line-height: 1;
      background: #e8f5ee;
      border-radius: 10px;
      margin: 0.4rem;
    }
    .vol-hero-avatar.has-photo .vol-hero-avatar__initials {
      visibility: hidden;
    }
    .vol-hero-copy {
      min-width: 0;
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      padding-right: 7.5rem;
    }
    .vol-hero-name {
      color: #0f172a;
      font-size: 24px;
      font-weight: 700;
      line-height: 1.2;
      word-break: break-word;
    }
    .vol-hero-pills {
      display: flex;
      flex-wrap: wrap;
      gap: 0.45rem;
    }
    .vol-hero-icons {
      display: flex;
      flex-wrap: wrap;
      gap: 0.55rem;
      margin-top: 0.15rem;
    }
    .vol-badge-icon {
      position: relative;
      width: 40px;
      height: 40px;
      border-radius: 50%;
      border: 2px solid #fff;
      box-shadow: 0 0 0 1px #d8e8df, 0 2px 6px rgba(15, 23, 42, 0.08);
      background: #e2e8f0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      overflow: visible;
      cursor: default;
      padding: 0;
      flex-shrink: 0;
    }
    .vol-badge-icon--special {
      box-shadow: 0 0 0 1px #c4b5fd, 0 2px 6px rgba(109, 40, 217, 0.12);
    }
    .vol-badge-icon img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      border-radius: 50%;
      display: block;
    }
    .vol-badge-icon__fallback {
      width: 100%;
      height: 100%;
      border-radius: 50%;
      display: block;
    }
    .vol-badge-tip {
      position: absolute;
      left: 50%;
      top: calc(100% + 10px);
      bottom: auto;
      transform: translateX(-50%);
      width: 220px;
      padding: 0.85rem 0.9rem;
      border-radius: 12px;
      background: #1f2937;
      color: #f8fafc;
      box-shadow: 0 12px 28px rgba(15, 23, 42, 0.28);
      opacity: 0;
      visibility: hidden;
      pointer-events: none;
      transition: opacity 0.15s ease, visibility 0.15s ease;
      z-index: 20;
      text-align: center;
    }
    .vol-badge-tip::after {
      content: "";
      position: absolute;
      bottom: 100%;
      top: auto;
      left: 50%;
      transform: translateX(-50%);
      border: 7px solid transparent;
      border-bottom-color: #1f2937;
      border-top-color: transparent;
    }
    .vol-badge-icon:hover .vol-badge-tip,
    .vol-badge-icon:focus-within .vol-badge-tip {
      opacity: 1;
      visibility: visible;
    }
    .vol-badge-tip__media {
      width: 44px;
      height: 44px;
      border-radius: 50%;
      margin: 0 auto 0.55rem;
      overflow: hidden;
      background: #374151;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .vol-badge-tip__media img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .vol-badge-tip__kind {
      font-size: 11px;
      font-weight: 600;
      color: #cbd5e1;
      margin-bottom: 0.2rem;
    }
    .vol-badge-tip__name {
      font-size: 0.95rem;
      font-weight: 800;
      letter-spacing: 0.02em;
      text-transform: uppercase;
      color: #fff;
      line-height: 1.2;
    }
    .vol-badge-tip__desc {
      margin: 0.35rem 0 0;
      font-size: 12px;
      color: #94a3b8;
      line-height: 1.4;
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
    .vol-tabs {
      display: flex;
      gap: 1.25rem;
      border-bottom: 1px solid #e5ebe7;
      margin: 0.15rem 0 0;
    }
    .vol-tab {
      border: none;
      background: transparent;
      color: #64748b;
      font: inherit;
      font-size: 0.95rem;
      font-weight: 650;
      padding: 0.55rem 0.1rem 0.7rem;
      cursor: pointer;
      border-bottom: 2px solid transparent;
      margin-bottom: -1px;
    }
    .vol-tab:hover { color: #166534; }
    .vol-tab.active {
      color: #166534;
      border-bottom-color: #166534;
    }
    .vol-tab-panel[hidden] { display: none !important; }
    .vol-split {
      display: grid;
      grid-template-columns: minmax(0, 1.7fr) minmax(260px, 0.9fr);
      gap: 1rem;
      align-items: start;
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
      gap: 0.95rem 1.25rem;
      margin-top: 0;
    }
    .vol-profile-field:nth-child(4),
    .vol-profile-field:nth-child(8) {
      grid-column: 1 / -1;
    }
    @media (max-width: 720px) {
      .vol-profile-grid {
        grid-template-columns: 1fr;
      }
      .vol-profile-field:nth-child(4),
      .vol-profile-field:nth-child(8) {
        grid-column: auto;
      }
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
      font-weight: 500;
      line-height: 1.4;
      word-break: break-word;
    }
    .vol-profile-field__value .org-edit-input {
      font-weight: 500;
    }
    .vol-activity-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-end;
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
      background: #fff;
      border: 1px solid #d8e8df;
      border-radius: 12px;
      box-shadow: 0 2px 12px rgba(56, 107, 87, 0.08);
      overflow-x: auto;
    }
    .vol-activity-table {
      width: 100%;
      border-collapse: collapse;
      min-width: 720px;
      font-size: 0.85rem;
    }
    .vol-activity-table th,
    .vol-activity-table td {
      padding: 8px 10px;
      font-size: 0.85rem;
      text-align: left;
      vertical-align: middle;
    }
    .vol-activity-table th.vol-activity-num,
    .vol-activity-table td.vol-activity-num {
      text-align: center;
    }
    .vol-activity-table thead th {
      padding: 12px 14px;
      background: #386b57 !important;
      color: #ffffff !important;
      font-size: 14px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      white-space: nowrap;
      border: none;
      border-bottom: 2px solid #163d30;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12);
    }
    .vol-activity-table thead th:first-child {
      border-radius: 11px 0 0 0;
    }
    .vol-activity-table thead th:last-child {
      border-radius: 0 11px 0 0;
    }
    .vol-activity-table tbody td {
      font-weight: 400;
      color: #374151;
      background: #fff;
      border-bottom: 1px solid #c5d9ce;
      word-break: break-word;
    }
    .vol-activity-table tbody tr:hover td {
      background: #eef6f1;
    }
    .vol-activity-table tbody tr:nth-child(even) td {
      background: #f6faf8;
    }
    .vol-activity-table tbody tr:nth-child(even):hover td {
      background: #e8f3ec;
    }
    .vol-activity-table tbody tr:last-child td:first-child {
      border-radius: 0 0 0 11px;
    }
    .vol-activity-table tbody tr:last-child td:last-child {
      border-radius: 0 0 11px 0;
    }
    .vol-activity-empty {
      text-align: center;
      color: #64748b !important;
      font-weight: 500 !important;
      padding: 1.25rem 0.75rem !important;
      background: #fff !important;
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
    .vol-level-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 0.25rem 0.75rem;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 600;
      background: #dbeafe;
      color: #1d4ed8;
    }
    @media (max-width: 980px) {
      .vol-split {
        grid-template-columns: 1fr;
      }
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
      .vol-stats-row {
        grid-template-columns: 1fr;
      }
      .vol-hero-card {
        align-items: flex-start;
      }
      .vol-hero-copy {
        padding-right: 0;
        padding-top: 0.15rem;
      }
      .vol-badge-tip {
        left: 0;
        transform: none;
        width: 200px;
      }
      .vol-badge-tip::after {
        left: 18px;
        transform: none;
      }
    }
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
      @include('partials.admin-sidebar-campaigns-nav')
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
        <div class="page-back-slot">
          <a class="page-back" href="/admin/dashboard#volunteers"><i class="bi bi-arrow-left" aria-hidden="true"></i> Back</a>
        </div>
        <div class="org-page__status" id="volunteerPageStatus">Loading volunteer…</div>
        <div class="org-page__body" id="volunteerPageBody" hidden></div>
        <footer class="org-page__footer" id="volunteerPageFooter" hidden>
          <p class="org-page__updated" id="volunteerPageUpdated" hidden></p>
          <div class="org-page__actions" id="volunteerPageActions"></div>
        </footer>
      </section>
      <script>
        (function () {
          var id = document.body.getAttribute("data-volunteer-id") || "";
          if (!id) return;
          var key = "kalinga-admin:volunteer-detail-v4:" + id;
          var legacyKeys = [
            "kalinga-admin:volunteer-detail:" + id,
            "kalinga-admin:volunteer-detail-v2:" + id,
            "kalinga-admin:volunteer-detail-v3:" + id,
          ];
          try {
            legacyKeys.forEach(function (legacyKey) {
              localStorage.removeItem(legacyKey);
              sessionStorage.removeItem(legacyKey);
            });
          } catch (e) {}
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
          // Drop stale markup (old layout without hero icons / split overview).
          if (
            html.toLowerCase().indexOf("vol-hero-icons") === -1 ||
            html.toLowerCase().indexOf("vol-profile-card") === -1 ||
            html.toLowerCase().indexOf("vol-section-title") !== -1 ||
            html.toLowerCase().indexOf(">type<") !== -1 ||
            html.toLowerCase().indexOf(">amount<") !== -1 ||
            html.toLowerCase().indexOf(">organization<") === -1 ||
            html.toLowerCase().indexOf(">title<") === -1 ||
            !/<\s*th[^>]*>\s*points\s*<\s*\/\s*th>/i.test(html)
          ) {
            return;
          }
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
          if (footer) footer.hidden = false;
          if (status) status.hidden = true;
        })();
      </script>
    </div>
  </div>
</div>
@include('partials.admin-logout-modal')
</body>
</html>
