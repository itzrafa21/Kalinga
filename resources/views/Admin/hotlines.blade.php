<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Hotlines - Kalinga Admin</title>
  <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.2/dist/css/bootstrap.min.css" rel="stylesheet">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@tabler/icons-webfont@3.19.0/dist/tabler-icons.min.css">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.1/font/bootstrap-icons.css">
  @vite(['resources/css/app.css', 'resources/js/admin-hotlines.js'])
  @include('partials.admin-topbar-styles')
  <style>
    :root {
      --font-sans: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      --color-text-primary: #111827;
      --color-border: #e5e7eb;
      --color-muted: #6b7280;
      --color-accent: #16a34a;
      --color-accent-soft: #f0fdf4;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: var(--font-sans);
      font-size: 14px;
      background: #f8faf9;
      color: var(--color-text-primary);
      height: 100vh;
      overflow: hidden;
    }
    .shell { display: flex; height: 100vh; overflow: hidden; }
    .sidebar {
      width: 210px; min-width: 210px; background: #fff;
      border-right: 1px solid var(--color-border);
      display: flex; flex-direction: column;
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
    .sb-user { font-size: 11px; color: #b0b0b0; margin-bottom: 8px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .logout-btn {
      display: flex; align-items: center; gap: 6px; font-size: 12px;
      color: #ef4444; cursor: pointer; background: none; border: none; font-family: inherit;
    }
    .main { flex: 1; display: flex; flex-direction: column; overflow: hidden; background: #fff; }
    .saved-flash {
      display: none; align-items: center; gap: 4px;
      color: var(--color-accent); font-size: 12px; font-weight: 500;
    }
    .saved-flash:not([hidden]) { display: inline-flex; }

    .content {
      flex: 1; overflow: auto; display: flex; flex-direction: column;
      padding: 16px 20px 20px; background: #f8faf9;
    }
    .admin-card {
      border: none;
      border-radius: 0;
      box-shadow: none;
      margin-bottom: 14px;
      background: transparent;
    }
    .admin-card .card-header {
      background: transparent;
      border-bottom: none;
      font-size: 14px;
      font-weight: 600;
      padding: 0 0 1rem;
    }
    .admin-card > .card-body {
      padding: 0;
      background: transparent;
    }
    .section-head-actions {
      display: flex; align-items: center; gap: 10px; flex-wrap: wrap;
      margin-left: auto;
    }
    .hotline-filter-input {
      height: 36px; width: 340px; min-width: 280px; max-width: 100%;
      padding: 0 12px 0 34px;
      font-size: 13px; border: 1px solid #e5e7eb; border-radius: 8px;
      background: #fff url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' fill='%2394a3b8' viewBox='0 0 16 16'%3E%3Cpath d='M11.742 10.344a6.5 6.5 0 1 0-1.397 1.398h-.001c.03.04.062.078.098.115l3.85 3.85a1 1 0 0 0 1.415-1.414l-3.85-3.85a1.007 1.007 0 0 0-.115-.1zM12 6.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0z'/%3E%3C/svg%3E") no-repeat 12px center;
      color: #0f172a;
    }
    .hotline-filter-input:focus {
      outline: none; border-color: #386b57;
      box-shadow: 0 0 0 3px rgba(56, 107, 87, 0.14);
    }
    .table-responsive { border-radius: 10px; overflow: hidden; }
    .hotline-table thead th.th-status,
    .hotline-table thead th.th-controls { text-align: center; }
    .hotline-table tbody td { vertical-align: middle; }
    .hotline-table tbody td.td-status,
    .hotline-table tbody td.hotline-controls { text-align: center; }
    .hotline-agency {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      min-width: 220px;
    }
    .hotline-agency-text { min-width: 0; flex: 1; }
    .category-name {
      font-size: 14px; font-weight: 700; color: #163d30;
      margin: 0 0 2px; line-height: 1.35;
    }
    .category-location {
      font-size: 12px; color: #64748b;
      margin: 0; line-height: 1.4;
    }
    .hotline-type {
      font-size: 13px; font-weight: 500; color: #475569;
      white-space: nowrap;
    }
    .hotline-number-cell .number-value {
      font-size: 13px; font-weight: 700; color: #166534;
      text-decoration: none;
    }
    .hotline-number-cell .number-value:hover { text-decoration: underline; }
    .hotline-number-cell .number-missing {
      font-size: 12px; font-weight: 500; color: var(--color-muted);
    }
    .hotline-status {
      display: flex; flex-wrap: wrap; gap: 6px; align-items: center; justify-content: center;
    }
    .hotline-controls .cfg-right { justify-content: center; }
    a.number-value {
      font-size: 14px; font-weight: 700; color: #166534;
      text-decoration: none;
      display: inline-block;
    }
    a.number-value:hover { text-decoration: underline; color: #14532d; }
    .number-missing { font-size: 12px; font-weight: 500; color: var(--color-muted); }

    .cfg-right {
      display: flex; align-items: center; gap: 8px;
      flex-shrink: 0; flex-wrap: wrap; justify-content: flex-end;
    }

    .badge-pill {
      font-size: 11px; font-weight: 600; padding: 3px 9px; border-radius: 999px;
    }
    .bp-green { background: #dcfce7; color: #166534; }
    .bp-gray { background: #f1f5f9; color: #64748b; }

    .toggle {
      width: 36px; height: 20px; background: #cbd5e1; border-radius: 20px;
      cursor: pointer; position: relative; flex-shrink: 0;
    }
    .toggle.on { background: #386b57; }
    .toggle::after {
      content: ''; position: absolute; top: 2px; left: 2px;
      width: 16px; height: 16px; border-radius: 50%; background: #fff; transition: left 0.2s;
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.15);
    }
    .toggle.on::after { left: 18px; }

    .btn {
      display: inline-flex; align-items: center; gap: 5px;
      padding: 7px 12px; border-radius: 8px; font-size: 12px; font-weight: 600;
      cursor: pointer; border: 1px solid #cbd5e1; background: #fff; color: #334155;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    .btn:hover { background: #f8fafc; }
    .btn-g { background: #275735; color: #fff; border-color: #275735; }
    .btn-g:hover { background: #1e4529; border-color: #1e4529; }
    .btn-r { color: #dc2626; border-color: #fecaca; background: #fff; }
    .btn-r:hover { background: #fef2f2; }
    .btn-sm { padding: 5px 10px; font-size: 12px; }
    .btn-edit { color: #2563eb; border-color: #bfdbfe; background: #fff; }
    .btn-edit:hover { background: #eff6ff; }

    .hotline-modal-overlay {
      position: fixed; inset: 0; background: rgba(15, 36, 25, 0.55);
      display: none; align-items: center; justify-content: center;
      z-index: 4200; padding: 1rem;
    }
    .hotline-modal-overlay.is-open { display: flex; }
    .hotline-modal-overlay[hidden] { display: none !important; }
    .hotline-modal {
      width: min(100%, 640px); max-height: min(92vh, 820px);
      background: #fff; border-radius: 16px;
      padding: 1.25rem 1.3rem 1.15rem; box-shadow: 0 18px 48px rgba(15, 23, 42, 0.22);
      display: flex; flex-direction: column; overflow: hidden;
    }
    .hotline-modal__header {
      display: flex; align-items: flex-start; justify-content: space-between; gap: 0.75rem;
      margin-bottom: 0.15rem; flex-shrink: 0;
    }
    .hotline-modal h2 {
      margin: 0; font-size: 1.2rem; color: #0f172a;
      font-weight: 700; letter-spacing: -0.02em;
    }
    .hotline-modal__close {
      width: 32px; height: 32px; border: none; border-radius: 50%;
      background: #f3f4f6; color: #6b7280; font-size: 1.15rem; line-height: 1;
      cursor: pointer; flex-shrink: 0;
      display: inline-flex; align-items: center; justify-content: center;
    }
    .hotline-modal__close:hover { background: #e5e7eb; color: #111827; }
    .hotline-modal__sub {
      margin: 0.2rem 0 1rem; font-size: 0.875rem; font-weight: 500;
      color: #64748b; line-height: 1.45; flex-shrink: 0;
    }
    #addHotlineForm {
      display: flex; flex-direction: column; flex: 1; min-height: 0; overflow: hidden;
    }
    .hotline-modal__body {
      overflow-y: auto; flex: 1; min-height: 0; padding-right: 0.35rem;
      overscroll-behavior: contain; -webkit-overflow-scrolling: touch;
    }
    .hotline-modal-field { display: block; margin-bottom: 0.9rem; }
    .hotline-modal-field > .hotline-modal-label {
      display: block; font-size: 0.8125rem; font-weight: 700;
      color: #334155; margin-bottom: 0.35rem;
    }
    .hotline-modal-field .req { color: #dc2626; }
    .hotline-modal-field input[type="text"] {
      width: 100%; height: 42px; padding: 0 0.75rem; border: 1px solid #d1d5db;
      border-radius: 10px; font: inherit; font-size: 0.9rem; color: #111827; background: #fff;
      box-sizing: border-box;
    }
    .hotline-modal-field input:focus {
      outline: none; border-color: #166534;
      box-shadow: 0 0 0 3px rgba(22, 101, 52, 0.15);
    }
    .hotline-contacts-block { margin-bottom: 0.9rem; }
    .hotline-contacts-head {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      margin-bottom: 0.45rem;
    }
    .hotline-contacts-head .hotline-modal-label { margin: 0; }
    .hotline-contacts-list { display: flex; flex-direction: column; gap: 8px; }
    .hotline-contact-row {
      display: grid; grid-template-columns: 1fr 1.2fr auto; gap: 8px; align-items: center;
    }
    .hotline-contact-row input {
      width: 100%; height: 40px; padding: 0 0.75rem; border: 1px solid #d1d5db;
      border-radius: 10px; font: inherit; font-size: 0.9rem; color: #111827; background: #fff;
      box-sizing: border-box;
    }
    .hotline-contact-row input:focus {
      outline: none; border-color: #166534;
      box-shadow: 0 0 0 3px rgba(22, 101, 52, 0.15);
    }
    .hotline-contact-remove {
      width: 40px; height: 40px; border: 1px solid #fecaca; border-radius: 10px;
      background: #fff; color: #dc2626; cursor: pointer;
      display: inline-flex; align-items: center; justify-content: center;
    }
    .hotline-contact-remove:hover { background: #fef2f2; }
    .hotline-contact-remove:disabled {
      opacity: 0.35; cursor: not-allowed; background: #f8fafc; border-color: #e2e8f0; color: #94a3b8;
    }
    @media (max-width: 560px) {
      .hotline-contact-row { grid-template-columns: 1fr auto; }
      .hotline-contact-row input[data-contact-label] { grid-column: 1 / -1; }
    }
    .hotline-number-list {
      display: flex; flex-direction: column; gap: 4px;
    }
    .hotline-number-item {
      display: flex; flex-direction: column; gap: 1px; min-width: 0;
    }
    .hotline-number-item .number-label {
      font-size: 11px; font-weight: 600; color: #64748b; line-height: 1.2;
    }
    .hotline-modal .hotline-map-block {
      padding: 0; border-bottom: none; margin-bottom: 0.5rem;
    }
    .hotline-modal .hotline-map {
      height: 220px;
    }
    .hotline-modal-error {
      margin: 0 0 0.75rem; font-size: 0.82rem; color: #b91c1c; min-height: 1rem;
    }
    .hotline-modal-actions {
      display: flex; justify-content: flex-end; gap: 0.55rem; flex-wrap: wrap;
      padding-top: 0.75rem; margin-top: 0.15rem; flex-shrink: 0;
      border-top: 1px solid #f3f4f6;
    }
    .hotline-modal-actions .btn-cancel-hotline {
      border: 1px solid #d1d5db; background: #fff; color: #374151;
      border-radius: 10px; height: 40px; padding: 0 1rem; font: inherit; font-weight: 600;
      cursor: pointer;
    }
    .hotline-modal-actions .btn-cancel-hotline:hover { background: #f9fafb; }
    .hotline-modal-actions .btn-add-hotline {
      border: none; background: #166534; color: #fff;
      border-radius: 10px; height: 40px; padding: 0 1.1rem; font: inherit; font-weight: 700;
      cursor: pointer;
    }
    .hotline-modal-actions .btn-add-hotline:hover { background: #14532d; }
    .hotline-empty {
      text-align: center; padding: 3rem 1.5rem; color: #64748b; font-size: 14px;
      background: #fff; border: 1px dashed #cbd5e1; border-radius: 14px;
    }
    .info-hint {
      font-size: 12px; color: #64748b; line-height: 1.5;
      margin-top: 18px; padding-top: 12px; border-top: 1px solid #e2eee7;
    }
    .info-hint i { color: #386b57; margin-right: 4px; }

    .hotline-map-block {
      padding: 0;
      border-bottom: none;
      background: transparent;
    }
    @media (max-width: 900px) {
      .hotline-table { min-width: 760px; }
    }
    .hotline-map-title {
      font-size: 11px; font-weight: 700; color: #386b57;
      text-transform: uppercase; letter-spacing: 0.05em;
      margin: 12px 0 8px;
      display: flex; align-items: center; gap: 6px;
    }
    .hotline-map-title i { font-size: 14px; color: #386b57; }
    .map-search-wrap { position: relative; margin-bottom: 8px; }
    .hotline-map-search {
      width: 100%; height: 36px; padding: 0 12px 0 34px;
      font-size: 13px; border: 1px solid #cbd5e1; border-radius: 8px;
      background: #fff url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' fill='%2394a3b8' viewBox='0 0 16 16'%3E%3Cpath d='M11.742 10.344a6.5 6.5 0 1 0-1.397 1.398h-.001c.03.04.062.078.098.115l3.85 3.85a1 1 0 0 0 1.415-1.414l-3.85-3.85a1.007 1.007 0 0 0-.115-.1zM12 6.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0z'/%3E%3C/svg%3E") no-repeat 12px center;
    }
    .hotline-map-suggestions {
      position: absolute; z-index: 40; left: 0; right: 0;
      background: #fff; border: 1px solid #e2e8f0; border-radius: 8px;
      box-shadow: 0 10px 24px rgba(15, 36, 25, 0.12);
      display: none; margin-top: 4px; max-height: 220px; overflow-y: auto;
      list-style: none; padding: 4px 0;
    }
    .map-location-suggestion { padding: 8px 12px; cursor: pointer; }
    .map-location-suggestion-title { font-weight: 600; color: #1e293b; font-size: 12px; }
    .map-location-suggestion-meta { margin-top: 2px; font-size: 11px; color: #64748b; }
    .map-location-suggestion:hover { background: #f0fdf4; }
    .map-location-suggestion--empty { cursor: default; color: #64748b; }
    .map-location-suggestion--empty:hover { background: transparent; }
    .map-wrap { position: relative; width: 100%; }
    .hotline-map {
      height: 195px; width: 100%;
      border-radius: 10px; border: 1px solid #d8e8df; overflow: hidden;
    }
    .map-pin-hint {
      position: absolute; top: 10px; left: 10px; z-index: 2;
      pointer-events: none; display: inline-flex; align-items: center; gap: 6px;
      padding: 6px 12px; border-radius: 999px; font-size: 11px; font-weight: 500;
      color: #1e3a2f; background: rgba(255, 255, 255, 0.96);
      border: 1px solid rgba(30, 58, 47, 0.12);
      box-shadow: 0 2px 10px rgba(15, 23, 42, 0.12);
    }
    .mapboxgl-canvas { outline: none; }
  </style>
</head>
<body class="admin-app">
<div class="shell">
  <aside class="sidebar">
    <div class="sb-header">
      <div class="sb-brand">
        @include('partials.sidebar-logo-mark')
      </div>
    </div>
    <nav class="sb-nav">
      <div class="sb-section">Main</div>
      <a class="nav-item" href="/admin/dashboard"><i class="ti ti-layout-dashboard" aria-hidden="true"></i> Dashboard</a>
      <a class="nav-item" href="/admin/dashboard#organizations"><i class="ti ti-building" aria-hidden="true"></i> Organizations</a>
      <a class="nav-item" href="/admin/dashboard#missions"><i class="ti ti-target" aria-hidden="true"></i> Missions</a>
      <a class="nav-item" href="/admin/dashboard#volunteers"><i class="ti ti-users" aria-hidden="true"></i> Volunteers</a>
      @include('partials.admin-sidebar-campaigns-nav')
      <div class="sb-section">Admin</div>
      <a class="nav-item" href="/admin/config"><i class="ti ti-adjustments-horizontal" aria-hidden="true"></i> Rules &amp; Rewards</a>
      <a class="nav-item active" href="/admin/hotlines"><i class="ti ti-phone" aria-hidden="true"></i> Hotlines</a>
      <a class="nav-item" href="/admin/reports"><i class="ti ti-flag" aria-hidden="true"></i> Report Management</a>
    </nav>
    <div class="sb-footer">
      <div class="sb-user" id="adminEmailSidebar"></div>
      <button type="button" class="logout-btn" id="adminLogoutBtn">
        <i class="ti ti-logout" aria-hidden="true"></i> Logout
      </button>
    </div>
  </aside>

  <div class="main">
    @include('partials.admin-topbar', [
      'pageTitle' => 'Emergency Hotlines',
      'topbarActions' => '<span id="hotlinesSaveToast" class="saved-flash" hidden><i class="ti ti-check" aria-hidden="true"></i> Saved to Firestore</span>',
    ])

    <div class="content">
      <div class="card admin-card">
        <div class="card-header d-flex justify-content-end align-items-center">
          <div class="section-head-actions">
            <input
              type="search"
              id="hotlineSearchInput"
              class="hotline-filter-input"
              placeholder="Search agency, location, number."
              aria-label="Search emergency hotlines"
            />
            <button type="button" class="btn btn-g" id="categoryAddBtn">
              <i class="ti ti-plus" style="font-size:14px"></i> Add emergency hotline
            </button>
          </div>
        </div>
        <div class="card-body">
          <div id="hotline-empty" class="hotline-empty" hidden>
            No agencies yet. Add one with contact numbers and a map pin.
          </div>
          <div class="table-responsive hotline-table-wrap">
            <table class="table table-hover hotline-table">
              <thead>
                <tr>
                  <th>Agency</th>
                  <th>Type</th>
                  <th>Contact numbers</th>
                  <th class="th-status">Status</th>
                  <th class="th-controls">Controls</th>
                </tr>
              </thead>
              <tbody id="hotline-categories"></tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  </div>
</div>
<div
  id="addHotlineModal"
  class="hotline-modal-overlay"
  hidden
  aria-modal="true"
  role="dialog"
  aria-labelledby="addHotlineModalTitle"
>
  <div class="hotline-modal" role="document">
    <div class="hotline-modal__header">
      <h2 id="addHotlineModalTitle">Add emergency hotline</h2>
      <button type="button" class="hotline-modal__close" id="addHotlineCloseX" aria-label="Close">&times;</button>
    </div>
    <p class="hotline-modal__sub" id="addHotlineModalSub">Add an agency with contact numbers and a map pin.</p>
    <form id="addHotlineForm" novalidate>
      <div class="hotline-modal__body">
        <input type="hidden" id="nc-edit-key" value="">
        <label class="hotline-modal-field">
          <span class="hotline-modal-label">Agency name <span class="req">*</span></span>
          <input id="nc-name" type="text" placeholder="e.g. NDRRMC" autocomplete="off" required>
        </label>
        <div class="hotline-contacts-block">
          <div class="hotline-contacts-head">
            <span class="hotline-modal-label">Contact numbers <span class="req">*</span></span>
            <button type="button" class="btn btn-g btn-sm" id="ncAddContactBtn">
              <i class="ti ti-plus" style="font-size:12px" aria-hidden="true"></i> Add number
            </button>
          </div>
          <div id="nc-contacts-list" class="hotline-contacts-list" aria-label="Contact numbers"></div>
        </div>
        <div class="hotline-map-block">
          <div class="hotline-map-title"><i class="ti ti-map-pin" aria-hidden="true"></i> Pin location <span class="req">*</span></div>
          <div class="map-search-wrap">
            <input
              type="text"
              id="nc-search"
              class="hotline-map-search"
              placeholder="Search place, barangay, landmark…"
              autocomplete="off"
              aria-label="Search hotline location"
            />
            <ul id="nc-suggestions" class="hotline-map-suggestions" role="listbox" aria-label="Location suggestions"></ul>
          </div>
          <input type="hidden" id="nc-location" value="" />
          <input type="hidden" id="nc-lat" value="" />
          <input type="hidden" id="nc-lng" value="" />
          <div class="map-wrap">
            <div id="nc-map" class="hotline-map" aria-label="New hotline location map"></div>
          </div>
        </div>
        <p class="hotline-modal-error" id="addHotlineError" role="alert"></p>
      </div>
      <div class="hotline-modal-actions">
        <button type="button" class="btn-cancel-hotline" id="categoryAddCancelBtn">Cancel</button>
        <button type="submit" class="btn-add-hotline" id="categoryAddConfirmBtn">Add emergency hotline</button>
      </div>
    </form>
  </div>
</div>

@include('partials.admin-logout-modal')
</body>
</html>
