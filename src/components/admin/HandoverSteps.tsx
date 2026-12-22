/** The pickup, start to finish; the report (step 3) and the signing page show the same bar. */
const HANDOVER_STEPS = ["Документы", "Данные", "Автодом", "Клиент", "Вы"];

export function HandoverSteps({ step }: { step: number }) {
  return (
    <ol className="mt-3 flex gap-1.5" aria-label={`Шаг ${step + 1} из ${HANDOVER_STEPS.length}`}>
      {HANDOVER_STEPS.map((s, i) => (
        <li key={s} className="min-w-0 flex-1" aria-current={i === step ? "step" : undefined}>
          <span className={`block h-1.5 rounded-full ${i <= step ? "bg-primary" : "bg-muted"}`} />
          <span
            className={`mt-1 block truncate text-center text-[11px] ${i === step ? "font-semibold text-foreground" : "text-muted-foreground"}`}
          >
            {s}
          </span>
        </li>
      ))}
    </ol>
  );
}
