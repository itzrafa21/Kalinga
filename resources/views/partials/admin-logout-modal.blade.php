<style>
  .admin-logout-modal-overlay {
    position: fixed;
    inset: 0;
    background: rgba(15, 36, 25, 0.55);
    display: none;
    align-items: center;
    justify-content: center;
    z-index: 2200;
    padding: 1rem;
  }
  .admin-logout-modal-overlay.is-open {
    display: flex;
  }
  .admin-logout-modal-overlay[hidden] {
    display: none !important;
  }
  .admin-logout-modal {
    background: #fff;
    border-radius: 16px;
    max-width: 420px;
    width: 100%;
    padding: 1.5rem;
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.2);
  }
  .admin-logout-modal h2 {
    margin: 0 0 0.5rem;
    font-size: 1.2rem;
    color: #0f2419;
  }
  .admin-logout-modal p {
    margin: 0 0 1.15rem;
    font-size: 0.92rem;
    color: #64748b;
    line-height: 1.5;
  }
  .admin-logout-modal-actions {
    display: flex;
    gap: 0.65rem;
    justify-content: flex-end;
  }
  .admin-logout-modal-actions button {
    border: none;
    border-radius: 10px;
    padding: 0.55rem 1rem;
    font-size: 0.88rem;
    font-weight: 600;
    cursor: pointer;
    font-family: inherit;
  }
  .admin-logout-cancel {
    background: #f1f5f9;
    color: #334155;
  }
  .admin-logout-cancel:hover {
    background: #e2e8f0;
  }
  .admin-logout-confirm {
    background: #ef4444;
    color: #fff;
  }
  .admin-logout-confirm:hover {
    background: #dc2626;
  }
</style>
<div
  id="adminLogoutModal"
  class="admin-logout-modal-overlay"
  hidden
  aria-modal="true"
  role="dialog"
  aria-labelledby="adminLogoutModalTitle"
>
  <div class="admin-logout-modal" role="document">
    <h2 id="adminLogoutModalTitle">Log out?</h2>
    <p>Are you sure you want to log out of the admin dashboard?</p>
    <div class="admin-logout-modal-actions">
      <button type="button" class="admin-logout-cancel" id="adminLogoutCancelBtn">Cancel</button>
      <button type="button" class="admin-logout-confirm" id="adminLogoutConfirmBtn">Log out</button>
    </div>
  </div>
</div>
