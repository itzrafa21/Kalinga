import { auth, db } from "./firebase.js";
import { onAuthStateChanged } from "firebase/auth";
import {
    collection,
    doc,
    getDoc,
    getDocs,
    orderBy,
    query,
    serverTimestamp,
    updateDoc,
} from "firebase/firestore";
import { assertOrgVerified } from "./org-verification.js";
import {
    blockPageContent,
    requireOrgPageAccess,
    sessionCan,
} from "./org-session.js";
import { orgAlert } from "./org-dialog.js";
import {
    openDocumentForView,
    uploadFileToCloudinary,
} from "./cloudinary-upload.js";
import { createOrgTablePagination } from "./org-table-behavior.js";
import {
    compareDateMs,
    parseSortableDateMs,
    wireDateSortHeader,
} from "./table-date-sort.js";

function escapeHtml(text) {
    return String(text ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

/** @typedef {object} ComplianceNotice
 * @property {string} id
 * @property {string} reportId
 * @property {string} reportDisplayId
 * @property {unknown} reportCreatedAt
 * @property {string} noticeId
 * @property {string} type
 * @property {string} message
 * @property {string} correctiveAction
 * @property {unknown} deadlineAt
 * @property {number} deadlineDays
 * @property {boolean} requestDocuments
 * @property {string} status
 * @property {string} targetId
 * @property {string} targetType
 * @property {string} targetName
 * @property {unknown} createdAt
 * @property {string} responseMessage
 * @property {unknown} responseAt
 * @property {Array<{name?: string, url?: string, format?: string}>} responseEvidence
 * @property {string} adminDecision
 * @property {string} adminDecisionRemarks
 * @property {string} dismissRemarks
 * @property {string} decisionFindings
 * @property {unknown} adminDecisionAt
 */

/** @type {string} */
let orgId = "";

/** @type {ComplianceNotice[]} */
let allNotices = [];

/** @type {string} */
let statusFilter = "all";

/** @type {string} */
let searchQuery = "";

/** @type {"asc" | "desc"} */
let dateSortDir = "desc";

/** @type {ComplianceNotice | null} */
let activeNotice = null;

/** @type {ReturnType<typeof createOrgTablePagination> | null} */
let tablePagination = null;

function formatDate(value) {
    const d = toDate(value);
    if (!d) return "—";
    return d.toLocaleDateString("en-PH", {
        month: "short",
        day: "numeric",
        year: "numeric",
    });
}

function formatTime(value) {
    const d = toDate(value);
    if (!d) return "";
    return d.toLocaleTimeString("en-PH", {
        hour: "numeric",
        minute: "2-digit",
    });
}

function formatDateTime(value) {
    const d = toDate(value);
    if (!d) return "—";
    return d.toLocaleString("en-PH", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
    });
}

function formatDeadlineCell(value) {
    const d = toDate(value);
    if (!d) return "—";
    const time = formatTime(d);
    return `<div class="compliance-date-main">${escapeHtml(formatDate(d))}</div>${
        time ? `<div class="compliance-date-sub">${escapeHtml(time)}</div>` : ""
    }`;
}

const MAX_EVIDENCE_FILES = 5;
const MAX_EVIDENCE_BYTES = 5 * 1024 * 1024;
const EVIDENCE_EXT = new Set(["pdf", "docx", "jpg", "jpeg", "png"]);

function toDate(value) {
    if (!value) return null;
    if (typeof value?.toDate === "function") {
        try {
            return value.toDate();
        } catch {
            return null;
        }
    }
    if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
    if (typeof value === "object" && value.seconds != null) {
        return new Date(Number(value.seconds) * 1000);
    }
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
}

/** @param {string} decision */
function normalizeAdminDecision(decision) {
    const value = String(decision || "").toLowerCase().trim();
    if (!value) return "";
    if (value === "accepted" || value === "accept") return "accepted";
    if (value === "dismissed" || value === "dismiss") return "dismissed";
    if (value === "deactivate" || value === "deactivated") return "deactivated";
    if (value === "remove" || value === "removed") return "removed";
    return value;
}

/** @param {string} decision */
function adminDecisionLabel(decision) {
    switch (normalizeAdminDecision(decision)) {
        case "accepted":
            return "Corrective action accepted";
        case "dismissed":
            return "Report dismissed";
        case "deactivated":
            return "Content deactivated";
        case "removed":
            return "Content removed";
        default:
            return decision ? String(decision) : "";
    }
}

/** @param {ComplianceNotice} notice */
function decisionReasonInfo(notice) {
    const decision = normalizeAdminDecision(notice.adminDecision);
    const reason = String(
        notice.adminDecisionRemarks ||
            notice.dismissRemarks ||
            notice.decisionFindings ||
            ""
    ).trim();
    if (!decision) return { decision: "", label: "", reason: "" };
    if (decision === "dismissed") {
        return { decision, label: "Dismiss reason", reason };
    }
    if (decision === "deactivated" || decision === "removed") {
        return { decision, label: "Deactivation reason", reason };
    }
    return { decision, label: "Decision notes", reason };
}

/** @param {ComplianceNotice | null | undefined} notice */
function isResolvedCompliance(notice) {
    const raw = String(notice?.status || "").toLowerCase();
    if (raw === "resolved" || raw === "reviewed" || raw === "closed_resolved") return true;
    const decision = normalizeAdminDecision(notice?.adminDecision);
    return decision === "accepted" || decision === "deactivated" || decision === "removed";
}

/** Organization action status for the table (not admin decision). */
/** @param {ComplianceNotice} notice */
function orgActionStatus(notice) {
    if (isResolvedCompliance(notice)) return "resolved";
    const raw = String(notice.status || "awaiting_response").toLowerCase();
    if (raw === "responded" || raw === "response_received") return "responded";
    if (raw === "overdue") return "overdue";
    if (raw !== "awaiting_response") {
        // Fall through for unknown values, still check deadline.
    }
    const deadline = toDate(notice.deadlineAt);
    if (
        (raw === "awaiting_response" || !raw) &&
        deadline &&
        deadline.getTime() < Date.now()
    ) {
        return "overdue";
    }
    if (raw === "awaiting_response" || !raw) return "awaiting_response";
    return "awaiting_response";
}

let canSubmitComplianceResponse = false;

/** @param {ComplianceNotice} notice */
function canRespondToNotice(notice) {
    if (!canSubmitComplianceResponse) return false;
    if (normalizeAdminDecision(notice.adminDecision)) return false;
    const status = orgActionStatus(notice);
    return status === "awaiting_response" || status === "overdue";
}

function statusPill(status) {
    const map = {
        awaiting_response: {
            label: "Awaiting response",
            className: "mission-status--awaiting",
        },
        responded: { label: "Responded", className: "mission-status--responded" },
        resolved: { label: "Resolved", className: "mission-status--resolved" },
        overdue: { label: "Overdue", className: "mission-status--overdue" },
    };
    const meta = map[status] || {
        label: status || "Unknown",
        className: "mission-status--awaiting",
    };
    return `<span class="mission-status ${meta.className}" role="status">${escapeHtml(meta.label)}</span>`;
}

function typeLabel(type) {
    if (type === "warning") return "Warning";
    if (type === "reply") return "Reply";
    return "Notice";
}

function statusBadgeClass(status) {
    if (status === "resolved") return "cmp-status-badge--resolved";
    if (status === "responded") return "cmp-status-badge--responded";
    if (status === "overdue") return "cmp-status-badge--overdue";
    return "cmp-status-badge--awaiting";
}

function statusText(status) {
    if (status === "resolved") return "Resolved";
    if (status === "responded") return "Responded";
    if (status === "overdue") return "Overdue";
    return "Awaiting response";
}

/** @param {ComplianceNotice} notice */
function targetHref(notice) {
    if (!notice.targetId) return "";
    if (notice.targetType === "campaign") {
        return `/donation/campaigns/${encodeURIComponent(notice.targetId)}`;
    }
    if (notice.targetType === "mission") {
        return `/missions/details?id=${encodeURIComponent(notice.targetId)}`;
    }
    return "";
}

function noticeTimeMs(notice) {
    return toDate(notice?.createdAt)?.getTime() || 0;
}

/** One row per report: warning, follow-ups, and responses stay together. */
function buildReportThreads(notices) {
    /** @type {Map<string, ComplianceNotice[]>} */
    const groups = new Map();
    for (const notice of notices) {
        const key = String(notice.reportId || notice.id || "").trim() || notice.id;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(notice);
    }

    const threads = [];
    for (const [threadKey, items] of groups) {
        const messages = [...items].sort((a, b) => noticeTimeMs(a) - noticeTimeMs(b));
        const latest = messages[messages.length - 1];
        const resolved = messages.some((item) => isResolvedCompliance(item));
        const latestStatus = resolved ? "resolved" : orgActionStatus(latest);
        const latestOpen = latestStatus === "awaiting_response" || latestStatus === "overdue";
        const focus = latest;
        const firstWarning = messages.find((item) => item.type === "warning");
        threads.push({
            ...focus,
            status: resolved ? "resolved" : focus.status,
            threadKey,
            messages,
            replyNotice: latestOpen ? latest : null,
            type: firstWarning?.type || messages[0]?.type || focus.type,
            reportDisplayId:
                messages.find((item) => item.reportDisplayId)?.reportDisplayId ||
                focus.reportDisplayId,
            reportCreatedAt:
                messages.find((item) => item.reportCreatedAt)?.reportCreatedAt ||
                focus.reportCreatedAt ||
                null,
            targetName:
                messages.find((item) => item.targetName)?.targetName || focus.targetName,
            createdAt: messages[0]?.createdAt || focus.createdAt,
        });
    }

    threads.sort((a, b) => noticeTimeMs(b.messages[b.messages.length - 1]) - noticeTimeMs(a.messages[a.messages.length - 1]));
    return threads;
}

function evidenceListHtml(files) {
    const list = Array.isArray(files) ? files : [];
    if (!list.length) return "";
    return `<ul class="cmp-evidence-list">${list
        .map((file) => {
            const name = escapeHtml(file?.name || "Attachment");
            const url = String(file?.url || "").trim();
            return url
                ? `<li><button type="button" class="cmp-doc-view" data-doc-url="${escapeHtml(url)}" data-doc-name="${name}">${name}</button></li>`
                : `<li>${name}</li>`;
        })
        .join("")}</ul>`;
}

function threadMessageHtml(notice) {
    const title =
        notice.type === "warning"
            ? "Warning"
            : notice.type === "reply"
              ? "Follow-up"
              : "Notice";
    const parts = [];
    if (notice.message) parts.push(notice.message);
    if (notice.type === "warning" && notice.correctiveAction) {
        parts.push(`Corrective action: ${notice.correctiveAction}`);
    }
    if (notice.requestDocuments) parts.push("Supporting documents requested.");
    const when = formatDateTime(toDate(notice.createdAt));
    const responseText = String(notice.responseMessage || "").trim();
    const responseWhen = formatDateTime(toDate(notice.responseAt));
    const responseBlock = responseText
        ? `<div class="cmp-thread-item cmp-thread-item--response">
        <div class="cmp-thread-item__head">
          <span>Organization response</span>
          <span class="cmp-thread-item__meta">${escapeHtml(responseWhen === "—" ? "" : responseWhen)}</span>
        </div>
        <p class="cmp-thread-item__body">${escapeHtml(responseText)}</p>
        ${evidenceListHtml(notice.responseEvidence)}
      </div>`
        : "";
    return `<div class="cmp-thread-item">
      <div class="cmp-thread-item__head">
        <span>${escapeHtml(title)}</span>
        <span class="cmp-thread-item__meta">${escapeHtml(when === "—" ? "" : when)}</span>
      </div>
      <p class="cmp-thread-item__body">${escapeHtml(parts.join("\n\n") || "—")}</p>
    </div>${responseBlock}`;
}

function paintStats(rows) {
    const root = document.getElementById("orgComplianceStats");
    if (!root) return;
    let awaiting = 0;
    let overdue = 0;
    let responded = 0;
    let resolved = 0;
    rows.forEach((row) => {
        const status = orgActionStatus(row);
        if (status === "resolved") resolved += 1;
        else if (status === "responded") responded += 1;
        else if (status === "overdue") overdue += 1;
        else awaiting += 1;
    });
    const cards = [
        { title: "Awaiting response", value: awaiting, icon: "bi-hourglass-split" },
        { title: "Overdue", value: overdue, icon: "bi-exclamation-triangle" },
        { title: "Responded", value: responded, icon: "bi-chat-left-text" },
        { title: "Resolved", value: resolved, icon: "bi-check-circle" },
        { title: "Total notices", value: rows.length, icon: "bi-list-check" },
    ];
    root.innerHTML = cards
        .map(
            (card) => `<div class="stat-card">
        <div class="stat-card-header">
          <span class="stat-card-title">${escapeHtml(card.title)}</span>
          <p class="stat-card-value">${escapeHtml(String(card.value))}</p>
          <div class="stat-card-icon" aria-hidden="true"><i class="bi ${card.icon}"></i></div>
        </div>
      </div>`
        )
        .join("");
}

/** @returns {Array<ComplianceNotice & {threadKey: string, messages: ComplianceNotice[], replyNotice: ComplianceNotice | null}>} */
function filteredNotices() {
    const q = String(searchQuery || "").trim().toLowerCase();
    return buildReportThreads(allNotices).filter((notice) => {
        const status = orgActionStatus(notice);
        if (statusFilter !== "all" && status !== statusFilter) return false;
        if (!q) return true;
        const hay = [
            notice.reportDisplayId,
            notice.targetName,
            notice.type,
            notice.adminDecision,
            notice.adminDecisionRemarks,
            adminDecisionLabel(notice.adminDecision),
            ...(notice.messages || []).flatMap((item) => [
                item.message,
                item.correctiveAction,
                item.responseMessage,
                item.type,
            ]),
        ]
            .join(" ")
            .toLowerCase();
        return hay.includes(q);
    }).sort((a, b) =>
        compareDateMs(
            parseSortableDateMs(a.reportCreatedAt),
            parseSortableDateMs(b.reportCreatedAt),
            dateSortDir
        )
    );
}

async function loadNotices() {
    const tbody = document.getElementById("orgComplianceBody");
    if (!tbody || !orgId) return;

    tbody.innerHTML = `<tr><td colspan="7"><div class="missions-empty"><i class="bi bi-arrow-repeat"></i><h4>Loading notices…</h4></div></td></tr>`;

    try {
        const snap = await getDocs(
            query(
                collection(db, "organizations", orgId, "compliance_notices"),
                orderBy("createdAt", "desc")
            )
        );
        allNotices = snap.docs.map((d) => {
            const data = d.data() || {};
            return {
                id: d.id,
                reportId: String(data.reportId || ""),
                reportDisplayId: String(data.reportDisplayId || ""),
                reportCreatedAt: data.reportCreatedAt || null,
                noticeId: String(data.noticeId || d.id),
                type: String(data.type || "clarification"),
                message: String(data.message || ""),
                correctiveAction: String(data.correctiveAction || ""),
                deadlineAt: data.deadlineAt,
                deadlineDays: Number(data.deadlineDays || 0),
                requestDocuments: Boolean(data.requestDocuments),
                status: String(data.status || "awaiting_response"),
                targetId: String(data.targetId || ""),
                targetType: String(data.targetType || ""),
                targetName: String(data.targetName || ""),
                createdAt: data.createdAt,
                responseMessage: String(data.responseMessage || ""),
                responseAt: data.responseAt || null,
                responseEvidence: Array.isArray(data.responseEvidence)
                    ? data.responseEvidence
                    : [],
                adminDecision: String(data.adminDecision || ""),
                adminDecisionRemarks: String(data.adminDecisionRemarks || ""),
                dismissRemarks: String(data.dismissRemarks || ""),
                decisionFindings: String(data.decisionFindings || ""),
                adminDecisionAt: data.adminDecisionAt || null,
            };
        });

        allNotices = await enrichNoticesWithReportDecisions(allNotices);
        paintStats(buildReportThreads(allNotices));
        ensurePagination();
        tablePagination?.resetPage();
        tablePagination?.paint();
    } catch (err) {
        console.error("[ERROR] Failed to load compliance notices:", err);
        allNotices = [];
        paintStats([]);
        tbody.innerHTML = `<tr><td colspan="7"><div class="missions-empty">
          <i class="bi bi-exclamation-circle"></i>
          <h4>Could not load notices</h4>
          <p>${escapeHtml(err?.message || "Something went wrong.")}</p>
          <button type="button" class="mission-action-btn" id="orgComplianceRetry" style="margin-top:0.85rem">Try again</button>
        </div></td></tr>`;
        document
            .getElementById("orgComplianceRetry")
            ?.addEventListener("click", () => void loadNotices());
        await orgAlert(err?.message || "Failed to load notices", {
            title: "Load failed",
        });
    }
}

/**
 * Fill missing admin decision / reason from the parent report document.
 * @param {ComplianceNotice[]} notices
 * @returns {Promise<ComplianceNotice[]>}
 */
async function enrichNoticesWithReportDecisions(notices) {
    const reportIds = [
        ...new Set(
            notices
                .map((n) => n.reportId)
                .filter((id) => Boolean(String(id || "").trim()))
        ),
    ];
    if (!reportIds.length) return notices;

    /** @type {Map<string, Record<string, unknown>>} */
    const reportMap = new Map();
    await Promise.all(
        reportIds.map(async (reportId) => {
            try {
                const snap = await getDoc(doc(db, "reports", reportId));
                if (snap.exists()) reportMap.set(reportId, snap.data() || {});
            } catch (err) {
                console.warn("[WARN] Could not load report decision:", reportId, err);
            }
        })
    );

    return notices.map((notice) => {
        const report = reportMap.get(notice.reportId);
        if (!report) return notice;
        const decision = String(notice.adminDecision || report.decision || "");
        const reportStatus = String(report.status || "").toLowerCase();
        const reportResolved =
            reportStatus === "resolved" ||
            reportStatus === "reviewed" ||
            reportStatus === "closed_resolved";
        const remarks = String(
            notice.adminDecisionRemarks ||
                notice.dismissRemarks ||
                notice.decisionFindings ||
                report.dismissRemarks ||
                report.decisionFindings ||
                ""
        ).trim();
        return {
            ...notice,
            status: reportResolved ? "resolved" : notice.status,
            adminDecision: decision,
            adminDecisionRemarks: remarks,
            dismissRemarks: String(notice.dismissRemarks || report.dismissRemarks || ""),
            decisionFindings: String(
                notice.decisionFindings || report.decisionFindings || ""
            ),
            adminDecisionAt: notice.adminDecisionAt || report.reviewedAt || null,
            reportCreatedAt: notice.reportCreatedAt || report.createdAt || null,
            reportDisplayId: String(report.displayId || notice.reportDisplayId || "").trim(),
        };
    });
}

function ensurePagination() {
    if (tablePagination) return;
    tablePagination = createOrgTablePagination({
        getItems: () => filteredNotices(),
        renderPage: (pageItems) => renderTablePage(pageItems),
        pageSizeSelectId: "compliancePageSize",
        prevBtnId: "compliancePrevPage",
        nextBtnId: "complianceNextPage",
        pageInfoId: "compliancePageInfo",
        countTextId: "complianceCountText",
        noun: "notices",
        initialPageSize: 10,
    });
}

/** @param {ComplianceNotice[]} rows */
function renderTablePage(rows) {
    const tbody = document.getElementById("orgComplianceBody");
    if (!tbody) return;

    if (!rows.length) {
        const hasSearch = Boolean(String(searchQuery || "").trim());
        const title =
            hasSearch || statusFilter !== "all"
                ? "No matching notices"
                : "No compliance notices";
        const body =
            hasSearch || statusFilter !== "all"
                ? "Try another search or clear the filter."
                : "When Kalinga sends a compliance warning, it will appear here.";
        tbody.innerHTML = `<tr><td colspan="7"><div class="missions-empty">
          <i class="bi bi-inbox"></i>
          <h4>${escapeHtml(title)}</h4>
          <p>${escapeHtml(body)}</p>
        </div></td></tr>`;
        return;
    }

    tbody.innerHTML = rows
        .map((notice) => {
            const status = orgActionStatus(notice);
            const canRespond = canRespondToNotice(notice);
            const actionLabel = canRespond ? "Respond" : "View";
            return `<tr class="compliance-row" data-notice-id="${escapeHtml(notice.threadKey || notice.id)}" title="View details">
          <td class="col-date">${formatDeadlineCell(notice.reportCreatedAt)}</td>
          <td><span class="compliance-report-id">${escapeHtml(notice.reportDisplayId || notice.reportId || "—")}</span></td>
          <td><span class="compliance-type">${escapeHtml(typeLabel(notice.type))}</span></td>
          <td>
            <button type="button" class="compliance-content-link js-open-notice" data-notice-id="${escapeHtml(notice.threadKey || notice.id)}" title="View details">
              ${escapeHtml(notice.targetName || "—")}
            </button>
          </td>
          <td class="col-date">${formatDeadlineCell(notice.deadlineAt)}</td>
          <td class="col-status">${statusPill(status)}</td>
          <td class="col-actions text-nowrap">
            <button type="button" class="btn btn-sm btn-outline-info js-open-notice" data-notice-id="${escapeHtml(notice.threadKey || notice.id)}" title="${escapeHtml(actionLabel)} notice">
              ${escapeHtml(actionLabel)}
            </button>
          </td>
        </tr>`;
        })
        .join("");
}

function openNoticeFromId(id) {
    const key = String(id || "").trim();
    if (!key) return;
    const notice = buildReportThreads(allNotices).find(
        (item) => item.threadKey === key || item.id === key
    );
    if (notice) openNoticeModal(notice);
}

function renderTable({ keepPage = false } = {}) {
    ensurePagination();
    if (!keepPage) tablePagination?.resetPage();
    tablePagination?.paint({ keepPage });
}

/** @param {ComplianceNotice & {messages?: ComplianceNotice[], replyNotice?: ComplianceNotice | null}} notice */
function openNoticeModal(notice) {
    const messages = Array.isArray(notice.messages) && notice.messages.length
        ? notice.messages
        : [notice];
    activeNotice = notice.replyNotice || messages[messages.length - 1] || notice;
    const overlay = document.getElementById("orgComplianceModal");
    const title = document.getElementById("orgComplianceModalTitle");
    const badge = document.getElementById("orgComplianceModalStatusBadge");
    const kv = document.getElementById("orgComplianceModalKv");
    const form = document.getElementById("orgComplianceRespondForm");
    const respondedView = document.getElementById("orgComplianceRespondedView");
    const submitBtn = document.getElementById("orgComplianceSubmitBtn");
    const openTargetBtn = document.getElementById("orgComplianceOpenTargetBtn");
    const responseEl = document.getElementById("orgComplianceResponse");
    const evidenceEl = document.getElementById("orgComplianceEvidence");
    const err = document.getElementById("orgComplianceFormError");
    const docsOptional = document.getElementById("orgComplianceEvidenceOptional");
    const reasonCallout = document.getElementById("orgComplianceReasonCallout");

    if (!overlay || !kv) return;

    const status = orgActionStatus(notice);
    const canRespond = canRespondToNotice(notice);
    const href = targetHref(notice);
    const decisionLabel = adminDecisionLabel(notice.adminDecision);
    const reasonInfo = decisionReasonInfo(notice);
    const adminDecisionHost = document.getElementById("orgComplianceAdminDecisionView");

    if (title) {
        title.textContent = `Report ${notice.reportDisplayId || ""}`.trim() || "Notice";
    }
    if (badge) {
        badge.textContent = statusText(status);
        badge.className = `cmp-status-badge ${statusBadgeClass(status)}`;
    }

    const rows = [
        ["Reported content", notice.targetName || "—"],
        ["Date reported", formatDateTime(toDate(notice.reportCreatedAt))],
        ["Report type", notice.targetType === "campaign" ? "Campaign" : "Mission"],
        ["Notice type", typeLabel(notice.type)],
        [
            "Deadline",
            formatDateTime(toDate(notice.deadlineAt)) ||
                (notice.deadlineDays ? `${notice.deadlineDays} day(s)` : "—"),
        ],
    ];
    if (notice.requestDocuments) {
        rows.push(["Documents", "Supporting documents requested"]);
    }

    kv.innerHTML = rows
        .map(
            ([label, value]) => `<div class="cmp-kv-row">
        <div class="cmp-kv-label">${escapeHtml(label)}</div>
        <div class="cmp-kv-value">${escapeHtml(value)}</div>
      </div>`
        )
        .join("");

    const threadHost = document.getElementById("orgComplianceThread");
    if (threadHost) {
        threadHost.hidden = false;
        threadHost.innerHTML = `<div class="cmp-thread">${messages.map((item) => threadMessageHtml(item)).join("")}</div>`;
    }
    if (reasonCallout) reasonCallout.hidden = true;

    if (adminDecisionHost) {
        if (decisionLabel && reasonInfo.decision !== "dismissed") {
            const decidedAt = formatDateTime(toDate(notice.adminDecisionAt));
            const reasonBlock =
                reasonInfo.decision === "deactivated" ||
                reasonInfo.decision === "removed" ||
                reasonInfo.reason
                    ? `<div class="cmp-decision-box" data-decision="${escapeHtml(reasonInfo.decision || "accepted")}">
              <div class="cmp-decision-box__label">${escapeHtml(reasonInfo.label || "Decision notes")}</div>
              <div class="cmp-decision-box__body">${escapeHtml(reasonInfo.reason || "No reason provided.")}</div>
            </div>`
                    : "";
            adminDecisionHost.hidden = false;
            adminDecisionHost.innerHTML = `
          <h3 class="cmp-modal-section-title">Admin response</h3>
          <div class="cmp-response-box">
            <strong>${escapeHtml(decisionLabel)}</strong>
            ${decidedAt && decidedAt !== "—" ? `<div class="cmp-form-hint" style="margin-top:0.35rem">Decided on ${escapeHtml(decidedAt)}</div>` : ""}
          </div>
          ${reasonBlock}`;
        } else {
            adminDecisionHost.hidden = true;
            adminDecisionHost.innerHTML = "";
        }
    }

    if (err) err.textContent = "";
    if (responseEl) responseEl.value = "";
    if (evidenceEl) evidenceEl.value = "";
    if (docsOptional) {
        docsOptional.textContent = notice.requestDocuments ? "(required)" : "(optional)";
    }

    if (form) form.hidden = !canRespond;
    if (respondedView) respondedView.hidden = true;
    if (submitBtn) submitBtn.hidden = !canRespond;

    if (openTargetBtn) {
        if (href) {
            openTargetBtn.href = href;
            openTargetBtn.hidden = false;
        } else {
            openTargetBtn.removeAttribute("href");
            openTargetBtn.hidden = true;
        }
    }

    overlay.removeAttribute("hidden");
    overlay.classList.add("is-open");
}

function closeNoticeModal() {
    const overlay = document.getElementById("orgComplianceModal");
    if (!overlay) return;
    overlay.classList.remove("is-open");
    overlay.setAttribute("hidden", "");
    activeNotice = null;
}

/** @param {FileList | File[]} files */
function validateEvidenceFiles(files, required) {
    const list = Array.from(files || []);
    if (required && !list.length) {
        return "Supporting documents are required for this notice.";
    }
    if (list.length > MAX_EVIDENCE_FILES) {
        return `You can attach up to ${MAX_EVIDENCE_FILES} files.`;
    }
    for (const file of list) {
        const ext = String(file.name || "")
            .split(".")
            .pop()
            ?.toLowerCase();
        if (!ext || !EVIDENCE_EXT.has(ext)) {
            return "Evidence must be PDF, DOCX, JPG, or PNG.";
        }
        if (file.size > MAX_EVIDENCE_BYTES) {
            return `"${file.name}" is larger than 5MB.`;
        }
    }
    return "";
}

/** @param {File[]} files */
async function uploadEvidence(files) {
    /** @type {Array<{name: string, url: string, format: string, publicId?: string, resourceType?: string}>} */
    const uploaded = [];
    for (const file of files) {
        const ext = String(file.name || "")
            .split(".")
            .pop()
            ?.toLowerCase();
        const isImage = ext === "jpg" || ext === "jpeg" || ext === "png";
        const result = await uploadFileToCloudinary(file, {
            folder: `kalinga/organizations/${orgId}/compliance`,
            resourceType: isImage ? "image" : "raw",
            maxBytes: MAX_EVIDENCE_BYTES,
            tags: ["compliance", "evidence"],
        });
        uploaded.push({
            name: file.name,
            url: result.url || "",
            format: result.format || ext || "",
            publicId: result.publicId || "",
            resourceType: result.resourceType || (isImage ? "image" : "raw"),
        });
    }
    return uploaded;
}

async function submitResponse() {
    const notice = activeNotice;
    if (!notice || !orgId) return;

    const responseEl = document.getElementById("orgComplianceResponse");
    const evidenceEl = document.getElementById("orgComplianceEvidence");
    const err = document.getElementById("orgComplianceFormError");
    const submitBtn = document.getElementById("orgComplianceSubmitBtn");
    const message = String(responseEl?.value || "").trim();

    if (!message) {
        if (err) err.textContent = "Response is required.";
        responseEl?.focus();
        return;
    }

    const files = Array.from(evidenceEl?.files || []);
    const fileError = validateEvidenceFiles(files, notice.requestDocuments);
    if (fileError) {
        if (err) err.textContent = fileError;
        return;
    }
    if (err) err.textContent = "";

    if (!notice.reportId || !notice.noticeId) {
        if (err) err.textContent = "This notice is missing report linkage.";
        return;
    }

    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Submitting…";
    }

    try {
        const evidence = files.length ? await uploadEvidence(files) : [];
        const actor = auth.currentUser;
        const responsePayload = {
            responseStatus: "responded",
            responseAt: serverTimestamp(),
            responseMessage: message,
            responseEvidence: evidence,
            respondedBy: actor?.email || actor?.uid || "",
            respondedByUid: actor?.uid || "",
        };

        await updateDoc(
            doc(db, "reports", notice.reportId, "notices", notice.noticeId),
            responsePayload
        );

        await updateDoc(doc(db, "organizations", orgId, "compliance_notices", notice.id), {
            status: "responded",
            responseAt: serverTimestamp(),
            responseMessage: message,
            responseEvidence: evidence,
            respondedBy: responsePayload.respondedBy,
            respondedByUid: responsePayload.respondedByUid,
        });

        closeNoticeModal();
        await orgAlert("Your response was submitted.", { title: "Response sent" });
        await loadNotices();
    } catch (e) {
        console.error("[ERROR] Submit compliance response failed:", e);
        if (err) err.textContent = e?.message || "Could not submit response.";
        await orgAlert(e?.message || "Could not submit your response.", {
            title: "Submit failed",
        });
    } finally {
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = "Submit response";
        }
    }
}

function wireUi() {
    wireDateSortHeader(document.getElementById("complianceDateSortHeader"), {
        getDir: () => dateSortDir,
        setDir: (dir) => {
            dateSortDir = dir === "asc" ? "asc" : "desc";
        },
        onSort: () => renderTable({ keepPage: true }),
    });

    document
        .getElementById("orgComplianceStatusFilter")
        ?.addEventListener("change", (e) => {
            statusFilter = e.target?.value || "all";
            renderTable();
        });

    let searchTimer = null;
    document.getElementById("orgComplianceBody")?.addEventListener("click", (e) => {
        const row = e.target.closest("tr[data-notice-id]");
        if (!row) return;
        openNoticeFromId(row.getAttribute("data-notice-id"));
    });

    document.getElementById("orgComplianceSearch")?.addEventListener("input", (e) => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => {
            searchQuery = e.target?.value || "";
            renderTable();
        }, 250);
    });

    document
        .getElementById("orgComplianceModalClose")
        ?.addEventListener("click", closeNoticeModal);
    document
        .getElementById("orgComplianceModalCloseX")
        ?.addEventListener("click", closeNoticeModal);
    document.getElementById("orgComplianceModal")?.addEventListener("click", (e) => {
        if (e.target === e.currentTarget) closeNoticeModal();
    });
    document
        .getElementById("orgComplianceSubmitBtn")
        ?.addEventListener("click", () => void submitResponse());

    document
        .getElementById("orgComplianceSubmittedEvidence")
        ?.addEventListener("click", (e) => {
            const btn = e.target?.closest?.(".cmp-doc-view");
            if (!btn) return;
            e.preventDefault();
            const sourceUrl = String(btn.getAttribute("data-doc-url") || "").trim();
            if (!sourceUrl) return;
            const name = String(
                btn.getAttribute("data-doc-name") || btn.textContent || "document"
            ).trim();
            void openDocumentForView(sourceUrl, name);
        });

    document.addEventListener("keydown", (e) => {
        if (e.key !== "Escape") return;
        if (document.getElementById("kalingaDocViewer")?.classList.contains("is-open")) {
            return;
        }
        const overlay = document.getElementById("orgComplianceModal");
        if (overlay?.classList.contains("is-open")) closeNoticeModal();
    });
}

wireUi();

onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.href = "/organization/login";
        return;
    }
    if (!(await assertOrgVerified(user))) return;
    const access = await requireOrgPageAccess(user);
    if (!access) return;
    if (!sessionCan(access.session, "compliance")) {
        blockPageContent(
            "Your account does not include Compliance Notices access. Ask the organization owner to update your rights."
        );
        return;
    }
    canSubmitComplianceResponse = sessionCan(access.session, "compliance", "respond");
    orgId = access.actor.uid;
    await loadNotices();
});
