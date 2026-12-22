import { test } from "node:test";
import assert from "node:assert/strict";
import { createMemoryManagerStore, resolveStaffLive, staffAccess } from "./managers.js";
import { SESSION_COOKIE, newSession, sealValue } from "./auth.js";
import { createMemoryContractStore } from "./contracts.js";
import { createContractHandlers } from "./contract-handlers.js";

const ENV = { ADMIN_EMAILS: "boss@example.com", MANAGER_EMAILS: "partner@example.com:alc-partner" };
const SECRET = "session-secret";
const cookieFor = (email) => `${SESSION_COOKIE}=${encodeURIComponent(sealValue(newSession({ id: "u".repeat(32), email, name: "" }, 1_000), SECRET))}`;
const ADD = { action: "staff_save", email: " New@Example.com ", name: " Ana  Ruiz ", vehicleIds: ["alc-partner"] };

function setup(managers = createMemoryManagerStore()) {
  const h = createContractHandlers({
    store: createMemoryContractStore([
      { id: "aaaaaaaaaaaa", vehicleId: "vlc-yearling", status: "pending", guestName: "Ann", email: "a@x.com", startDate: "2027-01-01", endDate: "2027-01-03", createdAt: 3, audit: [] },
      { id: "cccccccccccc", vehicleId: "alc-partner", status: "pending", guestName: "Pat", email: "p@x.com", startDate: "2027-03-01", endDate: "2027-03-03", createdAt: 1, audit: [] },
    ]),
    provider: { name: "own", invite: async () => {} },
    managers,
    adminToken: "tok",
    sessionSecret: SECRET,
    env: ENV,
    secret: "otp",
    now: () => 2_000,
  });
  return async (who, method, { query = {}, body } = {}) => {
    const r = { code: 0, body: null, setHeader() {} };
    r.status = (c) => ((r.code = c), r);
    r.json = (b) => ((r.body = b), r);
    await h.admin({ method, headers: { cookie: cookieFor(who), "content-type": "application/json" }, query, body }, r);
    return r;
  };
}

test("the owner adds a manager: access at once, only to the chosen camper, and it can be taken away", async () => {
  const call = setup();
  assert.equal((await call("new@example.com", "GET")).code, 401);
  const added = await call("boss@example.com", "POST", { body: ADD });
  assert.equal(added.code, 200, JSON.stringify(added.body));
  assert.deepEqual(added.body.added.map(({ email, name, vehicleIds }) => ({ email, name, vehicleIds })), [
    { email: "new@example.com", name: "Ana Ruiz", vehicleIds: ["alc-partner"] },
  ]);
  const list = await call("new@example.com", "GET");
  assert.deepEqual(list.body.contracts.map((c) => c.id), ["cccccccccccc"]);
  const me = (await call("new@example.com", "GET", { query: { view: "me" } })).body;
  assert.equal(me.role, "manager");
  assert.equal(me.name, "Ana Ruiz");
  assert.equal(me.staff, null);
  assert.equal((await call("boss@example.com", "GET", { query: { view: "me" } })).body.staff.added.length, 1);

  // saving the same e-mail again changes the entry instead of adding a second one
  const edited = await call("boss@example.com", "POST", { body: { ...ADD, vehicleIds: ["vlc-yearling"] } });
  assert.equal(edited.body.added.length, 1);
  assert.deepEqual((await call("new@example.com", "GET")).body.contracts.map((c) => c.id), ["aaaaaaaaaaaa"]);

  assert.deepEqual((await call("boss@example.com", "POST", { body: { action: "staff_remove", email: "new@example.com" } })).body.added, []);
  assert.equal((await call("new@example.com", "GET")).code, 401);
});

test("a manager can not add, change or remove anybody", async () => {
  const store = createMemoryManagerStore([{ email: "added@example.com", name: "Added", vehicleIds: ["alc-partner"] }]);
  const call = setup(store);
  for (const who of ["partner@example.com", "added@example.com"]) {
    assert.equal((await call(who, "POST", { body: { ...ADD, email: who, vehicleIds: ["vlc-yearling"] } })).code, 403);
    assert.equal((await call(who, "POST", { body: { action: "staff_remove", email: "added@example.com" } })).code, 403);
  }
  assert.equal((await call("guest@example.com", "POST", { body: ADD })).code, 401);
  assert.equal((await store.read()).managers.length, 1);
});

test("bad input and the owner's own address are refused", async () => {
  const call = setup();
  const code = async (patch) => (await call("boss@example.com", "POST", { body: { ...ADD, ...patch } })).body.code;
  assert.equal(await code({ email: "nobody" }), "email_invalid");
  assert.equal(await code({ name: " " }), "name_invalid");
  assert.equal(await code({ vehicleIds: [] }), "vehicle_invalid");
  assert.equal(await code({ vehicleIds: ["no-such"] }), "vehicle_invalid");
  assert.equal(await code({ email: "boss@example.com" }), "is_owner");
});

test("list not readable: people from the settings keep working, others get an error and no access", async () => {
  const broken = { read: async () => { throw new Error("down"); } };
  assert.deepEqual((await resolveStaffLive("partner@example.com", ENV, broken)).vehicleIds, ["alc-partner"]);
  await assert.rejects(resolveStaffLive("new@example.com", ENV, broken));
  const call = setup(broken);
  assert.equal((await call("new@example.com", "GET")).code, 500);
  assert.equal((await call("partner@example.com", "GET")).code, 200);
  assert.equal((await call("boss@example.com", "GET")).code, 200);
  const me = await call("boss@example.com", "GET", { query: { view: "me" } });
  assert.deepEqual([me.code, me.body.staff.added], [200, null]);
  assert.equal(await staffAccess({ headers: {} }, { store: broken, adminToken: "tok", sessionSecret: SECRET, env: ENV, now: 2_000 }), null);
});
