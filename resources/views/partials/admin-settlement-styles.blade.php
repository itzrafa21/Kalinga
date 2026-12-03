<style>
  /* Admin Settlements — same type scale as org settlements; admin shell colors */
  body.admin-app.admin-settlements-app {
    margin: 0;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    background: #f5f6f8;
    height: 100vh;
    --stl-fs-title: 1.35rem;
    --stl-fw-title: 700;
    --stl-fs-sub: 0.9rem;
    --stl-fs-card-title: 1.05rem;
    --stl-fw-card-title: 600;
    --stl-fs-body: 0.88rem;
    --stl-fs-th: 0.75rem;
    --stl-fw-th: 600;
    --stl-fs-stat-label: 0.75rem;
    --stl-fw-stat-label: 600;
    --stl-fs-stat-value: 1.35rem;
    --stl-fw-stat-value: 700;
    --stl-fs-btn: 0.875rem;
    --stl-fw-btn: 600;
    --stl-fs-btn-sm: 0.75rem;
    --stl-fs-pill: 0.75rem;
    --stl-fw-pill: 600;
    --stl-fs-label: 0.82rem;
    --stl-fw-label: 600;
    --stl-fs-muted: 0.78rem;
    --stl-fs-input: 0.875rem;
  }
  .admin-settlements-app .shell {
    display: flex;
    height: 100vh;
    overflow: hidden;
  }
  .admin-settlements-app .sidebar {
    width: 210px;
    min-width: 210px;
    background: #fff;
    border-right: 1px solid #eaecef;
    display: flex;
    flex-direction: column;
    height: 100vh;
  }
  .admin-settlements-app .sb-header {
    padding: 20px 16px 16px;
    border-bottom: 1px solid #f0f2f5;
  }
  .admin-settlements-app .sb-nav {
    flex: 1;
    padding: 12px 10px;
    overflow-y: auto;
  }
  .admin-settlements-app .sb-section {
    font-size: 10px;
    color: #c8c8c8;
    padding: 10px 8px 5px;
    letter-spacing: 0.07em;
    text-transform: uppercase;
    font-weight: 500;
  }
  .admin-settlements-app .nav-item {
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 9px 11px;
    border-radius: 8px;
    font-size: 13px;
    color: #666;
    cursor: pointer;
    margin-bottom: 2px;
    text-decoration: none;
  }
  .admin-settlements-app .nav-item:hover { background: #f4f5f7; color: #222; }
  .admin-settlements-app .nav-item.active {
    background: #aaf0ba;
    color: #000;
    font-weight: 500;
  }
  .admin-settlements-app .nav-item i { font-size: 17px; }
  .admin-settlements-app .sb-footer {
    padding: 14px;
    border-top: 1px solid #f0f2f5;
  }
  .admin-settlements-app .sb-user {
    font-size: 11px;
    color: #b0b0b0;
    margin-bottom: 8px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .admin-settlements-app .logout-btn {
    display: flex;
    align-items: center;
    gap: 6px;
    width: 100%;
    padding: 9px 11px;
    border-radius: 8px;
    font-size: 13px;
    font-weight: 500;
    color: #666;
    cursor: pointer;
    background: none;
    border: none;
    font-family: inherit;
    transition: background 0.12s, color 0.12s;
  }
  .admin-settlements-app .logout-btn:hover {
    background: #f4f5f7;
    color: #222;
  }
  .admin-settlements-app .main {
    flex: 1;
    overflow-y: auto;
    background: #f5f6f8;
  }
  .admin-settlements-app .content { padding: 24px; }

  .admin-settlements-app .stl-card {
    background: #fff;
    border: 1px solid #eaecef;
    border-radius: 10px;
    padding: 1rem 1.15rem 1.1rem;
    margin-bottom: 14px;
    box-shadow: none;
  }
  .admin-settlements-app .stl-card h2 {
    margin: 0 0 0.25rem;
    font-size: var(--stl-fs-card-title);
    font-weight: var(--stl-fw-card-title);
    color: #111;
  }
  .admin-settlements-app .stl-card .sub {
    margin: 0 0 0.85rem;
    color: #6b7280;
    font-size: var(--stl-fs-sub);
    font-weight: 400;
  }

  .admin-settlements-app .stl-stats {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 12px;
    margin-bottom: 16px;
  }
  @media (max-width: 1100px) {
    .admin-settlements-app .stl-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
  @media (max-width: 576px) {
    .admin-settlements-app .stl-stats { grid-template-columns: 1fr; }
  }
  .admin-settlements-app .stl-stat {
    background: #fff;
    border: 1px solid #eaecef;
    border-radius: 10px;
    padding: 16px 18px;
  }
  .admin-settlements-app .stl-stat__label {
    margin: 0;
    font-size: var(--stl-fs-stat-label);
    color: #6b7280;
    font-weight: var(--stl-fw-stat-label);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .admin-settlements-app .stl-stat__value {
    margin: 8px 0 0;
    font-size: var(--stl-fs-stat-value);
    font-weight: var(--stl-fw-stat-value);
    color: #111;
    line-height: 1.15;
  }

  .admin-settlements-app .stl-toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 0.85rem;
  }
  .admin-settlements-app .stl-tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }
  .admin-settlements-app .stl-tab {
    min-height: 36px;
    padding: 0.35rem 0.75rem;
    border-radius: 8px;
    border: 1px solid #e5e7eb;
    background: #fff;
    color: #666;
    font: inherit;
    font-size: var(--stl-fs-btn);
    font-weight: var(--stl-fw-btn);
    cursor: pointer;
  }
  .admin-settlements-app .stl-tab.is-active {
    background: #16a34a;
    border-color: #16a34a;
    color: #fff;
  }
  .admin-settlements-app .stl-search {
    min-height: 40px;
    border: 1px solid #e5e7eb;
    border-radius: 8px;
    padding: 0.45rem 0.75rem;
    font-size: var(--stl-fs-input);
    font-weight: 400;
    min-width: min(240px, 100%);
  }
  .admin-settlements-app .stl-toolbar .toolbar-filter {
    width: auto;
    min-width: 160px;
    min-height: 40px;
    font-size: var(--stl-fs-input);
    font-weight: 400;
    padding: 0.45rem 0.75rem;
  }

  .admin-settlements-app .stl-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.35rem;
    min-height: 40px;
    padding: 0.5rem 0.9rem;
    border-radius: 8px;
    border: none;
    font: inherit;
    font-size: var(--stl-fs-btn);
    font-weight: var(--stl-fw-btn);
    cursor: pointer;
    text-decoration: none;
    white-space: nowrap;
  }
  .admin-settlements-app .stl-btn--sm {
    min-height: 0;
    height: auto;
    padding: 0.28rem 0.6rem;
    font-size: var(--stl-fs-btn-sm);
    font-weight: var(--stl-fw-btn);
    border-radius: 6px;
    gap: 0.25rem;
    line-height: 1.15;
  }
  .admin-settlements-app .stl-btn--primary {
    background: #16a34a;
    color: #fff;
  }
  .admin-settlements-app .stl-btn--primary:hover { background: #15803d; color: #fff; }
  .admin-settlements-app .stl-btn--secondary {
    background: #fff;
    color: #374151;
    border: 1px solid #e5e7eb;
  }
  .admin-settlements-app .stl-btn--ghost {
    background: #fff;
    color: #16a34a;
    border: 1px solid #86efac;
  }
  .admin-settlements-app .stl-btn--danger {
    background: #fff;
    color: #b91c1c;
    border: 1px solid #fecaca;
  }
  .admin-settlements-app .stl-btn:disabled { opacity: 0.65; cursor: wait; }

  .admin-settlements-app .stl-table-wrap { overflow-x: auto; }
  .admin-settlements-app .stl-table {
    width: 100%;
    border-collapse: collapse;
    min-width: 760px;
    font-size: var(--stl-fs-body);
    font-weight: 400;
  }
  .admin-settlements-app .stl-table th,
  .admin-settlements-app .stl-table td {
    padding: 0.75rem 0.8rem;
    border-bottom: 1px solid #c5d9ce;
    text-align: left;
    vertical-align: middle;
  }
  .admin-settlements-app .stl-table thead th {
    background: #386b57;
    color: #fff;
    font-size: var(--stl-fs-th);
    font-weight: var(--stl-fw-th);
    letter-spacing: 0.04em;
    text-transform: uppercase;
    border-bottom: 2px solid #163d30;
  }
  .admin-settlements-app .stl-table td strong { font-weight: 600; }
  .admin-settlements-app .stl-table .small.text-muted,
  .admin-settlements-app .stl-table .text-muted {
    font-size: var(--stl-fs-muted);
    font-weight: 400;
  }
  .admin-settlements-app .stl-table tbody tr:hover td { background: #f0fdf4; }

  .admin-settlements-app .stl-pill {
    display: inline-flex;
    align-items: center;
    min-height: 26px;
    padding: 0.15rem 0.6rem;
    border-radius: 999px;
    font-size: var(--stl-fs-pill);
    font-weight: var(--stl-fw-pill);
  }
  .admin-settlements-app .stl-pill--pending { background: #fef3c7; color: #92400e; }
  .admin-settlements-app .stl-pill--approved { background: #dbeafe; color: #1e40af; }
  .admin-settlements-app .stl-pill--sent { background: #dcfce7; color: #166534; }
  .admin-settlements-app .stl-pill--rejected { background: #fee2e2; color: #991b1b; }
  .admin-settlements-app .stl-pill--cancelled { background: #f3f4f6; color: #4b5563; }

  .admin-settlements-app .stl-empty,
  .admin-settlements-app .stl-error {
    text-align: center;
    padding: 1.5rem 1rem;
    color: #6b7280;
  }
  .admin-settlements-app .stl-skel {
    display: block;
    height: 12px;
    border-radius: 6px;
    background: linear-gradient(90deg, #e5e7eb, #f3f4f6, #e5e7eb);
    background-size: 200% 100%;
    animation: adminStlShimmer 1.1s infinite linear;
  }
  @keyframes adminStlShimmer {
    0% { background-position: 200% 0; }
    100% { background-position: -200% 0; }
  }

  .admin-settlements-app .stl-label {
    display: block;
    font-size: var(--stl-fs-label);
    font-weight: var(--stl-fw-label);
    color: #374151;
    margin-bottom: 0.35rem;
  }
  .admin-settlements-app .stl-input,
  .admin-settlements-app .stl-select,
  .admin-settlements-app .stl-textarea {
    width: 100%;
    min-height: 40px;
    border: 1px solid #e5e7eb;
    border-radius: 8px;
    padding: 0.5rem 0.75rem;
    font: inherit;
    font-size: var(--stl-fs-input);
    font-weight: 400;
    box-sizing: border-box;
    background: #fff;
  }
  .admin-settlements-app .stl-textarea { min-height: 88px; resize: vertical; }
  .admin-settlements-app .stl-field { margin-bottom: 0.85rem; }
  .admin-settlements-app .stl-field-error {
    color: #b91c1c;
    font-size: 0.8rem;
    margin-top: 0.3rem;
    min-height: 1.1rem;
  }

  .admin-settlements-app .stl-board-col--pending {
    background: #fffbeb;
    border-color: #f59e0b;
  }
  .admin-settlements-app .stl-board-col--pending h3 { color: #92400e; }
  .admin-settlements-app .stl-board-col--pending .stl-board-dot { background: #f59e0b; }
  .admin-settlements-app .stl-board-col--pending .stl-board-card {
    border-color: #fcd34d;
    border-left: 3px solid #f59e0b;
  }

  .admin-settlements-app .stl-board-col--approved {
    background: #eff6ff;
    border-color: #3b82f6;
  }
  .admin-settlements-app .stl-board-col--approved h3 { color: #1e40af; }
  .admin-settlements-app .stl-board-col--approved .stl-board-dot { background: #3b82f6; }
  .admin-settlements-app .stl-board-col--approved .stl-board-card {
    border-color: #93c5fd;
    border-left: 3px solid #3b82f6;
  }

  .admin-settlements-app .stl-board-col--sent {
    background: #f0fdf4;
    border-color: #22c55e;
  }
  .admin-settlements-app .stl-board-col--sent h3 { color: #166534; }
  .admin-settlements-app .stl-board-col--sent .stl-board-dot { background: #22c55e; }
  .admin-settlements-app .stl-board-col--sent .stl-board-card {
    border-color: #86efac;
    border-left: 3px solid #22c55e;
  }

  .admin-settlements-app .stl-board-col--rejected {
    background: #fef2f2;
    border-color: #ef4444;
  }
  .admin-settlements-app .stl-board-col--rejected h3 { color: #991b1b; }
  .admin-settlements-app .stl-board-col--rejected .stl-board-dot { background: #ef4444; }
  .admin-settlements-app .stl-board-col--rejected .stl-board-card {
    border-color: #fca5a5;
    border-left: 3px solid #ef4444;
  }

  .admin-settlements-app .stl-board-dot {
    display: inline-block;
    width: 0.55rem;
    height: 0.55rem;
    border-radius: 999px;
    margin-right: 0.4rem;
    vertical-align: middle;
  }
  .admin-settlements-app .stl-board-empty {
    color: #94a3b8;
    font-size: 0.82rem;
  }

  .admin-settlements-app .stl-board {
    display: grid;
    grid-template-columns: repeat(4, minmax(180px, 1fr));
    gap: 12px;
    overflow-x: auto;
  }
  .admin-settlements-app .stl-board-col {
    background: #fff;
    border: 1px solid #eaecef;
    border-radius: 10px;
    min-width: 200px;
    padding: 0.65rem;
  }
  .admin-settlements-app .stl-board-col h3 {
    margin: 0 0 0.65rem;
    font-size: var(--stl-fs-stat-label);
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: #6b7280;
    font-weight: var(--stl-fw-stat-label);
  }
  .admin-settlements-app .stl-board-card {
    display: block;
    text-decoration: none;
    color: inherit;
    background: #fff;
    border: 1px solid #e5e7eb;
    border-radius: 8px;
    padding: 0.7rem;
    margin-bottom: 0.55rem;
    transition: box-shadow 0.12s ease, transform 0.12s ease;
  }
  .admin-settlements-app .stl-board-card:hover {
    box-shadow: 0 4px 12px rgba(15, 23, 42, 0.08);
    transform: translateY(-1px);
  }
  .admin-settlements-app .stl-board-card strong {
    display: block;
    font-size: var(--stl-fs-body);
    font-weight: 600;
  }
  .admin-settlements-app .stl-board-card .meta {
    color: #6b7280;
    font-size: var(--stl-fs-muted);
    font-weight: 400;
    margin-top: 0.25rem;
  }

  .admin-settlements-app .stl-checks { list-style: none; margin: 0; padding: 0; }
  .admin-settlements-app .stl-checks li {
    display: flex;
    gap: 0.5rem;
    align-items: flex-start;
    padding: 0.4rem 0;
    font-size: var(--stl-fs-body);
    font-weight: 400;
  }
  .admin-settlements-app .stl-checks .ok { color: #166534; }
  .admin-settlements-app .stl-checks .bad { color: #b91c1c; }

  .admin-settlements-app .stl-modal-overlay {
    position: fixed;
    inset: 0;
    background: rgba(15, 23, 42, 0.45);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 10000;
    padding: 1rem;
  }
  .admin-settlements-app .stl-modal-overlay[hidden] { display: none !important; }
  .admin-settlements-app .stl-modal {
    width: min(440px, 100%);
    background: #fff;
    border-radius: 10px;
    padding: 1.2rem;
    box-shadow: 0 20px 50px rgba(0,0,0,0.2);
  }
  .admin-settlements-app .stl-modal h2 {
    margin: 0 0 0.5rem;
    font-size: var(--stl-fs-card-title);
    font-weight: var(--stl-fw-card-title);
  }
  .admin-settlements-app .stl-modal p {
    margin: 0 0 1rem;
    color: #4b5563;
    font-size: var(--stl-fs-body);
    font-weight: 400;
  }
  .admin-settlements-app .stl-modal-actions {
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
    flex-wrap: wrap;
  }

  .admin-settlements-app .stl-badge-count {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 1.25rem;
    height: 1.25rem;
    padding: 0 0.35rem;
    margin-left: 0.35rem;
    border-radius: 999px;
    background: #dc2626;
    color: #fff;
    font-size: 0.7rem;
    font-weight: 800;
  }
  .admin-settlements-app .stl-toast {
    position: fixed;
    right: 1rem;
    bottom: 1rem;
    z-index: 9999;
    min-width: 220px;
    max-width: min(420px, calc(100vw - 2rem));
    padding: 0.85rem 1rem;
    border-radius: 10px;
    background: #111827;
    color: #fff;
    font-size: var(--stl-fs-body);
    font-weight: 600;
    box-shadow: 0 10px 30px rgba(0,0,0,0.18);
    opacity: 0;
    transform: translateY(8px);
    pointer-events: none;
    transition: opacity .2s, transform .2s;
  }
  .admin-settlements-app .stl-toast.is-visible { opacity: 1; transform: translateY(0); }
  .admin-settlements-app .stl-toast--error { background: #991b1b; }

  .admin-settlements-app .page-title {
    margin: 0;
    font-size: var(--stl-fs-title);
    font-weight: var(--stl-fw-title);
    color: #111;
  }
  .admin-settlements-app .page-sub {
    margin: 0.3rem 0 0;
    color: #6b7280;
    font-size: var(--stl-fs-sub);
    font-weight: 400;
  }
  .admin-settlements-app .review-grid {
    display: grid;
    grid-template-columns: 1.2fr 0.9fr;
    gap: 14px;
  }
  @media (max-width: 960px) {
    .admin-settlements-app .review-grid { grid-template-columns: 1fr; }
  }
  .admin-settlements-app .detail-kv {
    display: grid;
    grid-template-columns: 150px 1fr;
    gap: 0.4rem 0.75rem;
    font-size: var(--stl-fs-body);
  }
  .admin-settlements-app .detail-kv dt { color: #6b7280; font-weight: 400; }
  .admin-settlements-app .detail-kv dd { margin: 0; font-weight: 600; color: #111; }
</style>
