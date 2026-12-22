// Guests' answers to the post-trip email: "would you recommend us? 0-10" and,
// for 0-8, what to improve. A short list, newest first (GET ?view=reviews).
import { useEffect, useState } from "react";
import { ArrowLeft, Loader2 } from "lucide-react";
import { AdminMenu } from "@/components/admin/AdminNav";

type Api = (path: string, init?: RequestInit) => Promise<Response>;

interface ReviewRow {
  id: string;
  bookingRef: string;
  guestName: string;
  startDate: string | null;
  endDate: string | null;
  score: number | null;
  at: string | null;
  comment: string;
}

const day = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString("ru-RU", { day: "numeric", month: "short", year: "numeric" })
    : "";

const scoreCls = (s: number | null) =>
  s === null
    ? "bg-muted text-muted-foreground"
    : s >= 9
      ? "bg-emerald-500/15 text-emerald-600"
      : s >= 7
        ? "bg-amber-500/15 text-amber-600"
        : "bg-destructive/15 text-destructive";

export function GuestReviews({ api, onBack }: { api: Api; onBack: () => void }) {
  const [rows, setRows] = useState<ReviewRow[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
    api("view=reviews")
      .then(async (r) => {
        if (!r.ok) throw new Error(String(r.status));
        setRows(((await r.json()) as { reviews: ReviewRow[] }).reviews);
      })
      .catch(() => setFailed(true));
  }, [api]);

  const scored = (rows || []).filter((r) => r.score !== null);
  const avg = scored.length
    ? (scored.reduce((s, r) => s + (r.score as number), 0) / scored.length)
        .toFixed(1)
        .replace(".", ",")
    : null;
  const fans = scored.filter((r) => (r.score as number) >= 9).length;

  return (
    <main className="mx-auto min-h-screen max-w-xl bg-background px-4 pb-24 pt-4 text-foreground">
      <div className="flex items-center justify-between gap-2">
        <button
          onClick={onBack}
          className="flex min-h-11 items-center gap-2 text-sm text-muted-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Назад к заказам
        </button>
        <AdminMenu />
      </div>
      <h1 className="mt-3 font-display text-2xl">Оценки гостей</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Ответы на письмо после поездки: «порекомендуете ли нас другу» от 0 до 10. Кто поставил 9–10,
        видит большую кнопку отзыва в Google, остальные пишут, что улучшить (это приходит и на
        почту).
      </p>
      {avg && (
        <p className="mt-4 rounded-xl border border-border px-4 py-3 text-sm">
          Средняя <strong>{avg}</strong> · ответов {scored.length} · из них 9–10: {fans}
        </p>
      )}
      {!rows && !failed && <Loader2 className="mx-auto mt-6 h-6 w-6 animate-spin" />}
      {failed && (
        <p className="mt-4 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
          Не удалось загрузить оценки. Проверьте связь и откройте ещё раз.
        </p>
      )}
      {rows && rows.length === 0 && (
        <p className="mt-4 text-sm text-muted-foreground">Оценок пока нет.</p>
      )}
      {rows && rows.length > 0 && (
        <ul className="mt-4 divide-y divide-border rounded-xl border border-border">
          {rows.map((r) => (
            <li key={r.id} className="flex gap-3 px-4 py-3 text-sm">
              <span
                className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-base font-semibold ${scoreCls(r.score)}`}
              >
                {r.score ?? "–"}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex justify-between gap-3">
                  <span className="truncate font-semibold">{r.guestName || r.bookingRef}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{day(r.at)}</span>
                </span>
                <span className="block text-xs text-muted-foreground">
                  {r.bookingRef}
                  {r.startDate ? ` · ${r.startDate} → ${r.endDate}` : ""}
                </span>
                {r.comment && <span className="mt-1 block whitespace-pre-wrap">{r.comment}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
