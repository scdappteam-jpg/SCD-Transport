// Map tile provider for the legacy maps (public/legacy/osm-map.js).
// Default: the free OpenStreetMap tile server. To move to a paid provider when
// usage grows, set on the server (Render → Environment):
//   MAP_TILE_URL          https URL with {z} {x} {y} (and optional {s}, {r}),
//                         e.g. https://api.maptiler.com/maps/streets-v2/256/{z}/{x}/{y}.png?key=...
//   MAP_TILE_ATTRIBUTION  credit line the provider requires (plain text)
//   MAP_TILE_MAX_ZOOM     optional, 1-22 (default 19)
// The key in a tile URL is always visible to browsers; use a key the provider
// restricts to this site's domain.
"use strict";

const OSM_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const OSM_ATTRIBUTION = "© OpenStreetMap contributors";

function validUrl(value) {
    const url = String(value || "").trim();
    if (!url || url.length > 500 || !/^https:\/\/[^\s"'<>\\]+$/.test(url)) return "";
    return [ "{z}", "{x}", "{y}" ].every(part => url.includes(part)) ? url : "";
}

function config(env = process.env) {
    const url = validUrl(env.MAP_TILE_URL);
    if (!url) return { url: OSM_URL, attribution: OSM_ATTRIBUTION, maxZoom: 19, provider: "osm" };
    const zoom = Number.parseInt(env.MAP_TILE_MAX_ZOOM, 10);
    const attribution = String(env.MAP_TILE_ATTRIBUTION || "").replace(/[<>]/g, "").trim().slice(0, 200);
    return {
        url,
        attribution: attribution || OSM_ATTRIBUTION,
        maxZoom: zoom >= 1 && zoom <= 22 ? zoom : 19,
        provider: "custom"
    };
}

const AOT_QUEUE_URL = "https://ezqueue.airportthai.co.th/fems/#/mainmenu/queue-booking/view";

// Script served at /api/map-config.js, loaded before osm-map.js.
function script(env = process.env) {
    const { url, attribution, maxZoom } = config(env);
    const json = JSON.stringify({ url, attribution, maxZoom }).replace(/</g, "\\u003c");
    // AOT_QUEUE_URL: the AOT truck-queue booking site, opened from Terminal -> AOT and mobile step 3.
    // Unset means the AOT EZ Queue site; set it to change the link, or to anything not https to hide it.
    const raw = String(env.AOT_QUEUE_URL ?? "").trim() || AOT_QUEUE_URL;
    const aot = /^https:\/\/[^\s"'<>\\]+$/.test(raw) ? raw.slice(0, 500) : "";
    return `window.SCD_MAP_TILES=${json};\nwindow.SCD_AOT_QUEUE_URL=${JSON.stringify(aot).replace(/</g, "\\u003c")};\n`;
}

module.exports = { config, script, OSM_URL, OSM_ATTRIBUTION, AOT_QUEUE_URL };
