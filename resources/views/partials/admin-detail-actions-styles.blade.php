<style>
  /* Shared admin detail page footer actions (Edit details, Save, Verify, …) */
  body.admin-app .org-page__footer {
    padding: 1rem 1.5rem;
    border-top: 1px solid #eee;
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    justify-content: flex-end;
    align-items: center;
    flex-shrink: 0;
    background: #fff;
  }
  body.admin-app .org-page__footer[hidden] {
    display: none !important;
  }
  body.admin-app .org-page__actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.65rem;
    align-items: center;
    justify-content: flex-end;
    margin-left: auto;
  }
  body.admin-app .org-action {
    border-radius: 8px;
    padding: 0.65rem 1.15rem;
    font-weight: 600;
    font-size: 14px;
    cursor: pointer;
    font-family: inherit;
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    text-decoration: none;
    line-height: 1.2;
  }
  body.admin-app .org-action:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
  body.admin-app .org-action--edit {
    background: #166534;
    color: #fff;
    border: none;
  }
  body.admin-app .org-action--edit:hover {
    background: #14532d;
    color: #fff;
  }
  body.admin-app .org-action--save,
  body.admin-app .org-action--verify {
    background: #16a34a;
    color: #fff;
    border: none;
  }
  body.admin-app .org-action--save:hover,
  body.admin-app .org-action--verify:hover {
    background: #15803d;
    color: #fff;
  }
  body.admin-app .org-action--reject {
    background: #fff;
    color: #dc2626;
    border: 1px solid #fca5a5;
  }
  body.admin-app .org-action--reject:hover {
    background: #fef2f2;
  }
  body.admin-app .org-action--ghost {
    background: #fff;
    color: #334155;
    border: 1px solid #cbd5e1;
  }
  body.admin-app .org-action--ghost:hover {
    background: #f8fafc;
  }
</style>
