// The guest's way through the site on a phone and on a computer: home page, city,
// dates, questions, form, payment button. Runs a local copy with invented data:
// the real payment handler, a fake Stripe and fake storage, and a browser that
// may only talk to this machine (no analytics, no ads, no emails).
//   npm run test:path
//   npm run test:path -- phone computer   (only these walks, on ports of their own)
import { blobs, stripeCalls, emails, response } from "../api/_lib/fixtures/fake-world.js";
import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import http from "node:http";

const run = promisify(execFile);
const only = process.argv.slice(2);
// Two runs with different walks may go side by side.
const VITE = 4391 + (only[0]?.startsWith("evening") ? 10 : 0);
const PORT = VITE + 1;
const BASE = `http://127.0.0.1:${PORT}`;
const ICS = "BEGIN:VCALENDAR\r\nEND:VCALENDAR";

process.env.SITE_URL = BASE;
process.env.YESCAPA_ICS_URL_ALC = "https://yescapa.test/alc.ics";
const { default: checkout } = await import("../api/create-checkout.js");
const { default: availability } = await import("../api/availability.js");
const { getVehicle } = await import("../shared/vehicles.js");

// Local copy: the two handlers on fake data, everything else from vite.
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, BASE);
  const send = (code, type, body) => (res.writeHead(code, { "content-type": type }), res.end(body));
  try {
    if (url.pathname === "/fake.ics") return send(200, "text/calendar", ICS);
    if (url.pathname === "/fake-stripe") return send(200, "text/html", "<h1>Fake payment page</h1>");
    if (url.pathname === "/api/availability" || url.pathname === "/api/create-checkout") {
      let raw = "";
      for await (const chunk of req) raw += chunk;
      const out = response();
      out.setHeader = () => {};
      const handler = url.pathname.endsWith("checkout") ? checkout : availability;
      await handler({ method: req.method, headers: req.headers, query: Object.fromEntries(url.searchParams), body: raw ? JSON.parse(raw) : {} }, out);
      if (out.body?.url) out.body = { url: `${BASE}/fake-stripe` };
      return send(out.statusCode, "application/json", JSON.stringify(out.body));
    }
    if (url.pathname.startsWith("/api/")) return send(404, "application/json", "{}");
    const proxy = http.request({ host: "127.0.0.1", port: VITE, path: req.url, method: req.method, headers: req.headers }, (r) => {
      res.writeHead(r.statusCode, r.headers);
      r.pipe(res);
    });
    proxy.on("error", () => send(502, "text/plain", "vite is not answering"));
    req.pipe(proxy);
  } catch (err) {
    send(500, "text/plain", err.message);
  }
});

const vite = spawn("npx", ["vite", "dev", "--host", "127.0.0.1", "--port", String(VITE), "--strictPort"], {
  stdio: "ignore",
  detached: true,
  env: { PATH: process.env.PATH, HOME: process.env.HOME, YESCAPA_ICS_URL: `${BASE}/fake.ics`, YESCAPA_ICS_URL_ALC: `${BASE}/fake.ics` },
});

const get = (port, path) =>
  new Promise((resolve) => {
    http.get({ host: "127.0.0.1", port, path }, (r) => (r.resume(), resolve(r.statusCode))).on("error", () => resolve(0));
  });

async function waitForVite() {
  for (let i = 0; i < 120; i++) {
    if ((await get(VITE, "/")) === 200) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("vite did not start on " + VITE);
}

let session = "";
async function browser(...args) {
  const { stdout } = await run("agent-browser", ["--session", session, "--allowed-domains", "127.0.0.1", ...args], { timeout: 90_000 });
  return stdout.trim();
}
/** Runs a script in the page and returns its value. */
async function page(code) {
  const out = await browser("eval", `(async () => { ${code} })()`);
  return JSON.parse(out);
}
/** Waits until the script returns something truthy. */
async function until(what, code, ms = 30_000) {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    last = await page(code).catch(() => null);
    if (last) return last;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`not seen: ${what}`);
}

const HELPERS = `
  const section = document.getElementById("booking");
  const click = (el) => { el.scrollIntoView({ block: "center", behavior: "instant" }); el.click(); };
  const fill = (name, value) => {
    const el = section.querySelector('[name="' + name + '"]');
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value").set.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  };
  const pause = () => new Promise((r) => setTimeout(r, 300));
`;

async function walk({ name, width, height, city, design }) {
  session = `guest-path-${process.pid}-${name}`;
  const step = (text) => console.log(`  ok  ${name}: ${text}`);
  blobs.clear();
  stripeCalls.sessions.length = 0;

  await browser("open", BASE + "/fake-stripe");
  await browser("set", "viewport", String(width), String(height));
  if (design) await page(`document.cookie = "design-preview=${design}; path=/"; return true;`);
  await browser("open", BASE + "/");
  await browser("errors", "--clear");
  // Ready when React has taken over the city switch.
  const ready = () => until("home page", `return !!document.querySelector('#booking [role="radio"]') && Object.keys(document.querySelector('#booking [role="radio"]')).some((k) => k.startsWith("__react"))`, 90_000);
  // The first visit to a cold dev server can reload itself halfway: one more try.
  await ready().catch(async () => {
    await browser("open", BASE + "/");
    await browser("errors", "--clear");
    await ready();
  });
  step("home page opens");

  const reached = await page(`return fetch("https://www.google-analytics.com/g/collect", { mode: "no-cors" }).then(() => true, () => false)`);
  if (reached) throw new Error("the browser can reach Google Analytics: the check would be counted as a visit");
  step("analytics is out of reach");

  const overflow = await page(`return document.documentElement.scrollWidth - window.innerWidth`);
  if (overflow > 1) throw new Error(`page is ${overflow}px wider than the screen`);
  step("nothing sticks out to the side");

  // Both cities: switching must not move the page.
  for (const index of city === "alicante" ? [1] : [1, 0]) {
    const moved = await page(`${HELPERS}
      const radio = section.querySelectorAll('[role="radio"][aria-checked]')[${index}];
      radio.scrollIntoView({ block: "center", behavior: "instant" });
      await pause();
      const before = window.scrollY;
      radio.click();
      await pause(); await pause();
      return Math.abs(window.scrollY - before);`);
    if (moved > 100) throw new Error(`page jumped ${moved}px when the city changed`);
  }
  step("city switch keeps the place on the page");

  // The new looks: the days are picked in the fields at the top of the page.
  if (design) {
    const seen = await page(`return document.documentElement.dataset.design`);
    if (seen !== design) throw new Error(`expected the look ${design}, got ${seen}`);
    await page(`${HELPERS}
      const calendar = () => document.querySelector('[role="dialog"][data-state="open"]');
      const press = (el, what) => { if (!el) throw new Error("not found: " + what); el.click(); };
      press(document.querySelector('#top button[aria-haspopup="dialog"]'), "pick-up field");
      await pause(); await pause();
      for (let i = 0; i < 2; i++) { press(calendar().querySelector('[aria-label="next month"]'), "next month"); await pause(); }
      for (const day of ["9", "16"]) {
        press([...calendar().querySelectorAll("button")].find((b) => b.textContent.trim() === day && !b.disabled), "free day " + day);
        await pause();
      }
      await pause(); await pause();
      if (calendar()) throw new Error("the calendar at the top stays open");
      return true;`);
    step("dates picked at the top of the page");
  }

  // Two months ahead, from the 9th to the 16th.
  await page(`${HELPERS}
    if (${!design}) {
    const next = section.querySelector('[aria-label="next month"]');
    click(next); await pause(); click(next); await pause();
    for (const day of ["9", "16"]) {
      const button = [...section.querySelectorAll("button")].find((b) => b.textContent.trim() === day && !b.disabled);
      if (!button) throw new Error("day " + day + " is not free");
      click(button); await pause();
    }
    }
    for (const group of ["mountain-trip", "portugal-trip"]) {
      const no = section.querySelectorAll('input[name="' + group + '"]')[1];
      if (no) { click(no); await pause(); }
    }
    click(section.querySelector("#accept-terms"));
    return true;`);
  step("dates, questions and conditions");

  const shown = await until(
    "payment button with a sum",
    `const b = [...document.querySelectorAll("#booking button")].find((b) => !b.disabled && /·\\s*\\d+\\s*€/.test(b.textContent));
     if (!b) return null; const sum = Number(b.textContent.match(/·\\s*(\\d+)\\s*€/)[1]); b.scrollIntoView({ block: "center", behavior: "instant" }); b.click(); return sum;`,
  );
  step(`payment button shows ${shown} €`);

  // What the guest chose: the city and the days, as the booking section shows them.
  const CHOICE = `
    const section = document.getElementById("booking");
    const days = [...(section?.querySelectorAll("span") || [])].find((s) => /→/.test(s.textContent))?.textContent;
    const cities = [...(section?.querySelectorAll('[role="radio"][aria-checked]') || [])].slice(0, 2);
    const at = cities.findIndex((r) => r.getAttribute("aria-checked") === "true");
    return days && at >= 0 ? ["valencia", "alicante"][at] + " " + days : null;`;
  const chosen = await until("chosen days", CHOICE);

  await until("guest form", `return !!document.querySelector('#booking [name="firstName"]')`);
  await page(`${HELPERS}
    fill("firstName", "Test"); fill("lastName", "Guest");
    fill("email", "guest@example.test"); fill("phone", "+34600000000");
    await pause();
    click(section.querySelector('button[type="submit"]'));
    return true;`);
  await until("fake payment page", `return location.pathname === "/fake-stripe"`);
  step("form sends the guest to payment");

  const [order] = stripeCalls.sessions;
  const charged = order?.line_items[0].price_data.unit_amount / 100;
  if (charged !== shown) throw new Error(`button said ${shown} €, server charges ${charged} €`);
  const got = getVehicle(order.metadata.vehicleId).city.slug;
  if (got !== city) throw new Error(`expected the ${city} camper, got ${got}`);
  step(`server charges the same ${charged} € for ${order.metadata.vehicleId}`);

  // Back from the payment page without paying, then a reload: nothing is lost.
  const kept = async (what) => {
    let now;
    const end = Date.now() + 20_000;
    while (now !== chosen && Date.now() < end) {
      await new Promise((r) => setTimeout(r, 500));
      now = await page(CHOICE).catch(() => null);
    }
    // It must also stay: the page settles a moment after it opens.
    await new Promise((r) => setTimeout(r, 1500));
    now = await page(CHOICE).catch(() => null);
    if (now !== chosen) throw new Error(`${what}: the guest chose "${chosen}", the page shows "${now}"`);
    step(`${what}: city and days are kept`);
  };
  await browser("open", order.cancel_url);
  await kept("back from payment");
  await browser("reload");
  await kept("page reloaded");

  // Off to a guide and home again: none of these links names the city.
  const GUIDE = BASE + "/guias/carnet-autocaravana-permiso-b";
  for (const [what, link] of [
    ["menu link to the campers", 'header a[href*="#fleet"]'],
    ["booking button of a guide", 'main a[href*="#booking"]'],
    ["logo", 'header a[href="/"]'],
  ]) {
    await browser("open", GUIDE);
    const href = await until(what, `const a = document.querySelector(${JSON.stringify(link)}); if (!a) return null; const href = a.getAttribute("href"); a.click(); return href;`);
    if (href.includes("city=")) throw new Error(`${what}: expected a link without a city, got ${href}`);
    await kept(what);
  }
  await browser("reload");
  await kept("logo, then a reload");
  // An address that names a city wins over what the guest chose before.
  const other = city === "alicante" ? "valencia" : "alicante";
  const shows = (slug, what) => until(what, `const r = [...document.querySelectorAll('#booking [role="radio"][aria-checked]')].slice(0, 2); return r[${slug === "alicante" ? 1 : 0}]?.getAttribute("aria-checked") === "true" && Object.keys(r[0]).some((k) => k.startsWith("__react"));`);
  await browser("open", `${BASE}/?city=${other}#booking`);
  await shows(other, `${other} from the address`);
  step("a city in the address wins");
  // Pages about one city book the camper of that city, whatever was chosen before.
  for (const [path, slug] of [
    ["/rutas/costa-blanca", "valencia"],
    ["/guias/3-dias-autocaravana-valencia", "valencia"],
    ["/rutas/provincia-alicante", "alicante"],
  ]) {
    await browser("open", `${BASE}/?city=${slug === "alicante" ? "valencia" : "alicante"}#booking`);
    await shows(slug === "alicante" ? "valencia" : "alicante", "the other city first");
    await browser("open", BASE + path);
    await until(`booking button of ${path}`, `const all = [...document.querySelectorAll('main a[href*="#booking"], article a[href*="#booking"]')]; if (!all.length || all.some((a) => !a.getAttribute("href").includes("city=${slug}"))) return null; all[0].click(); return true;`);
    await shows(slug, `${path} opens ${slug}`);
  }
  step("pages about one city open that city");

  const errors = await browser("errors");
  if (errors) throw new Error("errors on the page:\n" + errors);
  step("no errors on the page");
}

let failed = false;
const log = console.log;
try {
  await new Promise((r) => server.listen(PORT, "127.0.0.1", r));
  await waitForVite();
  // The handlers talk a lot; keep the report readable.
  console.log = (...a) => String(a[0]).startsWith("  ok") && log(...a);
  for (const screen of [
    { name: "phone", width: 390, height: 844, city: "alicante" },
    { name: "computer", width: 1280, height: 800, city: "valencia" },
    { name: "evening-phone", width: 390, height: 844, city: "alicante", design: "noche" },
    { name: "evening-computer", width: 1280, height: 800, city: "valencia", design: "noche" },
  ].filter((s) => !only.length || only.includes(s.name))) {
    try {
      await walk(screen);
    } finally {
      await browser("close").catch(() => {});
    }
  }
  if (emails.length) throw new Error("the path sent emails");
  log("Guest path: OK");
} catch (err) {
  failed = true;
  console.error("Guest path: FAILED -", err.message);
} finally {
  try {
    process.kill(-vite.pid);
  } catch {}
  server.close();
}
process.exit(failed ? 1 : 0);
