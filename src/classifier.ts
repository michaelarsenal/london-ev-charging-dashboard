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

  // 1. Explicit paid parking / car parks
  if (
    fee === "yes" &&
    !combined.includes("free parking while charging") &&
    !combined.includes("no parking fee")
  ) {
    return { status: "paid_parking", reason: "OSM fee=yes (parking fee applies)" };
  }

  if (
    /\b(ncp|q-park|qpark|car park|multi-storey|pay\s*&\s*display|pay and display|parking fees? apply|car park fee|tariff applies to parking|ringgo|paybyphone|charges apply)\b/i.test(
      combined
    )
  ) {
    return {
      status: "paid_parking",
      reason: "Car park / Pay & Display parking fee applies",
    };
  }

  // 2. Explicit free parking while charging / dedicated EV-only bay evidence
  if (
    params.parkingFeeTag?.toLowerCase() === "no" ||
    fee === "no" ||
    /\b(free parking while charging|no parking fee|free parking for ev|no parking charge|ev bay only|ev only bay|dedicated ev bay)\b/i.test(
      combined
    )
  ) {
    if (maxStay) {
      return {
        status: "conditional",
        reason: `Free parking while charging, max stay: ${maxStay}`,
      };
    }
    return {
      status: "free_while_charging",
      reason: "Confirmed free parking / dedicated EV-only bay",
    };
  }

  // 3. Dedicated London EV-only bay networks (Source London / TotalEnergies)
  if (/\b(source london|total\s*energies|totalenergies)\b/i.test(combined)) {
    return {
      status: "free_while_charging",
      reason: "Dedicated Source London / TotalEnergies EV-only bay (free while charging; check idle/max-stay rules)",
    };
  }

  // 4. Conditional / time-limited / customer-only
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

  // 5. Lamp-column / kerbside networks (often inside CPZ / Resident Permit bays during 08:30–18:30)
  if (
    /\b(ubitricity|shell recharge|char\.?gy|connected kerb|believ|trojan|qwello|zest|blink|eb charging|mer|geniepoint)\b/i.test(
      combined
    )
  ) {
    return {
      status: "conditional",
      reason: "Lamp-column / street bay — often Resident Permit or Pay & Display (08:30–18:30); check CPZ signage",
    };
  }

  return {
    status: "unknown",
    reason: "No daytime parking exemption confirmed — verify street signage",
  };
}
