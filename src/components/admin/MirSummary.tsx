// Everything the Interior Ministry asks for one rental (SES.HOSPEDAJES, Real
// Decreto 933/2021, annex II), laid out in the order of its form: tap a value to
// copy it. Missing values are shown in red so they can be asked for before the
// report (deadline: 24 h after the booking/contract and 24 h after pickup).
import { ineFor, ineName } from "../../../shared/ine-lookup.js";
import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { getVehicle } from "../../../shared/vehicles.js";
import { buildSesRentalXml, extraReportName, reportName, type CheckedName } from "../../../shared/ses-xml.js";
import { toIso3 } from "../../../shared/iso3.js";
import { extraAsMain, hasExtraDriver } from "../../../shared/extra-driver.js";

const LESSOR: [string, string][] = [
  ["NIF/CIF", "B56742075"],
  ["Entidad en SES.HOSPEDAJES", "0000321266 - CAMPER RETREAT SL"],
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

export interface SesState {
  status: "needs_data" | "sent" | "ok" | "error" | "failed" | "skipped_test" | "skipped_past";
  lote: string | null;
  at: number;
  checkedAt: number | null;
  message: string;
  errors: string[];
  problems: string[];
  ine: { guest?: string; extra?: string };
  names?: { guest?: CheckedName | null; extra?: CheckedName | null };
}
const SES_LABEL: Record<SesState["status"], [string, string]> = {
  ok: ["Принято МВД", "text-emerald-500"],
  sent: ["Отправлено в МВД, ждём обработки", "text-amber-500"],
  error: ["МВД отклонило сообщение", "text-destructive"],
  needs_data: ["Не отправлено: не хватает данных", "text-destructive"],
  failed: ["Не удалось связаться с МВД", "text-destructive"],
  skipped_test: ["Тестовый договор — в МВД не отправлялся", "text-muted-foreground"],
  skipped_past: ["Аренда уже прошла — задним числом не подаём", "text-muted-foreground"],
};

interface Row {
  number?: string;
  guestSurname?: string;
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

const NAME_FIELDS: [keyof CheckedName, string][] = [
  ["given", "Имя (nombre)"],
  ["first", "Первая фамилия"],
  ["second", "Вторая фамилия, если есть"],
];

/** Staff checks or corrects the name; open at once when it is not certain or not complete. */
function NameCheck({
  title,
  auto,
  needed,
  checked,
  onChange,
}: {
  title: string;
  auto: CheckedName;
  needed: boolean;
  checked: CheckedName | null;
  /** edited: the fields differ from the automatic name and are not ticked yet. */
  onChange: (name: CheckedName | null, edited: boolean) => void;
}) {
  const [draft, setDraft] = useState<CheckedName>({
    given: checked?.given ?? auto.given,
    first: checked?.first ?? auto.first,
    second: checked?.second ?? auto.second,
  });
  const [open, setOpen] = useState(needed || !!checked);
  const differs = (v: CheckedName) =>
    NAME_FIELDS.some(([key]) => v[key].trim() !== String(auto[key] || "").trim());
  if (!open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-3 mr-2 min-h-11 rounded-xl border border-border px-3 text-sm"
      >
        {title}: исправить
      </button>
    );
  // The ministry takes Latin letters only.
  const ready = /[A-Za-z]/.test(draft.given) && /[A-Za-z]/.test(draft.first);
  return (
    <fieldset className="mt-3 rounded-xl border border-amber-500/60 p-3">
      <legend className="px-1 text-sm font-semibold">{title}: проверьте по документу</legend>
      <div className="grid gap-2 sm:grid-cols-3">
        {NAME_FIELDS.map(([key, label]) => (
          <label key={key} className="block text-xs">
            <span className="text-muted-foreground">{label}</span>
            <input
              className="mt-1 w-full rounded-lg border border-border bg-background px-2 py-2 text-base"
              maxLength={60}
              autoCapitalize="characters"
              value={draft[key]}
              onChange={(e) => {
                const next = { ...draft, [key]: e.target.value };
                setDraft(next);
                onChange(null, differs(next));
              }}
            />
          </label>
        ))}
      </div>
      <label className="mt-2 flex min-h-11 items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="h-5 w-5"
          disabled={!ready}
          checked={!!checked}
          onChange={(e) =>
            onChange(
              e.target.checked
                ? {
                    given: draft.given.trim(),
                    first: draft.first.trim(),
                    second: draft.second.trim(),
                  }
                : null,
              !e.target.checked && differs(draft),
            )
          }
        />
        Имя и фамилия латиницей, как в документе
      </label>
    </fieldset>
  );
}

export function MirSummary({
  row,
  data,
  guestName,
  kmPickup,
  kmReturn,
  signed = false,
  ses = null,
  sesOn = false,
  onSes,
}: {
  row: Row;
  data: Record<string, string> | null;
  guestName: string;
  kmPickup: number | null;
  kmReturn: number | null;
  signed?: boolean;
  ses?: SesState | null;
  sesOn?: boolean;
  onSes?: (
    action: "ses_send" | "ses_check",
    ine?: { guest: string; extra: string },
    names?: { guest: CheckedName | null; extra: CheckedName | null },
  ) => Promise<void>;
}) {
  const [copied, setCopied] = useState<string | null>(null);
  // Filled from the town and postal code; staff can still type another one.
  const [ine, setIne] = useState(ses?.ine?.guest || ineFor(data?.city, data?.postalCode));
  const [xIne, setXIne] = useState(
    ses?.ine?.extra || ineFor(data?.extraDriverCity, data?.extraDriverPostalCode),
  );
  // Names checked by staff; without a check an unclear name is not reported.
  const [name, setName] = useState<CheckedName | null>(ses?.names?.guest || null);
  const [xName, setXName] = useState<CheckedName | null>(ses?.names?.extra || null);
  // Typed but not ticked: what is on screen is not what would be sent.
  const [pending, setPending] = useState({ guest: false, extra: false });
  const unchecked = pending.guest || pending.extra;
  const [busy, setBusy] = useState(false);
  // The report has not gone: the send button must be in sight, not inside a closed block.
  // Rentals already over and test contracts are never reported (contract-handlers.js sesSend).
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });
  const reportable = !(row.endDate && row.endDate < today) && !/\bTEST\b/.test(guestName);
  const notSent =
    sesOn &&
    signed &&
    reportable &&
    (!ses || ["needs_data", "error", "failed"].includes(ses.status));
  // Opens by itself, never closes by itself: the answer of the ministry stays on screen.
  const [open, setOpen] = useState(notSent);
  useEffect(() => {
    if (notSent) setOpen(true);
  }, [notSent]);
  const run = async (action: "ses_send" | "ses_check") => {
    if (!onSes) return;
    setBusy(true);
    try {
      await onSes(
        action,
        { guest: ine.trim(), extra: xIne.trim() },
        { guest: name, extra: xName },
      );
    } finally {
      setBusy(false);
    }
  };
  const d = data || {};
  const v = getVehicle(row.vehicleId || "") || getVehicle("vlc-yearling");
  const auto = reportName(
    null,
    d.fullName || guestName,
    d.surname,
    guestName,
    row.guestSurname,
  );
  const n = name ? { ...name, guessed: false } : auto;
  const address = [d.street, d.postalCode].filter(Boolean).join(", ");
  const x = hasExtraDriver(d) && d.extraDriverDocType ? extraAsMain(d) : null;
  const xAuto = extraReportName(null, x?.fullName || "");
  const xn = xName ? { ...xName, guessed: false } : xAuto;
  // "Número de soporte" belongs to the hotel guest report (parte de viajeros); the vehicle
  // rental report has no such field (instructions v1.2.0, section 5; personaTitularConductorType).
  // Shown when known, never counted as missing.
  const docSupportKnown = !!d.docSupport;

  // The pickup place registered at the ministry (shared/vehicles.js sesPickup).
  const sp = v?.sesPickup || null;
  const place: [string, string][] = [
    ["Dirección", sp?.direccion || ""],
    ["País", "España"],
    ["Provincia", sp?.provincia || ""],
    ["Municipio", sp?.municipio || ""],
    ["Código postal", sp?.codigoPostal || ""],
  ];
  const person: [string, string, boolean?][] = [
    ["Nombre", n.given],
    ["Primer apellido", n.first],
    ["Segundo apellido", n.second, true],
    ["Sexo", SEX_ES[d.sex] || ""],
    ["Tipo de documento", DOC_ES[d.docType] || ""],
    ["Número de documento", d.docNumber || ""],
    ...(docSupportKnown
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
    ...(x
      ? ([
          [
            "5. Datos del conductor secundario",
            [
              ["Nombre", xn.given],
              ["Primer apellido", xn.first],
              ["Segundo apellido", xn.second, true],
              ["Sexo", SEX_ES[x.sex] || ""],
              ["Tipo de documento", DOC_ES[x.docType] || ""],
              ["Número de documento", x.docNumber],
              ["Nacionalidad", x.nationality],
              ["Fecha de nacimiento", es(x.birthDate)],
              ["Dirección", [x.street, x.postalCode].filter(Boolean).join(", ")],
              ["Localidad", x.city],
              ["País", x.country],
              ["Teléfono móvil", x.phone],
              ["Permiso: tipo", "B"],
              ["Permiso: número", x.licenseNumber],
              ["Permiso: validez", es(x.licenseExpiry)],
              ["Permiso: país", x.licenseCountry],
            ],
          ],
        ] as [string, [string, string, boolean?][]][])
      : []),
    ["Arrendador (datos de la entidad)", LESSOR],
  ];

  const missing = groups
    .filter(([title]) => !title.startsWith("Arrendador"))
    .flatMap(([, fs]) =>
      fs.filter(([, val, optional]) => !optional && !val.trim()).map(([l]) => l),
    );
  // Contracts before 28.11.2026 have only name, document and licence number.
  const extraOld = hasExtraDriver(d) && !d.extraDriverDocType ? d.extraDriverName : "";

  const livesInSpain = toIso3(d.country) === "ESP";
  const file = buildSesRentalXml({
    contract: { ...row, guestName },
    data: d,
    vehicle: v,
    kmPickup,
    kmReturn,
    guestIne: ine.trim(),
    extraIne: xIne.trim(),
    names: { guest: name, extra: xName },
  });
  const download = () => {
    const blob = new Blob([file.xml], { type: "application/xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `mir-alquiler-${row.number || row.id}.xml`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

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
    <details
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
      className="rounded-2xl border border-border bg-surface p-4"
    >
      <summary className="cursor-pointer font-semibold">
        Данные для МВД (SES.HOSPEDAJES)
        {notSent && !ses && (
          <span className="ml-2 text-xs font-normal text-destructive">отчёт не отправлен</span>
        )}
        {sesOn && signed && ses && (
          <span className={`ml-2 text-xs font-normal ${SES_LABEL[ses.status]?.[1] || ""}`}>
            {SES_LABEL[ses.status]?.[0] || ses.status}
          </span>
        )}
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
      <NameCheck
        title="Имя клиента"
        auto={auto}
        needed={auto.guessed || !auto.given || !auto.first || (d.docType === "dni" && !auto.second)}
        checked={name}
        onChange={(v, edited) => {
          setName(v);
          setPending((p) => ({ ...p, guest: edited }));
        }}
      />
      {x && (
        <NameCheck
          title="Имя второго водителя"
          auto={xAuto}
          needed={
            xAuto.guessed || !xAuto.given || !xAuto.first || (x.docType === "dni" && !xAuto.second)
          }
          checked={xName}
          onChange={(v, edited) => {
            setXName(v);
            setPending((p) => ({ ...p, extra: edited }));
          }}
        />
      )}
      {unchecked && (
        <p className="mt-2 text-xs text-destructive">
          Имя изменено. Поставьте галочку, что оно как в документе, и отправляйте.
        </p>
      )}
      {missing.length > 0 && (
        <p className="mt-2 text-xs text-destructive">Не хватает: {missing.join(", ")}.</p>
      )}
      {sesOn && signed && (
        <div className="mt-3 rounded-xl border border-border p-3">
          <p className="text-sm font-semibold">Автоматическая отправка в МВД</p>
          {ses ? (
            <>
              <p className={`mt-1 text-sm ${SES_LABEL[ses.status]?.[1] || ""}`}>
                {SES_LABEL[ses.status]?.[0] || ses.status}
                <span className="text-xs text-muted-foreground">
                  {" "}
                  · {esTime(ses.checkedAt || ses.at)}
                  {ses.lote ? ` · пакет ${ses.lote.slice(0, 8)}` : ""}
                </span>
              </p>
              {ses.message && ses.message !== "Ok" && ses.status !== "ok" && (
                <p className="mt-1 text-xs text-muted-foreground">{ses.message}</p>
              )}
              {[...(ses.problems || []), ...(ses.errors || [])].length > 0 && (
                <ul className="mt-1 list-disc pl-4 text-xs text-destructive">
                  {[...(ses.problems || []), ...(ses.errors || [])].map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <p className="mt-1 text-xs text-muted-foreground">
              Договор подписан до включения автоотправки — отправьте кнопкой ниже.
            </p>
          )}
          <div className="mt-2 flex gap-2">
            {ses?.status !== "ok" && ses?.status !== "skipped_test" && ses?.status !== "skipped_past" && (
              <button
                type="button"
                disabled={busy || unchecked}
                onClick={() => void run("ses_send")}
                className="flex-1 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-40"
              >
                {ses ? "Отправить в МВД ещё раз" : "Отправить в МВД"}
              </button>
            )}
            {ses?.status === "sent" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void run("ses_check")}
                className="flex-1 rounded-full border border-border px-4 py-2 text-sm font-semibold disabled:opacity-40"
              >
                Проверить статус
              </button>
            )}
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">
            Код INE (если клиент живёт в Испании) берётся из поля в блоке ниже.
          </p>
        </div>
      )}
      <div className="mt-3 rounded-xl border border-border p-3">
        <p className="text-sm font-semibold">Файл для загрузки в МВД</p>
        <p className="mt-1 text-xs text-muted-foreground">
          hospedajes.ses.mir.es → Alta masiva → «Alquiler de vehículo» → Seleccionar archivo →
          Enviar.
        </p>
        {livesInSpain && (
          <label className="mt-2 block text-xs">
            <span className="text-muted-foreground">
              Клиент живёт в Испании: код муниципалитета INE для «{d.city}» (5 цифр, например Madrid
              = 28079)
            </span>
            <input
              className="mt-1 w-28 rounded-lg border border-border bg-background px-2 py-1 text-sm"
              inputMode="numeric"
              maxLength={5}
              value={ine}
              onChange={(e) => setIne(e.target.value.replace(/\D/g, ""))}
            />
            <span className="ml-2 text-muted-foreground">
              {ineName(ine) || "не найден по городу и индексу — впишите вручную"}
            </span>
          </label>
        )}
        {x && toIso3(x.country) === "ESP" && (
          <label className="mt-2 block text-xs">
            <span className="text-muted-foreground">
              Второй водитель живёт в Испании: код INE для «{x.city}»
            </span>
            <input
              className="mt-1 w-28 rounded-lg border border-border bg-background px-2 py-1 text-sm"
              inputMode="numeric"
              maxLength={5}
              value={xIne}
              onChange={(e) => setXIne(e.target.value.replace(/\D/g, ""))}
            />
            <span className="ml-2 text-muted-foreground">
              {ineName(xIne) || "не найден по городу и индексу — впишите вручную"}
            </span>
          </label>
        )}
        {file.problems.length > 0 ? (
          <p className="mt-2 text-xs text-destructive">
            МВД не примет файл, пока не хватает: {file.problems.join("; ")}.
          </p>
        ) : (
          <p className="mt-2 text-xs text-emerald-500">Все обязательные поля на месте.</p>
        )}
        <button
          type="button"
          disabled={file.problems.length > 0 || unchecked}
          onClick={download}
          className="mt-2 w-full rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-40"
        >
          Скачать XML для МВД
        </button>
      </div>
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
      {extraOld && (
        <p className="mt-4 text-xs text-amber-500">
          Второй водитель ({extraOld}) в этом договоре записан по старой форме: только имя, документ
          и номер прав. Остальные его данные для МВД внесите вручную.
        </p>
      )}
    </details>
  );
}
