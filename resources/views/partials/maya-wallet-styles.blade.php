<style>
  .maya-wallet-card {
    position: relative;
    background: #fff;
    border: 1px solid #d8e8df;
    border-radius: 14px;
    padding: 1.15rem 1.25rem 1.25rem;
    box-shadow: 0 2px 12px rgba(56, 107, 87, 0.08);
    margin-bottom: 1.15rem;
  }
  .maya-wallet-card:has(.maya-wallet-manage-btn),
  .maya-wallet-card:has(.maya-wallet-link-btn),
  .maya-wallet-card:has(.btn-primary) {
    padding-bottom: 3.5rem;
  }
  .maya-wallet-card__row {
    display: flex;
    align-items: center;
    gap: 0.85rem;
    flex-wrap: wrap;
  }
  .maya-wallet-card__icon {
    width: 42px;
    height: 42px;
    border-radius: 12px;
    background: #ecfdf5;
    color: #166534;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 1.25rem;
    flex-shrink: 0;
  }
  .maya-wallet-card__copy { flex: 1 1 auto; min-width: 0; }
  .maya-wallet-card__title {
    font-weight: 700;
    color: #14532d;
    font-size: 1rem;
  }
  .maya-wallet-card__sub {
    color: #6b7280;
    font-size: 0.9rem;
    margin-top: 0.15rem;
  }
  .maya-wallet-badge {
    display: inline-flex;
    align-items: center;
    padding: 0.28rem 0.7rem;
    border-radius: 999px;
    font-size: 0.78rem;
    font-weight: 700;
    background: #e5e7eb;
    color: #374151;
  }
  .maya-wallet-badge--unlinked { background: #e5e7eb; color: #4b5563; }
  .maya-wallet-badge--pending { background: #ffedd5; color: #9a3412; }
  .maya-wallet-badge--verified { background: #dcfce7; color: #166534; }
  .maya-wallet-badge--rejected { background: #fee2e2; color: #991b1b; }
  .maya-wallet-card__help {
    margin: 0.85rem 0 0;
    color: #4b5563;
    font-size: 0.92rem;
    line-height: 1.45;
  }
  .maya-wallet-card .btn-primary,
  .maya-wallet-link-btn {
    position: absolute;
    right: 1rem;
    bottom: 0.85rem;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.4rem;
    width: auto;
    margin: 0;
    border: none;
    border-radius: 10px;
    padding: 0.7rem 1.05rem;
    font-weight: 650;
    font-size: 0.92rem;
    font-family: inherit;
    cursor: pointer;
    background: #166534;
    color: #fff;
    line-height: 1.2;
    white-space: nowrap;
  }
  .maya-wallet-manage-btn {
    position: absolute;
    right: 1rem;
    bottom: 0.85rem;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.3rem;
    width: auto;
    margin: 0;
    border: 1px solid #166534;
    border-radius: 8px;
    padding: 0.35rem 0.7rem;
    font-weight: 650;
    font-size: 0.78rem;
    font-family: inherit;
    cursor: pointer;
    background: #fff;
    color: #166534;
    line-height: 1.2;
  }
  .maya-wallet-card .btn-primary:hover,
  .maya-wallet-link-btn:hover {
    background: #14532d;
    color: #fff;
  }
  .maya-wallet-manage-btn:hover {
    background: #f0fdf4;
    color: #14532d;
    border-color: #14532d;
  }
  .maya-wallet-card .btn-primary:disabled,
  .maya-wallet-link-btn:disabled,
  .btn-primary.is-disabled {
    opacity: 0.55;
    pointer-events: none;
    cursor: not-allowed;
    background: #d1d5db;
    color: #6b7280;
    border-color: #d1d5db;
  }

  .maya-link-modal-overlay {
    position: fixed;
    inset: 0;
    background: rgba(15, 36, 25, 0.55);
    display: none;
    align-items: center;
    justify-content: center;
    z-index: 2200;
    padding: 1rem;
  }
  .maya-link-modal-overlay.is-open { display: flex; }
  .maya-link-modal-overlay[hidden] { display: none !important; }
  .maya-link-modal {
    width: min(100%, 480px);
    background: #fff;
    border-radius: 16px;
    padding: 1.35rem 1.4rem 1.25rem;
    box-shadow: 0 18px 50px rgba(15, 23, 42, 0.22);
  }
  .maya-link-modal__head {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
    align-items: flex-start;
    margin-bottom: 1.1rem;
  }
  .maya-link-modal__head h2 {
    margin: 0 0 0.35rem;
    font-size: 1.25rem;
    color: #111827;
  }
  .maya-link-modal__sub {
    margin: 0;
    color: #6b7280;
    font-size: 0.9rem;
    line-height: 1.4;
  }
  .maya-link-modal__brand {
    font-weight: 800;
    color: #00a651;
    letter-spacing: -0.02em;
    font-size: 1.15rem;
  }
  .maya-link-field {
    display: block;
    margin-bottom: 0.9rem;
  }
  .maya-link-field > span {
    display: block;
    font-weight: 650;
    color: #374151;
    font-size: 0.88rem;
    margin-bottom: 0.4rem;
  }
  .maya-link-field input[type="text"],
  .maya-link-field input[type="tel"] {
    width: 100%;
    border: 1px solid #d1d5db;
    border-radius: 10px;
    padding: 0.65rem 0.8rem;
    font: inherit;
    color: #111827;
    background: #fff;
  }
  .maya-link-field input:focus {
    outline: none;
    border-color: #16a34a;
    box-shadow: 0 0 0 3px rgba(22, 163, 74, 0.15);
  }
  .maya-proof-dropzone {
    width: 100%;
    border: 1.5px dashed #cbd5e1;
    border-radius: 12px;
    background: #f8fafc;
    padding: 1.15rem 1rem;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.25rem;
    cursor: pointer;
    font: inherit;
    color: #334155;
  }
  .maya-proof-dropzone:hover { background: #f1f5f9; }
  .maya-proof-dropzone i { font-size: 1.5rem; color: #64748b; }
  .maya-proof-dropzone strong { font-size: 0.92rem; }
  .maya-proof-dropzone span { font-size: 0.8rem; color: #94a3b8; }
  .maya-link-error {
    color: #b91c1c;
    font-size: 0.88rem;
    margin: 0 0 0.75rem;
  }
  .maya-link-actions {
    display: flex;
    justify-content: flex-end;
    gap: 0.65rem;
    flex-wrap: wrap;
  }
  .maya-btn {
    border-radius: 10px;
    padding: 0.65rem 1.05rem;
    font-weight: 650;
    font-family: inherit;
    cursor: pointer;
    border: 1px solid transparent;
  }
  .maya-btn--ghost {
    background: #fff;
    border-color: #cbd5e1;
    color: #475569;
  }
  .maya-btn--primary {
    background: #166534;
    color: #fff;
  }
  .maya-btn--primary:disabled {
    background: #d1d5db;
    color: #fff;
    cursor: not-allowed;
  }

  .org-nav-group { margin-bottom: 2px; }
  .org-nav-group__toggle {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 9px 11px;
    border-radius: 8px;
    font-size: 13px;
    color: #666;
    background: none;
    border: none;
    font-family: inherit;
    cursor: pointer;
    text-align: left;
  }
  .org-nav-group__toggle:hover { background: #f4f5f7; color: #222; }
  .org-nav-group__toggle.is-active {
    background: #aaf0ba;
    color: #000;
    font-weight: 500;
  }
  .org-nav-group__toggle .org-nav-chevron {
    margin-left: auto;
    font-size: 12px;
    transition: transform 0.15s ease;
  }
  .org-nav-group.is-open .org-nav-chevron { transform: rotate(180deg); }
  .org-nav-group__menu {
    display: none;
    padding: 2px 0 6px 1.35rem;
  }
  .org-nav-group.is-open .org-nav-group__menu { display: block; }
  .org-nav-group__menu a {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 7px 10px;
    border-radius: 8px;
    font-size: 12.5px;
    color: #555;
    text-decoration: none;
    margin-bottom: 2px;
  }
  .org-nav-group__menu a:hover { background: #f4f5f7; color: #222; }
  .org-nav-group__menu a.active {
    color: #166534;
    font-weight: 650;
    background: #f0fdf4;
  }

  html[data-theme="dark"] .maya-wallet-card {
    background: #0f172a;
    border-color: #334155;
  }
  html[data-theme="dark"] .maya-wallet-card__title { color: #86efac; }
  html[data-theme="dark"] .maya-wallet-card__sub,
  html[data-theme="dark"] .maya-wallet-card__help { color: #94a3b8; }
  html[data-theme="dark"] .maya-link-modal { background: #0f172a; color: #e2e8f0; }
  html[data-theme="dark"] .maya-link-modal__head h2 { color: #f8fafc; }
  html[data-theme="dark"] .maya-link-field input {
    background: #1e293b;
    border-color: #475569;
    color: #e2e8f0;
  }
  html[data-theme="dark"] .maya-proof-dropzone {
    background: #1e293b;
    border-color: #475569;
    color: #cbd5e1;
  }
  html[data-theme="dark"] .org-nav-group__toggle.is-active {
    background: #14532d;
    color: #ecfdf5;
  }
  html[data-theme="dark"] .org-nav-group__menu a.active {
    background: #14532d;
    color: #bbf7d0;
  }
</style>
