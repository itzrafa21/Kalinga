{{-- Organization Settlements UI (mint org shell) — separate from admin styles --}}
<style>
  :root {
    --stl-green: #14532d;
    --stl-green-hover: #0f3d22;
    --stl-page: #ecfdf3;
    --stl-card: #ffffff;
    --stl-border: #d1e7dd;
    --stl-muted: #6b7280;
    --stl-text: #111827;
    /* Shared settlement type scale (org + admin) */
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
  .page-top h1,
  .stl-page-title {
    margin: 0 0 0.25rem;
    font-size: var(--stl-fs-title);
    font-weight: var(--stl-fw-title);
    color: var(--stl-green);
  }
  .page-top p,
  .stl-page-sub {
    margin: 0;
    color: var(--stl-muted);
    font-size: var(--stl-fs-sub);
    font-weight: 400;
  }
  .detail-kv {
    display: grid;
    grid-template-columns: 150px 1fr;
    gap: 0.4rem 0.75rem;
    font-size: var(--stl-fs-body);
  }
  .detail-kv dt { color: var(--stl-muted); font-weight: 400; }
  .detail-kv dd { margin: 0; color: var(--stl-text); font-weight: 600; }
  .stl-table .small.text-muted,
  .stl-table .text-muted {
    font-size: var(--stl-fs-muted);
    font-weight: 400;
  }
  .stl-page-wrap { background: var(--stl-page); }
  .stl-card {
    background: var(--stl-card);
    border: 1px solid var(--stl-border);
    border-radius: 14px;
    padding: 1.15rem 1.2rem;
    margin-bottom: 1rem;
  }
  .stl-card h2 { margin: 0 0 0.35rem; font-size: var(--stl-fs-card-title); font-weight: var(--stl-fw-card-title); color: var(--stl-text); }
  .stl-card .sub { margin: 0 0 1rem; color: var(--stl-muted); font-size: var(--stl-fs-sub); font-weight: 400; }
  .stl-stats {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 0.85rem;
    margin-bottom: 1rem;
  }
  @media (max-width: 960px) {
    .stl-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
  @media (max-width: 560px) {
    .stl-stats { grid-template-columns: 1fr; }
  }
  .stl-stat {
    background: var(--stl-card);
    border: 1px solid var(--stl-border);
    border-radius: 14px;
    padding: 1rem 1.1rem;
  }
  .stl-stat__label {
    margin: 0;
    font-size: var(--stl-fs-stat-label);
    font-weight: var(--stl-fw-stat-label);
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--stl-muted);
  }
  .stl-stat__value {
    margin: 0.35rem 0 0;
    font-size: var(--stl-fs-stat-value);
    font-weight: var(--stl-fw-stat-value);
    color: var(--stl-green);
    line-height: 1.15;
  }
  .stl-stat__hint { margin: 0.25rem 0 0; font-size: var(--stl-fs-muted); color: var(--stl-muted); font-weight: 400; }
  .stl-banner {
    display: flex;
    gap: 0.75rem;
    align-items: flex-start;
    background: #f0fdf4;
    border: 1px solid #86efac;
    border-radius: 12px;
    padding: 0.9rem 1rem;
    margin-bottom: 1rem;
    color: #14532d;
    font-size: var(--stl-fs-body);
    font-weight: 400;
    line-height: 1.45;
  }
  .stl-banner i { margin-top: 0.15rem; }
  .stl-toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 0.85rem;
  }
  .stl-tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }
  .stl-tab {
    min-height: 44px;
    padding: 0.45rem 0.85rem;
    border-radius: 999px;
    border: 1px solid #d1d5db;
    background: #fff;
    color: #374151;
    font: inherit;
    font-weight: var(--stl-fw-btn);
    font-size: var(--stl-fs-btn);
    cursor: pointer;
  }
  .stl-tab.is-active {
    background: var(--stl-green);
    border-color: var(--stl-green);
    color: #fff;
  }
  .stl-tab:focus-visible, .stl-btn:focus-visible, .stl-input:focus-visible, .stl-select:focus-visible, .stl-textarea:focus-visible {
    outline: 3px solid rgba(20, 83, 45, 0.35);
    outline-offset: 2px;
  }
  .stl-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.4rem;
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
  .stl-btn:disabled { opacity: 0.65; cursor: wait; }
  .stl-btn--sm {
    min-height: 0;
    height: auto;
    padding: 0.28rem 0.6rem;
    font-size: var(--stl-fs-btn-sm);
    font-weight: var(--stl-fw-btn);
    border-radius: 6px;
    gap: 0.25rem;
    line-height: 1.15;
  }
  .stl-btn--sm i {
    font-size: 0.7rem;
  }
  .stl-btn--primary { background: var(--stl-green); color: #fff; }
  .stl-btn--primary:hover { background: var(--stl-green-hover); color: #fff; }
  .stl-btn--secondary {
    background: #fff;
    color: #374151;
    border: 1px solid #d1d5db;
  }
  .stl-btn--danger {
    background: #fff;
    color: #b91c1c;
    border: 1px solid #fecaca;
  }
  .stl-btn--ghost {
    background: transparent;
    color: var(--stl-green);
    border: 1px solid #86efac;
  }
  .stl-table-wrap { overflow-x: auto; -webkit-overflow-scrolling: touch; }
  .stl-table {
    width: 100%;
    border-collapse: collapse;
    min-width: 720px;
    font-size: var(--stl-fs-body);
    font-weight: 400;
  }
  .stl-table th, .stl-table td {
    padding: 0.75rem 0.8rem;
    border-bottom: 1px solid #e5e7eb;
    text-align: left;
    vertical-align: middle;
  }
  .stl-table thead th {
    background: #14532d;
    color: #fff;
    font-size: var(--stl-fs-th);
    letter-spacing: 0.04em;
    text-transform: uppercase;
    font-weight: var(--stl-fw-th);
  }
  .stl-table td strong { font-weight: 600; }
  .stl-pill {
    display: inline-flex;
    align-items: center;
    min-height: 26px;
    padding: 0.15rem 0.6rem;
    border-radius: 999px;
    font-size: var(--stl-fs-pill);
    font-weight: var(--stl-fw-pill);
  }
  .stl-pill--pending { background: #fef3c7; color: #92400e; }
  .stl-pill--approved { background: #dbeafe; color: #1e40af; }
  .stl-pill--sent { background: #dcfce7; color: #166534; }
  .stl-pill--rejected { background: #fee2e2; color: #991b1b; }
  .stl-pill--cancelled { background: #f3f4f6; color: #4b5563; }
  .stl-empty, .stl-error {
    text-align: center;
    padding: 2rem 1rem;
    color: var(--stl-muted);
  }
  .stl-empty__icon { font-size: 1.8rem; color: #86efac; margin-bottom: 0.5rem; }
  .stl-empty h3, .stl-error p { color: var(--stl-text); }
  .stl-skel {
    display: block;
    height: 12px;
    border-radius: 6px;
    background: linear-gradient(90deg, #e5e7eb, #f3f4f6, #e5e7eb);
    background-size: 200% 100%;
    animation: stlShimmer 1.1s infinite linear;
  }
  @keyframes stlShimmer {
    0% { background-position: 200% 0; }
    100% { background-position: -200% 0; }
  }
  .stl-form-layout {
    display: grid;
    grid-template-columns: minmax(0, 1.4fr) minmax(260px, 0.8fr);
    gap: 1rem;
    align-items: start;
  }
  @media (max-width: 900px) {
    .stl-form-layout { grid-template-columns: 1fr; }
  }
  .stl-label {
    display: block;
    font-size: var(--stl-fs-label);
    font-weight: var(--stl-fw-label);
    color: #374151;
    margin-bottom: 0.35rem;
  }
  .stl-input, .stl-select, .stl-textarea {
    width: 100%;
    min-height: 40px;
    border: 1px solid #d1d5db;
    border-radius: 8px;
    padding: 0.5rem 0.75rem;
    font: inherit;
    font-size: var(--stl-fs-input);
    font-weight: 400;
    box-sizing: border-box;
    background: #fff;
  }
  .stl-textarea { min-height: 96px; resize: vertical; }
  .stl-field { margin-bottom: 0.9rem; }
  .stl-field-error { color: #b91c1c; font-size: 0.8rem; margin-top: 0.3rem; min-height: 1.1rem; }
  .stl-inline-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 0.45rem; }
  .stl-chip-btn {
    min-height: 36px;
    padding: 0.25rem 0.7rem;
    border-radius: 999px;
    border: 1px solid #86efac;
    background: #f0fdf4;
    color: #14532d;
    font: inherit;
    font-size: var(--stl-fs-btn-sm);
    font-weight: var(--stl-fw-btn);
    cursor: pointer;
  }
  .stl-balance-summary {
    background: #f8fffb;
    border: 1px solid #bbf7d0;
    border-radius: 12px;
    padding: 1rem;
  }
  .stl-balance-summary h3 { margin: 0 0 0.75rem; font-size: var(--stl-fs-card-title); font-weight: var(--stl-fw-card-title); }
  .stl-balance-row {
    display: flex;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.35rem 0;
    font-size: var(--stl-fs-body);
    font-weight: 400;
  }
  .stl-balance-row--remain {
    border-top: 1px dashed #86efac;
    margin-top: 0.35rem;
    padding-top: 0.65rem;
    font-weight: 600;
  }
  .stl-next {
    margin-top: 1rem;
    font-size: var(--stl-fs-body);
    font-weight: 400;
    color: #374151;
    line-height: 1.5;
  }
  .stl-next ol { margin: 0.4rem 0 0; padding-left: 1.15rem; }
  .stl-timeline { list-style: none; margin: 0; padding: 0; }
  .stl-timeline li {
    position: relative;
    padding: 0 0 1rem 1.4rem;
    border-left: 2px solid #d1d5db;
    margin-left: 0.4rem;
  }
  .stl-timeline li:last-child { border-left-color: transparent; padding-bottom: 0; }
  .stl-timeline li::before {
    content: "";
    position: absolute;
    left: -7px;
    top: 0.15rem;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: #d1d5db;
  }
  .stl-timeline li.is-done::before { background: #16a34a; }
  .stl-timeline li.is-current::before { background: #2563eb; box-shadow: 0 0 0 3px #dbeafe; }
  .stl-timeline strong { display: block; color: var(--stl-text); font-weight: 600; font-size: var(--stl-fs-body); }
  .stl-timeline span { color: var(--stl-muted); font-size: var(--stl-fs-muted); font-weight: 400; }
  .stl-toast {
    position: fixed;
    right: 1rem;
    bottom: 1rem;
    z-index: 9999;
    min-width: 220px;
    max-width: min(420px, calc(100vw - 2rem));
    padding: 0.85rem 1rem;
    border-radius: 12px;
    background: #14532d;
    color: #fff;
    font-size: var(--stl-fs-body);
    font-weight: 600;
    box-shadow: 0 10px 30px rgba(0,0,0,0.18);
    opacity: 0;
    transform: translateY(8px);
    pointer-events: none;
    transition: opacity .2s, transform .2s;
  }
  .stl-toast.is-visible { opacity: 1; transform: translateY(0); }
  .stl-toast--error { background: #991b1b; }
  .stl-board {
    display: grid;
    grid-template-columns: repeat(4, minmax(180px, 1fr));
    gap: 0.75rem;
    overflow-x: auto;
  }
  .stl-board-col {
    background: #f8fffb;
    border: 1px solid var(--stl-border);
    border-radius: 12px;
    min-width: 200px;
    padding: 0.65rem;
  }
  .stl-board-col h3 {
    margin: 0 0 0.65rem;
    font-size: var(--stl-fs-stat-label);
    font-weight: var(--stl-fw-stat-label);
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--stl-muted);
  }
  .stl-board-card {
    background: #fff;
    border: 1px solid #e5e7eb;
    border-radius: 10px;
    padding: 0.7rem;
    margin-bottom: 0.55rem;
  }
  .stl-board-card strong { display: block; font-size: var(--stl-fs-body); font-weight: 600; }
  .stl-board-card .meta { color: var(--stl-muted); font-size: var(--stl-fs-muted); font-weight: 400; margin-top: 0.25rem; }
  .stl-checks { list-style: none; margin: 0; padding: 0; }
  .stl-checks li {
    display: flex;
    gap: 0.5rem;
    align-items: flex-start;
    padding: 0.45rem 0;
    font-size: var(--stl-fs-body);
    font-weight: 400;
  }
  .stl-checks .ok { color: #166534; }
  .stl-checks .bad { color: #b91c1c; }
  .stl-modal-overlay {
    position: fixed; inset: 0; background: rgba(15, 23, 42, 0.45);
    display: flex; align-items: center; justify-content: center;
    z-index: 10000; padding: 1rem;
  }
  .stl-modal-overlay[hidden] { display: none !important; }
  .stl-modal {
    width: min(440px, 100%);
    background: #fff;
    border-radius: 14px;
    padding: 1.2rem;
    box-shadow: 0 20px 50px rgba(0,0,0,0.2);
  }
  .stl-modal h2 { margin: 0 0 0.5rem; font-size: var(--stl-fs-card-title); font-weight: var(--stl-fw-card-title); }
  .stl-modal p { margin: 0 0 1rem; color: #4b5563; font-size: var(--stl-fs-body); font-weight: 400; }
  .stl-modal-actions { display: flex; justify-content: flex-end; gap: 0.5rem; flex-wrap: wrap; }
  .stl-search,
  .toolbar-filter {
    min-height: 40px;
    border: 1px solid #d1d5db;
    border-radius: 8px;
    padding: 0.45rem 0.75rem;
    font: inherit;
    font-size: var(--stl-fs-input);
    font-weight: 400;
    background: #fff;
    color: var(--stl-text);
  }
  .stl-search { min-width: min(260px, 100%); }
  .toolbar-filter { min-width: 160px; }
  .stl-badge-count {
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
</style>
