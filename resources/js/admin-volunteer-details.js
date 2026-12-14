import { auth, db } from "./firebase.js";
import "./admin-theme.js";
import { adminAlert } from "./admin-dialog.js";
import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  collectionGroup,
  doc,
  getDoc,
  getDocs,
  query,
  updateDoc,
  where,
} from "firebase/firestore";
import {
  computeMissionDurationHours,
  loadPlatformConfig,
  resolveMissionPoints,
  resolveUnlockedBadges,
  resolveVolunteerLevel,
} from "./platform-config.js";
import {
  computeGlobalVolunteerStats,
  persistVolunteerLiveTotals,
  readStoredProfileStats,
  normalizePersonName,
} from "./volunteer-stats.js";
import { resolveMissionIdFromApplication } from "./application-storage.js";
import { donationBadgeStatsForUser } from "./donation-badge-stats.js";
import { leaderboardRanksForUser } from "./leaderboard-badge-stats.js";
import {
  ADMIN_CACHE_KEYS,
  invalidateAdminCache,
  readAdminCache,
  writeAdminCache,
} from "./admin-data-cache.js";
import { openDocumentForView, uploadImageToCloudinary } from "./cloudinary-upload.js";
import { setAdminLastUpdated } from "./admin-detail-meta.js";
import {
  compareDateMs,
  wireDateSortHeader,
} from "./table-date-sort.js";
import { calculateMissionScheduleStatus } from "./mission-status.js";

const volunteerId = document.body.dataset.volunteerId || "";

const VOLUNTEER_DETAIL_CACHE_VERSION = "v8";
let volunteerDetailTab = "overview";

function volunteerDetailKey() {
  return `volunteer-detail-${VOLUNTEER_DETAIL_CACHE_VERSION}:${volunteerId}`;
}

function clearLegacyVolunteerDetailCache() {
  if (!volunteerId) return;
  const legacyKeys = [
    `volunteer-detail:${volunteerId}`,
    `volunteer-detail-v2:${volunteerId}`,
    `volunteer-detail-v3:${volunteerId}`,
    `volunteer-detail-v4:${volunteerId}`,
    `volunteer-detail-v5:${volunteerId}`,
    `volunteer-detail-v6:${volunteerId}`,
    `volunteer-detail-v7:${volunteerId}`,
  ];
  try {
    legacyKeys.forEach((legacy) => {
      localStorage.removeItem(`kalinga-admin:${legacy}`);
      sessionStorage.removeItem(`kalinga-admin:${legacy}`);
    });
  } catch {
    /* ignore */
  }
}

function persistVolunteerDetail(volunteer) {
  if (volunteerEditing) return;
  const body = document.getElementById("volunteerPageBody");
  const actions = document.getElementById("volunteerPageActions");
  const bodyHtml = body?.innerHTML || "";
  if (!bodyHtml.trim() || bodyHtml.toLowerCase().includes("loading volunteer")) return;
  writeAdminCache(volunteerDetailKey(), {
    bodyHtml,
    footerHtml: actions?.innerHTML || "",
    record: {
      view: volunteer,
      raw: currentVolunteerRaw,
      global: volunteerGlobal,
    },
  });
}

function bindVolunteerActions(volunteer) {
  document.getElementById("volEditBtn")?.addEventListener("click", () => {
    volunteerEditing = true;
    paintVolunteer(volunteer);
  });
  document.getElementById("volCancelEditBtn")?.addEventListener("click", () => {
    volunteerEditing = false;
    paintVolunteer(buildVolunteerFromDoc(volunteerId, currentVolunteerRaw || {}, volunteerGlobal));
  });
  document.getElementById("volSaveBtn")?.addEventListener("click", () => {
    void saveVolunteerEdits();
  });
}
let volunteerEditing = false;
/** @type {Record<string, any>|null} */
let currentVolunteerRaw = null;
/** @type {Record<string, any>|null} */
let volunteerGlobal = null;
/** @type {Array<Record<string, any>>} */
let volunteerActivityItems = [];
/** @type {'asc'|'desc'} */
let activityDateSortDir = "desc";
let volunteerActivityFilter = "all";
let volunteerActivityLoading = false;
/** @type {Record<string, any>|null} */
let lastPaintedVolunteer = null;
/** @type {{ donationCount: number|null, donationRank: number|null }|null} */
let donationBadgeStats = null;
let leaderboardRanks = null;

function escapeHtml(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function isAdminEmail(email) {
  const value = String(email || "");
  return value.includes("@admin.kalinga.com") || value.includes("admin@");
}

function showText(value) {
  const text = String(value ?? "").trim();
  return text ? escapeHtml(text) : "—";
}

function editControl(name, value, { multiline = false } = {}) {
  const safeName = escapeHtml(name);
  const safeValue = escapeHtml(value ?? "");
  if (multiline) {
    return `<textarea class="org-edit-input" name="${safeName}" rows="3">${safeValue}</textarea>`;
  }
  return `<input class="org-edit-input" type="text" name="${safeName}" value="${safeValue}">`;
}

function readEditValue(name) {
  const el = document.querySelector(`#volunteerPageBody [name="${CSS.escape(name)}"]`);
  return el ? String(el.value || "").trim() : "";
}

function volInitials(name) {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return "V";
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return `${parts[0][0] || ""}${parts[parts.length - 1][0] || ""}`.toUpperCase();
}

function volProfileField(label, valueHtml) {
  return `
    <div class="vol-profile-field">
      <span class="vol-profile-field__label">${escapeHtml(label)}</span>
      <div class="vol-profile-field__value">${valueHtml}</div>
    </div>`;
}

function volStatCard(label, valueHtml) {
  return `
    <div class="vol-stat-card">
      <span class="vol-stat-card__label">${escapeHtml(label)}</span>
      <div class="vol-stat-card__value">${valueHtml}</div>
    </div>`;
}

function parseVolunteerDate(value) {
  if (!value) return null;
  let d = null;
  if (typeof value?.toDate === "function") {
    try {
      d = value.toDate();
    } catch {
      d = null;
    }
  } else if (typeof value?.seconds === "number") {
    d = new Date(value.seconds * 1000);
  } else if (typeof value?._seconds === "number") {
    d = new Date(value._seconds * 1000);
  } else {
    d = value instanceof Date ? value : new Date(value);
  }
  if (!d || Number.isNaN(d.getTime())) return null;
  return d;
}

function formatActivityDate(value) {
  const d = parseVolunteerDate(value);
  if (!d) return "—";
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function activityHoursHtml(item) {
  if (item.kind === "donation") return "—";
  const hours = Number(item.hours) || 0;
  return escapeHtml(hours > 0 ? `${hours}h` : "0h");
}

function activityPointsHtml(item) {
  if (item.kind === "donation") return "—";
  const points = Number(item.points) || 0;
  return escapeHtml(String(points));
}

function truncateActivityDescription(text, maxLen = 120) {
  const s = String(text ?? "").trim();
  if (!s) return "—";
  if (s.length <= maxLen) return s;
  return `${s.slice(0, maxLen)}…`;
}

function activityDetailHref(item = {}) {
  const kind = String(item.kind || "");
  if (kind === "donation") {
    const campaignId = String(item.campaignId || "").trim();
    if (!campaignId) return "";
    return `/admin/campaigns/${encodeURIComponent(campaignId)}`;
  }
  if (kind === "mission") {
    const missionId = String(item.id || "").trim();
    if (!missionId) return "";
    const orgId = String(item.orgId || "").trim();
    return `/admin/missions/${encodeURIComponent(missionId)}${
      orgId ? `?orgId=${encodeURIComponent(orgId)}` : ""
    }`;
  }
  return "";
}

function activityTitleHtml(item = {}) {
  const label = item.title || item.name || "—";
  const href = activityDetailHref(item);
  if (!href) return escapeHtml(label);
  return `<a class="vol-activity-title-link" href="${escapeHtml(href)}">${escapeHtml(label)}</a>`;
}

function activityRowsHtml(filter = volunteerActivityFilter) {
  if (volunteerActivityLoading && !volunteerActivityItems.length) {
    return `<tr><td colspan="5" class="vol-activity-empty">Loading activity…</td></tr>`;
  }
  const rows = volunteerActivityItems
    .filter((item) => {
      if (filter === "missions") return item.kind === "mission";
      if (filter === "donations") return item.kind === "donation";
      return true;
    })
    .sort((a, b) =>
      compareDateMs(a.sortMs || 0, b.sortMs || 0, activityDateSortDir)
    );
  if (!rows.length) {
    return `<tr><td colspan="5" class="vol-activity-empty">No activity yet</td></tr>`;
  }
  return rows
    .map((item) => {
      const fullDesc = String(item.description || "").trim();
      const desc = truncateActivityDescription(fullDesc, 120);
      return `
      <tr data-activity-kind="${escapeHtml(item.kind)}">
        <td class="text-nowrap">${escapeHtml(formatActivityDate(item.date))}</td>
        <td>${activityTitleHtml(item)}</td>
        <td ${fullDesc ? `title="${escapeHtml(fullDesc)}"` : ""}>${escapeHtml(desc)}</td>
        <td class="text-nowrap vol-activity-num">${activityHoursHtml(item)}</td>
        <td class="text-nowrap vol-activity-num">${activityPointsHtml(item)}</td>
      </tr>`;
    })
    .join("");
}

function wireVolunteerDetailUi(root) {
  if (!root) return;

  if (root.dataset.volAvatarWired !== "1") {
    root.dataset.volAvatarWired = "1";
    root.addEventListener("click", (event) => {
      const editBtn = event.target.closest("[data-vol-avatar-edit]");
      if (editBtn && root.contains(editBtn)) {
        if (event.target.closest("input[type='file']")) return;
        event.preventDefault();
        editBtn.querySelector("[data-vol-avatar-file]")?.click();
        return;
      }
      const btn = event.target.closest(".vol-hero-avatar--view[data-vol-avatar-url]");
      if (!btn || !root.contains(btn)) return;
      const url = String(btn.getAttribute("data-vol-avatar-url") || "").trim();
      if (!url) return;
      event.preventDefault();
      const name = String(
        btn.getAttribute("data-vol-avatar-name") || "Volunteer photo"
      ).trim();
      openDocumentForView(url, name);
    });
    root.addEventListener("change", (event) => {
      const input = event.target.closest("[data-vol-avatar-file]");
      if (!input || !root.contains(input)) return;
      const file = input.files?.[0] || null;
      input.value = "";
      if (file) void uploadVolunteerPhoto(file);
    });
  }

  const dateSortHeader = root.querySelector("#volActivityDateSortHeader");
  if (dateSortHeader) {
    dateSortHeader.dataset.sortWired = "";
    wireDateSortHeader(dateSortHeader, {
      getDir: () => activityDateSortDir,
      setDir: (dir) => {
        activityDateSortDir = dir === "asc" ? "asc" : "desc";
      },
      onSort: () => {
        root.querySelectorAll("[data-vol-activity-body]").forEach((tbody) => {
          tbody.innerHTML = activityRowsHtml(volunteerActivityFilter);
        });
      },
    });
  }

  const filterButtons = Array.from(
    root.querySelectorAll("[data-vol-activity-filter]")
  );
  filterButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      volunteerActivityFilter = btn.getAttribute("data-vol-activity-filter") || "all";
      filterButtons.forEach((other) => {
        const active =
          other.getAttribute("data-vol-activity-filter") === volunteerActivityFilter;
        other.classList.toggle("active", active);
        other.setAttribute("aria-pressed", active ? "true" : "false");
      });
      root.querySelectorAll("[data-vol-activity-body]").forEach((tbody) => {
        tbody.innerHTML = activityRowsHtml(volunteerActivityFilter);
      });
    });
  });

  const tabs = Array.from(root.querySelectorAll("[data-vol-tab]"));
  const panels = Array.from(root.querySelectorAll("[data-vol-panel]"));
  if (!tabs.length) return;
  const activate = (name) => {
    volunteerDetailTab = name || "overview";
    tabs.forEach((tab) => {
      const active = tab.getAttribute("data-vol-tab") === volunteerDetailTab;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", active ? "true" : "false");
    });
    panels.forEach((panel) => {
      panel.hidden = panel.getAttribute("data-vol-panel") !== volunteerDetailTab;
    });
  };
  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      activate(tab.getAttribute("data-vol-tab") || "overview");
    });
  });
  activate(volunteerDetailTab);
}

function wireVolunteerActivityFilters(root) {
  wireVolunteerDetailUi(root);
}

function renderBadgeIcon(badge) {
  const isSpecial = badge.type === "special";
  const color = badge.color || (isSpecial ? "#8b5cf6" : "#94a3b8");
  const iconClass = isSpecial ? "ti ti-award" : "ti ti-medal";
  const fallback = `<span class="vol-badge-icon__fallback" style="background:${escapeHtml(color)}"><i class="${iconClass}" aria-hidden="true"></i></span>`;
  const tipFallback = `<span class="vol-badge-icon__fallback" style="background:${escapeHtml(color)};width:100%;height:100%;"><i class="${iconClass}" aria-hidden="true"></i></span>`;
  const media = badge.imageUrl
    ? `<img src="${escapeHtml(badge.imageUrl)}" alt="">`
    : fallback;
  const tipMedia = badge.imageUrl
    ? `<img src="${escapeHtml(badge.imageUrl)}" alt="">`
    : tipFallback;
  const kind = isSpecial
    ? `Special badge${badge.rarity ? ` · ${escapeHtml(String(badge.rarity))}` : ""}`
    : "Volunteer level";
  return `
    <button type="button" class="vol-badge-icon${isSpecial ? " vol-badge-icon--special" : ""}" aria-label="${escapeHtml(badge.name || "Badge")}">
      ${media}
      <span class="vol-badge-tip" role="tooltip">
        <span class="vol-badge-tip__media">${tipMedia}</span>
        <span class="vol-badge-tip__kind">${kind}</span>
        <span class="vol-badge-tip__name">${escapeHtml(badge.name || "Badge")}</span>
        ${
          badge.description
            ? `<p class="vol-badge-tip__desc">${escapeHtml(badge.description)}</p>`
            : ""
        }
      </span>
    </button>`;
}

function toActivityMs(value) {
  if (!value) return 0;
  if (typeof value?.toMillis === "function") return value.toMillis() || 0;
  if (typeof value?.seconds === "number") return value.seconds * 1000;
  const t = new Date(value).getTime();
  return Number.isFinite(t) ? t : 0;
}

function isActivityParticipationStatus(status) {
  const s = String(status || "").toLowerCase();
  return s === "approved" || s === "accepted" || s === "completed";
}

/** True when a joined mission has not started and is not finished. */
function missionIsStillUpcoming(mission, app = {}) {
  const appStatus = String(app.status || "").toLowerCase();
  if (
    appStatus === "completed" ||
    app.attended === true ||
    app.missionCompleted === true
  ) {
    return false;
  }
  if (!mission || mission.__activityInHistory) return false;

  const stored = String(mission.status || mission.workflowStatus || "").toLowerCase();
  if (
    stored === "completed" ||
    stored === "done" ||
    stored === "history" ||
    mission.movedToHistoryAt != null ||
    mission.pointsAwarded === true
  ) {
    return false;
  }

  const scheduled = calculateMissionScheduleStatus(mission);
  if (scheduled === "Open") return true;
  if (scheduled === "Ongoing" || scheduled === "Completed") return false;

  const startKey = String(mission.date || mission.endDate || "").trim();
  if (!startKey) return false;
  const start = new Date(`${startKey}T00:00:00`);
  if (Number.isNaN(start.getTime())) return false;
  return start.getTime() > Date.now();
}

function hoursFromActivityRecord(data = {}, mission = null) {
  const fromRecord = Number(
    data.durationHours ?? data.missionDurationHours ?? data.hours ?? data.totalHours
  );
  if (Number.isFinite(fromRecord) && fromRecord > 0) return fromRecord;
  if (!mission) return 0;
  const stored = Number(mission.durationHours);
  if (Number.isFinite(stored) && stored > 0) return stored;
  return computeMissionDurationHours(mission) || 0;
}

async function resolveActivityMissionDoc(missionId, orgId = "") {
  const oid = String(orgId || "").trim();
  const refs = [];
  if (oid) {
    refs.push(
      doc(db, "organizations", oid, "missions", missionId),
      doc(db, "organizations", oid, "history", missionId)
    );
  }
  refs.push(doc(db, "mission_submissions", missionId));

  for (const ref of refs) {
    try {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const data = snap.data() || {};
        if (String(ref.path || "").includes("/history/")) {
          data.__activityInHistory = true;
        }
        return data;
      }
    } catch {
      /* try next */
    }
  }
  return null;
}

const activityOrgNameCache = new Map();

async function resolveActivityOrgName(orgId = "", fallback = "") {
  const known = String(fallback || "").trim();
  if (known) return known;
  const oid = String(orgId || "").trim();
  if (!oid) return "";
  if (activityOrgNameCache.has(oid)) return activityOrgNameCache.get(oid);
  try {
    const snap = await getDoc(doc(db, "organizations", oid));
    const data = snap.exists() ? snap.data() || {} : {};
    const name =
      data.name ||
      data.organizationName ||
      data.orgName ||
      data.displayName ||
      "";
    activityOrgNameCache.set(oid, name);
    return name;
  } catch {
    activityOrgNameCache.set(oid, "");
    return "";
  }
}

async function loadVolunteerMissionActivityDocs(userId) {
  const docs = [];
  const seenPaths = new Set();
  const pushUnique = (snap) => {
    if (!snap?.docs) return;
    snap.docs.forEach((docSnap) => {
      const key = docSnap.ref?.path || docSnap.id;
      if (!key || seenPaths.has(key)) return;
      seenPaths.add(key);
      docs.push(docSnap);
    });
  };

  const results = await Promise.allSettled([
    getDocs(collection(db, "users", userId, "pointsLedger")),
    getDocs(collection(db, "users", userId, "applications")),
    getDocs(
      query(collectionGroup(db, "applications"), where("userId", "==", userId))
    ),
  ]);

  if (results[0].status === "fulfilled") {
    results[0].value.docs.forEach((docSnap) => {
      docs.push({ __source: "ledger", docSnap });
    });
  } else {
    console.warn("[WARN] volunteer activity ledger:", results[0].reason);
  }

  if (results[1].status === "fulfilled") {
    pushUnique(results[1].value);
  } else {
    console.warn("[WARN] volunteer activity user applications:", results[1].reason);
  }

  if (results[2].status === "fulfilled") {
    pushUnique(results[2].value);
  } else {
    console.warn(
      "[WARN] volunteer activity collectionGroup applications:",
      results[2].reason
    );
  }

  // Tag remaining docs as applications (ledger entries already tagged).
  return docs.map((entry) =>
    entry?.__source === "ledger"
      ? entry
      : { __source: "application", docSnap: entry }
  );
}

function pointsFromActivityRecord(data = {}, mission = null) {
  const stored =
    Number(data.points) ||
    Number(data.missionPoints) ||
    Number(data.missionPointsAwarded) ||
    Number(data.rewardPoints) ||
    0;
  if (stored > 0) return stored;
  if (mission) return Number(resolveMissionPoints(mission)) || 0;
  return 0;
}

async function buildMissionActivityItems(userId) {
  await loadPlatformConfig();
  const byMissionId = new Map();
  const sources = await loadVolunteerMissionActivityDocs(userId);

  for (const entry of sources) {
    if (entry.__source !== "ledger") continue;
    const ledgerDoc = entry.docSnap;
    const data = ledgerDoc.data() || {};
    const missionId = ledgerDoc.id;
    if (!missionId) continue;
    const orgId = data.orgId || data.organizationId || "";
    let missionName = data.missionName || data.name || data.title || "";
    let hours = hoursFromActivityRecord(data);
    let points = pointsFromActivityRecord(data);
    let description = data.description || data.missionDescription || "";
    let mission = null;
    if (!missionName || hours <= 0 || !(points > 0) || !description) {
      mission = await resolveActivityMissionDoc(missionId, orgId);
      if (mission) {
        missionName =
          missionName ||
          mission.missionName ||
          mission.name ||
          mission.title ||
          "";
        if (hours <= 0) hours = hoursFromActivityRecord(data, mission);
        if (!(points > 0)) points = pointsFromActivityRecord(data, mission);
        if (!description) description = mission.description || "";
      }
    }
    const date = data.awardedAt || data.createdAt || data.updatedAt || null;
    const orgName = await resolveActivityOrgName(
      orgId,
      data.orgName ||
        data.organizationName ||
        mission?.orgName ||
        mission?.organizationName ||
        ""
    );
    byMissionId.set(missionId, {
      kind: "mission",
      id: missionId,
      orgId: orgId || "",
      orgName: orgName || "—",
      title: missionName || "Mission",
      name: missionName || "Mission",
      description,
      date,
      hours,
      points,
      sortMs: toActivityMs(date),
      fromLedger: true,
    });
  }

  for (const entry of sources) {
    if (entry.__source !== "application") continue;
    const appDoc = entry.docSnap;
    const data = appDoc.data() || {};
    if (!isActivityParticipationStatus(data.status)) continue;

    let missionId = resolveMissionIdFromApplication(data, appDoc.ref?.path || "");
    if (!missionId && appDoc.id) missionId = appDoc.id;
    if (!missionId) continue;

    const existing = byMissionId.get(missionId);
    const orgId = data.orgId || data.organizationId || "";
    let missionName =
      data.missionName || data.mission_name || data.name || data.title || "";
    let hours = hoursFromActivityRecord(data);
    let points = pointsFromActivityRecord(data);
    let description = data.description || data.missionDescription || "";
    let mission = null;
    const date =
      data.completedAt ||
      data.attendedAt ||
      data.approvedAt ||
      data.updatedAt ||
      data.createdAt ||
      null;

    if (!missionName || hours <= 0 || !(points > 0) || !description || !existing) {
      mission = await resolveActivityMissionDoc(missionId, orgId);
      if (mission) {
        missionName =
          missionName ||
          mission.missionName ||
          mission.name ||
          mission.title ||
          "";
        if (hours <= 0) hours = hoursFromActivityRecord(data, mission);
        if (!(points > 0)) points = pointsFromActivityRecord(data, mission);
        if (!description) description = mission.description || "";
      }
    }

    // Joined applications stay off Activity until the mission has started or finished.
    // Ledger rows are already earned, so those stay.
    if (!existing && missionIsStillUpcoming(mission, data)) continue;

    const orgName = await resolveActivityOrgName(
      orgId,
      data.orgName || data.organizationName || ""
    );

    if (existing) {
      if (!existing.name || existing.name === "Mission") {
        existing.name = missionName || existing.name;
        existing.title = missionName || existing.title || existing.name;
      }
      if ((!existing.orgName || existing.orgName === "—") && orgName) {
        existing.orgName = orgName;
      }
      if (!existing.orgId && orgId) existing.orgId = orgId;
      if (!existing.description && description) {
        existing.description = description;
      }
      if (!(existing.hours > 0) && hours > 0) existing.hours = hours;
      if (!(existing.points > 0) && points > 0) existing.points = points;
      if (!existing.date && date) {
        existing.date = date;
        existing.sortMs = toActivityMs(date);
      }
      continue;
    }

    byMissionId.set(missionId, {
      kind: "mission",
      id: missionId,
      orgId: orgId || "",
      orgName: orgName || "—",
      title: missionName || "Mission",
      name: missionName || "Mission",
      description,
      date,
      hours,
      points,
      sortMs: toActivityMs(date),
      fromLedger: false,
    });
  }

  return [...byMissionId.values()];
}

async function loadVolunteerActivity(userId) {
  volunteerActivityLoading = true;
  const tbody = document.getElementById("volActivityTableBody");
  if (tbody) tbody.innerHTML = activityRowsHtml();

  const items = [];
  const existingMissions = volunteerActivityItems.filter(
    (item) => item?.kind === "mission"
  );
  if (existingMissions.length) {
    items.push(...existingMissions);
  } else {
    try {
      const missionItems = await buildMissionActivityItems(userId);
      items.push(...missionItems);
    } catch (err) {
      console.warn("[WARN] volunteer activity missions:", err);
    }
  }

  const donationById = new Map();
  const campaignTitleCache = new Map();

  const campaignIdFromPath = (path = "") => {
    const parts = String(path || "").split("/");
    const idx = parts.indexOf("donation_campaigns");
    return idx >= 0 ? String(parts[idx + 1] || "").trim() : "";
  };

  const resolveCampaignMeta = async (campaignId) => {
    const id = String(campaignId || "").trim();
    if (!id) return { orgName: "", title: "", description: "" };
    if (campaignTitleCache.has(id)) return campaignTitleCache.get(id);
    try {
      const snap = await getDoc(doc(db, "donation_campaigns", id));
      const data = snap.exists() ? snap.data() || {} : {};
      const meta = {
        orgName: data.orgName || data.organizationName || "",
        title: data.title || data.campaignTitle || data.name || "",
        description:
          data.description ||
          data.campaignDescription ||
          data.details ||
          "",
      };
      campaignTitleCache.set(id, meta);
      return meta;
    } catch {
      const empty = { orgName: "", title: "", description: "" };
      campaignTitleCache.set(id, empty);
      return empty;
    }
  };

  const pushDonation = async (id, data = {}, path = "") => {
    const status = String(data.status || "paid").toLowerCase();
    const successful =
      !status ||
      status === "paid" ||
      status === "completed" ||
      status === "success" ||
      status === "successful" ||
      status === "payment_success";
    if (!successful) return;
    const amountPesos =
      Number(data.amount) ||
      (Number(data.amountCentavos) ? Number(data.amountCentavos) / 100 : 0) ||
      0;
    const campaignId =
      data.campaignId || data.campaign_id || campaignIdFromPath(path) || "";
    let orgName = data.orgName || data.organizationName || "";
    let title = data.campaignTitle || data.campaignName || data.title || "";
    let description = data.campaignDescription || "";
    if (campaignId) {
      const meta = await resolveCampaignMeta(campaignId);
      orgName = orgName || meta.orgName || "";
      title = title || meta.title || "";
      description = meta.description || description || "";
    }
    if (!title) title = "Campaign";
    const prev = donationById.get(id);
    const next = {
      kind: "donation",
      id,
      campaignId: campaignId || "",
      orgName: orgName || "—",
      title,
      name: title,
      description: description || "—",
      date: data.paidAt || data.donatedAt || data.createdAt || data.updatedAt || null,
      amount: amountPesos,
      sortMs: toActivityMs(
        data.paidAt || data.donatedAt || data.createdAt || data.updatedAt
      ),
    };
    if (!prev || (next.amount || 0) >= (prev.amount || 0)) {
      donationById.set(id, next);
    }
  };

  const volunteerEmail = String(currentVolunteerRaw?.email || "")
    .trim()
    .toLowerCase();

  // Paid receipts are stored under donation_campaigns/{id}/donors (userId),
  // with legacy copies in donations / transactions (volunteerId).
  const donationQueries = [
    getDocs(query(collectionGroup(db, "donors"), where("userId", "==", userId))),
    getDocs(
      query(collectionGroup(db, "donors"), where("volunteerId", "==", userId))
    ),
    getDocs(query(collection(db, "donations"), where("volunteerId", "==", userId))),
    getDocs(
      query(
        collectionGroup(db, "transactions"),
        where("volunteerId", "==", userId)
      )
    ),
  ];
  if (volunteerEmail) {
    donationQueries.push(
      getDocs(
        query(collection(db, "donations"), where("volunteerEmail", "==", volunteerEmail))
      ),
      getDocs(
        query(collectionGroup(db, "donors"), where("email", "==", volunteerEmail))
      ),
      getDocs(
        query(
          collectionGroup(db, "donors"),
          where("volunteerEmail", "==", volunteerEmail)
        )
      )
    );
  }

  const donationResults = await Promise.allSettled(donationQueries);
  const donationJobs = [];
  donationResults.forEach((result, index) => {
    if (result.status !== "fulfilled") {
      console.warn("[WARN] volunteer activity donations query:", index, result.reason);
      return;
    }
    result.value.docs.forEach((donationDoc) => {
      donationJobs.push(
        pushDonation(donationDoc.id, donationDoc.data() || {}, donationDoc.ref?.path || "")
      );
    });
  });
  await Promise.all(donationJobs);
  items.push(...donationById.values());

  items.sort((a, b) => (b.sortMs || 0) - (a.sortMs || 0));
  volunteerActivityItems = items;
  volunteerActivityLoading = false;

  // Never rewrite Hours volunteered / Missions joined after the first paint.
  // Only refresh the activity table body.
  document.querySelectorAll("[data-vol-activity-body]").forEach((liveBody) => {
    liveBody.innerHTML = activityRowsHtml(volunteerActivityFilter);
  });
  if (lastPaintedVolunteer) persistVolunteerDetail(lastPaintedVolunteer);
}

function deriveVolunteerStatus(volunteer) {
  if (
    volunteer.disabled ||
    volunteer.accountStatus === "inactive" ||
    volunteer.accountStatus === "disabled"
  ) {
    return "Inactive";
  }
  if (volunteer.missionsJoined >= 5 || volunteer.totalPoints >= 150) {
    return "Top Performer";
  }
  return "Active";
}

function statusBadgeClass(status) {
  switch (status) {
    case "Top Performer":
      return "top-performer";
    case "Active":
      return "active";
    case "Inactive":
      return "inactive";
    default:
      return "active";
  }
}

function setStatus(message, isError = false) {
  const status = document.getElementById("volunteerPageStatus");
  const body = document.getElementById("volunteerPageBody");
  const footer = document.getElementById("volunteerPageFooter");
  if (body) body.hidden = true;
  if (footer) footer.hidden = true;
  if (!status) return;
  status.hidden = false;
  status.textContent = message;
  status.classList.toggle("is-error", isError);
}

function normalizeVolunteerPhoto(data = {}) {
  const candidates = [
    data.photoUrl,
    data.photoURL,
    data.profilePictureURL,
    data.profilePictureUrl,
    data.avatarURL,
    data.avatarUrl,
    data.profilePictureBase64,
  ];
  for (const value of candidates) {
    let raw = String(value ?? "").trim();
    if (!raw) continue;
    if (raw.startsWith("//")) raw = `https:${raw}`;
    else if (/cloudinary\.com/i.test(raw) && !/^https?:\/\//i.test(raw)) {
      raw = `https://${raw.replace(/^\/+/, "")}`;
    }
    if (
      /^https?:\/\//i.test(raw) ||
      /^data:image\//i.test(raw) ||
      raw.startsWith("blob:")
    ) {
      return raw;
    }
  }
  return "";
}

function buildVolunteerFromDoc(userId, data, global = null) {
  const name = normalizePersonName(
    data.name || data.displayName || data.fullName || "Volunteer"
  );
  const email = data.email || "—";
  const totalPoints = Math.max(
    Number(data.totalPoints) || 0,
    Number(global?.totalPoints) || 0
  );
  const stored = readStoredProfileStats(data);
  const globalMissions = Number(global?.missionsJoined || global?.missionsCompleted) || 0;
  const globalHours = Number(global?.totalHours) || 0;

  const missionsJoined = Math.max(
    Number(data.missionsCompleted ?? data.missionsJoined) || 0,
    Number(stored.missionsCompleted) || 0,
    globalMissions
  );
  const hoursVolunteered = Math.max(
    Number(data.totalVolunteerHours ?? data.hoursVolunteered) || 0,
    Number(stored.totalHours) || 0,
    globalHours
  );

  const levelMeta = resolveVolunteerLevel({
    totalPoints,
  });
  const badges = resolveUnlockedBadges({
    ...data,
    totalPoints,
    missionsCompleted: missionsJoined,
    missionsJoined,
    totalVolunteerHours: hoursVolunteered,
    hoursVolunteered,
    volunteerLevel: levelMeta.name || data.volunteerLevel || "",
    donationCount: donationBadgeStats?.donationCount,
    donationRank: donationBadgeStats?.donationRank,
    leaderboardRanks,
  });

  return {
    id: userId,
    name,
    email,
    photoUrl: normalizeVolunteerPhoto(data),
    missionsJoined,
    hoursVolunteered,
    level: levelMeta.name || "—",
    levelColor: levelMeta.color || "#94a3b8",
    badges,
    badgeCount: badges.length,
    totalPoints,
    disabled: data.disabled === true,
    accountStatus: String(data.status || data.accountStatus || "").toLowerCase(),
    phone:
      data.mobileNumber ||
      data.phone ||
      data.contactNumber ||
      data.mobile ||
      "",
    address: data.address || data.completeAddress || "",
    birthdate: data.birthdate || data.birthDate || data.dateOfBirth || "",
    gender: data.gender || "",
    occupation: data.occupation || "",
    skillsInterests: normalizeSkillsInterests(data.skillsInterests),
    createdAt: data.createdAt || data.registeredAt || data.joinedAt || null,
    registeredAt: data.registeredAt || null,
    joinedAt: data.joinedAt || null,
    updatedAt: data.updatedAt || null,
  };
}

function normalizeSkillsInterests(value) {
  if (Array.isArray(value)) {
    return value
      .map((item) => String(item ?? "").trim())
      .filter(Boolean)
      .join(", ");
  }
  return String(value ?? "").trim();
}

function formatBirthdateDisplay(value) {
  if (!value) return "";
  const raw = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return formatActivityDate(raw);
  }
  const formatted = formatActivityDate(value);
  return formatted === "—" ? raw : formatted;
}

function formatGenderLabel(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
}

function formatAddressLabel(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  return raw
    .split("\n")
    .map((line) => {
      const text = String(line || "").trim();
      if (!text) return "";
      return text
        .toLowerCase()
        .replace(/(^|[\s,./#-])([a-z])/g, (_, lead, ch) => `${lead}${ch.toUpperCase()}`);
    })
    .filter(Boolean)
    .join("\n");
}

function toBirthdateInputValue(value) {
  if (!value) return "";
  if (typeof value?.toDate === "function") {
    try {
      const d = value.toDate();
      if (d && !Number.isNaN(d.getTime())) {
        return d.toISOString().slice(0, 10);
      }
    } catch {
      /* ignore */
    }
  }
  if (typeof value?.seconds === "number") {
    return new Date(value.seconds * 1000).toISOString().slice(0, 10);
  }
  const raw = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  const d = parseVolunteerDate(raw);
  if (!d) return raw;
  return d.toISOString().slice(0, 10);
}

function editSource() {
  const raw = currentVolunteerRaw || {};
  return {
    name: normalizePersonName(
      raw.name || raw.displayName || raw.fullName || ""
    ),
    email: raw.email || "",
    phone:
      raw.mobileNumber ||
      raw.phone ||
      raw.contactNumber ||
      raw.mobile ||
      "",
    address: raw.address || raw.completeAddress || "",
    birthdate: toBirthdateInputValue(
      raw.birthdate || raw.birthDate || raw.dateOfBirth || ""
    ),
    gender: String(raw.gender || "").trim(),
    occupation: String(raw.occupation || "").trim(),
    skillsInterests: normalizeSkillsInterests(raw.skillsInterests),
  };
}

function renderVolunteer(volunteer) {
  const status = deriveVolunteerStatus(volunteer);
  const hoursLabel =
    volunteer.hoursVolunteered > 0 ? `${volunteer.hoursVolunteered}h` : "0h";
  const source = editSource();
  const levelMeta = resolveVolunteerLevel({
    totalPoints: volunteer.totalPoints,
  });
  const levelName = levelMeta.name || volunteer.level || "—";
  const phoneDisplay = volunteerEditing
    ? editControl("phone", source.phone)
    : volunteer.phone
      ? showText(volunteer.phone)
      : "Not provided";
  const emailDisplay = volunteerEditing
    ? editControl("email", source.email)
    : showText(volunteer.email);
  const addressDisplay = volunteerEditing
    ? editControl("address", source.address, { multiline: true })
    : volunteer.address
      ? showText(formatAddressLabel(volunteer.address))
      : "Not provided";
  const birthdateDisplay = volunteerEditing
    ? editControl("birthdate", source.birthdate, { type: "date" })
    : volunteer.birthdate
      ? escapeHtml(formatBirthdateDisplay(volunteer.birthdate))
      : "Not provided";
  const genderDisplay = volunteerEditing
    ? editControl("gender", source.gender)
    : volunteer.gender
      ? showText(formatGenderLabel(volunteer.gender))
      : "Not provided";
  const occupationDisplay = volunteerEditing
    ? editControl("occupation", source.occupation)
    : volunteer.occupation
      ? showText(volunteer.occupation)
      : "Not provided";
  const skillsDisplay = volunteerEditing
    ? editControl("skillsInterests", source.skillsInterests, { multiline: true })
    : volunteer.skillsInterests
      ? showText(volunteer.skillsInterests)
      : "Not provided";
  const nameText = escapeHtml(volunteer.name || "Volunteer");
  const nameFieldDisplay = volunteerEditing
    ? editControl("name", source.name)
    : nameText;

  const filterBtn = (key, label) => {
    const active = volunteerActivityFilter === key;
    return `<button type="button" class="vol-activity-filter${active ? " active" : ""}" data-vol-activity-filter="${key}" aria-pressed="${active ? "true" : "false"}">${label}</button>`;
  };

  const badgeIcons =
    Array.isArray(volunteer.badges) && volunteer.badges.length
      ? `<div class="vol-hero-icons" aria-label="Unlocked badges">${volunteer.badges
          .map((badge) => renderBadgeIcon(badge))
          .join("")}</div>`
      : "";

  const activityTable = (bodyId) => `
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
            <th class="vol-activity-num">Hours</th>
            <th class="vol-activity-num">Points</th>
          </tr>
        </thead>
        <tbody id="${bodyId}" data-vol-activity-body>
          ${activityRowsHtml(volunteerActivityFilter)}
        </tbody>
      </table>
    </div>`;

  const profileCard = `
    <section class="vol-profile-card">
      <div class="vol-profile-grid">
        ${volProfileField("Full name", nameFieldDisplay)}
        ${volProfileField("Email", emailDisplay)}
        ${volProfileField("Phone", phoneDisplay)}
        ${volProfileField("Address", addressDisplay)}
        ${volProfileField("Birthdate", birthdateDisplay)}
        ${volProfileField("Gender", genderDisplay)}
        ${volProfileField("Occupation", occupationDisplay)}
        ${volProfileField("Skills / Interests", skillsDisplay)}
      </div>
    </section>`;

  const initials = escapeHtml(volInitials(volunteer.name));
  const photoUrl = String(volunteer.photoUrl || "").trim();
  const photoLabel = `${volunteer.name || "Volunteer"} photo`;
  const avatarImg = photoUrl
    ? `<img src="${escapeHtml(photoUrl)}" alt="${escapeHtml(photoLabel)}" class="vol-hero-avatar__img" loading="lazy" onerror="this.style.display='none';if(this.parentElement){this.parentElement.classList.remove('has-photo');this.parentElement.classList.remove('vol-hero-avatar--view');this.parentElement.removeAttribute('data-vol-avatar-url');}">`
    : "";
  const avatarHtml = volunteerEditing
    ? `<button
        type="button"
        class="vol-hero-avatar vol-hero-avatar--edit${photoUrl ? " has-photo" : ""}"
        data-vol-avatar-edit="1"
        title="Change photo"
        aria-label="Change volunteer photo"
      >
        ${avatarImg}
        <span class="vol-hero-avatar__initials" aria-hidden="true">${initials}</span>
        <span class="vol-hero-avatar__edit" aria-hidden="true"><i class="fas fa-camera"></i></span>
        <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" data-vol-avatar-file hidden>
      </button>`
    : photoUrl
      ? `<button
        type="button"
        class="vol-hero-avatar has-photo vol-hero-avatar--view"
        data-vol-avatar-url="${escapeHtml(photoUrl)}"
        data-vol-avatar-name="${escapeHtml(photoLabel)}"
        title="View photo"
        aria-label="View volunteer photo"
      >
        ${avatarImg}
        <span class="vol-hero-avatar__initials" aria-hidden="true">${initials}</span>
      </button>`
      : `<div class="vol-hero-avatar" aria-hidden="true"><span class="vol-hero-avatar__initials">${initials}</span></div>`;

  return `
    <div class="vol-overview">
      <section class="vol-hero-card">
        <span class="vol-status-badge ${statusBadgeClass(status)}">${escapeHtml(status)}</span>
        ${avatarHtml}
        <div class="vol-hero-copy">
          <div class="vol-hero-name">${nameText}</div>
          <div class="vol-hero-pills">
            <span class="vol-level-badge">${escapeHtml(levelName)}</span>
          </div>
          ${badgeIcons}
        </div>
      </section>

      <div class="vol-stats-row">
        ${volStatCard("Missions joined", escapeHtml(String(volunteer.missionsJoined)))}
        ${volStatCard("Hours volunteered", escapeHtml(hoursLabel))}
        ${volStatCard("Total points", escapeHtml(String(volunteer.totalPoints || 0)))}
        ${volStatCard("Badges", escapeHtml(String(volunteer.badgeCount || 0)))}
      </div>

      <div class="vol-tabs" role="tablist" aria-label="Volunteer sections">
        <button type="button" class="vol-tab${volunteerDetailTab === "overview" ? " active" : ""}" data-vol-tab="overview" role="tab" aria-selected="${volunteerDetailTab === "overview" ? "true" : "false"}">Profile Information</button>
        <button type="button" class="vol-tab${volunteerDetailTab === "activity" ? " active" : ""}" data-vol-tab="activity" role="tab" aria-selected="${volunteerDetailTab === "activity" ? "true" : "false"}">Activity</button>
      </div>

      <div class="vol-tab-panel" data-vol-panel="overview" ${volunteerDetailTab === "overview" ? "" : "hidden"}>
        ${profileCard}
      </div>

      <div class="vol-tab-panel" data-vol-panel="activity" ${volunteerDetailTab === "activity" ? "" : "hidden"}>
        <section class="vol-activity-card">
          <div class="vol-activity-head">
            <div class="vol-activity-filters" role="group" aria-label="Activity filters">
              ${filterBtn("all", "All")}
              ${filterBtn("missions", "Missions")}
              ${filterBtn("donations", "Donations")}
            </div>
          </div>
          ${activityTable("volActivityTableBodyFull")}
        </section>
      </div>
    </div>`;
}

function paintVolunteer(volunteer) {
  const body = document.getElementById("volunteerPageBody");
  const status = document.getElementById("volunteerPageStatus");
  const footer = document.getElementById("volunteerPageFooter");
  const actionsHost = document.getElementById("volunteerPageActions");
  lastPaintedVolunteer = volunteer;

  if (body) {
    body.innerHTML = renderVolunteer(volunteer);
    body.hidden = false;
    wireVolunteerActivityFilters(body);
  }
  if (status) status.hidden = true;
  if (actionsHost) {
    actionsHost.innerHTML = volunteerEditing
      ? `<button type="button" class="org-action org-action--ghost" id="volCancelEditBtn">Cancel</button>
         <button type="button" class="org-action org-action--save" id="volSaveBtn"><i class="fas fa-save"></i> Save changes</button>`
      : `<button type="button" class="org-action org-action--edit" id="volEditBtn"><i class="fas fa-pen"></i> Edit details</button>`;
    bindVolunteerActions(volunteer);
  }
  if (footer) footer.hidden = false;
  setAdminLastUpdated(
    document.getElementById("volunteerPageUpdated"),
    volunteer?.updatedAt,
    volunteer?.createdAt,
    volunteer?.registeredAt,
    volunteer?.joinedAt
  );
  persistVolunteerDetail(volunteer);
}

async function uploadVolunteerPhoto(file) {
  if (!volunteerId || !file) return;
  if (!String(file.type || "").startsWith("image/")) {
    await adminAlert("Please select an image file.", { title: "Invalid file" });
    return;
  }
  const button = document.querySelector("[data-vol-avatar-edit]");
  if (button) button.disabled = true;
  try {
    const url = await uploadImageToCloudinary(file, {
      folder: "kalinga/volunteers",
      publicId: `${volunteerId}/avatar`,
      tags: ["volunteer", "avatar", volunteerId],
    });
    await updateDoc(doc(db, "users", volunteerId), {
      photoUrl: url,
      photoURL: url,
      updatedAt: new Date().toISOString(),
    });
    currentVolunteerRaw = {
      ...(currentVolunteerRaw || {}),
      photoUrl: url,
      photoURL: url,
    };
    paintVolunteer(buildVolunteerFromDoc(volunteerId, currentVolunteerRaw, volunteerGlobal));
  } catch (error) {
    console.error("[ERROR] uploadVolunteerPhoto:", error);
    await adminAlert(error?.message || "Could not update the volunteer photo.", {
      title: "Upload failed",
    });
    if (button) button.disabled = false;
  }
}

async function saveVolunteerEdits() {
  const name = normalizePersonName(readEditValue("name"));
  if (!name) {
    await adminAlert("Volunteer name is required.", { title: "Missing name" });
    return;
  }
  const email = readEditValue("email");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    await adminAlert("Enter a valid email address.", { title: "Invalid email" });
    return;
  }
  const phone = readEditValue("phone");
  const address = readEditValue("address");
  const birthdate = readEditValue("birthdate");
  const gender = readEditValue("gender");
  const occupation = readEditValue("occupation");
  const skillsInterests = readEditValue("skillsInterests");
  const payload = {
    name,
    displayName: name,
    fullName: name,
    email,
    phone,
    mobileNumber: phone,
    contactNumber: phone,
    mobile: phone,
    address,
    completeAddress: address,
    birthdate,
    gender,
    occupation,
    skillsInterests,
    updatedAt: new Date().toISOString(),
  };

  const button = document.getElementById("volSaveBtn");
  if (button) button.disabled = true;
  try {
    await updateDoc(doc(db, "users", volunteerId), payload);
    currentVolunteerRaw = { ...(currentVolunteerRaw || {}), ...payload };
    volunteerEditing = false;
    invalidateAdminCache(volunteerDetailKey());
    invalidateAdminCache(ADMIN_CACHE_KEYS.VOLUNTEERS);
    paintVolunteer(buildVolunteerFromDoc(volunteerId, currentVolunteerRaw, volunteerGlobal));
    await adminAlert("Volunteer details were saved.", { title: "Saved" });
  } catch (error) {
    console.error("[ERROR] saveVolunteerEdits:", error);
    await adminAlert(error?.message || "Could not save volunteer details.", {
      title: "Save failed",
    });
    if (button) button.disabled = false;
  }
}

async function loadVolunteer() {
  if (!volunteerId) {
    setStatus("Missing volunteer ID.", true);
    return;
  }

  clearLegacyVolunteerDetailCache();

  const bodyEl = document.getElementById("volunteerPageBody");
  const statusEl = document.getElementById("volunteerPageStatus");
  const footerEl = document.getElementById("volunteerPageFooter");
  if (bodyEl) bodyEl.hidden = true;
  if (footerEl) footerEl.hidden = true;
  if (statusEl) {
    statusEl.hidden = true;
    statusEl.textContent = "";
    statusEl.classList.remove("is-error");
  }

  try {
    const cachedGlobal =
      readAdminCache(volunteerDetailKey())?.payload?.record?.global || null;

    const [, snap, donationStats, ranks] = await Promise.all([
      loadPlatformConfig(),
      getDoc(doc(db, "users", volunteerId)),
      donationBadgeStatsForUser(volunteerId),
      leaderboardRanksForUser(volunteerId),
    ]);
    donationBadgeStats = donationStats;
    leaderboardRanks = ranks;
    if (!snap.exists()) {
      setStatus("Volunteer not found.", true);
      return;
    }

    const data = snap.data() || {};

    // Recount finished and joined missions, then save any missing totals.
    let global = null;
    try {
      global = await computeGlobalVolunteerStats(volunteerId);
    } catch (statsErr) {
      console.warn("[WARN] volunteer stats:", statsErr);
      global = cachedGlobal;
    }
    const synced = await persistVolunteerLiveTotals(volunteerId, data, global || {});
    currentVolunteerRaw = synced;
    volunteerGlobal = global;

    paintVolunteer(buildVolunteerFromDoc(volunteerId, synced, volunteerGlobal));
    void loadVolunteerActivity(volunteerId);
  } catch (error) {
    console.error("[ERROR] loadVolunteer:", error);
    setStatus("Could not load volunteer details.", true);
  }
}

onAuthStateChanged(auth, async (user) => {
  if (!user || !isAdminEmail(user.email)) {
    window.location.href = "/admin/login";
    return;
  }
  const email = user.email || "";
  const topbar = document.getElementById("adminEmail");
  const sidebar = document.getElementById("adminEmailSidebar");
  if (topbar) topbar.textContent = email;
  if (sidebar) sidebar.textContent = email;
  await loadVolunteer();
});
