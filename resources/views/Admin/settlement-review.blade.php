<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Review settlement - Admin Kalinga</title>
  <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.2/dist/css/bootstrap.min.css" rel="stylesheet">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@tabler/icons-webfont@3.19.0/dist/tabler-icons.min.css">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.1/font/bootstrap-icons.css">
  @vite(['resources/css/app.css', 'resources/js/admin-settlement-review.js'])
  <style>
    @include('partials.sidebar-logo-mark-styles')
  </style>
  @include('partials.admin-topbar-styles')
  @include('partials.admin-settlement-styles')
</head>
<body class="admin-app admin-settlements-app" data-settlement-id="{{ $settlementId }}">
  @include('partials.admin-settlement-shell-start', [
    'activeAdminNav' => 'settlements',
    'pageTitle' => 'Review settlement',
  ])

  <div class="stl-toolbar" style="margin-bottom:1rem;">
    <a class="stl-btn stl-btn--secondary" href="/admin/settlements"><i class="bi bi-arrow-left"></i> Back to queue</a>
  </div>
  <div id="reviewRoot">
    <div class="stl-card"><span class="stl-skel" style="height:18px;width:50%;"></span></div>
  </div>

  @include('partials.admin-settlement-shell-end')

  <div id="rejectModal" class="stl-modal-overlay" hidden>
    <div class="stl-modal" role="dialog" aria-modal="true" aria-labelledby="rejectTitle">
      <h2 id="rejectTitle">Reject this request?</h2>
      <label class="stl-label" for="rejectReason">Reason (required)</label>
      <textarea id="rejectReason" class="stl-textarea" placeholder="Explain why this request is rejected"></textarea>
      <div class="stl-field-error" id="rejectReasonError"></div>
      <div class="stl-modal-actions" style="margin-top:0.85rem;">
        <button type="button" class="stl-btn stl-btn--secondary" id="rejectDismiss">Cancel</button>
        <button type="button" class="stl-btn stl-btn--danger" id="rejectConfirm">Reject request</button>
      </div>
    </div>
  </div>
  @include('partials.admin-logout-modal')
</body>
</html>
