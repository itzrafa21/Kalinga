import { auth, db } from "./firebase.js";
import {
    browserLocalPersistence,
    sendPasswordResetEmail,
    setPersistence,
    signInWithEmailAndPassword,
    signOut,
} from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import {
    fetchOrgVerification,
    getVerificationBlockMessageForData,
    invalidateOrgProfileCache,
} from "./org-verification.js";
import {
    accessRightsForRole,
    findTeamMembership,
    lookupTeamUsername,
    normalizeAccessRights,
} from "./org-team.js";
import { writeCachedOrgSession } from "./org-session.js";

function orgEmailRegistryId(email) {
    const clean = String(email || "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9._@+-]+/g, "_");
    return `email_${clean}`.slice(0, 700);
}

async function lookupOrgAuthEmail(signInEmail) {
    const typed = String(signInEmail || "").trim().toLowerCase();
    if (!typed.includes("@")) return "";
    try {
        const snap = await getDoc(doc(db, "org_registry", orgEmailRegistryId(typed)));
        if (!snap.exists()) return "";
        return String(snap.data()?.authEmail || "").trim().toLowerCase();
    } catch (err) {
        console.warn("[WARN] org sign-in email lookup failed:", err);
        return "";
    }
}

async function signInWithOrgEmail(signInEmail, password) {
    try {
        return await signInWithEmailAndPassword(auth, signInEmail, password);
    } catch (error) {
        const code = error?.code || "";
        const canRetry =
            code === "auth/user-not-found" ||
            code === "auth/invalid-credential" ||
            code === "auth/wrong-password";
        if (!canRetry) throw error;
        const authEmail = await lookupOrgAuthEmail(signInEmail);
        if (!authEmail || authEmail === String(signInEmail || "").trim().toLowerCase()) {
            throw error;
        }
        return await signInWithEmailAndPassword(auth, authEmail, password);
    }
}

function getLoginErrorMessage(error) {
    const code = error?.code || "";

    switch (code) {
        case "auth/invalid-credential":
        case "auth/wrong-password":
            return "Invalid password. Contact the administrator.";
        case "auth/user-not-found":
        case "auth/invalid-email":
            return "The email or password you entered is incorrect. Please check your credentials and try again.";
        case "auth/too-many-requests":
            return "Too many failed login attempts. Please wait a moment and try again.";
        case "auth/user-disabled":
            return "This account has been disabled. Please contact support.";
        default:
            return "Unable to sign in right now. Please try again.";
    }
}

function openLoginErrorModal(message, title = "Login failed") {
    const overlay = document.getElementById("loginErrorModal");
    const messageEl = document.getElementById("loginErrorMessage");
    const titleEl = document.getElementById("loginErrorTitle");
    if (!overlay) return;

    if (titleEl && title) {
        titleEl.textContent = title;
    }
    if (messageEl && message) {
        messageEl.textContent = message;
    }

    overlay.removeAttribute("hidden");
    overlay.classList.add("is-open");
    document.getElementById("loginErrorOk")?.focus();
}

function closeLoginErrorModal() {
    const overlay = document.getElementById("loginErrorModal");
    if (!overlay) return;
    overlay.classList.remove("is-open");
    overlay.setAttribute("hidden", "");
}

function initLoginErrorModal() {
    const overlay = document.getElementById("loginErrorModal");
    const okBtn = document.getElementById("loginErrorOk");
    if (!overlay || !okBtn) return;

    okBtn.addEventListener("click", () => {
        closeLoginErrorModal();
        document.getElementById("password")?.focus();
    });

    overlay.addEventListener("click", (e) => {
        if (e.target === overlay) {
            closeLoginErrorModal();
        }
    });

    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && overlay.classList.contains("is-open")) {
            closeLoginErrorModal();
        }
    });
}

function initPasswordToggle() {
    const input = document.getElementById("password");
    const toggle = document.getElementById("passwordToggle");
    if (!input || !toggle) return;

    toggle.addEventListener("click", () => {
        const showing = input.type === "text";
        input.type = showing ? "password" : "text";
        toggle.classList.toggle("is-visible", !showing);
        toggle.setAttribute("aria-pressed", showing ? "false" : "true");
        toggle.setAttribute("aria-label", showing ? "Show password" : "Hide password");
        input.focus();
    });
}

function initForgotPassword() {
    const link = document.getElementById("forgotPasswordLink");
    if (!link) return;

    link.addEventListener("click", async (e) => {
        e.preventDefault();
        const email = document.getElementById("email")?.value.trim() || "";
        if (!email) {
            openLoginErrorModal(
                "Enter your organization email first, then tap Forgot password again.",
                "Reset password"
            );
            document.getElementById("email")?.focus();
            return;
        }

        try {
            const authEmail = email.includes("@")
                ? await lookupOrgAuthEmail(email)
                : "";
            await sendPasswordResetEmail(auth, authEmail || email);
            openLoginErrorModal(
                "If that email is registered, a password reset link is on the way. Check your inbox.",
                "Check your email"
            );
        } catch (error) {
            console.error(error);
            if (error?.code === "auth/invalid-email") {
                openLoginErrorModal("Please enter a valid email address.", "Reset password");
            } else if (error?.code === "auth/user-not-found") {
                openLoginErrorModal(
                    "If that email is registered, a password reset link is on the way. Check your inbox.",
                    "Check your email"
                );
            } else {
                openLoginErrorModal(
                    "Could not send a reset email right now. Please try again.",
                    "Reset password"
                );
            }
        }
    });
}

document.addEventListener("DOMContentLoaded", () => {
    initLoginErrorModal();
    initPasswordToggle();
    initForgotPassword();

    const blocked = sessionStorage.getItem("orgLoginBlockReason");
    if (blocked) {
        sessionStorage.removeItem("orgLoginBlockReason");
        openLoginErrorModal(blocked, "Sign-in not available");
    }

    const form = document.getElementById("orgLoginForm");
    if (!form) {
        console.error("[ERROR] Login form not found!");
        return;
    }

    form.addEventListener("submit", async (e) => {
        e.preventDefault();

        const loginId = document.getElementById("email").value.trim();
        const password = document.getElementById("password").value;
        const submitBtn = form.querySelector('button[type="submit"]');

        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.textContent = "Signing in…";
        }

        try {
            await setPersistence(auth, browserLocalPersistence);

            let email = loginId;
            let teamIndex = null;
            if (loginId && !loginId.includes("@")) {
                teamIndex = await lookupTeamUsername(loginId);
                if (!teamIndex?.email) {
                    openLoginErrorModal(
                        "No organization user was found with that username.",
                        "Login failed"
                    );
                    return;
                }
                if (teamIndex.status === "disabled") {
                    openLoginErrorModal(
                        "Your organization access has been disabled. Contact the account owner.",
                        "Access disabled"
                    );
                    return;
                }
                email = teamIndex.email;
            }

            const userCredential = await signInWithOrgEmail(email, password);
            const user = userCredential.user;

            if (teamIndex?.orgId) {
                if (teamIndex.status === "disabled") {
                    await signOut(auth);
                    openLoginErrorModal(
                        "Your organization access has been disabled. Contact the account owner.",
                        "Access disabled"
                    );
                    return;
                }
                // Always read live status — cached "pending" blocked logins after approval.
                invalidateOrgProfileCache(teamIndex.orgId);
                const orgCheck = await fetchOrgVerification(teamIndex.orgId, {
                    force: true,
                });
                if (!orgCheck.ok) {
                    await signOut(auth);
                    openLoginErrorModal(
                        getVerificationBlockMessageForData(
                            orgCheck.data,
                            orgCheck.reason
                        ),
                        "Approval required"
                    );
                    return;
                }
            } else {
                invalidateOrgProfileCache(user.uid);
                const check = await fetchOrgVerification(user.uid, {
                    force: true,
                });
                if (!check.ok) {
                    await signOut(auth);
                    openLoginErrorModal(
                        getVerificationBlockMessageForData(check.data, check.reason),
                        "Approval required"
                    );
                    return;
                }
            }

            if (teamIndex?.orgId) {
                const hasSavedRights =
                    teamIndex.accessRights &&
                    typeof teamIndex.accessRights === "object" &&
                    Object.keys(teamIndex.accessRights).length > 0;
                writeCachedOrgSession({
                    authUid: user.uid,
                    orgId: teamIndex.orgId,
                    isOwner: false,
                    status: teamIndex.status || "active",
                    member: {
                        role: teamIndex.role || "staff",
                        name: teamIndex.name || "",
                    },
                    accessRights: hasSavedRights
                        ? normalizeAccessRights(teamIndex.accessRights)
                        : accessRightsForRole(teamIndex.role || "staff"),
                });
            } else {
                // Owner login — or resolve as team if email is a team account.
                const emailLower = String(user.email || "").toLowerCase();
                if (emailLower.endsWith("@team.kalinga.app")) {
                    const membership = await findTeamMembership(user);
                    if (membership?.orgId) {
                        const member = membership.member || {};
                        const hasSavedRights =
                            member.accessRights &&
                            typeof member.accessRights === "object" &&
                            Object.keys(member.accessRights).length > 0;
                        writeCachedOrgSession({
                            authUid: user.uid,
                            orgId: membership.orgId,
                            isOwner: false,
                            status: member.status || "active",
                            member: {
                                role: member.role || "staff",
                                name: member.name || "",
                            },
                            accessRights: hasSavedRights
                                ? normalizeAccessRights(member.accessRights)
                                : accessRightsForRole(member.role || "staff"),
                        });
                    } else {
                        writeCachedOrgSession({
                            authUid: user.uid,
                            orgId: user.uid,
                            isOwner: true,
                            status: "active",
                            member: null,
                            accessRights: null,
                        });
                    }
                } else {
                    writeCachedOrgSession({
                        authUid: user.uid,
                        orgId: user.uid,
                        isOwner: true,
                        status: "active",
                        member: null,
                        accessRights: null,
                    });
                }
            }

            console.log("[SUCCESS] Logged in:", user.email);
            let nextPath = "/organization/dashboard";
            try {
                const saved = sessionStorage.getItem("kalinga-donate-return");
                if (saved && saved.startsWith("/donate/")) {
                    nextPath = saved;
                    sessionStorage.removeItem("kalinga-donate-return");
                }
            } catch (e) {}
            window.location.href = nextPath;
        } catch (error) {
            console.error("[ERROR] Login failed:", error.message);
            openLoginErrorModal(getLoginErrorMessage(error));
        } finally {
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.textContent = "Log in";
            }
        }
    });
});
