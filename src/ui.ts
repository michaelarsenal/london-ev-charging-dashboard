import { CCZ_POLYGON } from "./cczBoundary.ts";

export const MANIFEST_JSON = JSON.stringify(
  {
    name: "London EV Charging & Free Parking",
    short_name: "LondonEV",
    description: "Find London EV chargers with no parking fees while charging.",
    start_url: "/",
    display: "standalone",
    background_color: "#0b1120",
    theme_color: "#0b1120",
  },
  null,
  2
);

export function renderHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="theme-color" content="#0b1120" />
  <link rel="manifest" href="/manifest.json" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <title>London EV Charging — Free Parking Finder</title>
  <style>
    :root {
      --bg: #0b1120;
      --surface: #111827;
      --surface-2: #1e293b;
      --border: #334155;
      --text: #f1f5f9;
      --muted: #94a3b8;
      --accent: #38bdf8;
      --green: #22c55e;
      --amber: #f59e0b;
      --red: #ef4444;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.45;
    }
    .container { max-width: 1120px; margin: 0 auto; padding: 20px 16px 56px; }
    header {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
      gap: 12px; margin-bottom: 18px;
    }
    h1 { font-size: 1.38rem; margin: 0; letter-spacing: -0.02em; }
    .subtitle { color: var(--muted); font-size: 0.86rem; margin-top: 2px; }
    .pill {
      display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px;
      border-radius: 999px; font-size: 0.76rem; font-weight: 600;
      background: var(--surface-2); border: 1px solid var(--border); color: var(--muted);
    }
    .pill.live { color: var(--green); border-color: rgba(34,197,94,0.4); }
    .pill.warn { color: var(--amber); border-color: rgba(245,158,11,0.45); }
    .pill.danger { color: var(--red); border-color: rgba(239,68,68,0.5); }
    .card {
      background: var(--surface); border: 1px solid var(--border);
      border-radius: 12px; padding: 16px; margin-bottom: 16px;
    }
    .search-grid {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(145px, 1fr));
      gap: 12px; align-items: end;
    }
    label {
      display: block; font-size: 0.72rem; font-weight: 600; color: var(--muted);
      margin-bottom: 5px; text-transform: uppercase; letter-spacing: 0.04em;
    }
    input, select {
      width: 100%; padding: 9px 11px; border-radius: 8px; border: 1px solid var(--border);
      background: var(--surface-2); color: var(--text); font-size: 0.9rem;
    }
    button {
      cursor: pointer; border: none; border-radius: 8px; padding: 10px 14px;
      font-size: 0.88rem; font-weight: 600; transition: opacity 0.15s;
    }
    button:hover { opacity: 0.9; }
    .btn-primary { background: var(--accent); color: #082f49; }
    .summary-strip {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
      gap: 10px; margin-bottom: 16px;
    }
    .stat-box {
      background: var(--surface); border: 1px solid var(--border);
      border-radius: 10px; padding: 10px 12px;
    }
    .stat-val { font-size: 1.25rem; font-weight: 700; }
    .stat-lbl { font-size: 0.75rem; color: var(--muted); }
    .loc-wrap { position: relative; }
    .recent-dropdown {
      position: absolute; top: calc(100% + 4px); left: 0; right: 0; z-index: 1200;
      background: var(--surface-2); border: 1px solid var(--border);
      border-radius: 8px; box-shadow: 0 10px 25px rgba(0,0,0,0.45);
      max-height: 240px; overflow-y: auto;
    }
    .recent-dropdown[hidden] { display: none; }
    .recent-header {
      display: flex; justify-content: space-between; align-items: center;
      padding: 6px 10px; font-size: 0.7rem; font-weight: 700; color: var(--muted);
      text-transform: uppercase; letter-spacing: 0.04em;
      border-bottom: 1px solid var(--border);
    }
    .recent-clear {
      background: transparent; color: var(--accent); padding: 2px 4px;
      font-size: 0.72rem; font-weight: 600; border-radius: 4px;
    }
    .recent-item {
      display: block; width: 100%; text-align: left;
      padding: 8px 11px; background: transparent; color: var(--text);
      font-size: 0.88rem; font-weight: 500; border-radius: 0;
      border-bottom: 1px solid rgba(51,65,85,0.45);
    }
    .recent-item:last-child { border-bottom: none; }
    .recent-item:hover { background: rgba(56,189,248,0.14); opacity: 1; }
    .map-wrap { position: relative; margin-bottom: 16px; }
    #map {
      height: 360px; width: 100%; border-radius: 12px;
      border: 1px solid var(--border);
      background: var(--surface);
    }
    .search-here-btn {
      position: absolute; top: 12px; left: 50%; transform: translateX(-50%);
      z-index: 1000; background: var(--accent); color: #082f49;
      border: 2px solid #0b1120; border-radius: 999px;
      padding: 8px 16px; font-size: 0.84rem; font-weight: 700;
      box-shadow: 0 4px 14px rgba(0,0,0,0.45);
    }
    .search-here-btn[hidden] { display: none; }
    .ccz-legend {
      position: absolute; bottom: 10px; left: 10px; z-index: 1000;
      display: inline-flex; align-items: center; gap: 7px;
      background: rgba(15, 23, 42, 0.9); color: var(--text);
      border: 1px solid var(--border); border-radius: 999px;
      padding: 5px 11px; font-size: 0.74rem; font-weight: 600;
      box-shadow: 0 2px 8px rgba(0,0,0,0.4);
    }
    .ccz-legend.off { opacity: 0.55; }
    .ccz-swatch {
      width: 14px; height: 10px; border-radius: 2px;
      border: 2px dashed #ef4444; background: rgba(239,68,68,0.12);
    }
    .ev-pin {
      display: flex; align-items: center; justify-content: center;
      border-radius: 999px; border: 2px solid #0b1120;
      color: #0b1120; font-weight: 800; font-size: 11px;
      box-shadow: 0 2px 6px rgba(0,0,0,0.45);
      line-height: 1;
    }
    .list { display: flex; flex-direction: column; gap: 12px; }
    .charger-card {
      background: var(--surface); border: 1px solid var(--border);
      border-radius: 12px; padding: 14px 16px;
    }
    .top-row {
      display: flex; flex-wrap: wrap; justify-content: space-between;
      align-items: flex-start; gap: 10px; margin-bottom: 8px;
    }
    .charger-name { font-size: 1.02rem; font-weight: 700; }
    .meta { color: var(--muted); font-size: 0.84rem; margin-top: 2px; }
    .badges-col { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
    .badge {
      padding: 4px 10px; border-radius: 999px; font-size: 0.74rem; font-weight: 700; white-space: nowrap;
    }
    .b-free { background: rgba(34,197,94,0.16); color: #4ade80; border: 1px solid rgba(34,197,94,0.4); }
    .b-cond { background: rgba(245,158,11,0.16); color: #fbbf24; border: 1px solid rgba(245,158,11,0.4); }
    .b-paid { background: rgba(239,68,68,0.16); color: #f87171; border: 1px solid rgba(239,68,68,0.4); }
    .b-unk { background: var(--surface-2); color: var(--muted); border: 1px solid var(--border); }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0; }
    .chip {
      background: var(--surface-2); border: 1px solid var(--border);
      border-radius: 6px; padding: 3px 8px; font-size: 0.78rem;
    }
    .nav-links { display: flex; gap: 8px; margin-top: 10px; flex-wrap: wrap; }
    .nav-links a {
      color: var(--accent); text-decoration: none; font-size: 0.8rem; font-weight: 600;
      padding: 5px 10px; border-radius: 6px; border: 1px solid rgba(56,189,248,0.35);
      background: rgba(56,189,248,0.08);
    }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div>
        <h1>London EV Charging — Free Parking Finder</h1>
        <div class="subtitle">Find London chargers with no parking fees while charging (OpenStreetMap + Postcodes.io + OCM)</div>
      </div>
      <div class="badges-col">
        <div id="quotaBadge" class="pill live" title="Cloudflare Worker subrequests (per search) and TomTom API daily quota">CF: --/50 · TomTom: --/2500</div>
        <div id="sourceBadge" class="pill live">LIVE DATA</div>
      </div>
    </header>

    <div class="card">
      <form id="searchForm" class="search-grid">
        <div class="loc-wrap">
          <label for="location">London Postcode or Area</label>
          <input id="location" autocomplete="off" value="Soho" placeholder="e.g. W8 7QF, SW1A 1AA, Camden" required />
          <div id="recentDropdown" class="recent-dropdown" hidden></div>
        </div>
        <div>
          <label for="radiusKm">Radius</label>
          <select id="radiusKm">
            <option value="0.5">0.5 km</option>
            <option value="1" selected>1.0 km</option>
            <option value="2">2.0 km</option>
            <option value="5">5.0 km</option>
          </select>
        </div>
        <div>
          <label for="minKw">Min Power</label>
          <select id="minKw">
            <option value="0">Any speed</option>
            <option value="7">7 kW+</option>
            <option value="22">22 kW+</option>
            <option value="50">50 kW+ (Rapid)</option>
          </select>
        </div>
        <div>
          <label for="connector">Connector</label>
          <select id="connector">
            <option value="">Any connector</option>
            <option value="CCS">CCS</option>
            <option value="Type 2">Type 2</option>
          </select>
        </div>
        <div>
          <label for="parkingFilter">Parking Filter</label>
          <select id="parkingFilter">
            <option value="free_only" selected>Free Parking While Charging Only</option>
            <option value="free_and_conditional">Free + Conditional (Max Stay)</option>
            <option value="all">Show All (incl. Paid)</option>
          </select>
        </div>
        <div>
          <button type="submit" class="btn-primary" style="width:100%">Search London</button>
        </div>
      </form>
    </div>

    <div id="summaryStrip" class="summary-strip"></div>
    <div class="map-wrap">
      <div id="map"></div>
      <button type="button" id="searchHereBtn" class="search-here-btn" hidden>Search this map area</button>
      <button type="button" id="cczToggle" class="ccz-legend" title="Toggle London Congestion Charge Zone boundary">
        <span class="ccz-swatch"></span>
        <span>Congestion Charge Zone</span>
      </button>
    </div>
    <div id="resultsMeta" class="subtitle" style="margin-bottom:10px;"></div>
    <div id="resultsList" class="list"></div>
  </div>

  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    let map = null;
    let markerLayer = null;
    let cczLayer = null;
    let cczVisible = true;
    const CCZ_COORDS = ${JSON.stringify(CCZ_POLYGON)};
    let lastSearchCenter = null;
    let suppressMovePrompt = false;

    function badgeFor(status) {
      if (status === "free_while_charging") return ["b-free", "NO PARKING FEE", "#22c55e"];
      if (status === "conditional") return ["b-cond", "CONDITIONAL / MAX STAY", "#f59e0b"];
      if (status === "paid_parking") return ["b-paid", "PAID PARKING", "#ef4444"];
      return ["b-unk", "VERIFY SIGNAGE", "#94a3b8"];
    }

    function availabilityVisualFor(s) {
      const total = Math.max(1, s.totalConnectors || 1);
      const hasLive = s.inUseConnectors !== null && s.inUseConnectors !== undefined;
      const avail = hasLive ? Math.max(0, total - s.inUseConnectors) : null;

      if (s.operationalStatus === "offline") {
        return { hasLive, total, avail: 0, badgeCls: "b-paid", pinColor: "#ef4444", stateText: "Offline" };
      }
      if (hasLive) {
        const ratio = avail / total;
        if (avail === 0) {
          return { hasLive, total, avail, badgeCls: "b-paid", pinColor: "#ef4444", stateText: "Unavailable" };
        }
        if (ratio >= 0.5) {
          return { hasLive, total, avail, badgeCls: "b-free", pinColor: "#22c55e", stateText: "Available" };
        }
        return { hasLive, total, avail, badgeCls: "b-cond", pinColor: "#f59e0b", stateText: "Limited" };
      }
      return { hasLive: false, total, avail: null, badgeCls: "b-unk", pinColor: "#94a3b8", stateText: "Live use N/A" };
    }

    function statusBadgeFor(s) {
      const v = availabilityVisualFor(s);
      const countTxt = v.total + " connector" + (v.total === 1 ? "" : "s");
      if (v.hasLive) {
        return [v.badgeCls, v.avail + "/" + v.total + " available · " + v.stateText];
      }
      return [v.badgeCls, countTxt + " · " + v.stateText];
    }

    function parkopediaUrl(s) {
      const addr = String(s.address || s.name || "");
      const pcMatch = addr.match(/\b([A-Za-z]{1,2}\d[A-Za-z\d]?)\s*\d[A-Za-z]{2}\b/);
      const outcode = pcMatch ? pcMatch[1].toLowerCase() : null;
      const firstPart = (addr.split(",")[0] || s.name || "london")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");
      if (outcode && firstPart) {
        return "https://en.parkopedia.co.uk/parking/meter/" + firstPart + "/" + outcode + "/london/";
      }
      return "https://en.parkopedia.co.uk/parking/locations/" + (firstPart || "london") + "_london_united_kingdom/?country=uk";
    }

    function linksFor(s) {
      return {
        gmaps: "https://www.google.com/maps/search/?api=1&query=" + s.lat + "," + s.lon,
        streetview: "https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=" + s.lat + "," + s.lon,
        waze: "https://waze.com/ul?ll=" + s.lat + "%2C" + s.lon + "&navigate=yes",
        electroverse: "https://electroverse.com/map?lat=" + s.lat + "&lng=" + s.lon + "&zoom=18",
        parkopedia: parkopediaUrl(s)
      };
    }

    function escHtml(str) {
      return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }

    const STORAGE_LAST_KEY = "londonEvLastSearch";
    const STORAGE_HISTORY_KEY = "londonEvRecentLocations";

    function getRecentLocations() {
      try {
        const arr = JSON.parse(localStorage.getItem(STORAGE_HISTORY_KEY) || "[]");
        return Array.isArray(arr) ? arr.filter(x => typeof x === "string" && x.trim()) : [];
      } catch {
        return [];
      }
    }

    function saveSearchState(state) {
      try {
        const loc = (state.location || "").trim();
        if (!loc) return;
        localStorage.setItem(STORAGE_LAST_KEY, JSON.stringify({ ...state, location: loc }));
        const hist = getRecentLocations();
        const next = [loc, ...hist.filter(x => x.toLowerCase() !== loc.toLowerCase())].slice(0, 10);
        localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(next));
      } catch {}
    }

    function showRecentDropdown(filterByInput) {
      const dd = document.getElementById("recentDropdown");
      const input = document.getElementById("location");
      if (!dd || !input) return;
      const all = getRecentLocations();
      if (all.length === 0) {
        dd.hidden = true;
        return;
      }
      const q = filterByInput ? input.value.trim().toLowerCase() : "";
      const items = q ? all.filter(x => x.toLowerCase().includes(q)) : all;
      if (items.length === 0) {
        dd.hidden = true;
        return;
      }
      dd.innerHTML =
        '<div class="recent-header"><span>Recent Searches</span><button type="button" class="recent-clear" data-action="clear">Clear</button></div>' +
        items.map(item => '<button type="button" class="recent-item" data-val="' + escHtml(item) + '">' + escHtml(item) + '</button>').join("");
      dd.hidden = false;
    }

    function hideRecentDropdown() {
      const dd = document.getElementById("recentDropdown");
      if (dd) dd.hidden = true;
    }

    function updateQuotaBadge(quota) {
      const badge = document.getElementById("quotaBadge");
      if (!badge || !quota) return;
      const cf = quota.cfSubrequests !== undefined ? quota.cfSubrequests : "--";
      const cfLim = quota.cfSubrequestLimit || 50;
      const tt = quota.tomtomDailyUsed !== undefined ? quota.tomtomDailyUsed : "--";
      const ttLim = quota.tomtomDailyLimit || 2500;
      const cfRatio = typeof cf === "number" ? cf / cfLim : 0;
      const ttRatio = typeof tt === "number" ? tt / ttLim : 0;
      const maxRatio = Math.max(cfRatio, ttRatio);

      badge.classList.remove("live", "warn", "danger");
      if (quota.tomtomRateLimited || maxRatio >= 0.9) {
        badge.classList.add("danger");
      } else if (maxRatio >= 0.7) {
        badge.classList.add("warn");
      } else {
        badge.classList.add("live");
      }
      badge.textContent =
        "CF: " + cf + "/" + cfLim +
        " · TomTom: " + tt + "/" + ttLim +
        (quota.tomtomRateLimited ? " (LIMIT)" : "");
    }

    function applySavedSearch(saved) {
      if (!saved || !saved.location) return;
      document.getElementById("location").value = saved.location;
      if (saved.radiusKm) document.getElementById("radiusKm").value = saved.radiusKm;
      if (saved.minKw !== undefined) document.getElementById("minKw").value = saved.minKw;
      if (saved.connector !== undefined) document.getElementById("connector").value = saved.connector;
      if (saved.parkingFilter) document.getElementById("parkingFilter").value = saved.parkingFilter;
    }

    async function restoreSearchState() {
      try {
        const localSaved = JSON.parse(localStorage.getItem(STORAGE_LAST_KEY) || "null");
        applySavedSearch(localSaved);
      } catch {}

      try {
        const res = await fetch("/api/state");
        if (!res.ok) return;
        const remote = await res.json();
        if (Array.isArray(remote.recentLocations)) {
          localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(remote.recentLocations));
        }
        if (remote.lastSearch && remote.lastSearch.location) {
          localStorage.setItem(STORAGE_LAST_KEY, JSON.stringify(remote.lastSearch));
          applySavedSearch(remote.lastSearch);
        }
        updateQuotaBadge({
          tomtomDailyUsed: remote.tomtomDailyUsed,
          tomtomDailyLimit: remote.tomtomDailyLimit
        });
      } catch {}
    }

    function copyFromBtn(btn) {
      const text = btn.getAttribute("data-copy") || "";
      navigator.clipboard.writeText(text).then(() => {
        const orig = btn.textContent;
        btn.textContent = "Copied!";
        setTimeout(() => { btn.textContent = orig; }, 1200);
      });
    }

    function updateMap(center, stations, preserveView) {
      if (typeof L === "undefined") return;
      lastSearchCenter = { lat: center.lat, lon: center.lon };
      const searchHereBtn = document.getElementById("searchHereBtn");
      if (searchHereBtn) searchHereBtn.hidden = true;

      if (!map) {
        map = L.map("map").setView([center.lat, center.lon], 15);
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: "&copy; OpenStreetMap contributors",
          maxZoom: 19
        }).addTo(map);
        markerLayer = L.layerGroup().addTo(map);
        cczLayer = L.polygon(CCZ_COORDS, {
          color: "#ef4444",
          weight: 2.5,
          opacity: 0.85,
          dashArray: "6 5",
          fillColor: "#ef4444",
          fillOpacity: 0.05,
          interactive: false
        });
        if (cczVisible) cczLayer.addTo(map);
        map.on("moveend", () => {
          if (suppressMovePrompt || !lastSearchCenter) return;
          const c = map.getCenter();
          const dLat = (c.lat - lastSearchCenter.lat) * 111;
          const dLon = (c.lng - lastSearchCenter.lon) * 111 * Math.cos(c.lat * Math.PI / 180);
          if (Math.hypot(dLat, dLon) > 0.08 && searchHereBtn) {
            searchHereBtn.hidden = false;
          }
        });
      } else {
        suppressMovePrompt = true;
        map.setView([center.lat, center.lon], preserveView ? map.getZoom() : 15);
        setTimeout(() => { suppressMovePrompt = false; }, 150);
        markerLayer.clearLayers();
      }

      for (const s of stations) {
        const l = linksFor(s);
        const v = availabilityVisualFor(s);
        const color = v.pinColor;
        const hasLive = v.hasLive;
        const avail = v.avail;
        const pinText = hasLive ? (avail + "/" + v.total) : String(v.total);
        const size = hasLive ? 32 : 26;

        const icon = L.divIcon({
          className: "",
          html: '<div class="ev-pin" style="width:' + size + 'px;height:' + size + 'px;background:' + color + ';">' + pinText + '</div>',
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2]
        });

        const marker = L.marker([s.lat, s.lon], { icon });
        const liveLine = hasLive
          ? "<br/><strong>Live:</strong> " + avail + " available / " + s.inUseConnectors + " occupied"
          : "<br/><strong>Connectors:</strong> " + s.totalConnectors + " (live use N/A)";
        marker.bindPopup(
          "<strong>" + s.name + "</strong><br/>" +
          s.operator + liveLine + "<br/>" +
          '<a href="' + l.electroverse + '" target="_blank">Electroverse</a> · ' +
          '<a href="' + l.parkopedia + '" target="_blank">Parkopedia</a> · ' +
          '<a href="' + l.gmaps + '" target="_blank">Maps</a> · ' +
          '<a href="' + l.streetview + '" target="_blank">Street View</a>'
        );
        marker.addTo(markerLayer);
      }
    }

    async function runSearch(e, coords, skipSave) {
      if (e) e.preventDefault();
      hideRecentDropdown();
      const location = document.getElementById("location").value;
      const radiusKm = document.getElementById("radiusKm").value;
      const minKw = document.getElementById("minKw").value;
      const connector = document.getElementById("connector").value;
      const parkingFilter = document.getElementById("parkingFilter").value;

      const isCoordSearch = Boolean(coords && Number.isFinite(coords.lat) && Number.isFinite(coords.lon));
      if (!isCoordSearch && !skipSave) {
        saveSearchState({ location, radiusKm, minKw, connector, parkingFilter });
      }
      document.getElementById("resultsList").innerHTML = '<div class="card subtitle">Searching London charge points...</div>';

      const params = { location, radiusKm, minKw, connector, parkingFilter };
      if (skipSave) params.save = "0";
      if (isCoordSearch) {
        params.lat = coords.lat.toFixed(5);
        params.lon = coords.lon.toFixed(5);
      }
      const qs = new URLSearchParams(params);
      const res = await fetch("/api/search?" + qs.toString());
      const data = await res.json();

      if (data.quota) updateQuotaBadge(data.quota);

      if (data.error) {
        document.getElementById("resultsList").innerHTML = '<div class="card subtitle">' + data.error + '</div>';
        return;
      }

      const c = data.counts || {};
      document.getElementById("summaryStrip").innerHTML =
        '<div class="stat-box"><div class="stat-val" style="color:#4ade80">' + (c.free_while_charging || 0) + '</div><div class="stat-lbl">No Parking Fee</div></div>' +
        '<div class="stat-box"><div class="stat-val" style="color:#fbbf24">' + (c.conditional || 0) + '</div><div class="stat-lbl">Conditional / Max Stay</div></div>' +
        '<div class="stat-box"><div class="stat-val" style="color:#f87171">' + (c.paid_parking || 0) + '</div><div class="stat-lbl">Paid Car Parks</div></div>' +
        '<div class="stat-box"><div class="stat-val">' + (c.unknown || 0) + '</div><div class="stat-lbl">Verify Signage</div></div>';

      const stations = data.stations || [];
      if (data.center) updateMap(data.center, stations, isCoordSearch);

      document.getElementById("resultsMeta").textContent =
        "Showing " + stations.length + " charger(s) near " + (data.resolvedLabel || location) + " (" + radiusKm + " km radius)";

      const list = document.getElementById("resultsList");
      if (stations.length === 0) {
        list.innerHTML = '<div class="card subtitle">No matching chargers found. Try widening the radius or changing Parking Filter to "Show All".</div>';
        return;
      }

      list.innerHTML = stations.map(s => {
        const [bCls, bTxt] = badgeFor(s.parkingStatus);
        const [stCls, stTxt] = statusBadgeFor(s);
        const conns = (s.connectors || []).map(cn =>
          '<span class="chip">' + cn.quantity + 'x ' + cn.type + (cn.powerKw ? ' · ' + cn.powerKw + ' kW' : '') + '</span>'
        ).join("");
        const l = linksFor(s);

        return '<div class="charger-card">' +
          '<div class="top-row">' +
            '<div>' +
              '<div class="charger-name">' + s.name + '</div>' +
              '<div class="meta">' + s.operator + ' · ' + s.address + ' · <strong>' + s.distanceKm.toFixed(2) + ' km</strong></div>' +
            '</div>' +
            '<div class="badges-col">' +
              '<span class="badge ' + stCls + '">' + stTxt + '</span>' +
              '<span class="badge ' + bCls + '">' + bTxt + '</span>' +
            '</div>' +
          '</div>' +
          '<div class="chips">' + conns + (s.usageCost ? '<span class="chip">Tariff: ' + s.usageCost + '</span>' : '') + '</div>' +
          '<div class="meta">' + s.parkingReason + (s.accessNotes ? ' — ' + s.accessNotes : '') + '</div>' +
          '<div class="nav-links">' +
            '<a href="' + l.electroverse + '" target="_blank" rel="noopener">Electroverse Map</a>' +
            '<a href="' + l.parkopedia + '" target="_blank" rel="noopener">Parkopedia</a>' +
            '<a href="' + l.gmaps + '" target="_blank" rel="noopener">Google Maps</a>' +
            '<a href="' + l.streetview + '" target="_blank" rel="noopener">Street View</a>' +
            '<a href="' + l.waze + '" target="_blank" rel="noopener">Waze</a>' +
            '<button type="button" data-copy="' + (s.address || s.name).replace(/"/g, "&quot;") + '" onclick="copyFromBtn(this)" style="padding:5px 10px;font-size:0.8rem;background:var(--surface-2);color:var(--text);border:1px solid var(--border);">Copy Address</button>' +
          '</div>' +
        '</div>';
      }).join("");
    }

    const locInput = document.getElementById("location");
    const recentDd = document.getElementById("recentDropdown");
    locInput.addEventListener("focus", () => showRecentDropdown(false));
    locInput.addEventListener("click", () => showRecentDropdown(false));
    locInput.addEventListener("input", () => showRecentDropdown(true));
    locInput.addEventListener("keydown", (e) => {
      if (e.key === "Escape") hideRecentDropdown();
    });
    locInput.addEventListener("blur", () => {
      setTimeout(hideRecentDropdown, 140);
    });
    recentDd.addEventListener("mousedown", (e) => {
      e.preventDefault();
      const btn = e.target.closest("button");
      if (!btn) return;
      if (btn.getAttribute("data-action") === "clear") {
        try { localStorage.removeItem(STORAGE_HISTORY_KEY); } catch {}
        fetch("/api/state", { method: "DELETE" }).catch(() => {});
        hideRecentDropdown();
        return;
      }
      const val = btn.getAttribute("data-val");
      if (val) {
        locInput.value = val;
        hideRecentDropdown();
        runSearch();
      }
    });

    document.getElementById("searchHereBtn").addEventListener("click", () => {
      if (!map) return;
      const c = map.getCenter();
      document.getElementById("searchHereBtn").hidden = true;
      runSearch(null, { lat: c.lat, lon: c.lng });
    });

    document.getElementById("cczToggle").addEventListener("click", () => {
      cczVisible = !cczVisible;
      document.getElementById("cczToggle").classList.toggle("off", !cczVisible);
      if (map && cczLayer) {
        if (cczVisible) cczLayer.addTo(map);
        else map.removeLayer(cczLayer);
      }
    });

    document.getElementById("searchForm").addEventListener("submit", runSearch);
    (async () => {
      await restoreSearchState();
      runSearch(null, null, true);
    })();
  </script>
</body>
</html>`;
}
