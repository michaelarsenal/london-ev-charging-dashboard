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
  const query = `[out:json][timeout:18];(node["amenity"="charging_station"](around:${radiusM},${params.lat},${params.lon});way["amenity"="charging_station"](around:${radiusM},${params.lat},${params.lon}););out center tags 200;`;

  const res = await fetch("https://overpass-api.de/api/interpreter", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": "london-ev-charging-dashboard/0.1",
    },
    body: `data=${encodeURIComponent(query)}`,
  });

  if (!res.ok) {
    throw new Error(`Overpass API error (${res.status})`);
  }

  const json = (await res.json()) as {
    elements?: Array<{
      id: number;
      type: string;
      lat?: number;
      lon?: number;
      center?: { lat: number; lon: number };
      tags?: Record<string, string>;
    }>;
  };

  const stations: ChargerStation[] = [];
  for (const el of json.elements ?? []) {
    const lat = el.lat ?? el.center?.lat;
    const lon = el.lon ?? el.center?.lon;
    if (lat === undefined || lon === undefined) continue;

    const tags = el.tags ?? {};
    const operator = tags.operator || tags.network || tags.brand || "Unknown Operator";
    const street = [tags["addr:housenumber"], tags["addr:street"]].filter(Boolean).join(" ");
    const address =
      [street, tags["addr:postcode"]].filter(Boolean).join(", ") ||
      tags.location ||
      "London street / bay";
    const name = tags.name || `${operator} — ${address}`;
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

    stations.push({
      id: `osm-${el.type}-${el.id}`,
      name,
      operator,
      address,
      lat,
      lon,
      distanceKm: haversineKm(params.lat, params.lon, lat, lon),
      maxPowerKw,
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
