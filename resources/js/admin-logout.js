import { auth } from "./firebase.js";
import { signOut } from "firebase/auth";
import { invalidateAdminCache } from "./admin-data-cache.js";

function openAdminLogoutModal() {
    const overlay = document.getElementById("adminLogoutModal");
    if (!overlay) return;
    overlay.removeAttribute("hidden");
    overlay.classList.add("is-open");
    document.getElementById("adminLogoutConfirmBtn")?.focus();
}

function closeAdminLogoutModal() {
    const overlay = document.getElementById("adminLogoutModal");
    if (!overlay) return;
    overlay.setAttribute("hidden", "");
    overlay.classList.remove("is-open");
}

async function confirmAdminLogout() {
    const confirmBtn = document.getElementById("adminLogoutConfirmBtn");
    if (confirmBtn) confirmBtn.disabled = true;
    try {
        await signOut(auth);
    } catch (error) {
        console.error("Error signing out:", error);
    }
    try {
        invalidateAdminCache();
    } catch {
        /* ignore */
    }
    try {
        localStorage.removeItem("adminUser");
    } catch {
        /* ignore */
    }
    window.location.href = "/admin/login";
}

function wireAdminLogout() {
    const logoutBtn = document.getElementById("adminLogoutBtn");
    if (logoutBtn && logoutBtn.dataset.logoutWired !== "1") {
        logoutBtn.dataset.logoutWired = "1";
        logoutBtn.addEventListener("click", (event) => {
            event.preventDefault();
            openAdminLogoutModal();
        });
    }

    const overlay = document.getElementById("adminLogoutModal");
    if (!overlay || overlay.dataset.logoutModalWired === "1") return;
    overlay.dataset.logoutModalWired = "1";

    document
        .getElementById("adminLogoutCancelBtn")
        ?.addEventListener("click", closeAdminLogoutModal);
    document
        .getElementById("adminLogoutConfirmBtn")
        ?.addEventListener("click", () => {
            void confirmAdminLogout();
        });
    overlay.addEventListener("click", (event) => {
        if (event.target === overlay) closeAdminLogoutModal();
    });
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && overlay.classList.contains("is-open")) {
            closeAdminLogoutModal();
        }
    });
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", wireAdminLogout);
} else {
    wireAdminLogout();
}

export { openAdminLogoutModal, closeAdminLogoutModal, confirmAdminLogout };
