// Country -> ISO 3166-1 alpha-3, for the Interior Ministry file (SES.HOSPEDAJES
// asks every country as alpha-3: ESP, UKR, GBR...). Guests type the country in
// their own language ("España", "Україна", "Germany") or the MRZ gives alpha-3;
// names are matched through Intl.DisplayNames in the site's 9 languages.

const A2_A3 = `AD AND AE ARE AF AFG AG ATG AI AIA AL ALB AM ARM AO AGO AQ ATA AR ARG AS ASM AT AUT AU AUS AW ABW AX ALA AZ AZE
BA BIH BB BRB BD BGD BE BEL BF BFA BG BGR BH BHR BI BDI BJ BEN BL BLM BM BMU BN BRN BO BOL BQ BES BR BRA BS BHS BT BTN BV BVT BW BWA BY BLR BZ BLZ
CA CAN CC CCK CD COD CF CAF CG COG CH CHE CI CIV CK COK CL CHL CM CMR CN CHN CO COL CR CRI CU CUB CV CPV CW CUW CX CXR CY CYP CZ CZE
DE DEU DJ DJI DK DNK DM DMA DO DOM DZ DZA EC ECU EE EST EG EGY EH ESH ER ERI ES ESP ET ETH FI FIN FJ FJI FK FLK FM FSM FO FRO FR FRA
GA GAB GB GBR GD GRD GE GEO GF GUF GG GGY GH GHA GI GIB GL GRL GM GMB GN GIN GP GLP GQ GNQ GR GRC GS SGS GT GTM GU GUM GW GNB GY GUY
HK HKG HM HMD HN HND HR HRV HT HTI HU HUN ID IDN IE IRL IL ISR IM IMN IN IND IO IOT IQ IRQ IR IRN IS ISL IT ITA JE JEY JM JAM JO JOR JP JPN
KE KEN KG KGZ KH KHM KI KIR KM COM KN KNA KP PRK KR KOR KW KWT KY CYM KZ KAZ LA LAO LB LBN LC LCA LI LIE LK LKA LR LBR LS LSO LT LTU LU LUX LV LVA LY LBY
MA MAR MC MCO MD MDA ME MNE MF MAF MG MDG MH MHL MK MKD ML MLI MM MMR MN MNG MO MAC MP MNP MQ MTQ MR MRT MS MSR MT MLT MU MUS MV MDV MW MWI MX MEX MY MYS MZ MOZ
NA NAM NC NCL NE NER NF NFK NG NGA NI NIC NL NLD NO NOR NP NPL NR NRU NU NIU NZ NZL OM OMN PA PAN PE PER PF PYF PG PNG PH PHL PK PAK PL POL PM SPM PN PCN PR PRI PS PSE PT PRT PW PLW PY PRY
QA QAT RE REU RO ROU RS SRB RU RUS RW RWA SA SAU SB SLB SC SYC SD SDN SE SWE SG SGP SH SHN SI SVN SJ SJM SK SVK SL SLE SM SMR SN SEN SO SOM SR SUR SS SSD ST STP SV SLV SX SXM SY SYR SZ SWZ
TC TCA TD TCD TF ATF TG TGO TH THA TJ TJK TK TKL TL TLS TM TKM TN TUN TO TON TR TUR TT TTO TV TUV TW TWN TZ TZA UA UKR UG UGA UM UMI US USA UY URY UZ UZB
VA VAT VC VCT VE VEN VG VGB VI VIR VN VNM VU VUT WF WLF WS WSM XK XKX YE YEM YT MYT ZA ZAF ZM ZMB ZW ZWE`
  .trim()
  .split(/\s+/);

export const ISO3 = {};
for (let i = 0; i < A2_A3.length; i += 2) ISO3[A2_A3[i]] = A2_A3[i + 1];
const A3 = new Set(Object.values(ISO3));
// Passports also use "D" for Germany and a few non-ISO codes.
const MRZ_ALIASES = { D: "DEU", GBD: "GBR", GBN: "GBR", GBO: "GBR", GBS: "GBR", GBP: "GBR", RKS: "XKX" };

const norm = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-zа-яёіїєґ ]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

const ALIASES = {
  usa: "USA", "united states of america": "USA", eeuu: "USA", "estados unidos": "USA", сша: "USA",
  uk: "GBR", "great britain": "GBR", england: "GBR", scotland: "GBR", wales: "GBR", "reino unido": "GBR", inglaterra: "GBR", англия: "GBR", великобритания: "GBR", британия: "GBR",
  holland: "NLD", holanda: "NLD", голландия: "NLD", россия: "RUS", russia: "RUS", украина: "UKR", "україна": "UKR", ukraina: "UKR", espana: "ESP", spain: "ESP", испания: "ESP",
  "czech republic": "CZE", czechia: "CZE", чехия: "CZE", moldova: "MDA", молдова: "MDA", молдавия: "MDA", белоруссия: "BLR", беларусь: "BLR",
};

let byName = null;
function names() {
  if (byName) return byName;
  byName = { ...ALIASES };
  const langs = ["en", "es", "ru", "uk", "de", "it", "nl", "pl", "fr", "pt"];
  for (const lang of langs) {
    let dn = null;
    try {
      dn = new Intl.DisplayNames([lang], { type: "region" });
    } catch {
      continue;
    }
    for (const [a2, a3] of Object.entries(ISO3)) {
      const n = norm(dn.of(a2));
      if (n && !byName[n]) byName[n] = a3;
    }
  }
  return byName;
}

/** "España", "Ukraine", "UKR", "ua" -> "ESP" / "UKR"; "" when unknown. */
export function toIso3(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const up = raw.toUpperCase();
  if (/^[A-Z]{3}$/.test(up) && A3.has(up)) return up;
  if (MRZ_ALIASES[up]) return MRZ_ALIASES[up];
  if (/^[A-Z]{2}$/.test(up) && ISO3[up]) return ISO3[up];
  const n = norm(raw);
  return names()[n] || "";
}
