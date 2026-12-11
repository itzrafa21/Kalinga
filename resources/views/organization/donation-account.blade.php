<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Donation Account Verification - Kalinga</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.1/font/bootstrap-icons.css">
  @vite([
    'resources/css/app.css',
    'resources/js/app.js',
    'resources/js/auth-guard.js',
    'resources/js/organization-sidebar.js',
    'resources/js/organization-logout.js',
    'resources/js/organization-donation-account.js',
  ])
  @include('partials.org-layout-styles')
  @include('partials.maya-wallet-styles')
  <style>
    html, body.org-app {
      height: 100%;
      overflow: hidden;
      background: #effff4;
    }
    body.org-app { display: flex; }
    .org-main-content.main-content.donation-account-page {
      margin-left: 210px;
      max-width: none;
      width: calc(100% - 210px);
      height: 100vh;
      min-height: 100vh;
      padding: 65px 0 0;
      background: #effff4;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .donation-account-page__body {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      padding: 1.5rem 1.5rem 2.25rem;
    }
    .donation-account-page h1 {
      margin: 0 0 0.35rem;
      font-size: 1.75rem;
      font-weight: 800;
      color: #111827;
    }
    .donation-account-page .page-lead {
      margin: 0 0 1.25rem;
      color: #6b7280;
      font-size: 0.95rem;
      max-width: 40rem;
    }
    .maya-account-detail {
      background: #fff;
      border: 1px solid #d8e8df;
      border-radius: 14px;
      padding: 1.25rem 1.35rem;
      box-shadow: 0 2px 12px rgba(56, 107, 87, 0.08);
      margin-top: 1rem;
    }
    .maya-account-detail h2 {
      margin: 0 0 1rem;
      font-size: 1.05rem;
      color: #14532d;
    }
    .maya-account-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 1rem;
    }
    .maya-account-field label {
      display: block;
      font-size: 0.78rem;
      font-weight: 700;
      color: #6b7280;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      margin-bottom: 0.3rem;
    }
    .maya-account-field div {
      font-weight: 650;
      color: #111827;
    }
    .maya-proof-link {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      color: #166534;
      font-weight: 650;
      background: none;
      border: none;
      padding: 0;
      cursor: pointer;
      font: inherit;
      text-decoration: underline;
    }
    @media (max-width: 768px) {
      .org-main-content.main-content.donation-account-page {
        margin-left: 0;
        width: 100%;
      }
    }
  </style>
</head>
<body class="org-app">
  @include('partials.org-sidebar', ['activeNav' => 'donation-account'])
  @include('partials.org-topbar', ['pageTitle' => 'Donation Account'])

  <main class="org-main-content main-content donation-account-page" id="mainContent">
    <div class="donation-account-page__body">
      <h1>Donation Account Verification</h1>
      <p class="page-lead">Link your organization's Maya wallet so you can create monetary donation campaigns. Admin review is required before campaigns unlock.</p>

      <div id="mayaWalletCardHost"></div>
      <div id="mayaAccountDetailHost"></div>
    </div>
  </main>
</body>
</html>
