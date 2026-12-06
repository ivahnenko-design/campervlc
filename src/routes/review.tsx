// Thank-you page of the post-trip email: the guest tapped a score 0-10.
// The score is stored with a POST from here (not on the GET of the link), so
// mail scanners that only fetch links do not leave a score.
// 9-10: big Google review button. 0-8: "what could we do better?" box (goes
// to the owner), with a small Google link below.
import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { CheckCircle, Loader2, Star } from "lucide-react";
import { track } from "@/lib/analytics";
import { GOOGLE_REVIEW_URL } from "@/lib/constants";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { inputCls } from "@/components/GuestForm";
import { PAGE_TEXT, reviewBranch, reviewLang } from "../../shared/review-texts.js";

export const Route = createFileRoute("/review")({
  validateSearch: (s: Record<string, unknown>): { t?: string; s?: number } => {
    const n = Number(s.s);
    return {
      t: typeof s.t === "string" && s.t ? s.t : undefined,
      s: Number.isInteger(n) && n >= 0 && n <= 10 ? n : undefined,
    };
  },
  head: () => ({
    meta: [
      { title: "Camper Retreat VLC" },
      { name: "robots", content: "noindex, nofollow" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: ReviewPage,
});

type Stage = "saving" | "saved" | "bad_link" | "error";

async function post(body: Record<string, unknown>) {
  const res = await fetch("/api/review-requests", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as { score?: number | null; error?: string };
  return { ok: res.ok, status: res.status, data };
}

function ReviewPage() {
  const { t: token, s: score } = Route.useSearch();
  const { i18n } = useTranslation();
  const tx = PAGE_TEXT[reviewLang(i18n.language)];
  const [stage, setStage] = useState<Stage>(token && score !== undefined ? "saving" : "bad_link");
  const [comment, setComment] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [commentError, setCommentError] = useState(false);
  const started = useRef(false);

  const saveScore = async () => {
    if (!token || score === undefined) return;
    setStage("saving");
    try {
      const r = await post({ token, score });
      if (r.ok) {
        setStage("saved");
        track("review_score", { score, branch: reviewBranch(score) });
      } else setStage(r.status === 401 || r.status === 404 ? "bad_link" : "error");
    } catch {
      setStage("error");
    }
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void saveScore();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sendComment = async () => {
    if (!comment.trim() || !token) return;
    setSending(true);
    setCommentError(false);
    try {
      const r = await post({ token, comment });
      if (r.ok) setSent(true);
      else setCommentError(true);
    } catch {
      setCommentError(true);
    } finally {
      setSending(false);
    }
  };

  const googleClick = (place: string) => track("click_review", { place });
  const promoter = score !== undefined && reviewBranch(score) === "promoter";

  return (
    <div className="bg-background text-foreground min-h-screen">
      <Navbar />
      <main className="mx-auto max-w-md px-4 sm:px-6 py-24 sm:py-32">
        {stage === "saving" && (
          <p className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" /> {tx.saving}
          </p>
        )}

        {stage === "bad_link" && <p className="text-muted-foreground">{tx.badLink}</p>}

        {stage === "error" && (
          <div className="space-y-4">
            <p className="text-destructive">{tx.error}</p>
            <button
              onClick={() => void saveScore()}
              className="rounded-full border border-border px-5 py-2.5 text-sm font-semibold"
            >
              {tx.send}
            </button>
          </div>
        )}

        {stage === "saved" && score !== undefined && (
          <>
            <p className="text-sm text-muted-foreground">
              {tx.yourScore.replace("{score}", String(score))}
            </p>

            {promoter ? (
              <section className="mt-3">
                <h1 className="font-display text-3xl sm:text-4xl">{tx.promoTitle}</h1>
                <p className="mt-3 text-muted-foreground">{tx.promoText}</p>
                <a
                  href={GOOGLE_REVIEW_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => googleClick("review_page_promoter")}
                  className="mt-6 flex w-full items-center justify-center gap-2 rounded-full bg-primary px-6 py-4 text-lg font-semibold text-primary-foreground"
                >
                  <Star className="h-5 w-5" /> {tx.googleBtn}
                </a>
              </section>
            ) : (
              <section className="mt-3">
                <h1 className="font-display text-3xl sm:text-4xl">{tx.improveTitle}</h1>
                {sent ? (
                  <p className="mt-4 flex items-center gap-2">
                    <CheckCircle className="h-5 w-5 text-emerald-500" /> {tx.sent}
                  </p>
                ) : (
                  <>
                    <p className="mt-3 text-muted-foreground">{tx.improveText}</p>
                    <textarea
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      maxLength={2000}
                      rows={4}
                      placeholder={tx.placeholder}
                      className={`${inputCls} mt-4 min-h-28`}
                    />
                    {commentError && <p className="mt-2 text-sm text-destructive">{tx.error}</p>}
                    <button
                      onClick={() => void sendComment()}
                      disabled={sending || !comment.trim()}
                      className="mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 font-semibold text-primary-foreground disabled:opacity-40"
                    >
                      {sending && <Loader2 className="h-4 w-4 animate-spin" />} {tx.send}
                    </button>
                  </>
                )}
                <p className="mt-8 text-sm text-muted-foreground">
                  <a
                    href={GOOGLE_REVIEW_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => googleClick("review_page_other")}
                    className="underline underline-offset-4"
                  >
                    {tx.googleSmall}
                  </a>
                </p>
              </section>
            )}
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}
