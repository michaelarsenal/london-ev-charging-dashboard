import { classifyParking, haversineKm } from "../classifier.ts";
import type { ChargerStation, ConnectorInfo } from "../types.ts";

export async function fetchOcmChargers(params: {
  apiKey: string;
  lat: number;
  lon: number;
  radiusKm: number;
}): Promise<ChargerStation[]> {
  const url =
    `https://api.openchargemap.io/v3/poi/?output=json&countrycode=GB` +
    `&latitude=${params.lat}&longitude=${params.lon}` +
    `&distance=${params.radiusKm}&distanceunit=KM&maxresults=150&compact=false&verbose=false` +
    `&key=${encodeURIComponent(params.apiKey)}`;

  const res = await fetch(url, {
    headers: { "User-Agent": "london-ev-charging-dashboard/0.1" },
  });
  if (!res.ok) return [];

  const pois = (await res.json()) as any[];
  const stations: ChargerStation[] = [];

  for (const poi of pois) {
    const addr = poi.AddressInfo;
    if (!addr || typeof addr.Latitude !== "number" || typeof addr.Longitude !== "number") continue;

    const operator = poi.OperatorInfo?.Title || "Unknown Operator";
    const address = [addr.AddressLine1, addr.Town, addr.Postcode].filter(Boolean).join(", ");
    const name = addr.Title || operator;

    let maxPowerKw: number | null = null;
    let totalConnectors = 0;
    const connectors: ConnectorInfo[] = [];
    for (const conn of poi.Connections ?? []) {
      const kw = typeof conn.PowerKW === "number" ? conn.PowerKW : null;
      if (kw !== null && (maxPowerKw === null || kw > maxKwOrZero(maxPowerKw))) {
        maxPowerKw = kw;
      }
      const qty = typeof conn.Quantity === "number" && conn.Quantity > 0 ? conn.Quantity : 1;
      totalConnectors += qty;
      connectors.push({
        type: conn.ConnectionType?.Title || "EV Connector",
        powerKw: kw,
        quantity: qty,
      });
    }
    if (totalConnectors === 0 && typeof poi.NumberOfPoints === "number" && poi.NumberOfPoints > 0) {
      totalConnectors = poi.NumberOfPoints;
    }
    if (totalConnectors === 0) totalConnectors = 1;

    const isOp = poi.StatusType?.IsOperational;
    const operationalStatus =
      isOp === true ? "operational" : isOp === false ? "offline" : "unknown";
    const statusLabel = poi.StatusType?.Title || (isOp === true ? "Operational" : "Status Unknown");

    const comments = [addr.AccessComments, poi.GeneralComments].filter(Boolean).join(" ");
    const classified = classifyParking({
      operator,
      name,
      usageCost: poi.UsageCost,
      comments,
    });

    stations.push({
      id: `ocm-${poi.ID}`,
      name,
      operator,
      address,
      lat: addr.Latitude,
      lon: addr.Longitude,
      distanceKm: haversineKm(params.lat, params.lon, addr.Latitude, addr.Longitude),
      maxPowerKw,
      totalConnectors,
      inUseConnectors: null,
      operationalStatus,
      statusLabel,
      connectors,
      usageCost: poi.UsageCost || null,
      parkingStatus: classified.status,
      parkingReason: classified.reason,
      maxStay: null,
      accessNotes: comments || null,
      source: "ocm",
    });
  }

  return stations;
}

function maxKwOrZero(v: number | null): number {
  return v ?? 0;
}
