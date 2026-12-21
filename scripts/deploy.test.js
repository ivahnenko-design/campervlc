import { test } from "node:test";
import assert from "node:assert/strict";
import { LIVE_CHECKS, checkLive, deploy } from "./deploy.mjs";

/** A release on paper: what was pushed and written down. `fail` names what goes wrong. */
function world(fail = {}) {
  const pushed = [];
  const journal = [];
  let checks = 0;
  const io = {
    log: () => {},
    journal: (line) => journal.push(line),
    async git(cmd, ...args) {
      if (cmd === "status") return fail.dirty ? " M file" : "";
      if (cmd === "rev-parse") return args[0] === "HEAD" ? "newnewnew" : "oldoldold";
      if (cmd === "merge-base" && fail.behind) throw new Error("not an ancestor");
      if (cmd === "commit-tree") {
        assert.equal(args[0], "oldoldold^{tree}", "rollback takes the previous files");
        assert.equal(args[2], "newnewnew", "rollback keeps history");
        return "backbackback";
      }
      if (cmd === "push") {
        assert.ok(!args.some((a) => a.startsWith("-")), "never force");
        pushed.push(args[1]);
      }
      return "";
    },
    approvedCommit: async () => (fail.unreviewed ? "" : fail.stale ? "oldoldold" : "newnewnew"),
    checks: [["tests", async () => { if (fail.tests) throw new Error("red"); }]],
    backup: async () => { if (fail.backup) throw new Error("no key"); },
    waitForVercel: async (sha) => { if (fail.build && sha === "newnewnew") throw new Error("build failed"); },
    checkLiveWithRetries: async () => ((checks++ === 0 && fail.live) || fail.always ? ["/: 500"] : []),
  };
  return { io, pushed, journal };
}

test("deploy: a good version is pushed once and written down", async () => {
  const w = world();
  assert.equal(await deploy(w.io), "published");
  assert.deepEqual(w.pushed, ["newnewnew:main"]);
  assert.match(w.journal[0], /published newnewn/);
});

test("deploy: nothing is pushed on a red test, no backup, unsaved work, an old branch or no review", async () => {
  for (const fail of [{ tests: true }, { backup: true }, { dirty: true }, { behind: true }, { unreviewed: true }, { stale: true }]) {
    const w = world(fail);
    assert.equal(await deploy(w.io), "stopped", JSON.stringify(fail));
    assert.deepEqual(w.pushed, [], JSON.stringify(fail));
  }
});

test("deploy: a dry run checks and sends nothing", async () => {
  const w = world();
  assert.equal(await deploy(w.io, { dryRun: true }), "checked");
  assert.deepEqual(w.pushed, []);
});

test("deploy: a broken live site or a failed build is rolled back", async () => {
  for (const fail of [{ live: true }, { build: true }]) {
    const w = world(fail);
    assert.equal(await deploy(w.io), "rolled-back", JSON.stringify(fail));
    assert.deepEqual(w.pushed, ["newnewnew:main", "backbackback:main"]);
    assert.match(w.journal[0], /ROLLED BACK/);
  }
});

test("deploy: a rollback that does not help is reported loudly", async () => {
  const w = world({ always: true });
  assert.equal(await deploy(w.io), "broken");
  assert.match(w.journal[0], /BROKEN/);
});

test("live check: a wrong answer or missing text is a problem, and no check writes anything", async () => {
  const good = async (url) => {
    const c = LIVE_CHECKS.find((c) => url === "https://campervlc.com" + c.path);
    return { status: c.status, text: async () => c.has };
  };
  assert.deepEqual(await checkLive({ fetchImpl: good }), []);
  const down = async () => ({ status: 500, text: async () => "" });
  assert.equal((await checkLive({ fetchImpl: down })).length, LIVE_CHECKS.length);
  const empty = async (url) => ({ ...(await good(url)), text: async () => "" });
  assert.equal((await checkLive({ fetchImpl: empty })).length, LIVE_CHECKS.length);
  const errorPage = async (url) => ({ ...(await good(url)), status: 500 });
  assert.equal((await checkLive({ fetchImpl: errorPage })).length, LIVE_CHECKS.length);
  assert.ok(LIVE_CHECKS.every((c) => !c.method || (c.body === "{}" && c.status === 400)));
});
