import { auth, db } from "./firebase.js";
import "./admin-theme.js";
import { adminAlert } from "./admin-dialog.js";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc, updateDoc } from "firebase/firestore";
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
  return !html.toLowerCase().includes("loading volunteer");
}

function persistVolunteerDetail(volunteer) {
  if (volunteerEditing) return;
  const body = document.getElementById("volunteerPageBody");
  const footer = document.getElementById("volunteerPageFooter");
  const bodyHtml = body?.innerHTML || "";
  if (!bodyHtml.trim() || bodyHtml.toLowerCase().includes("loading volunteer")) return;
  writeAdminCache(volunteerDetailKey(), {
    bodyHtml,
    footerHtml: footer?.innerHTML || "",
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

function contrastOnHex(hex) {
  const raw = String(hex || "").replace("#", "").trim();
  const full =
    raw.length === 3
      ? raw
          .split("")
          .map((c) => c + c)
          .join("")
      : raw;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return "#ffffff";
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? "#111827" : "#ffffff";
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

function detailRow(iconClass, label, valueHtml) {
  return `
    <div class="org-detail-row">
      <div class="org-detail-row__icon"><i class="fas ${iconClass}"></i></div>
      <div class="org-detail-row__content">
        <span class="org-detail-row__label">${escapeHtml(label)}</span>
        <span class="org-detail-row__value">${valueHtml}</span>
      </div>
    </div>`;
}

function fieldsPanel(title, rowsHtml) {
  return `
    <div class="org-fields">
      <h3 class="org-detail-panel__title">${escapeHtml(title)}</h3>
      ${rowsHtml}
    </div>`;
}

function wireDetailTabs(root, initialTab = "profile") {
  const tabs = Array.from(root.querySelectorAll("[data-org-tab]"));
  const panels = Array.from(root.querySelectorAll("[data-org-panel]"));
  if (!tabs.length || !panels.length) return;

  const activate = (key) => {
    tabs.forEach((tab) => {
      const active = tab.getAttribute("data-org-tab") === key;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", active ? "true" : "false");
    });
    panels.forEach((panel) => {
      panel.hidden = panel.getAttribute("data-org-panel") !== key;
    });
  };

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      activate(tab.getAttribute("data-org-tab") || initialTab);
    });
  });

  const hasInitial = tabs.some((tab) => tab.getAttribute("data-org-tab") === initialTab);
  activate(hasInitial ? initialTab : tabs[0].getAttribute("data-org-tab") || initialTab);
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
  return volunteer.missionsJoined > 0 ? "Active" : "Registered";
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
      return "registered";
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

  const profileRows = [
    detailRow(
      "fa-user",
      "Name:",
      volunteerEditing ? editControl("name", source.name) : showText(volunteer.name)
    ),
    detailRow(
      "fa-envelope",
      "Email:",
      volunteerEditing ? editControl("email", source.email) : showText(volunteer.email)
    ),
    detailRow(
      "fa-phone",
      "Phone:",
      volunteerEditing ? editControl("phone", source.phone) : showText(volunteer.phone)
    ),
    detailRow(
      "fa-map-marker-alt",
      "Address:",
      volunteerEditing
        ? editControl("address", source.address, { multiline: true })
        : showText(volunteer.address)
    ),
    detailRow(
      "fa-circle-check",
      "Status:",
      `<span class="vol-status-badge ${statusBadgeClass(status)}">${escapeHtml(status)}</span>`
    ),
    detailRow("fa-fingerprint", "User ID:", showText(volunteer.id)),
  ].join("");

  const levelMeta = resolveVolunteerLevel({
    totalPoints: volunteer.totalPoints,
    levelName: volunteer.level,
  });
  const levelBg = levelMeta.color || volunteer.levelColor || "#94a3b8";

  const activityRows = [
    detailRow(
      "fa-bullseye",
      "Missions joined:",
      escapeHtml(String(volunteer.missionsJoined))
    ),
    detailRow("fa-clock", "Hours volunteered:", escapeHtml(hoursLabel)),
    detailRow(
      "fa-layer-group",
      "Level:",
      `<span class="vol-status-badge" style="background:${escapeHtml(levelBg)};color:${contrastOnHex(levelBg)};">${escapeHtml(levelMeta.name || volunteer.level)}</span>`
    ),
    detailRow(
      "fa-star",
      "Total points:",
      escapeHtml(String(volunteer.totalPoints))
    ),
    detailRow("fa-award", "Badges:", escapeHtml(String(volunteer.badgeCount))),
  ].join("");

  return `
    <div class="org-detail-tabs" role="tablist" aria-label="Volunteer detail sections">
      <button type="button" class="org-detail-tab active" role="tab" aria-selected="true" data-org-tab="profile">Profile</button>
      <button type="button" class="org-detail-tab" role="tab" aria-selected="false" data-org-tab="activity">Activity</button>
    </div>
    <section class="org-detail-panel" data-org-panel="profile" role="tabpanel">
      ${fieldsPanel("Profile", profileRows)}
    </section>
    <section class="org-detail-panel" data-org-panel="activity" role="tabpanel" hidden>
      ${fieldsPanel("Activity", activityRows)}
    </section>`;
}

function paintVolunteer(volunteer, { preserveTab = true } = {}) {
  const body = document.getElementById("volunteerPageBody");
  const status = document.getElementById("volunteerPageStatus");
  const footer = document.getElementById("volunteerPageFooter");
  const activeTab =
    preserveTab && body
      ? body.querySelector(".org-detail-tab.active")?.getAttribute("data-org-tab") ||
        "profile"
      : "profile";

  if (body) {
    body.innerHTML = renderVolunteer(volunteer);
    body.hidden = false;
    wireDetailTabs(body, activeTab);
  }
  if (status) status.hidden = true;
  if (footer) {
    footer.hidden = false;
    const actions = volunteerEditing
      ? `<button type="button" class="org-action org-action--ghost" id="volCancelEditBtn">Cancel</button>
         <button type="button" class="org-action org-action--save" id="volSaveBtn"><i class="fas fa-save"></i> Save changes</button>`
      : `<button type="button" class="org-action org-action--edit" id="volEditBtn"><i class="fas fa-pen"></i> Edit details</button>`;
    footer.innerHTML = `<div class="org-page__actions">${actions}</div>`;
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

  await loadPlatformConfig();

  const cached = readAdminCache(volunteerDetailKey())?.payload;
  const savedView = cached?.record?.view;
  if (savedView && detailBodyReady("volunteerPageBody")) {
    currentVolunteerRaw = cached.record.raw || null;
    volunteerGlobal = cached.record.global || null;
    const body = document.getElementById("volunteerPageBody");
    const activeTab =
      body?.querySelector(".org-detail-tab.active")?.getAttribute("data-org-tab") ||
      "profile";
    if (body) wireDetailTabs(body, activeTab);
    const status = document.getElementById("volunteerPageStatus");
    const footer = document.getElementById("volunteerPageFooter");
    if (status) status.hidden = true;
    if (footer) footer.hidden = false;
    bindVolunteerActions(savedView);
    return;
  }
  if (savedView) {
    currentVolunteerRaw = cached.record.raw || null;
    volunteerGlobal = cached.record.global || null;
    paintVolunteer(savedView, { preserveTab: false });
    return;
  }

  setStatus("Loading volunteer…");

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
    paintVolunteer(volunteer, { preserveTab: false });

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
