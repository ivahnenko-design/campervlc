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

/**
 * The order of a release. `io` does the real work, so the order can be tested.
 * @returns "published" | "checked" | "stopped" | "rolled-back" | "broken"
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
    problems = await io.checkLiveWithRetries();
  } catch (err) {
    problems = [err.message];
  }
  if (!problems.length) {
    io.journal(`published ${next.slice(0, 7)}, before it ${previous.slice(0, 7)}: OK`);
    io.log("Published and checked.");
    return "published";
  }

  io.log("The live site is broken:\n  " + problems.join("\n  "));
  try {
    // A new commit with the previous files: history is never rewritten.
    const back = await io.git("commit-tree", `${previous}^{tree}`, "-p", next, "-m", `Roll back to ${previous.slice(0, 7)}: the live check failed`);
    await io.git("push", "origin", `${back}:main`);
    await io.waitForVercel(back);
    const after = await io.checkLiveWithRetries();
    if (after.length) throw new Error(after.join("; "));
    io.journal(`ROLLED BACK ${next.slice(0, 7)} -> ${previous.slice(0, 7)} (commit ${back.slice(0, 7)}): ${problems.join("; ")}`);
    io.log(`Rolled back, the site works again. To continue the work:\n  git merge --ff-only ${back} && git revert ${back.slice(0, 7)}`);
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
    spawn(command, args, { cwd: ROOT, stdio: "inherit" }).on("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(`${command} ${args.join(" ")} exited with ${code}`)),
    );
  });
}

function syntax() {
  const files = ["api", "api/_lib", "shared", "scripts"].flatMap((dir) =>
    readdirSync(new URL(dir + "/", ROOT)).filter((f) => /\.m?js$/.test(f)).map((f) => `${dir}/${f}`),
  );
  return Promise.all(files.map((f) => exec("node", ["--check", f], { cwd: ROOT })));
}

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
  async waitForVercel(sha) {
    const end = Date.now() + 10 * 60_000;
    while (Date.now() < end) {
      const { stdout } = await exec("gh", ["api", `repos/{owner}/{repo}/commits/${sha}/status`, "--jq", ".state"], { cwd: ROOT }).catch(() => ({ stdout: "" }));
      if (stdout.trim() === "success") return;
      if (["failure", "error"].includes(stdout.trim())) throw new Error("Vercel could not build this version");
      await pause(15_000);
    }
    throw new Error("Vercel did not finish within 10 minutes");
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
  if (process.argv.includes("--live")) {
    const problems = await checkLive();
    console.log(problems.length ? "Problems:\n  " + problems.join("\n  ") : `The live site answers well (${LIVE_CHECKS.length} checks).`);
    process.exit(problems.length ? 1 : 0);
  }
  if (process.argv.includes("--approve")) {
    if (await realIo.git("status", "--porcelain")) {
      console.log("Not approved: there are changes that are not committed.");
      process.exit(1);
    }
    const sha = await realIo.git("rev-parse", "HEAD");
    writeFileSync(APPROVAL, sha + "\n");
    console.log(`Approved for publishing: ${sha.slice(0, 7)}`);
    process.exit(0);
  }
  const result = await deploy(realIo, { dryRun: process.argv.includes("--dry-run") });
  process.exit(result === "published" || result === "checked" ? 0 : 1);
}
