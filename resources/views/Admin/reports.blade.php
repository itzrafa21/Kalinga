<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Report Management - Kalinga Admin</title>
  <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.2/dist/css/bootstrap.min.css" rel="stylesheet">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@tabler/icons-webfont@3.19.0/dist/tabler-icons.min.css">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.1/font/bootstrap-icons.css">
  @vite(['resources/css/app.css', 'resources/js/admin-reports-management.js'])
  @include('partials.admin-topbar-styles')
  <style>
    :root {
      --font-sans: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      --color-text-primary: #111827;
      --color-border: #e5e7eb;
      --color-muted: #6b7280;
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

    .content {
      flex: 1; overflow: hidden; display: flex; flex-direction: column;
      padding: 16px 20px 20px; background: #f8faf9;
      gap: 14px;
    }

    .reports-stats {
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: 12px;
      flex-shrink: 0;
    }
    @media (max-width: 1100px) {
      .reports-stats { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    }
    @media (max-width: 720px) {
      .reports-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    .reports-stat-card {
      background: #fff;
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      padding: 14px 16px;
      text-align: left;
    }
    .reports-stat-label {
      font-size: 12px;
      color: #64748b;
      font-weight: 500;
      margin-bottom: 6px;
    }
    .reports-stat-value {
      font-size: 28px;
      font-weight: 700;
      color: #0f172a;
      line-height: 1;
    }

    .admin-card {
      border: none;
      border-radius: 0;
      box-shadow: none;
      margin-bottom: 0;
      background: transparent;
      display: flex;
      flex-direction: column;
      flex: 1;
      min-height: 0;
    }
    .admin-card .card-header {
      background: transparent;
      border-bottom: none;
      padding: 0 0 0.85rem;
      display: flex;
      justify-content: flex-end;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
      flex-shrink: 0;
    }
    .admin-card > .card-body {
      padding: 0;
      background: transparent;
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
    }
    .reports-toolbar {
      display: flex;
      flex-direction: row;
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-end;
      gap: 0.5rem;
      width: 100%;
    }
    .search-box, .filter-dropdown {
      border-radius: 8px; border: 1px solid #e5e7eb; padding: 7px 12px; font-size: 12px;
      background: #fff; color: #0f172a;
      width: auto;
      flex: 0 0 auto;
      max-width: none;
    }
    .search-box { width: 220px; }
    .filter-dropdown { width: 150px; }

    .table-responsive {
      border-radius: 12px;
      overflow: auto;
      background: #fff;
      border: 1px solid #e5e7eb;
      flex: 1;
      min-height: 0;
    }
    .reports-table {
      width: 100%;
      min-width: 980px;
      margin-bottom: 0;
      border-collapse: collapse;
      background: #fff;
    }
    .reports-table th,
    .reports-table td {
      padding: 12px 14px !important;
      vertical-align: middle !important;
      text-align: left !important;
      box-sizing: border-box;
    }
    .reports-table thead th {
      background: #fff !important;
      color: #64748b !important;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      white-space: nowrap;
      border: none;
      border-bottom: 1px solid #e5e7eb;
    }
    .reports-table tbody td {
      font-size: 13px;
      font-weight: 500;
      color: #334155;
      word-break: break-word;
      background: #fff;
      border-bottom: 1px solid #f1f5f9;
    }
    .reports-table tbody td strong {
      font-weight: 600;
      color: #0f172a;
    }
    .reports-table th.col-status,
    .reports-table td.col-status,
    .reports-table th.col-actions,
    .reports-table td.col-actions {
      text-align: center !important;
    }
    .reports-table td.col-actions {
      white-space: nowrap;
    }
    .reports-id {
      font-weight: 700;
      color: #0f172a;
      white-space: nowrap;
    }
    .btn-view-report {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 0.35rem 0.75rem;
      border-radius: 8px;
      border: 1px solid #cbd5e1;
      background: #fff;
      color: #334155;
      font-size: 12px;
      font-weight: 600;
      text-decoration: none;
      white-space: nowrap;
    }
    .btn-view-report:hover {
      background: #f8fafc;
      color: #0f172a;
    }

    .reports-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      padding: 0.85rem 1rem;
      border: 1px solid #e5e7eb;
      border-top: none;
      border-radius: 0 0 12px 12px;
      font-size: 13px;
      color: #666;
      background: #fff;
      flex-shrink: 0;
    }

    .admin-report-status {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: 999px;
      font-weight: 700;
      border: 0;
      padding: 0.3rem 0.7rem;
      font-size: 11px;
      text-transform: none;
      text-align: center;
      white-space: nowrap;
      min-width: 5.5rem;
    }
    .admin-report-status--pending {
      background: #FEF3C7 !important;
      color: #92400E !important;
    }
    .admin-report-status--under_review {
      background: #DBEAFE !important;
      color: #1E40AF !important;
    }
    .admin-report-status--resolved {
      background: #D1FAE5 !important;
      color: #065F46 !important;
    }
    .admin-report-status--dismissed {
      background: #E5E7EB !important;
      color: #374151 !important;
    }

    .reports-empty,
    .reports-loading,
    .reports-error {
      padding: 28px 16px;
      text-align: center;
      color: var(--color-muted);
      font-size: 13px;
    }
    .reports-error { color: #b91c1c; }

    .reports-modal-overlay {
      position: fixed;
      inset: 0;
      background: rgba(15, 36, 25, 0.55);
      display: none;
      align-items: center;
      justify-content: center;
      z-index: 4000;
      padding: 1rem;
    }
    .reports-modal-overlay.is-open { display: flex; }
    .reports-modal-overlay[hidden] { display: none !important; }
    .reports-modal {
      position: relative;
      background: #fff;
      border-radius: 18px;
      width: min(560px, 100%);
      max-height: min(92vh, 920px);
      overflow: auto;
      padding: 1.25rem 1.35rem 1.15rem;
      box-shadow: 0 22px 55px rgba(15, 23, 42, 0.22);
      text-align: left;
    }
    .reports-modal-head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 0.75rem;
      margin-bottom: 1.05rem;
    }
    .reports-modal-head-main {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.55rem;
      min-width: 0;
      padding-right: 0.25rem;
    }
    .reports-modal h2 {
      margin: 0;
      font-size: 1.2rem;
      font-weight: 700;
      color: #0f172a;
      text-align: left;
      line-height: 1.25;
    }
    .reports-modal-close {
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
      line-height: 1;
      flex-shrink: 0;
    }
    .reports-modal-close:hover {
      background: #e2e8f0;
      color: #0f172a;
    }
    .reports-kv-list {
      display: flex;
      flex-direction: column;
      gap: 0.7rem;
      margin-bottom: 0.95rem;
    }
    .reports-kv-row {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 1rem;
    }
    .reports-kv-label {
      flex: 0 0 auto;
      max-width: 42%;
      font-size: 13px;
      color: #94a3b8;
      font-weight: 500;
      text-align: left;
    }
    .reports-kv-value {
      flex: 1 1 auto;
      font-size: 13px;
      font-weight: 650;
      color: #0f172a;
      text-align: right;
      word-break: break-word;
    }
    .reports-reason-callout {
      margin: 0 0 1rem;
      padding: 0.85rem 1rem;
      border-radius: 12px;
      background: #fffbeb;
      border: 1px solid #fcd34d;
    }
    .reports-reason-callout__label {
      display: block;
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: #b45309;
      margin-bottom: 0.25rem;
    }
    .reports-reason-callout__value {
      font-size: 14px;
      font-weight: 700;
      color: #92400e;
      line-height: 1.35;
      word-break: break-word;
    }
    .reports-modal-section {
      border-top: 1px solid #eef2f7;
      padding-top: 0.9rem;
      margin-top: 0.15rem;
      text-align: left;
    }
    .reports-modal-section-title {
      font-size: 13px;
      font-weight: 700;
      color: #0f172a;
      margin: 0 0 0.35rem;
      text-align: left;
    }
    .reports-modal-section-body {
      font-size: 13px;
      color: #64748b;
      line-height: 1.5;
      text-align: left;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .reports-status-update {
      margin-top: 1rem;
      padding-top: 0.95rem;
      border-top: 1px solid #eef2f7;
    }
    .reports-status-update__label {
      display: block;
      font-size: 12px;
      font-weight: 650;
      color: #64748b;
      margin-bottom: 0.55rem;
    }
    .reports-status-pills {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 0.35rem;
      padding: 0.3rem;
      border-radius: 999px;
      background: #f1f5f9;
    }
    .reports-status-pill {
      border: none;
      border-radius: 999px;
      padding: 0.45rem 0.35rem;
      font-family: inherit;
      font-size: 11px;
      font-weight: 700;
      color: #64748b;
      background: transparent;
      cursor: pointer;
      white-space: nowrap;
      line-height: 1.2;
    }
    .reports-status-pill:hover { color: #0f172a; background: #fff; }
    .reports-status-pill.is-active {
      background: #fff;
      color: #0f172a;
      box-shadow: 0 1px 3px rgba(15, 23, 42, 0.12);
    }
    .reports-status-pill.is-active[data-status="pending"] {
      background: #fef3c7;
      color: #92400e;
      box-shadow: none;
    }
    .reports-status-pill.is-active[data-status="under_review"] {
      background: #dbeafe;
      color: #1e40af;
      box-shadow: none;
    }
    .reports-status-pill.is-active[data-status="resolved"] {
      background: #d1fae5;
      color: #065f46;
      box-shadow: none;
    }
    .reports-status-pill.is-active[data-status="dismissed"] {
      background: #e5e7eb;
      color: #374151;
      box-shadow: none;
    }
    @media (max-width: 520px) {
      .reports-status-pills {
        grid-template-columns: 1fr 1fr;
        border-radius: 14px;
      }
    }
    .reports-history-list {
      display: flex;
      flex-direction: column;
      gap: 0.65rem;
    }
    .reports-history-item {
      border: 1px solid #e5e7eb;
      border-radius: 10px;
      padding: 0.75rem 0.85rem;
      background: #f8fafc;
    }
    .reports-history-item-head {
      display: flex;
      justify-content: space-between;
      gap: 0.5rem;
      margin-bottom: 0.35rem;
      font-size: 12px;
      font-weight: 700;
      color: #0f172a;
    }
    .reports-history-item-meta {
      font-size: 11px;
      color: #94a3b8;
      font-weight: 500;
    }
    .reports-history-item-body {
      font-size: 12px;
      color: #475569;
      line-height: 1.45;
      white-space: pre-wrap;
    }
    .reports-history-response {
      margin-top: 0.45rem;
      border-top: 1px solid #e2e8f0;
      padding-top: 0.45rem;
    }
    .reports-history-response strong {
      display: block;
      margin-bottom: 0.25rem;
      color: #0f172a;
    }
    .reports-history-evidence-label {
      margin-top: 0.45rem;
      font-size: 11px;
      font-weight: 600;
      color: #64748b;
      white-space: normal;
    }
    .reports-history-evidence {
      margin: 0.25rem 0 0;
      padding-left: 1.1rem;
      white-space: normal;
    }
    .reports-history-evidence a,
    .reports-history-doc-view {
      color: #166534;
      text-decoration: underline;
      word-break: break-all;
      background: none;
      border: none;
      padding: 0;
      font: inherit;
      font-size: 12px;
      cursor: pointer;
      text-align: left;
    }
    .reports-history-doc-view:hover { color: #14532d; }
    .reports-history-empty {
      font-size: 13px;
      color: #94a3b8;
    }
    .reports-modal-actions {
      display: flex;
      flex-direction: column;
      gap: 0.55rem;
      margin-top: 1.15rem;
    }
    .reports-actions-bar {
      display: flex;
      align-items: stretch;
      gap: 0.6rem;
      flex-wrap: wrap;
    }
    .reports-actions-dropdown {
      position: relative;
      flex: 1 1 0;
      min-width: 140px;
    }
    .reports-actions-dropdown[hidden] { display: none !important; }
    .reports-actions-toggle {
      width: 100%;
      border: 1px solid #cbd5e1;
      border-radius: 999px;
      padding: 0.65rem 1.05rem;
      background: #fff;
      color: #334155;
      font-family: inherit;
      font-size: 0.85rem;
      font-weight: 650;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.4rem;
    }
    .reports-actions-toggle:hover { background: #f8fafc; color: #0f172a; }
    .reports-actions-toggle .bi-chevron-up { display: none; }
    .reports-actions-menu {
      position: absolute;
      left: 0;
      right: 0;
      bottom: calc(100% + 6px);
      background: #fff;
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      box-shadow: 0 12px 30px rgba(15, 23, 42, 0.16);
      padding: 0.35rem;
      z-index: 5;
      display: none;
    }
    .reports-actions-dropdown.is-open .reports-actions-menu { display: block; }
    .reports-actions-menu button,
    .reports-actions-menu a {
      width: 100%;
      display: flex;
      align-items: center;
      gap: 0.45rem;
      border: none;
      background: transparent;
      text-align: left;
      padding: 0.65rem 0.75rem;
      border-radius: 8px;
      font-family: inherit;
      font-size: 0.85rem;
      font-weight: 600;
      color: #334155;
      cursor: pointer;
      text-decoration: none;
    }
    .reports-actions-menu button:hover,
    .reports-actions-menu a:hover {
      background: #f1f5f9;
      color: #0f172a;
    }
    .reports-actions-menu button.is-danger,
    .reports-actions-menu a.is-danger {
      color: #b91c1c;
    }
    .reports-actions-menu button.is-danger:hover {
      background: #fef2f2;
      color: #991b1b;
    }
    .reports-actions-menu button.is-warning {
      color: #b45309;
    }
    .reports-actions-menu button.is-warning:hover {
      background: #fffbeb;
      color: #92400e;
    }
    .reports-actions-menu button.is-review {
      color: #1d4ed8;
    }
    .reports-actions-menu button.is-review:hover {
      background: #eff6ff;
      color: #1e40af;
    }
    .reports-actions-menu button.is-success {
      color: #15803d;
    }
    .reports-actions-menu button.is-success:hover {
      background: #f0fdf4;
      color: #166534;
    }
    .reports-actions-menu-group[hidden] { display: none !important; }
    .btn-reports {
      border: none;
      border-radius: 999px;
      padding: 0.65rem 1rem;
      font-family: inherit;
      font-size: 0.85rem;
      font-weight: 600;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      text-decoration: none;
      justify-content: center;
    }
    .btn-reports-primary {
      background: #16a34a;
      color: #fff;
      flex: 1 1 0;
      min-width: 160px;
    }
    .btn-reports-primary:hover { background: #15803d; color: #fff; }
    .btn-reports-review {
      background: #2563eb;
      color: #fff;
    }
    .btn-reports-review:hover { background: #1d4ed8; color: #fff; }
    .btn-reports-warning {
      background: #d97706;
      color: #fff;
    }
    .btn-reports-warning:hover { background: #b45309; color: #fff; }
    .btn-reports-danger {
      background: #fff;
      color: #b91c1c;
      border: 1px solid #fecaca;
    }
    .btn-reports-danger:hover { background: #fef2f2; color: #991b1b; }
    .btn-reports-secondary {
      background: #f1f5f9;
      color: #334155;
    }
    .btn-reports-secondary:hover { background: #e2e8f0; color: #0f172a; }
    .btn-reports-close {
      width: 100%;
      background: #fff;
      color: #334155;
      border: 1px solid #cbd5e1;
    }
    .btn-reports-close:hover { background: #f8fafc; color: #0f172a; }
    .btn-reports[hidden] { display: none !important; }
    .reports-submodal-overlay[hidden] { display: none !important; }

    .reports-submodal-overlay {
      position: fixed;
      inset: 0;
      background: rgba(15, 36, 25, 0.45);
      display: none;
      align-items: center;
      justify-content: center;
      z-index: 4100;
      padding: 1rem;
    }
    .reports-submodal-overlay.is-open { display: flex; }
    .reports-submodal {
      background: #fff;
      border-radius: 16px;
      width: min(480px, 100%);
      max-height: min(90vh, 860px);
      overflow: auto;
      padding: 1.25rem 1.35rem 1.2rem;
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.22);
    }
    .reports-submodal h3 {
      margin: 0 0 0.35rem;
      font-size: 1.1rem;
      font-weight: 700;
      color: #0f172a;
    }
    .reports-submodal-meta {
      margin: 0 0 1rem;
      font-size: 12px;
      color: #64748b;
    }
    .reports-form-field {
      margin-bottom: 0.85rem;
    }
    .reports-form-field label {
      display: block;
      font-size: 0.82rem;
      font-weight: 600;
      color: #334155;
      margin-bottom: 0.35rem;
    }
    .reports-form-field textarea,
    .reports-form-field input[type="number"] {
      width: 100%;
      border: 1px solid #dbe3ea;
      border-radius: 10px;
      padding: 0.65rem 0.8rem;
      font-family: inherit;
      font-size: 0.92rem;
      color: #0f172a;
      background: #fff;
    }
    .reports-form-field textarea {
      min-height: 96px;
      resize: vertical;
    }
    .reports-form-check {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      font-size: 0.88rem;
      color: #334155;
      margin: 0.25rem 0 0.85rem;
    }
    .reports-form-error {
      min-height: 1.1rem;
      margin: 0 0 0.65rem;
      font-size: 13px;
      color: #b91c1c;
    }
    .reports-submodal-actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.55rem;
      flex-wrap: wrap;
    }
    .reports-submodal-actions .btn-reports {
      flex: 0 0 auto;
      border-radius: 10px;
      min-width: 110px;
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
      <a class="nav-item" href="/admin/config"><i class="ti ti-adjustments-horizontal" aria-hidden="true"></i> Rules &amp; Rewards</a>
      <a class="nav-item" href="/admin/hotlines"><i class="ti ti-phone" aria-hidden="true"></i> Hotlines</a>
      <a class="nav-item active" href="/admin/reports"><i class="ti ti-flag" aria-hidden="true"></i> Report Management</a>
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
      'pageTitle' => 'Report Management',
    ])

    <div class="content">
      <div class="reports-stats" aria-label="Report summary">
        <div class="reports-stat-card">
          <div class="reports-stat-label">Total Reports</div>
          <div class="reports-stat-value" id="statTotalReports">0</div>
        </div>
        <div class="reports-stat-card">
          <div class="reports-stat-label">Pending</div>
          <div class="reports-stat-value" id="statPendingReports">0</div>
        </div>
        <div class="reports-stat-card">
          <div class="reports-stat-label">Under Review</div>
          <div class="reports-stat-value" id="statUnderReviewReports">0</div>
        </div>
        <div class="reports-stat-card">
          <div class="reports-stat-label">Resolved</div>
          <div class="reports-stat-value" id="statResolvedReports">0</div>
        </div>
        <div class="reports-stat-card">
          <div class="reports-stat-label">Dismissed</div>
          <div class="reports-stat-value" id="statDismissedReports">0</div>
        </div>
      </div>

      <div class="card admin-card">
        <div class="card-header">
          <div class="reports-toolbar">
            <input type="text" class="form-control search-box" id="reportsSearchInput" placeholder="Search reports...">
            <select class="form-select filter-dropdown" id="reportsTypeFilter" aria-label="Filter by type">
              <option value="all">All Types</option>
              <option value="mission">Mission</option>
              <option value="campaign">Donation Campaign</option>
            </select>
            <select class="form-select filter-dropdown" id="reportsStatusFilter" aria-label="Filter by status">
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="under_review">Under Review</option>
              <option value="resolved">Resolved</option>
              <option value="dismissed">Dismissed</option>
            </select>
          </div>
        </div>
        <div class="card-body">
          <div class="table-responsive">
            <table class="table table-hover reports-table">
              <thead>
                <tr>
                  <th scope="col">Report ID</th>
                  <th scope="col">Reported Content</th>
                  <th scope="col">Report Type</th>
                  <th scope="col">Organization</th>
                  <th scope="col">Reported By</th>
                  <th scope="col">Report Reason</th>
                  <th scope="col">Date Reported</th>
                  <th class="col-status" scope="col">Status</th>
                  <th class="col-actions" scope="col">Actions</th>
                </tr>
              </thead>
              <tbody id="reportsTableBody">
                <tr>
                  <td colspan="9">
                    <div class="reports-loading">Loading reports…</div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="reports-footer">
            <span id="reportsMeta">Showing 0 reports</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</div>

<div class="reports-modal-overlay" id="reportDetailModal" hidden>
  <div class="reports-modal" role="dialog" aria-modal="true" aria-labelledby="reportDetailTitle">
    <div class="reports-modal-head">
      <div class="reports-modal-head-main">
        <h2 id="reportDetailTitle">Report</h2>
        <span class="badge admin-report-status admin-report-status--pending" id="reportModalStatusBadge">Pending</span>
      </div>
      <button type="button" class="reports-modal-close" id="reportModalCloseBtn" aria-label="Close">
        <i class="bi bi-x-lg" aria-hidden="true"></i>
      </button>
    </div>

    <div class="reports-kv-list">
      <div class="reports-kv-row">
        <span class="reports-kv-label">Reported content</span>
        <span class="reports-kv-value" id="reportModalTarget">—</span>
      </div>
      <div class="reports-kv-row">
        <span class="reports-kv-label">Report type</span>
        <span class="reports-kv-value" id="reportModalType">—</span>
      </div>
      <div class="reports-kv-row">
        <span class="reports-kv-label">Organization</span>
        <span class="reports-kv-value" id="reportModalOrg">—</span>
      </div>
      <div class="reports-kv-row">
        <span class="reports-kv-label">Reported by</span>
        <span class="reports-kv-value" id="reportModalReporter">—</span>
      </div>
      <div class="reports-kv-row">
        <span class="reports-kv-label">Date reported</span>
        <span class="reports-kv-value" id="reportModalReportedAt">—</span>
      </div>
    </div>

    <div class="reports-reason-callout" aria-label="Report reason">
      <span class="reports-reason-callout__label">Report reason</span>
      <div class="reports-reason-callout__value" id="reportModalReason">—</div>
    </div>

    <div class="reports-modal-section">
      <h3 class="reports-modal-section-title">Report description</h3>
      <p class="reports-modal-section-body" id="reportModalDetails">—</p>
    </div>
    <div class="reports-modal-section">
      <h3 class="reports-modal-section-title">Supporting evidence</h3>
      <p class="reports-modal-section-body" id="reportModalEvidence">No attachments provided.</p>
    </div>
    <div class="reports-modal-section">
      <h3 class="reports-modal-section-title">Communication history</h3>
      <div class="reports-history-list" id="reportModalHistory">
        <p class="reports-history-empty">No notices sent yet.</p>
      </div>
    </div>

    <div class="reports-status-update">
      <span class="reports-status-update__label">Update status</span>
      <div class="reports-status-pills" role="group" aria-label="Report status">
        <button type="button" class="reports-status-pill" data-status="pending">Pending</button>
        <button type="button" class="reports-status-pill" data-status="under_review">Under Review</button>
        <button type="button" class="reports-status-pill" data-status="resolved">Resolved</button>
      </div>
    </div>

    <div class="reports-modal-actions">
      <div class="reports-actions-bar">
        <div class="reports-actions-dropdown" id="reportActionsDropdown" hidden>
          <button
            type="button"
            class="reports-actions-toggle"
            id="reportActionsToggle"
            aria-haspopup="menu"
            aria-expanded="false"
          >
            <span>Send notice</span>
            <i class="bi bi-chevron-up" aria-hidden="true"></i>
          </button>
          <div class="reports-actions-menu" id="reportActionsMenu" role="menu">
            <div class="reports-actions-menu-group" id="reportModalNoticeActionsRow" hidden>
              <button type="button" class="is-warning" id="reportModalWarningBtn" role="menuitem">Issue Warning</button>
            </div>
            <div class="reports-actions-menu-group" id="reportModalDecisionActionsRow" hidden>
              <button type="button" class="is-success" id="reportModalAcceptBtn" role="menuitem">Accept Corrective Action</button>
              <button type="button" class="is-danger" id="reportModalDeactivateBtn" role="menuitem">Deactivate Content</button>
            </div>
          </div>
        </div>
        <a class="btn-reports btn-reports-primary" id="reportModalOpenTargetBtn" href="#" hidden>Open reported content</a>
      </div>
    </div>
  </div>
</div>

<div class="reports-submodal-overlay" id="reportWarningModal" hidden>
  <div class="reports-submodal" role="dialog" aria-modal="true" aria-labelledby="reportWarningTitle">
    <h3 id="reportWarningTitle">Issue Warning</h3>
    <p class="reports-submodal-meta" id="reportWarningMeta">Report: —</p>
    <div class="reports-form-field">
      <label for="reportWarningViolation">Violation details *</label>
      <textarea id="reportWarningViolation" placeholder="Describe the verified policy concern…"></textarea>
    </div>
    <div class="reports-form-field">
      <label for="reportWarningAction">Required corrective action *</label>
      <textarea id="reportWarningAction" placeholder="Specify the correction and evidence required…"></textarea>
    </div>
    <div class="reports-form-field">
      <label for="reportWarningDeadlineDays">Response deadline (days)</label>
      <input id="reportWarningDeadlineDays" type="number" min="1" max="30" value="3">
    </div>
    <p class="reports-form-error" id="reportWarningError" role="alert"></p>
    <div class="reports-submodal-actions">
      <button type="button" class="btn-reports btn-reports-secondary" id="reportWarningCancelBtn">Cancel</button>
      <button type="button" class="btn-reports btn-reports-warning" id="reportWarningSendBtn">Send Warning</button>
    </div>
  </div>
</div>

<div class="reports-submodal-overlay" id="reportEnforceModal" hidden>
  <div class="reports-submodal" role="dialog" aria-modal="true" aria-labelledby="reportEnforceTitle">
    <h3 id="reportEnforceTitle">Confirm Administrative Action</h3>
    <p class="reports-submodal-meta" id="reportEnforceMeta">Selected action: —</p>
    <div class="reports-form-field">
      <label for="reportEnforceFindings">Administrative findings *</label>
      <textarea id="reportEnforceFindings" placeholder="Document the confirmed violation and reason for enforcement…"></textarea>
    </div>
    <p class="reports-form-error" id="reportEnforceError" role="alert"></p>
    <div class="reports-submodal-actions">
      <button type="button" class="btn-reports btn-reports-secondary" id="reportEnforceCancelBtn">Cancel</button>
      <button type="button" class="btn-reports btn-reports-danger" id="reportEnforceConfirmBtn">Confirm Action</button>
    </div>
  </div>
</div>

@include('partials.admin-logout-modal')
</body>
</html>
