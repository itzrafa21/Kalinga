<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Hotlines - Kalinga Admin</title>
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
      flex: 1; overflow: hidden; display: flex; flex-direction: column;
      padding: 16px 20px 20px; background: #f8faf9;
    }
    .section-panel {
      background: #fff; border: 1px solid var(--color-border);
      border-radius: 12px; display: flex; flex-direction: column;
      flex: 1; min-height: 0; overflow: hidden;
    }
    .section-head {
      padding: 16px 20px; border-bottom: 1px solid #e5efe9;
      display: flex; align-items: center; justify-content: space-between;
      gap: 12px; flex-wrap: wrap;
      flex-shrink: 0; background: #fff;
    }
    .section-head-actions {
      display: flex; align-items: center; gap: 10px; flex-wrap: wrap;
    }
    .hotline-filter-input {
      height: 36px; min-width: 220px; padding: 0 12px 0 34px;
      font-size: 13px; border: 1px solid #cbd5e1; border-radius: 10px;
      background: #fff url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' fill='%2394a3b8' viewBox='0 0 16 16'%3E%3Cpath d='M11.742 10.344a6.5 6.5 0 1 0-1.397 1.398h-.001c.03.04.062.078.098.115l3.85 3.85a1 1 0 0 0 1.415-1.414l-3.85-3.85a1.007 1.007 0 0 0-.115-.1zM12 6.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0z'/%3E%3C/svg%3E") no-repeat 12px center;
      color: #0f172a;
    }
    .hotline-filter-input:focus {
      outline: none; border-color: #386b57;
      box-shadow: 0 0 0 3px rgba(56, 107, 87, 0.14);
    }
    .section-title {
      font-size: 18px; font-weight: 700; color: #1e3a2f;
    }
    .section-body { padding: 18px 20px 22px; overflow-y: auto; flex: 1; background: #f8faf9; }

    .hotline-table-wrap {
      background: #fff;
      border: 1px solid #e2eee7;
      border-radius: 12px;
      overflow: hidden;
    }
    .hotline-table {
      width: 100%;
      border-collapse: collapse;
      background: #fff;
    }
    .hotline-table thead th {
      text-align: left;
      font-size: 12px;
      font-weight: 700;
      color: #64748b;
      letter-spacing: 0.02em;
      padding: 12px 14px;
      border-bottom: 1px solid #e2eee7;
      background: #f8fbf9;
      white-space: nowrap;
    }
    .hotline-table thead th:last-child { text-align: right; }
    .hotline-row > td {
      padding: 14px;
      border-bottom: 1px solid #eef2f0;
      vertical-align: middle;
      font-size: 13px;
      color: #334155;
    }
    .hotline-row:hover > td { background: #f8fbf9; }
    .hotline-row.is-expanded > td { background: #f3faf6; border-bottom-color: transparent; }
    .hotline-row.is-editing-cat > td { background: #f0fdf4; }
    .hotline-agency {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      min-width: 220px;
    }
    .hotline-expand-btn {
      width: 28px; height: 28px; flex-shrink: 0;
      display: inline-flex; align-items: center; justify-content: center;
      border: 1px solid #d8e8df; border-radius: 8px;
      background: #fff; color: #386b57; cursor: pointer;
      margin-top: 1px;
    }
    .hotline-expand-btn:hover { background: #eff8f3; }
    .hotline-expand-btn i {
      font-size: 16px;
      transition: transform 0.15s ease;
    }
    .hotline-row.is-expanded .hotline-expand-btn i { transform: rotate(90deg); }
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
      display: flex; flex-wrap: wrap; gap: 6px; align-items: center;
    }
    .hotline-controls .cfg-right { justify-content: flex-end; }
    .hotline-detail-row > td {
      padding: 0 14px 16px;
      border-bottom: 1px solid #eef2f0;
      background: #f8fbf9;
    }
    .hotline-detail {
      border: 1px solid #d8e8df;
      border-radius: 10px;
      background: #fff;
      overflow: hidden;
    }
    .cat-name-in, .cat-location-in {
      width: 100%; max-width: 420px; height: 34px; padding: 0 10px;
      font-size: 13px; border: 1px solid #cbd5e1; border-radius: 8px;
      margin-bottom: 6px; background: #fff;
    }

    .numbers-block { padding: 14px 16px 16px; background: #fff; }
    .numbers-head {
      display: flex; align-items: center; justify-content: space-between;
      margin-bottom: 10px; gap: 8px;
    }
    .numbers-title {
      font-size: 11px; font-weight: 700; color: #386b57;
      text-transform: uppercase; letter-spacing: 0.05em;
    }
    .numbers-list { display: flex; flex-direction: column; gap: 8px; }
    .numbers-empty {
      font-size: 12px; color: var(--color-muted);
      padding: 8px 0; font-style: italic;
    }

    .number-row {
      display: flex; align-items: center; justify-content: space-between;
      gap: 10px; padding: 10px 12px;
      background: #f8fbf9; border: 1px solid #e2eee7; border-radius: 10px;
      transition: border-color 0.15s ease, background 0.15s ease;
    }
    .number-row:hover { border-color: #9fd0b6; background: #f2f9f5; }
    .number-main { flex: 1; min-width: 0; }
    .number-label {
      display: block; font-size: 12px; font-weight: 600; color: #334155;
      margin-bottom: 2px;
    }
    .number-contacts {
      display: flex; flex-direction: column; gap: 2px;
    }
    a.number-value {
      font-size: 14px; font-weight: 700; color: #166534;
      text-decoration: none;
      display: inline-block;
    }
    a.number-value:hover { text-decoration: underline; color: #14532d; }
    .number-missing { font-size: 12px; font-weight: 500; color: var(--color-muted); }
    .num-label-in, .num-value-in {
      display: block; width: 100%; max-width: 280px;
      height: 32px; padding: 0 10px; margin-bottom: 6px;
      font-size: 12px; border: 1px solid #cbd5e1; border-radius: 8px;
      background: #fff;
    }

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

    .add-category-form-wrap { margin-bottom: 18px; }
    .add-category-panel {
      padding: 18px; background: #ffffff;
      border: 1px solid #b7d8c6; border-radius: 14px;
      box-shadow: 0 4px 16px rgba(56, 107, 87, 0.08);
      display: flex; flex-direction: column; gap: 12px;
    }
    .add-category-panel .add-row {
      display: flex; gap: 10px; flex-wrap: wrap;
      padding: 0; background: transparent; border: none; border-radius: 0;
    }
    .add-row, .add-category-form-wrap .add-row {
      display: flex; gap: 8px; flex-wrap: wrap;
      padding: 12px; background: #f8fbf9;
      border: 1px dashed #b7d8c6; border-radius: 10px;
    }
    .add-row input {
      flex: 1; min-width: 160px; height: 36px; padding: 0 12px;
      font-size: 13px; border: 1px solid #cbd5e1; border-radius: 8px;
      background: #fff;
    }
    .add-row input:focus {
      outline: none; border-color: #386b57;
      box-shadow: 0 0 0 3px rgba(56, 107, 87, 0.14);
    }
    .add-category-actions {
      display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end;
      padding-top: 6px; border-top: 1px solid #eef2f0;
    }
    .add-category-panel .hotline-map-block {
      padding: 0; border-bottom: none;
    }
    .add-number-form { margin-top: 10px; }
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
      padding: 0 16px 14px;
      border-bottom: 1px solid #e2eee7;
      background: #fff;
    }
    .hotline-detail > .hotline-map-block {
      padding: 12px 16px 14px;
    }
    @media (max-width: 900px) {
      .hotline-table-wrap { overflow-x: auto; }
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
      <a class="nav-item" href="/admin/dashboard#campaigns"><i class="ti ti-gift" aria-hidden="true"></i> Campaigns</a>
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
      <section class="section-panel" aria-labelledby="hotlines-heading">
        <div class="section-head">
          <div>
            <div class="section-title" id="hotlines-heading">Emergency Hotlines</div>
          </div>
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
        <div class="section-body">
          <div id="add-category-form" class="add-category-form-wrap" hidden>
            <div class="add-category-panel">
              <div class="add-row">
                <input id="nc-name" type="text" placeholder="Organization name (e.g. NDRRMC)" aria-label="Organization name" />
                <input id="nc-label" type="text" placeholder="Type / contact label (e.g. Hospital)" aria-label="Contact label" />
              </div>
              <div class="add-row">
                <input id="nc-phone" type="text" placeholder="Phone number" aria-label="Phone number" />
              </div>
              <div class="hotline-map-block">
                <div class="hotline-map-title"><i class="ti ti-map-pin" aria-hidden="true"></i> Pin location</div>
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
              <div class="add-category-actions">
                <button type="button" class="btn btn-g btn-sm" id="categoryAddConfirmBtn">Add emergency hotline</button>
                <button type="button" class="btn btn-sm" id="categoryAddCancelBtn">Cancel</button>
              </div>
            </div>
          </div>
          <div id="hotline-empty" class="hotline-empty" hidden>
            No organizations yet. Add one with a phone number and map pin.
          </div>
          <div class="hotline-table-wrap">
            <table class="hotline-table">
              <thead>
                <tr>
                  <th>Agency</th>
                  <th>Type</th>
                  <th>Number</th>
                  <th>Status</th>
                  <th>Controls</th>
                </tr>
              </thead>
              <tbody id="hotline-categories"></tbody>
            </table>
          </div>
          <p class="info-hint">
            Each row can expand to show more contact numbers.
          </p>
        </div>
      </section>
    </div>
  </div>
</div>
@include('partials.admin-logout-modal')
</body>
</html>
