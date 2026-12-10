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
import { loadPlatformConfig, resolveVolunteerLevel } from "./platform-config.js";
import {
  computeGlobalVolunteerStats,
  readStoredProfileStats,
} from "./volunteer-stats.js";
import {
  ADMIN_CACHE_KEYS,
  invalidateAdminCache,
  readAdminCache,
  writeAdminCache,
} from "./admin-data-cache.js";

const volunteerId = document.body.dataset.volunteerId || "";

function volunteerDetailKey() {
  return `volunteer-detail:${volunteerId}`;
}

function detailBodyReady(bodyId) {
  const body = document.getElementById(bodyId);
  if (!body || body.hidden) return false;
  const html = body.innerHTML || "";
  if (!html.trim()) return false;
  if (html.toLowerCase().includes("loading volunteer")) return false;
  return html.includes("vol-overview");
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
let volunteerActivityFilter = "all";
let volunteerActivityLoading = false;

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

function formatActivityDate(value) {
  if (!value) return "—";
  let d = null;
  if (typeof value?.toDate === "function") {
    try {
      d = value.toDate();
    } catch {
      d = null;
    }
  } else if (typeof value?.seconds === "number") {
    d = new Date(value.seconds * 1000);
  } else {
    d = new Date(value);
  }
  if (!d || Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatPeso(amount) {
  const n = Number(amount);
  if (!Number.isFinite(n)) return "—";
  return `₱${n.toLocaleString("en-PH", { maximumFractionDigits: 0 })}`;
}

function activityMetricHtml(item) {
  if (item.kind === "donation") {
    return escapeHtml(formatPeso(item.amount));
  }
  const hours = Number(item.hours) || 0;
  const points = Number(item.points) || 0;
  const hoursLabel = hours > 0 ? `${hours}h` : "0h";
  const pointsLabel = points > 0 ? `+${points} pts` : "+0 pts";
  return escapeHtml(`${hoursLabel} · ${pointsLabel}`);
}

function activityTypeBadge(item) {
  if (item.kind === "donation") {
    return `<span class="vol-activity-type vol-activity-type--donation">Campaign donated</span>`;
  }
  return `<span class="vol-activity-type vol-activity-type--mission">Mission attended</span>`;
}

function activityRowsHtml(filter = volunteerActivityFilter) {
  if (volunteerActivityLoading && !volunteerActivityItems.length) {
    return `<tr><td colspan="4" class="vol-activity-empty">Loading activity…</td></tr>`;
  }
  const rows = volunteerActivityItems.filter((item) => {
    if (filter === "missions") return item.kind === "mission";
    if (filter === "donations") return item.kind === "donation";
    return true;
  });
  if (!rows.length) {
    return `<tr><td colspan="4" class="vol-activity-empty">No activity yet</td></tr>`;
  }
  return rows
    .map(
      (item) => `
      <tr data-activity-kind="${escapeHtml(item.kind)}">
        <td>${activityTypeBadge(item)}</td>
        <td>${escapeHtml(item.name || "—")}</td>
        <td class="text-nowrap">${escapeHtml(formatActivityDate(item.date))}</td>
        <td class="text-nowrap">${activityMetricHtml(item)}</td>
      </tr>`
    )
    .join("");
}

function wireVolunteerActivityFilters(root) {
  const buttons = Array.from(root.querySelectorAll("[data-vol-activity-filter]"));
  if (!buttons.length) return;
  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      volunteerActivityFilter = btn.getAttribute("data-vol-activity-filter") || "all";
      buttons.forEach((other) => {
        const active =
          other.getAttribute("data-vol-activity-filter") === volunteerActivityFilter;
        other.classList.toggle("active", active);
        other.setAttribute("aria-pressed", active ? "true" : "false");
      });
      const tbody = root.querySelector("#volActivityTableBody");
      if (tbody) tbody.innerHTML = activityRowsHtml(volunteerActivityFilter);
    });
  });
}

function toActivityMs(value) {
  if (!value) return 0;
  if (typeof value?.toMillis === "function") return value.toMillis() || 0;
  if (typeof value?.seconds === "number") return value.seconds * 1000;
  const t = new Date(value).getTime();
  return Number.isFinite(t) ? t : 0;
}

async function loadVolunteerActivity(userId) {
  volunteerActivityLoading = true;
  const tbody = document.getElementById("volActivityTableBody");
  if (tbody) tbody.innerHTML = activityRowsHtml();

  const items = [];
  try {
    const ledgerSnap = await getDocs(collection(db, "users", userId, "pointsLedger"));
    const missionItems = await Promise.all(
      ledgerSnap.docs.map(async (ledgerDoc) => {
        const data = ledgerDoc.data() || {};
        let missionName =
          data.missionName || data.name || data.title || "";
        if (!missionName) {
          try {
            const missionSnap = await getDoc(doc(db, "mission_submissions", ledgerDoc.id));
            if (missionSnap.exists()) {
              const mission = missionSnap.data() || {};
              missionName =
                mission.missionName || mission.name || mission.title || "";
            }
          } catch {
            /* ignore missing mission doc */
          }
        }
        return {
          kind: "mission",
          id: ledgerDoc.id,
          name: missionName || "Mission",
          date: data.awardedAt || data.createdAt || data.updatedAt || null,
          hours: Number(data.hours || data.totalHours || data.durationHours) || 0,
          points: Number(data.points) || 0,
          sortMs: toActivityMs(data.awardedAt || data.createdAt || data.updatedAt),
        };
      })
    );
    items.push(...missionItems);
  } catch (err) {
    console.warn("[WARN] volunteer activity ledger:", err);
  }

  const donationById = new Map();
  const campaignTitleCache = new Map();

  const campaignIdFromPath = (path = "") => {
    const parts = String(path || "").split("/");
    const idx = parts.indexOf("donation_campaigns");
    return idx >= 0 ? String(parts[idx + 1] || "").trim() : "";
  };

  const resolveCampaignTitle = async (campaignId) => {
    const id = String(campaignId || "").trim();
    if (!id) return "";
    if (campaignTitleCache.has(id)) return campaignTitleCache.get(id);
    try {
      const snap = await getDoc(doc(db, "donation_campaigns", id));
      const data = snap.exists() ? snap.data() || {} : {};
      const title =
        data.title ||
        data.campaignTitle ||
        data.name ||
        "";
      const orgName = data.orgName || data.organizationName || "";
      const label = [orgName, title].filter(Boolean).join(": ");
      campaignTitleCache.set(id, label);
      return label;
    } catch {
      campaignTitleCache.set(id, "");
      return "";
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
    let name = [
      data.orgName || data.organizationName || "",
      data.campaignTitle || data.campaignName || data.title || "",
    ]
      .filter(Boolean)
      .join(": ");
    if (!name && campaignId) {
      name = await resolveCampaignTitle(campaignId);
    }
    if (!name) name = "Campaign";
    const prev = donationById.get(id);
    const next = {
      kind: "donation",
      id,
      name,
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
  const liveBody = document.getElementById("volActivityTableBody");
  if (liveBody) liveBody.innerHTML = activityRowsHtml(volunteerActivityFilter);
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

function buildVolunteerFromDoc(userId, data, global = null) {
  const name = data.name || data.displayName || data.fullName || "Volunteer";
  const email = data.email || "—";
  const totalPoints = Number(data.totalPoints) || 0;
  const stored = readStoredProfileStats(data);
  const globalMissions = Number(global?.missionsCompleted) || 0;
  const globalHours = Number(global?.totalHours) || 0;

  const missionsJoined = Math.max(
    Number(data.missionsCompleted) || 0,
    stored.missionsCompleted,
    globalMissions,
    Number(data.applicationCount) || 0
  );
  const hoursVolunteered = Math.max(
    Number(data.totalVolunteerHours ?? data.hoursVolunteered) || 0,
    stored.totalHours,
    globalHours
  );

  const levelMeta = resolveVolunteerLevel({
    totalPoints,
    levelName: data.volunteerLevel || "",
  });

  return {
    id: userId,
    name,
    email,
    missionsJoined,
    hoursVolunteered,
    level: levelMeta.name || "—",
    levelColor: levelMeta.color || "#94a3b8",
    badgeCount: Array.isArray(data.badges) ? data.badges.length : 0,
    totalPoints,
    disabled: data.disabled === true,
    accountStatus: String(data.status || data.accountStatus || "").toLowerCase(),
    phone: data.phone || data.contactNumber || data.mobile || "",
    address: data.address || data.completeAddress || "",
  };
}

function editSource() {
  const raw = currentVolunteerRaw || {};
  return {
    name: raw.name || raw.displayName || raw.fullName || "",
    email: raw.email || "",
    phone: raw.phone || raw.contactNumber || raw.mobile || "",
    address: raw.address || raw.completeAddress || "",
  };
}

function renderVolunteer(volunteer) {
  const status = deriveVolunteerStatus(volunteer);
  const hoursLabel =
    volunteer.hoursVolunteered > 0 ? `${volunteer.hoursVolunteered}h` : "0h";
  const source = editSource();
  const levelMeta = resolveVolunteerLevel({
    totalPoints: volunteer.totalPoints,
    levelName: volunteer.level,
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
      ? showText(volunteer.address)
      : "Not provided";
  const nameDisplay = volunteerEditing
    ? editControl("name", source.name)
    : escapeHtml(volunteer.name || "Volunteer");

  const filterBtn = (key, label) => {
    const active = volunteerActivityFilter === key;
    return `<button type="button" class="vol-activity-filter${active ? " active" : ""}" data-vol-activity-filter="${key}" aria-pressed="${active ? "true" : "false"}">${label}</button>`;
  };

  return `
    <div class="vol-overview">
      <section class="vol-hero-card">
        <div class="vol-hero-avatar" aria-hidden="true">${escapeHtml(volInitials(volunteer.name))}</div>
        <div class="vol-hero-copy">
          <div class="vol-hero-name">${nameDisplay}</div>
          <div class="vol-hero-badges">
            <span class="vol-status-badge ${statusBadgeClass(status)}">${escapeHtml(status)}</span>
            <span class="vol-level-badge">Level: ${escapeHtml(levelName)}</span>
          </div>
        </div>
      </section>

      <div class="vol-stats-row">
        ${volStatCard("Missions joined", escapeHtml(String(volunteer.missionsJoined)))}
        ${volStatCard("Hours volunteered", escapeHtml(hoursLabel))}
        ${volStatCard("Total points", escapeHtml(String(volunteer.totalPoints)))}
        ${volStatCard("Badges", escapeHtml(String(volunteer.badgeCount)))}
      </div>

      <section class="vol-profile-card">
        <h3 class="vol-section-title">Profile</h3>
        <div class="vol-profile-grid">
          ${volProfileField("Email", emailDisplay)}
          ${volProfileField("Phone", phoneDisplay)}
          ${volProfileField("Address", addressDisplay)}
          ${volProfileField("User ID", showText(volunteer.id))}
        </div>
      </section>

      <section class="vol-activity-card">
        <div class="vol-activity-head">
          <h3 class="vol-section-title">Activity history</h3>
          <div class="vol-activity-filters" role="group" aria-label="Activity filters">
            ${filterBtn("all", "All")}
            ${filterBtn("missions", "Missions")}
            ${filterBtn("donations", "Donations")}
          </div>
        </div>
        <div class="vol-activity-table-wrap">
          <table class="vol-activity-table">
            <thead>
              <tr>
                <th>Type</th>
                <th>Name</th>
                <th>Date</th>
                <th>Hours / amount</th>
              </tr>
            </thead>
            <tbody id="volActivityTableBody">
              ${activityRowsHtml(volunteerActivityFilter)}
            </tbody>
          </table>
        </div>
      </section>
    </div>`;
}

function paintVolunteer(volunteer) {
  const body = document.getElementById("volunteerPageBody");
  const status = document.getElementById("volunteerPageStatus");
  const footer = document.getElementById("volunteerPageFooter");
  const actionsHost = document.getElementById("volunteerPageActions");

  if (body) {
    body.innerHTML = renderVolunteer(volunteer);
    body.hidden = false;
    wireVolunteerActivityFilters(body);
  }
  if (status) status.hidden = true;
  if (footer) footer.hidden = true;
  if (actionsHost) {
    actionsHost.innerHTML = volunteerEditing
      ? `<button type="button" class="org-action org-action--ghost" id="volCancelEditBtn">Cancel</button>
         <button type="button" class="org-action org-action--save" id="volSaveBtn"><i class="fas fa-save"></i> Save changes</button>`
      : `<button type="button" class="org-action org-action--edit" id="volEditBtn"><i class="fas fa-pen"></i> Edit details</button>`;
    bindVolunteerActions(volunteer);
  }
  persistVolunteerDetail(volunteer);
}

async function saveVolunteerEdits() {
  const name = readEditValue("name");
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
  const payload = {
    name,
    displayName: name,
    fullName: name,
    email,
    phone,
    contactNumber: phone,
    mobile: phone,
    address,
    completeAddress: address,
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

  const cached = readAdminCache(volunteerDetailKey())?.payload;
  const savedView = cached?.record?.view;
  if (savedView && detailBodyReady("volunteerPageBody")) {
    currentVolunteerRaw = cached.record.raw || null;
    volunteerGlobal = cached.record.global || null;
    const body = document.getElementById("volunteerPageBody");
    if (body) wireVolunteerActivityFilters(body);
    const status = document.getElementById("volunteerPageStatus");
    const footer = document.getElementById("volunteerPageFooter");
    const actionsHost = document.getElementById("volunteerPageActions");
    if (status) status.hidden = true;
    if (footer) footer.hidden = true;
    if (actionsHost && cached?.footerHtml) {
      actionsHost.innerHTML = cached.footerHtml;
    }
    bindVolunteerActions(savedView);
    void loadPlatformConfig();
    void loadVolunteerActivity(volunteerId);
    return;
  }
  if (savedView) {
    currentVolunteerRaw = cached.record.raw || null;
    volunteerGlobal = cached.record.global || null;
    paintVolunteer(savedView);
    void loadPlatformConfig();
    void loadVolunteerActivity(volunteerId);
    return;
  }

  setStatus("Loading volunteer…");
  void loadPlatformConfig();

  try {
    const snap = await getDoc(doc(db, "users", volunteerId));
    if (!snap.exists()) {
      setStatus("Volunteer not found.", true);
      return;
    }

    const data = snap.data() || {};
    currentVolunteerRaw = data;
    // Paint immediately from the user profile so the page is usable.
    let volunteer = buildVolunteerFromDoc(volunteerId, data);
    paintVolunteer(volunteer);
    void loadVolunteerActivity(volunteerId);

    // Refine activity totals in the background (user-scoped reads only).
    try {
      const global = await computeGlobalVolunteerStats(volunteerId);
      volunteerGlobal = global;
      const refined = buildVolunteerFromDoc(volunteerId, currentVolunteerRaw || data, global);
      if (
        !volunteerEditing &&
        (refined.missionsJoined !== volunteer.missionsJoined ||
          refined.hoursVolunteered !== volunteer.hoursVolunteered)
      ) {
        paintVolunteer(refined);
      }
    } catch (statsErr) {
      console.warn("[WARN] volunteer stats refine:", statsErr);
    }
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
