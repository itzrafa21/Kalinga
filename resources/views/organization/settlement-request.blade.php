<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Request settlement - Kalinga</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.1/font/bootstrap-icons.css">
  @vite([
    'resources/css/app.css',
    'resources/js/app.js',
    'resources/js/auth-guard.js',
    'resources/js/organization-sidebar.js',
    'resources/js/organization-logout.js',
    'resources/js/organization-settlement-request.js'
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
    .page-top { margin-bottom: 1rem; }
    .page-top p { margin: 0 0 1rem; }
  </style>
</head>
<body class="org-app">
  @include('partials.org-sidebar', ['activeNav' => 'settlements'])
  @include('partials.org-topbar', ['pageTitle' => 'Request settlement'])
  <main class="org-main-content main-content settlement-page">
    <div class="settlement-page__body">
      <div class="page-top">
        <a class="stl-btn stl-btn--secondary" href="/donation/settlements"><i class="bi bi-arrow-left"></i> Back</a>
        <h1>Request settlement</h1>
        <p>Ask Kalinga to release donated funds for one of your published campaigns.</p>
      </div>
      <div id="requestPageError" class="stl-error" hidden></div>
      <form id="settlementRequestForm" class="stl-form-layout" novalidate>
        <section class="stl-card">
          <h2>Request details</h2>
          <div class="stl-field">
            <label class="stl-label" for="reqCampaign">Campaign</label>
            <select id="reqCampaign" class="stl-select" required>
              <option value="">Loading campaigns…</option>
            </select>
            <div class="stl-field-error" id="errCampaign"></div>
          </div>
          <div class="stl-field">
            <label class="stl-label" for="reqAmount">Amount (₱)</label>
            <input id="reqAmount" class="stl-input" type="number" min="0.01" step="0.01" inputmode="decimal" required placeholder="0.00">
            <div class="stl-inline-actions">
              <button type="button" class="stl-chip-btn" id="btnFull">Request full amount</button>
            </div>
            <div class="stl-field-error" id="errAmount"></div>
          </div>
          <div class="stl-field">
            <label class="stl-label" for="reqMethod">Payout method</label>
            <select id="reqMethod" class="stl-select" required>
              <option value="maya">Maya</option>
              <option value="gcash">GCash</option>
              <option value="bank">Bank transfer</option>
            </select>
          </div>
          <div class="stl-field">
            <label class="stl-label" for="reqMaya">Maya / payout number</label>
            <input id="reqMaya" class="stl-input" required maxlength="40" placeholder="09XXXXXXXXX" autocomplete="tel">
            <div class="stl-field-error" id="errMaya"></div>
          </div>
          <div class="stl-field">
            <label class="stl-label" for="reqAccountName">Account name</label>
            <input id="reqAccountName" class="stl-input" required maxlength="120" placeholder="Name registered to the account">
            <div class="stl-field-error" id="errAccountName"></div>
          </div>
          <div class="stl-field">
            <label class="stl-label" for="reqNote">Note to admin (optional)</label>
            <textarea id="reqNote" class="stl-textarea" maxlength="500" placeholder="Anything the reviewer should know"></textarea>
          </div>
          <button type="submit" class="stl-btn stl-btn--primary" id="reqSubmitBtn">Submit request</button>
        </section>
        <aside>
          <div id="reqSummary" class="stl-card"></div>
          <div class="stl-card stl-next">
            <strong>What happens next</strong>
            <ol>
              <li>Your request is queued as <em>Pending</em>.</li>
              <li>A Kalinga admin reviews amount and payout details.</li>
              <li>After approval, they send funds via Maya and mark it <em>Sent</em> with a reference number.</li>
            </ol>
          </div>
        </aside>
      </form>
    </div>
  </main>
</body>
</html>
