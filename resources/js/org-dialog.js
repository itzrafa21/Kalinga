/**
 * Shared organization dialogs (alert / confirm / prompt) as in-app modals.
 * Imported by organization-sidebar.js so most org pages get markup ready.
 */

const STYLE_ID = "org-dialog-styles";
const ROOT_ID = "orgDialogModal";

let activeResolver = null;
let escapeHandler = null;

function ensureMarkup() {
    if (!document.getElementById(STYLE_ID)) {
        const style = document.createElement("style");
        style.id = STYLE_ID;
        style.textContent = `
.org-dialog-overlay {
  position: fixed; inset: 0; background: rgba(15, 36, 25, 0.55);
  display: none; align-items: center; justify-content: center;
  z-index: 2300; padding: 1rem;
}
.org-dialog-overlay.is-open { display: flex; }
.org-dialog-overlay[hidden] { display: none !important; }
.org-dialog {
  background: #fff; border-radius: 16px; max-width: 440px; width: 100%;
  padding: 1.5rem; box-shadow: 0 20px 50px rgba(0,0,0,0.2);
}
.org-dialog h2 {
  margin: 0 0 0.5rem; font-size: 1.2rem; color: #14532d; font-weight: 700;
}
.org-dialog-message {
  margin: 0 0 1rem; font-size: 0.92rem; color: #64748b; line-height: 1.5;
  white-space: pre-wrap; word-break: break-word;
}
.org-dialog-input {
  width: 100%; min-height: 88px; padding: 0.65rem 0.75rem; margin: 0 0 0.35rem;
  border: 1px solid #e2e8f0; border-radius: 10px; font: inherit; font-size: 0.9rem;
  resize: vertical; box-sizing: border-box;
}
.org-dialog-input:focus {
  outline: none; border-color: #386b57; box-shadow: 0 0 0 3px rgba(56,107,87,0.2);
}
.org-dialog-input[hidden] { display: none !important; }
.org-dialog-error {
  min-height: 1.1rem; margin: 0 0 0.75rem; font-size: 0.82rem; color: #b91c1c;
}
.org-dialog-actions {
  display: flex; gap: 0.65rem; justify-content: flex-end; flex-wrap: wrap;
}
.org-dialog-actions button {
  border: none; border-radius: 10px; padding: 0.55rem 1rem;
  font-size: 0.88rem; font-weight: 600; cursor: pointer; font-family: inherit;
}
.org-dialog-cancel { background: #f1f5f9; color: #334155; }
.org-dialog-cancel:hover { background: #e2e8f0; }
.org-dialog-cancel[hidden] { display: none !important; }
.org-dialog-ok { background: #386b57; color: #fff; }
.org-dialog-ok:hover { background: #2f5848; }
.org-dialog-ok.is-danger { background: #ef4444; }
.org-dialog-ok.is-danger:hover { background: #dc2626; }
`;
        document.head.appendChild(style);
    }

    let root = document.getElementById(ROOT_ID);
    if (!root) {
        root = document.createElement("div");
        root.id = ROOT_ID;
        root.className = "org-dialog-overlay";
        root.hidden = true;
        root.setAttribute("aria-modal", "true");
        root.setAttribute("role", "dialog");
        root.setAttribute("aria-labelledby", "orgDialogTitle");
        root.innerHTML = `
  <div class="org-dialog" role="document">
    <h2 id="orgDialogTitle">Notice</h2>
    <p class="org-dialog-message" id="orgDialogMessage"></p>
    <textarea id="orgDialogInput" class="org-dialog-input" hidden rows="3"></textarea>
    <p class="org-dialog-error" id="orgDialogError" role="alert"></p>
    <div class="org-dialog-actions">
      <button type="button" class="org-dialog-cancel" id="orgDialogCancelBtn">Cancel</button>
      <button type="button" class="org-dialog-ok" id="orgDialogOkBtn">OK</button>
    </div>
  </div>`;
        document.body.appendChild(root);

        root.addEventListener("click", (event) => {
            if (event.target === root) settle(false, null);
        });
        document.getElementById("orgDialogCancelBtn")?.addEventListener("click", () => {
            settle(false, null);
        });
        document.getElementById("orgDialogOkBtn")?.addEventListener("click", () => {
            const mode = root.dataset.mode || "alert";
            if (mode === "prompt") {
                const required = root.dataset.required === "1";
                const input = document.getElementById("orgDialogInput");
                const err = document.getElementById("orgDialogError");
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
    if (activeResolver) settle(false, null);

    root.dataset.mode = mode;
    root.dataset.required = required ? "1" : "0";

    const titleEl = document.getElementById("orgDialogTitle");
    const messageEl = document.getElementById("orgDialogMessage");
    const inputEl = document.getElementById("orgDialogInput");
    const errEl = document.getElementById("orgDialogError");
    const cancelBtn = document.getElementById("orgDialogCancelBtn");
    const okBtn = document.getElementById("orgDialogOkBtn");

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

export async function orgAlert(message, options = {}) {
    await openDialog({
        mode: "alert",
        title: options.title || "Notice",
        message: String(message || ""),
        confirmLabel: options.confirmLabel || "OK",
        danger: Boolean(options.danger),
    });
}

export async function orgConfirm(message, options = {}) {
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

export async function orgPrompt(message, options = {}) {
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
