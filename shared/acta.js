// Handover reports (acta de entrega / devolución): the checklist, damage types,
// fuel gauge and the check-out comparison with SUGGESTED charges. Pure logic,
// shared by the API (PDF) and the admin page (summary card). Nothing here
// charges anybody: the owner decides what to claim.
// Types for TypeScript callers are in ./acta.d.ts next to this file.
//
// Tariffs: content/condiciones-web-es.md, "Tarifas y suplementos" and 3.4, 3.7, 3.8, 6.3.
import { differenceInCalendarDays, getPriceForDate, kmPerNightFor, parseIsoDate, withIva } from "./pricing.js";
import { DEFAULT_VEHICLE_ID } from "./vehicles.js";

export const ACTA_KINDS = ["checkin", "checkout"];

/**
 * McLouis Yearling 89G (vlc-yearling). Every row printed on paper annex I-A / I-B of the
 * contract blanks (v8 to v10, all McLouis), same order: the PDF ticks rows by position.
 * `group`: estado (state) or equipo (equipment). `retired`: printed on the blank but no
 * longer checked (the vehicle papers are not handed to the guest); the PDF blanks the row.
 */
export const CHECKLIST_PRINTED = [
  { key: "freshWater", group: "estado", es: "Depósito de agua limpia lleno", ru: "Бак чистой воды полный" },
  { key: "greyWater", group: "estado", es: "Aguas grises vacías", ru: "Серая вода слита" },
  { key: "cassette", group: "estado", es: "Casete del WC vacío y limpio", ru: "Кассета туалета пустая и чистая" },
  { key: "gas", group: "estado", es: "2 bombonas de gas", ru: "2 газовых баллона" },
  { key: "interiorClean", group: "estado", es: "Limpieza interior correcta", ru: "Салон чистый" },
  { key: "tyresLights", group: "estado", es: "Neumáticos y luces OK", ru: "Шины и фары в порядке" },
  // Certified copies (copias compulsadas) of the registration and the ITV card stay in the camper.
  { key: "documents", group: "estado", es: "Documentación del vehículo a bordo (copias compulsadas)", ru: "Документы на автодом в машине (заверенные копии)" },
  { key: "keys", group: "estado", es: "Llaves (1 juego)", ru: "Ключи (1 комплект)" },
  { key: "campingTable", group: "equipo", es: "Mesa y sillas de camping", ru: "Кемпинговый стол и стулья" },
  { key: "beachChairs", group: "equipo", es: "3 sillas de playa · sombrilla", ru: "3 пляжных стула и зонт" },
  { key: "kitchenware", group: "equipo", es: "Menaje de cocina", ru: "Кухонная посуда" },
  { key: "bedding", group: "equipo", es: "Almohadas y mantas", ru: "Подушки и одеяла" },
  { key: "bookedExtras", group: "equipo", es: "Opciones contratadas", ru: "Заказанные опции" },
  { key: "cableHose", group: "equipo", es: "Cable eléctrico y manguera", ru: "Электрокабель и шланг" },
];
/** Rows the staff actually check on the McLouis (vehicle 1). */
export const CHECKLIST = CHECKLIST_PRINTED.filter((c) => !c.retired);
export const CHECKLIST_KEYS = CHECKLIST.map((c) => c.key);

/**
 * Knaus Boxlife 600 DQ (alc-partner, the partner's camper in Alicante).
 * Checked with the owner on 2026-12-21.
 * What we know: 4 seats/berths, Truma diesel heater, 84 l compressor fridge, 102 l fresh water.
 * Same keys as the McLouis rows wherever the item is the same thing, so reports and charges
 * read alike.
 * - gas: one bottle, for the hob only (heating and hot water: diesel; fridge: battery).
 * - no camping table or chairs, beach chairs or parasol, unlike the McLouis.
 */
export const CHECKLIST_KNAUS = [
  { key: "freshWater", group: "estado", es: "Depósito de agua limpia lleno (102 l)", ru: "Бак чистой воды полный (102 л)" },
  { key: "greyWater", group: "estado", es: "Aguas grises vacías", ru: "Серая вода слита" },
  { key: "cassette", group: "estado", es: "Casete del WC vacío y limpio", ru: "Кассета туалета пустая и чистая" },
  { key: "gas", group: "estado", es: "Bombona de gas para la cocina (1)", ru: "Газовый баллон для плиты (1)" },
  { key: "interiorClean", group: "estado", es: "Limpieza interior correcta", ru: "Салон чистый" },
  { key: "tyresLights", group: "estado", es: "Neumáticos y luces OK", ru: "Шины и фары в порядке" },
  { key: "documents", group: "estado", es: "Documentación del vehículo a bordo (copias compulsadas)", ru: "Документы на автодом в машине (заверенные копии)" },
  { key: "keys", group: "estado", es: "Llaves (1 juego)", ru: "Ключи (1 комплект)" },
  { key: "kitchenware", group: "equipo", es: "Menaje de cocina para 4 personas", ru: "Кухонная посуда на 4 человек" },
  { key: "bedding", group: "equipo", es: "Almohadas y mantas para 4 personas", ru: "Подушки и одеяла на 4 человек" },
  { key: "bookedExtras", group: "equipo", es: "Opciones contratadas", ru: "Заказанные опции" },
  { key: "cableHose", group: "equipo", es: "Cable eléctrico y manguera", ru: "Электрокабель и шланг" },
];

/** Checklist of each camper (shared/vehicles.js ids). */
export const CHECKLISTS = { "vlc-yearling": CHECKLIST, "alc-partner": CHECKLIST_KNAUS };

/** The rows staff check on this camper; unknown or missing id: vehicle 1 (like vehicleOf). */
export function checklistFor(vehicleId) {
  return CHECKLISTS[vehicleId] || CHECKLISTS[DEFAULT_VEHICLE_ID];
}
export const checklistKeysFor = (vehicleId) => checklistFor(vehicleId).map((c) => c.key);

/** Damage marks; `symbol` is the paper annex legend. */
/** `color`: the mark of this type on the drawing (editor, previews, PDFs); damage already
 * on the check-in report stays grey. */
export const DAMAGE_TYPES = {
  dent: { symbol: "X", es: "Golpe / abolladura", ru: "Вмятина / удар", color: "#D92D20" },
  scratch: { symbol: "/", es: "Arañazo", ru: "Царапина", color: "#1D6FE0" },
  crack: { symbol: "O", es: "Rotura / fisura", ru: "Трещина / поломка", color: "#7A3FD1" },
  missing: { symbol: "●", es: "Falta pieza", ru: "Нет детали", color: "#0E8A5F" },
};
/** Colour of a damage type, "#RRGGBB" (red when unknown). */
export const damageColor = (type) => DAMAGE_TYPES[type]?.color || "#D92D20";
export const DAMAGE_TYPE_KEYS = Object.keys(DAMAGE_TYPES);

/** Extras as the acta names them (cleaning fee and mileage plans are not equipment). */
export const EXTRA_LABELS = {
  bicycle: { es: "Bicicleta", ru: "Велосипед" },
  sup_board: { es: "Tabla de paddle surf", ru: "SUP-доска" },
  bedding: { es: "Ropa de cama", ru: "Постельное бельё" },
  towels: { es: "Toallas", ru: "Полотенца" },
  bbq: { es: "Barbacoa", ru: "Барбекю" },
  festival: { es: "Pack festival", ru: "Фестивальный пакет" },
  extra_driver: { es: "Conductor adicional", ru: "Доп. водитель" },
  pet: { es: "Mascota", ru: "Питомец" },
  snow_chains: { es: "Cadenas de nieve", ru: "Цепи противоскольжения" },
  km_200: { es: "200 km por noche", ru: "200 км в сутки" },
  km_unlimited: { es: "Kilometraje ilimitado", ru: "Безлимитный пробег" },
};

// ── tariffs (IVA included) ──────────────────────────────────────────────────
export const TARIFFS = {
  kmIncludedPerNight: 100,
  kmPlan200PerNight: 200,
  extraKm: 0.3, // € per km over the allowance
  fuelPerMark: 25, // € per missing mark ("raya") of the gauge (4 marks: ¼ each)
  fuelService: 10, // € refuelling service
  greyWater: 20,
  cassette: 90,
  freshWater: 20,
  cleaningMax: 150, // real cost, max
  smellMax: 300, // real cost, max (tobacco / animals, ozone)
  keysMax: 250, // real cost, max
  // Per booking, when pets travelled without the option: the price of the "pet" extra with IVA,
  // 50 € + IVA = 60,50 € (shared/pricing.js EXTRAS adds IVA on top; owner, 2026-12-06).
  pet: 60.5,
  lateHour: 50, // € per started hour of unagreed delay, counted after the grace
  lateMaxDaysPerDay: 3, // max 3 rental days per day of delay
  lateGraceMin: 60, // minutes of courtesy after the agreed return time (contract 3.4 from v10; owner, 2026-12-06)
  excess: 900, // insurance excess per damage item ("parte de siniestro", 11.1), no overall cap
};

// ── fuel ────────────────────────────────────────────────────────────────────
/** The fuel gauge of the campers has 4 marks: the level is stored as 0..4 quarters. */
export const FUEL_MARKS = 4;
const FRACTION = { 0: "vacío", 1: "¼", 2: "½", 3: "¾", 4: "lleno" };
const FRACTION_RU = { 0: "пусто", 1: "¼", 2: "½", 3: "¾", 4: "полный" };

/** 3 -> "3/4 (¾)", 4 -> "4/4 (lleno)". */
export function fuelLabel(marks, lang = "es") {
  if (!Number.isInteger(marks)) return "-";
  const f = (lang === "ru" ? FRACTION_RU : FRACTION)[marks];
  return f ? `${marks}/${FUEL_MARKS} (${f})` : `${marks}/${FUEL_MARKS}`;
}

// ── mileage ────────────────────────────────────────────────────────────────

/**
 * "100" | "200" | "unlimited" from the booked extras. With `vehicleId`, no mileage option
 * means the camper's own allowance (shared/pricing.js kmPerNightFor): "200" for the Knaus
 * (200 km per night included, owner 2026-12-06), "100" for the McLouis.
 */
export function kmPlanFromExtras(extraIds, vehicleId) {
  const ids = Array.isArray(extraIds) ? extraIds : [];
  if (ids.includes("km_unlimited")) return "unlimited";
  if (ids.includes("km_200")) return "200";
  return vehicleId && kmPerNightFor(vehicleId) >= 200 ? "200" : "100";
}

export function rentalNights(startDate, endDate) {
  const a = parseIsoDate(startDate);
  const b = parseIsoDate(endDate);
  return a && b ? Math.max(0, differenceInCalendarDays(b, a)) : 0;
}

/** Included km for the rental, or null = unlimited. The base allowance is the camper's own (shared/pricing.js). */
export function kmAllowance(nights, plan = "100", vehicleId) {
  if (plan === "unlimited") return null;
  const base = vehicleId ? kmPerNightFor(vehicleId) : TARIFFS.kmIncludedPerNight;
  const perNight = plan === "200" ? Math.max(base, TARIFFS.kmPlan200PerNight) : base;
  return Math.max(0, nights) * perNight;
}

// ── comparison ──────────────────────────────────────────────────────────────

/** "2026-11-22T10:30" -> minutes since epoch, wall-clock (no time zone on purpose). */
export function wallMinutes(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})$/.exec(String(value || ""));
  if (!m) return null;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) / 60_000;
}

const NEAR = 0.04; // same spot on the drawing (relative units)

/** Check-out marks that do not repeat a check-in mark of the same type at the same spot. */
export function newDamageMarks(checkinMarks = [], checkoutMarks = []) {
  return checkoutMarks.filter(
    (m) => !checkinMarks.some((p) => p.type === m.type && Math.hypot(p.x - m.x, p.y - m.y) <= NEAR),
  );
}

/**
 * Check-in vs check-out. Missing values give null fields, never a guess.
 * @param {object|null} checkin acta (may be null: no check-in recorded)
 * @param {object} checkout acta
 * @param {object} rental { startDate, endDate, returnTime, kmPlan, extras, vehicleId }
 */
export function compareActas(checkin, checkout, rental = {}) {
  const vehicleId = rental.vehicleId || checkout?.vehicleId || checkin?.vehicleId || DEFAULT_VEHICLE_ID;
  const list = checklistFor(vehicleId);
  const nights = rentalNights(rental.startDate, rental.endDate);
  const plan = rental.kmPlan || checkout?.kmPlan || kmPlanFromExtras(rental.extras, vehicleId);
  const included = kmAllowance(nights, plan, vehicleId);
  const kmIn = checkin?.odometerKm;
  const kmOut = checkout?.odometerKm;
  const kmDriven = Number.isInteger(kmIn) && Number.isInteger(kmOut) ? kmOut - kmIn : null;
  const kmExtra = kmDriven != null && included != null ? Math.max(0, kmDriven - included) : 0;

  // The camper is handed over full (3.7); without a check-in, full is the baseline.
  const fuelIn = Number.isInteger(checkin?.fuel) ? checkin.fuel : FUEL_MARKS;
  const fuelOut = Number.isInteger(checkout?.fuel) ? checkout.fuel : null;
  const fuelDiff = fuelOut == null ? null : fuelOut - fuelIn;

  const failedItems = list.filter((c) => checkout?.checklist?.[c.key] === false).map((c) => c.key);
  const newMarks = newDamageMarks(checkin?.marks || [], checkout?.marks || []);

  const due = wallMinutes(rental.endDate && `${rental.endDate}T${rental.returnTime || "10:00"}`);
  const back = wallMinutes(checkout?.datetime);
  const lateMinutes = due != null && back != null ? Math.max(0, back - due) : null;

  const extras = Array.isArray(rental.extras) ? rental.extras : checkout?.extras || [];
  const pets = checkout?.petsOnBoard === true || checkin?.petsOnBoard === true;

  return {
    vehicleId,
    nights,
    kmPlan: plan,
    kmIn: Number.isInteger(kmIn) ? kmIn : null,
    kmOut: Number.isInteger(kmOut) ? kmOut : null,
    kmDriven,
    kmIncluded: included,
    kmExtra,
    fuelIn,
    fuelOut,
    fuelDiff,
    failedItems,
    newMarks,
    lateMinutes,
    smell: checkout?.smell === true,
    petsWithoutOption: pets && !extras.includes("pet"),
  };
}

/** Rental day price incl. IVA on the return date (for the late-return cap). */
export function dayRateFor(endDate, vehicleId) {
  const d = parseIsoDate(endDate);
  return d ? withIva(getPriceForDate(d, vehicleId)) : null;
}

const round2 = (n) => Math.round(n * 100) / 100;

/**
 * SUGGESTED amounts for the check-out, from the tariffs. `amount: null` = real
 * cost to be justified (with `max` when the contract caps it). `each: 900` = that much
 * per damage item; the insurer's expert decides how many there are, so nothing is multiplied.
 * @returns {{ items: {key:string, es:string, ru:string, amount:number|null, max?:number, each?:number, detail?:string}[], total:number, open:boolean, plus:{es:string, ru:string} }}
 */
export function suggestedCharges(cmp, { dayRate = null } = {}) {
  const items = [];
  const add = (key, es, ru, amount, extra = {}) => items.push({ key, es, ru, amount, ...extra });
  const T = TARIFFS;

  if (cmp.kmExtra > 0) {
    add("km", `Kilómetros adicionales: ${cmp.kmExtra} km × 0,30 €`, `Перепробег: ${cmp.kmExtra} км × 0,30 €`, round2(cmp.kmExtra * T.extraKm));
  }
  if (cmp.fuelDiff != null && cmp.fuelDiff < 0) {
    const n = -cmp.fuelDiff;
    add("fuel", `Combustible: faltan ${n}/${FUEL_MARKS} × 25 € + 10 € de servicio`, `Топливо: не хватает ${n}/${FUEL_MARKS} × 25 € + 10 € сервис`, n * T.fuelPerMark + T.fuelService);
  }
  const failed = new Set(cmp.failedItems);
  if (failed.has("greyWater")) add("greyWater", "Aguas grises sin vaciar", "Серая вода не слита", T.greyWater);
  if (failed.has("cassette")) add("cassette", "Casete del WC sin vaciar o sin limpiar", "Кассета туалета не слита/не чистая", T.cassette);
  if (failed.has("freshWater")) add("freshWater", "Depósito de agua limpia sin llenar", "Бак чистой воды не заполнен", T.freshWater);
  if (failed.has("interiorClean")) {
    add("cleaning", "Limpieza interior insuficiente (coste real)", "Уборка салона (по факту)", null, { max: T.cleaningMax });
  }
  if (cmp.smell) add("smell", "Olor a tabaco o animales, ozonización (coste real)", "Запах табака/животных, озонирование (по факту)", null, { max: T.smellMax });
  if (failed.has("keys")) add("keys", "Pérdida de llaves (coste real)", "Потеря ключей (по факту)", null, { max: T.keysMax });
  const missing = checklistFor(cmp.vehicleId).filter((c) => c.group === "equipo" || c.key === "gas" || c.key === "documents")
    .filter((c) => failed.has(c.key));
  if (missing.length) {
    add(
      "equipment",
      `Equipamiento que falta o dañado (coste real): ${missing.map((c) => c.es).join(", ")}`,
      `Недостающее/повреждённое оснащение (по факту): ${missing.map((c) => c.ru).join(", ")}`,
      null,
    );
  }
  if (cmp.petsWithoutOption) add("pet", "Mascota sin opción contratada: 50 € + IVA", "Питомец без заказанной опции: 50 € + НДС", T.pet);
  if (cmp.lateMinutes != null && cmp.lateMinutes > T.lateGraceMin) {
    // Hours start counting AFTER the courtesy: 61-120 min late = 1 h, 121-180 = 2 h (owner, 2026-12-06).
    const hours = Math.ceil((cmp.lateMinutes - T.lateGraceMin) / 60);
    const days = Math.ceil(cmp.lateMinutes / 1440);
    let amount = hours * T.lateHour;
    if (dayRate) amount = Math.min(amount, days * T.lateMaxDaysPerDay * dayRate);
    add(
      "late",
      `Retraso no pactado: ${hours} h × 50 € pasados los 60 min de cortesía (si no se pactó)`,
      `Опоздание без согласования: ${hours} ч × 50 € сверх 60 мин бесплатного ожидания (если не согласовано)`,
      amount,
    );
  }
  if (cmp.newMarks.length) {
    add(
      "damage",
      `Daños nuevos: ${cmp.newMarks.length}. Franquicia de ${T.excess} € por cada parte de siniestro que determine el perito (apdo. 11.1). Los casos de los apdos. 11.3 y 11.4, a coste real. Si el vehículo no puede alquilarse por daños imputables al Arrendatario, además la paralización (apdo. 11.7)`,
      `Новые повреждения: ${cmp.newMarks.length}. Франшиза ${T.excess} € за каждое отдельное повреждение по оценке эксперта (п. 11.1). Случаи из п. 11.3 и 11.4 по фактической стоимости. Если из-за повреждений по вине арендатора автодом нельзя сдавать, сверх этого простой (п. 11.7)`,
      null,
      { each: T.excess },
    );
  }
  const total = round2(items.reduce((s, i) => s + (i.amount || 0), 0));
  // What the total leaves out, for the line next to it: damage is settled after the expert's
  // report (excess, 11.3, 11.4, 11.7), the rest at real cost.
  const damage = items.some((i) => i.key === "damage");
  const realCost = items.some((i) => i.amount == null && i.key !== "damage");
  const plus = {
    es: (damage ? " + daños según peritación" : "") + (realCost ? " + importes a coste real" : ""),
    ru: (damage ? " + повреждения после экспертизы" : "") + (realCost ? " + суммы по факту" : ""),
  };
  return { items, total, open: damage || realCost, plus };
}
