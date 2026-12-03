/**
 * Shared admin dialogs (alert / confirm / prompt) as in-app modals.
 * Imported by admin-theme.js so most admin pages get it automatically.
 */

const STYLE_ID = "admin-dialog-styles";
const ROOT_ID = "adminDialogModal";

let activeResolver = null;
let escapeHandler = null;

function ensureMarkup() {
    if (!document.getElementById(STYLE_ID)) {
        const style = document.createElement("style");
        style.id = STYLE_ID;
        style.textContent = `
.admin-dialog-overlay {
  position: fixed; inset: 0; background: rgba(15, 36, 25, 0.55);
  display: none; align-items: center; justify-content: center;
  z-index: 2300; padding: 1rem;
}
.admin-dialog-overlay.is-open { display: flex; }
.admin-dialog-overlay[hidden] { display: none !important; }
.admin-dialog {
  background: #fff; border-radius: 16px; max-width: 440px; width: 100%;
  padding: 1.5rem; box-shadow: 0 20px 50px rgba(0,0,0,0.2);
}
.admin-dialog h2 {
  margin: 0 0 0.5rem; font-size: 1.2rem; color: #0f2419; font-weight: 700;
}
.admin-dialog-message {
  margin: 0 0 1rem; font-size: 0.92rem; color: #64748b; line-height: 1.5;
  white-space: pre-wrap; word-break: break-word;
}
.admin-dialog-input {
  width: 100%; min-height: 88px; padding: 0.65rem 0.75rem; margin: 0 0 0.35rem;
  border: 1px solid #e2e8f0; border-radius: 10px; font: inherit; font-size: 0.9rem;
  resize: vertical; box-sizing: border-box;
}
.admin-dialog-input:focus {
  outline: none; border-color: #16a34a; box-shadow: 0 0 0 3px rgba(22,163,74,0.2);
}
.admin-dialog-input[hidden] { display: none !important; }
.admin-dialog-error {
  min-height: 1.1rem; margin: 0 0 0.75rem; font-size: 0.82rem; color: #b91c1c;
}
.admin-dialog-actions {
  display: flex; gap: 0.65rem; justify-content: flex-end; flex-wrap: wrap;
}
.admin-dialog-actions button {
  border: none; border-radius: 10px; padding: 0.55rem 1rem;
  font-size: 0.88rem; font-weight: 600; cursor: pointer; font-family: inherit;
}
.admin-dialog-cancel { background: #f1f5f9; color: #334155; }
.admin-dialog-cancel:hover { background: #e2e8f0; }
.admin-dialog-cancel[hidden] { display: none !important; }
.admin-dialog-ok { background: #16a34a; color: #fff; }
.admin-dialog-ok:hover { background: #15803d; }
.admin-dialog-ok.is-danger { background: #ef4444; }
.admin-dialog-ok.is-danger:hover { background: #dc2626; }
`;
        document.head.appendChild(style);
    }

    let root = document.getElementById(ROOT_ID);
    if (!root) {
        root = document.createElement("div");
        root.id = ROOT_ID;
        root.className = "admin-dialog-overlay";
        root.hidden = true;
        root.setAttribute("aria-modal", "true");
        root.setAttribute("role", "dialog");
        root.setAttribute("aria-labelledby", "adminDialogTitle");
        root.innerHTML = `
  <div class="admin-dialog" role="document">
    <h2 id="adminDialogTitle">Notice</h2>
    <p class="admin-dialog-message" id="adminDialogMessage"></p>
    <textarea id="adminDialogInput" class="admin-dialog-input" hidden rows="3"></textarea>
    <p class="admin-dialog-error" id="adminDialogError" role="alert"></p>
    <div class="admin-dialog-actions">
      <button type="button" class="admin-dialog-cancel" id="adminDialogCancelBtn">Cancel</button>
      <button type="button" class="admin-dialog-ok" id="adminDialogOkBtn">OK</button>
    </div>
  </div>`;
        document.body.appendChild(root);

        root.addEventListener("click", (event) => {
            if (event.target === root) {
                settle(false, null);
            }
        });
        document.getElementById("adminDialogCancelBtn")?.addEventListener("click", () => {
            settle(false, null);
        });
        document.getElementById("adminDialogOkBtn")?.addEventListener("click", () => {
            const mode = root.dataset.mode || "alert";
            if (mode === "prompt") {
                const required = root.dataset.required === "1";
                const input = document.getElementById("adminDialogInput");
                const err = document.getElementById("adminDialogError");
                const value = String(input?.value || "");
                if (required && !value.trim()) {
                    if (err) err.textContent = "This field is required.";
                    input?.focus();
                    return;
                }
                if (err) err.textContent = "";
                settle(true, value);
                return;
            }
            settle(true, true);
        });
    }
    return root;
}

function settle(ok, value) {
    const root = document.getElementById(ROOT_ID);
    if (!root) return;
    root.setAttribute("hidden", "");
    root.classList.remove("is-open");
    if (escapeHandler) {
        document.removeEventListener("keydown", escapeHandler);
        escapeHandler = null;
    }
    const resolver = activeResolver;
    activeResolver = null;
    if (resolver) resolver({ ok, value });
}

function openDialog({
    mode = "alert",
    title = "Notice",
    message = "",
    confirmLabel = "OK",
    cancelLabel = "Cancel",
    danger = false,
    defaultValue = "",
    required = false,
    placeholder = "",
} = {}) {
    const root = ensureMarkup();
    if (activeResolver) {
        settle(false, null);
    }

    root.dataset.mode = mode;
    root.dataset.required = required ? "1" : "0";

    const titleEl = document.getElementById("adminDialogTitle");
    const messageEl = document.getElementById("adminDialogMessage");
    const inputEl = document.getElementById("adminDialogInput");
    const errEl = document.getElementById("adminDialogError");
    const cancelBtn = document.getElementById("adminDialogCancelBtn");
    const okBtn = document.getElementById("adminDialogOkBtn");

    if (titleEl) titleEl.textContent = title;
    if (messageEl) messageEl.textContent = message;
    if (errEl) errEl.textContent = "";
    if (okBtn) {
        okBtn.textContent = confirmLabel;
        okBtn.classList.toggle("is-danger", Boolean(danger));
    }
    if (cancelBtn) {
        cancelBtn.textContent = cancelLabel;
        cancelBtn.hidden = mode === "alert";
    }
    if (inputEl) {
        const showInput = mode === "prompt";
        inputEl.hidden = !showInput;
        inputEl.value = showInput ? String(defaultValue || "") : "";
        inputEl.placeholder = placeholder || "";
    }

    root.removeAttribute("hidden");
    root.classList.add("is-open");

    escapeHandler = (event) => {
        if (event.key === "Escape" && root.classList.contains("is-open")) {
            settle(false, null);
        }
    };
    document.addEventListener("keydown", escapeHandler);

    requestAnimationFrame(() => {
        if (mode === "prompt") inputEl?.focus();
        else okBtn?.focus();
    });

    return new Promise((resolve) => {
        activeResolver = resolve;
    });
}

/** Alert-style modal. Resolves when OK is pressed. */
export async function adminAlert(message, options = {}) {
    await openDialog({
        mode: "alert",
        title: options.title || "Notice",
        message: String(message || ""),
        confirmLabel: options.confirmLabel || "OK",
        danger: Boolean(options.danger),
    });
}

/** Confirm-style modal. Resolves true/false. */
export async function adminConfirm(message, options = {}) {
    const result = await openDialog({
        mode: "confirm",
        title: options.title || "Confirm",
        message: String(message || ""),
        confirmLabel: options.confirmLabel || "Confirm",
        cancelLabel: options.cancelLabel || "Cancel",
        danger: Boolean(options.danger),
    });
    return Boolean(result.ok);
}

/** Prompt-style modal. Resolves string or null if cancelled. */
export async function adminPrompt(message, options = {}) {
    const result = await openDialog({
        mode: "prompt",
        title: options.title || "Input required",
        message: String(message || ""),
        confirmLabel: options.confirmLabel || "Continue",
        cancelLabel: options.cancelLabel || "Cancel",
        defaultValue: options.defaultValue || "",
        placeholder: options.placeholder || "",
        required: Boolean(options.required),
        danger: Boolean(options.danger),
    });
    if (!result.ok) return null;
    return String(result.value ?? "");
}

// Eagerly prepare markup once DOM is ready (optional).
if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
        try {
            ensureMarkup();
        } catch {
            /* ignore */
        }
    });
} else {
    try {
        ensureMarkup();
    } catch {
        /* ignore */
    }
}
