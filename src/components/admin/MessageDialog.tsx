// "Написать письмо": a free-text email to the guest of an order, sent from the site.
import { useEffect, useRef, useState } from "react";
import { Loader2, Send, X } from "lucide-react";
import { btn, btnPrimary, focusRing } from "./AdminNav";

export interface MessageTo {
  /** What the server looks the guest up by; it never takes the address from here. */
  ref: { id: string } | { bookingId: string };
  name: string;
  email: string;
  language: string;
  source: string;
}

const LANGUAGE: Record<string, string> = {
  es: "испанский",
  en: "английский",
  de: "немецкий",
  it: "итальянский",
  nl: "нидерландский",
  ru: "русский",
  uk: "украинский",
  pl: "польский",
  fr: "французский",
};
const field = `mt-1 block w-full rounded-lg border border-border bg-background px-3 py-2.5 text-base text-foreground ${focusRing}`;

const newId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");

export function MessageDialog({
  to,
  api,
  onClose,
  onSent,
}: {
  to: MessageTo;
  api: (path: string, init?: RequestInit) => Promise<Response>;
  onClose: () => void;
  onSent: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const first = useRef<HTMLInputElement>(null);
  const [subject, setSubject] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  // One id per text: pressing again after a lost connection cannot send it twice.
  const sendId = useRef("");
  const sending = useRef(false);

  useEffect(() => {
    dialog.current?.showModal();
    first.current?.focus();
  }, []);

  const edit = (set: (v: string) => void) => (v: string) => {
    sendId.current = "";
    set(v);
  };

  const unsaved = !done && !!(subject.trim() || text.trim());

  // The browser lets us refuse Esc only once; after that it closes the window by itself.
  function closedByBrowser() {
    if (!dialog.current?.isConnected) return;
    if (sending.current || unsaved) dialog.current.showModal();
    else onClose();
  }

  function close() {
    if (sending.current) return;
    if (unsaved && !window.confirm("Закрыть? Текст письма пропадет.")) return;
    onClose();
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (sending.current || !subject.trim() || !text.trim()) return;
    sending.current = true;
    sendId.current ||= newId();
    setBusy(true);
    setError("");
    try {
      const res = await api("", {
        method: "POST",
        body: JSON.stringify({
          action: "message",
          ...to.ref,
          subject,
          text,
          sendId: sendId.current,
        }),
      });
      if (res.ok) {
        setDone(true);
        onSent();
        return;
      }
      setError(
        res.status === 401
          ? "Сессия закончилась. Скопируйте текст и войдите снова."
          : "Отправка не подтверждена. Нажмите «Отправить» еще раз: второе такое же письмо не уйдет.",
      );
    } catch {
      setError("Нет связи. Нажмите «Отправить» еще раз: второе такое же письмо не уйдет.");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="message-title"
      onClose={closedByBrowser}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      className="m-auto max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-xl overflow-y-auto rounded-2xl border border-border bg-card p-4 text-foreground backdrop:bg-black/60 sm:p-5"
    >
      {done ? (
        <div role="status" className="space-y-4">
          <h2 id="message-title" className="text-lg font-semibold">
            Письмо отправлено
          </h2>
          <p className="break-words text-sm text-muted-foreground">
            {to.name} · {to.email}
          </p>
          <button type="button" autoFocus className={`${btnPrimary} w-full`} onClick={onClose}>
            Закрыть
          </button>
        </div>
      ) : (
        <form onSubmit={send} className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id="message-title" className="text-lg font-semibold">
                Письмо гостю
              </h2>
              <p className="break-words text-sm text-muted-foreground">
                {to.name} · {to.email}
                {LANGUAGE[to.language] && ` · язык гостя: ${LANGUAGE[to.language]}`}
              </p>
            </div>
            <button
              type="button"
              onClick={close}
              disabled={busy}
              aria-label="Закрыть"
              className={`${btn} w-11 shrink-0 px-0`}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {to.source === "yescapa" && (
            <p className="text-sm text-amber-500">
              Гость с Yescapa: не зовите бронировать напрямую, это запрещают их условия.
            </p>
          )}
          <label className="block text-sm text-muted-foreground">
            Тема
            <input
              ref={first}
              className={field}
              value={subject}
              onChange={(e) => edit(setSubject)(e.target.value)}
              maxLength={150}
              required
              readOnly={busy}
            />
          </label>
          <label className="block text-sm text-muted-foreground">
            Текст
            <textarea
              className={`${field} min-h-48 resize-y`}
              value={text}
              onChange={(e) => edit(setText)(e.target.value)}
              maxLength={5000}
              required
              readOnly={busy}
            />
          </label>
          <p className="text-xs text-muted-foreground">
            Уйдет с логотипом Camper Retreat, без перевода. Копия придет владельцу, ответ гостя
            тоже.
          </p>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className={btn} onClick={close} disabled={busy}>
              Отмена
            </button>
            <button className={btnPrimary} disabled={busy || !subject.trim() || !text.trim()}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {busy ? "Отправляю…" : "Отправить"}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
