<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Settlement detail - Kalinga</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.1/font/bootstrap-icons.css">
  @vite([
    'resources/css/app.css',
    'resources/js/app.js',
    'resources/js/auth-guard.js',
    'resources/js/organization-sidebar.js',
    'resources/js/organization-logout.js',
    'resources/js/organization-settlement-detail.js'
  ])
  @include('partials.org-layout-styles')
  @include('partials.org-settlement-styles')
  <style>
    html, body.org-app { height: 100%; overflow: hidden; background: #ecfdf3; }
    body.org-app { display: flex; }
    .org-main-content.main-content.settlement-page {
      margin-left: 210px; width: calc(100% - 210px); height: 100vh;
      padding: 65px 0 0; background: #ecfdf3; display: flex; flex-direction: column; overflow: hidden;
    }
    .settlement-page__body { flex: 1; min-height: 0; overflow-y: auto; padding: 1.5rem 1.5rem 2.25rem; }
    .detail-grid { display: grid; grid-template-columns: 1.1fr 0.9fr; gap: 1rem; }
    @media (max-width: 900px) { .detail-grid { grid-template-columns: 1fr; } }
  </style>
</head>
<body class="org-app" data-settlement-id="{{ $settlementId }}">
  @include('partials.org-sidebar', ['activeNav' => 'settlements'])
  @include('partials.org-topbar', ['pageTitle' => 'Settlement detail'])
  <main class="org-main-content main-content settlement-page">
    <div class="settlement-page__body">
      <a class="page-back" href="/donation/settlements"><i class="bi bi-arrow-left" aria-hidden="true"></i> Back</a>
      <div class="stl-toolbar" style="margin-bottom:1rem; justify-content: flex-end;">
        <div id="detailActions"></div>
      </div>
      <div id="detailRoot">
        <div class="stl-card"><span class="stl-skel" style="height:18px;width:40%;"></span></div>
      </div>
    </div>
  </main>

  <div id="cancelModal" class="stl-modal-overlay" hidden>
    <div class="stl-modal" role="dialog" aria-modal="true" aria-labelledby="cancelTitle">
      <h2 id="cancelTitle">Cancel this request?</h2>
      <p>This cannot be undone. The reserved amount will become available again.</p>
      <div class="stl-modal-actions">
        <button type="button" class="stl-btn stl-btn--secondary" id="cancelDismiss">Keep request</button>
        <button type="button" class="stl-btn stl-btn--danger" id="cancelConfirm">Yes, cancel</button>
      </div>
    </div>
  </div>
</body>
</html>
