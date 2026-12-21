// Test world for the payment handlers: Vercel Blob, Stripe and the network are
// replaced, so nothing real is read, charged or sent. Needs
// --experimental-test-module-mocks (see "test" in package.json).
import { mock } from "node:test";

export const blobs = new Map(); // pathname -> { body, etag }
export const stripeCalls = { sessions: [], refunds: [] };
export const emails = [];
export const world = { yescapaDown: false, yescapaEvents: [], failPut: null };

let version = 0;
const url = (p) => `https://blob.test/${p}`;

class BlobPreconditionFailedError extends Error {}

const fakeBlob = {
  BlobPreconditionFailedError,
  async put(pathname, data, options = {}) {
    if (world.failPut && pathname.startsWith(world.failPut)) throw new Error("storage is down");
    const old = blobs.get(pathname);
    if (old && options.allowOverwrite === false) throw new Error("This blob already exists");
    if (options.ifMatch && old?.etag !== options.ifMatch) throw new BlobPreconditionFailedError("Precondition failed");
    const etag = `"v${++version}"`;
    blobs.set(pathname, { body: Buffer.from(data), etag });
    return { pathname, url: url(pathname), etag };
  },
  async get(pathname) {
    const b = blobs.get(pathname);
    if (!b) return null;
    return { statusCode: 200, stream: new Blob([b.body]).stream(), blob: { etag: b.etag } };
  },
  async head(pathname) {
    const b = blobs.get(pathname);
    if (!b) throw new Error("not found");
    return { url: url(pathname), etag: b.etag };
  },
  async list({ prefix = "" } = {}) {
    const found = [...blobs.keys()].filter((p) => p.startsWith(prefix));
    return { blobs: found.map((p) => ({ pathname: p, url: url(p) })), hasMore: false };
  },
  async del(urls) {
    for (const u of [urls].flat()) blobs.delete(String(u).replace("https://blob.test/", ""));
  },
};

class FakeStripe {
  checkout = {
    sessions: {
      create: async (params) => {
        stripeCalls.sessions.push(params);
        return { id: `cs_test_${stripeCalls.sessions.length}`, url: "https://checkout.test/pay" };
      },
    },
  };
  refunds = {
    create: async (params) => {
      stripeCalls.refunds.push(params);
      return { id: "re_test" };
    },
  };
  webhooks = {
    constructEvent: (raw, signature) => {
      if (signature !== "good") throw new Error("bad signature");
      return JSON.parse(raw.toString());
    },
  };
}

async function fakeFetch(input, init = {}) {
  const target = String(input);
  if (target.startsWith("https://yescapa.test/")) {
    if (world.yescapaDown) return new Response("", { status: 502 });
    const events = world.yescapaEvents
      .map(([from, to]) => `BEGIN:VEVENT\r\nDTSTART;VALUE=DATE:${from}\r\nDTEND;VALUE=DATE:${to}\r\nEND:VEVENT`)
      .join("\r\n");
    return new Response(`BEGIN:VCALENDAR\r\n${events}\r\nEND:VCALENDAR`);
  }
  if (target === "https://api.resend.com/emails") {
    emails.push(JSON.parse(init.body));
    return Response.json({ id: "email_test" });
  }
  throw new Error(`a test tried to reach the network: ${target}`);
}

mock.module("@vercel/blob", { namedExports: fakeBlob });
mock.module("stripe", { defaultExport: FakeStripe });
mock.method(globalThis, "fetch", fakeFetch);

Object.assign(process.env, {
  STRIPE_SECRET_KEY: "sk_test_fake",
  STRIPE_WEBHOOK_SECRET: "whsec_fake",
  RESEND_API_KEY: "re_fake",
  OWNER_EMAIL: "owner@example.test",
  CONTRACT_SECRET: "test-contract-secret",
  MANAGE_BOOKING_SECRET: "test-manage-secret",
  YESCAPA_ICS_URL: "https://yescapa.test/vlc.ics",
  SITE_URL: "https://site.test",
});

export function reset() {
  blobs.clear();
  stripeCalls.sessions.length = 0;
  stripeCalls.refunds.length = 0;
  emails.length = 0;
  Object.assign(world, { yescapaDown: false, yescapaEvents: [], failPut: null });
}

export const filesUnder = (prefix) => [...blobs.keys()].filter((p) => p.startsWith(prefix));

export function response() {
  const res = { statusCode: 200, body: null };
  res.status = (code) => ((res.statusCode = code), res);
  res.json = (body) => ((res.body = body), res);
  res.send = res.json;
  res.end = () => res;
  return res;
}
