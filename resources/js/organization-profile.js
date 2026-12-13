import { auth, db } from "./firebase";
import { doc, updateDoc, getDoc, setDoc, collection, getDocs, deleteField } from "firebase/firestore";
import {
  updatePassword,
  EmailAuthProvider,
  reauthenticateWithCredential,
  onAuthStateChanged,
  updateProfile,
} from "firebase/auth";
import {
  assertOrgVerified,
  syncOrganizationNameToSubmissions,
} from "./org-verification.js";
import {
  blockPageContent,
  requireOrgPageAccess,
  sessionCan,
} from "./org-session.js";
import { orgAlert, orgConfirm } from "./org-dialog.js";
import {
  ORG_CLOUDINARY,
  uploadImageToCloudinary,
  cloudinaryUrlWithTransform,
} from "./cloudinary-upload";
import {
  ORG_CACHE_KEYS,
  readOrgCache,
  writeOrgCache,
  isOrgCacheStale,
  invalidateOrgCache,
} from "./org-data-cache.js";
import { countOrgApprovedVolunteers } from "./application-storage.js";
import { initLocationMap } from "./mission-map.js";

const PROFILE_STATS_VERSION = 2;
let emergencyMapApi = null;

function readValue(id) {
  return document.getElementById(id)?.value?.trim() || "";
}

function normalizeUsername(value) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

function setValue(id, value) {
  const el = document.getElementById(id);
  if (el) el.value = value ?? "";
}

function setSelectValue(id, value) {
  const el = document.getElementById(id);
  if (!el) return;
  const next = value ?? "";
  if (!next) {
    el.value = "";
    return;
  }
  const exists = Array.from(el.options).some((o) => o.value === next);
  if (!exists) {
    const opt = document.createElement("option");
    opt.value = next;
    opt.textContent = next;
    el.appendChild(opt);
  }
  el.value = next;
}

function readMultiValues(fieldKey) {
  const root = document.querySelector(`[data-multi-field="${fieldKey}"]`);
  if (!root) return [];
  return Array.from(root.querySelectorAll(".multi-field-row input"))
    .map((input) => input.value.trim())
    .filter(Boolean);
}

function syncMultiFieldPrimary(root, fieldKey) {
  const inputs = root.querySelectorAll(".multi-field-row input");
  inputs.forEach((input, index) => {
    input.removeAttribute("id");
    input.removeAttribute("data-multi-primary");
    if (index === 0) {
      input.id = fieldKey;
      input.setAttribute("data-multi-primary", "");
    }
  });
  const label = root.querySelector(".form-label");
  if (label && inputs[0]) label.setAttribute("for", fieldKey);
}

function syncMultiFieldActions(root) {
  const rows = root.querySelectorAll(".multi-field-row");
  rows.forEach((row, index) => {
    const btn = row.querySelector(".multi-field-action");
    if (!btn) return;
    if (index === rows.length - 1) {
      btn.classList.remove("is-remove");
      btn.removeAttribute("data-multi-remove");
      btn.setAttribute("data-multi-add", "");
      btn.setAttribute("aria-label", btn.dataset.addLabel || "Add another field");
      btn.textContent = "+";
    } else {
      btn.classList.add("is-remove");
      btn.removeAttribute("data-multi-add");
      btn.setAttribute("data-multi-remove", "");
      btn.setAttribute("aria-label", "Remove this field");
      btn.textContent = "−";
    }
  });
}

function createMultiFieldRow(templateInput, fieldKey) {
  const row = document.createElement("div");
  row.className = "multi-field-row";

  const input = document.createElement("input");
  input.type = templateInput.type || "text";
  input.className = "form-control";
  input.name = `${fieldKey}[]`;
  input.placeholder = templateInput.placeholder || "";

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "multi-field-action";
  btn.dataset.addLabel =
    templateInput.closest(".multi-field")?.querySelector("[data-multi-add]")?.getAttribute("aria-label") ||
    "Add another field";
  btn.setAttribute("data-multi-add", "");
  btn.setAttribute("aria-label", btn.dataset.addLabel);
  btn.textContent = "+";

  row.append(input, btn);
  return row;
}

function fillMultiField(fieldKey, values) {
  const root = document.querySelector(`[data-multi-field="${fieldKey}"]`);
  if (!root) return;
  const list = root.querySelector(".multi-field-list");
  const primary = root.querySelector("[data-multi-primary]");
  if (!list || !primary) return;

  const items = (Array.isArray(values) ? values : [values])
    .map((v) => String(v ?? "").trim())
    .filter(Boolean);

  list.querySelectorAll(".multi-field-row").forEach((row, index) => {
    if (index > 0) row.remove();
  });

  primary.value = items[0] || "";
  items.slice(1).forEach((value) => {
    const row = createMultiFieldRow(primary, fieldKey);
    const input = row.querySelector("input");
    if (input) input.value = value;
    list.appendChild(row);
  });

  syncMultiFieldPrimary(root, fieldKey);
  syncMultiFieldActions(root);
}

function initMultiFields() {
  document.querySelectorAll("[data-multi-field]").forEach((root) => {
    const fieldKey = root.dataset.multiField;
    const list = root.querySelector(".multi-field-list");
    const primary = root.querySelector("[data-multi-primary]");
    if (!list || !primary) return;

    const addLabel =
      root.querySelector("[data-multi-add]")?.getAttribute("aria-label") || "Add another field";
    root.querySelectorAll(".multi-field-action").forEach((btn) => {
      btn.dataset.addLabel = addLabel;
    });
    syncMultiFieldActions(root);

    root.addEventListener("click", (e) => {
      const addBtn = e.target.closest("[data-multi-add]");
      const removeBtn = e.target.closest("[data-multi-remove]");

      if (addBtn && root.contains(addBtn)) {
        e.preventDefault();
        const template = root.querySelector("[data-multi-primary]") || primary;
        const row = createMultiFieldRow(template, fieldKey);
        list.appendChild(row);
        syncMultiFieldPrimary(root, fieldKey);
        syncMultiFieldActions(root);
        row.querySelector("input")?.focus();
        return;
      }

      if (removeBtn && root.contains(removeBtn)) {
        e.preventDefault();
        if (root.querySelectorAll(".multi-field-row").length <= 1) return;
        removeBtn.closest(".multi-field-row")?.remove();
        syncMultiFieldPrimary(root, fieldKey);
        syncMultiFieldActions(root);
      }
    });
  });
}

function fillProfileForm(data, user) {
  setValue("orgName", data.name || data.orgName || "");
  setSelectValue("orgType", data.orgType || "");
  setValue("orgDescription", data.orgDescription || "");
  setValue("yearEstablished", data.yearEstablished || "");
  setValue("completeAddress", data.completeAddress || data.address || "");
  setSelectValue("orgScope", data.orgScope || "");
  setValue("username", normalizeUsername(data.username));
  setValue("email", data.email || user.email || "");
  {
    const months = Number(data.inactivityDeactivateMonths);
    setSelectValue(
      "inactivityDeactivateMonths",
      [3, 6, 12, 24].includes(months) ? String(months) : "3"
    );
  }

  const websites =
    data.orgWebsites?.length ? data.orgWebsites : data.orgWebsite ? [data.orgWebsite] : [];
  const emails =
    data.orgEmails?.length
      ? data.orgEmails
      : data.orgEmail
        ? [data.orgEmail]
        : data.email && data.email !== user.email
          ? [data.email]
          : [];
  const contacts =
    data.orgContactNumbers?.length
      ? data.orgContactNumbers
      : data.orgContactNumber
        ? [data.orgContactNumber]
        : data.phone
          ? [data.phone]
          : [];

  fillMultiField("orgWebsite", websites);
  fillMultiField("orgEmail", emails);
  fillMultiField("orgContactNumber", contacts);

  const rep = data.representative || {};
  const repFirst =
    String(rep.firstName || "").trim() ||
    String(rep.fullName || "")
      .trim()
      .split(/\s+/)[0] ||
    "";
  const repLast =
    String(rep.lastName || "").trim() ||
    String(rep.fullName || "")
      .trim()
      .split(/\s+/)
      .slice(1)
      .join(" ") ||
    "";
  setValue("repFirstName", repFirst);
  setValue("repLastName", repLast);
  setValue("repPosition", rep.position || "");
  setValue("repEmail", rep.email || "");
  setValue("repContactNumber", rep.contactNumber || "");

  const emergency = data.emergency || {};
  setValue("emergencyName", emergency.name || data.emergencyName || "");
  setValue("emergencyNumber", emergency.number || data.emergencyNumber || "");
  setValue(
    "emergencyLocation",
    emergency.location || data.emergencyLocation || ""
  );
  setValue(
    "emergencyLatitude",
    emergency.latitude != null
      ? String(emergency.latitude)
      : data.emergencyLatitude != null
        ? String(data.emergencyLatitude)
        : ""
  );
  setValue(
    "emergencyLongitude",
    emergency.longitude != null
      ? String(emergency.longitude)
      : data.emergencyLongitude != null
        ? String(data.emergencyLongitude)
        : ""
  );
  const searchEl = document.getElementById("emergencyLocationSearch");
  if (searchEl) {
    searchEl.value =
      emergency.location || data.emergencyLocation || searchEl.value || "";
  }

  updateTypeBadge(data.orgType || "");
  markProfileBaseline();

  if (typeof window.restoreEmergencyMapPin === "function") {
    void window.restoreEmergencyMapPin();
  }
}

function openProfileSaveSuccessModal(message) {
  const overlay = document.getElementById("profileSaveSuccessModal");
  const messageEl = document.getElementById("profileSaveSuccessMessage");
  if (!overlay) return;
  if (messageEl && message) {
    messageEl.textContent = message;
  }
  overlay.removeAttribute("hidden");
  overlay.classList.add("is-open");
  document.body.style.overflow = "hidden";
  document.getElementById("profileSaveSuccessOk")?.focus();
}

function closeProfileSaveSuccessModal() {
  const overlay = document.getElementById("profileSaveSuccessModal");
  if (!overlay) return;
  overlay.setAttribute("hidden", "");
  overlay.classList.remove("is-open");
  document.body.style.overflow = "";
}

function initProfileSaveSuccessModal() {
  const overlay = document.getElementById("profileSaveSuccessModal");
  if (!overlay) return;

  const onClose = () => closeProfileSaveSuccessModal();

  document.getElementById("profileSaveSuccessOk")?.addEventListener("click", onClose);
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) onClose();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && overlay.classList.contains("is-open")) {
      onClose();
    }
  });
}

function normalizeProfilePictureSrc(src) {
  let raw = String(src ?? "").trim();
  if (!raw) return "";
  if (raw.startsWith("//")) return `https:${raw}`;
  if (/^https?:\/\//i.test(raw)) return raw;
  if (/cloudinary\.com/i.test(raw)) return `https://${raw.replace(/^\/+/, "")}`;
  return raw;
}

function resolveProfilePicture(data) {
  const url = normalizeProfilePictureSrc(
    data?.profilePictureURL || data?.documents?.logo?.url || data?.logoURL
  );
  if (url) {
    return cloudinaryUrlWithTransform(url, ORG_CLOUDINARY.avatarTransform);
  }
  return data?.profilePictureBase64 || "";
}
let currentUser = null;
let orgRef = null;

function passwordRulesMet(pw) {
  const s = String(pw || "");
  return {
    len: s.length >= 8,
    mix: /[a-z]/.test(s) && /[A-Z]/.test(s),
    num: /\d/.test(s),
    spec: /[^A-Za-z0-9]/.test(s),
  };
}

function updatePasswordRulesUi() {
  const v = document.getElementById("newPassword")?.value || "";
  const r = passwordRulesMet(v);
  const set = (id, ok) => {
    const el = document.getElementById(id);
    if (el) el.classList.toggle("met", !!ok);
  };
  set("req-len", r.len);
  set("req-mix", r.mix);
  set("req-num", r.num);
  set("req-spec", r.spec);
}

function bindPasswordToggles() {
  document.querySelectorAll("[data-toggle-password]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-toggle-password");
      const input = document.getElementById(id);
      const icon = btn.querySelector("i");
      if (!input) return;
      input.type = input.type === "password" ? "text" : "password";
      if (icon) {
        icon.classList.toggle("bi-eye", input.type === "password");
        icon.classList.toggle("bi-eye-slash", input.type === "text");
      }
    });
  });
}

function setLastUpdatedFooter(data) {
  const el = document.getElementById("profileFooterUpdated");
  if (!el) return;
  let d = null;
  if (data.updatedAt) {
    d = data.updatedAt.toDate ? data.updatedAt.toDate() : new Date(data.updatedAt);
  } else if (data.createdAt) {
    d = data.createdAt.toDate ? data.createdAt.toDate() : new Date(data.createdAt);
  }
  if (!d || Number.isNaN(d.getTime())) {
    el.textContent = "Last updated: —";
    return;
  }
  el.textContent =
    "Last updated: " +
    d.toLocaleDateString(undefined, {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
}

function applyProfileStatsToDom(stats) {
  const elTotal = document.getElementById("totalMissions");
  const elActive = document.getElementById("activeMissions");
  const elVol = document.getElementById("totalVolunteers");
  if (!elTotal || !elActive || !elVol || !stats) return;
  elTotal.textContent = String(stats.total ?? 0);
  elActive.textContent = String(stats.active ?? 0);
  elVol.textContent = String(stats.volunteers ?? 0);
}

async function loadProfileStats(uid, { refresh = true } = {}) {
  const elTotal = document.getElementById("totalMissions");
  const elActive = document.getElementById("activeMissions");
  const elVol = document.getElementById("totalVolunteers");
  if (!elTotal || !elActive || !elVol) return;

  const cached = readOrgCache(uid, ORG_CACHE_KEYS.PROFILE);
  const cacheVersion = cached?.payload?.statsVersion;
  if (cached?.payload?.stats && cacheVersion === PROFILE_STATS_VERSION) {
    applyProfileStatsToDom(cached.payload.stats);
  } else if (cached && cacheVersion !== PROFILE_STATS_VERSION) {
    invalidateOrgCache(uid, ORG_CACHE_KEYS.PROFILE);
  }

  if (
    cached &&
    cacheVersion === PROFILE_STATS_VERSION &&
    !refresh
  ) {
    return;
  }

  if (
    cached &&
    cacheVersion === PROFILE_STATS_VERSION &&
    !isOrgCacheStale(uid, ORG_CACHE_KEYS.PROFILE)
  ) {
    return;
  }

  try {
    const missionsRef = collection(db, "organizations", uid, "missions");
    const historyRef = collection(db, "organizations", uid, "history");

    const [missionsSnap, historySnap, volunteerCount] = await Promise.all([
      getDocs(missionsRef),
      getDocs(historyRef),
      countOrgApprovedVolunteers(uid),
    ]);

    const total = missionsSnap.size + historySnap.size;

    let active = 0;
    missionsSnap.forEach((docSnap) => {
      const mission = docSnap.data();
      const normalizedStatus = (mission.status || "").toLowerCase();
      if (normalizedStatus === "open" || normalizedStatus === "ongoing") {
        active++;
      }
    });

    elTotal.textContent = String(total);
    elActive.textContent = String(active);
    elVol.textContent = String(volunteerCount);

    writeOrgCache(uid, ORG_CACHE_KEYS.PROFILE, {
      statsVersion: PROFILE_STATS_VERSION,
      stats: { total, active, volunteers: volunteerCount },
    });
  } catch (e) {
    console.error("[ERROR] loadProfileStats:", e);
    elTotal.textContent = "0";
    elActive.textContent = "0";
    elVol.textContent = "0";
  }
}

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    console.warn("[WARNING] No user logged in!");
    window.location.href = "/organization/login";
    return;
  }
  if (!(await assertOrgVerified(user))) return;
  const access = await requireOrgPageAccess(user);
  if (!access) return;
  if (!sessionCan(access.session, "account")) {
    blockPageContent(
      "Your account does not include Account access. Ask the organization owner to update your rights."
    );
    return;
  }

  currentUser = access.actor;
  orgRef = doc(db, "organizations", currentUser.uid);
  if (!sessionCan(access.session, "account", "edit")) {
    document
      .querySelectorAll(
        "#saveProfileBtn, #profileStickySave, button[type='submit'], #removeProfilePicture, #profileAvatarUploadBtn"
      )
      .forEach((el) => {
        if (el) el.style.display = "none";
      });
    document
      .querySelectorAll(
        "#profileForm input, #profileForm select, #profileForm textarea, #accountForm input, #accountForm select"
      )
      .forEach((el) => {
        el.setAttribute("readonly", "readonly");
        el.setAttribute("disabled", "disabled");
      });
  }
  user = currentUser;

  const orgSnap = await getDoc(orgRef);

  initMultiFields();

  if (orgSnap.exists()) {
    const data = orgSnap.data();
    fillProfileForm(data, user);

    updateProfileHeader(data, user);
    setLastUpdatedFooter(data);
    await loadProfileStats(user.uid, { refresh: false });

    const pic = resolveProfilePicture(data);
    if (pic) {
      loadProfilePicture(pic);
    } else {
      resetProfilePicture();
    }
  } else if (!access.session.isOwner) {
    blockPageContent("Organization profile was not found.");
    return;
  } else {
    await setDoc(orgRef, {
      name: user.displayName || "New Organization",
      orgName: user.displayName || "New Organization",
      email: user.email,
      orgType: "",
      orgDescription: "",
      yearEstablished: "",
      orgWebsite: "",
      orgWebsites: [],
      orgEmail: "",
      orgEmails: [],
      orgContactNumber: "",
      orgContactNumbers: [],
      completeAddress: "",
      orgScope: "",
      username: "",
      representative: {},
      createdAt: new Date(),
      orgId: user.uid,
    });

    fillProfileForm(
      {
        name: user.displayName || "New Organization",
        orgName: user.displayName || "New Organization",
        email: user.email,
      },
      user
    );

    updateProfileHeader(
      { name: user.displayName || "New Organization", orgName: user.displayName },
      user
    );
    setLastUpdatedFooter({});
    await loadProfileStats(user.uid, { refresh: false });
    resetProfilePicture();
  }

  initializeFormHandlers();
});

function updateSidebarUser(data, user) {
  const sidebarNameEl = document.getElementById("sidebarUserName");
  const sidebarInitialEl = document.getElementById("sidebarUserInitial");
  const wrap = document.querySelector(".sidebar-user-avatar");
  const img = document.getElementById("sidebarUserAvatarImg");

  const display =
    (data?.name && String(data.name).trim()) ||
    (data?.orgName && String(data.orgName).trim()) ||
    user?.displayName ||
    "Organization";

  if (sidebarNameEl) sidebarNameEl.textContent = display;
  if (sidebarInitialEl) {
    const ch = String(display).trim().charAt(0);
    sidebarInitialEl.textContent = ch ? ch.toUpperCase() : "?";
  }

  if (!wrap || !img) return;
  const pic = resolveProfilePicture(data);
  if (pic) {
    img.src = pic;
    wrap.classList.add("has-photo");
  } else {
    img.removeAttribute("src");
    wrap.classList.remove("has-photo");
  }
}


function loadProfilePicture(imageData) {
  const avatar = document.getElementById("profileAvatar");
  const initial = document.getElementById("avatarInitial");
  const removeBtn = document.getElementById("removeProfilePicture");
  if (!avatar || !initial) return;

  try {
    let img = document.getElementById("profileAvatarImg");
    if (!img) {
      img = document.createElement("img");
      img.id = "profileAvatarImg";
      img.alt = "Organization logo";
      img.addEventListener("error", () => {
        console.warn("[WARN] Profile logo failed to load");
        resetProfilePicture();
      });
      avatar.appendChild(img);
    }
    img.src = imageData;
    avatar.classList.add("has-photo");
    initial.style.display = "none";
    if (removeBtn) removeBtn.style.display = "inline-block";

    const wrap = document.querySelector(".sidebar-user-avatar");
    const sidebarImg = document.getElementById("sidebarUserAvatarImg");
    if (wrap && sidebarImg) {
      sidebarImg.src = imageData;
      wrap.classList.add("has-photo");
    }
  } catch (error) {
    console.error("[ERROR] Error loading profile picture:", error);
    resetProfilePicture();
  }
}

function resetProfilePicture() {
  const avatar = document.getElementById("profileAvatar");
  const initial = document.getElementById("avatarInitial");
  const removeBtn = document.getElementById("removeProfilePicture");
  const profilePictureInput = document.getElementById("profilePictureInput");
  const img = document.getElementById("profileAvatarImg");

  if (img) img.remove();
  if (avatar) avatar.classList.remove("has-photo");
  if (initial) initial.style.display = "";
  if (removeBtn) removeBtn.style.display = "none";
  if (profilePictureInput) profilePictureInput.value = "";

  const wrap = document.querySelector(".sidebar-user-avatar");
  const sidebarImg = document.getElementById("sidebarUserAvatarImg");
  if (wrap && sidebarImg) {
    sidebarImg.removeAttribute("src");
    wrap.classList.remove("has-photo");
  }
}

function orgTypeBadgeLabel(orgType) {
  const raw = String(orgType || "").trim();
  if (!raw) return "Org";
  const map = {
    "Non-Government Organization": "NGO",
    Foundation: "Foundation",
    "Government Agency / Office": "Government",
    Barangay: "Barangay",
    "Public / Private Hospital": "Hospital",
    "Medical Clinic": "Clinic",
    Cooperative: "Cooperative",
    University: "University",
  };
  return map[raw] || raw.split(/\s|\//)[0] || "Org";
}

function updateTypeBadge(orgType) {
  const badge = document.getElementById("profileTypeBadge");
  if (badge) badge.textContent = orgTypeBadgeLabel(orgType);
}

function updateProfileHeader(data, user) {
  const profileName = document.getElementById("profileName");
  const profileEmail = document.getElementById("profileEmail");
  const avatarInitial = document.getElementById("avatarInitial");

  const display =
    (data.name && String(data.name).trim()) ||
    (data.orgName && String(data.orgName).trim()) ||
    user.displayName ||
    "Organization";

  if (profileName) profileName.textContent = display;
  if (avatarInitial) {
    avatarInitial.textContent = display.charAt(0).toUpperCase() || "O";
    const hasPhoto = document.getElementById("profileAvatar")?.classList.contains("has-photo");
    avatarInitial.style.display = hasPhoto ? "none" : "";
  }
  if (profileEmail) profileEmail.textContent = data.email || user.email || "No email";
  updateTypeBadge(data.orgType || document.getElementById("orgType")?.value || "");
  updateSidebarUser(data, user);
}

function setProfileDirty(isDirty) {
  const bar = document.getElementById("profileStickyBar");
  if (bar) bar.classList.toggle("is-visible", Boolean(isDirty));
}

function snapshotProfileForm() {
  const form = document.getElementById("profileForm");
  if (!form) return "";
  const data = new FormData(form);
  return JSON.stringify(Array.from(data.entries()));
}

let profileFormBaseline = "";

function markProfileBaseline() {
  profileFormBaseline = snapshotProfileForm();
  setProfileDirty(false);
}

function refreshProfileDirtyState() {
  setProfileDirty(snapshotProfileForm() !== profileFormBaseline);
}

function initEmergencyLocationMap() {
  if (emergencyMapApi) return emergencyMapApi;
  if (!document.getElementById("emergencyMap")) return null;
  emergencyMapApi = initLocationMap({
    map: "emergencyMap",
    search: "emergencyLocationSearch",
    suggestions: "emergencyLocationSuggestions",
    location: "emergencyLocation",
    latitude: "emergencyLatitude",
    longitude: "emergencyLongitude",
    restoreGlobalName: "restoreEmergencyMapPin",
  });
  return emergencyMapApi;
}

function initProfileSectionNav() {
  const tabs = Array.from(document.querySelectorAll("[data-profile-section]"));
  const panels = Array.from(document.querySelectorAll("[data-profile-panel]"));
  if (!tabs.length || !panels.length) return;

  function activate(key) {
    tabs.forEach((tab) => {
      const active = tab.getAttribute("data-profile-section") === key;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", active ? "true" : "false");
    });
    panels.forEach((panel) => {
      const active = panel.getAttribute("data-profile-panel") === key;
      panel.hidden = !active;
    });
    if (key === "emergency") {
      const api = initEmergencyLocationMap();
      // Map was hidden; resize after the panel becomes visible.
      requestAnimationFrame(() => {
        setTimeout(() => api?.resize?.(), 40);
      });
    }
  }

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      activate(tab.getAttribute("data-profile-section") || "organization");
    });
  });

  activate("organization");
}

function initializeFormHandlers() {
  initProfileSaveSuccessModal();
  initEmergencyLocationMap();
  initProfileSectionNav();

  const form = document.getElementById("profileForm");
  if (!form) {
    console.error("[ERROR] Profile form not found!");
    return;
  }

  form.addEventListener("input", refreshProfileDirtyState);
  form.addEventListener("change", () => {
    updateTypeBadge(document.getElementById("orgType")?.value || "");
    refreshProfileDirtyState();
  });

  document.getElementById("discardBtn")?.addEventListener("click", async () => {
    if (!profileFormBaseline) return;
    const ok = await orgConfirm("Discard unsaved changes?", {
      title: "Discard changes",
      confirmLabel: "Discard",
      danger: true,
    });
    if (!ok) return;
    window.location.reload();
  });

  const profilePictureInput = document.getElementById("profilePictureInput");
  const removeBtn = document.getElementById("removeProfilePicture");
  const uploadBtn = document.getElementById("profileAvatarUploadBtn");
  const avatarEl = document.getElementById("profileAvatar");

  const openFilePicker = () => profilePictureInput?.click();
  uploadBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    openFilePicker();
  });
  avatarEl?.addEventListener("click", openFilePicker);

  if (profilePictureInput) {
    profilePictureInput.addEventListener("change", async function (e) {
      const file = e.target.files[0];
      if (!file) return;
      if (!file.type.startsWith("image/")) {
        await orgAlert("Please select a valid image file.", { title: "Invalid file" });
        this.value = "";
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        await orgAlert("File size must be less than 5MB.", { title: "File too large" });
        this.value = "";
        return;
      }
      const uploadBtnEl = document.getElementById("profileAvatarUploadBtn");
      const prevUploadHtml = uploadBtnEl?.innerHTML;
      try {
        if (uploadBtnEl) {
          uploadBtnEl.disabled = true;
          uploadBtnEl.innerHTML = '<i class="bi bi-hourglass-split"></i>';
        }
        const imageUrl = await uploadImageToCloudinary(file, {
          folder: ORG_CLOUDINARY.folder,
          publicId: `${currentUser.uid}/${ORG_CLOUDINARY.avatarPublicId}`,
          tags: ["organization", "avatar", currentUser.uid],
        });
        const displayUrl = cloudinaryUrlWithTransform(
          imageUrl,
          ORG_CLOUDINARY.avatarTransform
        );
        loadProfilePicture(displayUrl);
        await updateDoc(orgRef, {
          profilePictureURL: imageUrl,
          profilePictureBase64: deleteField(),
        });
        invalidateOrgCache(currentUser.uid, ORG_CACHE_KEYS.SIDEBAR);
        updateSidebarUser(
          { profilePictureURL: displayUrl, name: document.getElementById("orgName")?.value },
          currentUser
        );
        await orgAlert("Profile picture updated successfully!", { title: "Success" });
      } catch (error) {
        console.error("[ERROR] Error storing profile picture:", error);
        await orgAlert(
          error.message || "Failed to store profile picture. Please try again.",
          { title: "Upload failed" }
        );
        resetProfilePicture();
      } finally {
        if (uploadBtnEl) {
          uploadBtnEl.disabled = false;
          if (prevUploadHtml != null) uploadBtnEl.innerHTML = prevUploadHtml;
        }
        this.value = "";
      }
    });
  }

  if (removeBtn) {
    removeBtn.addEventListener("click", async function (e) {
      e.stopPropagation();
      const ok = await orgConfirm("Are you sure you want to remove your profile picture?", {
        title: "Remove picture",
        confirmLabel: "Remove",
        danger: true,
      });
      if (!ok) return;
      try {
        await updateDoc(orgRef, {
          profilePictureURL: deleteField(),
          profilePictureBase64: deleteField(),
        });
        resetProfilePicture();
        await orgAlert("Profile picture removed successfully!", { title: "Success" });
      } catch (error) {
        console.error("[ERROR] Error removing profile picture:", error);
        await orgAlert("Failed to remove profile picture. Please try again.", {
          title: "Remove failed",
        });
      }
    });
  }

  const newPwInput = document.getElementById("newPassword");
  if (newPwInput) {
    newPwInput.addEventListener("input", updatePasswordRulesUi);
  }
  bindPasswordToggles();

  const accountForm = document.getElementById("accountForm");
  if (accountForm) {
    accountForm.addEventListener("submit", async (e) => {
      e.preventDefault();

      const currentPassword = document.getElementById("currentPassword")?.value || "";
      const newPassword = document.getElementById("newPassword")?.value || "";
      const confirmPassword = document.getElementById("confirmPassword")?.value || "";
      const saveBtn = document.getElementById("accountSaveBtn");
      const inactivitySelect = document.getElementById("inactivityDeactivateMonths");
      const inactivityMonths = Number(inactivitySelect?.value || 3);
      const validInactivityMonths = [3, 6, 12, 24].includes(inactivityMonths)
        ? inactivityMonths
        : 3;
      const wantsPasswordChange = Boolean(
        currentPassword || newPassword || confirmPassword
      );

      let existingInactivity = 3;
      try {
        const snap = await getDoc(orgRef);
        const raw = Number(snap.data()?.inactivityDeactivateMonths);
        if ([3, 6, 12, 24].includes(raw)) existingInactivity = raw;
      } catch (_) {
        /* ignore and treat as default */
      }
      const inactivityChanged = validInactivityMonths !== existingInactivity;

      if (!wantsPasswordChange && !inactivityChanged) {
        await orgAlert("No account changes to save.", { title: "Nothing to save" });
        return;
      }

      if (wantsPasswordChange) {
        const r = passwordRulesMet(newPassword);
        if (!currentPassword || !newPassword) {
          await orgAlert(
            "To change your password, enter your current password and a new password.",
            { title: "Password required" }
          );
          return;
        }
        if (newPassword !== confirmPassword) {
          await orgAlert("New password and confirmation do not match.", {
            title: "Password mismatch",
          });
          return;
        }
        if (!r.len || !r.mix || !r.num || !r.spec) {
          await orgAlert("New password must meet all requirements listed below.", {
            title: "Weak password",
          });
          return;
        }
      }

      try {
        if (saveBtn) {
          saveBtn.disabled = true;
          saveBtn.textContent = "Saving...";
        }

        if (wantsPasswordChange) {
          const cred = EmailAuthProvider.credential(
            currentUser.email,
            currentPassword
          );
          await reauthenticateWithCredential(currentUser, cred);
          await updatePassword(currentUser, newPassword);
          document.getElementById("currentPassword").value = "";
          document.getElementById("newPassword").value = "";
          document.getElementById("confirmPassword").value = "";
          updatePasswordRulesUi();
        }

        if (inactivityChanged) {
          await updateDoc(orgRef, {
            inactivityDeactivateMonths: validInactivityMonths,
            updatedAt: new Date().toISOString(),
          });
        }

        invalidateOrgCache(currentUser.uid, ORG_CACHE_KEYS.PROFILE);
        invalidateOrgCache(currentUser.uid, ORG_CACHE_KEYS.ORG_DOC);
        setLastUpdatedFooter({ updatedAt: new Date() });

        const successMsg =
          wantsPasswordChange && inactivityChanged
            ? "Your password and inactivity settings were saved successfully."
            : wantsPasswordChange
              ? "Your password was saved successfully."
              : "Your inactivity settings were saved successfully.";
        openProfileSaveSuccessModal(successMsg);
      } catch (err) {
        console.error("[ERROR] Account save failed:", err);
        let msg = err.message || "Could not save account changes.";
        if (err.code === "auth/wrong-password" || err.code === "auth/invalid-credential") {
          msg = "Current password is incorrect.";
        } else if (err.code === "auth/weak-password") {
          msg = "New password is too weak.";
        } else if (err.code === "auth/requires-recent-login") {
          msg = "Please sign out and sign in again, then change your password.";
        }
        await orgAlert("Failed to save account changes: " + msg, {
          title: "Save failed",
        });
      } finally {
        if (saveBtn) {
          saveBtn.disabled = false;
          saveBtn.innerHTML =
            '<i class="bi bi-save" aria-hidden="true"></i> Save Changes';
        }
      }
    });
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    const saveBtn = document.getElementById("saveBtn");
    const prevSaveHtml = saveBtn?.innerHTML;
    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.textContent = "Saving...";
    }

    try {
      const orgName = readValue("orgName");
      const orgWebsites = readMultiValues("orgWebsite");
      const orgEmails = readMultiValues("orgEmail");
      const orgContactNumbers = readMultiValues("orgContactNumber");
      const completeAddress = readValue("completeAddress");
      const orgContactNumber = orgContactNumbers[0] || "";
      const orgEmail = orgEmails[0] || "";
      const orgWebsite = orgWebsites[0] || "";

      const existingSnap = await getDoc(orgRef);
      const existingRep = existingSnap.exists() ? existingSnap.data()?.representative || {} : {};

      await updateDoc(orgRef, {
        name: orgName,
        orgName: orgName,
        orgType: readValue("orgType"),
        orgDescription: readValue("orgDescription"),
        yearEstablished: readValue("yearEstablished"),
        orgWebsite,
        orgWebsites,
        orgEmail,
        orgEmails,
        orgContactNumber,
        orgContactNumbers,
        completeAddress,
        orgScope: readValue("orgScope"),
        phone: orgContactNumber,
        address: completeAddress,
        email: String(existingSnap.data()?.email || "").trim() || currentUser.email,
        representative: (() => {
          const firstName = readValue("repFirstName");
          const lastName = readValue("repLastName");
          return {
            ...existingRep,
            firstName,
            lastName,
            fullName: [firstName, lastName].filter(Boolean).join(" "),
            position: readValue("repPosition"),
            email: readValue("repEmail"),
            contactNumber: readValue("repContactNumber"),
          };
        })(),
        updatedAt: new Date(),
      });

      try {
        await updateProfile(currentUser, { displayName: orgName });
      } catch (profileErr) {
        console.warn("[WARN] Auth displayName update:", profileErr);
      }

      await syncOrganizationNameToSubmissions(currentUser.uid, orgName);

      invalidateOrgCache(currentUser.uid, ORG_CACHE_KEYS.SIDEBAR);
      invalidateOrgCache(currentUser.uid, ORG_CACHE_KEYS.PROFILE);

      updateProfileHeader(
        { name: orgName, orgName, orgType: readValue("orgType") },
        currentUser
      );
      setLastUpdatedFooter({ updatedAt: new Date() });
      markProfileBaseline();
      openProfileSaveSuccessModal(
        "Your organization details were saved successfully."
      );
    } catch (err) {
      console.error("[ERROR] Error updating profile:", err);
      await orgAlert(`Failed to update profile: ${err.message}`, {
        title: "Update failed",
      });
    } finally {
      if (saveBtn) {
        saveBtn.disabled = false;
        if (prevSaveHtml != null) saveBtn.innerHTML = prevSaveHtml;
        else saveBtn.textContent = "Save changes";
      }
    }
  });
}
