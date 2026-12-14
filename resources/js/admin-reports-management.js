import { auth, db } from "./firebase.js";
import "./admin-theme.js";
import { adminAlert, adminConfirm } from "./admin-dialog.js";
import { onAuthStateChanged } from "firebase/auth";
import {
    addDoc,
    collection,
    deleteDoc,
    doc,
    getDoc,
    getDocs,
    limit,
    orderBy,
    query,
    serverTimestamp,
    setDoc,
    updateDoc,
    where,
} from "firebase/firestore";
import { CAMPAIGN_STATUS } from "./donation-shared.js";
import { openDocumentForView } from "./cloudinary-upload.js";
import {
    compareDateMs,
    parseSortableDateMs,
    wireDateSortHeader,
} from "./table-date-sort.js";

/** @typedef {"mission" | "campaign" | "unknown"} ReportKind */
/** @typedef {"pending" | "under_review" | "resolved" | "dismissed"} ReportStatusUi */
/** @typedef {"deactivate" | "remove"} EnforceAction */

/**
 * @typedef {object} ReportRow
 * @property {string} id
 * @property {string} displayId
 * @property {unknown} createdAt
 * @property {string} userId
 * @property {string} targetId
 * @property {string} targetTypeRaw
 * @property {ReportKind} kind
 * @property {string} reason
 * @property {string} details
 * @property {string} statusRaw
 * @property {ReportStatusUi} status
 * @property {string} targetName
 * @property {string} orgName
 * @property {string} orgId
 * @property {string} reporterName
 * @property {Array<{name: string, url: string, format?: string}>} evidence
 */

/**
 * @typedef {object} ReportNotice
 * @property {string} id
 * @property {string} type
 * @property {string} message
 * @property {string} violationDetails
 * @property {string} correctiveAction
 * @property {number} deadlineDays
 * @property {unknown} deadlineAt
 * @property {boolean} requestDocuments
 * @property {string} responseStatus
 * @property {unknown} responseAt
 * @property {string} responseMessage
 * @property {Array<{name?: string, url?: string, format?: string}>} responseEvidence
 * @property {unknown} createdAt
 * @property {string} createdBy
 */

/** @type {ReportRow[]} */
let allReports = [];

/** @type {string} */
let currentAdminUid = "";

/** @type {string} */
let currentAdminEmail = "";

/** @type {string} */
let activeReportId = "";

/** @type {ReportNotice[]} */
let activeNotices = [];

/** @type {EnforceAction | ""} */
let pendingEnforceAction = "";

/** @type {"displayId" | "createdAt"} */
let reportsSortField = "createdAt";

/** @type {"asc" | "desc"} */
let reportsIdSortDir = "asc";

/** @type {"asc" | "desc"} */
let reportsDateSortDir = "desc";

document.addEventListener("DOMContentLoaded", () => {
    checkAdminAuth();

    document.getElementById("reportsSearchInput")?.addEventListener("input", renderFilteredReports);
    document.getElementById("reportsTypeFilter")?.addEventListener("change", renderFilteredReports);
    document.getElementById("reportsStatusFilter")?.addEventListener("change", renderFilteredReports);

    wireDateSortHeader(document.getElementById("reportsIdSortHeader"), {
        getDir: () => reportsIdSortDir,
        setDir: (d) => {
            reportsIdSortDir = d === "desc" ? "desc" : "asc";
        },
        onSort: () => {
            reportsSortField = "displayId";
            renderFilteredReports();
        },
    });

    wireDateSortHeader(document.getElementById("reportsDateSortHeader"), {
        getDir: () => reportsDateSortDir,
        setDir: (d) => {
            reportsDateSortDir = d === "desc" ? "desc" : "asc";
        },
        onSort: () => {
            reportsSortField = "createdAt";
            renderFilteredReports();
        },
    });

    document.getElementById("reportsTableBody")?.addEventListener("click", (e) => {
        const viewBtn = e.target.closest("[data-report-view]");
        const tr = e.target.closest("tr[data-report-id]");
        const reportId =
            viewBtn?.getAttribute("data-report-view") ||
            tr?.getAttribute("data-report-id") ||
            "";
        if (!reportId) return;
        if (viewBtn) e.preventDefault();
        const row = allReports.find((r) => r.id === reportId);
        if (row) openReportDetailModal(row);
    });

    document.getElementById("reportModalCloseBtn")?.addEventListener("click", () => {
        closeReportDetailModal();
    });
    document.getElementById("reportDetailModal")?.addEventListener("click", (e) => {
        if (e.target === e.currentTarget) closeReportDetailModal();
    });

    document.getElementById("reportActionsToggle")?.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleActionsDropdown();
    });
    document.getElementById("reportActionsMenu")?.addEventListener("click", () => {
        closeActionsDropdown();
    });
    document.addEventListener("click", (e) => {
        const dropdown = document.getElementById("reportActionsDropdown");
        if (!dropdown || dropdown.hidden || !dropdown.classList.contains("is-open")) return;
        if (!dropdown.contains(/** @type {Node} */ (e.target))) {
            closeActionsDropdown();
        }
    });

    document.addEventListener("keydown", (e) => {
        if (e.key !== "Escape") return;
        if (isSubmodalOpen("reportEnforceModal")) {
            closeSubmodal("reportEnforceModal");
            return;
        }
        if (isSubmodalOpen("reportReplyModal")) {
            closeSubmodal("reportReplyModal");
            return;
        }
        if (isSubmodalOpen("reportWarningModal")) {
            closeSubmodal("reportWarningModal");
            return;
        }
        const dropdown = document.getElementById("reportActionsDropdown");
        if (dropdown?.classList.contains("is-open")) {
            closeActionsDropdown();
            return;
        }
        closeReportDetailModal();
    });

    document.getElementById("reportModalWarningBtn")?.addEventListener("click", () => {
        const mode = document.getElementById("reportModalWarningBtn")?.dataset.mode;
        if (mode === "reply") openReplyModal();
        else openWarningModal();
    });

    document.getElementById("reportModalAcceptBtn")?.addEventListener("click", async () => {
        if (!activeReportId) return;
        await acceptCorrectiveAction(activeReportId);
    });

    document.getElementById("reportModalDeactivateBtn")?.addEventListener("click", () => {
        openEnforceModal("deactivate");
    });

    document.getElementById("reportWarningCancelBtn")?.addEventListener("click", () => {
        closeSubmodal("reportWarningModal");
    });
    document.getElementById("reportWarningSendBtn")?.addEventListener("click", () => sendWarning());
    document.getElementById("reportWarningModal")?.addEventListener("click", (e) => {
        if (e.target === e.currentTarget) closeSubmodal("reportWarningModal");
    });
    document.getElementById("reportReplyCancelBtn")?.addEventListener("click", () => {
        closeSubmodal("reportReplyModal");
    });
    document.getElementById("reportReplySendBtn")?.addEventListener("click", () => sendReply());
    document.getElementById("reportReplyModal")?.addEventListener("click", (e) => {
        if (e.target === e.currentTarget) closeSubmodal("reportReplyModal");
    });

    document.getElementById("reportEnforceCancelBtn")?.addEventListener("click", () => {
        closeSubmodal("reportEnforceModal");
        pendingEnforceAction = "";
    });
    document.getElementById("reportEnforceConfirmBtn")?.addEventListener("click", () => confirmEnforce());
    document.getElementById("reportEnforceModal")?.addEventListener("click", (e) => {
        if (e.target === e.currentTarget) {
            closeSubmodal("reportEnforceModal");
            pendingEnforceAction = "";
        }
    });
});

function checkAdminAuth() {
    onAuthStateChanged(auth, async (user) => {
        if (!user) {
            window.location.href = "/admin/login";
            return;
        }
        if (
            !user.email?.includes("@admin.kalinga.com") &&
            !user.email?.includes("admin@")
        ) {
            await adminAlert("Access denied. Admin credentials required.", {
                title: "Access denied",
            });
            window.location.href = "/admin/login";
            return;
        }
        currentAdminUid = user.uid || "";
        currentAdminEmail = user.email || "";
        const email = user.email || "";
        const top = document.getElementById("adminEmail");
        const side = document.getElementById("adminEmailSidebar");
        if (top) top.textContent = email;
        if (side) side.textContent = email;
        await loadReports();
    });
}

function escapeHtml(str) {
    return String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

/** @param {string} raw */
function normalizeReportKind(raw) {
    const value = String(raw || "")
        .trim()
        .toLowerCase();
    if (value === "mission") return "mission";
    if (
        value === "campaign" ||
        value === "donation_campaign" ||
        value === "donation" ||
        value === "donationcampaign"
    ) {
        return "campaign";
    }
    return "unknown";
}

/** @param {string} raw */
function normalizeReportStatus(raw) {
    const value = String(raw || "")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, "_");
    if (value === "open" || value === "pending") return "pending";
    if (value === "under_review" || value === "review" || value === "in_review") {
        return "under_review";
    }
    if (value === "reviewed" || value === "resolved" || value === "closed_resolved") {
        return "resolved";
    }
    if (value === "dismissed" || value === "rejected") return "dismissed";
    return "pending";
}

/** @param {ReportStatusUi} status */
function statusLabel(status) {
    switch (status) {
        case "under_review":
            return "Under Review";
        case "resolved":
            return "Resolved";
        case "dismissed":
            return "Dismissed";
        case "pending":
        default:
            return "Pending";
    }
}

/** Status pill key. Deactivated content stays distinct from a resolved report. */
function reportStatusKey(row) {
    const decision = String(row?.decision || "").trim().toLowerCase();
    if (decision === "deactivate" || decision === "deactivated") return "deactivated";
    return row?.status || "pending";
}

/** @param {Partial<ReportRow> & { decision?: string }} row */
function reportStatusText(row) {
    if (reportStatusKey(row) === "deactivated") return "Deactivated";
    return statusLabel(row?.status);
}

/** @param {unknown} value */
function parseReportDate(value) {
    if (!value) return null;
    /** @type {Date | null} */
    let d = null;
    if (typeof value?.toDate === "function") {
        d = value.toDate();
    } else if (typeof value?.seconds === "number") {
        d = new Date(value.seconds * 1000);
    } else if (typeof value?._seconds === "number") {
        d = new Date(value._seconds * 1000);
    } else if (typeof value === "number") {
        d = new Date(value < 1e12 ? value * 1000 : value);
    } else if (value instanceof Date) {
        d = value;
    } else {
        d = new Date(/** @type {string} */ (value));
    }
    if (!d || Number.isNaN(d.getTime())) return null;
    return d;
}

/** @param {unknown} value */
function formatDateShort(value) {
    const d = parseReportDate(value);
    if (!d) return "—";
    return d.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
    });
}

/** @param {unknown} value */
function formatReportDateCell(value) {
    const d = parseReportDate(value);
    if (!d) return "—";
    const datePart = d.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
    });
    const timePart = d.toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
    });
    return `<div class="reports-date-main">${escapeHtml(datePart)}</div><div class="reports-time-sub">${escapeHtml(timePart)}</div>`;
}

/** @param {unknown} value */
function formatDateTime(value) {
    const d = parseReportDate(value);
    if (!d) return "—";
    return d.toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
    });
}

const REPORT_EVIDENCE_KEYS = [
    "evidence",
    "attachments",
    "files",
    "images",
    "imageUrls",
    "evidenceUrls",
    "screenshots",
    "supportingEvidence",
    "photos",
    "media",
    "proof",
    "evidenceUrl",
    "attachmentUrl",
    "imageUrl",
    "screenshotUrl",
];

/** @param {string} url */
function fileNameFromUrl(url) {
    const raw = String(url || "").trim();
    if (!raw || raw.startsWith("data:")) return "";
    try {
        const base = decodeURIComponent(new URL(raw).pathname.split("/").pop() || "");
        if (!base || base.length > 80) return "";
        return base;
    } catch {
        return "";
    }
}

/**
 * @param {unknown} item
 * @param {number} index
 * @returns {{name: string, url: string, format?: string} | null}
 */
function evidenceFileFromUnknown(item, index) {
    if (item == null) return null;
    if (typeof item === "string") {
        const url = item.trim();
        if (!url) return null;
        return {
            name: fileNameFromUrl(url) || `Attachment ${index + 1}`,
            url,
        };
    }
    if (typeof item !== "object") return null;
    const record = /** @type {Record<string, unknown>} */ (item);
    const url = String(
        record.url ||
            record.downloadURL ||
            record.downloadUrl ||
            record.secure_url ||
            record.src ||
            ""
    ).trim();
    const name =
        String(
            record.name || record.fileName || record.filename || record.originalName || ""
        ).trim() ||
        (url ? fileNameFromUrl(url) : "") ||
        `Attachment ${index + 1}`;
    const format = String(record.format || record.type || record.contentType || "").trim();
    if (!url && !name) return null;
    return { name, url, format };
}

/**
 * @param {unknown} item
 * @param {number} index
 * @param {Array<{name: string, url: string, format?: string}>} found
 * @param {Set<string>} seen
 */
function addEvidenceFile(item, index, found, seen) {
    const file = evidenceFileFromUnknown(item, index);
    if (!file?.url) return;
    const key = `${file.url}|${file.name}`;
    if (seen.has(key)) return;
    seen.add(key);
    found.push(file);
}

/** @param {unknown} value @param {Array<{name: string, url: string, format?: string}>} found @param {Set<string>} seen */
function pushEvidenceValue(value, found, seen) {
    if (Array.isArray(value)) {
        value.forEach((item, index) => addEvidenceFile(item, index, found, seen));
        return;
    }
    if (typeof value === "string") {
        addEvidenceFile(value, found.length, found, seen);
        return;
    }
    if (!value || typeof value !== "object") return;
    const record = /** @type {Record<string, unknown>} */ (value);
    if (record.url || record.downloadURL || record.downloadUrl || record.secure_url) {
        addEvidenceFile(record, found.length, found, seen);
        return;
    }
    Object.values(record).forEach((item, index) => addEvidenceFile(item, index, found, seen));
}

/** @param {unknown} value */
function looksLikeEvidenceList(value) {
    if (!Array.isArray(value) || !value.length) return false;
    return value.some((item) => {
        if (typeof item === "string") return /^https?:\/\//i.test(item.trim());
        if (!item || typeof item !== "object") return false;
        const record = /** @type {Record<string, unknown>} */ (item);
        return Boolean(
            record.url || record.downloadURL || record.downloadUrl || record.secure_url
        );
    });
}

/**
 * @param {Record<string, unknown>} data
 * @returns {Array<{name: string, url: string, format?: string}>}
 */
function normalizeReportEvidence(data) {
    /** @type {Array<{name: string, url: string, format?: string}>} */
    const found = [];
    const seen = new Set();
    const source = data && typeof data === "object" ? data : {};
    for (const key of REPORT_EVIDENCE_KEYS) {
        if (source[key] != null) pushEvidenceValue(source[key], found, seen);
    }
    for (const [key, value] of Object.entries(source)) {
        if (REPORT_EVIDENCE_KEYS.includes(key)) continue;
        if (looksLikeEvidenceList(value)) pushEvidenceValue(value, found, seen);
    }
    return found;
}

/** @param {{name?: string, url?: string, format?: string}} file */
function isImageEvidence(file) {
    const format = String(file?.format || "").toLowerCase();
    if (["jpg", "jpeg", "png", "webp", "gif", "image"].some((ext) => format.includes(ext))) {
        return true;
    }
    const url = String(file?.url || "");
    return /\.(jpe?g|png|webp|gif)(\?|#|$)/i.test(url) || /^data:image\//i.test(url);
}

/** @param {Array<{name?: string, url?: string, format?: string}>} files */
function renderReportEvidence(files) {
    const host = document.getElementById("reportModalEvidence");
    if (!host) return;
    const list = Array.isArray(files) ? files.filter((file) => file && (file.url || file.name)) : [];
    if (!list.length) {
        host.hidden = true;
        host.innerHTML = "";
        return;
    }
    host.hidden = false;
    host.innerHTML = `<ul class="reports-history-evidence reports-evidence-list">${list
        .map((file) => {
            const name = escapeHtml(file.name || "Attachment");
            const url = String(file.url || "").trim();
            const thumb =
                url && isImageEvidence(file)
                    ? `<img class="reports-evidence-thumb" src="${escapeHtml(url)}" alt="">`
                    : "";
            if (!url) return `<li>${name}</li>`;
            return `<li><button type="button" class="reports-history-doc-view" data-doc-url="${escapeHtml(url)}" data-doc-name="${name}">${thumb}<span>${name}</span></button></li>`;
        })
        .join("")}</ul>`;
    wireReportEvidenceViews(host);
}

/** @param {ReportRow} row */
function typeLabelForRow(row) {
    if (row.kind === "mission") return "Mission";
    if (row.kind === "campaign") return "Donation Campaign";
    return row.targetTypeRaw || "Unknown";
}

/** @param {ReportRow} row */
function getTargetHref(row) {
    if (row.kind === "mission" && row.targetId) {
        return `/admin/missions/${encodeURIComponent(row.targetId)}`;
    }
    if (row.kind === "campaign" && row.targetId) {
        return `/admin/campaigns/${encodeURIComponent(row.targetId)}`;
    }
    return "";
}

function getActiveReport() {
    return allReports.find((r) => r.id === activeReportId) || null;
}

/**
 * @param {Set<string>} ids
 * @param {(id: string) => Promise<Record<string, string>>} fetcher
 */
async function batchLookup(ids, fetcher) {
    /** @type {Map<string, Record<string, string>>} */
    const map = new Map();
    const list = [...ids].filter(Boolean);
    const chunkSize = 8;
    for (let i = 0; i < list.length; i += chunkSize) {
        const chunk = list.slice(i, i + chunkSize);
        const results = await Promise.all(
            chunk.map(async (id) => {
                try {
                    const result = await fetcher(id);
                    return [id, result || {}];
                } catch {
                    return [id, {}];
                }
            })
        );
        for (const [id, data] of results) {
            map.set(id, data);
        }
    }
    return map;
}

function updateStats() {
    const total = allReports.length;
    const pending = allReports.filter((r) => r.status === "pending").length;
    const underReview = allReports.filter((r) => r.status === "under_review").length;
    const resolved = allReports.filter((r) => r.status === "resolved").length;
    const dismissed = allReports.filter((r) => r.status === "dismissed").length;

    const setText = (id, value) => {
        const el = document.getElementById(id);
        if (el) el.textContent = String(value);
    };
    setText("statTotalReports", total);
    setText("statPendingReports", pending);
    setText("statUnderReviewReports", underReview);
    setText("statResolvedReports", resolved);
    setText("statDismissedReports", dismissed);
}

/**
 * @param {string} reportId
 * @param {Partial<ReportRow>} patch
 */
function patchReportLocal(reportId, patch) {
    const idx = allReports.findIndex((r) => r.id === reportId);
    if (idx < 0) return;
    allReports[idx] = { ...allReports[idx], ...patch };
}

function parseReportSeq(displayId) {
    const match = /^RPT-(\d+)$/i.exec(String(displayId || "").trim());
    return match ? Number(match[1]) : 0;
}

function formatReportDisplayId(seq) {
    return `RPT-${String(seq).padStart(3, "0")}`;
}

/** Keep the id already shown on an earlier notice, if this report has one. */
async function storedNoticeDisplayId(reportId) {
    try {
        const snap = await getDocs(collection(db, "reports", reportId, "notices"));
        const dated = snap.docs
            .map((d) => d.data() || {})
            .filter((data) => String(data.reportDisplayId || "").trim())
            .sort(
                (a, b) =>
                    parseSortableDateMs(a.createdAt) - parseSortableDateMs(b.createdAt)
            );
        return String(dated[0]?.reportDisplayId || "").trim();
    } catch (err) {
        console.warn("[WARN] Could not read existing report id:", reportId, err);
        return "";
    }
}

/**
 * Assign a display id once. Later warnings, replies, and decisions reuse it.
 * @param {Array<{id: string, createdAt: unknown, displayId: string}>} rows
 */
async function lockReportDisplayIds(rows) {
    const missing = rows.filter((row) => !String(row.displayId || "").trim());
    if (!missing.length) return;

    const fromNotices = await Promise.all(
        missing.map(async (row) => ({
            id: row.id,
            displayId: await storedNoticeDisplayId(row.id),
        }))
    );
    const known = new Map(
        fromNotices.filter((item) => item.displayId).map((item) => [item.id, item.displayId])
    );
    let maxSeq = 0;
    for (const row of rows) maxSeq = Math.max(maxSeq, parseReportSeq(row.displayId));
    for (const item of fromNotices) maxSeq = Math.max(maxSeq, parseReportSeq(item.displayId));

    const assigned = new Map(known);
    missing
        .filter((row) => !known.has(row.id))
        .sort((a, b) => parseSortableDateMs(a.createdAt) - parseSortableDateMs(b.createdAt))
        .forEach((row) => {
            maxSeq += 1;
            assigned.set(row.id, formatReportDisplayId(maxSeq));
        });

    await Promise.all(
        rows
            .filter((row) => !String(row.displayId || "").trim() && assigned.get(row.id))
            .map(async (row) => {
                const displayId = assigned.get(row.id);
                row.displayId = displayId;
                try {
                    await updateDoc(doc(db, "reports", row.id), { displayId });
                } catch (err) {
                    console.warn("[WARN] Could not save report id:", row.id, err);
                }
            })
    );
}

async function loadReports() {
    const tbody = document.getElementById("reportsTableBody");
    const meta = document.getElementById("reportsMeta");
    if (tbody) {
        tbody.innerHTML = `<tr><td colspan="9"><div class="reports-loading">Loading reports…</div></td></tr>`;
    }
    if (meta) meta.textContent = "";

    try {
        const snap = await getDocs(
            query(collection(db, "reports"), orderBy("createdAt", "desc"), limit(200))
        );

        /** @type {Omit<ReportRow, "displayId" | "targetName" | "orgName" | "orgId" | "reporterName">[]} */
        const rows = snap.docs.map((d) => {
            const data = d.data() || {};
            const targetTypeRaw = String(data.targetType || "");
            const statusRaw = String(data.status || "open");
            return {
                id: d.id,
                createdAt: data.createdAt,
                userId: String(data.userId || ""),
                targetId: String(data.targetId || ""),
                targetTypeRaw,
                kind: normalizeReportKind(targetTypeRaw),
                reason: String(data.reason || "").trim() || "—",
                details: String(data.details || "").trim(),
                evidence: normalizeReportEvidence(data),
                statusRaw,
                status: normalizeReportStatus(statusRaw),
                decision: String(data.decision || "").trim().toLowerCase(),
                displayId: String(data.displayId || "").trim(),
            };
        });

        await lockReportDisplayIds(rows);

        const missionIds = new Set(
            rows.filter((r) => r.kind === "mission" && r.targetId).map((r) => r.targetId)
        );
        const campaignIds = new Set(
            rows.filter((r) => r.kind === "campaign" && r.targetId).map((r) => r.targetId)
        );
        const userIds = new Set(rows.map((r) => r.userId).filter(Boolean));

        const [missionMeta, campaignMeta, userNames] = await Promise.all([
            batchLookup(missionIds, async (id) => {
                const submission = await getDoc(doc(db, "mission_submissions", id));
                if (!submission.exists()) return {};
                const data = submission.data() || {};
                const name = String(data.missionName || data.name || data.title || "").trim();
                const orgName = String(data.orgName || data.organizationName || "").trim();
                const orgId = String(data.orgId || data.organizationId || "").trim();
                let resolvedOrg = orgName;
                if (!resolvedOrg && orgId) {
                    const orgSnap = await getDoc(doc(db, "organizations", orgId));
                    if (orgSnap.exists()) {
                        const org = orgSnap.data() || {};
                        resolvedOrg = String(
                            org.orgName || org.name || org.organizationName || ""
                        ).trim();
                    }
                }
                return { name, orgName: resolvedOrg, orgId };
            }),
            batchLookup(campaignIds, async (id) => {
                const campaign = await getDoc(doc(db, "donation_campaigns", id));
                if (!campaign.exists()) return {};
                const data = campaign.data() || {};
                const name = String(data.title || data.name || data.campaignName || "").trim();
                const orgName = String(data.orgName || data.organizationName || "").trim();
                const orgId = String(data.orgId || data.organizationId || "").trim();
                let resolvedOrg = orgName;
                if (!resolvedOrg && orgId) {
                    const orgSnap = await getDoc(doc(db, "organizations", orgId));
                    if (orgSnap.exists()) {
                        const org = orgSnap.data() || {};
                        resolvedOrg = String(
                            org.orgName || org.name || org.organizationName || ""
                        ).trim();
                    }
                }
                return { name, orgName: resolvedOrg, orgId };
            }),
            batchLookup(userIds, async (id) => {
                const userSnap = await getDoc(doc(db, "users", id));
                if (!userSnap.exists()) return {};
                const data = userSnap.data() || {};
                const name = String(
                    data.name || data.displayName || data.fullName || data.email || ""
                ).trim();
                return { name };
            }),
        ]);

        allReports = rows.map((row) => {
            const meta =
                row.kind === "mission"
                    ? missionMeta.get(row.targetId)
                    : row.kind === "campaign"
                      ? campaignMeta.get(row.targetId)
                      : {};
            const reporter = userNames.get(row.userId) || {};
            return {
                ...row,
                displayId: row.displayId || "RPT-000",
                targetName: meta?.name || "Unknown content",
                orgName: meta?.orgName || "Unknown organization",
                orgId: meta?.orgId || "",
                reporterName: reporter?.name || "Unknown reporter",
            };
        });

        updateStats();
        renderFilteredReports();
    } catch (err) {
        console.error("[ERROR] Failed to load reports:", err);
        if (tbody) {
            tbody.innerHTML = `<tr><td colspan="9"><div class="reports-error">Failed to load reports. Check admin access and Firestore rules.</div></td></tr>`;
        }
        await adminAlert("Failed to load reports.", { title: "Load failed" });
    }
}

function getFilteredReports() {
    const search = String(
        document.getElementById("reportsSearchInput")?.value || ""
    )
        .trim()
        .toLowerCase();
    const typeFilter = String(
        document.getElementById("reportsTypeFilter")?.value || "all"
    );
    const statusFilter = String(
        document.getElementById("reportsStatusFilter")?.value || "all"
    );

    return allReports.filter((row) => {
        if (typeFilter !== "all" && row.kind !== typeFilter) return false;
        if (statusFilter !== "all" && row.status !== statusFilter) return false;
        if (!search) return true;
        const haystack = [
            row.displayId,
            row.reason,
            row.details,
            row.targetName,
            row.orgName,
            row.reporterName,
            row.kind,
            row.status,
            statusLabel(row.status),
            reportStatusText(row),
            typeLabelForRow(row),
        ]
            .join(" ")
            .toLowerCase();
        return haystack.includes(search);
    });
}

function getSortedFilteredReports() {
    const filtered = getFilteredReports();
    const dir =
        reportsSortField === "displayId" ? reportsIdSortDir : reportsDateSortDir;

    return [...filtered].sort((a, b) => {
        if (reportsSortField === "displayId") {
            const cmp = String(a.displayId || "").localeCompare(
                String(b.displayId || ""),
                undefined,
                { numeric: true, sensitivity: "base" }
            );
            return dir === "asc" ? cmp : -cmp;
        }

        return compareDateMs(
            parseSortableDateMs(a.createdAt),
            parseSortableDateMs(b.createdAt),
            dir
        );
    });
}

function renderFilteredReports() {
    const tbody = document.getElementById("reportsTableBody");
    const meta = document.getElementById("reportsMeta");
    if (!tbody) return;

    const filtered = getSortedFilteredReports();

    if (meta) {
        meta.textContent =
            filtered.length === allReports.length
                ? `Showing ${filtered.length} report${filtered.length === 1 ? "" : "s"}`
                : `Showing ${filtered.length} of ${allReports.length} reports`;
    }

    if (filtered.length === 0) {
        tbody.innerHTML = `<tr><td colspan="9"><div class="reports-empty">No reports match the current filters.</div></td></tr>`;
        return;
    }

    tbody.innerHTML = filtered
        .map((row) => {
            const typeLabel = typeLabelForRow(row);
            const label = reportStatusText(row);
            const statusKey = reportStatusKey(row);

            return `
        <tr class="reports-row" data-report-id="${escapeHtml(row.id)}">
          <td class="col-date">${formatReportDateCell(row.createdAt)}</td>
          <td><span class="reports-id">${escapeHtml(row.displayId)}</span></td>
          <td><strong>${escapeHtml(row.targetName)}</strong></td>
          <td>${escapeHtml(typeLabel)}</td>
          <td>${escapeHtml(row.orgName)}</td>
          <td>${escapeHtml(row.reporterName)}</td>
          <td>${escapeHtml(row.reason)}</td>
          <td class="col-status"><span class="badge admin-report-status admin-report-status--${escapeHtml(statusKey)}">${escapeHtml(label)}</span></td>
          <td class="col-actions text-nowrap">
            <a
              href="#"
              class="btn btn-sm btn-outline-info"
              data-report-view="${escapeHtml(row.id)}"
              title="View report"
            >View</a>
          </td>
        </tr>`;
        })
        .join("");
}

/** @param {string} id */
function isSubmodalOpen(id) {
    const el = document.getElementById(id);
    return Boolean(el && el.classList.contains("is-open") && !el.hasAttribute("hidden"));
}

/** @param {string} id */
function openSubmodal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.removeAttribute("hidden");
    el.classList.add("is-open");
}

/** @param {string} id */
function closeSubmodal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove("is-open");
    el.setAttribute("hidden", "");
}

/** @param {string} reportId */
async function loadNotices(reportId) {
    try {
        const snap = await getDocs(
            query(
                collection(db, "reports", reportId, "notices"),
                orderBy("createdAt", "desc")
            )
        );
        activeNotices = snap.docs.map((d) => {
            const data = d.data() || {};
            return {
                id: d.id,
                type: String(data.type || ""),
                message: String(data.message || ""),
                violationDetails: String(data.violationDetails || ""),
                correctiveAction: String(data.correctiveAction || ""),
                deadlineDays: Number(data.deadlineDays || 0),
                deadlineAt: data.deadlineAt,
                requestDocuments: Boolean(data.requestDocuments),
                responseStatus: String(data.responseStatus || "awaiting_response"),
                responseAt: data.responseAt || null,
                responseMessage: String(data.responseMessage || data.response || ""),
                responseEvidence: Array.isArray(data.responseEvidence)
                    ? data.responseEvidence
                    : [],
                createdAt: data.createdAt,
                createdBy: String(data.createdBy || ""),
            };
        });
    } catch (err) {
        console.error("[ERROR] Failed to load notices:", err);
        activeNotices = [];
    }
}

/** @param {ReportNotice} notice */
function isNoticeAnswered(notice) {
    const status = String(notice?.responseStatus || "").toLowerCase();
    if (status === "responded" || status === "response_received") return true;
    if (notice?.responseAt) return true;
    if (String(notice?.responseMessage || "").trim()) return true;
    return false;
}

function hasOrganizationResponse() {
    return activeNotices.some((notice) => isNoticeAnswered(notice));
}

function syncStatusBadge(row) {
    const badge = document.getElementById("reportModalStatusBadge");
    if (!badge) return;
    const source = typeof row === "string" ? { status: row } : row || {};
    badge.textContent = reportStatusText(source);
    badge.className = `badge admin-report-status admin-report-status--${reportStatusKey(source)}`;
}

/** @param {ReportRow} row */
function syncReportActionMenu(row) {
    const noticeRow = document.getElementById("reportModalNoticeActionsRow");
    const decisionRow = document.getElementById("reportModalDecisionActionsRow");
    const actionsDropdown = document.getElementById("reportActionsDropdown");
    const warningBtn = document.getElementById("reportModalWarningBtn");
    const actionable = row.status === "pending" || row.status === "under_review";
    const orgResponded = hasOrganizationResponse();
    const hasNotices = activeNotices.length > 0;
    const showWarning = actionable && !hasNotices;
    const showReply = actionable && hasNotices;

    if (noticeRow) noticeRow.hidden = !(showWarning || showReply);
    if (warningBtn) {
        warningBtn.hidden = !(showWarning || showReply);
        warningBtn.dataset.mode = showReply ? "reply" : "warning";
        warningBtn.textContent = showReply
            ? orgResponded
                ? "Reply"
                : "Follow-up"
            : "Issue Warning";
        warningBtn.classList.toggle("is-warning", showWarning);
        warningBtn.classList.toggle("is-review", showReply);
    }
    if (decisionRow) decisionRow.hidden = !(actionable && orgResponded);
    if (actionsDropdown) actionsDropdown.hidden = !actionable;
    closeActionsDropdown();
    syncStatusBadge(row);
}

function renderHistory() {
    const host = document.getElementById("reportModalHistory");
    if (!host) return;
    if (!activeNotices.length) {
        host.innerHTML = `<p class="reports-history-empty">No notices sent yet.</p>`;
        return;
    }

    const ordered = [...activeNotices].sort((a, b) => {
        const left = parseReportDate(a.createdAt)?.getTime() || 0;
        const right = parseReportDate(b.createdAt)?.getTime() || 0;
        return left - right;
    });

    host.innerHTML = `<div class="reports-history-item reports-history-thread">${ordered
        .map((notice) => {
            const title =
                notice.type === "warning"
                    ? "Warning issued"
                    : notice.type === "reply"
                      ? "Admin reply"
                      : "Clarification requested";
            const bodyParts = [];
            if (notice.type === "warning") {
                if (notice.violationDetails) bodyParts.push(notice.violationDetails);
                if (notice.correctiveAction) {
                    bodyParts.push(`Corrective action: ${notice.correctiveAction}`);
                }
            } else if (notice.message) {
                bodyParts.push(notice.message);
            }
            if (notice.requestDocuments) {
                bodyParts.push("Supporting documents requested.");
            }
            const deadline = notice.deadlineAt
                ? `Deadline: ${formatDateShort(notice.deadlineAt)}`
                : notice.deadlineDays
                  ? `Deadline: ${notice.deadlineDays} day(s)`
                  : "";
            const status = notice.responseStatus
                ? notice.responseStatus.replace(/_/g, " ")
                : "awaiting response";
            const responseText = String(notice.responseMessage || "").trim();
            const evidence = Array.isArray(notice.responseEvidence)
                ? notice.responseEvidence
                : [];
            const evidenceHtml = evidence.length
                ? `<ul class="reports-history-evidence">${evidence
                      .map((file) => {
                          const name = escapeHtml(file?.name || "Attachment");
                          const url = String(file?.url || "").trim();
                          return url
                              ? `<li><button type="button" class="reports-history-doc-view" data-doc-url="${escapeHtml(url)}" data-doc-name="${name}">${name}</button></li>`
                              : `<li>${name}</li>`;
                      })
                      .join("")}</ul>`
                : "";
            const responseBlock =
                responseText || evidenceHtml
                    ? `<div class="reports-history-item-body reports-history-response">
            <strong>Organization response</strong>
            ${responseText ? `<div>${escapeHtml(responseText)}</div>` : ""}
            ${evidenceHtml ? `<div class="reports-history-evidence-label">Documents</div>${evidenceHtml}` : ""}
          </div>`
                    : "";

            return `
        <div class="reports-history-item">
          <div class="reports-history-item-head">
            <span>${escapeHtml(title)}</span>
            <span class="reports-history-item-meta">${escapeHtml(formatDateTime(notice.createdAt))}</span>
          </div>
          <div class="reports-history-item-body">${escapeHtml(bodyParts.join("\n") || "—")}</div>
          <div class="reports-history-item-meta" style="margin-top:0.35rem">
            ${escapeHtml(deadline)}${deadline ? " · " : ""}${escapeHtml(status)}
          </div>
          ${responseBlock}
        </div>`;
        })
        .join("")}</div>`;

    wireReportEvidenceViews(host);
}

/** @param {HTMLElement | null} root */
function wireReportEvidenceViews(root) {
    if (!root) return;
    if (root.dataset.docViewWired !== "1") {
        root.dataset.docViewWired = "1";
        root.addEventListener("click", (event) => {
            const btn = event.target?.closest?.(".reports-history-doc-view");
            if (!btn || !root.contains(btn)) return;
            event.preventDefault();
            const sourceUrl = String(btn.getAttribute("data-doc-url") || "").trim();
            if (!sourceUrl) return;
            const name = String(
                btn.getAttribute("data-doc-name") || btn.textContent || "document"
            ).trim();
            void openDocumentForView(sourceUrl, name);
        });
    }
}

/** @param {ReportRow} row */
async function openReportDetailModal(row) {
    const overlay = document.getElementById("reportDetailModal");
    if (!overlay || !row) return;

    activeReportId = row.id;
    const typeLabel = typeLabelForRow(row);
    const targetHref = getTargetHref(row);
    const title = document.getElementById("reportDetailTitle");
    if (title) title.textContent = `Report ${row.displayId || ""}`.trim();

    const setText = (id, value) => {
        const el = document.getElementById(id);
        if (el) el.textContent = value;
    };

    setText("reportModalTarget", row.targetName || "—");
    setText("reportModalType", typeLabel);
    setText("reportModalOrg", row.orgName || "—");
    setText("reportModalReporter", row.reporterName || "—");
    setText("reportModalReason", row.reason || "—");
    setText("reportModalReportedAt", formatDateShort(row.createdAt));
    setText("reportModalDetails", row.details || "No description provided.");
    renderReportEvidence(row.evidence);
    syncStatusBadge(row);

    const openTargetBtn = document.getElementById("reportModalOpenTargetBtn");
    if (openTargetBtn) {
        if (targetHref) {
            openTargetBtn.href = targetHref;
            openTargetBtn.hidden = false;
        } else {
            openTargetBtn.removeAttribute("href");
            openTargetBtn.hidden = true;
        }
    }

    await loadNotices(row.id);
    renderHistory();
    syncReportActionMenu(row);

    overlay.removeAttribute("hidden");
    overlay.classList.add("is-open");
}

function toggleActionsDropdown() {
    const dropdown = document.getElementById("reportActionsDropdown");
    const toggle = document.getElementById("reportActionsToggle");
    if (!dropdown || dropdown.hidden) return;
    const open = !dropdown.classList.contains("is-open");
    dropdown.classList.toggle("is-open", open);
    if (toggle) toggle.setAttribute("aria-expanded", open ? "true" : "false");
}

function closeActionsDropdown() {
    const dropdown = document.getElementById("reportActionsDropdown");
    const toggle = document.getElementById("reportActionsToggle");
    if (!dropdown) return;
    dropdown.classList.remove("is-open");
    if (toggle) toggle.setAttribute("aria-expanded", "false");
}

function closeReportDetailModal() {
    const overlay = document.getElementById("reportDetailModal");
    if (!overlay) return;
    closeActionsDropdown();
    overlay.classList.remove("is-open");
    overlay.setAttribute("hidden", "");
    activeReportId = "";
    activeNotices = [];
}

function openReplyModal() {
    const row = getActiveReport();
    if (!row) return;
    const meta = document.getElementById("reportReplyMeta");
    if (meta) meta.textContent = `Report: ${row.displayId} · Reply to organization`;
    const message = document.getElementById("reportReplyMessage");
    const days = document.getElementById("reportReplyDeadlineDays");
    const err = document.getElementById("reportReplyError");
    if (message) message.value = "";
    if (days) days.value = "3";
    if (err) err.textContent = "";
    openSubmodal("reportReplyModal");
}

async function sendReply() {
    const messageEl = document.getElementById("reportReplyMessage");
    const daysEl = document.getElementById("reportReplyDeadlineDays");
    const err = document.getElementById("reportReplyError");
    const message = String(messageEl?.value || "").trim();
    if (!message) {
        if (err) err.textContent = "Reply is required.";
        messageEl?.focus();
        return;
    }
    if (err) err.textContent = "";

    try {
        await createNoticeAndSetUnderReview({
            type: "reply",
            message,
            deadlineDays: Number(daysEl?.value || 3),
            requestDocuments: false,
        });
        closeSubmodal("reportReplyModal");
        updateStats();
        renderFilteredReports();
        const row = getActiveReport();
        if (row) await openReportDetailModal(row);
        await adminAlert("Reply sent. The organization can respond again.", {
            title: "Reply sent",
        });
    } catch (error) {
        console.error("[ERROR] Reply failed:", error);
        if (err) err.textContent = "Could not send reply.";
        await adminAlert("Could not send reply.", { title: "Send failed" });
    }
}

function openWarningModal() {
    const row = getActiveReport();
    if (!row) return;
    const meta = document.getElementById("reportWarningMeta");
    if (meta) meta.textContent = `Report: ${row.displayId} · Under Review`;
    const violation = document.getElementById("reportWarningViolation");
    const action = document.getElementById("reportWarningAction");
    const days = document.getElementById("reportWarningDeadlineDays");
    const err = document.getElementById("reportWarningError");
    if (violation) violation.value = "";
    if (action) action.value = "";
    if (days) days.value = "3";
    if (err) err.textContent = "";
    openSubmodal("reportWarningModal");
}

/** @param {EnforceAction} action */
function openEnforceModal(action) {
    const row = getActiveReport();
    if (!row) return;
    pendingEnforceAction = action;
    const kindLabel = row.kind === "campaign" ? "Campaign" : "Mission";
    const label =
        action === "remove" ? `Remove ${kindLabel}` : `Deactivate ${kindLabel}`;
    const meta = document.getElementById("reportEnforceMeta");
    const title = document.getElementById("reportEnforceTitle");
    const findings = document.getElementById("reportEnforceFindings");
    const err = document.getElementById("reportEnforceError");
    if (title) title.textContent = "Confirm Administrative Action";
    if (meta) meta.textContent = `Selected action: ${label} · Report: ${row.displayId}`;
    if (findings) findings.value = "";
    if (err) err.textContent = "";
    openSubmodal("reportEnforceModal");
}

/**
 * @param {object} notice
 * @param {string} notice.type
 * @param {string} [notice.message]
 * @param {string} [notice.violationDetails]
 * @param {string} [notice.correctiveAction]
 * @param {number} notice.deadlineDays
 * @param {boolean} [notice.requestDocuments]
 */
async function createNoticeAndSetUnderReview(notice) {
    const row = getActiveReport();
    if (!row) throw new Error("No active report");

    const deadlineDays = Math.max(1, Math.min(30, Number(notice.deadlineDays) || 3));
    const deadlineAt = new Date();
    deadlineAt.setDate(deadlineAt.getDate() + deadlineDays);

    const noticePayload = {
        type: notice.type,
        message: notice.message || "",
        violationDetails: notice.violationDetails || "",
        correctiveAction: notice.correctiveAction || "",
        deadlineDays,
        deadlineAt,
        requestDocuments: Boolean(notice.requestDocuments),
        responseStatus: "awaiting_response",
        createdAt: serverTimestamp(),
        createdBy: currentAdminUid || null,
        createdByEmail: currentAdminEmail || "",
        reportDisplayId: row.displayId,
        targetId: row.targetId,
        targetType: row.kind,
        orgId: row.orgId || "",
    };

    const noticeRef = await addDoc(
        collection(db, "reports", row.id, "notices"),
        noticePayload
    );

    await updateDoc(doc(db, "reports", row.id), {
        status: "under_review",
        underReviewAt: serverTimestamp(),
        reviewedBy: currentAdminUid || null,
        latestNoticeId: noticeRef.id,
        latestNoticeType: notice.type,
        latestNoticeDeadlineAt: deadlineAt,
    });

    if (row.orgId) {
        await setDoc(doc(db, "organizations", row.orgId, "compliance_notices", noticeRef.id), {
            reportId: row.id,
            reportDisplayId: row.displayId,
            reportCreatedAt: row.createdAt || null,
            noticeId: noticeRef.id,
            type: notice.type,
            message:
                notice.type === "warning"
                    ? notice.violationDetails || ""
                    : notice.message || "",
            correctiveAction: notice.correctiveAction || "",
            deadlineAt,
            deadlineDays,
            requestDocuments: Boolean(notice.requestDocuments),
            status: "awaiting_response",
            targetId: row.targetId,
            targetType: row.kind,
            targetName: row.targetName,
            createdAt: serverTimestamp(),
            createdBy: currentAdminUid || null,
        });
    }

    patchReportLocal(row.id, {
        statusRaw: "under_review",
        status: "under_review",
    });
}

async function sendWarning() {
    const violationEl = document.getElementById("reportWarningViolation");
    const actionEl = document.getElementById("reportWarningAction");
    const daysEl = document.getElementById("reportWarningDeadlineDays");
    const err = document.getElementById("reportWarningError");
    const violation = String(violationEl?.value || "").trim();
    const correctiveAction = String(actionEl?.value || "").trim();
    if (!violation) {
        if (err) err.textContent = "Violation details are required.";
        violationEl?.focus();
        return;
    }
    if (!correctiveAction) {
        if (err) err.textContent = "Required corrective action is required.";
        actionEl?.focus();
        return;
    }
    if (err) err.textContent = "";

    try {
        await createNoticeAndSetUnderReview({
            type: "warning",
            violationDetails: violation,
            correctiveAction,
            deadlineDays: Number(daysEl?.value || 3),
            requestDocuments: true,
        });
        closeSubmodal("reportWarningModal");
        updateStats();
        renderFilteredReports();
        const row = getActiveReport();
        if (row) await openReportDetailModal(row);
        await adminAlert("Warning sent. Report is now Under Review.", {
            title: "Warning sent",
        });
    } catch (error) {
        console.error("[ERROR] Warning failed:", error);
        if (err) err.textContent = "Could not send warning.";
        await adminAlert("Could not send warning.", { title: "Send failed" });
    }
}

/**
 * Mirror the admin report decision onto org compliance notice stubs.
 * @param {ReportRow | null | undefined} row
 * @param {string} decision
 * @param {string} [remarks]
 */
async function reflectAdminDecisionToOrg(row, decision, remarks = "") {
    if (!row?.orgId || !row?.id) return;
    const reason = String(remarks || "").trim();
    /** @type {Record<string, unknown>} */
    const payload = {
        adminDecision: decision,
        adminDecisionRemarks: reason,
        adminDecisionAt: serverTimestamp(),
    };
    if (decision === "dismissed") {
        payload.dismissRemarks = reason;
    }
    if (decision === "deactivate" || decision === "remove") {
        payload.decisionFindings = reason;
    }
    if (decision === "accepted" || decision === "deactivate" || decision === "remove") {
        payload.status = "resolved";
        payload.resolvedAt = serverTimestamp();
    }

    try {
        const snap = await getDocs(
            query(
                collection(db, "organizations", row.orgId, "compliance_notices"),
                where("reportId", "==", row.id)
            )
        );
        const refs = snap.docs.map((d) => d.ref);
        if (!refs.length && activeNotices.length) {
            activeNotices
                .filter((n) => n.id)
                .forEach((n) => {
                    refs.push(
                        doc(db, "organizations", row.orgId, "compliance_notices", n.id)
                    );
                });
        }
        if (!refs.length) return;
        await Promise.all(refs.map((ref) => updateDoc(ref, payload)));
    } catch (err) {
        console.error("[ERROR] Failed to sync admin decision to org notices:", err);
        await adminAlert(
            "The report was updated, but the organization notice could not be synced. Ask the org to refresh, or re-open this report and apply the decision again if needed.",
            { title: "Org sync warning" }
        );
    }
}

/** @param {string} reportId */
async function acceptCorrectiveAction(reportId) {
    const ok = await adminConfirm(
        "Accept the organization's corrective action and resolve this report? Content will remain active.",
        {
            title: "Accept Corrective Action",
            confirmLabel: "Accept & Resolve",
        }
    );
    if (!ok) return;

    const row = getActiveReport() || allReports.find((r) => r.id === reportId) || null;
    try {
        await updateDoc(doc(db, "reports", reportId), {
            status: "resolved",
            decision: "accepted",
            reviewedAt: serverTimestamp(),
            reviewedBy: currentAdminUid || null,
        });
        await reflectAdminDecisionToOrg(row, "accepted", "");
        patchReportLocal(reportId, {
            statusRaw: "resolved",
            status: "resolved",
        });
        updateStats();
        closeReportDetailModal();
        renderFilteredReports();
    } catch (err) {
        console.error("[ERROR] Accept failed:", err);
        await adminAlert("Could not resolve report.", { title: "Update failed" });
    }
}

async function confirmEnforce() {
    const row = getActiveReport();
    const findingsEl = document.getElementById("reportEnforceFindings");
    const err = document.getElementById("reportEnforceError");
    const findings = String(findingsEl?.value || "").trim();
    if (!row || !pendingEnforceAction) return;
    if (!findings) {
        if (err) err.textContent = "Administrative findings are required.";
        findingsEl?.focus();
        return;
    }
    if (err) err.textContent = "";

    try {
        if (row.kind === "mission") {
            await enforceMission(row, pendingEnforceAction, findings);
        } else if (row.kind === "campaign") {
            await enforceCampaign(row, pendingEnforceAction, findings);
        } else {
            throw new Error("Unknown target type");
        }

        const actionTaken = pendingEnforceAction;
        await updateDoc(doc(db, "reports", row.id), {
            status: "resolved",
            decision: actionTaken,
            decisionFindings: findings,
            reviewedAt: serverTimestamp(),
            reviewedBy: currentAdminUid || null,
        });
        await reflectAdminDecisionToOrg(row, actionTaken, findings);

        patchReportLocal(row.id, {
            statusRaw: "resolved",
            status: "resolved",
            decision: actionTaken,
        });
        pendingEnforceAction = "";
        closeSubmodal("reportEnforceModal");
        updateStats();
        closeReportDetailModal();
        renderFilteredReports();
        await adminAlert(
            actionTaken === "deactivate"
                ? row.kind === "mission"
                    ? "Administrative action applied. The mission is deactivated and the report is marked Deactivated."
                    : "Administrative action applied. The campaign is deactivated and the report is marked Deactivated."
                : "Administrative action applied. Report marked Resolved.",
            { title: "Action confirmed" }
        );
    } catch (error) {
        console.error("[ERROR] Enforce failed:", error);
        if (err) err.textContent = "Could not apply administrative action.";
        await adminAlert("Could not apply administrative action.", {
            title: "Action failed",
        });
    }
}

/**
 * @param {ReportRow} row
 * @param {EnforceAction} action
 * @param {string} findings
 */
async function enforceMission(row, action, findings) {
    const submissionRef = doc(db, "mission_submissions", row.targetId);
    const submissionSnap = await getDoc(submissionRef);
    if (!submissionSnap.exists()) {
        throw new Error("Mission submission not found");
    }
    const submissionData = submissionSnap.data() || {};
    const orgId = String(row.orgId || submissionData.orgId || submissionData.organizationId || "");
    const closing = action === "deactivate";

    const enforcementUpdate = closing
        ? {
              status: "deactivated",
              workflowStatus: "deactivated",
              closedAt: serverTimestamp(),
              closedBy: currentAdminEmail || currentAdminUid || "",
              closedReason: findings,
              reportEnforcement: action,
              reportId: row.id,
          }
        : {
              status: "rejected",
              workflowStatus: "rejected",
              rejectedAt: serverTimestamp(),
              rejectedBy: currentAdminEmail || currentAdminUid || "",
              rejectionReason: findings,
              reportEnforcement: action,
              reportId: row.id,
          };

    await updateDoc(submissionRef, enforcementUpdate);

    if (!orgId) return;

    const liveRef = doc(db, "organizations", orgId, "missions", row.targetId);
    const liveSnap = await getDoc(liveRef);
    const liveData = liveSnap.exists() ? liveSnap.data() || {} : {};
    const historyPayload = {
        ...submissionData,
        ...liveData,
        ...enforcementUpdate,
        movedToHistoryAt: new Date(),
    };

    if (closing || action === "remove") {
        await setDoc(doc(db, "organizations", orgId, "history", row.targetId), historyPayload);
        if (liveSnap.exists()) await deleteDoc(liveRef);
        return;
    }

    if (liveSnap.exists()) {
        await updateDoc(liveRef, enforcementUpdate);
    }
}

/**
 * @param {ReportRow} row
 * @param {EnforceAction} action
 * @param {string} findings
 */
async function enforceCampaign(row, action, findings) {
    const campaignRef = doc(db, "donation_campaigns", row.targetId);
    const campaignSnap = await getDoc(campaignRef);
    if (!campaignSnap.exists()) {
        throw new Error("Campaign not found");
    }

    /** @type {Record<string, unknown>} */
    const payload = {
        status:
            action === "remove"
                ? CAMPAIGN_STATUS.REJECTED
                : CAMPAIGN_STATUS.DEACTIVATED,
        rejectionReason: findings,
        reportEnforcement: action,
        reportId: row.id,
        movedToHistoryAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
    };
    if (action === "remove") {
        payload.rejectedAt = serverTimestamp();
        payload.rejectedBy = currentAdminEmail || currentAdminUid || "";
    } else {
        payload.closedAt = serverTimestamp();
        payload.closedBy = currentAdminEmail || currentAdminUid || "";
        payload.closedReason = findings;
    }

    await updateDoc(campaignRef, payload);
}
