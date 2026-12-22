import { test } from "node:test";
import assert from "node:assert/strict";
import { pickupAlertEmail, sendSubmittedEmail, sendUnsignedSoonEmail } from "./contract-email.js";

process.env.PARTNER_EMAIL = "partner@y.com";
process.env.CONTRACT_OWNER_EMAIL = "boss@x.com";

const row = (vehicleId, guestName) => ({ id: "aaaaaaaaaaaa", vehicleId, guestName, email: "g@x.com", startDate: "2027-05-10", pickupTime: "10:00" });
const collect = () => {
  const sent = [];
  return { sent, send: async (m) => sent.push(m) };
};

test("contract emails of the partner camper also reach the company", async () => {
  const { sent, send } = collect();
  await sendSubmittedEmail(row("alc-partner", "Ana"), { send });
  assert.deepEqual(sent[0].to, ["partner@y.com", "boss@x.com"]);
  assert.deepEqual(pickupAlertEmail(row("alc-partner", "Ana")).to, ["partner@y.com", "boss@x.com"]);
  assert.equal(pickupAlertEmail(row("vlc-yearling", "Ana")).to, "boss@x.com");
});

test("unsigned list: one email per camper owner, the partner never sees the other camper", async () => {
  const { sent, send } = collect();
  await sendUnsignedSoonEmail([row("alc-partner", "Alba"), row("vlc-yearling", "Vera"), row("alc-partner", "Aldo")], { send });
  assert.equal(sent.length, 2);
  const partner = sent.find((m) => [].concat(m.to).includes("partner@y.com"));
  assert.deepEqual(partner.to, ["partner@y.com", "boss@x.com"]);
  assert.match(partner.html, /Alba[\s\S]*Aldo/);
  assert.doesNotMatch(partner.html, /Vera/);
  assert.equal(sent.find((m) => m !== partner).to, "boss@x.com");
});
