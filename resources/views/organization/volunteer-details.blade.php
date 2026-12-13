<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Volunteer Details - Kalinga</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.1/font/bootstrap-icons.css">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@tabler/icons-webfont@3.19.0/dist/tabler-icons.min.css">
  @vite([
    'resources/css/app.css',
    'resources/js/app.js',
    'resources/js/auth-guard.js',
    'resources/js/organization-sidebar.js',
    'resources/js/organization-logout.js',
    'resources/js/volunteer-details.js',
  ])
  @include('partials.org-layout-styles')
  @include('partials.page-back-styles')
  <style>
    .org-main-content.main-content { padding: calc(65px + 1.25rem) 1.5rem 2rem; }

    .vd-page-head { margin-bottom: 0.75rem; }

    #detailLoading[hidden],
    #detailContent[hidden] {
      display: none !important;
    }
    .detail-loading-error {
      margin: 0 0 1rem;
      padding: 0.85rem 1rem;
      color: #b91c1c;
      background: #fff;
      border: 1px solid #fecaca;
      border-radius: 12px;
      font-size: 0.9rem;
    }

    .vol-overview {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      padding: 0 0 1.5rem;
    }
    .vol-hero-card,
    .vol-stat-card,
    .vol-profile-card,
    .vol-activity-card {
      background: #fff;
      border: 1px solid #e5ebe7;
      border-radius: 14px;
      box-shadow: 0 1px 4px rgba(56, 107, 87, 0.05);
    }
    .vol-hero-card {
      position: relative;
      display: flex;
      align-items: flex-start;
      gap: 1rem;
      padding: 1.25rem 1.35rem;
    }
    .vol-hero-avatar {
      position: relative;
      width: 112px;
      height: 112px;
      padding: 0.4rem;
      border-radius: 14px;
      border: 2px solid #16a34a;
      background: #fff;
      color: #166534;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 34px;
      font-weight: 700;
      flex-shrink: 0;
      overflow: hidden;
      box-sizing: border-box;
      line-height: 0;
    }
    .vol-hero-avatar__img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
      border-radius: 10px;
      background: #e8f5ee;
      position: relative;
      z-index: 1;
    }
    button.vol-hero-avatar {
      cursor: pointer;
      font: inherit;
      font-size: 34px;
      font-weight: 700;
      color: #166534;
      padding: 0.4rem;
    }
    button.vol-hero-avatar:hover {
      box-shadow: 0 0 0 2px rgba(22, 101, 52, 0.2);
    }
    .vol-hero-avatar__edit {
      position: absolute;
      right: 6px;
      bottom: 6px;
      z-index: 2;
      width: 26px;
      height: 26px;
      border-radius: 999px;
      background: #166534;
      color: #fff;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 13px;
      line-height: 1;
      pointer-events: none;
    }
    .vol-hero-avatar__img[hidden] { display: none !important; }
    .vol-hero-avatar__initials {
      position: absolute;
      inset: 0;
      z-index: 0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      line-height: 1;
      background: #e8f5ee;
      border-radius: 10px;
      margin: 0.4rem;
    }
    .vol-hero-avatar.has-photo .vol-hero-avatar__initials {
      visibility: hidden;
    }
    .vol-hero-copy {
      min-width: 0;
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }
    .vol-hero-name {
      margin: 0;
      color: #0f172a;
      font-size: 24px;
      font-weight: 700;
      line-height: 1.2;
      word-break: break-word;
    }
    .vol-hero-pills {
      display: flex;
      flex-wrap: wrap;
      gap: 0.45rem;
    }
    .vol-level-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 0.25rem 0.75rem;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 600;
      background: #dbeafe;
      color: #1d4ed8;
    }
    .vol-level-badge[hidden] { display: none !important; }
    .vol-hero-icons {
      display: flex;
      flex-wrap: wrap;
      gap: 0.55rem;
      margin-top: 0.15rem;
    }
    .vol-hero-icons[hidden] { display: none !important; }
    .vol-badge-icon {
      position: relative;
      width: 40px;
      height: 40px;
      border-radius: 50%;
      border: 2px solid #fff;
      box-shadow: 0 0 0 1px #d8e8df, 0 2px 6px rgba(3, 226, 255, 0.91);
      background: #e2e8f0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      overflow: visible;
      cursor: default;
      padding: 0;
      flex-shrink: 0;
    }
    .vol-badge-icon--special {
      box-shadow: 0 0 0 1px #c4b5fd, 0 2px 6px rgba(109, 40, 217, 0.12);
    }
    .vol-badge-icon img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      border-radius: 50%;
      display: block;
    }
    .vol-badge-icon__fallback {
      width: 100%;
      height: 100%;
      border-radius: 50%;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      color: #fff;
    }
    .vol-badge-icon__fallback i {
      font-size: 18px;
      line-height: 1;
    }
    .vol-badge-tip {
      position: absolute;
      left: 50%;
      top: calc(100% + 10px);
      transform: translateX(-50%);
      width: 220px;
      padding: 0.85rem 0.9rem;
      border-radius: 12px;
      background: #14532d;
      color: #f8fafc;
      box-shadow: 0 12px 28px rgba(20, 83, 45, 0.28);
      opacity: 0;
      visibility: hidden;
      pointer-events: none;
      transition: opacity 0.15s ease, visibility 0.15s ease;
      z-index: 20;
      text-align: center;
    }
    .vol-badge-tip::after {
      content: "";
      position: absolute;
      bottom: 100%;
      left: 50%;
      transform: translateX(-50%);
      border: 7px solid transparent;
      border-bottom-color: #14532d;
    }
    .vol-badge-icon:hover .vol-badge-tip,
    .vol-badge-icon:focus-within .vol-badge-tip {
      opacity: 1;
      visibility: visible;
    }
    .vol-badge-tip__media {
      width: 44px;
      height: 44px;
      border-radius: 50%;
      margin: 0 auto 0.55rem;
      overflow: hidden;
      background: #374151;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .vol-badge-tip__media img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .vol-badge-tip__kind {
      font-size: 11px;
      font-weight: 600;
      color: #cbd5e1;
      margin-bottom: 0.2rem;
    }
    .vol-badge-tip__name {
      font-size: 0.95rem;
      font-weight: 800;
      letter-spacing: 0.02em;
      text-transform: uppercase;
      color: #fff;
      line-height: 1.2;
    }
    .vol-badge-tip__desc {
      margin: 0.35rem 0 0;
      font-size: 12px;
      color: #94a3b8;
      line-height: 1.4;
    }

    .vol-top-row {
      display: grid;
      grid-template-columns: minmax(0, 1.55fr) minmax(220px, 280px);
      gap: 1rem;
      align-items: stretch;
    }
    .vol-stat-card {
      position: relative;
      padding: 1.25rem 3.25rem 1.25rem 1.35rem;
      display: flex;
      flex-direction: column;
      justify-content: flex-start;
      min-width: 0;
      min-height: 140px;
    }
    .vol-stat-card__icon {
      position: absolute;
      top: 1rem;
      right: 1rem;
      width: 40px;
      height: 40px;
      border-radius: 50%;
      border: 2px solid rgba(56, 107, 87, 0.35);
      background: rgba(56, 107, 87, 0.08);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 1.15rem;
      color: #386b57;
    }
    .vol-stat-card__title {
      margin: 0;
      font-size: 0.9rem;
      font-weight: 500;
      color: #374151;
    }
    .vol-stat-metrics {
      display: flex;
      gap: 2.25rem;
      align-items: flex-end;
      justify-content: center;
      text-align: center;
      flex: 1;
      margin-top: 0.75rem;
    }
    .vol-stat-metric {
      min-width: 0;
    }
    .vol-stat-card__value {
      color: #111827;
      font-size: 2.25rem;
      font-weight: 700;
      line-height: 1.1;
      margin: 0;
    }
    .vol-stat-metric-label {
      margin: 0.2rem 0 0;
      font-size: 0.72rem;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #64748b;
    }

    .vol-tabs {
      display: flex;
      gap: 1.25rem;
      border-bottom: 1px solid #e5ebe7;
      margin: 0.15rem 0 0;
    }
    .vol-tab {
      border: none;
      background: transparent;
      color: #64748b;
      font: inherit;
      font-size: 0.95rem;
      font-weight: 650;
      padding: 0.55rem 0.1rem 0.7rem;
      cursor: pointer;
      border-bottom: 2px solid transparent;
      margin-bottom: -1px;
    }
    .vol-tab:hover { color: #166534; }
    .vol-tab.active {
      color: #166534;
      border-bottom-color: #166534;
    }
    .vol-tab-panel[hidden] { display: none !important; }

    .vol-profile-card,
    .vol-activity-card {
      padding: 1.15rem 1.25rem 1.25rem;
    }
    .vol-profile-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0.95rem 1.25rem;
    }
    .vol-profile-field:nth-child(4),
    .vol-profile-field:nth-child(8) {
      grid-column: 1 / -1;
    }
    .vol-profile-field {
      display: flex;
      flex-direction: column;
      gap: 0.2rem;
      min-width: 0;
    }
    .vol-profile-field__label {
      color: #64748b;
      font-size: 12px;
      font-weight: 500;
    }
    .vol-profile-field__value {
      color: #0f172a;
      font-size: 14px;
      font-weight: 500;
      line-height: 1.4;
      word-break: break-word;
      white-space: pre-wrap;
    }

    .vol-activity-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-end;
      gap: 0.75rem;
      margin-bottom: 0.85rem;
    }
    .vol-activity-filters {
      display: inline-flex;
      flex-wrap: wrap;
      gap: 0.4rem;
    }
    .vol-activity-filter {
      border: 1px solid #dbe4dc;
      background: #fff;
      color: #64748b;
      border-radius: 999px;
      padding: 0.35rem 0.85rem;
      font: inherit;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .vol-activity-filter:hover {
      color: #166534;
      border-color: #86efac;
      background: #f8faf9;
    }
    .vol-activity-filter.active {
      background: #166534;
      border-color: #166534;
      color: #fff;
    }
    .vol-activity-table-wrap {
      background: #fff;
      border: 1px solid #d8e8df;
      border-radius: 12px;
      box-shadow: 0 2px 12px rgba(56, 107, 87, 0.08);
      overflow-x: auto;
    }
    .vol-activity-table {
      width: 100%;
      border-collapse: collapse;
      min-width: 720px;
      font-size: 0.85rem;
    }
    .vol-activity-table th,
    .vol-activity-table td {
      padding: 8px 10px;
      font-size: 0.85rem;
      text-align: left;
      vertical-align: middle;
    }
    .vol-activity-table th.vol-activity-num,
    .vol-activity-table td.vol-activity-num {
      text-align: center;
    }
    .vol-activity-table thead th {
      padding: 12px 14px;
      background: #386b57 !important;
      color: #ffffff !important;
      font-size: 14px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      white-space: nowrap;
      border: none;
      border-bottom: 2px solid #163d30;
    }
    .vol-activity-table thead th:first-child { border-radius: 11px 0 0 0; }
    .vol-activity-table thead th:last-child { border-radius: 0 11px 0 0; }
    .vol-activity-title-link {
      color: #166534;
      font-weight: 600;
      text-decoration: none;
    }
    .vol-activity-title-link:hover {
      color: #15803d;
      text-decoration: underline;
    }
    .vol-activity-table tbody td {
      font-weight: 400;
      color: #374151;
      background: #fff;
      border-bottom: 1px solid #c5d9ce;
      word-break: break-word;
    }
    .vol-activity-table tbody tr:hover td { background: #eef6f1; }
    .vol-activity-table tbody tr:nth-child(even) td { background: #f6faf8; }
    .vol-activity-table tbody tr:nth-child(even):hover td { background: #e8f3ec; }
    .vol-activity-table tbody tr:last-child td:first-child { border-radius: 0 0 0 11px; }
    .vol-activity-table tbody tr:last-child td:last-child { border-radius: 0 0 11px 0; }
    .vol-activity-empty {
      text-align: center;
      color: #64748b !important;
      font-weight: 500 !important;
      padding: 1.25rem 0.75rem !important;
      background: #fff !important;
    }

    @media (max-width: 960px) {
      .vol-top-row { grid-template-columns: 1fr; }
    }
    @media (max-width: 720px) {
      .vol-profile-grid { grid-template-columns: 1fr; }
      .vol-profile-field:nth-child(4),
      .vol-profile-field:nth-child(8) { grid-column: auto; }
      .vol-hero-card { flex-direction: column; }
      .vol-badge-tip {
        left: 0;
        transform: none;
        width: 200px;
      }
      .vol-badge-tip::after {
        left: 18px;
        transform: none;
      }
    }
  </style>
</head>
<body class="org-app">
  @include('partials.org-sidebar', ['activeNav' => 'volunteers'])
  @include('partials.org-topbar', ['pageTitle' => 'Volunteer Details'])

  <main class="org-main-content main-content">
    <header class="vd-page-head">
      <a href="/organization/volunteers" class="page-back">
        <i class="bi bi-arrow-left" aria-hidden="true"></i> Back
      </a>
    </header>

    <div id="detailLoading" aria-live="polite" hidden></div>

    <div id="detailContent" class="vol-overview">
      <div class="vol-top-row">
        <section class="vol-hero-card" aria-label="Volunteer profile">
          <button type="button" class="vol-hero-avatar" id="applicantAvatarWrap" title="Change photo" aria-label="Change volunteer photo">
            <img id="applicantAvatarImg" class="vol-hero-avatar__img" alt="" hidden>
            <span id="applicantAvatarInitial" class="vol-hero-avatar__initials">?</span>
            <span class="vol-hero-avatar__edit" aria-hidden="true"><i class="bi bi-camera"></i></span>
            <input type="file" id="applicantAvatarFile" accept="image/jpeg,image/png,image/webp,image/gif" hidden>
          </button>
          <div class="vol-hero-copy">
            <h2 class="vol-hero-name" id="applicantName">Volunteer</h2>
            <div class="vol-hero-pills">
              <span class="vol-level-badge" id="applicantLevel" hidden></span>
            </div>
            <div class="vol-hero-icons" id="applicantBadges" aria-label="Unlocked badges" hidden></div>
          </div>
        </section>

        <aside class="vol-stat-card" aria-label="Volunteer stats">
          <span class="vol-stat-card__icon" aria-hidden="true"><i class="bi bi-bar-chart"></i></span>
          <p class="vol-stat-card__title">Volunteer stats</p>
          <div class="vol-stat-metrics">
            <div class="vol-stat-metric">
              <p class="vol-stat-card__value" id="vdMissionsCount">0</p>
              <p class="vol-stat-metric-label">Missions</p>
            </div>
            <div class="vol-stat-metric">
              <p class="vol-stat-card__value" id="vdHoursCount">0</p>
              <p class="vol-stat-metric-label">Hours</p>
            </div>
          </div>
        </aside>
      </div>

      <div class="vol-tabs" role="tablist" aria-label="Volunteer sections">
        <button type="button" class="vol-tab active" data-vol-tab="overview" role="tab" aria-selected="true">Profile Information</button>
        <button type="button" class="vol-tab" data-vol-tab="activity" role="tab" aria-selected="false">Activity</button>
      </div>

      <div class="vol-tab-panel" data-vol-panel="overview">
        <section class="vol-profile-card">
          <div class="vol-profile-grid" id="applicantProfileGrid">
            <div class="vol-profile-field">
              <span class="vol-profile-field__label">Full name</span>
              <div class="vol-profile-field__value" id="profileFieldName">—</div>
            </div>
            <div class="vol-profile-field">
              <span class="vol-profile-field__label">Email</span>
              <div class="vol-profile-field__value" id="profileFieldEmail">—</div>
            </div>
            <div class="vol-profile-field">
              <span class="vol-profile-field__label">Phone</span>
              <div class="vol-profile-field__value" id="profileFieldPhone">Not provided</div>
            </div>
            <div class="vol-profile-field">
              <span class="vol-profile-field__label">Address</span>
              <div class="vol-profile-field__value" id="profileFieldAddress">Not provided</div>
            </div>
            <div class="vol-profile-field">
              <span class="vol-profile-field__label">Birthdate</span>
              <div class="vol-profile-field__value" id="profileFieldBirthdate">Not provided</div>
            </div>
            <div class="vol-profile-field">
              <span class="vol-profile-field__label">Gender</span>
              <div class="vol-profile-field__value" id="profileFieldGender">Not provided</div>
            </div>
            <div class="vol-profile-field">
              <span class="vol-profile-field__label">Occupation</span>
              <div class="vol-profile-field__value" id="profileFieldOccupation">Not provided</div>
            </div>
            <div class="vol-profile-field">
              <span class="vol-profile-field__label">Skills / Interests</span>
              <div class="vol-profile-field__value" id="profileFieldSkills">Not provided</div>
            </div>
          </div>
        </section>
      </div>

      <div class="vol-tab-panel" data-vol-panel="activity" hidden>
        <section class="vol-activity-card">
          <div class="vol-activity-head">
            <div class="vol-activity-filters" role="group" aria-label="Activity filters">
              <button type="button" class="vol-activity-filter active" data-vol-activity-filter="all" aria-pressed="true">All</button>
              <button type="button" class="vol-activity-filter" data-vol-activity-filter="missions" aria-pressed="false">Missions</button>
              <button type="button" class="vol-activity-filter" data-vol-activity-filter="donations" aria-pressed="false">Donations</button>
            </div>
          </div>
          <div class="vol-activity-table-wrap">
            <table class="vol-activity-table">
              <thead>
                <tr>
                  <th class="th-sortable" id="volActivityDateSortHeader" aria-sort="descending">
                    <button type="button" class="th-sort-btn">
                      Date <i class="bi bi-arrow-down-up th-sort-icon" aria-hidden="true"></i>
                    </button>
                  </th>
                  <th>Title</th>
                  <th>Description</th>
                  <th class="vol-activity-num">Amount</th>
                  <th class="vol-activity-num">Hours</th>
                  <th class="vol-activity-num">Points</th>
                </tr>
              </thead>
              <tbody id="volActivityTableBody" data-vol-activity-body>
                <tr><td colspan="6" class="vol-activity-empty">No activity yet</td></tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  </main>
</body>
</html>
