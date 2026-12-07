import type { ParkingStatus } from "./types.ts";

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function classifyParking(params: {
  feeTag?: string | null;
  parkingFeeTag?: string | null;
  maxStay?: string | null;
  accessTag?: string | null;
  operator?: string | null;
  name?: string | null;
  usageCost?: string | null;
  comments?: string | null;
}): { status: ParkingStatus; reason: string } {
  const combined = [
    params.name,
    params.operator,
    params.usageCost,
    params.comments,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  const fee = (params.parkingFeeTag || params.feeTag || "").toLowerCase();
  const access = (params.accessTag || "").toLowerCase();
  const maxStay = (params.maxStay || "").trim();

  // Explicit paid parking signals
  if (
    fee === "yes" &&
    !combined.includes("free parking while charging") &&
    !combined.includes("no parking fee")
  ) {
    return { status: "paid_parking", reason: "OSM fee=yes (parking fee applies)" };
  }

  if (
    /\b(ncp|q-park|qpark|pay\s*&\s*display|pay and display|parking fees? apply|car park fee|tariff applies to parking|ringgo|paybyphone)\b/i.test(
      combined
    )
  ) {
    return {
      status: "paid_parking",
      reason: "Car park / Pay & Display fee noted",
    };
  }

  // Explicit free while charging / no parking fee
  if (
    params.parkingFeeTag?.toLowerCase() === "no" ||
    /\b(free parking while charging|no parking fee|free parking for ev|no parking charge|ev bay only|on-street lamp|lamp column|lamppost)\b/i.test(
      combined
    )
  ) {
    if (maxStay) {
      return {
        status: "conditional",
        reason: `No parking fee noted, max stay: ${maxStay}`,
      };
    }
    return {
      status: "free_while_charging",
      reason: "No parking fee / EV-bay or lamp-column charger",
    };
  }

  // Conditional / time-limited / customer-only
  if (
    maxStay ||
    access === "customers" ||
    /\b(max stay|maximum stay|customers? only|permit|cpz|restricted|hours|2h|3h|4h|supermarket|tesco|sainsbury|waitrose|lidl|aldi|asda|hotel)\b/i.test(
      combined
    )
  ) {
    return {
      status: "conditional",
      reason: maxStay
        ? `Time-limited parking (max stay ${maxStay})`
        : "Conditional / time-limited or customer parking",
    };
  }

  // On-street London networks (Ubitricity, Source London, Connected Kerb, Char.gy, Total Energies, Shell Recharge, Qwello, Zest, Blink, Mer, GeniePoint)
  if (
    /\b(ubitricity|char\.?gy|source london|connected kerb|believ|trojan|total\s*energies|shell recharge|qwello|zest|blink|eb charging|mer|geniepoint)\b/i.test(
      combined
    ) &&
    fee !== "yes"
  ) {
    return {
      status: "free_while_charging",
      reason: "On-street London EV bay / lamp-column network (check local borough bay signage)",
    };
  }

  if (fee === "no") {
    return { status: "free_while_charging", reason: "OSM fee=no" };
  }

  return {
    status: "unknown",
    reason: "No parking fee metadata recorded — verify street signage",
  };
}
