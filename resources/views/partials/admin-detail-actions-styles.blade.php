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
    background: transparent;
  }
  body.admin-app .org-page__footer[hidden] {
    display: none !important;
  }
  body.admin-app .org-page__updated {
    margin: 0;
    margin-right: auto;
    font-size: 13px;
    font-weight: 500;
    color: #64748b;
    line-height: 1.4;
  }
  body.admin-app .org-page__updated[hidden] {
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

  /* Match dashboard/table status pill colors on detail pages */
  body.admin-app .org-status-badge,
  body.admin-app .vol-status-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0.25rem 0.75rem;
    border-radius: 999px;
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.02em;
    text-transform: uppercase;
    border: 0;
    background: #E5E7EB;
    color: #374151;
  }
  body.admin-app .org-status-badge.pending,
  body.admin-app .org-status-badge.pending_approval,
  body.admin-app .org-status-badge.submitted {
    background: #FEF3C7;
    color: #92400E;
  }
  body.admin-app .org-status-badge.open,
  body.admin-app .org-status-badge.approved,
  body.admin-app .org-status-badge.active,
  body.admin-app .org-status-badge.ongoing,
  body.admin-app .org-status-badge.in_progress,
  body.admin-app .org-status-badge.upcoming,
  body.admin-app .org-status-badge.scheduled {
    background: #DBEAFE;
    color: #1E40AF;
  }
  body.admin-app .org-status-badge.verified,
  body.admin-app .org-status-badge.published,
  body.admin-app .org-status-badge.completed,
  body.admin-app .org-status-badge.done {
    background: #D1FAE5;
    color: #065F46;
  }
  body.admin-app .vol-status-badge.active {
    background: #D1FAE5;
    color: #065F46;
  }
  body.admin-app .vol-status-badge.top-performer {
    background: #DBEAFE;
    color: #1E40AF;
  }
  body.admin-app .org-status-badge.rejected,
  body.admin-app .org-status-badge.deactivated,
  body.admin-app .org-status-badge.cancelled,
  body.admin-app .org-status-badge.canceled,
  body.admin-app .vol-status-badge.inactive {
    background: #FEE2E2;
    color: #991B1B;
  }
  body.admin-app .org-status-badge.draft,
  body.admin-app .org-status-badge.closed,
  body.admin-app .org-status-badge.full,
  body.admin-app .org-status-badge.registered {
    background: #E5E7EB;
    color: #374151;
  }
</style>
