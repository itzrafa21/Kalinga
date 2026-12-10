import { auth, db } from "./firebase.js";
import "./admin-theme.js";
import { adminAlert } from "./admin-dialog.js";
import { onAuthStateChanged } from "firebase/auth";
import {
    deleteDoc,
    deleteField,
    doc,
    getDoc,
    serverTimestamp,
    setDoc,
    updateDoc,
} from "firebase/firestore";
import {
    computeMissionPointsPayload,
    computeMissionDurationHours,
    resolveMissionPoints,
} from "./mission-type-points.js";
import { resolveMissionDisplayStatus } from "./mission-status.js";
import { fetchOrganizationDisplayName } from "./org-verification.js";
import {
    normalizeMissionDocuments,
    preferredDocumentViewUrl,
    buildDocumentViewHref,
    openDocumentForView,
} from "./cloudinary-upload.js";
import {
    ADMIN_CACHE_KEYS,
    invalidateAdminCache,
    readAdminCache,
    writeAdminCache,
} from "./admin-data-cache.js";
import {
    ORG_CACHE_KEYS,
    invalidateOrgCache,
    missionDetailCacheKey,
} from "./org-data-cache.js";

const missionId = document.body.dataset.missionId || "";

function missionAdminDetailKey() {
    return `mission-detail:${missionId}`;
}

function detailBodyReady(bodyId) {
    const body = document.getElementById(bodyId);
    if (!body || body.hidden) return false;
    const html = body.innerHTML || "";
    if (!html.trim()) return false;
    return !html.toLowerCase().includes("loading mission");
}

function detailPageRoot(body) {
    return body?.closest?.(".org-page") || body;
}

function mountDetailTabsInToolbar(body) {
    const page = detailPageRoot(body);
    const toolbar = page?.querySelector?.(".org-detail-toolbar");
    if (!body || !toolbar) return;
    const tabs = body.querySelector(".org-detail-tabs");
    if (!tabs) return;
    toolbar.querySelectorAll(".org-detail-tabs").forEach((el) => {
        if (el !== tabs) el.remove();
    });
    const slot = toolbar.querySelector(".page-back-slot");
    if (slot) toolbar.insertBefore(tabs, slot);
    else toolbar.prepend(tabs);
}

function cachedDetailBodyHtml(body) {
    if (!body) return "";
    const page = detailPageRoot(body);
    const toolbarTabs = page?.querySelector?.(".org-detail-toolbar .org-detail-tabs");
    const panelsHtml = body.innerHTML || "";
    if (!toolbarTabs || body.contains(toolbarTabs)) return panelsHtml;
    return toolbarTabs.outerHTML + panelsHtml;
}

function persistMissionDetail(mission, orgDisplayName) {
    const body = document.getElementById("missionPageBody");
    const actions = document.getElementById("missionPageActions");
    const bodyHtml = cachedDetailBodyHtml(body);
    if (!bodyHtml.trim() || bodyHtml.toLowerCase().includes("loading mission")) return;
    writeAdminCache(missionAdminDetailKey(), {
        bodyHtml,
        actionsHtml: actions?.innerHTML || "",
        record: { mission, orgDisplayName },
    });
}

function bindMissionPage() {
    const body = document.getElementById("missionPageBody");
    if (body) {
        mountDetailTabsInToolbar(body);
        const page = detailPageRoot(body);
        const activeTab =
            page.querySelector(".org-detail-tab.active")?.getAttribute("data-org-tab") ||
            "mission";
        wireDetailTabs(page, activeTab);
        wireMissionDocumentsDownloads(body);
    }
    document.getElementById("missionApproveBtn")?.addEventListener("click", approveMission);
    document.getElementById("missionRejectBtn")?.addEventListener("click", openRejectModal);
}

function escapeHtml(text) {
    return String(text ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function isAdminEmail(email) {
    const value = String(email || "");
    return value.includes("@admin.kalinga.com") || value.includes("admin@");
}

function showText(value) {
    const text = String(value ?? "").trim();
    return text ? escapeHtml(text) : "—";
}

function detailRow(iconClass, label, valueHtml, { fullWidth = false } = {}) {
    return `
        <div class="org-detail-row${fullWidth ? " org-detail-row--full" : ""}">
            <div class="org-detail-row__icon"><i class="fas ${iconClass}"></i></div>
            <div class="org-detail-row__content">
                <span class="org-detail-row__label">${escapeHtml(label)}</span>
                <span class="org-detail-row__value">${valueHtml}</span>
            </div>
        </div>`;
}

function fieldsPanel(title, rowsHtml) {
    return `
        <h3 class="org-detail-panel__title">${escapeHtml(title)}</h3>
        <div class="org-fields">
            ${rowsHtml}
        </div>`;
}

function formatMissionDateLabel(value) {
    const raw = String(value || "").trim();
    if (!raw) return "—";
    const iso = raw.slice(0, 10);
    const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T12:00:00` : raw);
    if (Number.isNaN(d.getTime())) return escapeHtml(raw);
    return escapeHtml(
        d.toLocaleDateString(undefined, {
            month: "long",
            day: "numeric",
            year: "numeric",
        })
    );
}

function formatMissionTimeLabel(value) {
    const raw = String(value || "").trim();
    if (!raw) return "";
    if (/am|pm/i.test(raw)) return escapeHtml(raw);
    const match = raw.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
    if (!match) return escapeHtml(raw);
    let h = parseInt(match[1], 10);
    const minutes = match[2];
    if (Number.isNaN(h) || h < 0 || h > 23) return escapeHtml(raw);
    const period = h >= 12 ? "PM" : "AM";
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return escapeHtml(`${h12}:${minutes} ${period}`);
}

function formatDurationLabel(mission) {
    const hours =
        Number(mission?.durationHours) || computeMissionDurationHours(mission) || 0;
    if (!hours || hours <= 0) return "—";
    const totalMin = Math.round(hours * 60);
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    if (h && m) return `${h}h ${m}m`;
    if (h) return `${h} hour${h !== 1 ? "s" : ""}`;
    return `${m} min`;
}

function wireDetailTabs(root, initialTab = "mission") {
    const tabs = Array.from(root.querySelectorAll("[data-org-tab]"));
    const panels = Array.from(root.querySelectorAll("[data-org-panel]"));
    if (!tabs.length || !panels.length) return;

    const activate = (key) => {
        tabs.forEach((tab) => {
            const active = tab.getAttribute("data-org-tab") === key;
            tab.classList.toggle("active", active);
            tab.setAttribute("aria-selected", active ? "true" : "false");
        });
        panels.forEach((panel) => {
            panel.hidden = panel.getAttribute("data-org-panel") !== key;
        });
    };

    tabs.forEach((tab) => {
        tab.addEventListener("click", () => {
            activate(tab.getAttribute("data-org-tab") || initialTab);
        });
    });

    const hasInitial = tabs.some((tab) => tab.getAttribute("data-org-tab") === initialTab);
    activate(hasInitial ? initialTab : tabs[0].getAttribute("data-org-tab") || initialTab);
}

function wireMissionDocumentsDownloads(root) {
    if (!root || root.dataset.docViewWired === "1") return;
    root.dataset.docViewWired = "1";
    root.addEventListener("click", (event) => {
        const link = event.target.closest(
            "a.md-doc-link, a.org-doc-view, a.mission-doc-link, button.md-doc-link, button.org-doc-view, button.mission-hero-banner"
        );
        if (!link || !root.contains(link)) return;
        const sourceUrl = String(link.getAttribute("data-doc-url") || "").trim();
        if (!sourceUrl) return;
        event.preventDefault();
        const name = String(
            link.getAttribute("data-doc-name") || link.textContent || "document"
        ).trim();
        openDocumentForView(sourceUrl, name);
    });
}

function formatSubmittedAt(mission) {
    const submitted = mission.submittedAt || mission.createdAt;
    if (submitted?.toDate) return escapeHtml(submitted.toDate().toLocaleString());
    if (submitted) {
        const date = new Date(submitted);
        if (!Number.isNaN(date.getTime())) return escapeHtml(date.toLocaleString());
    }
    return "—";
}

function resolveMissionImageSrc(mission) {
    const candidates = [
        mission?.missionImage,
        mission?.imageUrl,
        mission?.image,
        mission?.coverImage,
        mission?.photoURL,
    ];
    for (const candidate of candidates) {
        const value = String(candidate || "").trim();
        if (
            value.startsWith("data:image/") ||
            /^https?:\/\//i.test(value) ||
            value.startsWith("//")
        ) {
            return value.startsWith("//") ? `https:${value}` : value;
        }
    }
    return "";
}

function missionImageDownloadHtml(mission) {
    const href = resolveMissionImageSrc(mission);
    if (!href) return "";
    const fileName = "mission-image.jpg";
    return `
        <button type="button" class="mission-hero-banner" data-doc-url="${escapeHtml(href)}" data-doc-name="${escapeHtml(fileName)}" title="Click to view full image">
            <img src="${escapeHtml(href)}" alt="Mission image" loading="lazy">
        </button>`;
}

function missionHeroCardHtml(mission) {
    const imageHtml = missionImageDownloadHtml(mission);
    const description = String(mission?.description || "").trim();
    if (!imageHtml && !description) return "";
    return `
        <div class="mission-hero-card org-detail-row--full">
            ${imageHtml || ""}
            <div class="mission-hero-description">
                <span class="org-identity-label">About</span>
                <p>${description ? escapeHtml(description) : "—"}</p>
            </div>
        </div>`;
}

function formatDocumentSize(bytes) {
    const size = Number(bytes) || 0;
    if (size <= 0) return "";
    if (size < 1024) return `${size} B`;
    if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
    return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function setStatus(message, isError = false) {
    const status = document.getElementById("missionPageStatus");
    const body = document.getElementById("missionPageBody");
    const footer = document.getElementById("missionPageFooter");
    if (body) body.hidden = true;
    if (footer) footer.hidden = true;
    if (!status) return;
    status.hidden = false;
    status.textContent = message;
    status.classList.toggle("is-error", isError);
}

function openOverlay(id) {
    const overlay = document.getElementById(id);
    if (!overlay) return;
    overlay.hidden = false;
    overlay.classList.add("is-open");
}

function closeOverlay(id) {
    const overlay = document.getElementById(id);
    if (!overlay) return;
    overlay.hidden = true;
    overlay.classList.remove("is-open");
}

async function loadMissionSnap() {
    const urlOrgId = String(
        new URLSearchParams(window.location.search).get("orgId") || ""
    ).trim();

    const submissionSnap = await getDoc(doc(db, "mission_submissions", missionId));
    const submissionData = submissionSnap.exists() ? submissionSnap.data() : null;
    const orgId = String(
        urlOrgId ||
            submissionData?.orgId ||
            submissionData?.organizationId ||
            ""
    ).trim();

    // Prefer the live org mission (canonical after approval).
    if (orgId) {
        try {
            const liveSnap = await getDoc(
                doc(db, "organizations", orgId, "missions", missionId)
            );
            if (liveSnap.exists()) {
                return {
                    exists: () => true,
                    id: liveSnap.id,
                    data: () => ({
                        ...(submissionData || {}),
                        ...liveSnap.data(),
                        orgId,
                        organizationId: orgId,
                    }),
                };
            }
        } catch (err) {
            console.warn("[WARN] live org mission:", err);
        }

        try {
            const historySnap = await getDoc(
                doc(db, "organizations", orgId, "history", missionId)
            );
            if (historySnap.exists()) {
                return {
                    exists: () => true,
                    id: historySnap.id,
                    data: () => ({
                        ...(submissionData || {}),
                        ...historySnap.data(),
                        orgId,
                        organizationId: orgId,
                        inHistory: true,
                    }),
                };
            }
        } catch (err) {
            console.warn("[WARN] history mission:", err);
        }
    }

    return submissionSnap;
}

function renderMission(mission, orgDisplayName) {
    const statusLabel = resolveMissionDisplayStatus(mission);
    const statusKey = statusLabel.toLowerCase();
    const orgHtml = mission.orgId
        ? `<a href="/admin/organizations/${encodeURIComponent(mission.orgId)}">${escapeHtml(orgDisplayName)}</a>`
        : escapeHtml(orgDisplayName);
    const donation = mission.donationDetails || {};
    const hasDonations = Boolean(mission.makeDonations);
    const hasReview = statusKey === "rejected";
    const points = resolveMissionPoints(mission);
    const startTime = formatMissionTimeLabel(mission.startTime || mission.start_time);
    const endTime = formatMissionTimeLabel(mission.endTime || mission.end_time);
    const timeRange =
        startTime && endTime ? `${startTime} – ${endTime}` : startTime || endTime || "—";

    const docs = normalizeMissionDocuments(mission.documents).filter((d) => {
        const url = String(d?.url || "").trim();
        return url && (/^https?:\/\//i.test(url) || url.startsWith("data:"));
    });

    const missionRows = [
        missionHeroCardHtml(mission),
        detailRow("fa-flag", "Mission Name", showText(mission.missionName || mission.name)),
        detailRow("fa-building", "Organization", orgHtml),
        detailRow("fa-tag", "Type", showText(mission.type || "General")),
        detailRow(
            "fa-info-circle",
            "Status",
            `<span class="org-status-badge ${escapeHtml(statusKey)}">${escapeHtml(statusLabel)}</span>`
        ),
        detailRow(
            "fa-star",
            "Points",
            points ? escapeHtml(String(points)) : "—"
        ),
        detailRow("fa-hourglass-half", "Duration", escapeHtml(formatDurationLabel(mission))),
        detailRow("fa-calendar", "Start date", formatMissionDateLabel(mission.date)),
        detailRow(
            "fa-calendar-check",
            "End date",
            formatMissionDateLabel(mission.endDate || mission.date)
        ),
        detailRow("fa-clock", "Time", timeRange),
        detailRow("fa-map-marker-alt", "Location", showText(mission.location), {
            fullWidth: true,
        }),
        detailRow(
            "fa-circle-notch",
            "Coverage radius",
            (() => {
                const meters = Number(mission.coverageRadiusMeters);
                if (!Number.isFinite(meters) || meters <= 0) return "—";
                if (meters >= 1000 && meters % 1000 === 0) {
                    return escapeHtml(`${meters / 1000} km`);
                }
                if (meters >= 1000) {
                    return escapeHtml(`${(meters / 1000).toFixed(1)} km`);
                }
                return escapeHtml(`${Math.round(meters)} m`);
            })()
        ),
        detailRow("fa-paper-plane", "Submitted", formatSubmittedAt(mission)),
    ]
        .filter(Boolean)
        .join("");

    const volunteersRows = [
        detailRow("fa-users", "Volunteers needed", showText(mission.volunteers)),
        detailRow(
            "fa-user-check",
            "Auto-accept volunteers",
            mission.autoAcceptVolunteers ? "Yes" : "No"
        ),
        detailRow(
            "fa-star",
            "Points per volunteer",
            points ? escapeHtml(String(points)) : "—"
        ),
    ].join("");

    const documentsRows = docs.length
        ? detailRow(
              "fa-folder-open",
              "Files:",
              `<div class="mission-docs">${docs
                  .map((docItem, index) => {
                      const name =
                          String(docItem.name || "document").trim() || "document";
                      const format = String(docItem.format || "").toUpperCase();
                      const sizeLabel = formatDocumentSize(docItem.size);
                      const meta = [format, sizeLabel].filter(Boolean).join(" · ");
                      const sourceUrl = preferredDocumentViewUrl(
                          String(docItem.url || "")
                      );
                      const href = buildDocumentViewHref(sourceUrl, name);
                      return `
                        <span class="org-doc-meta">
                          <button type="button" class="mission-doc-link org-doc-view" data-doc-url="${escapeHtml(sourceUrl)}" data-doc-name="${escapeHtml(name)}" data-doc-href="${escapeHtml(href)}" data-doc-index="${index}">${escapeHtml(name)}</button>
                          ${meta ? `<span class="org-doc-meta__sub">${escapeHtml(meta)}</span>` : ""}
                        </span>`;
                  })
                  .join("")}</div>`,
              { fullWidth: true }
          )
        : detailRow("fa-folder-open", "Files", "—", { fullWidth: true });

    const donationRows = hasDonations
        ? [
              detailRow("fa-hand-holding-dollar", "Donations:", "Enabled"),
              detailRow("fa-wallet", "Method:", showText(donation.method)),
              detailRow("fa-user", "Account name:", showText(donation.accountName)),
              detailRow("fa-phone", "Account number:", showText(donation.gcashNumber)),
              donation.note
                  ? detailRow("fa-comment", "Donation note:", showText(donation.note))
                  : "",
          ]
              .filter(Boolean)
              .join("")
        : "";

    const reviewRows = hasReview
        ? detailRow(
              "fa-comment-dots",
              "Rejection reason:",
              showText(mission.rejectionReason || "No reason provided")
          )
        : "";

    const tabsHtml = `
        <div class="org-detail-tabs" role="tablist" aria-label="Mission detail sections">
            <button type="button" class="org-detail-tab active" role="tab" aria-selected="true" data-org-tab="mission">Mission</button>
            <button type="button" class="org-detail-tab" role="tab" aria-selected="false" data-org-tab="volunteers">Volunteers</button>
            <button type="button" class="org-detail-tab" role="tab" aria-selected="false" data-org-tab="documents">Documents</button>
            ${
                hasDonations
                    ? `<button type="button" class="org-detail-tab" role="tab" aria-selected="false" data-org-tab="donations">Donations</button>`
                    : ""
            }
            ${
                hasReview
                    ? `<button type="button" class="org-detail-tab" role="tab" aria-selected="false" data-org-tab="review">Review</button>`
                    : ""
            }
        </div>`;

    const panelsHtml = `
        <section class="org-detail-panel" data-org-panel="mission" role="tabpanel">
            ${fieldsPanel("Mission", missionRows)}
        </section>
        <section class="org-detail-panel" data-org-panel="volunteers" role="tabpanel" hidden>
            ${fieldsPanel("Volunteers", volunteersRows)}
        </section>
        <section class="org-detail-panel" data-org-panel="documents" role="tabpanel" hidden>
            ${fieldsPanel("Documents", documentsRows)}
        </section>
        ${
            hasDonations
                ? `<section class="org-detail-panel" data-org-panel="donations" role="tabpanel" hidden>
                    ${fieldsPanel("Donations", donationRows)}
                   </section>`
                : ""
        }
        ${
            hasReview
                ? `<section class="org-detail-panel" data-org-panel="review" role="tabpanel" hidden>
                    ${fieldsPanel("Review", reviewRows)}
                   </section>`
                : ""
        }`;

    const body = document.getElementById("missionPageBody");
    const status = document.getElementById("missionPageStatus");
    const footer = document.getElementById("missionPageFooter");
    const actions = document.getElementById("missionPageActions");
    if (body) {
        body.hidden = false;
        body.innerHTML = `${tabsHtml}${panelsHtml}`;
        mountDetailTabsInToolbar(body);
        wireDetailTabs(detailPageRoot(body), "mission");
        wireMissionDocumentsDownloads(body);
    }
    if (status) status.hidden = true;
    if (footer) footer.hidden = false;

    if (actions) {
        actions.innerHTML =
            statusKey === "pending"
                ? `<button type="button" class="org-action org-action--reject" id="missionRejectBtn"><i class="fas fa-times"></i> Reject</button>
                   <button type="button" class="org-action org-action--verify" id="missionApproveBtn"><i class="fas fa-check"></i> Approve</button>`
                : "";
        document.getElementById("missionApproveBtn")?.addEventListener("click", approveMission);
        document.getElementById("missionRejectBtn")?.addEventListener("click", openRejectModal);
    }
    persistMissionDetail(mission, orgDisplayName);
}

async function loadMission() {
    if (!missionId) {
        setStatus("Mission not found.", true);
        return;
    }
    const cached = readAdminCache(missionAdminDetailKey())?.payload;
    const saved = cached?.record;
    if (saved?.mission && detailBodyReady("missionPageBody")) {
        bindMissionPage();
        return;
    }
    if (saved?.mission) {
        renderMission(saved.mission, saved.orgDisplayName || "");
        return;
    }
    const listed = readAdminCache(ADMIN_CACHE_KEYS.MISSIONS)?.payload;
    const fromList = Array.isArray(listed)
        ? listed.find((item) => item.id === missionId)
        : null;
    if (fromList) {
        renderMission(
            fromList,
            fromList.displayOrgName || fromList.orgName || ""
        );
        return;
    }
    try {
        const snap = await loadMissionSnap();
        if (!snap.exists()) {
            setStatus("Mission not found.", true);
            return;
        }
        const mission = snap.data();
        const orgDisplayName = await fetchOrganizationDisplayName(mission.orgId, mission.orgName);
        renderMission(mission, orgDisplayName);
    } catch (error) {
        console.error(error);
        setStatus("Could not load mission.", true);
    }
}

async function approveMission() {
    const button = document.getElementById("missionApproveBtn");
    if (button) button.disabled = true;
    try {
        const submissionRef = doc(db, "mission_submissions", missionId);
        const submissionDoc = await getDoc(submissionRef);
        if (!submissionDoc.exists()) {
            await adminAlert("Mission submission not found.", { title: "Not found" });
            if (button) button.disabled = false;
            return;
        }

        const submissionData = submissionDoc.data();
        const { basePoints: _legacyBase, ...submissionWithoutBase } = submissionData;
        const pointsFields = await computeMissionPointsPayload(submissionWithoutBase);
        const approvedMissionData = {
            ...submissionWithoutBase,
            ...pointsFields,
            status: "Open",
            workflowStatus: "approved",
            approvedAt: serverTimestamp(),
            approvedBy: auth.currentUser?.email || "",
        };

        if (!submissionData.orgId) {
            await adminAlert("Mission is missing an organization id.", {
                title: "Missing data",
            });
            if (button) button.disabled = false;
            return;
        }
        await setDoc(
            doc(db, "organizations", submissionData.orgId, "missions", missionId),
            approvedMissionData
        );
        await updateDoc(submissionRef, {
            ...pointsFields,
            basePoints: deleteField(),
            workflowStatus: "approved",
            status: "Open",
            approvedAt: serverTimestamp(),
            approvedBy: auth.currentUser?.email || "",
        });

        invalidateAdminCache(missionAdminDetailKey());
        invalidateAdminCache(ADMIN_CACHE_KEYS.MISSIONS);
        invalidateAdminCache(ADMIN_CACHE_KEYS.DASHBOARD_STATS);
        invalidateOrgCache(submissionData.orgId, ORG_CACHE_KEYS.DASHBOARD);
        invalidateOrgCache(submissionData.orgId, ORG_CACHE_KEYS.ORG_MISSIONS_MAP);
        invalidateOrgCache(submissionData.orgId, missionDetailCacheKey(missionId));

        await loadMission();
        openOverlay("missionApproveSuccessModal");
    } catch (error) {
        console.error(error);
        await adminAlert("Error approving mission. Please try again.", {
            title: "Approve failed",
        });
        if (button) button.disabled = false;
    }
}

function openRejectModal() {
    const textarea = document.getElementById("missionRejectReasonInput");
    const err = document.getElementById("missionRejectReasonError");
    if (textarea) textarea.value = "";
    if (err) err.textContent = "";
    openOverlay("missionRejectModal");
    textarea?.focus();
}

async function confirmReject() {
    const textarea = document.getElementById("missionRejectReasonInput");
    const err = document.getElementById("missionRejectReasonError");
    const reason = (textarea?.value || "").trim();
    if (!reason) {
        if (err) err.textContent = "A rejection reason is required.";
        textarea?.focus();
        return;
    }
    if (err) err.textContent = "";
    closeOverlay("missionRejectModal");

    try {
        const submissionRef = doc(db, "mission_submissions", missionId);
        const submissionSnap = await getDoc(submissionRef);
        if (!submissionSnap.exists()) {
            await adminAlert("Mission submission not found.", { title: "Not found" });
            return;
        }

        const submissionData = submissionSnap.data();
        const rejectionUpdate = {
            status: "rejected",
            workflowStatus: "rejected",
            rejectedAt: serverTimestamp(),
            rejectedBy: auth.currentUser?.email || "",
            rejectionReason: reason,
        };

        await updateDoc(submissionRef, rejectionUpdate);

        if (submissionData.orgId) {
            await updateDoc(
                doc(db, "organizations", submissionData.orgId, "missions", missionId),
                rejectionUpdate
            );
            await setDoc(
                doc(db, "organizations", submissionData.orgId, "history", missionId),
                {
                    ...submissionData,
                    ...rejectionUpdate,
                    status: "rejected",
                    movedToHistoryAt: new Date(),
                }
            );
            await deleteDoc(doc(db, "organizations", submissionData.orgId, "missions", missionId));
            invalidateOrgCache(submissionData.orgId, ORG_CACHE_KEYS.DASHBOARD);
            invalidateOrgCache(submissionData.orgId, ORG_CACHE_KEYS.HISTORY);
            invalidateOrgCache(submissionData.orgId, ORG_CACHE_KEYS.ORG_MISSIONS_MAP);
            invalidateOrgCache(submissionData.orgId, missionDetailCacheKey(missionId));
        }

        invalidateAdminCache(missionAdminDetailKey());
        invalidateAdminCache(ADMIN_CACHE_KEYS.MISSIONS);
        invalidateAdminCache(ADMIN_CACHE_KEYS.DASHBOARD_STATS);

        await loadMission();
    } catch (error) {
        console.error(error);
        await adminAlert("Error rejecting mission. Please try again.", {
            title: "Reject failed",
        });
    }
}

document.getElementById("missionApproveSuccessOk")?.addEventListener("click", () => {
    closeOverlay("missionApproveSuccessModal");
});
document.getElementById("missionApproveSuccessModal")?.addEventListener("click", (event) => {
    if (event.target === event.currentTarget) closeOverlay("missionApproveSuccessModal");
});
document.getElementById("missionRejectCancel")?.addEventListener("click", () => closeOverlay("missionRejectModal"));
document.getElementById("missionRejectConfirm")?.addEventListener("click", confirmReject);
document.getElementById("missionRejectModal")?.addEventListener("click", (event) => {
    if (event.target === event.currentTarget) closeOverlay("missionRejectModal");
});
document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    closeOverlay("missionRejectModal");
    closeOverlay("missionApproveSuccessModal");
});

onAuthStateChanged(auth, async (user) => {
    if (!user || !isAdminEmail(user.email)) {
        window.location.href = "/admin/login";
        return;
    }
    const email = user.email || "";
    const topbar = document.getElementById("adminEmail");
    const sidebar = document.getElementById("adminEmailSidebar");
    if (topbar) topbar.textContent = email;
    if (sidebar) sidebar.textContent = email;
    await loadMission();
});
