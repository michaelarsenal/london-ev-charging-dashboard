import assert from "node:assert/strict";
import test from "node:test";
import { classifyParking, haversineKm } from "../src/classifier.ts";

test("classifyParking distinguishes dedicated EV-only bays from lamp-column CPZ bays and paid car parks", () => {
  const freeExplicit = classifyParking({
    operator: "Ubitricity",
    comments: "Dedicated EV bay only, free parking while charging",
  });
  assert.equal(freeExplicit.status, "free_while_charging");

  const totalEnergies = classifyParking({
    name: "Phillimore Gardens",
    operator: "Total Energies (UK)",
  });
  assert.equal(totalEnergies.status, "free_while_charging");

  const lampPostCpz = classifyParking({
    name: "14 Phillimore Gardens",
    operator: "Shell Recharge Solutions (UK)",
  });
  assert.equal(lampPostCpz.status, "conditional");

  const paidPark = classifyParking({
    name: "Kensington Town Hall Car Park",
    usageCost: "Charges Apply",
  });
  assert.equal(paidPark.status, "paid_parking");
});

test("haversineKm computes approximate London distance", () => {
  const km = haversineKm(51.5136, -0.1365, 51.5074, -0.1278);
  assert.ok(km > 0.7 && km < 1.2);
});
