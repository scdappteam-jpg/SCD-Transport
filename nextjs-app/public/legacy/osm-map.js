/* Real street map (OpenStreetMap tiles, Leaflet 1.9.4 in vendor/) shared by the
 * desktop and mobile pages: dashboard attendance, attendance operations map,
 * mobile map tab and the Cartrack fleet view.
 *
 * OsmMap.show(el, { points, lines, overlayHtml }) draws or updates the map
 * inside el and returns true; it returns false when Leaflet did not load
 * (offline), so the caller can keep its old dot-on-grid view.
 *   points: [{ lat, lon, html, key?, z? }]  html is the existing pin markup,
 *           centred on the point (pins use position:absolute + translate(-50%,-50%)).
 *   lines:  [{ points: [[lat, lon], ...], color?, dash? }]
 *   areas:  [{ polygon: [[lat, lon], ...], color? }]  a work-area outline,
 *           drawn under the lines and pins (not clickable).
 * The view fits the points the first time and whenever the set of points
 * changes; a refresh with the same people keeps the user's zoom and pan.
 * With no points the map shows the streets around WH3; pass overlayCenter:true
 * to put the empty-state message in a card in the middle of the map.
 * OsmMap.clear(el) removes the map before el shows a non-map view.
 * OsmMap.url(lat, lon) is the "open map" link (openstreetmap.org).
 * Tiles come from window.SCD_MAP_TILES ({ url, attribution, maxZoom }, set by
 * /api/map-config.js from the server's MAP_TILE_* settings); without it, the
 * free OpenStreetMap tile server.
 */
(function (root) {
    "use strict";
    const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
    const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors';
    const DEFAULT_CENTER = [ 13.69, 100.75 ]; // Suvarnabhumi / WH3
    const maps = new WeakMap();

    const finite = p => p && Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180 && !(p.lat === 0 && p.lon === 0);
    const url = (lat, lon) => `https://www.openstreetmap.org/?mlat=${Number(lat)}&mlon=${Number(lon)}#map=17/${Number(lat)}/${Number(lon)}`;
    const available = () => Boolean(root.L && root.L.map);
    const escapeText = value => String(value).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

    function tiles() {
        const c = root.SCD_MAP_TILES;
        const custom = c && typeof c.url === "string" && /^https:\/\//.test(c.url) && [ "{z}", "{x}", "{y}" ].every(p => c.url.includes(p));
        if (!custom || c.url === TILE_URL) return { url: TILE_URL, attribution: ATTRIBUTION, maxZoom: 19 };
        const zoom = Number(c.maxZoom);
        return { url: c.url, attribution: escapeText(c.attribution || "© OpenStreetMap contributors"), maxZoom: zoom >= 1 && zoom <= 22 ? zoom : 19 };
    }

    function clear(el) {
        const s = el && maps.get(el);
        if (!s) return;
        try { s.observer?.disconnect(); s.map.remove(); } catch (_) {}
        maps.delete(el);
        el.classList.remove("osm-map-on");
    }

    function fit(s) {
        const L = root.L;
        if (!s.host.clientWidth || !s.host.clientHeight) { s.pendingFit = true; return; }
        s.pendingFit = false;
        const pts = s.fitPoints;
        if (!pts.length) s.map.setView(DEFAULT_CENTER, 13);
        else if (pts.length === 1) s.map.setView([ pts[0].lat, pts[0].lon ], 16);
        else s.map.fitBounds(L.latLngBounds(pts.map(p => [ p.lat, p.lon ])), { padding: [ 48, 48 ], maxZoom: Math.min(17, s.map.getMaxZoom()) });
    }

    function create(el) {
        const L = root.L;
        const old = maps.get(el);
        if (old) clear(el);
        el.innerHTML = "";
        const host = el.ownerDocument.createElement("div");
        host.className = "osm-map-host";
        const overlay = el.ownerDocument.createElement("div");
        overlay.className = "osm-map-overlay";
        overlay.hidden = true;
        el.append(host, overlay);
        el.classList.add("osm-map-on");
        const touch = Boolean(L.Browser.mobile);
        // On phones one finger scrolls the page; two fingers pan/zoom the map.
        const map = L.map(host, { center: DEFAULT_CENTER, zoom: 11, scrollWheelZoom: !touch, dragging: !touch, tap: false, zoomControl: false });
        L.control.zoom({ position: "topright" }).addTo(map);
        const t = tiles();
        L.tileLayer(t.url, { maxZoom: t.maxZoom, attribution: t.attribution }).addTo(map);
        const layer = L.layerGroup().addTo(map);
        const s = { map, host, overlay, layer, key: null, fitPoints: [], pendingFit: false, observer: null };
        if (root.ResizeObserver) {
            s.observer = new root.ResizeObserver(() => { map.invalidateSize(); if (s.pendingFit) fit(s); });
            s.observer.observe(host);
        }
        maps.set(el, s);
        return s;
    }

    function show(el, { points = [], lines = [], areas = [], overlayHtml = "", overlayCenter = false } = {}) {
        if (!el || !available()) return false;
        const L = root.L;
        let s = maps.get(el);
        if (!s || !el.contains(s.host)) s = create(el);
        s.overlay.innerHTML = overlayHtml;
        s.overlay.hidden = !overlayHtml;
        s.overlay.classList.toggle("osm-map-overlay-center", Boolean(overlayCenter));
        s.map.invalidateSize();
        const valid = points.filter(finite);
        const key = valid.map(p => p.key || `${p.lat},${p.lon}`).sort().join("|");
        if (key !== s.key) { s.key = key; s.fitPoints = valid; fit(s); }
        s.layer.clearLayers();
        for (const area of areas) {
            const ring = (area.polygon || []).filter(pt => Array.isArray(pt) && finite({ lat: pt[0], lon: pt[1] }));
            if (ring.length < 3) continue;
            L.polygon(ring, { color: area.color || "#2563eb", weight: 2, opacity: 0.85, dashArray: "8 6", fillColor: area.color || "#2563eb", fillOpacity: 0.06, interactive: false }).addTo(s.layer);
        }
        for (const line of lines) {
            const pts = (line.points || []).filter(pt => Array.isArray(pt) && finite({ lat: pt[0], lon: pt[1] }));
            if (pts.length > 1) L.polyline(pts, { color: line.color || "#2563eb", weight: 3, opacity: 0.75, dashArray: line.dash || null, interactive: false }).addTo(s.layer);
        }
        for (const p of valid) {
            L.marker([ p.lat, p.lon ], {
                icon: L.divIcon({ className: "osm-pin", html: p.html || '<span class="osm-dot"></span>', iconSize: [ 0, 0 ], iconAnchor: [ 0, 0 ] }),
                keyboard: false,
                zIndexOffset: p.z || 0
            }).addTo(s.layer);
        }
        return true;
    }

    const api = { show, clear, url, available, tiles, TILE_URL, DEFAULT_CENTER };
    if (typeof module === "object" && module.exports) module.exports = api;
    else root.OsmMap = api;
})(typeof window !== "undefined" ? window : globalThis);
