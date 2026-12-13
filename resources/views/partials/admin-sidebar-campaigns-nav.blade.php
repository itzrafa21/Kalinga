@php
  $campaignNavActive = $campaignNavActive ?? null;
  $campaignNavDashboard = !empty($campaignNavDashboard);
  $campaignsHref = $campaignNavDashboard ? '#campaigns' : '/admin/dashboard#campaigns';
  $accountsHref = $campaignNavDashboard ? '#donation-accounts' : '/admin/dashboard#donation-accounts';
  $isCampaignSection = in_array($campaignNavActive, ['campaigns', 'donation-accounts'], true);
@endphp
<div class="admin-nav-group admin-nav-group--campaigns{{ $isCampaignSection ? ' is-open' : '' }}" data-admin-nav-group="campaigns">
  <button
    type="button"
    class="admin-nav-group__toggle{{ $isCampaignSection ? ' is-active' : '' }}"
    data-admin-nav-toggle="campaigns"
    aria-expanded="{{ $isCampaignSection ? 'true' : 'false' }}"
  >
    <i class="ti ti-gift" aria-hidden="true"></i>
    <span>Campaigns</span>
    <i class="bi bi-chevron-down admin-nav-chevron" aria-hidden="true"></i>
  </button>
  <div class="admin-nav-group__menu" role="group" aria-label="Campaign sections">
    <a
      class="nav-item admin-nav-subitem{{ $campaignNavActive === 'campaigns' ? ' active' : '' }}"
      href="{{ $campaignsHref }}"
      @if ($campaignNavDashboard) data-tab="campaigns" @endif
    >
      Donation Campaigns
    </a>
    <a
      class="nav-item admin-nav-subitem{{ $campaignNavActive === 'donation-accounts' ? ' active' : '' }}"
      href="{{ $accountsHref }}"
      @if ($campaignNavDashboard) data-tab="donation-accounts" @endif
    >
      <span>Wallet Account Verification</span>
      @if ($campaignNavDashboard)
        <span class="admin-subtab-count" id="donationAccountsPendingBadge" hidden>0</span>
      @endif
    </a>
  </div>
</div>
<script>
(function () {
  document.querySelectorAll("[data-admin-nav-toggle]").forEach(function (btn) {
    if (btn.dataset.wired === "1") return;
    btn.dataset.wired = "1";
    btn.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      var group = btn.closest("[data-admin-nav-group]");
      if (!group) return;
      var open = !group.classList.contains("is-open");
      group.classList.toggle("is-open", open);
      document.documentElement.setAttribute(
        "data-campaigns-nav-open",
        open ? "1" : "0"
      );
      btn.setAttribute("aria-expanded", open ? "true" : "false");
    });
  });
})();
</script>
