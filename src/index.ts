import { haversineKm } from "./classifier.ts";
import { fetchChargyLiveStations } from "./providers/chargy.ts";
import { geocodeLondonQuery } from "./providers/geocode.ts";
import { fetchOcmChargers } from "./providers/ocm.ts";
import { fetchOverpassChargers } from "./providers/overpass.ts";
import { enrichWithTomTomAvailability } from "./providers/tomtom.ts";
import type { ChargerStation, Env } from "./types.ts";
import { MANIFEST_JSON, renderHtml } from "./ui.ts";

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
    },
  });
}

const PLACEHOLDER_ADDR = "London street / bay";

function mergeStations(osmList: ChargerStation[], ocmList: ChargerStation[]): ChargerStation[] {
  const merged = [...osmList];
  for (const ocm of ocmList) {
    const nearby = merged.find((s) => haversineKm(s.lat, s.lon, ocm.lat, ocm.lon) < 0.04);
    if (nearby) {
      nearby.source = "ocm+osm";
      if ((!nearby.address || nearby.address === PLACEHOLDER_ADDR) && ocm.address && ocm.address !== PLACEHOLDER_ADDR) {
        nearby.address = ocm.address;
      }
      if ((nearby.name === nearby.operator || nearby.name.includes(PLACEHOLDER_ADDR)) && ocm.name) {
        nearby.name = ocm.name;
      }
      if (!nearby.usageCost && ocm.usageCost) nearby.usageCost = ocm.usageCost;
      if (!nearby.accessNotes && ocm.accessNotes) nearby.accessNotes = ocm.accessNotes;
      if (ocm.totalConnectors > nearby.totalConnectors) {
        nearby.totalConnectors = ocm.totalConnectors;
      }
      if (ocm.inUseConnectors !== null) {
        nearby.inUseConnectors = ocm.inUseConnectors;
      }
      if (ocm.operationalStatus !== "unknown") {
        nearby.operationalStatus = ocm.operationalStatus;
        nearby.statusLabel = ocm.statusLabel;
      }
      if (nearby.parkingStatus === "unknown" && ocm.parkingStatus !== "unknown") {
        nearby.parkingStatus = ocm.parkingStatus;
        nearby.parkingReason = ocm.parkingReason;
      }
    } else {
      merged.push(ocm);
    }
  }
  return merged;
}

async function enrichMissingAddresses(stations: ChargerStation[]): Promise<void> {
  const missing = stations.filter((s) => !s.address || s.address === PLACEHOLDER_ADDR);
  if (missing.length === 0) return;

  const batch = missing.slice(0, 100);
  try {
    const res = await fetch("https://api.postcodes.io/postcodes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        geolocations: batch.map((s) => ({ longitude: s.lon, latitude: s.lat, limit: 1 })),
      }),
    });
    if (!res.ok) return;
    const json = (await res.json()) as {
      result?: Array<{
        result: Array<{ postcode?: string; admin_ward?: string; admin_district?: string }> | null;
      }>;
    };
    const items = json.result ?? [];
    for (let i = 0; i < batch.length && i < items.length; i++) {
      const hit = items[i]?.result?.[0];
      if (!hit) continue;
      const addr = [hit.admin_ward, hit.admin_district, hit.postcode].filter(Boolean).join(", ");
      if (addr) {
        batch[i].address = addr;
        if (batch[i].name === batch[i].operator || batch[i].name.includes(PLACEHOLDER_ADDR)) {
          batch[i].name = `${batch[i].operator} — ${hit.postcode || hit.admin_ward || addr}`;
        }
      }
    }
  } catch {
    // Ignore reverse-geocode failure
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === "/" || path === "/index.html") {
      return new Response(renderHtml(), {
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    }

    if (path === "/manifest.json") {
      return new Response(MANIFEST_JSON, {
        headers: { "Content-Type": "application/manifest+json; charset=utf-8" },
      });
    }

    if (path === "/api/health") {
      const providers = ["postcodes.io", "overpass", "char.gy-ocpi"];
      if (env.OCM_API_KEY) providers.push("openchargemap");
      if (env.TOMTOM_API_KEY) providers.push("tomtom-ev");
      return jsonResponse({
        ok: true,
        hasOcmKey: Boolean(env.OCM_API_KEY),
        hasTomTomKey: Boolean(env.TOMTOM_API_KEY),
        providers,
      });
    }

    if (path === "/api/search") {
      const location = url.searchParams.get("location") || "Soho";
      const radiusKm = Math.min(10, Math.max(0.25, Number(url.searchParams.get("radiusKm") || "1")));
      const minKw = Number(url.searchParams.get("minKw") || "0");
      const connector = (url.searchParams.get("connector") || "").toLowerCase();
      const parkingFilter = url.searchParams.get("parkingFilter") || "free_and_conditional";

      const latParam = url.searchParams.get("lat");
      const lonParam = url.searchParams.get("lon");
      const parsedLat = latParam !== null && latParam !== "" ? Number(latParam) : NaN;
      const parsedLon = lonParam !== null && lonParam !== "" ? Number(lonParam) : NaN;

      const geo =
        Number.isFinite(parsedLat) && Number.isFinite(parsedLon)
          ? {
              lat: parsedLat,
              lon: parsedLon,
              label: `Map area (${parsedLat.toFixed(4)}, ${parsedLon.toFixed(4)})`,
            }
          : await geocodeLondonQuery(location);
      if (!geo) {
        return jsonResponse({ error: `Could not locate "${location}" in London.` }, 404);
      }

      const [osmRes, ocmRes, chargyRes] = await Promise.allSettled([
        fetchOverpassChargers({ lat: geo.lat, lon: geo.lon, radiusKm }),
        env.OCM_API_KEY
          ? fetchOcmChargers({ apiKey: env.OCM_API_KEY, lat: geo.lat, lon: geo.lon, radiusKm })
          : Promise.resolve([] as ChargerStation[]),
        fetchChargyLiveStations({ lat: geo.lat, lon: geo.lon, radiusKm }),
      ]);

      const osmStations = osmRes.status === "fulfilled" ? osmRes.value : [];
      const ocmStations = ocmRes.status === "fulfilled" ? ocmRes.value : [];
      const chargyStations = chargyRes.status === "fulfilled" ? chargyRes.value : [];

      if (osmRes.status === "rejected" && ocmRes.status === "rejected") {
        return jsonResponse(
          { error: `Upstream charger lookup failed: ${osmRes.reason}` },
          502
        );
      }

      const allStations = mergeStations(
        mergeStations(osmStations, ocmStations),
        chargyStations
      ).sort((a, b) => a.distanceKm - b.distanceKm);

      await enrichMissingAddresses(allStations);

      const counts = {
        free_while_charging: 0,
        conditional: 0,
        paid_parking: 0,
        unknown: 0,
      };
      for (const s of allStations) counts[s.parkingStatus] += 1;

      const filtered = allStations.filter((s) => {
        if (minKw > 0 && (s.maxPowerKw === null || s.maxPowerKw < minKw)) return false;
        if (
          connector &&
          !s.connectors.some((c) => c.type.toLowerCase().includes(connector))
        ) {
          return false;
        }
        if (parkingFilter === "free_only") return s.parkingStatus === "free_while_charging";
        if (parkingFilter === "free_and_conditional") {
          return s.parkingStatus === "free_while_charging" || s.parkingStatus === "conditional";
        }
        return true;
      });

      if (env.TOMTOM_API_KEY && filtered.length > 0) {
        await enrichWithTomTomAvailability({
          apiKey: env.TOMTOM_API_KEY,
          stations: filtered,
          lat: geo.lat,
          lon: geo.lon,
          radiusKm,
        });
      }

      return jsonResponse({
        resolvedLabel: geo.label,
        center: { lat: geo.lat, lon: geo.lon },
        radiusKm,
        counts,
        stations: filtered,
      });
    }

    return jsonResponse({ error: "Not found" }, 404);
  },
};
