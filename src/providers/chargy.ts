import { haversineKm } from "../classifier.ts";
import type { ChargerStation, ConnectorInfo, OperationalStatus } from "../types.ts";

/**
 * Queries char.gy's open, unauthenticated UK Public Charge Point Regulations OCPI 2.2.1 feed
 * (https://char.gy/open-ocpi/locations) for live London lamp-column availability.
 */
export async function fetchChargyLiveStations(params: {
  lat: number;
  lon: number;
  radiusKm: number;
}): Promise<ChargerStation[]> {
  const stations: ChargerStation[] = [];
  // Fetch first 2 pages (up to 200 locations) or filter by distance
  const url = "https://char.gy/open-ocpi/locations?limit=200&offset=0";

  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json", "User-Agent": "london-ev-charging-dashboard/0.1" },
    });
    if (!res.ok) return stations;

    const json = (await res.json()) as { data?: any[] } | any[];
    const items = Array.isArray(json) ? json : json.data ?? [];

    for (const loc of items) {
      const lat = Number(loc.coordinates?.latitude);
      const lon = Number(loc.coordinates?.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

      const dist = haversineKm(params.lat, params.lon, lat, lon);
      if (dist > params.radiusKm) continue;

      const evses: any[] = loc.evses ?? [];
      let totalConnectors = 0;
      let inUse = 0;
      let available = 0;
      let offline = 0;
      let maxPowerKw: number | null = null;
      const connectors: ConnectorInfo[] = [];

      for (const evse of evses) {
        const st = String(evse.status || "").toUpperCase();
        const evseConns: any[] = evse.connectors ?? [];
        const count = evseConns.length || 1;
        totalConnectors += count;

        if (st === "AVAILABLE") available += count;
        else if (st === "CHARGING" || st === "RESERVED" || st === "BLOCKED") inUse += count;
        else if (st === "OUTOFORDER" || st === "INOPERATIVE") offline += count;

        for (const c of evseConns) {
          const kw = typeof c.max_electric_power === "number" ? Math.round(c.max_electric_power / 1000) : null;
          if (kw !== null && (maxPowerKw === null || kw > maxPowerKw)) maxPowerKw = kw;
          connectors.push({
            type: c.standard === "IEC_62196_T2" ? "Type 2" : String(c.standard || "Type 2"),
            powerKw: kw,
            quantity: 1,
          });
        }
      }

      if (totalConnectors === 0) totalConnectors = 1;
      const operationalStatus: OperationalStatus =
        available > 0 ? "operational" : offline === totalConnectors ? "offline" : "operational";
      const statusLabel = `${available}/${totalConnectors} available (${inUse} in use)`;

      stations.push({
        id: `chargy-${loc.id}`,
        name: loc.name || `char.gy ${loc.address || ""}`.trim(),
        operator: "char.gy (Live OCPI)",
        address: [loc.address, loc.city, loc.postal_code].filter(Boolean).join(", "),
        lat,
        lon,
        distanceKm: dist,
        maxPowerKw,
        totalConnectors,
        inUseConnectors: inUse,
        operationalStatus,
        statusLabel,
        connectors: connectors.length > 0 ? connectors : [{ type: "Type 2", powerKw: 5, quantity: totalConnectors }],
        usageCost: null,
        parkingStatus: "conditional",
        parkingReason: "On-street char.gy lamp-column bay — check local CPZ / resident permit hours (08:30–18:30)",
        maxStay: null,
        accessNotes: loc.parking_type ? `Parking type: ${loc.parking_type}` : null,
        source: "ocm",
      });
    }
  } catch {
    // Fail open if char.gy feed is temporarily slow
  }

  return stations;
}
