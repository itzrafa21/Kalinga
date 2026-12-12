import { auth, db } from "./firebase.js";
import {
  createUserWithEmailAndPassword,
  fetchSignInMethodsForEmail,
  updateProfile,
  signOut,
} from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  where,
} from "firebase/firestore";
import { ORG_VERIFICATION_STATUS } from "./org-verification.js";
import {
  ORG_CLOUDINARY,
  uploadImageToCloudinary,
  uploadFileToCloudinary,
} from "./cloudinary-upload.js";
import { orgAlert } from "./org-dialog.js";
import { findMemberByUsername, sanitizeUsername } from "./org-team.js";

const STEP_LABELS = [
  "Step 1 of 4 — Organization Information",
  "Step 2 of 4 — Authorized Representative",
  "Step 3 of 4 — Supporting Documents",
  "Step 4 of 4 — Account Credentials",
];

let currentStep = 0;

function openRegisterSuccessModal(orgName) {
  const overlay = document.getElementById("registerSuccessModal");
  const messageEl = document.getElementById("registerSuccessMessage");
  if (!overlay) return;

  if (messageEl && orgName) {
    messageEl.innerHTML = `<strong>${escapeHtml(orgName)}</strong> has been registered. An administrator will review your organization before you can sign in to the dashboard.`;
  }

  overlay.removeAttribute("hidden");
  overlay.classList.add("is-open");
  document.getElementById("registerSuccessOk")?.focus();
}

function closeRegisterSuccessModal() {
  const overlay = document.getElementById("registerSuccessModal");
  if (!overlay) return;
  overlay.classList.remove("is-open");
  overlay.setAttribute("hidden", "");
}

function escapeHtml(text) {
  const s = String(text ?? "");
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fileMeta(inputId) {
  const input = document.getElementById(inputId);
  const file = input?.files?.[0];
  if (!file) return null;
  return {
    name: file.name,
    size: file.size,
    type: file.type || "",
  };
}

function getFileFromInput(inputId) {
  return document.getElementById(inputId)?.files?.[0] || null;
}

/** Supporting-doc inputs that keep a multi-file selection list. */
const MULTI_DOC_INPUT_IDS = new Set(["docTypeSpecific"]);

/** @type {Map<string, File[]>} */
const multiDocFiles = new Map();

function formatRegFileSize(bytes) {
  const size = Number(bytes) || 0;
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function getMultiDocFiles(inputId) {
  return multiDocFiles.get(inputId) || [];
}

function hasSelectedFiles(inputId) {
  if (MULTI_DOC_INPUT_IDS.has(inputId)) {
    return getMultiDocFiles(inputId).length > 0;
  }
  return Boolean(document.getElementById(inputId)?.files?.length);
}

function sameFile(a, b) {
  return (
    a?.name === b?.name &&
    a?.size === b?.size &&
    a?.lastModified === b?.lastModified
  );
}

function renderMultiDocList(inputId) {
  const list = document.getElementById(`${inputId}List`);
  const card = document.querySelector(`.file-upload[data-file-for="${inputId}"]`);
  const nameEl = card?.querySelector(".file-upload-name");
  const files = getMultiDocFiles(inputId);

  if (card) card.classList.toggle("has-file", files.length > 0);
  if (nameEl) {
    nameEl.textContent =
      files.length === 0
        ? "No files chosen"
        : files.length === 1
          ? files[0].name
          : `${files.length} files selected`;
  }

  if (!list) return;
  if (!files.length) {
    list.innerHTML = "";
    return;
  }

  list.innerHTML = files
    .map((file, index) => {
      const safeName = escapeHtml(file.name);
      return `
        <li class="reg-file-row" data-multi-doc="${escapeHtml(inputId)}" data-index="${index}">
          <span class="reg-file-row__icon" aria-hidden="true"><i class="bi bi-file-earmark"></i></span>
          <span class="reg-file-row__meta">
            <span class="reg-file-row__name" title="${safeName}">${safeName}</span>
            <span class="reg-file-row__size">${escapeHtml(formatRegFileSize(file.size))}</span>
          </span>
          <button type="button" class="reg-file-row__remove" data-remove-multi-doc="${escapeHtml(inputId)}" data-index="${index}" aria-label="Remove ${safeName}">
            <i class="bi bi-x-lg" aria-hidden="true"></i>
          </button>
        </li>`;
    })
    .join("");
}

function addMultiDocFiles(inputId, fileList) {
  const incoming = Array.from(fileList || []);
  if (!incoming.length) return;
  const next = [...getMultiDocFiles(inputId)];
  incoming.forEach((file) => {
    if (next.some((existing) => sameFile(existing, file))) return;
    next.push(file);
  });
  multiDocFiles.set(inputId, next);
  renderMultiDocList(inputId);
}

function removeMultiDocFile(inputId, index) {
  const next = getMultiDocFiles(inputId).filter((_, i) => i !== index);
  multiDocFiles.set(inputId, next);
  renderMultiDocList(inputId);
}

/** Upload one file and return metadata + viewable url/base64. */
async function buildDocumentRecordFromFile(file, { uid, publicId } = {}) {
  if (!file) return null;

  const record = {
    name: file.name,
    size: file.size,
    type: file.type || "",
  };

  const isImage = String(file.type || "").startsWith("image/");
  const folder = ORG_CLOUDINARY.folder;
  const tags = ["organization", "document", publicId, uid].filter(Boolean);

  try {
    if (isImage) {
      const url = await uploadImageToCloudinary(file, {
        folder,
        publicId: `${uid}/${publicId}`,
        tags,
      });
      if (url) record.url = url;
    } else {
      const uploaded = await uploadFileToCloudinary(file, {
        folder,
        publicId: `${uid}/${publicId}`,
        tags,
        resourceType: "raw",
      });
      if (uploaded?.url) {
        record.url = uploaded.url;
        if (uploaded.format) record.format = uploaded.format;
        if (uploaded.resourceType) record.resourceType = uploaded.resourceType;
      }
    }
  } catch (uploadErr) {
    console.warn(`[WARN] Cloudinary upload failed for ${publicId}:`, uploadErr);
  }

  // Keep an embedded preview for images so admin can always open them.
  if (isImage) {
    try {
      record.base64 = await fileToProfileDataUrl(file, {
        maxSize: 720,
        quality: 0.82,
      });
    } catch (previewErr) {
      console.warn(`[WARN] Could not embed preview for ${publicId}:`, previewErr);
    }
  }

  return record;
}

/** Upload a registration document and return metadata + viewable url/base64. */
async function buildDocumentRecord(inputId, { uid, publicId } = {}) {
  const file = getFileFromInput(inputId);
  return buildDocumentRecordFromFile(file, { uid, publicId });
}

/** Upload every selected file for a multi-doc input. */
async function buildDocumentRecords(inputId, { uid, publicId } = {}) {
  const files = MULTI_DOC_INPUT_IDS.has(inputId)
    ? getMultiDocFiles(inputId)
    : [getFileFromInput(inputId)].filter(Boolean);
  if (!files.length) return [];

  const records = [];
  for (let i = 0; i < files.length; i += 1) {
    const suffix = files.length === 1 ? "" : `-${i + 1}`;
    const record = await buildDocumentRecordFromFile(files[i], {
      uid,
      publicId: `${publicId}${suffix}`,
    });
    if (record) records.push(record);
  }
  return records;
}

/** Resize logo to a small JPEG data URL so the profile can display it without relying only on Cloudinary. */
function fileToProfileDataUrl(file, { maxSize = 256, quality = 0.85 } = {}) {
  return new Promise((resolve, reject) => {
    if (!file?.type?.startsWith("image/")) {
      reject(new Error("Organization logo must be an image file."));
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Could not process the organization logo."));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        resolve(dataUrl);
      } catch (err) {
        reject(err);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Could not read the organization logo image."));
    };
    img.src = objectUrl;
  });
}

function readValue(id) {
  return document.getElementById(id)?.value?.trim() || "";
}

function readMultiValues(fieldKey) {
  const root = document.querySelector(`[data-multi-field="${fieldKey}"]`);
  if (!root) return [];
  return Array.from(root.querySelectorAll(".multi-field-row input"))
    .map((input) => input.value.trim())
    .filter(Boolean);
}

function clearFieldErrors(scope = document) {
  scope.querySelectorAll(".field-error").forEach((el) => el.remove());
  scope.querySelectorAll(".is-invalid").forEach((el) => el.classList.remove("is-invalid"));
}

function showFieldError(targetId, message, options = {}) {
  const { focus = true } = options;
  const field = document.getElementById(targetId);
  if (!field) return false;

  field.classList.add("is-invalid");

  const multiField = field.closest(".multi-field");
  const fileBox = field.closest(".file-box");
  let host = fileBox || field.closest(".terms-row") || multiField || field;
  if (host.classList?.contains("terms-row")) {
    host.classList.add("is-invalid");
  }
  if (fileBox) {
    fileBox.querySelector(".file-upload")?.classList.add("is-invalid");
  }

  const existing = (multiField || host.parentElement)?.querySelector(
    `.field-error[data-for="${CSS.escape(targetId)}"]`
  );
  if (existing) {
    existing.querySelector(".field-error-text").textContent = message;
    existing.classList.add("is-visible");
  } else {
    const error = document.createElement("div");
    error.className = "field-error is-visible";
    error.dataset.for = targetId;
    error.setAttribute("role", "alert");
    error.innerHTML = `<span class="field-error-icon" aria-hidden="true">!</span><span class="field-error-text"></span>`;
    error.querySelector(".field-error-text").textContent = message;

    if (multiField) {
      multiField.appendChild(error);
    } else if (host.classList?.contains("file-box") || host.classList?.contains("terms-row")) {
      host.insertAdjacentElement("afterend", error);
    } else {
      field.insertAdjacentElement("afterend", error);
    }
  }

  if (focus) {
    if (field.type === "file") {
      fileBox?.scrollIntoView({ behavior: "smooth", block: "center" });
    } else {
      field.focus({ preventScroll: true });
      field.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }
  return false;
}

function applyFieldErrors(errors) {
  const list = (errors || []).filter((entry) => entry?.id && entry?.message);
  list.forEach((entry, index) => {
    showFieldError(entry.id, entry.message, { focus: index === 0 });
  });
  return list.length === 0;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[0-9+()\-\s]{7,}$/;

function registryDocId(type, value) {
  const clean = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._@+-]+/g, "_");
  return `${type}_${clean}`.slice(0, 700);
}

async function isOrgRegistryTaken(type, value) {
  const id = registryDocId(type, value);
  if (!id || id === `${type}_`) return false;
  try {
    const snap = await getDoc(doc(db, "org_registry", id));
    return snap.exists();
  } catch (err) {
    console.warn(`[WARN] org_registry lookup failed (${type}):`, err);
    return false;
  }
}

async function isOrganizationUsernameTaken(username) {
  const clean = sanitizeUsername(username);
  if (!clean) return false;
  if (await isOrgRegistryTaken("username", clean)) return true;
  try {
    const member = await findMemberByUsername(clean);
    if (member) return true;
  } catch (err) {
    console.warn("[WARN] team username lookup failed:", err);
  }
  try {
    const snap = await getDocs(
      query(collection(db, "organizations"), where("username", "==", clean), limit(1))
    );
    if (!snap.empty) return true;
  } catch (err) {
    console.warn("[WARN] organization username lookup failed:", err);
  }
  return false;
}

const EMAIL_ALREADY_REGISTERED_MSG =
  "This email is already registered. Sign in or use another email.";

async function isSignInEmailTaken(email) {
  const raw = String(email || "").trim();
  const clean = raw.toLowerCase();
  if (!clean || !EMAIL_RE.test(clean)) return false;

  if (await isOrgRegistryTaken("email", clean)) return true;

  // Older org docs may store mixed-case emails — check both forms.
  const variants = Array.from(new Set([clean, raw]));
  for (const variant of variants) {
    try {
      const snap = await getDocs(
        query(collection(db, "organizations"), where("email", "==", variant), limit(1))
      );
      if (!snap.empty) return true;
    } catch (err) {
      console.warn("[WARN] organization email lookup failed:", err);
      break;
    }
  }

  try {
    const methods = await fetchSignInMethodsForEmail(auth, clean);
    if (Array.isArray(methods) && methods.length > 0) return true;
  } catch (err) {
    // Email enumeration protection may block this; Auth create still returns
    // auth/email-already-in-use and we surface EMAIL_ALREADY_REGISTERED_MSG.
    console.warn("[WARN] email methods lookup failed:", err);
  }
  return false;
}

function showEmailAlreadyRegisteredError() {
  showStep(3);
  const emailEl = document.getElementById("email");
  if (emailEl) emailEl.dataset.touched = "1";
  showFieldError("email", EMAIL_ALREADY_REGISTERED_MSG);
}

async function reserveOrgRegistry(uid, { username, email }) {
  const writes = [];
  const cleanUsername = sanitizeUsername(username);
  const cleanEmail = String(email || "").trim().toLowerCase();
  const now = new Date().toISOString();
  if (cleanUsername) {
    writes.push(
      setDoc(doc(db, "org_registry", registryDocId("username", cleanUsername)), {
        type: "username",
        value: cleanUsername,
        uid,
        createdAt: now,
      })
    );
  }
  if (cleanEmail) {
    writes.push(
      setDoc(doc(db, "org_registry", registryDocId("email", cleanEmail)), {
        type: "email",
        value: cleanEmail,
        uid,
        createdAt: now,
      })
    );
  }
  if (!writes.length) return;
  await Promise.all(writes);
}

/** Sync format/required checks for one field. Returns message or null. */
function getFieldFormatError(id) {
  const el = document.getElementById(id);
  if (!el) return null;
  const value =
    el.type === "checkbox"
      ? ""
      : el.type === "file"
        ? ""
        : String(el.value || "").trim();

  switch (id) {
    case "orgName":
      return value ? null : "Enter the organization name.";
    case "orgType":
      return value ? null : "Select an organization type.";
    case "orgDescription":
      if (!value) return "Enter the organization description.";
      if (value.length < 20) {
        return "Description must be at least 20 characters.";
      }
      return null;
    case "orgLogo":
      return el.files?.length ? null : "Upload the organization logo.";
    case "yearEstablished": {
      if (!value) return "Enter the year established.";
      const year = Number(value);
      const maxYear = new Date().getFullYear();
      if (!Number.isInteger(year) || year < 1800 || year > maxYear) {
        return `Enter a valid year between 1800 and ${maxYear}.`;
      }
      return null;
    }
    case "orgWebsite":
      if (!value) return "Enter a website or social media account.";
      return null;
    case "orgEmail":
      if (!value) return "Enter an organization email.";
      if (!EMAIL_RE.test(value)) return "Enter a valid organization email address.";
      return null;
    case "orgContactNumber":
      if (!value) return "Enter a contact number.";
      if (!PHONE_RE.test(value)) {
        return "Enter a valid contact number (digits, spaces, +, -, or parentheses).";
      }
      return null;
    case "completeAddress":
      return value ? null : "Enter the complete address.";
    case "orgScope":
      return value ? null : "Select an organization scope.";
    case "repFirstName":
      return value ? null : "Enter the representative’s first name.";
    case "repLastName":
      return value ? null : "Enter the representative’s last name.";
    case "repPosition":
      return value ? null : "Enter the position or designation.";
    case "repEmail":
      if (!value) return "Enter the representative’s email address.";
      if (!EMAIL_RE.test(value)) return "Enter a valid representative email address.";
      return null;
    case "repContactNumber":
      if (!value) return "Enter the representative’s contact number.";
      if (!PHONE_RE.test(value)) {
        return "Enter a valid contact number (digits, spaces, +, -, or parentheses).";
      }
      return null;
    case "repGovIdType":
      return value ? null : "Select a government-issued ID type.";
    case "repGovIdFront":
      return el.files?.length ? null : "Upload the front side of the ID.";
    case "repGovIdBack":
      return el.files?.length ? null : "Upload the back side of the ID.";
    case "repAuthorization":
      return el.files?.length ? null : "Upload proof of authorization.";
    case "docRegistration":
      return el.files?.length ? null : "Upload the certificate of registration.";
    case "docAddress":
      return el.files?.length ? null : "Upload proof of official address.";
    case "docTypeSpecific":
      return hasSelectedFiles("docTypeSpecific")
        ? null
        : "Upload at least one additional document for your organization type.";
    case "username": {
      const clean = sanitizeUsername(value);
      if (!clean) return "Enter a username.";
      if (clean.length < 3) return "Username must be at least 3 characters.";
      return null;
    }
    case "email":
      if (!value) return "Enter a sign-in email address.";
      if (!EMAIL_RE.test(value)) return "Enter a valid sign-in email address.";
      return null;
    case "password": {
      const password = el.value || "";
      if (!password) return "Enter a password.";
      if (password.length < 6) return "Password must be at least 6 characters.";
      return null;
    }
    case "confirmPassword": {
      const password = document.getElementById("password")?.value || "";
      const confirmPassword = el.value || "";
      if (!confirmPassword) return "Confirm your password.";
      if (confirmPassword !== password) return "Passwords do not match.";
      return null;
    }
    case "acceptTerms":
      return el.checked ? null : "Accept the terms and policies to continue.";
    default:
      return null;
  }
}

function stepFieldIds(step) {
  if (step === 0) {
    return [
      "orgName",
      "orgType",
      "orgDescription",
      "orgLogo",
      "yearEstablished",
      "orgWebsite",
      "orgEmail",
      "orgContactNumber",
      "completeAddress",
      "orgScope",
    ];
  }
  if (step === 1) {
    return [
      "repFirstName",
      "repLastName",
      "repPosition",
      "repEmail",
      "repContactNumber",
      "repGovIdType",
      "repGovIdFront",
      "repGovIdBack",
      "repAuthorization",
    ];
  }
  if (step === 2) {
    return ["docRegistration", "docAddress", "docTypeSpecific"];
  }
  if (step === 3) {
    return ["username", "email", "password", "confirmPassword", "acceptTerms"];
  }
  return [];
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
  btn.dataset.addLabel = templateInput.closest(".multi-field")
    ?.querySelector("[data-multi-add]")
    ?.getAttribute("aria-label") || "Add another field";
  btn.setAttribute("data-multi-add", "");
  btn.setAttribute("aria-label", btn.dataset.addLabel);
  btn.textContent = "+";

  row.append(input, btn);
  return row;
}

function initMultiFields() {
  document.querySelectorAll("[data-multi-field]").forEach((root) => {
    const fieldKey = root.dataset.multiField;
    const list = root.querySelector(".multi-field-list");
    const primary = root.querySelector("[data-multi-primary]");
    if (!list || !primary) return;

    const addLabel = root.querySelector("[data-multi-add]")?.getAttribute("aria-label") || "Add another field";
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
        const rows = root.querySelectorAll(".multi-field-row");
        if (rows.length <= 1) return;
        const row = removeBtn.closest(".multi-field-row");
        if (!row) return;
        row.remove();
        syncMultiFieldPrimary(root, fieldKey);
        syncMultiFieldActions(root);
      }
    });
  });
}

function initRegisterSuccessModal() {
  const overlay = document.getElementById("registerSuccessModal");
  const okBtn = document.getElementById("registerSuccessOk");
  if (!overlay || !okBtn) return;

  okBtn.addEventListener("click", () => {
    window.location.href = "/organization/login";
  });

  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) {
      window.location.href = "/organization/login";
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && overlay.classList.contains("is-open")) {
      closeRegisterSuccessModal();
      window.location.href = "/organization/login";
    }
  });
}

function showStep(step) {
  currentStep = step;
  document.querySelectorAll(".reg-step").forEach((section) => {
    const index = Number(section.dataset.step);
    section.hidden = index !== step;
  });

  document.querySelectorAll("[data-step-pill]").forEach((pill) => {
    const index = Number(pill.dataset.stepPill);
    pill.classList.toggle("active", index === step);
    pill.classList.toggle("done", index < step);
  });

  const subtitle = document.getElementById("regStepSubtitle");
  if (subtitle) subtitle.textContent = STEP_LABELS[step] || "";

  const backBtn = document.getElementById("regBackBtn");
  const nextBtn = document.getElementById("regNextBtn");
  const submitBtn = document.getElementById("regSubmitBtn");
  const last = step === STEP_LABELS.length - 1;

  if (backBtn) backBtn.hidden = step === 0;
  if (nextBtn) nextBtn.hidden = last;
  if (submitBtn) submitBtn.hidden = !last;

  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function validateStep(step) {
  const active = document.querySelector(`.reg-step[data-step="${step}"]`);
  clearFieldErrors(active || document);

  if (step === 3) {
    const usernameEl = document.getElementById("username");
    if (usernameEl) usernameEl.value = sanitizeUsername(usernameEl.value);
  }

  /** @type {Array<{ id: string, message: string }>} */
  const errors = [];
  stepFieldIds(step).forEach((id) => {
    const message = getFieldFormatError(id);
    if (message) errors.push({ id, message });
    const el = document.getElementById(id);
    if (el) el.dataset.touched = "1";
  });

  // Uniqueness checks only after format is valid for those fields.
  if (step === 3) {
    const username = sanitizeUsername(readValue("username"));
    const email = readValue("email").toLowerCase();
    if (username && !errors.some((e) => e.id === "username")) {
      if (await isOrganizationUsernameTaken(username)) {
        errors.push({
          id: "username",
          message: "This username is already used. Choose another.",
        });
      }
    }
    if (email && EMAIL_RE.test(email) && !errors.some((e) => e.id === "email")) {
      if (await isSignInEmailTaken(email)) {
        errors.push({
          id: "email",
          message: EMAIL_ALREADY_REGISTERED_MSG,
        });
      }
    }
  }

  return applyFieldErrors(errors);
}

function initFileUploads() {
  document.querySelectorAll('input[type="file"]').forEach((input) => {
    const card = document.querySelector(`.file-upload[data-file-for="${input.id}"]`);
    if (!card) return;
    const nameEl = card.querySelector(".file-upload-name");

    input.addEventListener("change", () => {
      if (MULTI_DOC_INPUT_IDS.has(input.id)) {
        addMultiDocFiles(input.id, input.files);
        input.value = "";
        return;
      }

      const file = input.files?.[0];
      if (!file) {
        card.classList.remove("has-file");
        if (nameEl) nameEl.textContent = "No file chosen";
        return;
      }
      card.classList.add("has-file");
      if (nameEl) nameEl.textContent = file.name;
    });
  });

  document.getElementById("registerForm")?.addEventListener("click", (event) => {
    const removeBtn = event.target.closest("[data-remove-multi-doc]");
    if (!removeBtn) return;
    event.preventDefault();
    const inputId = removeBtn.getAttribute("data-remove-multi-doc") || "";
    const index = Number(removeBtn.getAttribute("data-index"));
    if (!inputId || !Number.isInteger(index)) return;
    removeMultiDocFile(inputId, index);
    clearLiveFieldError(document.getElementById(inputId));
  });
}

function clearLiveFieldError(target) {
  if (!(target instanceof HTMLElement)) return;
  target.classList.remove("is-invalid");
  target.closest(".terms-row")?.classList.remove("is-invalid");

  const multiField = target.closest(".multi-field");
  if (multiField) {
    multiField.querySelectorAll(".is-invalid").forEach((el) => el.classList.remove("is-invalid"));
    multiField.querySelectorAll(".field-error").forEach((el) => el.remove());
    return;
  }

  const fileBox = target.closest(".file-box");
  if (fileBox) {
    fileBox.querySelector(".file-upload")?.classList.remove("is-invalid");
    if (target.id) {
      document
        .querySelector(`.field-error[data-for="${CSS.escape(target.id)}"]`)
        ?.remove();
    }
    return;
  }

  if (!target.id) return;
  document
    .querySelector(`.field-error[data-for="${CSS.escape(target.id)}"]`)
    ?.remove();
}

async function validateTouchedField(target) {
  if (!(target instanceof HTMLElement) || !target.id) return;
  if (target.matches("button, [type='submit'], [type='button']")) return;

  if (target.id === "username") {
    target.value = sanitizeUsername(target.value);
  }

  target.dataset.touched = "1";
  const formatMessage = getFieldFormatError(target.id);
  if (formatMessage) {
    showFieldError(target.id, formatMessage, { focus: false });
    return;
  }
  clearLiveFieldError(target);

  if (target.id === "username") {
    const username = sanitizeUsername(target.value);
    if (username && (await isOrganizationUsernameTaken(username))) {
      showFieldError(target.id, "This username is already used. Choose another.", {
        focus: false,
      });
    }
    return;
  }

  if (target.id === "email") {
    const email = String(target.value || "").trim().toLowerCase();
    if (email && EMAIL_RE.test(email) && (await isSignInEmailTaken(email))) {
      showFieldError(target.id, EMAIL_ALREADY_REGISTERED_MSG, { focus: false });
    }
  }
}

function initStepNavigation() {
  document.getElementById("regNextBtn")?.addEventListener("click", async () => {
    const nextBtn = document.getElementById("regNextBtn");
    if (nextBtn) nextBtn.disabled = true;
    try {
      if (!(await validateStep(currentStep))) return;
      showStep(Math.min(currentStep + 1, STEP_LABELS.length - 1));
    } finally {
      if (nextBtn) nextBtn.disabled = false;
    }
  });

  document.getElementById("regBackBtn")?.addEventListener("click", () => {
    showStep(Math.max(currentStep - 1, 0));
  });

  const form = document.getElementById("registerForm");
  form?.setAttribute("novalidate", "");

  form?.addEventListener("input", (e) => {
    const target = e.target;
    if (!(target instanceof HTMLElement)) return;
    if (target.dataset.touched === "1") {
      const message = getFieldFormatError(target.id);
      if (message) showFieldError(target.id, message, { focus: false });
      else clearLiveFieldError(target);
    } else {
      clearLiveFieldError(target);
    }
  });

  form?.addEventListener(
    "blur",
    (e) => {
      void validateTouchedField(e.target);
    },
    true
  );

  form?.addEventListener("change", (e) => {
    void validateTouchedField(e.target);
  });

  showStep(0);
}

function initLabelInfoTips() {
  document.querySelectorAll(".label-info").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const wasOpen = btn.classList.contains("is-open");
      document.querySelectorAll(".label-info.is-open").forEach((el) => {
        el.classList.remove("is-open");
      });
      if (!wasOpen) btn.classList.add("is-open");
    });
  });

  document.addEventListener("click", (e) => {
    if (e.target.closest(".label-info")) return;
    document.querySelectorAll(".label-info.is-open").forEach((el) => {
      el.classList.remove("is-open");
    });
  });
}

document.addEventListener("DOMContentLoaded", () => {
  initRegisterSuccessModal();
  initFileUploads();
  initMultiFields();
  initLabelInfoTips();
  initStepNavigation();

  const usernameInput = document.getElementById("username");
  if (usernameInput) {
    usernameInput.addEventListener("input", () => {
      const start = usernameInput.selectionStart;
      const end = usernameInput.selectionEnd;
      const next = sanitizeUsername(usernameInput.value);
      if (usernameInput.value !== next) {
        usernameInput.value = next;
        const caret = Math.min(next.length, start ?? next.length);
        usernameInput.setSelectionRange(caret, Math.min(next.length, end ?? caret));
      }
    });
  }

  const form = document.getElementById("registerForm");
  if (!form) return;

  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    if (currentStep !== STEP_LABELS.length - 1) {
      if (!(await validateStep(currentStep))) return;
      showStep(currentStep + 1);
      return;
    }

    if (!(await validateStep(3))) return;

    const orgName = readValue("orgName");
    const email = readValue("email").toLowerCase();
    const username = sanitizeUsername(readValue("username"));
    const password = document.getElementById("password")?.value || "";
    const submitBtn = document.getElementById("regSubmitBtn");

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Creating account…";
    }

    try {
      const logoFile = document.getElementById("orgLogo")?.files?.[0];
      if (!logoFile) {
        showFieldError("orgLogo", "Upload the organization logo.");
        showStep(0);
        return;
      }

      // Final gate: never create Auth/Firestore records for an email already in use.
      if (await isSignInEmailTaken(email)) {
        showEmailAlreadyRegisteredError();
        return;
      }

      const userCredential = await createUserWithEmailAndPassword(
        auth,
        email,
        password
      );
      const user = userCredential.user;

      await updateProfile(user, { displayName: orgName });

      if (submitBtn) submitBtn.textContent = "Saving logo…";
      const profilePictureBase64 = await fileToProfileDataUrl(logoFile);

      let logoUrl = "";
      try {
        logoUrl = await uploadImageToCloudinary(logoFile, {
          folder: ORG_CLOUDINARY.folder,
          publicId: `${user.uid}/${ORG_CLOUDINARY.avatarPublicId}`,
          tags: ["organization", "logo", "avatar", user.uid],
        });
      } catch (uploadErr) {
        console.warn("[WARN] Cloudinary logo upload failed; using embedded logo:", uploadErr);
      }

      if (submitBtn) submitBtn.textContent = "Uploading documents…";
      const logoDoc = {
        ...(fileMeta("orgLogo") || {}),
        ...(logoUrl ? { url: logoUrl } : {}),
        ...(profilePictureBase64 ? { base64: profilePictureBase64 } : {}),
      };
      const [
        govIdFront,
        govIdBack,
        authorization,
        registration,
        addressProof,
        typeSpecific,
      ] = await Promise.all([
        buildDocumentRecord("repGovIdFront", {
          uid: user.uid,
          publicId: "gov-id-front",
        }),
        buildDocumentRecord("repGovIdBack", {
          uid: user.uid,
          publicId: "gov-id-back",
        }),
        buildDocumentRecord("repAuthorization", {
          uid: user.uid,
          publicId: "authorization",
        }),
        buildDocumentRecord("docRegistration", {
          uid: user.uid,
          publicId: "registration",
        }),
        buildDocumentRecord("docAddress", {
          uid: user.uid,
          publicId: "address-proof",
        }),
        buildDocumentRecords("docTypeSpecific", {
          uid: user.uid,
          publicId: "type-specific",
        }),
      ]);

      // Keep a single-object fallback for older admin viewers; store full list too.
      const typeSpecificList = Array.isArray(typeSpecific) ? typeSpecific : [];
      const typeSpecificPrimary = typeSpecificList[0] || null;

      if (submitBtn) submitBtn.textContent = "Saving organization…";
      await setDoc(doc(db, "organizations", user.uid), {
        orgName,
        name: orgName,
        email,
        username,
        orgType: readValue("orgType"),
        orgDescription: readValue("orgDescription"),
        yearEstablished: readValue("yearEstablished"),
        orgWebsite: readValue("orgWebsite"),
        orgWebsites: readMultiValues("orgWebsite"),
        orgEmail: readValue("orgEmail"),
        orgEmails: readMultiValues("orgEmail"),
        orgContactNumber: readValue("orgContactNumber"),
        orgContactNumbers: readMultiValues("orgContactNumber"),
        completeAddress: readValue("completeAddress"),
        orgScope: readValue("orgScope"),
        profilePictureURL: logoUrl || "",
        profilePictureBase64,
        representative: (() => {
          const firstName = readValue("repFirstName");
          const lastName = readValue("repLastName");
          return {
            firstName,
            lastName,
            fullName: [firstName, lastName].filter(Boolean).join(" "),
            position: readValue("repPosition"),
            email: readValue("repEmail"),
            contactNumber: readValue("repContactNumber"),
            govIdType: readValue("repGovIdType"),
          };
        })(),
        documents: {
          logo: logoDoc,
          govIdFront,
          govIdBack,
          authorization,
          registration,
          addressProof,
          typeSpecific: typeSpecificPrimary,
          typeSpecificFiles: typeSpecificList,
        },
        acceptedTerms: true,
        verified: false,
        verificationStatus: ORG_VERIFICATION_STATUS.PENDING,
        createdAt: new Date().toISOString(),
      });

      try {
        await reserveOrgRegistry(user.uid, { username, email });
      } catch (registryErr) {
        console.warn("[WARN] Could not reserve org registry handles:", registryErr);
      }

      await signOut(auth);

      openRegisterSuccessModal(orgName);
    } catch (error) {
      console.error("[ERROR] Registration failed:", error);
      const code = String(error?.code || "");
      if (
        code === "auth/email-already-in-use" ||
        /email-already-in-use|EMAIL_EXISTS/i.test(String(error?.message || ""))
      ) {
        showEmailAlreadyRegisteredError();
      } else if (code === "auth/invalid-email") {
        showStep(3);
        showFieldError("email", "Enter a valid sign-in email address.");
      } else if (code === "auth/weak-password") {
        showStep(3);
        showFieldError("password", "Password must be at least 6 characters.");
      } else {
        await orgAlert("Error: " + (error.message || String(error)), {
          title: "Registration failed",
        });
      }
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Create account";
      }
    }
  });
});
