const LONDON_AREAS: Record<string, { lat: number; lon: number; label: string }> = {
  "CENTRAL LONDON": { lat: 51.5074, lon: -0.1278, label: "Central London" },
  LONDON: { lat: 51.5074, lon: -0.1278, label: "Central London" },
  SOHO: { lat: 51.5136, lon: -0.1365, label: "Soho, W1" },
  WESTMINSTER: { lat: 51.4975, lon: -0.1357, label: "Westminster, SW1" },
  MAYFAIR: { lat: 51.5095, lon: -0.1476, label: "Mayfair, W1" },
  CAMDEN: { lat: 51.539, lon: -0.1426, label: "Camden, NW1" },
  SHOREDITCH: { lat: 51.5229, lon: -0.0777, label: "Shoreditch, E1/EC2" },
  "CANARY WHARF": { lat: 51.5054, lon: -0.0235, label: "Canary Wharf, E14" },
  KENSINGTON: { lat: 51.4991, lon: -0.1938, label: "Kensington, W8" },
  CHELSEA: { lat: 51.4875, lon: -0.1687, label: "Chelsea, SW3" },
  PADDINGTON: { lat: 51.5154, lon: -0.1755, label: "Paddington, W2" },
  "KINGS CROSS": { lat: 51.5308, lon: -0.1238, label: "King's Cross, N1C" },
  "KING'S CROSS": { lat: 51.5308, lon: -0.1238, label: "King's Cross, N1C" },
  STRATFORD: { lat: 51.5416, lon: -0.0033, label: "Stratford, E15" },
  GREENWICH: { lat: 51.4826, lon: -0.0077, label: "Greenwich, SE10" },
  BRIXTON: { lat: 51.4613, lon: -0.1156, label: "Brixton, SW9" },
  HAMMERSMITH: { lat: 51.4927, lon: -0.2248, label: "Hammersmith, W6" },
  ISLINGTON: { lat: 51.5362, lon: -0.1033, label: "Islington, N1" },
  WIMBLEDON: { lat: 51.4214, lon: -0.2064, label: "Wimbledon, SW19" },
  HEATHROW: { lat: 51.47, lon: -0.4543, label: "Heathrow, TW6" },
};

export async function geocodeLondonQuery(
  rawQuery: string
): Promise<{ lat: number; lon: number; label: string } | null> {
  const q = rawQuery.trim();
  if (!q) return LONDON_AREAS.LONDON;

  const upper = q.toUpperCase();
  if (LONDON_AREAS[upper]) {
    return LONDON_AREAS[upper];
  }

  // Try UK full postcode via postcodes.io (free, no API key)
  const compact = upper.replace(/\s+/g, "");
  if (/^[A-Z]{1,2}\d[A-Z\d]?\d[A-Z]{2}$/.test(compact)) {
    const res = await fetch(`https://api.postcodes.io/postcodes/${encodeURIComponent(compact)}`);
    if (res.ok) {
      const json = (await res.json()) as {
        result?: { latitude: number; longitude: number; postcode: string; admin_district?: string };
      };
      if (json.result) {
        return {
          lat: json.result.latitude,
          lon: json.result.longitude,
          label: `${json.result.postcode}${json.result.admin_district ? ` (${json.result.admin_district})` : ""}`,
        };
      }
    }
  }

  // Try UK outcode (e.g., SW1A, E14, NW1, W1)
  if (/^[A-Z]{1,2}\d[A-Z\d]?$/.test(compact)) {
    const res = await fetch(`https://api.postcodes.io/outcodes/${encodeURIComponent(compact)}`);
    if (res.ok) {
      const json = (await res.json()) as {
        result?: { latitude: number; longitude: number; outcode: string };
      };
      if (json.result) {
        return {
          lat: json.result.latitude,
          lon: json.result.longitude,
          label: `${json.result.outcode}, London`,
        };
      }
    }
  }

  // Fallback to Nominatim bounded to Greater London
  try {
    const url =
      `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=gb` +
      `&q=${encodeURIComponent(`${q}, London, UK`)}`;
    const res = await fetch(url, {
      headers: { "User-Agent": "london-ev-charging-dashboard/0.1" },
    });
    if (res.ok) {
      const arr = (await res.json()) as Array<{ lat: string; lon: string; display_name: string }>;
      if (arr.length > 0) {
        return {
          lat: Number(arr[0].lat),
          lon: Number(arr[0].lon),
          label: arr[0].display_name.split(",").slice(0, 2).join(", "),
        };
      }
    }
  } catch {
    // Ignore
  }

  return null;
}
