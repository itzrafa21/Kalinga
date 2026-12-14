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
      --font-sans: "Segoe UI", system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif;
      --color-text-primary: #0f172a;
      --color-text-secondary: #334155;
      --color-border: #e5e7eb;
      --color-muted: #64748b;
      --color-accent: #166534;
      --color-accent-hover: #14532d;
      --color-accent-soft: #dcfce7;
      --color-accent-border: #86efac;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: var(--font-sans);
      font-size: 14px;
      line-height: 1.45;
      -webkit-font-smoothing: antialiased;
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
    #configSaveToast {
      font-size: 12px; font-weight: 600; color: var(--color-accent); padding: 5px 10px;
      background: var(--color-accent-soft); border-radius: 6px;
      border: 1px solid var(--color-accent-border);
      display: inline-flex; align-items: center; gap: 4px;
    }

    .content {
      flex: 1; overflow: hidden; display: flex; flex-direction: column;
      padding: 16px 20px 20px; background: #f5f6f8;
    }
    .content-toolbar {
      display: flex; align-items: center; justify-content: space-between;
      gap: 12px; margin-bottom: 14px; flex-shrink: 0; flex-wrap: wrap;
    }
    .main-tabs {
      display: flex; gap: 6px; flex-wrap: wrap;
    }
    .content-toolbar-actions {
      display: flex; align-items: center; gap: 8px; margin-left: auto;
    }
    .main-tab {
      display: inline-flex; align-items: center; gap: 7px;
      padding: 9px 16px; font-size: 13px; font-weight: 600;
      color: var(--color-muted);
      background: #fff; border: 1px solid var(--color-border); border-radius: 8px;
      cursor: pointer; font-family: inherit; transition: all 0.15s;
    }
    .main-tab i { font-size: 16px; }
    .main-tab:hover { color: var(--color-text-secondary); border-color: #d1d5db; }
    .main-tab.active {
      color: var(--color-accent); border-color: var(--color-accent-border);
      background: var(--color-accent-soft); font-weight: 700;
    }
    .tab-panel { display: none; flex: 1; min-height: 0; }
    .tab-panel.active { display: flex; flex-direction: column; }

    .split-layout {
      display: grid; grid-template-columns: 1fr 1fr; gap: 16px;
      flex: 1; min-height: 0;
    }
    .recognition-toolbar {
      display: flex; justify-content: flex-end; margin-bottom: 12px; flex-shrink: 0;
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
      font-size: 15px; font-weight: 700; color: var(--color-text-primary);
      letter-spacing: -0.01em;
      display: flex; align-items: center; gap: 8px;
    }
    .section-title i { font-size: 17px; color: var(--color-accent); }
    .section-desc {
      font-size: 12px; color: var(--color-muted); margin-top: 3px;
      font-weight: 500; line-height: 1.35;
    }
    .section-body { padding: 12px 14px 14px; overflow-y: auto; flex: 1; }

    .cfg-row, .mult-row, .level-row, .badge-row {
      display: flex; align-items: center; justify-content: space-between;
      padding: 11px 12px; border: 1px solid #f3f4f6; border-radius: 8px;
      margin-bottom: 6px; background: #fafafa;
    }
    .cfg-row:hover, .level-row:hover, .badge-row:hover { background: #f5f5f5; }
    .cfg-label, .mult-label, .level-name, .badge-name {
      font-size: 13.5px; font-weight: 600; color: var(--color-text-primary);
      letter-spacing: -0.01em;
    }
    .cfg-sub, .mult-sub, .level-sub, .badge-desc {
      font-size: 12px; color: var(--color-muted); margin-top: 2px;
      font-weight: 400; line-height: 1.35;
    }
    .cfg-right, .mult-right { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }

    .pts-in, .range-in {
      width: 56px; height: 28px; padding: 0 6px;
      border: 1px solid var(--color-border); border-radius: 6px;
      font-size: 13px; font-weight: 600; font-family: inherit;
      color: var(--color-text-secondary); text-align: center; outline: none;
      background: #fff;
    }
    .pts-in[readonly], .range-in[readonly],
    .pts-in:disabled, .range-in:disabled {
      background: #f8fafc;
      color: var(--color-text-secondary);
      border-color: #e2e8f0;
      cursor: default;
      box-shadow: none;
      -moz-appearance: textfield;
      opacity: 1;
    }
    .pts-in[readonly]::-webkit-outer-spin-button,
    .pts-in[readonly]::-webkit-inner-spin-button,
    .range-in[readonly]::-webkit-outer-spin-button,
    .range-in[readonly]::-webkit-inner-spin-button,
    .pts-in:disabled::-webkit-outer-spin-button,
    .pts-in:disabled::-webkit-inner-spin-button,
    .range-in:disabled::-webkit-outer-spin-button,
    .range-in:disabled::-webkit-inner-spin-button {
      -webkit-appearance: none;
      margin: 0;
    }
    .pts-unit, .range-sep {
      font-size: 12px; font-weight: 600; color: var(--color-muted);
    }

    .btn {
      display: inline-flex; align-items: center; gap: 4px;
      padding: 5px 10px; border-radius: 6px; font-size: 12px; font-weight: 600;
      cursor: pointer; border: 1px solid var(--color-border); background: #fff;
      color: var(--color-text-secondary); font-family: inherit;
    }
    .btn:hover { background: #f9fafb; }
    .btn-r { color: #dc2626; border-color: #fecaca; }
    .btn-r:hover { background: #fef2f2; }
    .btn-sm { padding: 4px 8px; font-size: 12px; }

    .btn-edit { color: #1d4ed8; border-color: #bfdbfe; }
    .btn-edit:hover { background: #eff6ff; }
    .type-pts-in { display: none; }
    .type-pts-display {
      display: inline-flex; align-items: center; justify-content: center;
      min-width: 36px; height: 28px; padding: 0 8px;
      border: 1px solid var(--color-border); border-radius: 6px;
      background: #fff; font-size: 13px; font-weight: 700; color: var(--color-text-secondary);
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
      font-size: 11px; font-weight: 700; padding: 3px 9px; border-radius: 20px;
      letter-spacing: 0.02em;
    }
    .bp-blue { background: #eff6ff; color: #1d4ed8; }
    .bp-green { background: var(--color-accent-soft); color: var(--color-accent); }
    .bp-gray { background: #f3f4f6; color: #64748b; }

    .block-label {
      font-size: 11px; font-weight: 700; color: #475569;
      text-transform: uppercase; letter-spacing: 0.06em;
      margin: 12px 0 8px;
    }
    .block-label:first-child { margin-top: 0; }
    .block-head {
      display: flex; align-items: center; justify-content: space-between;
      gap: 10px; margin: 0 0 8px;
    }
    .block-head .block-label { margin: 0; }

    .calc-box {
      margin-top: 12px; padding: 14px; background: var(--color-accent-soft);
      border: 1px solid var(--color-accent-border); border-radius: 8px;
    }
    .calc-box label {
      font-size: 12px; font-weight: 700; color: var(--color-accent);
      display: block; margin-bottom: 10px; letter-spacing: 0.01em;
    }
    .calc-row { display: flex; gap: 8px; margin-bottom: 12px; flex-wrap: wrap; }
    .calc-select {
      flex: 1; min-width: 120px; height: 32px; font-size: 13px; font-weight: 500;
      font-family: inherit; color: var(--color-text-secondary);
      border: 1px solid var(--color-border); border-radius: 6px; padding: 0 8px;
      background: #fff;
    }
    .calc-result-row {
      display: flex; align-items: baseline; justify-content: flex-end; gap: 8px;
    }
    .calc-result-row #calc-result {
      font-size: 22px; font-weight: 800; color: var(--color-accent);
      letter-spacing: -0.02em; line-height: 1;
    }
    .calc-result-row .calc-earned-label {
      font-size: 13px; font-weight: 600; color: var(--color-muted);
    }

    .info-hint {
      font-size: 12px; font-weight: 500; color: var(--color-muted); line-height: 1.5;
      margin-top: 10px; padding-top: 10px; border-top: 1px solid #f3f4f6;
    }
    .info-hint i { color: var(--color-accent); margin-right: 4px; }

    .add-row { display: flex; gap: 6px; margin-top: 8px; flex-wrap: wrap; }
    .add-row input, .add-row select {
      flex: 1; min-width: 100px; height: 30px; padding: 0 10px;
      font-size: 12px; border: 1px solid var(--color-border); border-radius: 6px;
    }

    .level-info { display: flex; align-items: center; gap: 10px; flex: 1; min-width: 0; }
    .level-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
    .level-thumb {
      width: 36px; height: 36px; border-radius: 50%; object-fit: cover;
      flex-shrink: 0; border: 2px solid #fff;
      box-shadow: 0 0 0 1px #d8e8df, 0 1px 4px rgba(15, 23, 42, 0.08);
      background: #f8fafc;
    }
    .level-icon {
      width: 36px; height: 36px; border-radius: 50%; flex-shrink: 0;
      display: inline-flex; align-items: center; justify-content: center;
      border: 2px solid #fff;
      box-shadow: 0 0 0 1px #d8e8df, 0 1px 4px rgba(15, 23, 42, 0.08);
      color: #fff;
    }
    .level-icon i { font-size: 17px; line-height: 1; }
    .level-icon--special {
      box-shadow: 0 0 0 1px #c4b5fd, 0 1px 4px rgba(109, 40, 217, 0.12);
    }
    .range-row { display: flex; align-items: center; gap: 5px; flex-shrink: 0; }
    .badge-icon {
      width: 30px; height: 30px; border-radius: 8px;
      display: flex; align-items: center; justify-content: center; flex-shrink: 0;
    }
    .badge-info { flex: 1; margin-left: 8px; min-width: 0; }
    .preview-chip {
      font-size: 11px; font-weight: 600; padding: 3px 8px; border-radius: 20px; border: 1px solid;
    }
    .saved-flash {
      color: var(--color-accent); font-size: 12px; font-weight: 600;
      display: none; align-items: center; gap: 4px;
    }

    .level-modal-overlay {
      position: fixed; inset: 0; background: rgba(15, 36, 25, 0.55);
      display: none; align-items: center; justify-content: center;
      z-index: 4200; padding: 1rem;
    }
    .level-modal-overlay.is-open { display: flex; }
    .level-modal-overlay[hidden] { display: none !important; }
    .level-modal {
      width: min(100%, 580px); max-height: min(92vh, 760px);
      background: #fff; border-radius: 16px;
      padding: 1.25rem 1.3rem 1.15rem; box-shadow: 0 18px 48px rgba(15, 23, 42, 0.22);
      display: flex; flex-direction: column; overflow: hidden;
    }
    .level-modal__header {
      display: flex; align-items: flex-start; justify-content: space-between; gap: 0.75rem;
      margin-bottom: 0.15rem; flex-shrink: 0;
    }
    .level-modal h2 {
      margin: 0; font-size: 1.2rem; color: var(--color-text-primary);
      font-weight: 700; letter-spacing: -0.02em;
    }
    .level-modal__close {
      width: 32px; height: 32px; border: none; border-radius: 50%;
      background: #f3f4f6; color: #6b7280; font-size: 1.15rem; line-height: 1;
      cursor: pointer; flex-shrink: 0;
      display: inline-flex; align-items: center; justify-content: center;
    }
    .level-modal__close:hover { background: #e5e7eb; color: #111827; }
    .level-modal__sub {
      margin: 0.2rem 0 1rem; font-size: 0.875rem; font-weight: 500;
      color: var(--color-muted); line-height: 1.45;
      flex-shrink: 0;
    }
    #addLevelForm {
      display: flex; flex-direction: column; flex: 1; min-height: 0; overflow: hidden;
    }
    .level-modal__body {
      overflow-y: auto; flex: 1; min-height: 0; padding-right: 0.35rem;
      overscroll-behavior: contain; -webkit-overflow-scrolling: touch;
      scrollbar-gutter: stable;
    }
    .level-modal__body::-webkit-scrollbar { width: 6px; }
    .level-modal__body::-webkit-scrollbar-thumb {
      background: #cbd5e1; border-radius: 999px;
    }
    .level-modal__body::-webkit-scrollbar-track { background: transparent; }
    .level-modal-field { display: block; margin-bottom: 0.9rem; }
    .level-modal-field > span,
    .level-modal-field > .level-modal-label {
      display: block; font-size: 0.8125rem; font-weight: 700;
      color: var(--color-text-secondary); margin-bottom: 0.35rem;
    }
    .level-modal-field .req { color: #dc2626; }
    .level-modal-field input[type="text"],
    .level-modal-field input[type="number"],
    .level-modal-field select,
    .level-modal-field textarea {
      width: 100%; padding: 0 0.75rem; border: 1px solid #d1d5db;
      border-radius: 10px; font: inherit; font-size: 0.9rem; color: #111827; background: #fff;
      box-sizing: border-box;
    }
    .level-modal-field input[type="text"],
    .level-modal-field input[type="number"],
    .level-modal-field select {
      height: 42px;
    }
    .level-modal-field textarea {
      min-height: 84px; padding: 0.65rem 0.75rem; resize: vertical;
    }
    .level-modal-field input:focus,
    .level-modal-field select:focus,
    .level-modal-field textarea:focus {
      outline: none; border-color: var(--color-accent);
      box-shadow: 0 0 0 3px rgba(22, 101, 52, 0.15);
    }
    .level-modal-hint {
      display: flex; align-items: flex-start; gap: 0.45rem;
      margin: -0.35rem 0 0.9rem; padding: 0.65rem 0.75rem;
      border-radius: 10px; background: #f3f4f6; color: #475569;
      font-size: 0.8125rem; font-weight: 500; line-height: 1.45;
    }
    .level-modal-hint i { color: #6b7280; margin-top: 0.1rem; flex-shrink: 0; }
    .level-modal-range {
      display: grid; grid-template-columns: 1fr 1fr; gap: 0.65rem;
    }
    .level-modal-award {
      display: flex; align-items: center; gap: 0.45rem;
      margin: 0 0 0.9rem; font-size: 0.88rem; font-weight: 700; color: var(--color-accent);
    }
    .level-modal-award i { color: var(--color-accent); }
    .level-modal-award.is-manual { color: #92400e; }
    .level-modal-award.is-manual i { color: #d97706; }
    .level-modal-panel[hidden] { display: none !important; }
    .recog-select { position: relative; }
    .recog-select__btn {
      width: 100%; height: 42px; padding: 0 0.75rem; border: 1px solid #d1d5db;
      border-radius: 10px; background: #fff; color: #111827; font: inherit; font-size: 0.9rem;
      display: flex; align-items: center; justify-content: space-between; gap: 0.5rem;
      cursor: pointer; text-align: left;
    }
    .recog-select__btn:hover { border-color: #9ca3af; }
    .recog-select__btn:focus {
      outline: none; border-color: var(--color-accent);
      box-shadow: 0 0 0 3px rgba(22, 101, 52, 0.15);
    }
    .recog-select__btn i { color: #6b7280; font-size: 1rem; flex-shrink: 0; }
    .recog-select__menu {
      position: absolute; left: 0; right: 0; top: calc(100% + 6px); z-index: 30;
      margin: 0; padding: 0.35rem; list-style: none;
      background: #fff; border: 1px solid #e5e7eb; border-radius: 12px;
      box-shadow: 0 12px 28px rgba(15, 23, 42, 0.14);
      max-height: 260px; overflow-y: auto;
    }
    .recog-select__menu[hidden] { display: none !important; }
    .recog-select__option {
      display: flex; align-items: center; gap: 0.55rem;
      width: 100%; padding: 0.65rem 0.7rem; border: none; border-radius: 8px;
      background: transparent; color: #111827; font: inherit; font-size: 0.9rem;
      text-align: left; cursor: pointer;
    }
    .recog-select__option:hover { background: #f3f4f6; }
    .recog-select__option.is-selected {
      font-weight: 700;
    }
    .recog-select__check {
      width: 1rem; flex-shrink: 0; color: #111827; font-size: 0.95rem;
      visibility: hidden;
    }
    .recog-select__option.is-selected .recog-select__check { visibility: visible; }
    .nb-trigger-fields[hidden] { display: none !important; }
    .level-modal-image {
      width: 100%; border: 1.5px dashed #cbd5e1; border-radius: 12px;
      background: #f8fafc; padding: 1.15rem 0.9rem; display: flex; flex-direction: column;
      align-items: center; gap: 0.35rem; cursor: pointer; font: inherit; color: #334155;
    }
    .level-modal-image:hover { background: #f1f5f9; }
    .level-modal-image img {
      width: 64px; height: 64px; border-radius: 10px; object-fit: cover;
      border: 1px solid #e5e7eb;
    }
    .level-modal-image i { font-size: 1.5rem; color: #64748b; }
    .level-modal-image strong { font-size: 0.88rem; font-weight: 700; }
    .level-modal-image span { font-size: 0.75rem; font-weight: 500; color: #94a3b8; }
    .level-modal-error {
      margin: 0 0 0.75rem; font-size: 0.82rem; color: #b91c1c; min-height: 1rem;
    }
    .level-modal-actions {
      display: flex; justify-content: flex-end; gap: 0.55rem; flex-wrap: wrap;
      padding-top: 0.75rem; margin-top: 0.15rem; flex-shrink: 0;
      border-top: 1px solid #f3f4f6;
    }
    .level-modal-actions .btn-cancel-recognition {
      border: 1px solid #d1d5db; background: #fff; color: #374151;
      border-radius: 10px; height: 40px; padding: 0 1rem; font: inherit; font-weight: 600;
      cursor: pointer;
    }
    .level-modal-actions .btn-cancel-recognition:hover { background: #f9fafb; }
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
    ])

    <div class="content">
      <div class="content-toolbar">
        <div class="main-tabs" role="tablist">
          <button type="button" class="main-tab active" onclick="switchTab('mission',this)">
            <i class="ti ti-target" aria-hidden="true"></i> Mission Setup
          </button>
          <button type="button" class="main-tab" onclick="switchTab('recognition',this)">
            <i class="ti ti-award" aria-hidden="true"></i> Recognition
          </button>
        </div>
        <div class="content-toolbar-actions">
          <span id="configSaveToast" hidden><i class="ti ti-check" aria-hidden="true"></i> Saved</span>
        </div>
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
              <button type="button" class="btn btn-admin btn-sm" onclick="showAddType()">
                <i class="ti ti-plus" aria-hidden="true"></i> Add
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
              <div class="section-head-actions" style="display:flex;align-items:center;gap:8px;">
                <span id="pts-saved" class="saved-flash"><i class="ti ti-check"></i> Saved</span>
                <button type="button" class="btn btn-edit btn-sm" id="editMultipliersBtn" aria-label="Edit duration multipliers">
                  <i class="ti ti-pencil" style="font-size:12px"></i> Edit
                </button>
              </div>
            </div>
            <div class="section-body">
              <div class="block-label">Duration multipliers</div>
              <div class="mult-row">
                <div><div class="mult-label">Short shift</div><div class="mult-sub">1 – 3 hours</div></div>
                <div class="mult-right"><span class="pts-unit">×</span><input type="number" class="pts-in mult-in" min="1" step="0.5" readonly tabindex="-1" aria-label="Short shift multiplier" /></div>
              </div>
              <div class="mult-row">
                <div><div class="mult-label">Half day</div><div class="mult-sub">4 – 6 hours</div></div>
                <div class="mult-right"><span class="pts-unit">×</span><input type="number" class="pts-in mult-in" min="1" step="0.5" readonly tabindex="-1" aria-label="Half day multiplier" /></div>
              </div>
              <div class="mult-row">
                <div><div class="mult-label">Full day</div><div class="mult-sub">7+ hours</div></div>
                <div class="mult-right"><span class="pts-unit">×</span><input type="number" class="pts-in mult-in" min="1" step="0.5" readonly tabindex="-1" aria-label="Full day multiplier" /></div>
              </div>

              <div class="calc-box">
                <label>Preview earned points</label>
                <div class="calc-row">
                  <select id="calc-type" class="calc-select" onchange="calcPoints()"></select>
                  <select id="calc-mult" class="calc-select" onchange="calcPoints()"></select>
                </div>
                <div class="calc-result-row">
                  <span id="calc-result">5</span>
                  <span class="calc-earned-label">Earned</span>
                </div>
              </div>
              <p class="info-hint"><i class="ti ti-calculator"></i> Final points = base × duration multiplier</p>
            </div>
          </section>
        </div>
      </div>

      <!-- Recognition: levels | special badges -->
      <div class="tab-panel" id="tab-recognition">
        <div class="recognition-toolbar">
          <button type="button" class="btn btn-admin btn-sm" onclick="showAddRecognition()">
            <i class="ti ti-plus" aria-hidden="true"></i> Add
          </button>
        </div>
        <div class="split-layout">
          <section class="section-panel" aria-labelledby="recognition-heading">
            <div class="section-head">
              <div>
                <div class="section-title" id="recognition-heading">
                  <i class="ti ti-award" aria-hidden="true"></i> Volunteer levels
                </div>
                <p class="section-desc">Each level is a badge, ranked by total points</p>
              </div>
            </div>
            <div class="section-body">
              <div id="level-list"></div>
              <p class="info-hint"><i class="ti ti-info-circle"></i> Ranges should not overlap. Reaching a level awards that badge automatically.</p>
            </div>
          </section>
          <section class="section-panel" aria-labelledby="special-badges-heading">
            <div class="section-head">
              <div>
                <div class="section-title" id="special-badges-heading">
                  <i class="ti ti-medal" aria-hidden="true"></i> Special badges
                </div>
                <p class="section-desc">Achievement badges with custom requirements</p>
              </div>
            </div>
            <div class="section-body">
              <div id="special-badge-list"></div>
              <p class="info-hint" id="specialBadgeEmptyHint"><i class="ti ti-info-circle"></i> Use Add to create a volunteer level or a special badge.</p>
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
    <div class="level-modal__header">
      <h2 id="addLevelModalTitle">Add volunteer level</h2>
      <button type="button" class="level-modal__close" id="addLevelCloseX" aria-label="Close">&times;</button>
    </div>
    <p class="level-modal__sub">Create a volunteer level based on accumulated points.</p>
    <form id="addLevelForm" novalidate>
      <div class="level-modal__body">
        <input type="hidden" id="nl-edit-key" value="">
        <label class="level-modal-field" id="nlTypeField">
          <span class="level-modal-label">Recognition type <span class="req">*</span></span>
          <select id="nl-type" name="recognitionType">
            <option value="level" selected>Volunteer level</option>
            <option value="badge">Special badge</option>
          </select>
        </label>

        <div class="level-modal-hint" id="nlTypeHint">
          <i class="ti ti-info-circle" aria-hidden="true"></i>
          <span id="nlTypeHintText">Volunteer levels are determined by accumulated points.</span>
        </div>

        <div class="level-modal-panel" id="nlLevelPanel">
          <label class="level-modal-field">
            <span class="level-modal-label">Level name <span class="req">*</span></span>
            <input type="text" id="nl-name" name="name" required placeholder="e.g. Champion" autocomplete="off">
          </label>
          <label class="level-modal-field">
            <span class="level-modal-label">Description</span>
            <textarea id="nl-desc" name="description" rows="3" placeholder="Enter a short description"></textarea>
          </label>
          <div class="level-modal-range">
            <label class="level-modal-field">
              <span class="level-modal-label">Min points <span class="req">*</span></span>
              <input type="number" id="nl-min" name="min" min="0" value="0" required>
            </label>
            <label class="level-modal-field">
              <span class="level-modal-label">Max points</span>
              <input type="number" id="nl-max" name="max" min="0" placeholder="Optional">
            </label>
          </div>
          <div class="level-modal-field">
            <span class="level-modal-label">Level image</span>
            <button type="button" class="level-modal-image" id="nlImageDropzone">
              <i class="ti ti-photo-up" aria-hidden="true" id="nlImageIcon"></i>
              <img id="nlImagePreview" alt="" hidden>
              <strong id="nlImageLabel">Upload image</strong>
              <span id="nlImageHint">JPG, PNG or validated SVG</span>
            </button>
            <input type="file" id="nl-image" accept=".jpg,.jpeg,.png,.svg,image/jpeg,image/png,image/svg+xml" hidden>
          </div>
        </div>

        <div class="level-modal-panel" id="nlBadgePanel" hidden>
          <label class="level-modal-field">
            <span class="level-modal-label">Badge name <span class="req">*</span></span>
            <input type="text" id="nb-name" name="badgeName" placeholder="e.g. Earth Guardian" autocomplete="off">
          </label>
          <label class="level-modal-field">
            <span class="level-modal-label">Description</span>
            <textarea id="nb-desc" name="badgeDescription" rows="3" placeholder="Enter a short description"></textarea>
          </label>
          <div class="level-modal-field">
            <span class="level-modal-label">Requirement type <span class="req">*</span></span>
            <div class="recog-select" id="nbTriggerSelect">
              <button type="button" class="recog-select__btn" id="nbTriggerBtn" aria-haspopup="listbox" aria-expanded="false">
                <span id="nbTriggerLabel">Completed missions</span>
                <i class="ti ti-chevron-down" aria-hidden="true"></i>
              </button>
              <ul class="recog-select__menu" id="nbTriggerMenu" role="listbox" hidden>
                <li>
                  <button type="button" class="recog-select__option is-selected" data-value="completed_missions" role="option" aria-selected="true">
                    <i class="ti ti-check recog-select__check" aria-hidden="true"></i>
                    <span>Completed missions</span>
                  </button>
                </li>
                <li>
                  <button type="button" class="recog-select__option" data-value="mission_category" role="option" aria-selected="false">
                    <i class="ti ti-check recog-select__check" aria-hidden="true"></i>
                    <span>Mission category</span>
                  </button>
                </li>
                <li>
                  <button type="button" class="recog-select__option" data-value="volunteer_service_hours" role="option" aria-selected="false">
                    <i class="ti ti-check recog-select__check" aria-hidden="true"></i>
                    <span>Volunteer service hours</span>
                  </button>
                </li>
                <li>
                  <button type="button" class="recog-select__option" data-value="attendance_rate" role="option" aria-selected="false">
                    <i class="ti ti-check recog-select__check" aria-hidden="true"></i>
                    <span>Attendance rate</span>
                  </button>
                </li>
                <li>
                  <button type="button" class="recog-select__option" data-value="consecutive_missions" role="option" aria-selected="false">
                    <i class="ti ti-check recog-select__check" aria-hidden="true"></i>
                    <span>Consecutive missions</span>
                  </button>
                </li>
                <li>
                  <button type="button" class="recog-select__option" data-value="early_checkins" role="option" aria-selected="false">
                    <i class="ti ti-check recog-select__check" aria-hidden="true"></i>
                    <span>Early check-ins</span>
                  </button>
                </li>
                <li>
                  <button type="button" class="recog-select__option" data-value="different_organizations" role="option" aria-selected="false">
                    <i class="ti ti-check recog-select__check" aria-hidden="true"></i>
                    <span>Different organizations</span>
                  </button>
                </li>
                <li>
                  <button type="button" class="recog-select__option" data-value="leaderboard_ranking" role="option" aria-selected="false">
                    <i class="ti ti-check recog-select__check" aria-hidden="true"></i>
                    <span>Leaderboard ranking</span>
                  </button>
                </li>
                <li>
                  <button type="button" class="recog-select__option" data-value="first_donation" role="option" aria-selected="false">
                    <i class="ti ti-check recog-select__check" aria-hidden="true"></i>
                    <span>First donation</span>
                  </button>
                </li>
                <li>
                  <button type="button" class="recog-select__option" data-value="most_donations" role="option" aria-selected="false">
                    <i class="ti ti-check recog-select__check" aria-hidden="true"></i>
                    <span>Most donations</span>
                  </button>
                </li>
                <li>
                  <button type="button" class="recog-select__option" data-value="manual_recognition" role="option" aria-selected="false">
                    <i class="ti ti-check recog-select__check" aria-hidden="true"></i>
                    <span>Manual recognition</span>
                  </button>
                </li>
              </ul>
              <input type="hidden" id="nb-trigger" name="triggerType" value="completed_missions">
            </div>
          </div>

          <div class="nb-trigger-fields" id="nbCountFields">
            <label class="level-modal-field">
              <span class="level-modal-label" id="nbThresholdLabel">Required missions <span class="req">*</span></span>
              <input type="number" id="nb-threshold" name="requiredValue" min="1" value="1" placeholder="e.g. 10">
            </label>
          </div>
          <div class="nb-trigger-fields" id="nbCategoryFields" hidden>
            <label class="level-modal-field">
              <span class="level-modal-label">Mission category <span class="req">*</span></span>
              <select id="nb-category" name="missionCategory"></select>
            </label>
            <label class="level-modal-field">
              <span class="level-modal-label">Required missions in category <span class="req">*</span></span>
              <input type="number" id="nb-category-count" name="categoryCount" min="1" value="1">
            </label>
          </div>
          <div class="nb-trigger-fields" id="nbFirstDonationFields" hidden>
            <p class="info-hint"><i class="ti ti-info-circle"></i> Awarded automatically after a user's first successful donation.</p>
          </div>
          <div class="nb-trigger-fields" id="nbMostDonationsFields" hidden>
            <p class="info-hint"><i class="ti ti-info-circle"></i> Awarded automatically to the user with the most successful donations. If several users are tied, each of them receives it.</p>
          </div>
          <div class="nb-trigger-fields" id="nbLeaderboardFields" hidden>
            <label class="level-modal-field">
              <span class="level-modal-label">Leaderboard period</span>
              <select id="nb-period" name="leaderboardPeriod">
                <option value="quarterly" selected>Quarterly</option>
                <option value="yearly">Yearly</option>
              </select>
            </label>
            <label class="level-modal-field">
              <span class="level-modal-label">Required rank <span class="req">*</span></span>
              <input type="number" id="nb-rank" name="requiredRank" min="1" value="1">
            </label>
          </div>

          <div class="level-modal-award" id="nbAwardingMethod" aria-label="Awarding method">
            <i class="ti ti-bolt" aria-hidden="true" id="nbAwardingIcon"></i>
            <span id="nbAwardingText">Automatic awarding</span>
          </div>
          <div class="level-modal-field">
            <span class="level-modal-label">Badge image</span>
            <button type="button" class="level-modal-image" id="nbImageDropzone">
              <i class="ti ti-download" aria-hidden="true" id="nbImageIcon"></i>
              <img id="nbImagePreview" alt="" hidden>
              <strong id="nbImageLabel">Upload image</strong>
              <span id="nbImageHint">JPG, PNG or validated SVG</span>
            </button>
            <input type="file" id="nb-image" accept=".jpg,.jpeg,.png,.svg,image/jpeg,image/png,image/svg+xml" hidden>
          </div>
        </div>

        <p class="level-modal-error" id="nlError" role="alert"></p>
      </div>
      <div class="level-modal-actions">
        <button type="button" class="btn-cancel-recognition" id="addLevelCancel">Cancel</button>
        <button type="submit" class="btn-add-recognition" id="addLevelSubmit">Add level</button>
      </div>
    </form>
  </div>
</div>

<div
  id="missionTypeModal"
  class="level-modal-overlay"
  hidden
  aria-modal="true"
  role="dialog"
  aria-labelledby="missionTypeModalTitle"
>
  <div class="level-modal" role="document">
    <div class="level-modal__header">
      <h2 id="missionTypeModalTitle">Add mission type</h2>
      <button type="button" class="level-modal__close" id="missionTypeCloseX" aria-label="Close">&times;</button>
    </div>
    <p class="level-modal__sub" id="missionTypeModalSub">Create a category and base point value for new missions.</p>
    <form id="missionTypeForm" novalidate>
      <div class="level-modal__body">
        <input type="hidden" id="mt-edit-key" value="">
        <label class="level-modal-field">
          <span class="level-modal-label">Type name <span class="req">*</span></span>
          <input type="text" id="mt-name" maxlength="60" placeholder="e.g. Community Outreach" required autocomplete="off">
        </label>
        <label class="level-modal-field">
          <span class="level-modal-label">Description</span>
          <textarea id="mt-desc" rows="3" maxlength="160" placeholder="Short summary shown to organizations"></textarea>
        </label>
        <label class="level-modal-field">
          <span class="level-modal-label">Base points <span class="req">*</span></span>
          <input type="number" id="mt-pts" min="0" step="1" value="5" required>
          <span class="level-modal-hint" style="margin-top:0.35rem;display:flex;gap:0.4rem;align-items:flex-start;">
            <i class="ti ti-info-circle" aria-hidden="true"></i>
            <span>Final points = base × duration multiplier.</span>
          </span>
        </label>
        <label class="level-modal-field" style="display:flex;align-items:center;gap:0.65rem;margin-bottom:0.2rem;">
          <input type="checkbox" id="mt-active" checked style="width:auto;margin:0;">
          <span class="level-modal-label" style="margin:0;">Active (available when creating missions)</span>
        </label>
        <p class="level-modal-error" id="mtError" role="alert"></p>
      </div>
      <div class="level-modal-actions">
        <button type="button" class="btn-cancel-recognition" id="missionTypeCancel">Cancel</button>
        <button type="submit" class="btn-add-recognition" id="missionTypeSubmit">Add type</button>
      </div>
    </form>
  </div>
</div>

<div
  id="multipliersModal"
  class="level-modal-overlay"
  hidden
  aria-modal="true"
  role="dialog"
  aria-labelledby="multipliersModalTitle"
>
  <div class="level-modal" role="document">
    <div class="level-modal__header">
      <h2 id="multipliersModalTitle">Edit duration multipliers</h2>
      <button type="button" class="level-modal__close" id="multipliersCloseX" aria-label="Close">&times;</button>
    </div>
    <p class="level-modal__sub">Adjust how shift length multiplies base mission points.</p>
    <form id="multipliersForm" novalidate>
      <div class="level-modal__body">
        <label class="level-modal-field">
          <span class="level-modal-label">Short shift (1 – 3 hours) <span class="req">*</span></span>
          <input type="number" id="dm-short" min="1" step="0.5" required>
        </label>
        <label class="level-modal-field">
          <span class="level-modal-label">Half day (4 – 6 hours) <span class="req">*</span></span>
          <input type="number" id="dm-half" min="1" step="0.5" required>
        </label>
        <label class="level-modal-field">
          <span class="level-modal-label">Full day (7+ hours) <span class="req">*</span></span>
          <input type="number" id="dm-full" min="1" step="0.5" required>
        </label>
        <p class="level-modal-error" id="dmError" role="alert"></p>
      </div>
      <div class="level-modal-actions">
        <button type="button" class="btn-cancel-recognition" id="multipliersCancel">Cancel</button>
        <button type="submit" class="btn-add-recognition" id="multipliersSubmit">Save changes</button>
      </div>
    </form>
  </div>
</div>

@include('partials.admin-logout-modal')
</body>
</html>
