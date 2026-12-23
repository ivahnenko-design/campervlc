// Interior Ministry (SES.HOSPEDAJES, Real Decreto 933/2021): the rental is
// reported by the web service right after the lessor countersigns.
// Spec: docs/ses/ws (MIR-HOSPE-DSI-WS v3.1.3). SOAP 1.1 with HTTP Basic auth;
// the XML of the communication goes ZIP-compressed and Base64-encoded. The
// ministry processes a batch ("lote") asynchronously: "alta" returns the lote,
// "consulta" tells whether it was accepted.
import https from "node:https";
import tls from "node:tls";
import { deflateRawSync } from "node:zlib";
import { buildSesRentalXml } from "../../shared/ses-xml.js";
import { getVehicle, vehicleOf } from "../../shared/vehicles.js";
import { FNMT_AC_COMPONENTES } from "./ses-ca.js";

export const SES_ENDPOINT = "https://hospedajes.ses.mir.es/hospedajes-web/ws/v1/comunicacion";
const APP = "campervlc.com";

// hospedajes.ses.mir.es sends only its own certificate; the FNMT intermediate
// ("AC Componentes Informaticos", valid to 2028-06-24) completes the chain to
// the FNMT root that Node already trusts.
let caCache = null;
function ca() {
  if (!caCache) caCache = [...tls.rootCertificates, FNMT_AC_COMPONENTES];
  return caCache;
}

// ── ZIP with one file (stored as deflate), as the service expects ───────────
const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
export function zipOne(name, content) {
  const data = Buffer.from(content, "utf8");
  const comp = deflateRawSync(data);
  const fname = Buffer.from(name, "utf8");
  const crc = crc32(data);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(0x0800, 6); // UTF-8 names
  local.writeUInt16LE(8, 8); // deflate
  local.writeUInt32LE(0, 10); // time/date
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(comp.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(fname.length, 26);
  local.writeUInt16LE(0, 28);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(0x0800, 8);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(0, 12);
  central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(comp.length, 20);
  central.writeUInt32LE(data.length, 24);
  central.writeUInt16LE(fname.length, 28);
  // extra, comment, disk, int attr, ext attr = 0; local header offset = 0
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length + fname.length, 12);
  end.writeUInt32LE(local.length + fname.length + comp.length, 16);
  return Buffer.concat([local, fname, comp, central, fname, end]);
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function soapEnvelope({ arrendador, operacion, tipo, solicitudB64 }) {
  return (
    `<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:com="http://www.soap.servicios.hospedajes.mir.es/comunicacion">` +
    `<soapenv:Header/><soapenv:Body><com:comunicacionRequest><peticion><cabecera>` +
    `<codigoArrendador>${esc(arrendador)}</codigoArrendador><aplicacion>${APP}</aplicacion>` +
    `<tipoOperacion>${operacion}</tipoOperacion>` +
    (tipo ? `<tipoComunicacion>${tipo}</tipoComunicacion>` : "") +
    `</cabecera><solicitud>${solicitudB64}</solicitud></peticion></com:comunicacionRequest></soapenv:Body></soapenv:Envelope>`
  );
}

const tag = (xml, name) => {
  const m = new RegExp(`<(?:\\w+:)?${name}>([\\s\\S]*?)</(?:\\w+:)?${name}>`).exec(xml || "");
  return m ? m[1].trim() : null;
};
const tags = (xml, name) =>
  [...String(xml || "").matchAll(new RegExp(`<(?:\\w+:)?${name}>([\\s\\S]*?)</(?:\\w+:)?${name}>`, "g"))].map((m) => m[1].trim());

/** Response of "alta" / "consulta": code 0 = accepted by the service. */
export function parseResponse(xml) {
  const head = tag(xml, "respuesta") || "";
  const code = Number(tag(head, "codigoRetorno") ?? tag(head, "codigo") ?? tag(xml, "faultcode") ?? NaN);
  const resultado = tag(xml, "resultado");
  return {
    code: Number.isFinite(code) ? code : null,
    description: tag(head, "descripcion") || tag(xml, "faultstring") || "",
    lote: tag(head, "lote") || (resultado && tag(resultado, "lote")) || null,
    state: resultado ? Number(tag(resultado, "codigoEstado")) || null : null,
    stateText: resultado ? tag(resultado, "descEstado") || "" : "",
    errors: tags(xml, "error"),
  };
}

function post(body, { user, password, endpoint = SES_ENDPOINT, timeoutMs = 20000 }) {
  return new Promise((resolve, reject) => {
    const req = https.request(
      endpoint,
      {
        method: "POST",
        ca: ca(),
        timeout: timeoutMs,
        headers: {
          "Content-Type": "text/xml; charset=utf-8",
          SOAPAction: '""',
          Authorization: `Basic ${Buffer.from(`${user}:${password}`).toString("base64")}`,
        },
      },
      (res) => {
        let out = "";
        res.setEncoding("utf8");
        res.on("data", (d) => (out += d));
        res.on("end", () => resolve({ status: res.statusCode, body: out }));
      },
    );
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", reject);
    req.end(body);
  });
}

/** @returns null when the credentials are not in the environment */
export function sesClientFromEnv(env = process.env) {
  const user = env.SES_WS_USER;
  const password = env.SES_WS_PASSWORD;
  const arrendador = env.SES_ARRENDADOR || "0000321266";
  if (!user || !password) return null;
  return createSesClient({ user, password, arrendador, endpoint: env.SES_ENDPOINT || SES_ENDPOINT });
}

export function createSesClient({ user, password, arrendador, endpoint = SES_ENDPOINT, request = post }) {
  const call = async (operacion, tipo, xml) => {
    const solicitudB64 = zipOne("solicitud.xml", xml).toString("base64");
    const res = await request(soapEnvelope({ arrendador, operacion, tipo, solicitudB64 }), { user, password, endpoint });
    if (res.status === 401 || res.status === 403) return { code: 401, description: "Usuario o contraseña del servicio web incorrectos", errors: [] };
    return parseResponse(res.body);
  };
  return {
    sendRental: (xml) => call("A", "AV", xml),
    checkLote: (lote) =>
      call(
        "C",
        null,
        `<?xml version="1.0" encoding="UTF-8"?><con:lotes xmlns:con="http://www.neg.hospedajes.mir.es/consultarComunicacion"><con:lote>${esc(lote)}</con:lote></con:lotes>`,
      ),
  };
}

/** Daily: asks how the batches still "sent" went; emails the owner about rejected ones. */
export async function runSesChecks({ store, ses, notify = async () => {}, nowMs = Date.now() }) {
  const out = { checked: 0, ok: 0, error: 0 };
  if (!ses) return out;
  for (const c of await store.list()) {
    if (c.status !== "signed" || c.ses?.status !== "sent" || !c.ses.lote) continue;
    const rec = await sesCheckContract(c, { ses, now: nowMs });
    const found = await store.get(c.id);
    if (!found) continue;
    await store.save({ ...found.contract, ses: rec, audit: [...(found.contract.audit || []), { t: nowMs, ev: `ses_${rec.status}` }] }, { etag: found.etag });
    out.checked++;
    if (rec.status === "ok") out.ok++;
    if (rec.status === "error") {
      out.error++;
      await notify(found.contract, rec).catch(() => {});
    }
  }
  return out;
}

// ── what the contract keeps: contract.ses ───────────────────────────────────
// status: needs_data (we did not send: fields missing) | sent (lote accepted,
// processing) | ok (processed without errors) | error (rejected) | failed
// (could not reach the service; retry).

/** Builds and sends the rental of a signed contract. Returns the new contract.ses. */
export async function sesSendContract(contract, { ses, kmPickup, kmReturn = null, guestIne, extraIne, names, now = Date.now() }) {
  const prev = contract.ses || {};
  const ine = { guest: guestIne ?? prev.ine?.guest ?? "", extra: extraIne ?? prev.ine?.extra ?? "" };
  // null takes a checked name back; undefined keeps the one from the last try.
  const pick = (who) => (names?.[who] === undefined ? prev.names?.[who] : names[who]) || null;
  const checked = { guest: pick("guest"), extra: pick("extra") };
  const data = contract.signed?.data || contract.verification?.data || {};
  const { xml, problems } = buildSesRentalXml({
    contract: {
      id: contract.id,
      number: contract.number,
      startDate: contract.startDate,
      endDate: contract.endDate,
      pickupTime: contract.pickupTime,
      returnTime: contract.returnTime,
      email: contract.email,
      phone: contract.phone,
      guestName: contract.guestName,
      guestSurname: contract.guestSurname,
      source: contract.source,
      signedAt: contract.signed?.at || null,
      guestSignedAt: contract.guestSignature?.at || null,
    },
    data,
    vehicle: getVehicle(vehicleOf(contract)),
    kmPickup,
    kmReturn,
    guestIne: ine.guest,
    extraIne: ine.extra,
    names: checked,
  });
  const base = { ...prev, ine, names: checked, at: now, attempts: (prev.attempts || 0) + 1 };
  if (problems.length) return { ...base, status: "needs_data", problems, lote: null, errors: [] };
  try {
    const r = await ses.sendRental(xml);
    if (r.code === 0 && r.lote) return { ...base, status: "sent", lote: r.lote, problems: [], errors: [], message: r.description };
    return { ...base, status: "error", lote: null, code: r.code, message: r.description, errors: r.errors || [], problems: [] };
  } catch (err) {
    return { ...base, status: "failed", message: String(err.message || err).slice(0, 200), problems: [] };
  }
}

/** Asks the ministry how the batch went. Returns the new contract.ses. */
export async function sesCheckContract(contract, { ses, now = Date.now() }) {
  const prev = contract.ses || {};
  if (!prev.lote) return prev;
  try {
    const r = await ses.checkLote(prev.lote);
    const next = { ...prev, checkedAt: now, state: r.state, message: r.stateText || r.description, errors: r.errors || [] };
    if (r.state === 1) return { ...next, status: "ok" };
    if (r.state === 2 || r.state === 3 || r.state === 6) return { ...next, status: "error" };
    return { ...next, status: "sent" }; // 4 in process, 5 pending
  } catch (err) {
    return { ...prev, checkedAt: now, message: String(err.message || err).slice(0, 200) };
  }
}
