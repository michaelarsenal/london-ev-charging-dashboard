import { classifyParking, haversineKm } from "../classifier.ts";
import type { ChargerStation, ConnectorInfo } from "../types.ts";

function parseKw(val: string | undefined): number | null {
  if (!val) return null;
  const m = val.match(/(\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) : null;
}

function parseConnectors(tags: Record<string, string>): {
  connectors: ConnectorInfo[];
  maxPowerKw: number | null;
} {
  const connectors: ConnectorInfo[] = [];
  let maxKw: number | null = null;

  const mappings: Array<[string, string]> = [
    ["socket:type2_combo", "CCS (Type 2 Combo)"],
    ["socket:type2", "Type 2"],
    ["socket:type2_cable", "Type 2 (Tethered)"],
    ["socket:chademo", "CHAdeMO"],
    ["socket:tesla_supercharger", "Tesla"],
  ];

  for (const [key, label] of mappings) {
    const qtyRaw = tags[key];
    if (!qtyRaw || qtyRaw === "0" || qtyRaw === "no") continue;
    const quantity = /^\d+$/.test(qtyRaw) ? Number(qtyRaw) : 1;
    const kw = parseKw(tags[`${key}:output`]) ?? parseKw(tags["charging_station:output"]);
    if (kw !== null && (maxKw === null || kw > maxKw)) maxKw = kw;
    connectors.push({ type: label, powerKw: kw, quantity });
  }

  if (connectors.length === 0) {
    const fallbackKw = parseKw(tags["charging_station:output"]);
    if (fallbackKw !== null) maxKw = fallbackKw;
    connectors.push({ type: "EV Charger", powerKw: fallbackKw, quantity: 1 });
  }

  return { connectors, maxPowerKw: maxKw };
}

export async function fetchOverpassChargers(params: {
  lat: number;
  lon: number;
  radiusKm: number;
}): Promise<ChargerStation[]> {
  const radiusM = Math.min(10000, Math.max(250, Math.round(params.radiusKm * 1000)));
  const query = `[out:json][timeout:15];(node["amenity"="charging_station"](around:${radiusM},${params.lat},${params.lon});way["amenity"="charging_station"](around:${radiusM},${params.lat},${params.lon}););out center tags 200;`;

  const endpoints = [
    "https://overpass.private.coffee/api/interpreter",
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
  ];

  let json: {
    elements?: Array<{
      id: number;
      type: string;
      lat?: number;
      lon?: number;
      center?: { lat: number; lon: number };
      tags?: Record<string, string>;
    }>;
  } | null = null;
  let lastErr = "Overpass API unavailable";

  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": "london-ev-charging-dashboard/0.1",
        },
        body: `data=${encodeURIComponent(query)}`,
      });
      if (!res.ok) {
        lastErr = `Overpass ${endpoint} returned ${res.status}`;
        continue;
      }
      const text = await res.text();
      if (!text.trim().startsWith("{")) {
        lastErr = `Overpass ${endpoint} returned non-JSON`;
        continue;
      }
      json = JSON.parse(text);
      break;
    } catch (err) {
      lastErr = err instanceof Error ? err.message : String(err);
    }
  }

  if (!json) {
    throw new Error(lastErr);
  }

  const stations: ChargerStation[] = [];
  for (const el of json.elements ?? []) {
    const lat = el.lat ?? el.center?.lat;
    const lon = el.lon ?? el.center?.lon;
    if (lat === undefined || lon === undefined) continue;

    const tags = el.tags ?? {};
    const operator = tags.operator || tags.network || tags.brand || "Unknown Operator";
    const street = [tags["addr:housenumber"], tags["addr:street"] || tags.street]
      .filter(Boolean)
      .join(" ");
    const address =
      [street, tags["addr:postcode"]].filter(Boolean).join(", ") ||
      tags["addr:full"] ||
      tags.location ||
      (tags.name && tags.name.toLowerCase() !== operator.toLowerCase() ? tags.name : "") ||
      "London street / bay";
    const name = tags.name || (address !== "London street / bay" ? `${operator} — ${address}` : operator);
    const { connectors, maxPowerKw } = parseConnectors(tags);

    const classified = classifyParking({
      feeTag: tags.fee,
      parkingFeeTag: tags["parking:fee"],
      maxStay: tags.maxstay,
      accessTag: tags.access,
      operator,
      name,
      usageCost: tags.charge,
      comments: [tags.description, tags.note].filter(Boolean).join(" "),
    });

    const totalConnectors = connectors.reduce((sum, c) => sum + c.quantity, 0) || 1;

    stations.push({
      id: `osm-${el.type}-${el.id}`,
      name,
      operator,
      address,
      lat,
      lon,
      distanceKm: haversineKm(params.lat, params.lon, lat, lon),
      maxPowerKw,
      totalConnectors,
      inUseConnectors: null,
      operationalStatus: "unknown",
      statusLabel: "Live status via OCPI not published",
      connectors,
      usageCost: tags.charge || null,
      parkingStatus: classified.status,
      parkingReason: classified.reason,
      maxStay: tags.maxstay || null,
      accessNotes: tags.description || tags.note || null,
      source: "osm",
    });
  }

  return stations;
}
