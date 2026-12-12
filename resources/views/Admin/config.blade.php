<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Rules &amp; Rewards - Kalinga Admin</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@tabler/icons-webfont@3.19.0/dist/tabler-icons.min.css">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.1/font/bootstrap-icons.css">
  @vite(['resources/css/app.css', 'resources/js/admin-config.js'])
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
    .tbadge {
      font-size: 11px; color: #15803d; background: var(--color-accent-soft);
      padding: 3px 10px; border-radius: 20px; border: 1px solid #bbf7d0;
    }
    .btn-save-all {
      display: inline-flex; align-items: center; gap: 5px;
      padding: 7px 14px; border-radius: 8px; font-size: 12px; font-weight: 600;
      border: none; background: var(--color-accent); color: #fff; cursor: pointer;
    }
    .btn-save-all:hover { background: #15803d; }
    #configSaveToast { font-size: 11px; color: #15803d; padding: 4px 8px; background: var(--color-accent-soft); border-radius: 6px; }

    .content {
      flex: 1; overflow: hidden; display: flex; flex-direction: column;
      padding: 16px 20px 20px; background: #f8faf9;
    }
    .main-tabs {
      display: flex; gap: 6px; margin-bottom: 14px; flex-shrink: 0;
    }
    .main-tab {
      display: inline-flex; align-items: center; gap: 7px;
      padding: 9px 16px; font-size: 13px; color: var(--color-muted);
      background: #fff; border: 1px solid var(--color-border); border-radius: 8px;
      cursor: pointer; font-family: inherit; transition: all 0.15s;
    }
    .main-tab i { font-size: 16px; }
    .main-tab:hover { color: #374151; border-color: #d1d5db; }
    .main-tab.active {
      color: var(--color-accent); border-color: #86efac;
      background: var(--color-accent-soft); font-weight: 500;
    }
    .tab-panel { display: none; flex: 1; min-height: 0; }
    .tab-panel.active { display: flex; flex-direction: column; }

    .split-layout {
      display: grid; grid-template-columns: 1fr 1fr; gap: 16px;
      flex: 1; min-height: 0;
    }
    .stack-layout {
      display: flex; flex-direction: column; gap: 16px;
      flex: 1; min-height: 0; overflow-y: auto;
    }
    @media (max-width: 960px) {
      .split-layout { grid-template-columns: 1fr; overflow-y: auto; }
      .tab-panel.active { overflow-y: auto; }
    }

    .section-panel {
      background: #fff; border: 1px solid var(--color-border);
      border-radius: 12px; display: flex; flex-direction: column;
      min-height: 0; overflow: hidden;
    }
    .section-head {
      padding: 14px 16px; border-bottom: 1px solid #f3f4f6;
      display: flex; align-items: center; justify-content: space-between;
      flex-shrink: 0;
    }
    .section-title {
      font-size: 13px; font-weight: 600; color: #111;
      display: flex; align-items: center; gap: 8px;
    }
    .section-title i { font-size: 16px; color: var(--color-accent); }
    .section-desc { font-size: 11px; color: var(--color-muted); margin-top: 2px; font-weight: 400; }
    .section-body { padding: 12px 14px 14px; overflow-y: auto; flex: 1; }

    .cfg-row, .mult-row, .level-row, .badge-row {
      display: flex; align-items: center; justify-content: space-between;
      padding: 10px 12px; border: 1px solid #f3f4f6; border-radius: 8px;
      margin-bottom: 6px; background: #fafafa;
    }
    .cfg-row:hover, .level-row:hover, .badge-row:hover { background: #f5f5f5; }
    .cfg-label, .mult-label, .level-name, .badge-name { font-size: 13px; font-weight: 500; }
    .cfg-sub, .mult-sub, .level-sub, .badge-desc { font-size: 11px; color: var(--color-muted); margin-top: 2px; }
    .cfg-right, .mult-right { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }

    .pts-in, .range-in {
      width: 56px; height: 28px; padding: 0 6px;
      border: 1px solid var(--color-border); border-radius: 6px;
      font-size: 12px; text-align: center; outline: none;
    }
    .pts-in:focus, .range-in:focus { border-color: var(--color-accent); }
    .pts-unit, .range-sep { font-size: 11px; color: var(--color-muted); }

    .btn {
      display: inline-flex; align-items: center; gap: 4px;
      padding: 5px 10px; border-radius: 6px; font-size: 12px;
      cursor: pointer; border: 1px solid var(--color-border); background: #fff; color: #444;
    }
    .btn:hover { background: #f9fafb; }
    .btn-g { background: var(--color-accent); color: #fff; border-color: var(--color-accent); }
    .btn-g:hover { background: #15803d; }
    .btn-r { color: #ef4444; border-color: #fecaca; }
    .btn-r:hover { background: #fef2f2; }
    .btn-sm { padding: 4px 8px; font-size: 11px; }

    .btn-edit { color: #2563eb; border-color: #bfdbfe; }
    .btn-edit:hover { background: #eff6ff; }
    .type-desc-in {
      width: 100%; max-width: 220px; height: 28px; padding: 0 8px;
      border: 1px solid var(--color-border); border-radius: 6px;
      font-size: 12px; outline: none; margin-top: 2px;
    }
    .type-desc-in:focus { border-color: var(--color-accent); }
    .cfg-row.is-editing .type-pts-in { display: inline-block; }
    .cfg-row:not(.is-editing) .type-pts-in { display: none; }
    .cfg-row.is-editing .type-pts-display { display: none; }
    .cfg-row:not(.is-editing) .type-pts-display {
      font-size: 12px; font-weight: 600; color: #334155; min-width: 20px; text-align: center;
    }

    .toggle {
      width: 34px; height: 18px; background: #d1d5db; border-radius: 20px;
      cursor: pointer; position: relative; flex-shrink: 0;
    }
    .toggle.on { background: var(--color-accent); }
    .toggle::after {
      content: ''; position: absolute; top: 2px; left: 2px;
      width: 14px; height: 14px; border-radius: 50%; background: #fff; transition: left 0.2s;
    }
    .toggle.on::after { left: 18px; }

    .badge-pill {
      font-size: 10px; font-weight: 500; padding: 3px 8px; border-radius: 20px;
    }
    .bp-blue { background: #eff6ff; color: #1d4ed8; }
    .bp-green { background: var(--color-accent-soft); color: #15803d; }
    .bp-gray { background: #f3f4f6; color: #6b7280; }

    .block-label {
      font-size: 10px; font-weight: 600; color: var(--color-muted);
      text-transform: uppercase; letter-spacing: 0.05em;
      margin: 12px 0 8px;
    }
    .block-label:first-child { margin-top: 0; }
    .block-head {
      display: flex; align-items: center; justify-content: space-between;
      gap: 10px; margin: 0 0 8px;
    }
    .block-head .block-label { margin: 0; }

    .calc-box {
      margin-top: 12px; padding: 12px; background: var(--color-accent-soft);
      border: 1px solid #bbf7d0; border-radius: 8px;
    }
    .calc-box label { font-size: 11px; color: #15803d; display: block; margin-bottom: 8px; }
    .calc-row { display: flex; gap: 8px; margin-bottom: 10px; flex-wrap: wrap; }
    .calc-select {
      flex: 1; min-width: 120px; height: 30px; font-size: 12px;
      border: 1px solid var(--color-border); border-radius: 6px; padding: 0 8px;
    }
    .calc-result-row {
      display: flex; align-items: center; justify-content: space-between;
    }
    .calc-result-row span:last-child { font-size: 18px; font-weight: 600; color: #15803d; }

    .info-hint {
      font-size: 11px; color: var(--color-muted); line-height: 1.45;
      margin-top: 10px; padding-top: 10px; border-top: 1px solid #f3f4f6;
    }
    .info-hint i { color: var(--color-accent); margin-right: 4px; }

    .add-row { display: flex; gap: 6px; margin-top: 8px; flex-wrap: wrap; }
    .add-row input, .add-row select {
      flex: 1; min-width: 100px; height: 30px; padding: 0 10px;
      font-size: 12px; border: 1px solid var(--color-border); border-radius: 6px;
    }

    .level-info { display: flex; align-items: center; gap: 8px; flex: 1; min-width: 0; }
    .level-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
    .level-thumb {
      width: 32px; height: 32px; border-radius: 8px; object-fit: cover;
      flex-shrink: 0; border: 1px solid #e5e7eb; background: #f8fafc;
    }
    .range-row { display: flex; align-items: center; gap: 5px; flex-shrink: 0; }
    .badge-icon {
      width: 30px; height: 30px; border-radius: 8px;
      display: flex; align-items: center; justify-content: center; flex-shrink: 0;
    }
    .badge-info { flex: 1; margin-left: 8px; min-width: 0; }
    .preview-chip {
      font-size: 10px; font-weight: 500; padding: 3px 8px; border-radius: 20px; border: 1px solid;
    }
    .saved-flash { color: var(--color-accent); font-size: 11px; display: none; align-items: center; gap: 4px; }

    .level-modal-overlay {
      position: fixed; inset: 0; background: rgba(15, 36, 25, 0.55);
      display: none; align-items: center; justify-content: center;
      z-index: 4200; padding: 1rem;
    }
    .level-modal-overlay.is-open { display: flex; }
    .level-modal-overlay[hidden] { display: none !important; }
    .level-modal {
      width: min(100%, 440px); background: #fff; border-radius: 14px;
      padding: 1.25rem 1.3rem 1.15rem; box-shadow: 0 18px 48px rgba(15, 23, 42, 0.22);
    }
    .level-modal h2 {
      margin: 0 0 0.25rem; font-size: 1.1rem; color: #111827; font-weight: 700;
    }
    .level-modal__sub {
      margin: 0 0 1rem; font-size: 0.85rem; color: #6b7280; line-height: 1.4;
    }
    .level-modal-field { display: block; margin-bottom: 0.85rem; }
    .level-modal-field > span {
      display: block; font-size: 0.8rem; font-weight: 650; color: #374151; margin-bottom: 0.35rem;
    }
    .level-modal-field input[type="text"],
    .level-modal-field input[type="number"] {
      width: 100%; height: 36px; padding: 0 0.7rem; border: 1px solid #d1d5db;
      border-radius: 8px; font: inherit; font-size: 0.9rem; color: #111827; background: #fff;
      box-sizing: border-box;
    }
    .level-modal-field input:focus {
      outline: none; border-color: var(--color-accent);
      box-shadow: 0 0 0 3px rgba(22, 163, 74, 0.15);
    }
    .level-modal-range {
      display: grid; grid-template-columns: 1fr 1fr; gap: 0.65rem;
    }
    .level-modal-image {
      width: 100%; border: 1.5px dashed #cbd5e1; border-radius: 10px;
      background: #f8fafc; padding: 0.9rem; display: flex; flex-direction: column;
      align-items: center; gap: 0.35rem; cursor: pointer; font: inherit; color: #334155;
    }
    .level-modal-image:hover { background: #f1f5f9; }
    .level-modal-image img {
      width: 64px; height: 64px; border-radius: 10px; object-fit: cover;
      border: 1px solid #e5e7eb;
    }
    .level-modal-image i { font-size: 1.35rem; color: #64748b; }
    .level-modal-image strong { font-size: 0.85rem; }
    .level-modal-image span { font-size: 0.75rem; color: #94a3b8; }
    .level-modal-error {
      margin: 0 0 0.75rem; font-size: 0.82rem; color: #b91c1c; min-height: 1rem;
    }
    .level-modal-actions {
      display: flex; justify-content: flex-end; gap: 0.55rem; flex-wrap: wrap;
    }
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
      <a class="nav-item active" href="/admin/config"><i class="ti ti-adjustments-horizontal" aria-hidden="true"></i> Rules &amp; Rewards</a>
      <a class="nav-item" href="/admin/hotlines"><i class="ti ti-phone" aria-hidden="true"></i> Hotlines</a>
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
      'pageTitle' => 'Rules & Rewards',
      'topbarActions' => '<span id="configSaveToast" hidden><i class="ti ti-check"></i> Saved</span><span class="tbadge">Platform settings</span><button type="button" class="btn-save-all" id="configSaveAllBtn"><i class="ti ti-device-floppy" style="font-size:14px"></i> Save all</button>',
    ])

    <div class="content">
      <div class="main-tabs" role="tablist">
        <button type="button" class="main-tab active" onclick="switchTab('mission',this)">
          <i class="ti ti-target" aria-hidden="true"></i> Mission Setup
        </button>
        <button type="button" class="main-tab" onclick="switchTab('recognition',this)">
          <i class="ti ti-award" aria-hidden="true"></i> Recognition
        </button>
      </div>

      <!-- Mission Setup: types | points & multipliers -->
      <div class="tab-panel active" id="tab-mission">
        <div class="split-layout">
          <section class="section-panel" aria-labelledby="mission-types-heading">
            <div class="section-head">
              <div>
                <div class="section-title" id="mission-types-heading">
                  <i class="ti ti-tag" aria-hidden="true"></i> Mission types
                </div>
                <p class="section-desc">Categories and base point values</p>
              </div>
              <button type="button" class="btn btn-g btn-sm" onclick="showAddType()">
                <i class="ti ti-plus" style="font-size:12px"></i> Add
              </button>
            </div>
            <div class="section-body">
              <div id="type-list">
              <div class="cfg-row" id="mt-General" data-base-pts="5">
                  <div><div class="cfg-label">General</div><div class="cfg-sub">General volunteer missions</div></div>
                  <div class="cfg-right">
                    <span class="type-pts-display">5</span>
                    <input type="number" class="pts-in type-pts-in" value="5" min="0" disabled aria-label="Base points for General" />
                    <span class="pts-unit">pts</span>
                    <span class="badge-pill bp-green status-pill">Active</span>
                    <div class="toggle on" role="switch" aria-checked="true"></div>
                    <button type="button" class="btn btn-edit btn-sm" data-edit-type="General" aria-label="Edit mission type"><i class="ti ti-pencil" style="font-size:12px"></i></button>
                    <button type="button" class="btn btn-r btn-sm" data-remove-type="General"><i class="ti ti-trash" style="font-size:12px"></i></button>
                  </div>
                </div>
                <div class="cfg-row" id="mt-HealthMedical" data-base-pts="10">
                  <div><div class="cfg-label">Health/Medical</div><div class="cfg-sub">Health and medical missions</div></div>
                  <div class="cfg-right">
                    <span class="type-pts-display">10</span>
                    <input type="number" class="pts-in type-pts-in" value="10" min="0" disabled aria-label="Base points for Health / Medical" />
                    <span class="pts-unit">pts</span>
                    <span class="badge-pill bp-green status-pill">Active</span>
                    <div class="toggle on" role="switch" aria-checked="true"></div>
                    <button type="button" class="btn btn-edit btn-sm" data-edit-type="HealthMedical" aria-label="Edit mission type"><i class="ti ti-pencil" style="font-size:12px"></i></button>
                    <button type="button" class="btn btn-r btn-sm" data-remove-type="HealthMedical"><i class="ti ti-trash" style="font-size:12px"></i></button>
                  </div>
                </div>
                <div class="cfg-row" id="mt-Environment" data-base-pts="5">
                  <div><div class="cfg-label">Environment</div><div class="cfg-sub">Environmental programs</div></div>
                  <div class="cfg-right">
                    <span class="type-pts-display">5</span>
                    <input type="number" class="pts-in type-pts-in" value="5" min="0" disabled aria-label="Base points for Environment" />
                    <span class="pts-unit">pts</span>
                    <span class="badge-pill bp-green status-pill">Active</span>
                    <div class="toggle on" role="switch" aria-checked="true"></div>
                    <button type="button" class="btn btn-edit btn-sm" data-edit-type="Environment" aria-label="Edit mission type"><i class="ti ti-pencil" style="font-size:12px"></i></button>
                    <button type="button" class="btn btn-r btn-sm" data-remove-type="Environment"><i class="ti ti-trash" style="font-size:12px"></i></button>
                  </div>
                </div>
                <div class="cfg-row" id="mt-Education" data-base-pts="5">
                  <div><div class="cfg-label">Education</div><div class="cfg-sub">Educational outreach</div></div>
                  <div class="cfg-right">
                    <span class="type-pts-display">5</span>
                    <input type="number" class="pts-in type-pts-in" value="5" min="0" disabled aria-label="Base points for Education" />
                    <span class="pts-unit">pts</span>
                    <span class="badge-pill bp-green status-pill">Active</span>
                    <div class="toggle on" role="switch" aria-checked="true"></div>
                    <button type="button" class="btn btn-edit btn-sm" data-edit-type="Education" aria-label="Edit mission type"><i class="ti ti-pencil" style="font-size:12px"></i></button>
                    <button type="button" class="btn btn-r btn-sm" data-remove-type="Education"><i class="ti ti-trash" style="font-size:12px"></i></button>
                  </div>
                </div>
                <div class="cfg-row" id="mt-DisasterRelief" data-base-pts="10">
                  <div><div class="cfg-label">Disaster Relief</div><div class="cfg-sub">Emergency response</div></div>
                  <div class="cfg-right">
                    <span class="type-pts-display">10</span>
                    <input type="number" class="pts-in type-pts-in" value="10" min="0" disabled aria-label="Base points for Disaster relief" />
                    <span class="pts-unit">pts</span>
                    <span class="badge-pill bp-green status-pill">Active</span>
                    <div class="toggle on" role="switch" aria-checked="true"></div>
                    <button type="button" class="btn btn-edit btn-sm" data-edit-type="DisasterRelief" aria-label="Edit mission type"><i class="ti ti-pencil" style="font-size:12px"></i></button>
                    <button type="button" class="btn btn-r btn-sm" data-remove-type="DisasterRelief"><i class="ti ti-trash" style="font-size:12px"></i></button>
                  </div>
                </div>
                <div id="add-type-form" style="display:none;">
                  <div class="add-row">
                    <input id="nt-name" placeholder="Type name" />
                    <input id="nt-desc" placeholder="Description" />
                    <input id="nt-pts" type="number" placeholder="Pts" style="width:72px;flex:none;" min="1" />
                    <button type="button" class="btn btn-g btn-sm" onclick="addType()">Add</button>
                    <button type="button" class="btn btn-sm" onclick="document.getElementById('add-type-form').style.display='none'">Cancel</button>
                  </div>
                </div>
              </div>
              <p class="info-hint"><i class="ti ti-info-circle"></i> Inactive types are hidden from new missions.</p>
            </div>
          </section>

          <section class="section-panel" id="mission-points-panel" aria-labelledby="points-heading">
            <div class="section-head">
              <div>
                <div class="section-title" id="points-heading">
                  <i class="ti ti-star" aria-hidden="true"></i> Points &amp; multipliers
                </div>
                <p class="section-desc">Duration and volunteer hours</p>
              </div>
              <span id="pts-saved" class="saved-flash"><i class="ti ti-check"></i> Saved</span>
            </div>
            <div class="section-body">
              <div class="block-label">Duration multipliers</div>
              <div class="mult-row">
                <div><div class="mult-label">Short shift</div><div class="mult-sub">1 ? 3 hours</div></div>
                <div class="mult-right"><span class="pts-unit">?</span><input type="number" class="pts-in mult-in" min="1" step="0.5" onchange="flashSaved()" aria-label="Short shift multiplier" /></div>
              </div>
              <div class="mult-row">
                <div><div class="mult-label">Half day</div><div class="mult-sub">4 ? 6 hours</div></div>
                <div class="mult-right"><span class="pts-unit">?</span><input type="number" class="pts-in mult-in" min="1" step="0.5" onchange="flashSaved()" aria-label="Half day multiplier" /></div>
              </div>
              <div class="mult-row">
                <div><div class="mult-label">Full day</div><div class="mult-sub">7+ hours</div></div>
                <div class="mult-right"><span class="pts-unit">?</span><input type="number" class="pts-in mult-in" min="1" step="0.5" onchange="flashSaved()" aria-label="Full day multiplier" /></div>
              </div>

              <div class="calc-box">
                <label>Preview earned points</label>
                <div class="calc-row">
                  <select id="calc-type" class="calc-select" onchange="calcPoints()"></select>
                  <select id="calc-mult" class="calc-select" onchange="calcPoints()"></select>
                </div>
                <div class="calc-result-row">
                  <span>Earned</span>
                  <span id="calc-result">5</span>
                </div>
              </div>
              <p class="info-hint"><i class="ti ti-calculator"></i> Final = base ? duration multiplier</p>
            </div>
          </section>
        </div>
      </div>

      <!-- Recognition: levels are badges -->
      <div class="tab-panel" id="tab-recognition">
        <div class="stack-layout">
          <section class="section-panel" aria-labelledby="recognition-heading">
            <div class="section-head">
              <div>
                <div class="section-title" id="recognition-heading">
                  <i class="ti ti-award" aria-hidden="true"></i> Volunteer levels
                </div>
                <p class="section-desc">Each level is a badge, ranked by total points</p>
              </div>
              <button type="button" class="btn btn-g btn-sm" onclick="showAddLevel()">
                <i class="ti ti-plus" style="font-size:12px"></i> Add
              </button>
            </div>
            <div class="section-body">
              <div id="level-list"></div>
              <p class="info-hint"><i class="ti ti-info-circle"></i> Ranges should not overlap. Reaching a level awards that badge automatically.</p>
            </div>
          </section>
        </div>
      </div>
    </div>
  </div>
</div>

<div
  id="addLevelModal"
  class="level-modal-overlay"
  hidden
  aria-modal="true"
  role="dialog"
  aria-labelledby="addLevelModalTitle"
>
  <div class="level-modal" role="document">
    <h2 id="addLevelModalTitle">Add volunteer level</h2>
    <p class="level-modal__sub">Create a recognition level badge ranked by total points.</p>
    <form id="addLevelForm" novalidate>
      <label class="level-modal-field">
        <span>Level name <abbr title="required">*</abbr></span>
        <input type="text" id="nl-name" name="name" required placeholder="e.g. Champion" autocomplete="off">
      </label>
      <label class="level-modal-field">
        <span>Description</span>
        <input type="text" id="nl-desc" name="description" placeholder="Short description">
      </label>
      <div class="level-modal-range">
        <label class="level-modal-field">
          <span>Min points</span>
          <input type="number" id="nl-min" name="min" min="0" placeholder="0">
        </label>
        <label class="level-modal-field">
          <span>Max points</span>
          <input type="number" id="nl-max" name="max" min="0" placeholder="Optional">
        </label>
      </div>
      <div class="level-modal-field">
        <span>Level image</span>
        <button type="button" class="level-modal-image" id="nlImageDropzone">
          <i class="ti ti-photo-up" aria-hidden="true" id="nlImageIcon"></i>
          <img id="nlImagePreview" alt="" hidden>
          <strong id="nlImageLabel">Upload image</strong>
          <span id="nlImageHint">JPG or PNG, optional</span>
        </button>
        <input type="file" id="nl-image" accept=".jpg,.jpeg,.png,image/jpeg,image/png" hidden>
      </div>
      <p class="level-modal-error" id="nlError" role="alert"></p>
      <div class="level-modal-actions">
        <button type="button" class="btn btn-sm" id="addLevelCancel">Cancel</button>
        <button type="submit" class="btn btn-g btn-sm" id="addLevelSubmit">Add level</button>
      </div>
    </form>
  </div>
</div>

@include('partials.admin-logout-modal')
</body>
</html>
