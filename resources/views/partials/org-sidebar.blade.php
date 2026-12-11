@php
    $activeNav = $activeNav ?? '';
    if ($activeNav === '') {
        if (request()->is('organization/dashboard')) {
            $activeNav = 'dashboard';
        } elseif (request()->is('missions/history')) {
            $activeNav = 'history';
        } elseif (request()->is('organization/volunteers')) {
            $activeNav = 'volunteers';
        } elseif (request()->is('donation/settlements')) {
            $activeNav = 'settlements';
        } elseif (request()->is('donation') || request()->is('donation/*')) {
            $activeNav = 'donation';
        } elseif (request()->is('organization/profile')) {
            $activeNav = 'profile';
        } elseif (request()->is('organization/compliance')) {
            $activeNav = 'compliance';
        } elseif (request()->is('organization/users')) {
            $activeNav = 'users';
        } elseif (request()->is('missions/create', 'missions/edit', 'missions/details')) {
            $activeNav = 'missions';
        }
    }
    $isActive = fn (string $key) => $activeNav === $key ? 'active' : '';
@endphp
<aside class="org-sidebar sidebar" id="sidebar" aria-label="Organization navigation">
  <div class="org-sidebar-logo sidebar-logo">
    <a href="/organization/dashboard" class="org-sidebar-logo-link" aria-label="Kalinga — dashboard">
      @include('partials.sidebar-logo-mark')
    </a>
    <p class="org-sidebar-welcome page-welcome">
      Welcome, <span id="orgNameWelcome">Organization</span>!
    </p>
    <script>
      (function () {
        try {
          var uid = sessionStorage.getItem("kalinga-org:lastUid");
          if (!uid) return;
          var raw = sessionStorage.getItem("kalinga-org:" + uid + ":sidebar");
          if (!raw) return;
          var entry = JSON.parse(raw);
          var name = entry && entry.payload && entry.payload.displayName;
          if (!name) return;
          var el = document.getElementById("orgNameWelcome");
          if (el) el.textContent = name;
        } catch (e) {}
      })();
    </script>
  </div>

  <nav class="org-sidebar-nav sidebar-nav">
    <div class="org-sidebar-section sidebar-section">Main</div>
    <a href="/organization/dashboard" class="{{ $isActive('dashboard') }}" data-access-module="missions"><i class="bi bi-grid-1x2"></i> Mission Management</a>
    <a href="/missions/history" class="{{ $isActive('history') }}" data-access-module="history"><i class="bi bi-journal-text"></i> History of Missions</a>
    <a href="/organization/volunteers" class="{{ $isActive('volunteers') }}" data-access-module="volunteers"><i class="bi bi-people"></i> Volunteers</a>
    <a href="/donation" class="{{ $isActive('donation') }}" data-access-module="donations"><i class="bi bi-gift"></i> Donation</a>
    <a href="/donation/settlements" class="{{ $isActive('settlements') }}" data-access-module="donations"><i class="bi bi-cash-coin"></i> Settlements</a>

    <div class="org-sidebar-section sidebar-section">Account</div>
    <a href="/organization/profile" class="{{ $isActive('profile') }}" data-access-module="account"><i class="bi bi-person"></i> Account Profile</a>
    <a href="/organization/compliance" class="{{ $isActive('compliance') }}" data-access-module="account"><i class="bi bi-shield-exclamation"></i> Compliance Notices</a>
    <a href="/organization/users" class="{{ $isActive('users') }}" id="orgNavUsers" data-owner-only="users"><i class="bi bi-person-gear"></i> Users</a>

    <button type="button" id="logoutBtn" class="org-sidebar-logout-link sidebar-logout-link">
      <i class="bi bi-box-arrow-right"></i> Logout
    </button>
  </nav>
</aside>

<div id="orgLogoutModal" class="org-logout-modal-overlay" hidden role="dialog" aria-modal="true" aria-labelledby="orgLogoutModalTitle">
  <div class="org-logout-modal" role="document">
    <h2 id="orgLogoutModalTitle">Log out</h2>
    <p class="org-logout-modal-message">Are you sure you want to log out?</p>
    <div class="org-logout-modal-actions">
      <button type="button" class="org-logout-modal-cancel" id="orgLogoutCancel">Cancel</button>
      <button type="button" class="org-logout-modal-confirm" id="orgLogoutConfirm">Log out</button>
    </div>
  </div>
</div>
