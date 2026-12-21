// One command to publish the site: checks, backup, push to main, wait for Vercel,
// look at the live site, roll back if it is broken, write it all down.
//   npm run deploy               publish the committed work of the current branch
//   npm run deploy -- --dry-run  checks only, nothing is sent anywhere
//   npm run deploy -- --live     only look at the live site
//   node scripts/deploy.mjs --approve   the reviewer's OK for the current commit
// Only on the owner's word "выкладывай".
import { execFile, spawn } from "node:child_process";
import { appendFileSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { promisify } from "node:util";

const exec = promisify(execFile);
const ROOT = new URL("../", import.meta.url);
const JOURNAL = new URL("../../deploy-log.md", import.meta.url); // outside the public repository
const APPROVAL = new URL("../../review-ok.txt", import.meta.url); // the reviewed commit
const SITE = "https://campervlc.com";

/** Read-only requests; the two POSTs are refused by the site before doing anything. */
export const LIVE_CHECKS = [
  { path: "/", status: 200, has: "Camper Retreat" },
  { path: "/?lang=ru", status: 200, has: "Camper Retreat" },
  { path: "/condiciones", status: 200, has: "Camper Retreat" },
  { path: "/sitemap.xml", status: 200, has: "<urlset" },
  { path: "/api/availability", status: 200, has: '"dates"' },
  { path: "/api/availability?vehicle=alc-partner", status: 200, has: '"dates"' },
  { path: "/api/create-checkout", method: "POST", body: "{}", status: 400, has: "error" },
  { path: "/api/webhook", method: "POST", body: "{}", status: 400, has: "Webhook Error" },
];

/** Failed checks as short lines; empty when the site is fine. */
export async function checkLive({ fetchImpl = fetch, site = SITE } = {}) {
  const problems = [];
  for (const c of LIVE_CHECKS) {
    try {
      const res = await fetchImpl(site + c.path, {
        method: c.method || "GET",
        body: c.body,
        headers: c.body ? { "content-type": "application/json" } : undefined,
        signal: AbortSignal.timeout(30_000),
      });
      const text = await res.text();
      if (res.status !== c.status) problems.push(`${c.path}: ${res.status}, expected ${c.status}`);
      else if (!text.includes(c.has)) problems.push(`${c.path}: "${c.has}" is missing`);
    } catch (err) {
      problems.push(`${c.path}: ${err.message}`);
    }
  }
  return problems;
}

/** A flag of this script. `npm run deploy --dry-run` (without "--") hands it to npm, not to us. */
export function askedFor(flag, argv = process.argv, env = process.env) {
  return argv.includes(`--${flag}`) || env[`npm_config_${flag.replace(/-/g, "_")}`] === "true";
}

/**
 * What Vercel says about the live deployment of a commit. Branch previews report
 * on the same commit, so only the Production one counts.
 * @returns "success" | "failure" | "pending"
 */
export async function vercelState(sha, api) {
  const id = await api(`repos/{owner}/{repo}/deployments?sha=${sha}&environment=Production`, ".[0].id // empty");
  if (!id) return "pending";
  const state = await api(`repos/{owner}/{repo}/deployments/${id}/statuses`, ".[0].state // empty");
  if (state === "success") return "success";
  return state === "failure" || state === "error" ? "failure" : "pending";
}

/**
 * The order of a release. `io` does the real work, so the order can be tested.
 * @returns "published" | "checked" | "stopped" | "rolled-back" | "broken" | "unknown"
 */
export async function deploy(io, { dryRun = false } = {}) {
  const stop = (why) => (io.log(`STOPPED, nothing was published: ${why}`), "stopped");

  const dirty = await io.git("status", "--porcelain");
  if (dirty) return stop("there are changes that are not committed");
  await io.git("fetch", "origin", "main");
  const previous = await io.git("rev-parse", "origin/main");
  const next = await io.git("rev-parse", "HEAD");
  if (previous === next) return stop("the live site already has this version");
  try {
    await io.git("merge-base", "--is-ancestor", previous, next);
  } catch {
    return stop("main has commits this branch does not have; bring them in first");
  }
  // A rollback removed some work. Carrying on without bringing it back would publish only the fix.
  const lastLive = await io.git("log", "-1", "--format=%s", previous);
  if (lastLive.startsWith("Roll back to ")) {
    const since = await io.git("log", "--format=%s", `${previous}..${next}`);
    if (!since.includes('Revert "Roll back to ')) {
      return stop(`the last release was rolled back; bring the work back first: git revert ${previous.slice(0, 7)}`);
    }
  }
  if (!dryRun && (await io.approvedCommit()) !== next) return stop("no reviewer's OK for this version");

  for (const [name, step] of io.checks) {
    io.log(`check: ${name}`);
    try {
      await step();
    } catch (err) {
      return stop(`${name} failed. ${err.message}`);
    }
  }
  if (dryRun) return (io.log("Dry run: all checks passed, nothing was published."), "checked");

  try {
    await io.canAskVercel();
  } catch (err) {
    return stop(`GitHub (gh) does not answer, the release could not be watched. ${err.message}`);
  }
  // What is already broken is not this release's fault and must not undo it.
  const before = await io.checkLiveNow();
  if (before.length) io.log("Already broken before publishing:\n  " + before.join("\n  "));
  const newOnes = (list) => list.filter((p) => !before.includes(p));

  io.log("backup of the site data");
  try {
    await io.backup();
  } catch (err) {
    return stop(`the backup failed. ${err.message}`);
  }

  io.log(`publishing ${next.slice(0, 7)} (live now: ${previous.slice(0, 7)})`);
  try {
    await io.git("push", "origin", `${next}:main`);
  } catch (err) {
    return stop(`push was refused. ${err.message}`);
  }

  let problems;
  try {
    await io.waitForVercel(next);
    problems = newOnes(await io.checkLiveWithRetries());
  } catch (err) {
    if (err.unknown) {
      io.journal(`UNKNOWN after ${next.slice(0, 7)} (before it ${previous.slice(0, 7)}): ${err.message}`);
      io.log(`Pushed, but ${err.message}. Nothing was rolled back. Check Vercel and run: npm run deploy -- --live`);
      return "unknown";
    }
    problems = [err.message];
  }
  if (!problems.length) {
    const note = before.length ? `, broken before and possibly still: ${before.join("; ")}` : "";
    io.journal(`published ${next.slice(0, 7)}, before it ${previous.slice(0, 7)}: OK${note}`);
    io.log("Published and checked.");
    return "published";
  }

  io.log("The live site is broken:\n  " + problems.join("\n  "));
  try {
    // A new commit with the previous files: history is never rewritten.
    const back = await io.git("commit-tree", `${previous}^{tree}`, "-p", next, "-m", `Roll back to ${previous.slice(0, 7)}: the live check failed`);
    await io.git("push", "origin", `${back}:main`);
    await io.waitForVercel(back);
    const after = newOnes(await io.checkLiveWithRetries());
    if (after.length) throw new Error(after.join("; "));
    const restore = `git merge --ff-only ${back} && git revert --no-edit ${back.slice(0, 7)}`;
    io.journal(`ROLLED BACK ${next.slice(0, 7)} -> ${previous.slice(0, 7)} (commit ${back.slice(0, 7)}): ${problems.join("; ")}. To continue: ${restore}`);
    io.log(`Rolled back, the site works again. Before fixing, bring the work back:\n  ${restore}`);
    return "rolled-back";
  } catch (err) {
    io.journal(`BROKEN after ${next.slice(0, 7)}, rollback failed: ${err.message}`);
    io.log(`THE ROLLBACK FAILED: ${err.message}\nVercel → Deployments → the previous one → Instant Rollback.`);
    return "broken";
  }
}

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

/** Runs a command showing its output; throws when it fails. */
function show(command, args) {
  return new Promise((resolve, reject) => {
    spawn(command, args, { cwd: ROOT, stdio: "inherit" })
      .on("error", reject)
      .on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${command} ${args.join(" ")} exited with ${code}`))));
  });
}

function syntax() {
  const files = ["api", "api/_lib", "shared", "scripts"].flatMap((dir) =>
    readdirSync(new URL(dir + "/", ROOT)).filter((f) => /\.m?js$/.test(f)).map((f) => `${dir}/${f}`),
  );
  return Promise.all(files.map((f) => exec("node", ["--check", f], { cwd: ROOT })));
}

const ghApi = async (path, jq) => (await exec("gh", ["api", path, "--jq", jq], { cwd: ROOT, timeout: 30_000 })).stdout.trim();

const realIo = {
  log: (text) => console.log(`\n[deploy] ${text}`),
  journal: (text) => appendFileSync(JOURNAL, `- ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC: ${text}\n`),
  git: async (...args) => (await exec("git", args, { cwd: ROOT })).stdout.trim(),
  async approvedCommit() {
    try {
      return readFileSync(APPROVAL, "utf8").trim();
    } catch {
      return "";
    }
  },
  checks: [
    ["syntax", syntax],
    ["types", () => show("npx", ["tsc", "--noEmit", "-p", "."])],
    ["tests", () => show("npm", ["test"])],
    ["build", () => show("npm", ["run", "build"])],
    ["guest path", () => show("npm", ["run", "test:path"])],
  ],
  backup: () => show("npm", ["run", "backup"]),
  canAskVercel: () => ghApi("repos/{owner}/{repo}/deployments?environment=Production&per_page=1", ".[0].id"),
  checkLiveNow: () => checkLive(),
  async waitForVercel(sha) {
    const end = Date.now() + 10 * 60_000;
    let answered = false;
    while (Date.now() < end) {
      const state = await vercelState(sha, ghApi).then((v) => ((answered = true), v), () => "pending");
      if (state === "success") return;
      if (state === "failure") throw new Error("Vercel could not build this version");
      await pause(15_000);
    }
    throw Object.assign(new Error(answered ? "Vercel did not finish within 10 minutes" : "GitHub could not be asked about the release"), { unknown: !answered });
  },
  async checkLiveWithRetries() {
    let problems = [];
    for (let attempt = 0; attempt < 3; attempt++) {
      await pause(20_000);
      problems = await checkLive();
      if (!problems.length) break;
    }
    return problems;
  },
};

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop())) {
  if (askedFor("live")) {
    const problems = await checkLive();
    console.log(problems.length ? "Problems:\n  " + problems.join("\n  ") : `The live site answers well (${LIVE_CHECKS.length} checks).`);
    process.exit(problems.length ? 1 : 0);
  }
  if (askedFor("approve")) {
    if (await realIo.git("status", "--porcelain")) {
      console.log("Not approved: there are changes that are not committed.");
      process.exit(1);
    }
    const sha = await realIo.git("rev-parse", "HEAD");
    writeFileSync(APPROVAL, sha + "\n");
    console.log(`Approved for publishing: ${sha.slice(0, 7)}`);
    process.exit(0);
  }
  const result = await deploy(realIo, { dryRun: askedFor("dry-run") });
  process.exit(result === "published" || result === "checked" ? 0 : 1);
}
