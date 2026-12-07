import assert from "node:assert/strict";
import test from "node:test";
import { classifyParking, haversineKm } from "../src/classifier.ts";

test("classifyParking identifies free while charging vs paid car parks", () => {
  const freeBay = classifyParking({
    operator: "Ubitricity",
    comments: "Lamp column charger, free parking while charging",
  });
  assert.equal(freeBay.status, "free_while_charging");

  const totalEnergies = classifyParking({
    name: "Phillimore Gardens",
    operator: "Total Energies (UK)",
  });
  assert.equal(totalEnergies.status, "free_while_charging");

  const paidPark = classifyParking({
    name: "NCP Soho Brewer Street",
    comments: "Car park fee applies in addition to charging",
  });
  assert.equal(paidPark.status, "paid_parking");

  const limited = classifyParking({
    maxStay: "3 hours",
    operator: "Pod Point",
    comments: "Tesco supermarket",
  });
  assert.equal(limited.status, "conditional");
});

test("haversineKm computes approximate London distance", () => {
  const km = haversineKm(51.5136, -0.1365, 51.5074, -0.1278);
  assert.ok(km > 0.7 && km < 1.2);
});
