import { auth, db } from "./firebase.js";
import { onAuthStateChanged } from "firebase/auth";
import {
    collection,
    doc,
    getDoc,
    getDocs,
    limit,
    orderBy,
    query,
} from "firebase/firestore";
import { assertOrgVerified } from "./org-verification.js";
import { findTeamMembership } from "./org-team.js";

let orgId = null;
let allLogs = [];

function escapeHtml(value) {
    return String(value || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function readLocalUserLogs(id) {
    if (!id) return [];
    try {
        const parsed = JSON.parse(
            localStorage.getItem(`kalinga-org-user-logs:${id}`) || "[]"
        );
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function formatLogTime(value) {
    if (!value) return "—";
    let d = null;
    if (typeof value?.toDate === "function") {
        d = value.toDate();
    } else if (typeof value?.seconds === "number") {
        d = new Date(value.seconds * 1000);
    } else if (value instanceof Date) {
        d = value;
    } else {
        d = new Date(value);
    }
    if (!d || Number.isNaN(d.getTime())) return "—";
    return d.toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
    });
}

function renderLogs(list) {
    const tbody = document.getElementById("userLogsTableBody");
    if (!tbody) return;
    if (!list.length) {
        tbody.innerHTML =
            '<tr><td colspan="3" class="user-logs-empty">No user logs yet.</td></tr>';
        return;
    }
    tbody.innerHTML = list
        .map(
            (entry) => `
          <tr>
            <td><strong>${escapeHtml(entry.user || "—")}</strong></td>
            <td style="white-space: nowrap;">${escapeHtml(formatLogTime(entry.createdAt || entry.time))}</td>
            <td>${escapeHtml(entry.action || entry.actions || "—")}</td>
          </tr>
        `
        )
        .join("");
}

function applySearchFilter() {
    const q = (document.getElementById("userLogsSearch")?.value || "")
        .trim()
        .toLowerCase();
    if (!q) {
        renderLogs(allLogs);
        return;
    }
    const filtered = allLogs.filter((entry) => {
        const user = String(entry.user || "").toLowerCase();
        const action = String(entry.action || entry.actions || "").toLowerCase();
        return user.includes(q) || action.includes(q);
    });
    renderLogs(filtered);
}

async function loadUserLogs() {
    const tbody = document.getElementById("userLogsTableBody");
    if (tbody) {
        tbody.innerHTML =
            '<tr><td colspan="3" class="user-logs-empty">Loading logs…</td></tr>';
    }
    if (!orgId) {
        allLogs = [];
        renderLogs(allLogs);
        return;
    }

    try {
        const snap = await getDocs(
            query(
                collection(db, "organizations", orgId, "user_logs"),
                orderBy("createdAt", "desc"),
                limit(200)
            )
        );
        const remoteLogs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        if (remoteLogs.length > 0) {
            allLogs = remoteLogs;
            applySearchFilter();
            return;
        }
    } catch (err) {
        console.warn("[WARN] Could not load user logs from Firestore:", err);
    }

    allLogs = readLocalUserLogs(orgId);
    applySearchFilter();
}

document
    .getElementById("userLogsSearch")
    ?.addEventListener("input", applySearchFilter);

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
            window.location.href = "/organization/dashboard";
            return;
        }
        window.location.href = "/organization/login";
        return;
    }

    orgId = user.uid;
    await loadUserLogs();
});
