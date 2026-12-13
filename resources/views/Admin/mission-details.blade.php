<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Mission Details - Kalinga Admin</title>
  <link href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css" rel="stylesheet">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@tabler/icons-webfont@3.19.0/dist/tabler-icons.min.css">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.1/font/bootstrap-icons.css">
  @vite(['resources/css/app.css', 'resources/js/admin-mission-details.js'])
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
    .org-page__status { padding: 2rem 1.5rem; color: #64748b; }
    .org-page__status.is-error { color: #b91c1c; }
    .org-page__body { overflow-y: auto; flex: 1; min-height: 0; background: #f8faf9; }
    .org-fields {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 1rem;
      padding: 1.25rem 1.5rem 1.5rem;
    }
    .mission-detail-layout {
      padding: 1.15rem 1.5rem 1.75rem;
      display: flex;
      flex-direction: column;
      gap: 1.1rem;
    }
    .mission-detail-layout--narrow {
      max-width: 720px;
    }
    .mission-overview {
      display: grid;
      grid-template-columns: minmax(240px, 360px) minmax(0, 1fr);
      gap: 1.1rem;
      align-items: stretch;
    }
    .mission-overview-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 1rem;
    }
    .mission-hero {
      background: #fff;
      border: 1px solid #d8e8df;
      border-radius: 14px;
      padding: 1.15rem 1.2rem;
      box-shadow: 0 1px 4px rgba(56, 107, 87, 0.05);
      display: flex;
      flex-direction: column;
      gap: 0.9rem;
      min-width: 0;
    }
    .mission-hero__title {
      margin: 0;
      font-size: 22px;
      font-weight: 700;
      color: #0f172a;
      line-height: 1.25;
      word-break: break-word;
    }
    .mission-hero__title-wrap {
      display: flex;
      flex-direction: column;
      gap: 0.55rem;
      min-width: 0;
    }
    .mission-hero__meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.45rem;
    }
    .mission-hero__org-label,
    .org-identity-label {
      display: block;
      font-weight: 700;
      color: #64748b;
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      margin-bottom: 0.25rem;
    }
    .mission-hero__org-value {
      font-size: 15px;
      font-weight: 600;
      color: #0f172a;
    }
    .mission-hero-description {
      display: flex;
      flex-direction: column;
      gap: 0.3rem;
      min-width: 0;
    }
    .mission-hero-description p {
      margin: 0;
      color: #0f172a;
      font-size: 15px;
      font-weight: 500;
      line-height: 1.55;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .mission-hero-banner {
      border-radius: 14px;
      overflow: hidden;
      border: 1px solid #d8e8df;
      background: #e8f5ee;
      padding: 0;
      cursor: pointer;
      display: block;
      width: 100%;
      min-height: 220px;
      box-shadow: 0 2px 10px rgba(15, 23, 42, 0.06);
    }
    .mission-hero-banner img {
      display: block;
      width: 100%;
      height: 100%;
      min-height: 220px;
      max-height: 320px;
      object-fit: cover;
    }
    .mission-hero-banner--empty {
      cursor: default;
      display: flex;
      align-items: center;
      justify-content: center;
      color: #86a897;
      font-size: 2rem;
      min-height: 220px;
    }
    .mission-info-card {
      background: #fff;
      border: 1px solid #d8e8df;
      border-radius: 14px;
      padding: 1.05rem 1.15rem;
      box-shadow: 0 1px 4px rgba(56, 107, 87, 0.05);
      min-width: 0;
    }
    .mission-info-card__title {
      margin: 0 0 0.75rem;
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: #386b57;
    }
    .mission-info-card__body {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }
    .mission-info-row {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      min-width: 0;
    }
    .mission-info-row__label {
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.03em;
      text-transform: uppercase;
      color: #64748b;
    }
    .mission-info-row__value {
      font-size: 15px;
      font-weight: 500;
      color: #0f172a;
      line-height: 1.5;
      word-break: break-word;
    }
    .mission-date-row,
    .mission-time-edit {
      display: grid;
      gap: 0.75rem;
      grid-template-columns: 1fr 1fr;
    }
    .mission-date-row {
      width: 100%;
    }
    .mission-docs-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
      gap: 0.75rem;
    }
    .mission-doc-card {
      display: flex;
      align-items: center;
      gap: 0.7rem;
      width: 100%;
      text-align: left;
      border: 1px solid #dbe4dc;
      border-radius: 12px;
      background: #f8faf9;
      padding: 0.8rem 0.9rem;
      cursor: pointer;
      font: inherit;
      color: inherit;
    }
    .mission-doc-card:hover {
      border-color: #86efac;
      background: #ecfdf3;
    }
    .mission-doc-card__icon {
      width: 36px;
      height: 36px;
      border-radius: 10px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: #e8f5ee;
      color: #166534;
      flex-shrink: 0;
    }
    .mission-doc-card__copy {
      min-width: 0;
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 0.15rem;
    }
    .mission-doc-card__copy strong {
      font-size: 14px;
      color: #0f172a;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .mission-doc-card__meta {
      font-size: 12px;
      color: #64748b;
    }
    .mission-doc-card__action {
      font-size: 12px;
      font-weight: 700;
      color: #166534;
      flex-shrink: 0;
    }
    .mission-empty-note {
      margin: 0;
      color: #64748b;
      font-size: 14px;
    }
    .mission-empty-note--error { color: #b91c1c; }
    .mission-volunteers-layout {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
    .mission-info-card--applicants {
      padding-bottom: 1rem;
    }
    .mission-applicants-head {
      margin-bottom: 0.85rem;
    }
    .mission-applicants-sub {
      margin: 0.15rem 0 0;
      font-size: 13px;
      color: #64748b;
    }
    .mission-applicants-table-wrap {
      overflow-x: auto;
      border: 1px solid #dbe4dc;
      border-radius: 12px;
    }
    .mission-applicants-table {
      width: 100%;
      border-collapse: collapse;
      background: #fff;
      font-size: 13px;
    }
    .mission-applicants-table th {
      background: #14532d;
      color: #fff;
      font-weight: 600;
      text-align: left;
      padding: 0.7rem 0.85rem;
      white-space: nowrap;
    }
    .mission-applicants-table td {
      padding: 0.7rem 0.85rem;
      border-top: 1px solid #e8f0ec;
      color: #0f172a;
      vertical-align: middle;
    }
    .mission-applicants-table tbody tr:hover {
      background: #f8faf9;
    }
    .mission-applicants-count {
      margin: 0.65rem 0 0;
      font-size: 12px;
      color: #64748b;
      font-weight: 600;
    }
    .mission-applicant-status {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: 999px;
      padding: 0.25rem 0.7rem;
      font-size: 12px;
      font-weight: 600;
    }
    .mission-applicant-status--approved {
      background: #D1FAE5;
      color: #065F46;
    }
    .mission-applicant-status--pending {
      background: #FEF3C7;
      color: #92400E;
    }
    .mission-applicant-status--rejected {
      background: #FEE2E2;
      color: #991B1B;
    }
    .mission-applicant-status--default {
      background: #E5E7EB;
      color: #374151;
    }
    .mission-applicant-view {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 0.3rem 0.7rem;
      border-radius: 8px;
      border: 1px solid #86efac;
      color: #166534;
      font-size: 12px;
      font-weight: 600;
      text-decoration: none;
      background: #fff;
    }
    .mission-applicant-view:hover {
      background: #ecfdf3;
      color: #14532d;
    }
    .mission-review {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
    .mission-review__banner {
      display: flex;
      align-items: flex-start;
      gap: 0.85rem;
      padding: 1.05rem 1.15rem;
      border-radius: 14px;
      background: #fef2f2;
      border: 1px solid #fecaca;
    }
    .mission-review__banner-icon {
      width: 40px;
      height: 40px;
      border-radius: 12px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: #fee2e2;
      color: #b91c1c;
      flex-shrink: 0;
    }
    .mission-review__title {
      margin: 0 0 0.25rem;
      font-size: 17px;
      font-weight: 700;
      color: #0f172a;
    }
    .mission-review__summary {
      margin: 0;
      font-size: 14px;
      color: #475569;
      line-height: 1.45;
    }
    .mission-review__reason {
      margin: 0;
      font-size: 15px;
      line-height: 1.6;
      color: #0f172a;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .admin-mission-type {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: 999px;
      font-weight: 600;
      font-size: 12px;
      padding: 0.3rem 0.75rem;
      border: 0;
    }
    .admin-mission-type--outreach { background: #C4B5FD; color: #5B21B6; }
    .admin-mission-type--general { background: #CBD5E1; color: #334155; }
    .admin-mission-type--health { background: #FDA4AF; color: #9F1239; }
    .admin-mission-type--environment { background: #A7D7B5; color: #14532D; }
    .admin-mission-type--education { background: #DBEAFE; color: #1E40AF; }
    .admin-mission-type--disaster { background: #FFEDD5; color: #9A3412; }
    .admin-mission-type--food { background: #FEF3C7; color: #92400E; }
    .admin-mission-type--animal { background: #CCFBF1; color: #115E59; }
    .admin-mission-type--default { background: #E5E7EB; color: #374151; }
    .org-section-label {
      grid-column: 1 / -1;
      padding: 0.25rem 0 0;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: #386b57;
    }
    .org-detail-row {
      display: flex;
      align-items: flex-start;
      gap: 0.85rem;
      padding: 1rem 1.15rem;
      background: #ffffff;
      border: 1px solid #d8e8df;
      border-radius: 12px;
      box-shadow: 0 1px 4px rgba(56, 107, 87, 0.05);
      min-width: 0;
    }
    .org-detail-row--full {
      grid-column: 1 / -1;
    }
    .org-detail-row__icon {
      width: 38px;
      height: 38px;
      border-radius: 10px;
      background: #e8f5ee;
      color: #386b57;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      font-size: 15px;
      margin-top: 0.05rem;
    }
    .org-detail-row__content {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: stretch;
      justify-content: flex-start;
      gap: 0.25rem;
      min-width: 0;
    }
    .org-detail-row__label {
      font-weight: 700;
      color: #64748b;
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .org-detail-row__value {
      color: #0f172a;
      font-size: 15px;
      font-weight: 500;
      text-align: left;
      line-height: 1.55;
      word-break: break-word;
      white-space: pre-wrap;
      width: 100%;
    }
    @media (max-width: 1100px) {
      .mission-overview-grid { grid-template-columns: 1fr 1fr; }
    }
    @media (max-width: 900px) {
      .mission-overview { grid-template-columns: 1fr; }
      .mission-hero-banner,
      .mission-hero-banner img,
      .mission-hero-banner--empty {
        min-height: 180px;
        max-height: 220px;
      }
    }
    @media (max-width: 768px) {
      .org-fields { grid-template-columns: 1fr; padding: 1rem; }
      .mission-detail-layout { padding: 1rem; }
      .mission-overview-grid { grid-template-columns: 1fr; }
      .mission-date-row,
      .mission-time-edit { grid-template-columns: 1fr; }
    }
    .org-detail-row__value a {
      color: #15803d;
      text-decoration: none;
    }
    .org-detail-row__value a:hover { text-decoration: underline; }
    .org-detail-tabs {
      display: flex;
      flex-wrap: wrap;
      gap: 0.45rem;
      padding: 1rem 1.5rem 0.85rem;
      border-bottom: 1px solid #eef2f0;
      background: #fff;
      position: sticky;
      top: 0;
      z-index: 2;
    }
    .org-detail-tab {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      padding: 0.4rem 0.85rem;
      border-radius: 999px;
      border: 1px solid #dbe4dc;
      background: #fff;
      color: #64748b;
      font-size: 13px;
      font-weight: 600;
      font-family: inherit;
      cursor: pointer;
      transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
    }
    .org-detail-tab:hover {
      background: #f8faf9;
      color: #166534;
      border-color: #86efac;
    }
    .org-detail-tab.active {
      background: #ecfdf3;
      color: #166534;
      border-color: #22c55e;
      box-shadow: 0 0 0 2px rgba(34, 197, 94, 0.15);
    }
    .org-detail-panel[hidden] { display: none !important; }
    .org-detail-panel__title {
      margin: 0;
      padding: 1rem 1.5rem 0.35rem;
      font-size: 16px;
      font-weight: 700;
      color: #14532d;
    }
    button.mission-hero-banner {
      color: inherit;
      text-decoration: none;
      font: inherit;
      text-align: left;
    }
    button.mission-hero-banner:hover {
      color: inherit;
    }
    .org-doc-meta {
      display: inline-flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 0.15rem;
      width: 100%;
      max-width: 100%;
    }
    .org-doc-meta__sub {
      font-size: 12px;
      color: #64748b;
    }
    .org-doc-meta a,
    .org-doc-download,
    .org-doc-view {
      color: #15803d;
      text-decoration: underline;
      font-weight: 600;
      word-break: break-word;
      cursor: pointer;
      background: none;
      border: 0;
      padding: 0;
      font: inherit;
      text-align: left;
    }
    .org-doc-meta a:hover,
    .org-doc-download:hover,
    .org-doc-view:hover {
      color: #166534;
    }
    .mission-docs {
      display: flex;
      flex-direction: column;
      gap: 0.55rem;
      align-items: flex-start;
      width: 100%;
    }
    .org-edit-input {
      width: 100%;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 0.55rem 0.7rem;
      font: inherit;
      color: #0f172a;
      background: #fff;
    }
    .org-edit-input:focus {
      outline: none;
      border-color: #86efac;
      box-shadow: 0 0 0 3px rgba(34, 197, 94, 0.15);
    }
    textarea.org-edit-input { resize: vertical; min-height: 5rem; }
    .org-edit-check {
      display: inline-flex;
      align-items: center;
      gap: 0.45rem;
      font-weight: 500;
      color: #334155;
    }
    .org-edit-hint {
      display: block;
      margin-top: 0.35rem;
      font-size: 12px;
      color: #64748b;
    }

    .reject-modal-overlay,
    .success-modal-overlay {
      position: fixed;
      inset: 0;
      background: rgba(15, 36, 25, 0.55);
      display: none;
      align-items: center;
      justify-content: center;
      z-index: 2000;
      padding: 1rem;
    }
    .reject-modal-overlay.is-open,
    .success-modal-overlay.is-open { display: flex; }
    .reject-modal-overlay[hidden],
    .success-modal-overlay[hidden] { display: none !important; }
    .reject-modal {
      background: #fff;
      border-radius: 16px;
      max-width: 440px;
      width: 100%;
      padding: 1.5rem 1.5rem 1.25rem;
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.2);
    }
    .reject-modal h2 { margin: 0 0 0.35rem; font-size: 18px; color: #0f2419; }
    .reject-modal-help { margin: 0 0 1rem; font-size: 14px; color: #64748b; line-height: 1.45; }
    .reject-modal label { display: block; font-size: 13px; font-weight: 600; color: #334155; margin-bottom: 0.4rem; }
    .reject-modal textarea {
      width: 100%; min-height: 100px; padding: 0.65rem 0.75rem;
      border: 1px solid #e2e8f0; border-radius: 10px; font-family: inherit;
      font-size: 14px; resize: vertical;
    }
    .reject-modal textarea:focus { outline: none; border-color: #16a34a; box-shadow: 0 0 0 3px rgba(22, 163, 74, 0.2); }
    .reject-modal-error { min-height: 1.25rem; margin: 0.5rem 0 0; font-size: 13px; color: #b91c1c; }
    .reject-modal-actions { display: flex; gap: 0.65rem; justify-content: flex-end; margin-top: 1.15rem; }
    .reject-modal-actions button {
      border: none; border-radius: 10px; padding: 0.55rem 1rem;
      font-size: 14px; font-weight: 600; cursor: pointer;
    }
    .reject-modal-cancel { background: #f1f5f9; color: #334155; }
    .reject-modal-confirm { background: #ef4444; color: #fff; }
    .success-modal {
      background: #fff; border-radius: 16px; max-width: 420px; width: 100%;
      padding: 1.75rem 1.5rem 1.25rem; text-align: center;
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.2);
    }
    .success-modal-icon { font-size: 48px; color: #16a34a; margin-bottom: 0.75rem; line-height: 1; }
    .success-modal h2 { margin: 0 0 0.5rem; font-size: 20px; color: #0f2419; }
    .success-modal-message { margin: 0 0 1.25rem; font-size: 15px; color: #64748b; line-height: 1.5; }
    .success-modal-confirm {
      border: none; border-radius: 10px; padding: 0.6rem 1.75rem;
      font-size: 15px; font-weight: 600; cursor: pointer;
      background: #16a34a; color: #fff;
    }
  </style>
</head>
<body class="admin-app" data-mission-id="{{ $missionId }}">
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
      <a class="nav-item active" href="/admin/dashboard#missions"><i class="ti ti-target"></i> Missions</a>
      <a class="nav-item" href="/admin/dashboard#volunteers"><i class="ti ti-users"></i> Volunteers</a>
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
      'pageTitle' => 'Missions',
      'titleHref' => '/admin/dashboard#missions',
    ])
    <div class="content">
      <section class="org-page" aria-label="Mission details">
        <div class="org-detail-toolbar">
          <div class="page-back-slot">
            <a class="page-back" href="/admin/dashboard#missions"><i class="bi bi-arrow-left" aria-hidden="true"></i> Back</a>
          </div>
        </div>
        <div class="org-page__status" id="missionPageStatus">Loading mission…</div>
        <div class="org-page__body" id="missionPageBody" hidden></div>
        <footer class="org-page__footer" id="missionPageFooter" hidden>
          <p class="org-page__updated" id="missionPageUpdated" hidden></p>
          <div class="org-page__actions" id="missionPageActions"></div>
        </footer>
      </section>
      <script>
        (function () {
          var id = document.body.getAttribute("data-mission-id") || "";
          if (!id) return;
          var key = "kalinga-admin:mission-detail:" + id;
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
          if (!html.trim() || html.toLowerCase().indexOf("loading mission") !== -1) return;
          var body = document.getElementById("missionPageBody");
          var status = document.getElementById("missionPageStatus");
          var footer = document.getElementById("missionPageFooter");
          var actions = document.getElementById("missionPageActions");
          if (body) {
            body.innerHTML = html;
            body.hidden = false;
            var toolbar = body.closest(".org-page") && body.closest(".org-page").querySelector(".org-detail-toolbar");
            var tabs = body.querySelector(".org-detail-tabs");
            if (toolbar && tabs) {
              var slot = toolbar.querySelector(".page-back-slot");
              if (slot) toolbar.insertBefore(tabs, slot);
              else toolbar.insertBefore(tabs, toolbar.firstChild);
            }
          }
          if (actions && typeof payload.actionsHtml === "string") actions.innerHTML = payload.actionsHtml;
          if (footer) footer.hidden = false;
          if (status) status.hidden = true;
        })();
      </script>
    </div>
  </div>
</div>

<div id="missionApproveSuccessModal" class="success-modal-overlay" hidden aria-modal="true" role="dialog" aria-labelledby="missionApproveSuccessTitle">
  <div class="success-modal" role="document">
    <div class="success-modal-icon" aria-hidden="true"><i class="fas fa-check-circle"></i></div>
    <h2 id="missionApproveSuccessTitle">Mission approved</h2>
    <p class="success-modal-message">The mission was approved and published. It is now visible to volunteers.</p>
    <button type="button" class="success-modal-confirm" id="missionApproveSuccessOk">OK</button>
  </div>
</div>

<div id="missionRejectModal" class="reject-modal-overlay" hidden aria-modal="true" role="dialog" aria-labelledby="missionRejectModalTitle">
  <div class="reject-modal" role="document">
    <h2 id="missionRejectModalTitle">Reject mission</h2>
    <p class="reject-modal-help">Please provide a reason for rejecting this mission. The organization may see this message.</p>
    <label for="missionRejectReasonInput">Reason (required)</label>
    <textarea id="missionRejectReasonInput" rows="4" placeholder="e.g. Incomplete details, policy violation?" autocomplete="off"></textarea>
    <p id="missionRejectReasonError" class="reject-modal-error" role="alert"></p>
    <div class="reject-modal-actions">
      <button type="button" class="reject-modal-cancel" id="missionRejectCancel">Cancel</button>
      <button type="button" class="reject-modal-confirm" id="missionRejectConfirm">Reject mission</button>
    </div>
  </div>
</div>
@include('partials.admin-logout-modal')
</body>
</html>
