// Everything the Interior Ministry asks for one rental (SES.HOSPEDAJES, Real
// Decreto 933/2021, annex II), laid out in the order of its form: tap a value to
// copy it. Missing values are shown in red so they can be asked for before the
// report (deadline: 24 h after the booking/contract and 24 h after pickup).
import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { getVehicle } from "../../../shared/vehicles.js";

const LESSOR: [string, string][] = [
  ["NIF/CIF", "B56742075"],
  ["Nombre de la compañía", "Camper Retreat S.L."],
  ["Dirección", "Calle Donoso Cortés 26, 5.º izq."],
  ["Municipio", "Alicante"],
  ["Provincia", "Alicante"],
  ["País", "España"],
  ["Teléfono", "+34 624 038 085"],
  ["Web", "https://campervlc.com"],
  ["E-mail", "camper.retreat.alicante@gmail.com"],
];
const SEX_ES: Record<string, string> = { M: "Hombre", F: "Mujer", X: "Otro" };
const DOC_ES: Record<string, string> = {
  passport: "Pasaporte",
  dni: "DNI",
  nie: "NIE / TIE",
  id_card: "Documento de identidad (otro país)",
};
const PAY_ES: Record<string, string> = {
  yescapa: "Plataforma de pago (Yescapa)",
  web: "Tarjeta (Stripe, campervlc.com)",
};

const es = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso || "";
};
const esTime = (t: number | null | undefined) =>
  t
    ? new Date(t).toLocaleString("es-ES", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Europe/Madrid",
      })
    : "";

/** Name and the two surnames, from the full name and the surname read off the document. */
export function splitName(fullName: string, surname?: string) {
  const full = (fullName || "").trim().replace(/\s+/g, " ");
  const sur = (surname || "").trim().replace(/\s+/g, " ");
  let given = "";
  let surnames: string[] = [];
  if (sur && full.toUpperCase().endsWith(sur.toUpperCase())) {
    given = full.slice(0, full.length - sur.length).trim();
    surnames = sur.split(" ");
  } else {
    const w = full.split(" ");
    given = w[0] || "";
    surnames = w.slice(1);
  }
  return {
    given,
    first: surnames[0] || "",
    second: surnames.slice(1).join(" "),
    guessed: !sur,
  };
}

interface Row {
  number?: string;
  id: string;
  email: string;
  phone: string;
  source: string;
  bookingRef: string;
  startDate: string;
  endDate: string;
  pickupTime: string;
  returnTime: string;
  vehicleId?: string;
  createdAt?: number;
  signedAt?: number | null;
  guestSignedAt?: number | null;
}

export function MirSummary({
  row,
  data,
  guestName,
}: {
  row: Row;
  data: Record<string, string> | null;
  guestName: string;
}) {
  const [copied, setCopied] = useState<string | null>(null);
  const d = data || {};
  const v = getVehicle(row.vehicleId || "") || getVehicle("vlc-yearling");
  const n = splitName(d.fullName || guestName, d.surname);
  const address = [d.street, d.postalCode].filter(Boolean).join(", ");
  const docSupportNeeded = d.docType === "dni" || d.docType === "nie";

  // "Carrer de Nino Bravo, 3, 46013 Valencia" -> street, postal code, town.
  const pa = /^(.*),\s*(\d{5})\s+(.+)$/.exec(v?.pickupAddress || "");
  const place: [string, string][] = [
    ["Dirección", pa ? pa[1] : v?.pickupAddress || ""],
    ["País", "España"],
    ["Provincia", pa ? pa[3] : ""],
    ["Municipio", pa ? pa[3] : ""],
    ["Código postal", pa ? pa[2] : ""],
  ];
  const person: [string, string, boolean?][] = [
    ["Nombre", n.given],
    ["Primer apellido", n.first],
    ["Segundo apellido", n.second, true],
    ["Sexo", SEX_ES[d.sex] || ""],
    ["Tipo de documento", DOC_ES[d.docType] || ""],
    ["Número de documento", d.docNumber || ""],
    ...(docSupportNeeded
      ? ([["Número de soporte", d.docSupport || ""]] as [string, string][])
      : []),
    ["Nacionalidad", d.nationality || ""],
    ["Fecha de nacimiento", es(d.birthDate)],
    ["Dirección", address],
    ["Localidad", d.city || ""],
    ["País", d.country || ""],
    ["Teléfono móvil", d.phone || row.phone || ""],
    ["Correo electrónico", row.email || ""],
  ];

  // Same order as the steps of the form "Alta comunicación → Alquiler de vehículo".
  const groups: [string, [string, string, boolean?][]][] = [
    [
      "1. Datos del contrato",
      [
        ["Referencia", row.number || row.id],
        ["Fecha del contrato", esTime(row.guestSignedAt || row.signedAt)],
        ["Fecha y hora de recogida", `${es(row.startDate)} ${row.pickupTime || ""}`.trim()],
        ["Fecha y hora de devolución", `${es(row.endDate)} ${row.returnTime || ""}`.trim()],
        ...place.map(([l, val]) => [`Recogida: ${l}`, val] as [string, string]),
        ["Devolución", "Rellenar con la dirección de recogida"],
        ["Tipo de pago", PAY_ES[row.source] || ""],
        ["Titular del pago", [n.given, n.first, n.second].filter(Boolean).join(" ")],
        ["Referencia de la reserva", row.bookingRef || "", true],
      ],
    ],
    [
      "2. Datos del vehículo",
      [
        ["Marca", v?.brand || ""],
        ["Modelo", v?.model || ""],
        ["Matrícula", v?.plateDisplay || ""],
        ["Número de bastidor", v?.vin || ""],
        ["Color", v?.color || ""],
        ["Tipo", "Autocaravana"],
      ],
    ],
    ["3. Datos del titular", person],
    [
      "4. Datos del conductor principal (el mismo titular)",
      [
        ["Permiso: tipo", "B"],
        ["Permiso: número", d.licenseNumber || ""],
        ["Permiso: validez", es(d.licenseExpiry)],
        ["Permiso: país", d.licenseCountry || ""],
      ],
    ],
    ["Arrendador (datos de la entidad)", LESSOR],
  ];

  const missing = groups
    .slice(0, 4)
    .flatMap(([, fs]) =>
      fs.filter(([, val, optional]) => !optional && !val.trim()).map(([l]) => l),
    );
  const extra = (d.extraDriverName || "").trim();

  const copy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
      setTimeout(() => setCopied((c) => (c === key ? null : c)), 1200);
    } catch {
      // clipboard blocked: the value is on screen anyway
    }
  };

  return (
    <details className="rounded-2xl border border-border bg-surface p-4">
      <summary className="cursor-pointer font-semibold">
        Данные для МВД (SES.HOSPEDAJES)
        {missing.length > 0 && (
          <span className="ml-2 text-xs font-normal text-destructive">
            не хватает: {missing.length}
          </span>
        )}
      </summary>
      <p className="mt-2 text-xs text-muted-foreground">
        Сообщить в течение 24 ч после бронирования или подписания договора
        {row.createdAt ? ` (бронь в системе с ${esTime(row.createdAt)})` : ""} и ещё раз в течение
        24 ч после выдачи автодома. Нажмите на значение — оно скопируется.
      </p>
      {n.guessed && (
        <p className="mt-2 text-xs text-amber-500">
          Имя и фамилии разделены по пробелам — проверьте по документу.
        </p>
      )}
      {missing.length > 0 && (
        <p className="mt-2 text-xs text-destructive">Не хватает: {missing.join(", ")}.</p>
      )}
      {groups.map(([title, fields]) => (
        <div key={title} className="mt-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {title}
          </h3>
          <dl className="mt-1 divide-y divide-border/60 text-sm">
            {fields.map(([label, value, optional]) => {
              const key = `${title}:${label}`;
              const empty = !value.trim();
              return (
                <div key={key} className="flex items-center justify-between gap-3 py-1.5">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="min-w-0 text-right">
                    {empty ? (
                      <span className={optional ? "text-muted-foreground" : "text-destructive"}>
                        {optional ? "—" : "нет"}
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="inline-flex max-w-full items-center gap-1.5 break-all text-left hover:underline"
                        onClick={() => void copy(key, value)}
                      >
                        <span>{value}</span>
                        {copied === key ? (
                          <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                        ) : (
                          <Copy className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        )}
                      </button>
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
        </div>
      ))}
      {extra && (
        <p className="mt-4 text-xs text-amber-500">
          Есть второй водитель ({extra}): для МВД нужны его полные данные (пол, гражданство, дата
          рождения, адрес, права). В договоре сейчас только имя, документ и номер прав — спросите
          остальное при выдаче.
        </p>
      )}
    </details>
  );
}
