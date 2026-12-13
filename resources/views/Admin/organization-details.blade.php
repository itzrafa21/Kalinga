<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Organization Details - Kalinga Admin</title>
  <link href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css" rel="stylesheet">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@tabler/icons-webfont@3.19.0/dist/tabler-icons.min.css">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.1/font/bootstrap-icons.css">
  @vite(['resources/css/app.css', 'resources/js/admin-organization-details.js'])
  @include('partials.admin-topbar-styles')
  @include('partials.page-back-styles')
  @include('partials.admin-detail-actions-styles')
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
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
      background: #effff4;
    }
    .org-fields {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 1rem;
      padding: 1.25rem 1.5rem 1.5rem;
    }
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
    .org-detail-row--full,
    .org-detail-row--wide { grid-column: 1 / -1; }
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
    @media (max-width: 768px) {
      .org-fields { grid-template-columns: 1fr; padding: 1rem; }
    }
    .org-detail-row__value a {
      color: #15803d;
      text-decoration: none;
    }
    .org-detail-row__value a:hover { text-decoration: underline; }
    .org-overview-layout {
      display: flex;
      flex-direction: column;
      gap: 1.15rem;
      padding: 1.15rem 1.5rem 1.5rem;
    }
    .org-overview-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 1.15rem;
      align-items: start;
    }
    .org-overview-grid > .org-info-card:nth-child(3) {
      grid-column: 1;
    }
    .org-info-card {
      background: #fff;
      border: 1px solid #e5ebe7;
      border-radius: 14px;
      box-shadow: 0 1px 4px rgba(56, 107, 87, 0.05);
      padding: 1.15rem 1.25rem 1.2rem;
      min-width: 0;
    }
    .org-info-card__title {
      margin: 0 0 0.65rem;
      color: #0f172a;
      font-size: 16px;
      font-weight: 700;
      line-height: 1.3;
    }
    .org-info-card__body {
      display: flex;
      flex-direction: column;
    }
    .org-info-row {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 1rem;
      padding: 0.7rem 0;
      border-top: 1px solid #eef2f0;
    }
    .org-info-row:first-child {
      border-top: none;
      padding-top: 0.15rem;
    }
    .org-info-row__label {
      color: #64748b;
      font-size: 13px;
      font-weight: 500;
      line-height: 1.4;
      flex: 0 1 auto;
    }
    .org-info-row__value {
      color: #0f172a;
      font-size: 14px;
      font-weight: 700;
      line-height: 1.45;
      text-align: right;
      word-break: break-word;
      min-width: 0;
      max-width: 65%;
    }
    .org-info-row__value a {
      color: #15803d;
      text-decoration: none;
      font-weight: 700;
    }
    .org-info-row__value a:hover {
      text-decoration: underline;
    }
    .org-info-row__value .org-edit-input,
    .org-info-row__value .org-multi-field {
      text-align: left;
      max-width: none;
      width: min(100%, 380px);
      margin-left: auto;
    }
    .org-info-row__value textarea.org-edit-input[name="completeAddress"] {
      width: min(100%, 520px);
    }
    @media (max-width: 900px) {
      .org-overview-grid {
        grid-template-columns: 1fr;
      }
      .org-overview-grid > .org-info-card:nth-child(3) {
        grid-column: auto;
      }
      .org-overview-layout {
        padding: 1rem;
      }
    }
    .org-identity-card {
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: stretch;
      gap: 1rem;
      padding: 1.25rem 1.35rem;
      background: #ffffff;
      border: 1px solid #e5ebe7;
      border-radius: 14px;
      box-shadow: 0 1px 4px rgba(56, 107, 87, 0.05);
      min-width: 0;
    }
    .org-identity-card > .org-status-badge {
      position: absolute;
      top: 1rem;
      right: 1.1rem;
      z-index: 2;
    }
    .org-identity-top {
      display: flex;
      align-items: flex-start;
      gap: 1.15rem;
      min-width: 0;
    }
    .org-identity-status-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.55rem 0.85rem;
      margin-top: 0.35rem;
    }
    .org-identity-description {
      display: flex;
      flex-direction: column;
      gap: 0.3rem;
      min-width: 0;
      width: 100%;
      margin-top: 1.25rem;
    }
    .org-identity-description p {
      margin: 0;
      color: #0f172a;
      font-size: 14px;
      font-weight: 500;
      line-height: 1.5;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .org-identity-logo {
      position: relative;
      flex-shrink: 0;
      width: 160px;
      height: 160px;
      padding: 0.55rem;
      border-radius: 12px;
      border: 1px solid #dbe4dc;
      background: #fff;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      line-height: 0;
      text-decoration: none;
      color: inherit;
      font: inherit;
    }
    .org-identity-logo:hover {
      box-shadow: 0 0 0 2px rgba(22, 101, 52, 0.2);
      color: inherit;
    }
    .org-identity-logo .org-logo-preview {
      width: 100%;
      height: 100%;
      object-fit: contain;
      border: none;
      border-radius: 8px;
      background: transparent;
      display: block;
      margin: 0;
    }
    .org-identity-logo--edit .org-identity-fallback {
      width: 100%;
      height: 100%;
      border: none;
    }
    .org-identity-logo__edit {
      position: absolute;
      right: -6px;
      bottom: -6px;
      z-index: 2;
      width: 22px;
      height: 22px;
      border-radius: 999px;
      background: #166534;
      color: #fff;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 11px;
      line-height: 1;
      pointer-events: none;
    }
    .org-identity-fallback {
      flex-shrink: 0;
      width: 160px;
      height: 160px;
      border-radius: 12px;
      border: 1px solid #dbe4dc;
      background: #e8f5ee;
      color: #386b57;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 48px;
    }
    .org-identity-fallback--missing {
      background: #f8fafc;
      color: #94a3b8;
      border-style: dashed;
    }
    .org-ver-docs {
      display: flex;
      flex-direction: column;
      gap: 0.85rem;
      padding: 1.15rem 1.5rem 1.75rem;
    }
    .org-ver-docs-progress {
      background: #fff;
      border: 1px solid #e5ebe6;
      border-radius: 14px;
      padding: 1rem 1.15rem 1.05rem;
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
    }
    .org-ver-docs-progress__head {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 0.75rem;
      flex-wrap: wrap;
      margin-bottom: 0.7rem;
    }
    .org-ver-docs-progress__title {
      margin: 0;
      font-size: 16px;
      font-weight: 700;
      color: #14532d;
    }
    .org-ver-docs-progress__count {
      font-size: 13px;
      font-weight: 600;
      color: #64748b;
    }
    .org-ver-docs-progress__bar {
      height: 8px;
      border-radius: 999px;
      background: #e8f0eb;
      overflow: hidden;
    }
    .org-ver-docs-progress__bar > span {
      display: block;
      height: 100%;
      border-radius: inherit;
      background: #166534;
      transition: width 0.2s ease;
    }
    .org-ver-docs-list {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }
    .org-ver-doc-card {
      display: flex;
      align-items: center;
      gap: 0.9rem;
      background: #fff;
      border: 1px solid #e5ebe6;
      border-radius: 14px;
      padding: 0.95rem 1.1rem;
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
    }
    .org-ver-doc-card__icon {
      flex-shrink: 0;
      width: 42px;
      height: 42px;
      border-radius: 12px;
      background: #ecfdf3;
      color: #166534;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 16px;
    }
    .org-ver-doc-card__copy {
      min-width: 0;
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 0.2rem;
    }
    .org-ver-doc-card__title-row {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.45rem;
    }
    .org-ver-doc-card__title {
      font-size: 14px;
      font-weight: 700;
      color: #0f172a;
    }
    .org-ver-doc-badge {
      display: inline-flex;
      align-items: center;
      padding: 0.12rem 0.5rem;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.02em;
      line-height: 1.3;
    }
    .org-ver-doc-badge--required {
      background: #fee2e2;
      color: #b91c1c;
    }
    .org-ver-doc-badge--optional {
      background: #dbeafe;
      color: #1d4ed8;
    }
    .org-ver-doc-card__status {
      font-size: 13px;
      color: #64748b;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .org-ver-doc-card.has-file .org-ver-doc-card__status {
      color: #334155;
      font-weight: 600;
    }
    .org-ver-doc-card__actions {
      flex-shrink: 0;
      display: inline-flex;
      align-items: center;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 0.45rem;
    }
    .org-ver-doc-btn {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      min-height: 36px;
      padding: 0.4rem 0.85rem;
      border-radius: 999px;
      font-size: 13px;
      font-weight: 700;
      font-family: inherit;
      cursor: pointer;
      line-height: 1.2;
      white-space: nowrap;
    }
    .org-ver-doc-btn--upload {
      border: 1px solid #86efac;
      background: #ecfdf3;
      color: #166534;
    }
    .org-ver-doc-btn--upload:hover {
      background: #dcfce7;
    }
    .org-ver-doc-btn--ghost {
      border: 1px solid #d1d5db;
      background: #fff;
      color: #334155;
    }
    .org-ver-doc-btn--ghost:hover {
      background: #f8fafc;
    }
    .org-ver-doc-btn:disabled {
      opacity: 0.65;
      cursor: wait;
    }
    @media (max-width: 720px) {
      .org-ver-doc-card {
        flex-wrap: wrap;
      }
      .org-ver-doc-card__actions {
        width: 100%;
        justify-content: flex-start;
        padding-left: 3.3rem;
      }
    }
    .org-doc-meta {
      display: inline-flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 0.35rem;
    }
    .org-doc-upload {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.55rem;
      margin-top: 0.15rem;
    }
    .org-doc-upload-input {
      position: absolute;
      width: 1px;
      height: 1px;
      opacity: 0;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
    }
    .org-doc-upload-btn {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      padding: 0.4rem 0.75rem;
      border-radius: 999px;
      border: 1px solid #86efac;
      background: #ecfdf3;
      color: #166534;
      font-size: 13px;
      font-weight: 700;
      font-family: inherit;
      cursor: pointer;
    }
    .org-doc-upload-btn:hover {
      background: #dcfce7;
    }
    .org-doc-upload-btn:disabled {
      opacity: 0.65;
      cursor: wait;
    }
    .org-doc-upload-status {
      font-size: 12px;
      color: #64748b;
    }
    .org-doc-upload-status.is-error {
      color: #b91c1c;
    }
    .org-identity-copy {
      min-width: 0;
      flex: 1 1 auto;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 0.15rem;
      padding-right: 7.5rem;
    }
    .org-identity-copy > input.org-edit-input[name="name"] {
      width: min(100%, 520px);
      max-width: 100%;
    }
    .org-identity-label {
      font-weight: 600;
      color: #64748b;
      font-size: 12px;
      text-transform: none;
      letter-spacing: 0;
    }
    .org-identity-name {
      color: #0f172a;
      font-size: 22px;
      font-weight: 700;
      line-height: 1.25;
      word-break: break-word;
    }
    .org-doc-meta {
      align-items: flex-start;
      width: 100%;
    }
    .org-inactivity-note {
      display: inline;
      margin: 0;
      font-size: 13px;
      font-weight: 600;
      letter-spacing: 0;
      text-transform: none;
      color: #b45309;
    }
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
    .org-review {
      padding: 1.15rem 1.5rem 1.75rem;
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
    .org-review__banner {
      display: flex;
      align-items: flex-start;
      gap: 0.9rem;
      padding: 1.1rem 1.2rem;
      border-radius: 14px;
      border: 1px solid transparent;
    }
    .org-review__banner--rejected {
      background: #fef2f2;
      border-color: #fecaca;
    }
    .org-review__banner--deactivated {
      background: #fff7ed;
      border-color: #fed7aa;
    }
    .org-review__banner-icon {
      width: 42px;
      height: 42px;
      border-radius: 12px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      font-size: 18px;
    }
    .org-review__banner--rejected .org-review__banner-icon {
      background: #fee2e2;
      color: #b91c1c;
    }
    .org-review__banner--deactivated .org-review__banner-icon {
      background: #ffedd5;
      color: #c2410c;
    }
    .org-review__banner-copy {
      flex: 1;
      min-width: 0;
    }
    .org-review__title {
      margin: 0 0 0.25rem;
      font-size: 18px;
      font-weight: 700;
      color: #0f172a;
      line-height: 1.3;
    }
    .org-review__summary {
      margin: 0;
      font-size: 14px;
      line-height: 1.5;
      color: #475569;
    }
    .org-review__status-pill {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      align-self: flex-start;
      padding: 0.3rem 0.75rem;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.02em;
      text-transform: uppercase;
      white-space: nowrap;
    }
    .org-review__status-pill--rejected {
      background: #fee2e2;
      color: #991b1b;
    }
    .org-review__status-pill--deactivated {
      background: #ffedd5;
      color: #9a3412;
    }
    .org-review__status-pill--verified,
    .org-review__banner--verified .org-review__status-pill {
      background: #d1fae5;
      color: #065f46;
    }
    .org-review__banner--verified {
      background: #ecfdf5;
      border-color: #a7f3d0;
    }
    .org-review__banner--verified .org-review__banner-icon {
      background: #d1fae5;
      color: #047857;
    }
    .org-review-history {
      background: #fff;
      border: 1px solid #d8e8df;
      border-radius: 14px;
      padding: 1rem 1.15rem 1.15rem;
      box-shadow: 0 1px 4px rgba(56, 107, 87, 0.05);
    }
    .org-review-history__heading {
      margin: 0 0 0.85rem;
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: #64748b;
    }
    .org-review-history__list {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }
    .org-review-history__empty {
      margin: 0;
      color: #64748b;
      font-size: 14px;
    }
    .org-review-history__item {
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 0.85rem 0.95rem;
      background: #f8fafc;
    }
    .org-review-history__item--rejected {
      border-color: #fecaca;
      background: #fff7f7;
    }
    .org-review-history__item--deactivated {
      border-color: #fed7aa;
      background: #fffaf5;
    }
    .org-review-history__item--verified {
      border-color: #a7f3d0;
      background: #f0fdf4;
    }
    .org-review-history__item-head {
      display: flex;
      align-items: flex-start;
      gap: 0.75rem;
    }
    .org-review-history__item-icon {
      width: 34px;
      height: 34px;
      border-radius: 10px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      background: #e2e8f0;
      color: #334155;
      font-size: 14px;
    }
    .org-review-history__item--rejected .org-review-history__item-icon {
      background: #fee2e2;
      color: #b91c1c;
    }
    .org-review-history__item--deactivated .org-review-history__item-icon {
      background: #ffedd5;
      color: #c2410c;
    }
    .org-review-history__item--verified .org-review-history__item-icon {
      background: #d1fae5;
      color: #047857;
    }
    .org-review-history__item-copy {
      min-width: 0;
      flex: 1;
    }
    .org-review-history__item-title-row {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: space-between;
      gap: 0.35rem 0.75rem;
      margin-bottom: 0.35rem;
    }
    .org-review-history__item-title-row strong {
      font-size: 14px;
      color: #0f172a;
    }
    .org-review-history__item-time {
      font-size: 12px;
      color: #64748b;
      font-weight: 600;
    }
    .org-review-history__item-reason-label {
      display: block;
      margin-bottom: 0.2rem;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: #94a3b8;
    }
    .org-review-history__item-reason {
      margin: 0;
      font-size: 14px;
      line-height: 1.55;
      color: #0f172a;
      white-space: pre-wrap;
      word-break: break-word;
    }
    @media (max-width: 820px) {
      .org-review__banner {
        flex-wrap: wrap;
      }
    }
    .org-rep-layout {
      display: grid;
      grid-template-columns: minmax(300px, 420px) minmax(0, 1fr);
      gap: 1.25rem;
      padding: 1.25rem 1.5rem 1.75rem;
      align-items: start;
    }
    .org-rep-left {
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
      min-width: 0;
    }
    .org-rep-card--auth {
      display: flex;
      flex-direction: column;
      gap: 0.85rem;
    }
    .org-rep-card {
      background: #fff;
      border: 1px solid #e5ebe7;
      border-radius: 16px;
      box-shadow: 0 1px 4px rgba(56, 107, 87, 0.05);
      padding: 1.5rem 1.45rem 1.6rem;
      min-width: 0;
    }
    .org-rep-card--profile {
      display: flex;
      flex-direction: column;
      align-items: stretch;
      gap: 0.85rem;
    }
    .org-rep-name {
      margin: 0;
      color: #0f172a;
      font-size: 22px;
      font-weight: 700;
      line-height: 1.25;
      word-break: break-word;
    }
    .org-rep-name-edit {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.55rem;
    }
    @media (max-width: 640px) {
      .org-rep-name-edit { grid-template-columns: 1fr; }
    }
    .org-rep-role {
      margin: -0.35rem 0 0.15rem;
      color: #64748b;
      font-size: 14px;
      font-weight: 500;
      line-height: 1.35;
    }
    .org-rep-field {
      display: flex;
      flex-direction: column;
      gap: 0.2rem;
      min-width: 0;
    }
    .org-rep-field__label {
      color: #64748b;
      font-size: 12px;
      font-weight: 500;
      line-height: 1.3;
    }
    .org-rep-field__value {
      color: #0f172a;
      font-size: 15px;
      font-weight: 700;
      line-height: 1.4;
      word-break: break-word;
    }
    .org-rep-card--id {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
    .org-rep-id-title {
      margin: 0;
      color: #0f172a;
      font-size: 18px;
      font-weight: 700;
      line-height: 1.3;
    }
    .org-rep-id-sides {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 1rem;
      align-items: start;
    }
    .org-rep-id-side {
      display: flex;
      flex-direction: column;
      gap: 0.4rem;
      min-width: 0;
    }
    .org-rep-id-preview {
      width: 100%;
      max-width: none;
      min-height: 150px;
      max-height: 210px;
      border-radius: 12px;
      background: #eef5f1;
      border: 1px solid #d8e8df;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      padding: 0.5rem;
    }
    .org-rep-id-placeholder {
      color: #64748b;
      font-size: 13px;
      font-weight: 500;
      text-align: center;
      padding: 0.75rem;
    }
    .org-rep-id-preview .org-identity-logo,
    .org-rep-id-preview .org-doc-view--image {
      width: 100%;
      height: 100%;
      min-height: 0;
      max-height: 196px;
      border: none;
      border-radius: 8px;
      background: transparent;
      padding: 0;
      box-shadow: none;
    }
    .org-rep-id-preview .org-logo-preview {
      width: 100%;
      height: 100%;
      max-height: 196px;
      object-fit: contain;
      border-radius: 6px;
      background: transparent;
    }
    .org-rep-id-file {
      border: none;
      background: transparent;
      color: #166534;
      font: inherit;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      text-decoration: underline;
      padding: 0.75rem;
    }
    .org-rep-card--profile .org-edit-input,
    .org-rep-card--profile .org-edit-select {
      width: 100%;
    }
    @media (max-width: 900px) {
      .org-rep-layout {
        grid-template-columns: 1fr;
        padding: 1rem;
      }
    }
    @media (max-width: 560px) {
      .org-rep-id-sides {
        grid-template-columns: 1fr;
      }
    }
    .org-fields--missions {
      display: block;
      padding: 0 1.5rem 1.25rem;
    }
    .org-missions-desc {
      margin: 0 0 0.85rem;
      color: #64748b;
      font-size: 14px;
    }
    .org-missions-table-wrap {
      margin: 0 1.5rem;
      background: #fff;
      border: 1px solid #d8e8df;
      border-radius: 12px;
      box-shadow: 0 2px 12px rgba(56, 107, 87, 0.08);
      overflow-x: auto;
    }
    .org-missions-table {
      width: 100%;
      min-width: 860px;
      border-collapse: collapse;
      table-layout: fixed;
      font-size: 0.85rem;
    }
    .org-missions-table th,
    .org-missions-table td {
      padding: 8px 10px;
      font-size: 0.85rem;
      vertical-align: middle;
    }
    .org-missions-table thead th {
      padding: 12px 14px;
      background: #386b57 !important;
      color: #ffffff !important;
      font-size: 14px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      text-align: left;
      white-space: nowrap;
      border: none;
      border-bottom: 2px solid #163d30;
      border-right: none;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12);
    }
    .org-missions-table thead th:first-child {
      border-radius: 11px 0 0 0;
    }
    .org-missions-table thead th:last-child {
      border-radius: 0 11px 0 0;
    }
    .org-missions-table tbody td {
      font-weight: 400;
      color: #374151;
      text-align: left;
      word-break: break-word;
      background: #fff;
      border-bottom: 1px solid #c5d9ce;
    }
    .org-missions-table th.col-volunteers,
    .org-missions-table td.col-volunteers,
    .org-missions-table th.col-status,
    .org-missions-table td.col-status,
    .org-missions-table th.col-actions,
    .org-missions-table td.col-actions {
      text-align: center;
    }
    .org-missions-table td.col-actions {
      white-space: nowrap;
    }
    .org-missions-table td.col-mission .mission-name-link {
      display: block;
    }
    .org-missions-table .mission-name-link {
      color: #166534;
      font-size: 14px;
      font-weight: 600;
      text-transform: uppercase;
      text-decoration: none;
    }
    .org-missions-table .mission-name-link:hover {
      color: #15803d;
      text-decoration: underline;
    }
    .org-missions-table td.col-date,
    .org-missions-table td.col-created {
      font-weight: 500;
      color: #1e3a2f;
      white-space: normal;
    }
    .org-missions-table .mission-date-main {
      font-size: 12px;
      font-weight: 500;
      color: #1e3a2f;
    }
    .org-missions-table .mission-time-sub {
      font-size: 12px;
      font-weight: 400;
      color: #64748b;
      margin-top: 0.1rem;
    }
    .org-missions-table td.col-location {
      font-size: 12px;
      color: #4b5563;
    }
    .org-missions-table .volunteer-progress {
      font-size: 12px;
      font-weight: 600;
      color: #1e3a2f;
    }
    .org-missions-table .mission-action-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 6px 12px;
      border-radius: 6px;
      background: #275735;
      color: #fff;
      font-size: 12px;
      font-weight: 600;
      text-decoration: none;
      transition: background 0.2s;
    }
    .org-missions-table .mission-action-btn:hover {
      background: #1d923e;
      color: #fff;
    }
    .org-missions-table .mission-status {
      display: inline-block;
      padding: 4px 10px;
      border-radius: 999px;
      font-size: 0.78rem;
      font-weight: 600;
      line-height: 1.2;
      white-space: nowrap;
    }
    .org-missions-table .mission-status--pending { background: #FEF3C7; color: #92400E; }
    .org-missions-table .mission-status--open,
    .org-missions-table .mission-status--ongoing { background: #DBEAFE; color: #1E40AF; }
    .org-missions-table .mission-status--completed { background: #D1FAE5; color: #065F46; }
    .org-missions-table .mission-status--rejected { background: #FEE2E2; color: #991B1B; }
    .org-missions-table .mission-status--default { background: #E5E7EB; color: #374151; }
    .org-missions-table tbody tr:hover td {
      background: #eef6f1;
    }
    .org-missions-table tbody tr:nth-child(even) td {
      background: #f6faf8;
    }
    .org-missions-table tbody tr:nth-child(even):hover td {
      background: #e8f3ec;
    }
    .org-missions-table tbody tr:last-child td:first-child {
      border-radius: 0 0 0 11px;
    }
    .org-missions-table tbody tr:last-child td:last-child {
      border-radius: 0 0 11px 0;
    }
    .org-missions-empty {
      text-align: center;
      color: #64748b;
      padding: 1.75rem 1rem !important;
    }
    .org-missions-footer {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.85rem;
      margin: 0.85rem 1.5rem 0;
      font-size: 0.85rem;
      color: #64748b;
    }
    .org-missions-pagination {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem;
    }
    .org-missions-page-size-label {
      font-size: 0.85rem;
      color: #64748b;
      margin-right: 0.15rem;
    }
    .org-missions-page-size,
    .org-missions-page-btn {
      padding: 6px 12px;
      border: 1px solid #ddd;
      border-radius: 6px;
      font-size: 0.85rem;
      background: #fff;
      font-family: inherit;
    }
    .org-missions-page-btn {
      font-weight: 600;
      cursor: pointer;
      color: #1e3a2f;
    }
    .org-missions-page-btn:hover:not(:disabled) {
      background: #eef6f1;
      border-color: #86efac;
    }
    .org-missions-page-btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    .org-missions-page-nav {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
    }
    #orgMissionsPageInfo {
      font-size: 0.85rem;
      color: #64748b;
      min-width: 6rem;
      text-align: center;
    }
    .org-doc-image-preview {
      width: 72px;
      height: 72px;
      border-radius: 10px;
      object-fit: contain;
      border: 1px solid #dbe4dc;
      background: #fff;
      display: block;
      margin-left: 0;
    }
    .org-doc-meta {
      display: inline-flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 0.15rem;
      max-width: 100%;
    }
    .org-doc-meta-stack {
      display: flex;
      flex-direction: column;
      gap: 0.65rem;
      width: 100%;
    }
    .org-doc-meta-stack__item {
      padding-bottom: 0.55rem;
      border-bottom: 1px solid #eef2f0;
    }
    .org-doc-meta-stack__item:last-child {
      padding-bottom: 0;
      border-bottom: none;
    }
    .org-doc-meta__name {
      font-weight: 600;
      color: #1e293b;
      word-break: break-word;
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
    .org-doc-view--image {
      text-decoration: none;
      display: inline-block;
      line-height: 0;
    }
    .org-doc-view--image:hover .org-doc-image-preview {
      box-shadow: 0 0 0 2px rgba(22, 101, 52, 0.25);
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
    .org-edit-hint {
      display: block;
      margin-top: 0.3rem;
      font-size: 12px;
      color: #64748b;
    }
    .org-edit-select {
      appearance: auto;
      cursor: pointer;
    }
    .org-identity-logo-wrap {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 0.5rem;
      flex-shrink: 0;
    }
    .org-multi-field {
      display: flex;
      flex-direction: column;
      gap: 0.45rem;
      width: 100%;
    }
    .org-multi-field-list {
      display: flex;
      flex-direction: column;
      gap: 0.45rem;
    }
    .org-multi-field-row {
      position: relative;
      display: flex;
      align-items: center;
    }
    .org-multi-field-row .org-edit-input {
      padding-right: 2.6rem;
    }
    .org-multi-field-action {
      position: absolute;
      right: 6px;
      top: 50%;
      transform: translateY(-50%);
      width: 28px;
      height: 28px;
      border: none;
      border-radius: 8px;
      background: #ecfdf3;
      color: #166534;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 17px;
      line-height: 1;
      cursor: pointer;
      padding: 0;
    }
    .org-multi-field-action:hover {
      background: #16a34a;
      color: #fff;
    }
    .org-multi-field-action.is-remove {
      background: #fef2f2;
      color: #b91c1c;
    }
    .org-multi-field-action.is-remove:hover {
      background: #b91c1c;
      color: #fff;
    }
    .org-action:disabled { opacity: 0.6; cursor: not-allowed; }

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
    .reject-modal h2 { margin: 0 0 0.35rem; font-size: 18px; font-weight: 700; color: #0f2419; }
    .reject-modal-help { margin: 0 0 1rem; font-size: 14px; color: #64748b; line-height: 1.45; }
    .reject-modal-error {
      margin: 0.4rem 0 0;
      font-size: 13px;
      font-weight: 600;
      color: #b91c1c;
    }
    .reject-modal-error[hidden] { display: none !important; }
    .reject-modal label { display: block; font-size: 13px; font-weight: 600; color: #334155; margin-bottom: 0.4rem; }
    .reject-modal textarea {
      width: 100%; min-height: 100px; padding: 0.65rem 0.75rem;
      border: 1px solid #e2e8f0; border-radius: 10px; font-family: inherit;
      font-size: 14px; resize: vertical; box-sizing: border-box;
    }
    .reject-modal textarea:focus { outline: none; border-color: #16a34a; box-shadow: 0 0 0 3px rgba(22, 163, 74, 0.2); }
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
<body class="admin-app" data-org-id="{{ $orgId }}">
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
      <a class="nav-item active" href="/admin/dashboard#organizations"><i class="ti ti-building"></i> Organizations</a>
      <a class="nav-item" href="/admin/dashboard#missions"><i class="ti ti-target"></i> Missions</a>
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
      'pageTitle' => 'Organizations',
      'titleHref' => '/admin/dashboard#organizations',
    ])
    <div class="content">
      <section class="org-page" aria-label="Organization details">
        <div class="org-detail-toolbar">
          <div class="page-back-slot">
            <a class="page-back" href="/admin/dashboard#organizations"><i class="bi bi-arrow-left" aria-hidden="true"></i> Back</a>
          </div>
        </div>
        <div class="org-page__status" id="orgPageStatus" hidden>Loading organization…</div>
        <div class="org-page__body" id="orgPageBody" hidden></div>
        <footer class="org-page__footer" id="orgPageFooter" hidden>
          <p class="org-page__updated" id="orgPageUpdated" hidden></p>
          <div class="org-page__actions" id="orgPageActions"></div>
        </footer>
      </section>
      <script>
        (function () {
          var id = document.body.getAttribute("data-org-id") || "";
          if (!id) return;
          var key = "kalinga-admin:organization-detail:" + id;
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
          if (!html.trim() || html.toLowerCase().indexOf("loading organization") !== -1) return;
          var body = document.getElementById("orgPageBody");
          var status = document.getElementById("orgPageStatus");
          var footer = document.getElementById("orgPageFooter");
          var actions = document.getElementById("orgPageActions");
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
            var missionsTable = body.querySelector("table.org-missions-table") || document.getElementById("orgMissionsTableBody") && document.getElementById("orgMissionsTableBody").closest("table");
            if (missionsTable) {
              missionsTable.id = "orgMissionsTable";
              missionsTable.classList.add("org-missions-table");
              var colgroup = missionsTable.querySelector("colgroup");
              if (!colgroup) {
                colgroup = document.createElement("colgroup");
                missionsTable.insertBefore(colgroup, missionsTable.firstChild);
              }
              colgroup.innerHTML = '<col style="width:12%"><col style="width:12%"><col style="width:20%"><col style="width:18%"><col style="width:12%"><col style="width:12%"><col style="width:14%">';
              var thead = missionsTable.querySelector("thead");
              if (!thead) {
                thead = document.createElement("thead");
                var tbodyEl = missionsTable.querySelector("tbody");
                if (tbodyEl) missionsTable.insertBefore(thead, tbodyEl);
                else missionsTable.appendChild(thead);
              }
              thead.innerHTML = '<tr><th class="col-created" scope="col">Created At</th><th class="col-date" scope="col">Date</th><th class="col-mission" scope="col">Mission</th><th class="col-location" scope="col">Location</th><th class="col-volunteers" scope="col">Volunteers</th><th class="col-status" scope="col">Status</th><th class="col-actions" scope="col">Actions</th></tr>';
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

<div id="orgVerifySuccessModal" class="success-modal-overlay" hidden aria-modal="true" role="dialog" aria-labelledby="orgVerifySuccessTitle">
  <div class="success-modal" role="document">
    <div class="success-modal-icon" aria-hidden="true"><i class="fas fa-check-circle"></i></div>
    <h2 id="orgVerifySuccessTitle">Organization verified</h2>
    <p class="success-modal-message" id="orgVerifySuccessMessage">The organization has been verified successfully.</p>
    <button type="button" class="success-modal-confirm" id="orgVerifySuccessOk">OK</button>
  </div>
</div>

<div id="orgRejectModal" class="reject-modal-overlay" hidden aria-modal="true" role="dialog" aria-labelledby="orgRejectModalTitle">
  <div class="reject-modal" role="document">
    <h2 id="orgRejectModalTitle">Reject organization</h2>
    <p id="orgRejectModalHelp" class="reject-modal-help">Reject this organization registration? They will not be able to sign in until an administrator approves them again.</p>
    <label for="orgRejectReasonInput" id="orgRejectReasonLabel">Reason (optional)</label>
    <textarea id="orgRejectReasonInput" rows="4" placeholder="e.g. Incomplete registration details?" autocomplete="off"></textarea>
    <p id="orgRejectReasonError" class="reject-modal-error" role="alert" hidden></p>
    <div class="reject-modal-actions">
      <button type="button" class="reject-modal-cancel" id="orgRejectCancel">Cancel</button>
      <button type="button" class="reject-modal-confirm" id="orgRejectConfirm">Reject organization</button>
    </div>
  </div>
</div>
@include('partials.admin-logout-modal')
</body>
</html>
