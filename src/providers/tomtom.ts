import { haversineKm } from "../classifier.ts";
import type { ChargerStation } from "../types.ts";

interface TomTomPark {
  lat: number;
  lon: number;
  availabilityId: string;
}

export async function enrichWithTomTomAvailability(params: {
  apiKey: string;
  stations: ChargerStation[];
  lat: number;
  lon: number;
  radiusKm: number;
}): Promise<{ uncachedCalls: number; rateLimited: boolean }> {
  let uncachedCalls = 0;
  let rateLimited = false;

  const needsLive = params.stations.filter((s) => s.inUseConnectors === null);
  if (needsLive.length === 0) return { uncachedCalls, rateLimited };

  const radiusM = Math.min(10000, Math.max(250, Math.round(params.radiusKm * 1000)));
  const searchUrl =
    `https://api.tomtom.com/search/2/nearbySearch/.json` +
    `?lat=${params.lat}&lon=${params.lon}&radius=${radiusM}&categorySet=7309&limit=100` +
    `&key=${encodeURIComponent(params.apiKey)}`;

  let parks: TomTomPark[] = [];
  try {
    uncachedCalls += 1;
    const res = await fetch(searchUrl);
    if (!res.ok) {
      if (res.status === 429 || res.status === 403) rateLimited = true;
      return { uncachedCalls, rateLimited };
    }
    const json = (await res.json()) as {
      results?: Array<{
        position?: { lat?: number; lon?: number };
        dataSources?: { chargingAvailability?: { id?: string } };
      }>;
    };
    for (const r of json.results ?? []) {
      const id = r.dataSources?.chargingAvailability?.id;
      const lat = r.position?.lat;
      const lon = r.position?.lon;
      if (id && typeof lat === "number" && typeof lon === "number") {
        parks.push({ lat, lon, availabilityId: id });
      }
    }
  } catch {
    return { uncachedCalls, rateLimited };
  }

  if (parks.length === 0) return { uncachedCalls, rateLimited };

  // Match each station needing live status to its closest TomTom park (within 65m),
  // capped at 38 calls to stay safely within Cloudflare Workers' 50-subrequest limit.
  const pairs: Array<{ station: ChargerStation; availabilityId: string }> = [];
  for (const station of needsLive) {
    let best: TomTomPark | null = null;
    let bestDist = 0.065;
    for (const p of parks) {
      const d = haversineKm(station.lat, station.lon, p.lat, p.lon);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    if (best) {
      pairs.push({ station, availabilityId: best.availabilityId });
      if (pairs.length >= 38) break;
    }
  }

  const edgeCache =
    typeof caches !== "undefined" ? (caches as unknown as { default?: Cache }).default : undefined;

  await Promise.allSettled(
    pairs.map(async ({ station, availabilityId }) => {
      const availUrl =
        `https://api.tomtom.com/search/2/chargingAvailability.json` +
        `?chargingAvailability=${encodeURIComponent(availabilityId)}` +
        `&key=${encodeURIComponent(params.apiKey)}`;
      const cacheKey = new Request(`https://tomtom-cache.local/avail/${encodeURIComponent(availabilityId)}`);

      let res: Response | undefined = edgeCache ? await edgeCache.match(cacheKey) : undefined;
      if (!res) {
        uncachedCalls += 1;
        const fetched = await fetch(availUrl);
        if (!fetched.ok) {
          if (fetched.status === 429 || fetched.status === 403) rateLimited = true;
          return;
        }
        const body = await fetched.text();
        res = new Response(body, {
          headers: {
            "Content-Type": "application/json",
            "Cache-Control": "public, max-age=60",
          },
        });
        if (edgeCache) {
          await edgeCache.put(cacheKey, res.clone());
        }
      }

      const data = (await res.json()) as {
        connectors?: Array<{
          total?: number;
          availability?: {
            current?: {
              available?: number;
              occupied?: number;
              reserved?: number;
              unknown?: number;
              outOfService?: number;
            };
          };
        }>;
      };

      let total = 0;
      let available = 0;
      let occupied = 0;
      let outOfService = 0;

      for (const c of data.connectors ?? []) {
        const cur = c.availability?.current;
        if (!cur) continue;
        total += c.total ?? 0;
        available += cur.available ?? 0;
        occupied += (cur.occupied ?? 0) + (cur.reserved ?? 0) + (cur.outOfService ?? 0);
        outOfService += cur.outOfService ?? 0;
      }

      if (total > 0 && available + occupied > 0) {
        station.totalConnectors = total;
        station.inUseConnectors = occupied;
        if (outOfService >= total) {
          station.operationalStatus = "offline";
          station.statusLabel = "Out of Service";
        } else {
          station.operationalStatus = "operational";
          station.statusLabel = `${available} available / ${occupied} unavailable`;
        }
      }
    })
  );

  return { uncachedCalls, rateLimited };
}
