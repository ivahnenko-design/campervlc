// What guests added on /mapa: places, reviews and "checked today" marks. Nothing is
// visible on the site until it is approved here (GET ?view=places-ugc).
import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import type { Submission } from "@/lib/places-ugc";
import { SERVICE_PLACES } from "@/data/service-places";
import { btn, btnPrimary } from "./AdminNav";

type Api = (path: string, init?: RequestInit) => Promise<Response>;
type Row = Submission & { userId: string };
interface Queue {
  pending: Row[];
  decided: Row[];
}

const KIND = { review: "Отзыв", check: "Проверка", place: "Новое место" };
const STATUS = { pending: "ждёт", approved: "одобрено", rejected: "отклонено" };
const PLACE_KIND = {
  area: "зона для автодомов",
  camping: "кемпинг",
  service: "сервис",
  day_parking: "дневная стоянка",
};

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("ru-RU", { day: "numeric", month: "short", year: "numeric" });

/** The marks of a check or a new place, only those that were said. */
function facts(d: Row["data"]) {
  const yesNo = (v: unknown) => (v === true || v === "yes" ? "да" : "нет");
  const list: string[] = [];
  const add = (label: string, v: unknown, text = yesNo(v)) => {
    if (v !== null && v !== undefined) list.push(`${label}: ${text}`);
  };
  add("вода", d.water);
  add("серая вода", d.grey);
  add("кассета", d.black);
  add("электричество", d.electricity);
  add("ночёвка", d.overnight);
  add("оплата", d.fee, d.fee === "free" ? "бесплатно" : "платно");
  add("цена", d.price, `${d.price} €`);
  return list.join(" · ");
}

function Entry({ row }: { row: Row }) {
  const d = row.data;
  const own = SERVICE_PLACES.find((p) => p.id === row.placeId)?.name;
  const marks = facts(d);
  return (
    <div className="min-w-0 break-words">
      <p className="flex justify-between gap-3">
        <span className="font-semibold">
          {KIND[row.kind]}
          {row.kind === "review" && d.rating ? ` · ${d.rating} из 5` : ""}
        </span>
        <span className="shrink-0 text-xs text-muted-foreground">{day(row.updatedAt)}</span>
      </p>
      <p className="text-xs text-muted-foreground">
        {row.name || "Гость"} · язык: {row.lang}
      </p>
      {row.kind === "place" ? (
        <p className="mt-1">
          <strong>{d.name}</strong>
          {d.town ? `, ${d.town}` : ""}
          {d.kind ? ` · ${PLACE_KIND[d.kind]}` : ""}
          <br />
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${d.lat},${d.lon}`}
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
          >
            Точка {d.lat?.toFixed(5)}, {d.lon?.toFixed(5)}
          </a>
        </p>
      ) : (
        <p className="mt-1">
          <a
            href={`/mapa?${row.placeId.startsWith("osm-") ? "o=1&" : ""}place=${row.placeId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
          >
            {own ?? row.placeId}
          </a>
        </p>
      )}
      {marks && <p className="mt-1">{marks}</p>}
      {d.text && <p className="mt-1 whitespace-pre-wrap">{d.text}</p>}
    </div>
  );
}

export function GuestPlacesScreen({ api }: { api: Api }) {
  const [queue, setQueue] = useState<Queue | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const r = await api("view=places-ugc");
    if (!r.ok) throw new Error(String(r.status));
    setQueue((await r.json()) as Queue);
  }, [api]);
  useEffect(() => {
    window.scrollTo(0, 0);
    load().catch(() => setError("Не удалось загрузить. Проверьте связь и откройте ещё раз."));
  }, [load]);

  async function act(body: Record<string, string>) {
    setBusy(true);
    setError("");
    try {
      const r = await api("", { method: "POST", body: JSON.stringify(body) });
      if (!r.ok) throw new Error(String(r.status));
      await load();
    } catch {
      setError("Не получилось. Попробуйте ещё раз.");
    } finally {
      setBusy(false);
    }
  }
  const decide = (row: Row, decision: "approve" | "reject" | "delete") => {
    if (decision === "delete" && !window.confirm("Удалить эту отправку?")) return;
    void act({ action: "ugc_decide", userId: row.userId, id: row.id, decision });
  };
  const deleteUser = (row: Row) => {
    if (!window.confirm(`Удалить все отправки гостя ${row.name || "без имени"}?`)) return;
    void act({ action: "ugc_delete_user", userId: row.userId });
  };

  return (
    <main className="mx-auto min-h-screen max-w-xl bg-background px-4 pb-24 pt-4 text-foreground">
      <h1 className="font-display text-2xl">Места от гостей</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Отзывы, отметки и новые места с карты. На сайте их видно только после одобрения. Наши
        проверенные карточки они не меняют.
      </p>
      {error && (
        <p
          role="alert"
          className="mt-4 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      {!queue && !error && <Loader2 className="mx-auto mt-6 h-6 w-6 animate-spin" />}
      {queue && (
        <>
          <h2 className="mt-5 text-sm font-semibold">Ждут проверки: {queue.pending.length}</h2>
          <ul className="mt-2 space-y-3">
            {queue.pending.map((row) => (
              <li
                key={`${row.userId}-${row.id}`}
                className="rounded-xl border border-border p-4 text-sm"
              >
                <Entry row={row} />
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    className={btnPrimary}
                    onClick={() => decide(row, "approve")}
                  >
                    Одобрить
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    className={btn}
                    onClick={() => decide(row, "reject")}
                  >
                    Отклонить
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    className={btn}
                    onClick={() => decide(row, "delete")}
                  >
                    Удалить
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    className={btn}
                    onClick={() => deleteUser(row)}
                  >
                    Удалить все отправки гостя
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <h2 className="mt-6 text-sm font-semibold">Последние решения</h2>
          {queue.decided.length === 0 && (
            <p className="mt-2 text-sm text-muted-foreground">Решений пока нет.</p>
          )}
          <ul className="mt-2 space-y-3">
            {queue.decided.map((row) => (
              <li
                key={`${row.userId}-${row.id}`}
                className="rounded-xl border border-border p-4 text-sm"
              >
                <p className="text-xs font-semibold text-muted-foreground">{STATUS[row.status]}</p>
                <Entry row={row} />
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    className={btn}
                    onClick={() => decide(row, "delete")}
                  >
                    Удалить
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    className={btn}
                    onClick={() => deleteUser(row)}
                  >
                    Удалить все отправки гостя
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
