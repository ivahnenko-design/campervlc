import { test } from "node:test";
import assert from "node:assert/strict";
import { LIVE_CHECKS, askedFor, checkLive, deploy, vercelState } from "./deploy.mjs";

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
      if (cmd === "log" && args.includes("-1")) return fail.afterRollback ? "Roll back to 1234567: the live check failed" : "Ordinary work";
      if (cmd === "log") return fail.restored ? 'Revert "Roll back to 1234567: the live check failed"' : "A fix on top";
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
    waitForVercel: async (sha) => {
      if (fail.blind) throw Object.assign(new Error("could not ask"), { unknown: true });
      if (fail.build && sha === "newnewnew") throw new Error("build failed");
    },
    canAskVercel: async () => { if (fail.noGh) throw new Error("gh is not logged in"); },
    checkLiveNow: async () => (fail.brokenBefore ? ["/api/availability: 500, expected 200"] : []),
    async checkLiveWithRetries() {
      const old = fail.brokenBefore ? ["/api/availability: 500, expected 200"] : [];
      return (checks++ === 0 && fail.live) || fail.always ? [...old, "/: 500, expected 200"] : old;
    },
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
  for (const fail of [{ tests: true }, { backup: true }, { dirty: true }, { behind: true }, { unreviewed: true }, { stale: true }, { noGh: true }, { afterRollback: true }]) {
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

test("deploy: after a rollback the branch must bring the removed work back", async () => {
  const w = world({ afterRollback: true, restored: true });
  assert.equal(await deploy(w.io), "published");
});

test("deploy: a rollback writes down how to get the work back", async () => {
  const w = world({ live: true });
  await deploy(w.io);
  assert.match(w.journal[0], /git merge --ff-only backbackback && git revert --no-edit backbac/);
});

test("deploy: when Vercel can not be asked, nothing is rolled back", async () => {
  const w = world({ blind: true });
  assert.equal(await deploy(w.io), "unknown");
  assert.deepEqual(w.pushed, ["newnewnew:main"]);
  assert.match(w.journal[0], /UNKNOWN/);
});

test("deploy: what was broken before the release does not undo it", async () => {
  const w = world({ brokenBefore: true });
  assert.equal(await deploy(w.io), "published");
  assert.match(w.journal[0], /broken before/);
  const worse = world({ brokenBefore: true, live: true });
  await deploy(worse.io);
  assert.deepEqual(worse.pushed, ["newnewnew:main", "backbackback:main"]);
});

test("deploy: flags that npm keeps for itself are not lost", () => {
  assert.equal(askedFor("dry-run", [], { npm_config_dry_run: "true" }), true);
  assert.equal(askedFor("live", [], { npm_config_live: "true" }), true);
  assert.equal(askedFor("dry-run", ["--dry-run"], {}), true);
  assert.equal(askedFor("dry-run", [], {}), false);
});

test("vercel: only the Production deployment counts", async () => {
  const asked = [];
  const api = (answers) => async (path) => (asked.push(path), answers.shift());
  assert.equal(await vercelState("abc", api([""])), "pending", "a preview alone is not a release");
  assert.match(asked[0], /sha=abc&environment=Production/);
  assert.equal(await vercelState("abc", api(["7", "success"])), "success");
  assert.equal(await vercelState("abc", api(["7", "failure"])), "failure");
  assert.equal(await vercelState("abc", api(["7", "in_progress"])), "pending");
});
