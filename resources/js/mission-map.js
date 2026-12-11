/**
 * Mapbox map + location search for mission create/edit forms.
 * Uses Mapbox Search Box API (supports POI: schools, malls, landmarks, etc.).
 * Requires mapbox-gl.js loaded globally before this module.
 */

const MAPBOX_TOKEN =
    import.meta.env.VITE_MAPBOX_ACCESS_TOKEN?.trim() ||
    "pk.eyJ1Ijoia2FuZWVlY3Jhc2giLCJhIjoiY21nd2c4amVqMGMwMDJrc2R0ZXhxcTA2ZiJ9._ihHfQRKW2oW9wGup1yTNw";
const SEARCH_BOX_BASE = "https://api.mapbox.com/search/searchbox/v1";
/** Cebu City — [longitude, latitude]. Do not use Number(null) coords (becomes 0,0 in the ocean). */
const DEFAULT_CENTER = [123.8854, 10.3157];
const DEFAULT_ZOOM = 12;

let searchSessionToken = null;

function createSearchSessionToken() {
    if (typeof crypto !== "undefined" && crypto.randomUUID) {
        return crypto.randomUUID();
    }
    return `session-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function getSearchSessionToken() {
    if (!searchSessionToken) {
        searchSessionToken = createSearchSessionToken();
    }
    return searchSessionToken;
}

function resetSearchSession() {
    searchSessionToken = null;
}

function formatPinnedLabel(lat, lng, name) {
    if (name && String(name).trim()) return String(name).trim();
    return `Pinned location (${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)})`;
}

function getFeatureProps(data) {
    if (!data) return {};
    return data.properties ? data.properties : data;
}

/** Saved/displayed location: establishment name for POIs, not street address. */
function formatLocationLabel(data) {
    const props = getFeatureProps(data);
    const featureType = props.feature_type;
    const name = String(props.name_preferred || props.name || "").trim();

    if (featureType === "poi" || featureType === "category") {
        return name || props.place_formatted || null;
    }

    if (name && featureType !== "address" && featureType !== "street") {
        return name;
    }

    return (
        props.full_address ||
        props.place_formatted ||
        props.address ||
        name ||
        null
    );
}

function formatFeatureLabel(feature) {
    return formatLocationLabel(feature);
}

function formatSuggestionTitle(suggestion) {
    const name = String(suggestion.name_preferred || suggestion.name || "").trim();
    if (name) return name;
    return suggestion.place_formatted || "Unknown place";
}

function formatSuggestionMeta(suggestion) {
    const parts = [];
    if (Array.isArray(suggestion.poi_category) && suggestion.poi_category.length) {
        parts.push(
            suggestion.poi_category
                .slice(0, 2)
                .map((c) => String(c).replace(/_/g, " "))
                .join(", ")
        );
    } else if (suggestion.feature_type) {
        parts.push(String(suggestion.feature_type).replace(/_/g, " "));
    }
    const addressLine =
        suggestion.address ||
        (suggestion.full_address &&
        !String(suggestion.full_address).startsWith(formatSuggestionTitle(suggestion))
            ? suggestion.full_address
            : "");
    if (addressLine) {
        parts.push(addressLine);
    } else if (suggestion.place_formatted) {
        parts.push(suggestion.place_formatted);
    }
    return parts.join(" · ");
}

function extractCoordinates(feature) {
    const props = feature?.properties || {};
    const coords = props.coordinates;
    if (coords?.longitude != null && coords?.latitude != null) {
        return { lng: coords.longitude, lat: coords.latitude };
    }
    const geometry = feature?.geometry?.coordinates;
    if (Array.isArray(geometry) && geometry.length >= 2) {
        return { lng: geometry[0], lat: geometry[1] };
    }
    return null;
}

function pickBestReverseFeature(features) {
    if (!features?.length) return null;
    const priority = ["poi", "address", "street", "place", "locality", "neighborhood"];
    for (const type of priority) {
        const match = features.find((f) => f.properties?.feature_type === type);
        if (match) return match;
    }
    return features[0];
}

async function reverseLookup(lng, lat) {
    const params = new URLSearchParams({
        access_token: MAPBOX_TOKEN,
        language: "en",
        limit: "5",
        country: "PH",
    });
    const url = `${SEARCH_BOX_BASE}/reverse?longitude=${lng}&latitude=${lat}&${params.toString()}`;

    const res = await fetch(url);
    const data = await res.json();

    if (!res.ok) {
        console.error("[ERROR] Mapbox reverse lookup:", data.message || res.status);
        return null;
    }

    const best = pickBestReverseFeature(data.features);
    return best ? formatFeatureLabel(best) : null;
}

async function searchSuggestions(query, map) {
    const center = map?.getCenter?.() || { lng: DEFAULT_CENTER[0], lat: DEFAULT_CENTER[1] };
    const params = new URLSearchParams({
        q: query,
        access_token: MAPBOX_TOKEN,
        session_token: getSearchSessionToken(),
        language: "en",
        limit: "8",
        proximity: `${center.lng},${center.lat}`,
        country: "PH",
    });

    const url = `${SEARCH_BOX_BASE}/suggest?${params.toString()}`;
    const res = await fetch(url);
    const data = await res.json();

    if (!res.ok) {
        console.error("[ERROR] Mapbox search suggest:", data.message || res.status);
        return [];
    }

    return data.suggestions || [];
}

async function retrieveSuggestion(mapboxId) {
    const params = new URLSearchParams({
        access_token: MAPBOX_TOKEN,
        session_token: getSearchSessionToken(),
    });
    const url = `${SEARCH_BOX_BASE}/retrieve/${encodeURIComponent(mapboxId)}?${params.toString()}`;

    const res = await fetch(url);
    const data = await res.json();

    if (!res.ok) {
        console.error("[ERROR] Mapbox search retrieve:", data.message || res.status);
        return null;
    }

    resetSearchSession();
    return data.features?.[0] || null;
}

function initLocationSearch(map, applyMapPoint, ids = {}) {
    const input = document.getElementById(ids.search || "locationSearch");
    const list = document.getElementById(ids.suggestions || "locationSuggestions");
    if (!input || !list) return () => {};

    let debounceTimer = null;
    const ac = new AbortController();
    const { signal } = ac;

    function hideSuggestions() {
        list.style.display = "none";
        list.innerHTML = "";
    }

    function renderSuggestions(suggestions) {
        if (!suggestions.length) {
            list.innerHTML =
                '<li class="map-location-suggestion map-location-suggestion--empty">No results found</li>';
            list.style.display = "block";
            return;
        }

        list.innerHTML = suggestions
            .map((suggestion, index) => {
                const title = formatSuggestionTitle(suggestion);
                const meta = formatSuggestionMeta(suggestion);
                const metaHtml = meta
                    ? `<div class="map-location-suggestion-meta">${escapeHtml(meta)}</div>`
                    : "";
                return `<li class="map-location-suggestion" role="option" data-index="${index}" data-mapbox-id="${escapeHtml(suggestion.mapbox_id || "")}">
                    <div class="map-location-suggestion-title">${escapeHtml(title)}</div>
                    ${metaHtml}
                </li>`;
            })
            .join("");

        list.style.display = "block";

        list.querySelectorAll(".map-location-suggestion[data-mapbox-id]").forEach((li) => {
            li.addEventListener(
                "click",
                async () => {
                    const mapboxId = li.dataset.mapboxId;
                    const idx = parseInt(li.dataset.index, 10);
                    const suggestion = suggestions[idx];
                    if (!mapboxId) return;

                    input.value = formatSuggestionTitle(suggestion);
                    hideSuggestions();

                    try {
                        const feature = await retrieveSuggestion(mapboxId);
                        if (!feature) return;

                        const coords = extractCoordinates(feature);
                        if (!coords) return;

                        const label =
                            formatLocationLabel(feature) ||
                            formatLocationLabel(suggestion);
                        map.flyTo({ center: [coords.lng, coords.lat], zoom: 16 });
                        await applyMapPoint(coords.lng, coords.lat, label);
                    } catch (err) {
                        console.error("[ERROR] retrieving location:", err);
                    }
                },
                { signal }
            );
        });
    }

    input.addEventListener(
        "focus",
        () => {
            if (!searchSessionToken) {
                getSearchSessionToken();
            }
        },
        { signal }
    );

    input.addEventListener(
        "input",
        () => {
            clearTimeout(debounceTimer);
            const q = input.value.trim();
            if (q.length < 2) {
                hideSuggestions();
                return;
            }

            debounceTimer = setTimeout(async () => {
                try {
                    const suggestions = await searchSuggestions(q, map);
                    renderSuggestions(suggestions);
                } catch (err) {
                    console.error("[ERROR] location search:", err);
                    hideSuggestions();
                }
            }, 300);
        },
        { signal }
    );

    input.addEventListener(
        "keydown",
        (e) => {
            if (e.key === "Escape") hideSuggestions();
        },
        { signal }
    );

    document.addEventListener(
        "click",
        (e) => {
            if (!input.contains(e.target) && !list.contains(e.target)) {
                hideSuggestions();
            }
        },
        { signal }
    );

    return () => {
        clearTimeout(debounceTimer);
        hideSuggestions();
        ac.abort();
    };
}

function escapeHtml(text) {
    const s = String(text ?? "");
    return s
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

/** Geolocate + zoom controls (top-right stack, Mapbox default UI). */
function attachMapNavigationControls(map) {
    map.addControl(
        new mapboxgl.GeolocateControl({
            positionOptions: { enableHighAccuracy: true },
            trackUserLocation: false,
            showUserHeading: false,
        }),
        "top-right"
    );
    map.addControl(
        new mapboxgl.NavigationControl({ showCompass: false }),
        "top-right"
    );
}

/** Top-left pill: click map or drag marker to set location. */
function ensureMapWrapWithHint(mapContainer) {
    let wrap = mapContainer.closest(".map-wrap");
    if (!wrap) {
        wrap = document.createElement("div");
        wrap.className = "map-wrap";
        mapContainer.parentNode.insertBefore(wrap, mapContainer);
        wrap.appendChild(mapContainer);
    }

    if (!wrap.querySelector(".map-pin-hint")) {
        const hint = document.createElement("div");
        hint.className = "map-pin-hint";
        hint.setAttribute("role", "status");
        hint.innerHTML =
            '<i class="bi bi-geo-alt" aria-hidden="true"></i> Click map or drag pin to set location';
        wrap.appendChild(hint);
    }

    return wrap;
}

const DEFAULT_COVERAGE_RADIUS_METERS = 200;
const MIN_COVERAGE_RADIUS_METERS = 50;
const MAX_COVERAGE_RADIUS_METERS = 3000;
const COVERAGE_SOURCE_ID = "mission-coverage-radius";
const COVERAGE_FILL_ID = "mission-coverage-radius-fill";
const COVERAGE_LINE_ID = "mission-coverage-radius-line";

function clampCoverageRadiusMeters(value) {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return DEFAULT_COVERAGE_RADIUS_METERS;
    return Math.min(
        MAX_COVERAGE_RADIUS_METERS,
        Math.max(MIN_COVERAGE_RADIUS_METERS, Math.round(n))
    );
}

function formatCoverageRadiusDisplay(meters) {
    const value = clampCoverageRadiusMeters(meters);
    if (value >= 1000 && value % 1000 === 0) return `${value / 1000} km`;
    if (value >= 1000) return `${(value / 1000).toFixed(1)} km`;
    return `${value} m`;
}

/** Approximate a geodesic circle as a GeoJSON polygon (lng/lat rings). */
function circlePolygon(lng, lat, radiusMeters, steps = 64) {
    const coords = [];
    const earthRadius = 6371000;
    const latRad = (lat * Math.PI) / 180;
    const lngRad = (lng * Math.PI) / 180;
    const angular = radiusMeters / earthRadius;

    for (let i = 0; i <= steps; i++) {
        const bearing = (i / steps) * 2 * Math.PI;
        const destLat = Math.asin(
            Math.sin(latRad) * Math.cos(angular) +
                Math.cos(latRad) * Math.sin(angular) * Math.cos(bearing)
        );
        const destLng =
            lngRad +
            Math.atan2(
                Math.sin(bearing) * Math.sin(angular) * Math.cos(latRad),
                Math.cos(angular) - Math.sin(latRad) * Math.sin(destLat)
            );
        coords.push([(destLng * 180) / Math.PI, (destLat * 180) / Math.PI]);
    }

    return {
        type: "Feature",
        properties: {},
        geometry: {
            type: "Polygon",
            coordinates: [coords],
        },
    };
}

/**
 * @param {{
 *   map?: string,
 *   search?: string,
 *   suggestions?: string,
 *   location?: string,
 *   latitude?: string,
 *   longitude?: string,
 *   coverageRadius?: string,
 *   restoreGlobalName?: string,
 *   autoInit?: boolean,
 * }} [options]
 * @returns {{ map: import("mapbox-gl").Map, resize: () => void, restorePin: () => Promise<void>, destroy: () => void, setCoverageRadiusMeters: (meters: number) => void } | null}
 */
export function initLocationMap(options = {}) {
    if (typeof mapboxgl === "undefined") {
        console.error("[ERROR] mapboxgl is not loaded");
        return null;
    }

    const ids = {
        map: options.map || "map",
        search: options.search || "locationSearch",
        suggestions: options.suggestions || "locationSuggestions",
        location: options.location || "location",
        latitude: options.latitude || "latitude",
        longitude: options.longitude || "longitude",
        coverageRadius: options.coverageRadius || "coverageRadiusMeters",
    };
    const coverageEnabled =
        options.enableCoverage === true ||
        Boolean(document.getElementById(ids.coverageRadius));

    const mapContainer = document.getElementById(ids.map);
    if (!mapContainer) return null;

    // Fresh container so re-opening add/edit forms does not reuse a dead Mapbox DOM.
    mapContainer.innerHTML = "";
    mapContainer.classList.remove("mapboxgl-map");

    ensureMapWrapWithHint(mapContainer);

    mapboxgl.accessToken = MAPBOX_TOKEN;

    const map = new mapboxgl.Map({
        container: ids.map,
        // Keep the light streets style even when the app theme is dark.
        style: "mapbox://styles/mapbox/streets-v11",
        center: DEFAULT_CENTER,
        zoom: DEFAULT_ZOOM,
        pixelRatio: window.devicePixelRatio || 1,
        antialias: false,
    });

    attachMapNavigationControls(map);

    let marker = null;
    let destroyed = false;
    let pinLngLat = null;
    let coverageRadiusMeters = coverageEnabled
        ? clampCoverageRadiusMeters(
              document.getElementById(ids.coverageRadius)?.value ||
                  DEFAULT_COVERAGE_RADIUS_METERS
          )
        : 0;

    function readCoverageRadiusFromUI() {
        const el = document.getElementById(ids.coverageRadius);
        if (!el) return coverageRadiusMeters;
        return clampCoverageRadiusMeters(el.value);
    }

    function writeCoverageRadiusToUI(meters) {
        const value = clampCoverageRadiusMeters(meters);
        coverageRadiusMeters = value;
        const el = document.getElementById(ids.coverageRadius);
        if (el && String(el.value) !== String(value)) {
            el.value = String(value);
            el.dispatchEvent(new Event("input", { bubbles: true }));
            el.dispatchEvent(new Event("change", { bubbles: true }));
        }
        if (el) {
            el.setAttribute("aria-valuenow", String(value));
        }
        const valueEl = document.getElementById("coverageRadiusValue");
        if (valueEl) valueEl.textContent = formatCoverageRadiusDisplay(value);
        return value;
    }

    function ensureCoverageLayers() {
        if (!coverageEnabled || destroyed || !map.isStyleLoaded()) return;
        if (!map.getSource(COVERAGE_SOURCE_ID)) {
            map.addSource(COVERAGE_SOURCE_ID, {
                type: "geojson",
                data: {
                    type: "FeatureCollection",
                    features: [],
                },
            });
        }
        if (!map.getLayer(COVERAGE_FILL_ID)) {
            map.addLayer({
                id: COVERAGE_FILL_ID,
                type: "fill",
                source: COVERAGE_SOURCE_ID,
                paint: {
                    "fill-color": "#16a34a",
                    "fill-opacity": 0.18,
                },
            });
        }
        if (!map.getLayer(COVERAGE_LINE_ID)) {
            map.addLayer({
                id: COVERAGE_LINE_ID,
                type: "line",
                source: COVERAGE_SOURCE_ID,
                paint: {
                    "line-color": "#15803d",
                    "line-width": 2,
                    "line-opacity": 0.9,
                },
            });
        }
    }

    function clearCoverageCircle() {
        if (!coverageEnabled || destroyed || !map.getSource(COVERAGE_SOURCE_ID))
            return;
        map.getSource(COVERAGE_SOURCE_ID).setData({
            type: "FeatureCollection",
            features: [],
        });
    }

    function updateCoverageCircle({ fit = false } = {}) {
        if (!coverageEnabled || destroyed) return;
        ensureCoverageLayers();
        if (!pinLngLat) {
            clearCoverageCircle();
            return;
        }
        const radius = clampCoverageRadiusMeters(coverageRadiusMeters);
        const feature = circlePolygon(pinLngLat.lng, pinLngLat.lat, radius);
        const source = map.getSource(COVERAGE_SOURCE_ID);
        if (source) {
            source.setData({
                type: "FeatureCollection",
                features: [feature],
            });
        }
        if (fit && feature.geometry?.coordinates?.[0]?.length) {
            try {
                const bounds = feature.geometry.coordinates[0].reduce(
                    (b, coord) => b.extend(coord),
                    new mapboxgl.LngLatBounds(
                        feature.geometry.coordinates[0][0],
                        feature.geometry.coordinates[0][0]
                    )
                );
                map.fitBounds(bounds, { padding: 48, maxZoom: 16, duration: 500 });
            } catch {
                map.flyTo({
                    center: [pinLngLat.lng, pinLngLat.lat],
                    zoom: 14,
                });
            }
        }
    }

    function setCoverageRadiusMeters(meters, { fit = false } = {}) {
        if (!coverageEnabled) return;
        writeCoverageRadiusToUI(meters);
        updateCoverageCircle({ fit });
    }

    function setLocationUI(label, lat, lng) {
        if (destroyed) return;
        const locationEl = document.getElementById(ids.location);
        const latEl = document.getElementById(ids.latitude);
        const lngEl = document.getElementById(ids.longitude);
        const searchEl = document.getElementById(ids.search);

        if (locationEl) locationEl.value = label;
        if (latEl) latEl.value = Number(lat).toFixed(6);
        if (lngEl) lngEl.value = Number(lng).toFixed(6);
        if (searchEl && label && !label.startsWith("Pinned location")) {
            searchEl.value = label;
        }

        // Notify forms (profile dirty tracking, etc.)
        locationEl?.dispatchEvent(new Event("input", { bubbles: true }));
        locationEl?.dispatchEvent(new Event("change", { bubbles: true }));
    }

    function bindMarkerDrag(m) {
        m.on("drag", () => {
            if (destroyed) return;
            const { lng, lat } = m.getLngLat();
            pinLngLat = { lng, lat };
            updateCoverageCircle({ fit: false });
        });
        m.on("dragend", async () => {
            if (destroyed) return;
            const { lng, lat } = m.getLngLat();
            pinLngLat = { lng, lat };
            updateCoverageCircle({ fit: false });
            try {
                const picked = await reverseLookup(lng, lat);
                setLocationUI(formatPinnedLabel(lat, lng, picked), lat, lng);
            } catch (err) {
                console.error("[ERROR] reverseLookup (drag):", err);
                setLocationUI(formatPinnedLabel(lat, lng, null), lat, lng);
            }
        });
    }

    async function applyMapPoint(lng, lat, displayLabel) {
        if (destroyed) return;
        if (marker) marker.remove();
        marker = new mapboxgl.Marker({ draggable: true })
            .setLngLat([lng, lat])
            .addTo(map);
        bindMarkerDrag(marker);
        pinLngLat = { lng, lat };
        if (coverageEnabled) {
            coverageRadiusMeters = readCoverageRadiusFromUI();
            writeCoverageRadiusToUI(coverageRadiusMeters);
            updateCoverageCircle({ fit: true });
        }

        let label = displayLabel;
        if (label == null) {
            try {
                label = await reverseLookup(lng, lat);
            } catch (err) {
                console.error("[ERROR] reverseLookup:", err);
                label = null;
            }
        }
        setLocationUI(formatPinnedLabel(lat, lng, label), lat, lng);
    }

    async function restorePin() {
        if (destroyed) return;
        const existingLocation = document.getElementById(ids.location)?.value?.trim();
        const latRaw = document.getElementById(ids.latitude)?.value;
        const lngRaw = document.getElementById(ids.longitude)?.value;
        if (latRaw == null || latRaw === "" || lngRaw == null || lngRaw === "") return;

        const existingLat = parseFloat(latRaw);
        const existingLng = parseFloat(lngRaw);

        if (!Number.isFinite(existingLat) || !Number.isFinite(existingLng)) return;
        // Ignore corrupted unset pins previously stored as 0,0 (Gulf of Guinea)
        if (existingLat === 0 && existingLng === 0) return;

        if (coverageEnabled) {
            coverageRadiusMeters = readCoverageRadiusFromUI();
            writeCoverageRadiusToUI(coverageRadiusMeters);
        }
        const label = existingLocation || null;
        await applyMapPoint(existingLng, existingLat, label);
    }

    function wireCoverageRadiusControls() {
        if (!coverageEnabled) return;
        const input = document.getElementById(ids.coverageRadius);
        input?.addEventListener("input", () => {
            if (destroyed) return;
            coverageRadiusMeters = readCoverageRadiusFromUI();
            writeCoverageRadiusToUI(coverageRadiusMeters);
            updateCoverageCircle({ fit: false });
        });
        input?.addEventListener("change", () => {
            if (destroyed) return;
            setCoverageRadiusMeters(readCoverageRadiusFromUI(), {
                fit: Boolean(pinLngLat),
            });
        });
        writeCoverageRadiusToUI(coverageRadiusMeters);
    }

    const resize = () => {
        if (destroyed) return;
        try {
            map.resize();
        } catch {
            /* ignore */
        }
    };

    map.on("load", () => {
        if (destroyed) return;
        if (coverageEnabled) ensureCoverageLayers();
        resize();
        window.addEventListener("resize", resize);
        wireCoverageRadiusControls();
        restorePin();
    });

    map.on("error", (e) => console.error("[ERROR] Map error:", e));

    map.on("click", (e) => {
        if (destroyed) return;
        applyMapPoint(e.lngLat.lng, e.lngLat.lat, null);
    });

    const cleanupSearch = initLocationSearch(map, applyMapPoint, ids);

    const restoreGlobalName = options.restoreGlobalName || "restoreMissionMapPin";
    window[restoreGlobalName] = restorePin;
    if (coverageEnabled) {
        window.setMissionCoverageRadiusMeters = setCoverageRadiusMeters;
    }

    function destroy() {
        if (destroyed) return;
        destroyed = true;
        window.removeEventListener("resize", resize);
        try {
            cleanupSearch?.();
        } catch {
            /* ignore */
        }
        try {
            marker?.remove();
        } catch {
            /* ignore */
        }
        marker = null;
        pinLngLat = null;
        if (window[restoreGlobalName] === restorePin) {
            delete window[restoreGlobalName];
        }
        if (window.setMissionCoverageRadiusMeters === setCoverageRadiusMeters) {
            delete window.setMissionCoverageRadiusMeters;
        }
        try {
            map.remove();
        } catch {
            /* ignore */
        }
        const el = document.getElementById(ids.map);
        if (el) {
            el.innerHTML = "";
            el.classList.remove("mapboxgl-map");
        }
    }

    return {
        map,
        resize,
        restorePin,
        destroy,
        setCoverageRadiusMeters,
    };
}

export function initMissionLocationMap() {
    return initLocationMap({
        map: "map",
        search: "locationSearch",
        suggestions: "locationSuggestions",
        location: "location",
        latitude: "latitude",
        longitude: "longitude",
        coverageRadius: "coverageRadiusMeters",
        enableCoverage: true,
        restoreGlobalName: "restoreMissionMapPin",
    });
}

document.addEventListener("DOMContentLoaded", () => {
    // Mission create/edit pages use the default #map IDs.
    if (document.getElementById("map")) {
        initMissionLocationMap();
    }
});
