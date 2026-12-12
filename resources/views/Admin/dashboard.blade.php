<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Admin Dashboard - Kalinga</title>
  <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.2/dist/css/bootstrap.min.css" rel="stylesheet">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@tabler/icons-webfont@3.19.0/dist/tabler-icons.min.css">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.1/font/bootstrap-icons.css">
  @vite([
    'resources/css/app.css',
    'resources/js/admin-dashboard.js'
  ])
  @include('partials.admin-topbar-styles')
  <script>
    (function () {
      var tab = (window.location.hash || "").replace(/^#/, "");
      var allowed = {
        dashboard: 1,
        organizations: 1,
        missions: 1,
        volunteers: 1,
        campaigns: 1,
        "donation-accounts": 1,
      };
      if (!allowed[tab]) tab = "dashboard";
      document.documentElement.setAttribute("data-admin-tab", tab);
    })();
  </script>
  <style>
    /* Show the hash tab immediately so returning from details does not flash Dashboard */
    html[data-admin-tab] .tab-content { display: none !important; }
    html[data-admin-tab="dashboard"] #dashboard-tab,
    html[data-admin-tab="organizations"] #organizations-tab,
    html[data-admin-tab="missions"] #missions-tab,
    html[data-admin-tab="volunteers"] #volunteers-tab,
    html[data-admin-tab="campaigns"] #campaigns-tab {
      display: block !important;
    }
    /* Active tab comes only from data-admin-tab so hover/focus cannot stick on another item */
    html[data-admin-tab] .nav-item[data-tab],
    html[data-admin-tab] .nav-item[data-tab].active,
    html[data-admin-tab] .nav-item[data-tab]:hover,
    html[data-admin-tab] .nav-item[data-tab]:focus,
    html[data-admin-tab] .nav-item[data-tab]:focus-visible {
      background: transparent;
      color: #666;
      font-weight: 500;
      outline: none;
      box-shadow: none;
    }
    @media (hover: hover) {
      html[data-admin-tab] .nav-item[data-tab]:hover {
        background: #f4f5f7;
        color: #222;
      }
    }
    html[data-admin-tab="dashboard"] .nav-item[data-tab="dashboard"],
    html[data-admin-tab="dashboard"] .nav-item[data-tab="dashboard"]:hover,
    html[data-admin-tab="dashboard"] .nav-item[data-tab="dashboard"]:focus,
    html[data-admin-tab="organizations"] .nav-item[data-tab="organizations"],
    html[data-admin-tab="organizations"] .nav-item[data-tab="organizations"]:hover,
    html[data-admin-tab="organizations"] .nav-item[data-tab="organizations"]:focus,
    html[data-admin-tab="missions"] .nav-item[data-tab="missions"],
    html[data-admin-tab="missions"] .nav-item[data-tab="missions"]:hover,
    html[data-admin-tab="missions"] .nav-item[data-tab="missions"]:focus,
    html[data-admin-tab="volunteers"] .nav-item[data-tab="volunteers"],
    html[data-admin-tab="volunteers"] .nav-item[data-tab="volunteers"]:hover,
    html[data-admin-tab="volunteers"] .nav-item[data-tab="volunteers"]:focus,
    html[data-admin-tab="campaigns"] .nav-item[data-tab="campaigns"],
    html[data-admin-tab="campaigns"] .nav-item[data-tab="campaigns"]:hover,
    html[data-admin-tab="campaigns"] .nav-item[data-tab="campaigns"]:focus,
    html[data-admin-tab="donation-accounts"] .nav-item[data-tab="campaigns"],
    html[data-admin-tab="donation-accounts"] .nav-item[data-tab="campaigns"]:hover,
    html[data-admin-tab="donation-accounts"] .nav-item[data-tab="campaigns"]:focus {
      background: #aaf0ba;
      color: #000;
      font-weight: 500;
    }
    html[data-admin-tab="donation-accounts"] #campaigns-tab {
      display: block !important;
    }
    .admin-subtabs {
      display: flex;
      gap: 0.5rem;
      margin-bottom: 1rem;
      flex-wrap: wrap;
      padding: 0;
      background: transparent;
      border: none;
      border-radius: 0;
    }
    .admin-campaign-subtab {
      width: auto;
      flex: 0 0 auto;
      border: 1px solid transparent;
      border-radius: 10px;
      padding: 0.55rem 0.95rem;
      font-size: 13px;
      font-weight: 700;
      font-family: inherit;
      cursor: pointer;
      background: transparent;
      color: #166534;
    }
    .admin-campaign-subtab:hover {
      background: #fff;
    }
    .admin-campaign-subtab.active {
      background: #166534;
      color: #fff;
    }
    .admin-campaign-subtab .admin-subtab-count {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      box-sizing: border-box;
      margin-left: 0.35rem;
      width: 1.15rem;
      height: 1.15rem;
      padding: 0;
      border-radius: 50%;
      background: #dc2626;
      color: #fff;
      font-size: 0.65rem;
      font-weight: 700;
      line-height: 1;
      vertical-align: middle;
      flex-shrink: 0;
    }
    .org-modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.45);
  z-index: 1040;
}
.org-modal-backdrop:not([hidden]) { display: block; }

.org-details-modal {
  position: fixed;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: min(520px, 92vw);
  max-height: 90vh;
  background: #fff;
  border-radius: 12px;
  overflow: hidden;
  z-index: 1050;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.2);
  display: flex;
  flex-direction: column;
}
#volunteerDetailsModal {
  z-index: 1062;
}
#volunteerDetailsBackdrop {
  z-index: 1061;
}
/* Mission reject modal */
.reject-modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(15, 36, 25, 0.55);
  display: none;
  align-items: center;
  justify-content: center;
  z-index: 2000;
  padding: 1rem;
}
.reject-modal-overlay.is-open {
  display: flex;
}
.reject-modal-overlay[hidden] {
  display: none !important;
}
.reject-modal {
  background: #fff;
  border-radius: 16px;
  max-width: 440px;
  width: 100%;
  padding: 1.5rem 1.5rem 1.25rem;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.2);
}
.reject-modal h2 {
  margin: 0 0 0.35rem;
  font-size: 18px;
  color: #0f2419;
}
.reject-modal-help {
  margin: 0 0 1rem;
  font-size: 14px;
  color: #64748b;
  line-height: 1.45;
}
.reject-modal label {
  display: block;
  font-size: 13px;
  font-weight: 600;
  color: #334155;
  margin-bottom: 0.4rem;
}
.reject-modal textarea {
  width: 100%;
  min-height: 100px;
  padding: 0.65rem 0.75rem;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  font-family: inherit;
  font-size: 14px;
  resize: vertical;
  box-sizing: border-box;
}
.reject-modal textarea:focus {
  outline: none;
  border-color: #16a34a;
  box-shadow: 0 0 0 3px rgba(22, 163, 74, 0.2);
}
.reject-modal-error {
  min-height: 1.25rem;
  margin: 0.5rem 0 0;
  font-size: 13px;
  color: #b91c1c;
}
.reject-modal-actions {
  display: flex;
  gap: 0.65rem;
  justify-content: flex-end;
  margin-top: 1.15rem;
}
.reject-modal-actions button {
  border: none;
  border-radius: 10px;
  padding: 0.55rem 1rem;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}
.reject-modal-cancel {
  background: #f1f5f9;
  color: #334155;
}
.reject-modal-cancel:hover {
  background: #e2e8f0;
}
.reject-modal-confirm {
  background: #ef4444;
  color: #fff;
}
.reject-modal-confirm:hover {
  background: #dc2626;
}

/* Mission approve success modal */
.success-modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(15, 36, 25, 0.55);
  display: none;
  align-items: center;
  justify-content: center;
  z-index: 2100;
  padding: 1rem;
}
.success-modal-overlay.is-open {
  display: flex;
}
.success-modal-overlay[hidden] {
  display: none !important;
}
.success-modal {
  background: #fff;
  border-radius: 16px;
  max-width: 420px;
  width: 100%;
  padding: 1.75rem 1.5rem 1.25rem;
  text-align: center;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.2);
}
.success-modal-icon {
  font-size: 48px;
  color: #16a34a;
  margin-bottom: 0.75rem;
  line-height: 1;
}
.success-modal h2 {
  margin: 0 0 0.5rem;
  font-size: 20px;
  color: #0f2419;
}
.success-modal-message {
  margin: 0 0 1.25rem;
  font-size: 15px;
  color: #64748b;
  line-height: 1.5;
}
.success-modal-actions {
  display: flex;
  justify-content: center;
}
.success-modal-confirm {
  border: none;
  border-radius: 10px;
  padding: 0.6rem 1.75rem;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
  background: #16a34a;
  color: #fff;
}
.success-modal-confirm:hover {
  background: #15803d;
}
.org-details-modal[hidden] { display: none !important; }

.org-details-modal__header {
  background: #16a34a;
  color: #fff;
  padding: 1rem 1.25rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.org-details-modal__title-wrap {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  font-size: 15px;
}
.org-details-modal__title-wrap h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
}
.org-details-modal__close-x {
  background: none;
  border: none;
  color: #fff;
  font-size: 24px;
  line-height: 1;
  cursor: pointer;
  opacity: 0.9;
}
.org-details-modal__close-x:hover { opacity: 1; }

.org-details-modal__body {
  padding: 0;
  overflow-y: auto;
  flex: 1;
}
.org-detail-row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.85rem 1.25rem;
  border-bottom: 1px solid #eee;
}
.org-detail-row__icon {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: #e8f5ee;
  color: #16a34a;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  font-size: 14px;
}
.org-detail-row__content {
  flex: 1;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  min-width: 0;
}
.org-detail-row__label {
  font-weight: 600;
  color: #333;
  font-size: 14px;
}
.org-detail-row__value {
  color: #555;
  font-size: 14px;
  text-align: right;
  word-break: break-word;
}
.org-status-badge {
  display: inline-block;
  padding: 0.25rem 0.75rem;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
  background: #28a745;
  color: #fff;
}
.org-status-badge.registered { background: #6c757d; }
.org-status-badge.pending { background: #f59e0b; }
.org-status-badge.verified { background: #16a34a; }
.org-status-badge.rejected { background: #dc2626; }

/* Missions / organizations table status + type columns */
.admin-mission-status,
.admin-org-status,
.admin-campaign-status,
.admin-volunteer-status,
.admin-mission-type {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  font-weight: 600;
  border: 0;
}
.admin-mission-status--pending,
.admin-org-status--pending,
.admin-campaign-status--pending {
  background: #FEF3C7 !important;
  color: #92400E !important;
}
.admin-mission-status--open {
  background: #DBEAFE !important;
  color: #1E40AF !important;
}
.admin-mission-status--completed,
.admin-org-status--verified,
.admin-campaign-status--published {
  background: #D1FAE5 !important;
  color: #065F46 !important;
}
.admin-volunteer-status--active {
  background: #D1FAE5 !important;
  color: #065F46 !important;
}
.admin-volunteer-status--top {
  background: #DBEAFE !important;
  color: #1E40AF !important;
}
.admin-mission-status--rejected,
.admin-org-status--rejected,
.admin-campaign-status--rejected,
.admin-volunteer-status--inactive {
  background: #FEE2E2 !important;
  color: #991B1B !important;
}
.admin-mission-status--closed,
.admin-mission-status--default,
.admin-org-status--default,
.admin-campaign-status--default {
  background: #E5E7EB !important;
  color: #374151 !important;
}

/* Mission type column — same pastel pill treatment as status */
.admin-mission-type--outreach {
  background: #C4B5FD !important;
  color: #5B21B6 !important;
}
.admin-mission-type--general {
  background: #CBD5E1 !important;
  color: #334155 !important;
}
.admin-mission-type--health {
  background: #FDA4AF !important;
  color: #9F1239 !important;
}
.admin-mission-type--environment {
  background: #A7D7B5 !important;
  color: #14532D !important;
}
.admin-mission-type--education {
  background: #DBEAFE !important;
  color: #1E40AF !important;
}
.admin-mission-type--disaster {
  background: #FFEDD5 !important;
  color: #9A3412 !important;
}
.admin-mission-type--food {
  background: #FEF3C7 !important;
  color: #92400E !important;
}
.admin-mission-type--animal {
  background: #CCFBF1 !important;
  color: #115E59 !important;
}
.admin-mission-type--default {
  background: #E5E7EB !important;
  color: #374151 !important;
}

.org-details-modal__footer {
  padding: 1.25rem;
  text-align: center;
  border-top: 1px solid #eee;
}
.org-details-modal__close-btn {
  background: #16a34a;
  color: #fff;
  border: none;
  border-radius: 8px;
  padding: 0.65rem 2.5rem;
  font-weight: 600;
  cursor: pointer;
}
.org-details-modal__close-btn:hover { background: #15803d; }

/* Payout account modal (donation account verification) */
#adminDonationAccountModal.payout-account-modal {
  width: min(440px, 94vw);
  border-radius: 16px;
  overflow: hidden;
  background: #fff;
}
.payout-account-modal__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 1.15rem 1.25rem 0.35rem;
  background: #fff;
}
.payout-account-modal__header h2 {
  margin: 0;
  font-size: 1.2rem;
  font-weight: 700;
  color: #111827;
  letter-spacing: -0.01em;
}
.payout-account-modal__close-x {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: none;
  background: #f3f4f6;
  color: #6b7280;
  font-size: 1.15rem;
  line-height: 1;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.payout-account-modal__close-x:hover {
  background: #e5e7eb;
  color: #111827;
}
.payout-account-modal__body {
  padding: 0.85rem 1.25rem 0.5rem;
  overflow-y: auto;
  flex: 1;
}
.payout-account-card {
  background: linear-gradient(165deg, #1f6b4a 0%, #14532d 55%, #0f3d22 100%);
  border-radius: 14px;
  padding: 1.1rem 1.15rem 1.15rem;
  color: #fff;
  box-shadow: 0 8px 24px rgba(20, 83, 45, 0.28);
}
.payout-account-card__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 1.15rem;
}
.payout-account-card__brand {
  font-size: 0.95rem;
  font-weight: 700;
  letter-spacing: 0.02em;
  text-transform: lowercase;
}
.payout-account-card__badge {
  display: inline-flex;
  align-items: center;
  padding: 0.22rem 0.65rem;
  border-radius: 999px;
  background: #fff;
  color: #14532d;
  font-size: 0.68rem;
  font-weight: 800;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  white-space: nowrap;
}
.payout-account-card__badge.is-pending {
  color: #92400e;
}
.payout-account-card__badge.is-rejected {
  color: #991b1b;
}
.payout-account-card__badge.is-registered {
  color: #374151;
}
.payout-account-card__label {
  display: block;
  font-size: 0.78rem;
  font-weight: 500;
  color: rgba(255, 255, 255, 0.72);
  margin-bottom: 0.2rem;
}
.payout-account-card__mobile {
  margin: 0 0 1.1rem;
  font-size: 1.55rem;
  font-weight: 700;
  letter-spacing: 0.01em;
  line-height: 1.15;
  word-break: break-word;
}
.payout-account-card__bottom {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1rem;
}
.payout-account-card__holder {
  margin: 0;
  font-size: 1rem;
  font-weight: 700;
  line-height: 1.25;
}
.payout-account-card__org {
  margin: 0;
  font-size: 0.82rem;
  font-weight: 500;
  color: rgba(255, 255, 255, 0.9);
  text-align: right;
  max-width: 48%;
  word-break: break-word;
}
.payout-proof {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-top: 0.9rem;
  padding: 0.7rem 0.75rem;
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  background: #fff;
}
.payout-proof__thumb {
  width: 44px;
  height: 44px;
  border-radius: 8px;
  background: #eef6f1;
  color: #6b7280;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  overflow: hidden;
  font-size: 0.65rem;
  font-weight: 600;
}
.payout-proof__thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.payout-proof__meta {
  flex: 1;
  min-width: 0;
}
.payout-proof__label {
  display: block;
  font-size: 0.78rem;
  font-weight: 600;
  color: #4b5563;
  margin-bottom: 0.15rem;
}
.payout-proof__name {
  display: block;
  font-size: 0.82rem;
  font-weight: 600;
  color: #166534;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.payout-proof__empty {
  color: #9ca3af;
  font-weight: 500;
}
.payout-proof__view {
  flex-shrink: 0;
  border: 1px solid #d1d5db;
  background: #fff;
  color: #111827;
  border-radius: 8px;
  padding: 0.4rem 0.85rem;
  font-size: 0.85rem;
  font-weight: 600;
  cursor: pointer;
}
.payout-proof__view:hover {
  background: #f9fafb;
}
.payout-account-reject-note {
  margin-top: 0.75rem;
  padding: 0.65rem 0.75rem;
  border-radius: 10px;
  background: #fef2f2;
  border: 1px solid #fecaca;
  color: #991b1b;
  font-size: 0.82rem;
  line-height: 1.4;
}
.payout-account-reject-note strong {
  display: block;
  margin-bottom: 0.15rem;
  font-size: 0.75rem;
  text-transform: uppercase;
  letter-spacing: 0.03em;
}
.payout-account-modal__footer {
  display: flex;
  flex-wrap: wrap;
  gap: 0.65rem;
  justify-content: flex-end;
  padding: 0.85rem 1.25rem 1.2rem;
  background: #fff;
  border-top: none;
}
.payout-account-modal__close-btn {
  background: #14532d;
  color: #fff;
  border: none;
  border-radius: 8px;
  padding: 0.55rem 1.35rem;
  font-size: 0.92rem;
  font-weight: 600;
  cursor: pointer;
}
.payout-account-modal__close-btn:hover { background: #0f3d22; }
.payout-account-modal__reject-btn {
  background: #fff;
  color: #dc2626;
  border: 1px solid #fca5a5;
  border-radius: 8px;
  padding: 0.55rem 1.1rem;
  font-size: 0.92rem;
  font-weight: 600;
  cursor: pointer;
}
.payout-account-modal__reject-btn:hover { background: #fef2f2; }
.payout-account-modal__verify-btn {
  background: #16a34a;
  color: #fff;
  border: none;
  border-radius: 8px;
  padding: 0.55rem 1.1rem;
  font-size: 0.92rem;
  font-weight: 600;
  cursor: pointer;
}
.payout-account-modal__verify-btn:hover { background: #15803d; }
.payout-account-modal__verify-btn:disabled,
.payout-account-modal__reject-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
.payout-account-loading {
  padding: 2rem 0.5rem;
  text-align: center;
  color: #6b7280;
  font-size: 0.92rem;
}

    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      background: #effff4;
      height: 100vh;
    }
    .shell { display: flex; height: 100vh; overflow: hidden; }

    .sidebar {
      width: 210px; min-width: 210px; background: #fff;
      border-right: 1px solid #eaecef;
      display: flex; flex-direction: column; height: 100vh;
    }
    .sb-header { padding: 20px 16px 16px; border-bottom: 1px solid #f0f2f5; }
    @include('partials.sidebar-logo-mark-styles')
    .sb-nav { flex: 1; padding: 12px 10px; overflow-y: auto; }
    .sb-nav.is-tab-switching .nav-item { pointer-events: none; }
    .sb-section {
      font-size: 10px; color: #c8c8c8; padding: 10px 8px 5px;
      letter-spacing: .07em; text-transform: uppercase; font-weight: 500;
    }
    .nav-item {
      display: flex; align-items: center; gap: 9px;
      padding: 9px 11px; border-radius: 8px; font-size: 13px; color: #666;
      cursor: pointer; margin-bottom: 2px; text-decoration: none;
      transition: background .12s, color .12s;
    }
    @media (hover: hover) {
      .nav-item:hover { background: #f4f5f7; color: #222; }
    }
    .nav-item:focus,
    .nav-item:focus-visible {
      outline: none;
      box-shadow: none;
    }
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
      flex: 1; overflow-y: auto; background: #effff4;
      display: flex; flex-direction: column;
    }
    .content { padding: 24px; flex: 1; background: #effff4; }

    .stat-grid {
      display: grid; grid-template-columns: repeat(5, 1fr);
      gap: 12px; margin-bottom: 20px;
    }
    @media (max-width: 1100px) { .stat-grid { grid-template-columns: repeat(3, 1fr); } }
    @media (max-width: 768px) { .stat-grid { grid-template-columns: repeat(2, 1fr); } }
    @media (max-width: 576px) { .stat-grid { grid-template-columns: 1fr; } }
    .stat-card {
      background: #fff; border: 1px solid #eaecef;
      border-radius: 10px; padding: 16px 18px;
    }
    .stat-icon { font-size: 20px; color: #16a34a; margin-bottom: 8px; }
    .stat-val { font-size: 26px; font-weight: 600; color: #111; line-height: 1; }
    .stat-label { font-size: 11px; color: #aaa; margin-top: 4px; }

    .chart-row {
      display: grid; grid-template-columns: 1fr 1fr;
      gap: 14px; margin-bottom: 20px;
    }
    @media (max-width: 768px) { .chart-row { grid-template-columns: 1fr; } }
    .chart-card {
      background: #fff; border: 1px solid #eaecef;
      border-radius: 10px; padding: 18px;
    }
    .chart-title { font-size: 13px; font-weight: 500; color: #444; margin-bottom: 10px; }

    .dashboard-chart-card {
      display: flex;
      flex-direction: column;
      height: 100%;
    }
    .dashboard-chart-card .card-body {
      flex: 1;
      display: flex;
      align-items: stretch;
      padding: 1rem 1.25rem 1.15rem;
    }
    .dashboard-chart-wrap {
      position: relative;
      width: 100%;
      height: 220px;
      min-height: 220px;
      max-height: 220px;
    }
    .dashboard-chart-wrap canvas {
      display: block;
      width: 100% !important;
      height: 100% !important;
    }

    .admin-card {
      border: none;
      border-radius: 0;
      box-shadow: none;
      margin-bottom: 14px;
      background: transparent;
    }
    .admin-card:hover { transform: none; }
    .admin-card .card-header {
      background: transparent;
      border-bottom: none;
      font-size: 14px;
      font-weight: 600;
      padding: 0 0 1rem;
    }
    .admin-card > .card-body {
      padding: 0;
      background: transparent;
    }
    .admin-card.dashboard-chart-card {
      background: #fff;
      border: 1px solid #d8e8df;
      border-radius: 12px;
      box-shadow: 0 2px 12px rgba(56, 107, 87, 0.08);
    }
    .admin-card.dashboard-chart-card > .card-header {
      padding: 0.85rem 1rem;
      background: #fff;
      border-bottom: 1px solid #e8f0ec;
      border-radius: 12px 12px 0 0;
    }
    .admin-card.dashboard-chart-card > .card-body {
      padding: 1rem;
    }
    .table-responsive { border-radius: 10px; overflow: hidden; }
    .search-box, .filter-dropdown {
      border-radius: 8px; border: 1px solid #e5e7eb; padding: 7px 12px; font-size: 12px;
    }
    .search-box {
      min-width: 280px;
      width: 380px;
      flex: 0 0 auto;
    }
    .admin-filter-wrap {
      position: relative;
      display: inline-flex;
      align-items: center;
      flex: 0 0 auto;
    }
    select.form-select.filter-dropdown {
      width: auto !important;
      min-width: fit-content;
      flex: 0 0 auto;
      appearance: none !important;
      -webkit-appearance: none !important;
      -moz-appearance: none !important;
      padding-right: 2.1rem !important;
      background-color: #fff;
      background-image: none !important;
    }
    .admin-filter-wrap .admin-filter-caret {
      position: absolute;
      right: 0.65rem;
      top: 50%;
      transform: translateY(-50%);
      pointer-events: none;
      font-size: 12px;
      line-height: 1;
      color: #334155;
    }
    /* Keep mission Date column on one line (Created At, Name, Org, Type, Date) */
    #missions-tab .table th:nth-child(5),
    #missions-tab .table td:nth-child(5) {
      white-space: nowrap;
      min-width: 7.5rem;
    }
.admin-missions-footer {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      margin-top: 0;
      padding: 0.85rem 1rem;
      border-top: 1px solid #c5d9ce;
      font-size: 14px;
      color: #666;
      background: #fff;
    }
    .admin-missions-pagination {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 1rem;
    }
    .admin-missions-page-size {
      padding: 0.35rem 0.5rem;
      border: 1px solid #e5e7eb;
      border-radius: 8px;
      font-size: 14px;
      background: #fff;
    }
    .admin-missions-page-btn {
      padding: 0.4rem 0.85rem;
      border: 1px solid #e5e7eb;
      border-radius: 8px;
      background: #fff;
      font-size: 14px;
      cursor: pointer;
    }
    .admin-missions-page-btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    th.th-sortable,
    .admin-sortable-th {
      white-space: nowrap;
      user-select: none;
    }
    .th-sort-btn {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      margin: 0;
      padding: 0;
      border: 0;
      background: transparent;
      color: inherit;
      font: inherit;
      font-weight: inherit;
      letter-spacing: inherit;
      text-transform: inherit;
      cursor: pointer;
    }
    .th-sort-btn:hover {
      color: inherit;
      opacity: 0.92;
    }
    .th-sort-icon {
      font-size: 12px;
      font-weight: normal;
      opacity: 0.85;
      line-height: 1;
    }
    .th-sort-btn:hover .th-sort-icon {
      opacity: 1;
    }
    tr.admin-mission-row.admin-row-paged-out {
      display: none;
    }
    .search-box:focus, .filter-dropdown:focus {
      border-color: #16a34a; box-shadow: 0 0 0 2px #dcfce7;
    }
    .btn-admin {
      background: #16a34a; border: none; color: #fff; border-radius: 8px;
      padding: 8px 16px; font-weight: 500;
    }
    .btn-admin:hover { background: #15803d; transform: none; box-shadow: none; }
    .btn-admin:disabled,
    .btn-admin:disabled:hover {
      background: #94a3b8;
      color: #f8fafc;
      cursor: not-allowed;
      opacity: 0.75;
    }
    .org-action {
      border-radius: 8px;
      padding: 0.55rem 1rem;
      font-weight: 600;
      font-size: 14px;
      cursor: pointer;
      font-family: inherit;
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      text-decoration: none;
    }
    .org-action--reject {
      background: #fff;
      color: #dc2626;
      border: 1px solid #fca5a5;
    }
    .org-action--reject:hover { background: #fef2f2; }
    .org-action--verify {
      background: #16a34a;
      color: #fff;
      border: none;
    }
    .org-action--verify:hover { background: #15803d; }
    .org-action:disabled { opacity: 0.6; cursor: not-allowed; }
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
      <a class="nav-item active" href="#dashboard" data-tab="dashboard">
        <i class="ti ti-layout-dashboard"></i> Dashboard
      </a>
      <a class="nav-item" href="#organizations" data-tab="organizations">
        <i class="ti ti-building"></i> Organizations
      </a>
      <a class="nav-item" href="#missions" data-tab="missions">
        <i class="ti ti-target"></i> Missions
      </a>
      <a class="nav-item" href="#volunteers" data-tab="volunteers">
        <i class="ti ti-users"></i> Volunteers
      </a>
      <a class="nav-item" href="#campaigns" data-tab="campaigns">
        <i class="ti ti-gift"></i> Campaigns
      </a>
      <div class="sb-section">Admin</div>
      <a class="nav-item" href="/admin/config">
        <i class="ti ti-adjustments-horizontal"></i> Rules &amp; Rewards
      </a>
      <a class="nav-item" href="/admin/hotlines">
        <i class="ti ti-phone"></i> Hotlines
      </a>
      <a class="nav-item" href="/admin/reports">
        <i class="ti ti-flag"></i> Report Management
      </a>
    </nav>
    <div class="sb-footer">
      <div class="sb-user" id="adminEmailSidebar"></div>
      <button type="button" class="logout-btn" id="adminLogoutBtn">
        <i class="ti ti-logout"></i> Logout
      </button>
    </div>
  </aside>

  <div class="main">
    @include('partials.admin-topbar', ['pageTitle' => 'Dashboard', 'titleId' => 'topbarTitle'])
    <script>
      (function () {
        var titles = {
          dashboard: "Dashboard",
          organizations: "Organizations",
          missions: "Missions",
          volunteers: "Volunteers",
          campaigns: "Campaigns",
        };
        var tab = document.documentElement.getAttribute("data-admin-tab") || "dashboard";
        var el = document.getElementById("topbarTitle");
        if (el && titles[tab]) el.textContent = titles[tab];
      })();
    </script>
    <div class="content">

    <div id="dashboard-tab" class="tab-content">
      <div class="stat-grid">
        <div class="stat-card">
          <div class="stat-icon"><i class="ti ti-users"></i></div>
          <div class="stat-val" id="totalUsers">-</div>
          <div class="stat-label">Total users</div>
        </div>
        <div class="stat-card">
          <div class="stat-icon"><i class="ti ti-building"></i></div>
          <div class="stat-val" id="totalOrganizations">-</div>
          <div class="stat-label">Organizations</div>
        </div>
        <div class="stat-card">
          <div class="stat-icon"><i class="ti ti-target"></i></div>
          <div class="stat-val" id="totalMissions">-</div>
          <div class="stat-label">Total Missions</div>
        </div>
        <div class="stat-card">
          <div class="stat-icon"><i class="ti ti-award"></i></div>
          <div class="stat-val" id="totalVolunteers">-</div>
          <div class="stat-label">Volunteers</div>
        </div>
        <div class="stat-card">
          <div class="stat-icon"><i class="ti ti-gift"></i></div>
          <div class="stat-val" id="totalCampaigns">-</div>
          <div class="stat-label">Total campaigns</div>
        </div>
      </div>

      <div class="row mt-2 align-items-stretch">
        <div class="col-md-6 mb-4 d-flex">
          <div class="card admin-card dashboard-chart-card flex-fill">
            <div class="card-header">
              <h5 class="mb-0"><i class="ti ti-chart-bar"></i> Activity Analytics</h5>
            </div>
            <div class="card-body">
              <div class="dashboard-chart-wrap">
                <canvas id="activityChart"></canvas>
              </div>
            </div>
          </div>
        </div>
        <div class="col-md-6 mb-4 d-flex">
          <div class="card admin-card dashboard-chart-card flex-fill">
            <div class="card-header">
              <h5 class="mb-0"><i class="ti ti-chart-pie"></i> Mission Types</h5>
            </div>
            <div class="card-body">
              <div class="dashboard-chart-wrap">
                <canvas id="missionTypesChart"></canvas>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="row">
        <div class="col-12">
          <div class="card admin-card dashboard-chart-card">
            <div class="card-header d-flex justify-content-between align-items-center">
              <h5 class="mb-0"><i class="ti ti-download"></i> Export Reports</h5>
              <div class="d-flex gap-2">
                <button type="button" class="btn btn-admin" data-export-format="csv" disabled>
                  <i class="ti ti-file-type-csv"></i> Export CSV
                </button>
                <button type="button" class="btn btn-admin" data-export-format="pdf" disabled>
                  <i class="ti ti-file-type-pdf"></i> Export PDF
                </button>
              </div>
            </div>
            <div class="card-body">
              <div class="row">
                <div class="col-md-4 mb-3">
                  <div class="form-group">
                    <label>Report Type</label>
                    <select class="form-select" id="reportType">
                      <option value="" selected>Choose a report</option>
                      <option value="users">Users Report</option>
                      <option value="missions">Missions Report</option>
                      <option value="volunteers">Volunteers Report</option>
                      <option value="donations">Donations Report</option>
                      <option value="attendance">Attendance Report</option>
                    </select>
                  </div>
                </div>
                <div class="col-md-4 mb-3">
                  <div class="form-group">
                    <label>Date From</label>
                    <input type="date" class="form-control" id="dateFrom">
                  </div>
                </div>
                <div class="col-md-4 mb-3">
                  <div class="form-group">
                    <label>Date To</label>
                    <input type="date" class="form-control" id="dateTo">
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Organizations Tab -->
    <div id="organizations-tab" class="tab-content" style="display: none;">
      <div class="card admin-card">
        <div class="card-header d-flex justify-content-end align-items-center">
          <div class="d-flex gap-2">
            <input type="text" class="form-control search-box" id="orgSearch" placeholder="Search organizations...">
            <div class="admin-filter-wrap">
              <select class="form-select filter-dropdown" id="orgFilter">
                <option value="all">All organizations</option>
                <option value="pending">Pending approval</option>
                <option value="verified">Verified</option>
                <option value="rejected">Rejected</option>
                <option value="deactivated">Deactivated</option>
              </select>
              <i class="bi bi-chevron-down admin-filter-caret" aria-hidden="true"></i>
            </div>
          </div>
        </div>
        <div class="card-body">
          <div class="table-responsive">
            <table class="table table-hover">
              <thead>
                <tr>
                  <th class="th-sortable admin-sortable-th" data-created-sort="organizations" role="button" tabindex="0" title="Sort by Created At"><button type="button" class="th-sort-btn">Created At <i class="bi bi-arrow-down-up th-sort-icon" aria-hidden="true"></i></button></th>
                  <th>Organization</th>
                  <th>Contact email</th>
                  <th>Phone</th>
                  <th>Location</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody id="organizationsTableBody">
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>

    <!-- Missions Tab -->
    <div id="missions-tab" class="tab-content" style="display: none;">
      <div class="card admin-card">
        <div class="card-header d-flex justify-content-end align-items-center">
          <div class="d-flex gap-2">
            <input type="text" class="form-control search-box" id="missionSearch" placeholder="Search missions...">
            <div class="admin-filter-wrap">
              <select class="form-select filter-dropdown" id="missionFilter">
                <option value="all">All Missions</option>
                <option value="pending">Pending Approval</option>
                <option value="rejected">Rejected</option>
                <option value="active">Active</option>
                <option value="completed">Completed</option>
              </select>
              <i class="bi bi-chevron-down admin-filter-caret" aria-hidden="true"></i>
            </div>
          </div>
        </div>
        <div class="card-body">
          <div class="table-responsive">
            <table class="table table-hover">
              <thead>
                <tr>
                  <th class="th-sortable admin-sortable-th" data-created-sort="missions" role="button" tabindex="0" title="Sort by Created At"><button type="button" class="th-sort-btn">Created At <i class="bi bi-arrow-down-up th-sort-icon" aria-hidden="true"></i></button></th>
                  <th>Mission Name</th>
                  <th>Organization</th>
                  <th>Type</th>
                  <th id="adminMissionDateSortHeader" class="th-sortable" role="button" tabindex="0" title="Sort by Date"><button type="button" class="th-sort-btn">Date <i class="bi bi-arrow-down-up th-sort-icon" aria-hidden="true"></i></button></th>
                  <th>Location</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody id="missionsTableBody">
              </tbody>
            </table>
            <div class="admin-missions-footer">
            <span id="adminMissionsCountText">Showing 0 missions</span>
            <div class="admin-missions-pagination">
              <label for="adminMissionsPageSize" class="me-1">Rows per page</label>
              <select id="adminMissionsPageSize" class="admin-missions-page-size" aria-label="Rows per page">
                <option value="10" selected>10</option>
                <option value="20">20</option>
                <option value="30">30</option>
                <option value="50">50</option>
              </select>
              <div class="d-flex align-items-center gap-2">
                <button type="button" class="admin-missions-page-btn" id="adminMissionsPrevPage" disabled>Previous</button>
                <span id="adminMissionsPageInfo">Page 1 of 1</span>
                <button type="button" class="admin-missions-page-btn" id="adminMissionsNextPage" disabled>Next</button>
              </div>
            </div>
          </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Volunteers Tab -->
    <div id="volunteers-tab" class="tab-content" style="display: none;">
      <div class="card admin-card">
        <div class="card-header d-flex justify-content-end align-items-center">
          <div class="d-flex gap-2">
            <input type="text" class="form-control search-box" id="volunteerSearch" placeholder="Search volunteers...">
            <div class="admin-filter-wrap">
              <select class="form-select filter-dropdown" id="volunteerFilter">
                <option value="all">All Volunteers</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="top">Top Performers</option>
              </select>
              <i class="bi bi-chevron-down admin-filter-caret" aria-hidden="true"></i>
            </div>
          </div>
        </div>
        <div class="card-body">
          <div class="table-responsive">
            <table class="table table-hover">
              <thead>
                <tr>
                  <th class="th-sortable admin-sortable-th" data-created-sort="volunteers" role="button" tabindex="0" title="Sort by Joined At"><button type="button" class="th-sort-btn">Joined At <i class="bi bi-arrow-down-up th-sort-icon" aria-hidden="true"></i></button></th>
                  <th>Name</th>
                  <th>Email</th>
                  <th id="adminVolunteerMissionsSortHeader" class="th-sortable" role="button" tabindex="0" title="Sort by Missions Joined"><button type="button" class="th-sort-btn">Missions Joined <i class="bi bi-arrow-down-up th-sort-icon" aria-hidden="true"></i></button></th>
                  <th id="adminVolunteerHoursSortHeader" class="th-sortable" role="button" tabindex="0" title="Sort by Hours Volunteered"><button type="button" class="th-sort-btn">Hours Volunteered <i class="bi bi-arrow-down-up th-sort-icon" aria-hidden="true"></i></button></th>
                  {{-- <th>Levels</th> --}}
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody id="volunteersTableBody">
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>

    <!-- Donation Campaigns Tab -->
    <div id="campaigns-tab" class="tab-content" style="display: none;">
      <div class="admin-subtabs" role="tablist" aria-label="Campaign sections">
        <button type="button" class="admin-campaign-subtab active" data-campaigns-panel="campaigns" role="tab" aria-selected="true">Donation Campaigns</button>
        <button type="button" class="admin-campaign-subtab" data-campaigns-panel="accounts" role="tab" aria-selected="false">
          Donation Account Verification
          <span class="admin-subtab-count" id="donationAccountsPendingBadge" hidden>0</span>
        </button>
      </div>

      <div id="campaignsPanelCampaigns" data-campaigns-panel-body="campaigns">
        <div class="card admin-card">
          <div class="card-header d-flex justify-content-end align-items-center">
            <div class="d-flex gap-2">
              <input type="text" class="form-control search-box" id="campaignSearch" placeholder="Search campaigns...">
              <div class="admin-filter-wrap">
                <select class="form-select filter-dropdown" id="campaignFilter">
                  <option value="all">All campaigns</option>
                  <option value="pending_approval">Pending approval</option>
                  <option value="published">Published</option>
                  <option value="rejected">Rejected</option>
                  <option value="closed">Closed</option>
                </select>
                <i class="bi bi-chevron-down admin-filter-caret" aria-hidden="true"></i>
              </div>
            </div>
          </div>
          <div class="card-body">
            <div class="table-responsive">
              <table class="table table-hover">
                <thead>
                  <tr>
                    <th class="th-sortable admin-sortable-th" data-created-sort="campaigns" role="button" tabindex="0" title="Sort by Created At"><button type="button" class="th-sort-btn">Created At <i class="bi bi-arrow-down-up th-sort-icon" aria-hidden="true"></i></button></th>
                    <th>Campaign</th>
                    <th>Organization</th>
                    <th>Target</th>
                    <th>Raised</th>
                    <th>Start Date</th>
                    <th>End Date</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody id="campaignsTableBody">
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <div id="campaignsPanelAccounts" data-campaigns-panel-body="accounts" hidden>
        <div class="row g-3 mb-3">
          <div class="col-md-3"><div class="stat-card"><div class="stat-label">Total Accounts</div><div class="stat-val" id="donationAccountsTotal">0</div></div></div>
          <div class="col-md-3"><div class="stat-card"><div class="stat-label">Pending Verification</div><div class="stat-val text-success" id="donationAccountsPending">0</div></div></div>
          <div class="col-md-3"><div class="stat-card"><div class="stat-label">Verified Accounts</div><div class="stat-val" id="donationAccountsVerified">0</div></div></div>
          <div class="col-md-3"><div class="stat-card"><div class="stat-label">Rejected Accounts</div><div class="stat-val" id="donationAccountsRejected">0</div></div></div>
        </div>
        <div class="card admin-card">
          <div class="card-header">
            <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 w-100">
              <div>
                <h5 class="mb-0">Donation Account Verification</h5>
                <small class="text-muted">Review and verify organization Maya wallet registrations.</small>
              </div>
              <div class="d-flex gap-2">
                <input type="text" class="form-control search-box" id="donationAccountSearch" placeholder="Search organizations...">
                <div class="admin-filter-wrap">
                  <select class="form-select filter-dropdown" id="donationAccountFilter">
                    <option value="all">All accounts</option>
                    <option value="pending">Pending Verification</option>
                    <option value="verified">Verified</option>
                    <option value="rejected">Rejected</option>
                  </select>
                  <i class="bi bi-chevron-down admin-filter-caret" aria-hidden="true"></i>
                </div>
              </div>
            </div>
          </div>
          <div class="card-body">
            <div class="table-responsive">
              <table class="table table-hover">
                <thead>
                  <tr>
                    <th>Organization</th>
                    <th>Maya Wallet</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody id="donationAccountsTableBody">
                  <tr><td colspan="4" class="text-center text-muted">Loading accounts…</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
    <script>
      (function () {
        var prefix = "kalinga-admin:";
        function storage() {
          try {
            if (window.localStorage) return localStorage;
          } catch (e) {}
          try {
            if (window.sessionStorage) return sessionStorage;
          } catch (e) {}
          return null;
        }
        function readHtml(key) {
          var raw = null;
          var primary = storage();
          try {
            raw = primary && primary.getItem(prefix + key + ":table");
          } catch (e) {}
          if (!raw) {
            try {
              raw = sessionStorage.getItem(prefix + key + ":table");
            } catch (e) {}
          }
          if (!raw) return "";
          try {
            var entry = JSON.parse(raw);
            return entry && typeof entry.payload === "string" ? entry.payload : "";
          } catch (e) {
            return "";
          }
        }
        function isPlaceholder(html) {
          if (!html || !String(html).trim()) return true;
          var h = String(html).toLowerCase();
          return h.indexOf("loading") !== -1 || h.indexOf("error loading") !== -1 || h.indexOf("failed to load") !== -1;
        }
        function paint(id, key) {
          var html = readHtml(key);
          if (isPlaceholder(html)) return;
          var body = document.getElementById(id);
          if (body) body.innerHTML = html;
        }
        paint("organizationsTableBody", "organizations");
        paint("missionsTableBody", "missions");
        paint("volunteersTableBody", "volunteers-v4");
        paint("campaignsTableBody", "campaigns");
      })();
    </script>

    </div>
  </div>
</div>

<!-- Mission approve success modal -->
<div
  id="missionApproveSuccessModal"
  class="success-modal-overlay"
  hidden
  aria-modal="true"
  role="dialog"
  aria-labelledby="missionApproveSuccessTitle"
>
  <div class="success-modal" role="document">
    <div class="success-modal-icon" aria-hidden="true">
      <i class="ti ti-circle-check"></i>
  </div>
    <h2 id="missionApproveSuccessTitle">Mission approved</h2>
    <p class="success-modal-message">
      The mission was approved and published. It is now visible to volunteers.
    </p>
    <div class="success-modal-actions">
      <button type="button" class="success-modal-confirm" id="missionApproveSuccessOk">OK</button>
    </div>
  </div>
</div>

<!-- Campaign approve success modal -->
<div
  id="campaignApproveSuccessModal"
  class="success-modal-overlay"
  hidden
  aria-modal="true"
  role="dialog"
  aria-labelledby="campaignApproveSuccessTitle"
>
  <div class="success-modal" role="document">
    <div class="success-modal-icon" aria-hidden="true">
      <i class="ti ti-circle-check"></i>
    </div>
    <h2 id="campaignApproveSuccessTitle">Campaign approved</h2>
    <p class="success-modal-message">
      The campaign was approved and published. Donors can now contribute to it.
    </p>
    <div class="success-modal-actions">
      <button type="button" class="success-modal-confirm" id="campaignApproveSuccessOk">OK</button>
    </div>
  </div>
</div>

<!-- Organization verify success modal -->
<div
  id="orgVerifySuccessModal"
  class="success-modal-overlay"
  hidden
  aria-modal="true"
  role="dialog"
  aria-labelledby="orgVerifySuccessTitle"
>
  <div class="success-modal" role="document">
    <div class="success-modal-icon" aria-hidden="true">
      <i class="ti ti-circle-check"></i>
    </div>
    <h2 id="orgVerifySuccessTitle">Organization verified</h2>
    <p class="success-modal-message" id="orgVerifySuccessMessage">
      The organization has been verified successfully. They can now sign in to the dashboard.
    </p>
    <div class="success-modal-actions">
      <button type="button" class="success-modal-confirm" id="orgVerifySuccessOk">OK</button>
    </div>
  </div>
</div>

<!-- Organization reject modal -->
<div
  id="orgRejectModal"
  class="reject-modal-overlay"
  hidden
  aria-modal="true"
  role="dialog"
  aria-labelledby="orgRejectModalTitle"
>
  <div class="reject-modal" role="document">
    <h2 id="orgRejectModalTitle">Reject organization</h2>
    <p id="orgRejectModalHelp" class="reject-modal-help">
      Reject this organization registration? They will not be able to sign in until an administrator approves them again.
    </p>
    <label for="orgRejectReasonInput">Reason (optional)</label>
    <textarea
      id="orgRejectReasonInput"
      rows="4"
      placeholder="e.g. Incomplete registration details…"
      autocomplete="off"
    ></textarea>
    <p id="orgRejectReasonError" class="reject-modal-error" role="alert"></p>
    <div class="reject-modal-actions">
      <button type="button" class="reject-modal-cancel" id="orgRejectCancel">Cancel</button>
      <button type="button" class="reject-modal-confirm" id="orgRejectConfirm">Reject organization</button>
    </div>
  </div>
</div>

<!-- Mission reject reason modal -->
<div
  id="missionRejectModal"
  class="reject-modal-overlay"
  hidden
  aria-modal="true"
  role="dialog"
  aria-labelledby="missionRejectModalTitle"
>
<div class="reject-modal" role="document">
    <h2 id="missionRejectModalTitle">Reject mission</h2>
    <p class="reject-modal-help">Please provide a reason for rejecting this mission. The organization may see this message.</p>
    <label for="missionRejectReasonInput">Reason (required)</label>
    <textarea
      id="missionRejectReasonInput"
      rows="4"
      placeholder="e.g. Incomplete details, policy violation…"
      autocomplete="off"
    ></textarea>
    <p id="missionRejectReasonError" class="reject-modal-error" role="alert"></p>
    <div class="reject-modal-actions">
      <button type="button" class="reject-modal-cancel" id="missionRejectCancel">Cancel</button>
      <button type="button" class="reject-modal-confirm" id="missionRejectConfirm">Reject mission</button>
    </div>
    </div>
</div>

<!-- Admin Campaign Details Modal -->
<div id="adminCampaignDetailsBackdrop" class="org-modal-backdrop" hidden onclick="closeAdminCampaignModal()"></div>
<div id="adminCampaignDetailsModal" class="org-details-modal" hidden role="dialog" aria-modal="true" aria-labelledby="adminCampaignModalTitle">
  <div class="org-details-modal__header">
    <div class="org-details-modal__title-wrap">
      <i class="ti ti-gift"></i>
      <h2 id="adminCampaignModalTitle">Campaign Details</h2>
    </div>
    <button type="button" class="org-details-modal__close-x" aria-label="Close" onclick="closeAdminCampaignModal()">&times;</button>
  </div>
  <div class="org-details-modal__body" id="adminCampaignModalBody"></div>
  <div class="org-details-modal__footer" id="adminCampaignModalFooter">
    <button type="button" class="org-details-modal__close-btn" onclick="closeAdminCampaignModal()">Close</button>
  </div>
</div>

<!-- Admin Donation Account Details Modal -->
<div id="adminDonationAccountBackdrop" class="org-modal-backdrop" hidden onclick="closeDonationAccountModal()"></div>
<div id="adminDonationAccountModal" class="org-details-modal payout-account-modal" hidden role="dialog" aria-modal="true" aria-labelledby="adminDonationAccountModalTitle">
  <div class="payout-account-modal__header">
    <h2 id="adminDonationAccountModalTitle">Payout account</h2>
    <button type="button" class="payout-account-modal__close-x" aria-label="Close" onclick="closeDonationAccountModal()">&times;</button>
  </div>
  <div class="payout-account-modal__body" id="adminDonationAccountModalBody"></div>
  <div class="payout-account-modal__footer" id="adminDonationAccountModalFooter">
    <button type="button" class="payout-account-modal__close-btn" onclick="closeDonationAccountModal()">Close</button>
  </div>
</div>

<div
  id="donationAccountRejectModal"
  class="reject-modal-overlay"
  hidden
  aria-modal="true"
  role="dialog"
  aria-labelledby="donationAccountRejectModalTitle"
>
  <div class="reject-modal" role="document">
    <h2 id="donationAccountRejectModalTitle">Reject Maya wallet</h2>
    <p class="reject-modal-help">Provide a reason for rejecting this registration. The organization will see this message.</p>
    <label for="donationAccountRejectReasonInput">Reason (required)</label>
    <textarea
      id="donationAccountRejectReasonInput"
      rows="4"
      placeholder="e.g. Proof does not match account name"
      autocomplete="off"
    ></textarea>
    <p id="donationAccountRejectReasonError" class="reject-modal-error" role="alert"></p>
    <div class="reject-modal-actions">
      <button type="button" class="reject-modal-cancel" id="donationAccountRejectCancel">Cancel</button>
      <button type="button" class="reject-modal-confirm" id="donationAccountRejectConfirm">Reject</button>
    </div>
  </div>
</div>

@include('partials.admin-logout-modal')
</body>
</html>
