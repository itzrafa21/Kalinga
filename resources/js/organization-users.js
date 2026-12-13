import { auth, db } from "./firebase.js";
import { onAuthStateChanged } from "firebase/auth";
import {
    addDoc,
    collection,
    doc,
    getDoc,
    serverTimestamp,
} from "firebase/firestore";
import { assertOrgVerified } from "./org-verification.js";
import {
    ACCESS_MODULES,
    accessRightsForRole,
    countModulePermissions,
    createOrgTeamMember,
    findTeamMembership,
    listOrgTeam,
    normalizeAccessRights,
    roleLabel,
    sanitizeUsername,
    setOrgTeamMemberStatus,
    updateOrgTeamAccessRights,
} from "./org-team.js";
import { clearOrgSessionCache } from "./org-session.js";
import { invalidateOrgCache, ORG_CACHE_KEYS, readOrgCache, writeOrgCache } from "./org-data-cache.js";
import { orgConfirm } from "./org-dialog.js";

let orgId = null;
let actorName = "Organization";
let members = [];
let accessMemberId = null;

function escapeHtml(value) {
    return String(value || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function showToast(message) {
    const stack = document.getElementById("usersToastStack");
    if (!stack || !message) return;
    const el = document.createElement("div");
    el.className = "users-toast";
    el.textContent = message;
    stack.appendChild(el);
    requestAnimationFrame(() => el.classList.add("is-visible"));
    setTimeout(() => {
        el.classList.remove("is-visible");
        setTimeout(() => el.remove(), 200);
    }, 2800);
}

function setFormError(message) {
    const el = document.getElementById("addUserError");
    if (el) el.textContent = message || "";
}

function setAccessError(message) {
    const el = document.getElementById("accessRightsError");
    if (el) el.textContent = message || "";
}

function openAddModal() {
    const overlay = document.getElementById("addUserModal");
    if (!overlay) return;
    setFormError("");
    document.getElementById("addUserForm")?.reset();
    const password = document.getElementById("userPassword");
    const passwordToggle = document.getElementById("userPasswordToggle");
    if (password) password.type = "password";
    if (passwordToggle) {
        passwordToggle.setAttribute("aria-pressed", "false");
        passwordToggle.setAttribute("aria-label", "Show password");
        passwordToggle.querySelector("i")?.classList.add("bi-eye");
        passwordToggle.querySelector("i")?.classList.remove("bi-eye-slash");
    }
    overlay.removeAttribute("hidden");
    overlay.classList.add("is-open");
    document.getElementById("userFirstName")?.focus();
}

function closeAddModal() {
    const overlay = document.getElementById("addUserModal");
    if (!overlay) return;
    overlay.classList.remove("is-open");
    overlay.setAttribute("hidden", "");
}

function localLogsKey() {
    return orgId ? `kalinga-org-user-logs:${orgId}` : "";
}

function readLocalUserLogs() {
    const key = localLogsKey();
    if (!key) return [];
    try {
        const parsed = JSON.parse(localStorage.getItem(key) || "[]");
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function appendLocalUserLog(entry) {
    const key = localLogsKey();
    if (!key) return;
    try {
        const list = readLocalUserLogs();
        list.unshift(entry);
        localStorage.setItem(key, JSON.stringify(list.slice(0, 100)));
    } catch {
        /* ignore */
    }
}

function personLabel(member, fallback = "a user") {
    return String(member?.name || member?.username || fallback).trim() || fallback;
}

async function recordUserLog(actionText) {
    if (!orgId) return;
    const nowIso = new Date().toISOString();
    const user = String(actorName || "Organization").trim() || "Organization";
    const action = String(actionText || "").trim();
    if (!action) return;

    appendLocalUserLog({ user, action, createdAt: nowIso, actorUid: orgId });
    try {
        await addDoc(collection(db, "organizations", orgId, "user_logs"), {
            user,
            actorUid: orgId,
            action,
            createdAt: serverTimestamp(),
        });
    } catch (err) {
        console.warn("[WARN] Could not save user log to Firestore:", err);
    }
}

function renderAccessModules(rights) {
    const grid = document.getElementById("accessModulesGrid");
    if (!grid) return;
    const normalized = normalizeAccessRights(rights);

    grid.innerHTML = ACCESS_MODULES.map((mod) => {
        const { enabled, total } = countModulePermissions(normalized, mod.id);
        const checks = mod.permissions
            .map(
                (perm) => `
                  <label class="access-check">
                    <input
                      type="checkbox"
                      data-access-module="${escapeHtml(mod.id)}"
                      data-access-perm="${escapeHtml(perm.id)}"
                      ${normalized[mod.id][perm.id] ? "checked" : ""}
                    >
                    <span>${escapeHtml(perm.label)}</span>
                  </label> 
                `
            )
            .join("");

        return `
          <section class="access-module-card" data-module-card="${escapeHtml(mod.id)}">
            <div class="access-module-head">
              <div class="access-module-title">
                <span class="access-module-icon" aria-hidden="true"><i class="bi ${escapeHtml(mod.icon)}"></i></span>
                <strong>${escapeHtml(mod.label)}</strong>
              </div>
              <span class="access-count" data-access-count="${escapeHtml(mod.id)}">${enabled} / ${total} permissions</span>
            </div>
            <div class="access-module-body">${checks}</div>
          </section>
        `;
    }).join("");
}

function readAccessRightsFromForm() {
    const rights = normalizeAccessRights({});
    ACCESS_MODULES.forEach((mod) => {
        mod.permissions.forEach((perm) => {
            const input = document.querySelector(
                `[data-access-module="${mod.id}"][data-access-perm="${perm.id}"]`
            );
            rights[mod.id][perm.id] = Boolean(input?.checked);
        });
    });
    return rights;
}

function refreshAccessCounts() {
    const rights = readAccessRightsFromForm();
    ACCESS_MODULES.forEach((mod) => {
        const badge = document.querySelector(`[data-access-count="${mod.id}"]`);
        if (!badge) return;
        const { enabled, total } = countModulePermissions(rights, mod.id);
        badge.textContent = `${enabled} / ${total} permissions`;
    });
}

function openAccessRightsModal(member) {
    const overlay = document.getElementById("accessRightsModal");
    if (!overlay || !member) return;

    accessMemberId = member.id;
    setAccessError("");

    const nameEl = document.getElementById("accessProfileName");
    const descEl = document.getElementById("accessProfileDesc");
    if (nameEl) nameEl.value = member.name || member.username || "";
    if (descEl) {
        descEl.value = `${roleLabel(member.role)} access for @${member.username || "user"}. Choose which organization pages and actions this account can use.`;
    }

    const rights =
        member.accessRights && Object.keys(member.accessRights).length
            ? normalizeAccessRights(member.accessRights)
            : accessRightsForRole(member.role   || "staff");

    renderAccessModules(rights);
    overlay.removeAttribute("hidden");
    overlay.classList.add("is-open");
}

function closeAccessRightsModal() {
    const overlay = document.getElementById("accessRightsModal");
    if (!overlay) return;
    overlay.classList.remove("is-open");
    overlay.setAttribute("hidden", "");
    accessMemberId = null;
}

function updateStats() {
    const total = members.length;
    const active = members.filter((m) => m.status !== "disabled").length;
    const disabled = total - active;
    const totalEl = document.getElementById("usersTotalCount");
    const activeEl = document.getElementById("usersActiveCount");
    const disabledEl = document.getElementById("usersDisabledCount");
    if (totalEl) totalEl.textContent = String(total);
    if (activeEl) activeEl.textContent = String(active);
    if (disabledEl) disabledEl.textContent = String(disabled);
}

function renderUsers() {
    const list = document.getElementById("usersList");
    const empty = document.getElementById("usersEmpty");
    if (!list) return;

    updateStats();

    if (!members.length) {
        list.innerHTML = "";
        if (empty) empty.hidden = false;
        return;
    }

    if (empty) empty.hidden = true;
    list.innerHTML = members
        .map((member) => {
            const disabled = member.status === "disabled";
            return `
              <article class="users-card ${disabled ? "is-disabled" : ""}" data-member-id="${escapeHtml(member.id)}">
                <div class="users-card-main">
                  <div class="users-avatar" aria-hidden="true">${escapeHtml((member.name || member.username || "?").charAt(0).toUpperCase())}</div>
                  <div>
                    <h3>${escapeHtml(member.name || "Unnamed")}</h3>
                    <p>@${escapeHtml(member.username || "—")}</p>
                    ${member.emailAddress ? `<p>${escapeHtml(member.emailAddress)}</p>` : ""}
                    <div class="users-meta">
                      <span class="users-chip">${escapeHtml(roleLabel(member.role))}</span>
                      <span class="users-status ${disabled ? "is-off" : "is-on"}">${disabled ? "Disabled" : "Active"}</span>
                    </div>
                  </div>
                </div>
                <div class="users-card-actions">
                  <button
                    type="button"
                    class="btn-users btn-users-outline"
                    data-access-rights="${escapeHtml(member.id)}"
                  >
                    <i class="bi bi-shield-check"></i> Access rights
                  </button>
                  <button
                    type="button"
                    class="btn-users ${disabled ? "btn-users-primary" : "btn-users-danger"}"
                    data-toggle-status="${escapeHtml(member.id)}"
                    data-next-status="${disabled ? "active" : "disabled"}"
                  >
                    ${disabled ? "Enable access" : "Disable access"}
                  </button>
                </div>
              </article>
            `;
        })
        .join("");
}

function clearUsersCache() {
    if (orgId) invalidateOrgCache(orgId, ORG_CACHE_KEYS.USERS);
}

async function refreshUsers({ force = false } = {}) {
    if (!orgId) return;
    if (!force) {
        const cached = readOrgCache(orgId, ORG_CACHE_KEYS.USERS);
        if (Array.isArray(cached?.payload?.members)) {
            members = cached.payload.members;
            renderUsers();
            return;
        }
    }
    const loading = document.getElementById("usersLoading");
    if (loading) loading.hidden = false;
    try {
        members = await listOrgTeam(orgId);
        writeOrgCache(orgId, ORG_CACHE_KEYS.USERS, { members });
        renderUsers();
    } catch (error) {
        console.error(error);
        showToast(
            error?.code === "permission-denied"
                ? "Firestore blocked loading users. Allow reads on organizations/{orgId}/org_members."
                : error?.message || "Could not load users."
        );
    } finally {
        if (loading) loading.hidden = true;
    }
}

function wireUi() {
    document.getElementById("openAddUserBtn")?.addEventListener("click", openAddModal);
    document.getElementById("emptyAddUserBtn")?.addEventListener("click", openAddModal);
    document.getElementById("closeAddUserBtn")?.addEventListener("click", closeAddModal);
    document.getElementById("cancelAddUserBtn")?.addEventListener("click", closeAddModal);
    document.getElementById("userPasswordToggle")?.addEventListener("click", () => {
        const input = document.getElementById("userPassword");
        const toggle = document.getElementById("userPasswordToggle");
        const icon = toggle?.querySelector("i");
        if (!input || !toggle || !icon) return;
        const showing = input.type === "text";
        input.type = showing ? "password" : "text";
        icon.classList.toggle("bi-eye", showing);
        icon.classList.toggle("bi-eye-slash", !showing);
        toggle.setAttribute("aria-pressed", showing ? "false" : "true");
        toggle.setAttribute("aria-label", showing ? "Show password" : "Hide password");
        input.focus();
    });
    document.getElementById("cancelAccessRightsBtn")?.addEventListener("click", closeAccessRightsModal);

    const addOverlay = document.getElementById("addUserModal");
    const accessOverlay = document.getElementById("accessRightsModal");

    addOverlay?.addEventListener("click", (event) => {
        if (event.target === addOverlay) closeAddModal();
    });
    accessOverlay?.addEventListener("click", (event) => {
        if (event.target === accessOverlay) closeAccessRightsModal();
    });

    document.addEventListener("keydown", (event) => {
        if (event.key !== "Escape") return;
        if (accessOverlay?.classList.contains("is-open")) closeAccessRightsModal();
        else if (addOverlay?.classList.contains("is-open")) closeAddModal();
    });

    document.getElementById("accessModulesGrid")?.addEventListener("change", (event) => {
        if (event.target.matches("[data-access-module]")) {
            refreshAccessCounts();
        }
    });

    document.getElementById("saveAccessRightsBtn")?.addEventListener("click", async () => {
        if (!orgId || !accessMemberId) return;
        setAccessError("");
        const btn = document.getElementById("saveAccessRightsBtn");
        if (btn) btn.disabled = true;
        try {
            const member = members.find((item) => item.id === accessMemberId);
            const rights = readAccessRightsFromForm();
            await updateOrgTeamAccessRights(orgId, accessMemberId, rights);
            await recordUserLog(
                `Updated access rights for ${personLabel(member)}`
            );
            // Drop any cached session for that member so their next load uses fresh rights.
            if (accessMemberId) clearOrgSessionCache(accessMemberId);
            closeAccessRightsModal();
            clearUsersCache();
            await refreshUsers({ force: true });
            showToast("Access rights saved.");
        } catch (error) {
            console.error(error);
            setAccessError(
                error?.code === "permission-denied"
                    ? "Firestore blocked this save. Allow writes on organizations/{orgId}/org_members/{memberId}/access_rights."
                    : error?.message || "Could not save access rights."
            );
        } finally {
            if (btn) btn.disabled = false;
        }
    });

    const userUsernameInput = document.getElementById("userUsername");
    userUsernameInput?.addEventListener("input", () => {
        const next = sanitizeUsername(userUsernameInput.value);
        if (userUsernameInput.value !== next) userUsernameInput.value = next;
    });

    document.getElementById("addUserForm")?.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (!orgId) return;
        setFormError("");
        const submitBtn = document.getElementById("submitAddUserBtn");
        if (submitBtn) submitBtn.disabled = true;
        try {
            const role = document.getElementById("userRole")?.value || "";
            const firstName = String(
                document.getElementById("userFirstName")?.value || ""
            ).trim();
            const lastName = String(
                document.getElementById("userLastName")?.value || ""
            ).trim();
            const name = [firstName, lastName].filter(Boolean).join(" ");
            const username = sanitizeUsername(
                document.getElementById("userUsername")?.value || ""
            );
            if (userUsernameInput) userUsernameInput.value = username;
            await createOrgTeamMember(orgId, {
                firstName,
                lastName,
                name,
                emailAddress: document.getElementById("userEmail")?.value,
                username,
                password: document.getElementById("userPassword")?.value,
                role,
                createdBy: orgId,
                accessRights: accessRightsForRole(),
            });
            await recordUserLog(
                `Created user account for ${name || username || "a user"}${
                    username ? ` (@${username.trim()})` : ""
                }`
            );
            closeAddModal();
            clearUsersCache();
            await refreshUsers({ force: true });
            showToast("User added. Set access rights anytime from their card.");
        } catch (error) {
            console.error(error);
            setFormError(
                error?.code === "permission-denied"
                    ? "Firestore blocked this save. Allow writes on organizations/{orgId}/org_members."
                    : error?.message || "Could not add user."
            );
        } finally {
            if (submitBtn) submitBtn.disabled = false;
        }
    });

    document.getElementById("usersList")?.addEventListener("click", async (event) => {
        const accessBtn = event.target.closest("[data-access-rights]");
        if (accessBtn) {
            const member = members.find((item) => item.id === accessBtn.dataset.accessRights);
            if (member) openAccessRightsModal(member);
            return;
        }

        const button = event.target.closest("[data-toggle-status]");
        if (!button || !orgId) return;
        const memberId = button.dataset.toggleStatus;
        const nextStatus = button.dataset.nextStatus;
        const member = members.find((item) => item.id === memberId);
        if (!member) return;

        const action = nextStatus === "disabled" ? "disable" : "enable";
        const ok = await orgConfirm(
            `${action === "disable" ? "Disable" : "Enable"} access for ${member.name || member.username}?`,
            {
                title: action === "disable" ? "Disable access" : "Enable access",
                confirmLabel: action === "disable" ? "Disable" : "Enable",
                danger: action === "disable",
            }
        );
        if (!ok) return;

        button.disabled = true;
        try {
            await setOrgTeamMemberStatus(orgId, memberId, nextStatus);
            await recordUserLog(
                nextStatus === "disabled"
                    ? `Disabled access for ${personLabel(member)}`
                    : `Enabled access for ${personLabel(member)}`
            );
            clearUsersCache();
            await refreshUsers({ force: true });
            showToast(
                nextStatus === "disabled"
                    ? "Access disabled for that user."
                    : "Access enabled for that user."
            );
        } catch (error) {
            console.error(error);
            showToast(error?.message || "Could not update access.");
            button.disabled = false;
        }
    });
}

onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.href = "/organization/login";
        return;
    }
    if (!(await assertOrgVerified(user))) return;

    const ownOrg = await getDoc(doc(db, "organizations", user.uid));
    if (!ownOrg.exists()) {
        const membership = await findTeamMembership(user);
        if (membership?.orgId) {
            showToast("Only the organization owner can manage users.");
            window.location.href = "/organization/dashboard";
            return;
        }
        window.location.href = "/organization/login";
        return;
    }

    orgId = user.uid;
    const orgData = ownOrg.data() || {};
    actorName =
        (orgData.name && String(orgData.name).trim()) ||
        (orgData.orgName && String(orgData.orgName).trim()) ||
        user.displayName ||
        user.email ||
        "Organization";
    wireUi();
    await refreshUsers();
});
