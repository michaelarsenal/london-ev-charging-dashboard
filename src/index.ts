import { haversineKm } from "./classifier.ts";
import { fetchChargyLiveStations } from "./providers/chargy.ts";
import { geocodeLondonQuery } from "./providers/geocode.ts";
import { fetchOcmChargers } from "./providers/ocm.ts";
import { fetchOverpassChargers } from "./providers/overpass.ts";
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

function mergeStations(osmList: ChargerStation[], ocmList: ChargerStation[]): ChargerStation[] {
  const merged = [...osmList];
  for (const ocm of ocmList) {
    const nearby = merged.find((s) => haversineKm(s.lat, s.lon, ocm.lat, ocm.lon) < 0.04);
    if (nearby) {
      nearby.source = "ocm+osm";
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
      return jsonResponse({
        ok: true,
        hasOcmKey: Boolean(env.OCM_API_KEY),
        providers: env.OCM_API_KEY
          ? ["postcodes.io", "overpass", "openchargemap", "char.gy-ocpi"]
          : ["postcodes.io", "overpass", "char.gy-ocpi"],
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
