// "Доступ к админке": who may enter, and adding or removing a manager by e-mail.
import { useRef, useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { btn, btnPrimary, focusRing } from "./AdminNav";

export interface AddedManager {
  email: string;
  name: string;
  vehicleIds: string[];
}
export interface StaffList {
  admins: string[];
  managers: { email: string; vehicleIds: string[] }[];
  /** Added here; null: the list did not load. */
  added: AddedManager[] | null;
  token: boolean;
}

const ERROR: Record<string, string> = {
  email_invalid: "Проверьте почту: в ней ошибка.",
  name_invalid: "Впишите имя и фамилию.",
  vehicle_invalid: "Выберите хотя бы одну машину.",
  is_owner: "Это почта владельца, у нее уже есть полный доступ.",
  changed: "Список только что изменили в другом окне. Обновите страницу и повторите.",
  too_many: "В списке уже 30 менеджеров. Уберите лишних.",
};
const field = `mt-1 block min-h-11 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-base text-foreground ${focusRing}`;
const EMPTY = { email: "", name: "", vehicleIds: [] as string[] };

export function StaffAccess({
  staff,
  vehicles,
  vehicleName,
  api,
  onChange,
}: {
  staff: StaffList;
  vehicles: { id: string; label: string }[];
  vehicleName: (id: string) => string;
  api: (path: string, init?: RequestInit) => Promise<Response>;
  onChange: (added: AddedManager[]) => void;
}) {
  const [form, setForm] = useState<AddedManager | null>(null);
  const [editing, setEditing] = useState(false); // an existing entry: the e-mail stays
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const sending = useRef(false);

  async function send(body: Record<string, unknown>, ok: string) {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError("");
    setDone("");
    try {
      const r = await api("", { method: "POST", body: JSON.stringify(body) });
      const j = (await r.json().catch(() => ({}))) as { added?: AddedManager[]; code?: string };
      if (!r.ok || !j.added) {
        setError(ERROR[j.code || ""] || "Не сохранено. Попробуйте еще раз.");
        return;
      }
      onChange(j.added);
      setForm(null);
      setAsking(null);
      setDone(ok);
    } catch {
      setError("Нет связи. Попробуйте еще раз.");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  const open = (m: AddedManager) => {
    setForm(m);
    setEditing(m !== EMPTY);
    setAsking(null);
    setError("");
    setDone("");
  };
  const row = "border-t border-border py-3";
  return (
    <details className="mt-4 rounded-xl border border-border p-3 text-sm">
      <summary className={`cursor-pointer py-3 font-semibold ${focusRing}`}>
        Доступ к админке
      </summary>
      <ul className="mt-2 break-words">
        {staff.admins.map((e) => (
          <li key={`a-${e}`} className={row}>
            {e}
            <span className="block text-muted-foreground">Владелец, видит всё</span>
          </li>
        ))}
        {staff.managers.map((m) => (
          <li key={`m-${m.email}`} className={row}>
            {m.email}
            <span className="block text-muted-foreground">
              Менеджер: {m.vehicleIds.map(vehicleName).join(", ")}. Задан в настройках сервера,
              отсюда не убрать.
            </span>
          </li>
        ))}
        {staff.added?.map((m) => (
          <li key={`n-${m.email}`} className={row}>
            <strong className="block">{m.name}</strong>
            {m.email}
            <span className="block text-muted-foreground">
              Менеджер: {m.vehicleIds.map(vehicleName).join(", ")}
            </span>
            {asking === m.email ? (
              <div className="mt-2">
                <p>Убрать доступ? {m.name} сразу перестанет видеть заказы.</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={btnPrimary}
                    disabled={busy}
                    onClick={() =>
                      void send(
                        { action: "staff_remove", email: m.email },
                        staff.managers.some((x) => x.email === m.email)
                          ? "Убрано из этого списка. Доступ из настроек сервера остался."
                          : "Доступ убран.",
                      )
                    }
                  >
                    Да, убрать
                  </button>
                  <button
                    type="button"
                    className={btn}
                    disabled={busy}
                    onClick={() => setAsking(null)}
                  >
                    Отмена
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" className={btn} disabled={busy} onClick={() => open(m)}>
                  Изменить
                </button>
                <button
                  type="button"
                  className={btn}
                  disabled={busy}
                  onClick={() => {
                    setForm(null);
                    setError("");
                    setDone("");
                    setAsking(m.email);
                  }}
                >
                  Убрать доступ
                </button>
              </div>
            )}
          </li>
        ))}
        {staff.token && (
          <li className={`${row} text-muted-foreground`}>Общий токен ADMIN_TOKEN: полный доступ</li>
        )}
      </ul>

      {staff.added === null && (
        <p className="mt-2 text-destructive">Список менеджеров не загрузился. Обновите страницу.</p>
      )}
      {done && (
        <p role="status" className="mt-2 rounded-lg bg-primary/10 px-3 py-2">
          {done}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 rounded-lg bg-destructive/10 px-3 py-2 text-destructive">
          {error}
        </p>
      )}

      {form ? (
        <form
          className="mt-3 space-y-4 border-t border-border pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!form.vehicleIds.length) return setError(ERROR.vehicle_invalid);
            const email = form.email.trim().toLowerCase();
            if (!editing && staff.added?.some((m) => m.email === email))
              return setError("Такой менеджер уже есть. Нажмите «Изменить» у этой почты.");
            void send(
              { action: "staff_save", ...form },
              `Готово. ${form.name.trim()} входит на campervlc.com/gestor со своей почтой ${form.email.trim()}.`,
            );
          }}
        >
          <label className="block text-muted-foreground">
            Почта менеджера
            <input
              className={field}
              type="email"
              autoComplete="off"
              autoCapitalize="none"
              value={form.email}
              readOnly={busy || editing}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required
            />
          </label>
          <label className="block text-muted-foreground">
            Имя и фамилия (попадут в акт)
            <input
              className={field}
              autoComplete="off"
              value={form.name}
              readOnly={busy}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              minLength={2}
              maxLength={120}
              required
            />
          </label>
          <fieldset disabled={busy}>
            <legend className="text-muted-foreground">Какие машины видит</legend>
            {vehicles.map((v) => (
              <label key={v.id} className="mt-1 flex min-h-11 items-center gap-3 text-base">
                <input
                  type="checkbox"
                  className="h-5 w-5 shrink-0"
                  checked={form.vehicleIds.includes(v.id)}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      vehicleIds: e.target.checked
                        ? [...form.vehicleIds, v.id]
                        : form.vehicleIds.filter((id) => id !== v.id),
                    })
                  }
                />
                {v.label}
              </label>
            ))}
          </fieldset>
          <div className="flex flex-wrap gap-2">
            <button className={btnPrimary} disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} Сохранить
            </button>
            <button
              type="button"
              className={btn}
              disabled={busy}
              onClick={() => {
                setForm(null);
                setError("");
              }}
            >
              Отмена
            </button>
          </div>
        </form>
      ) : (
        staff.added && (
          <button
            type="button"
            className={`${btn} mt-3`}
            disabled={busy}
            onClick={() => open(EMPTY)}
          >
            <Plus className="h-4 w-4" /> Добавить менеджера
          </button>
        )
      )}
    </details>
  );
}
