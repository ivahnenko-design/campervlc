import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useTranslation } from "react-i18next";
import { Loader2 } from "lucide-react";
import { readDraft, saveDraft } from "@/lib/booking-draft";


/** Adults and children together must fit the chosen camper. */
const schemaFor = (capacity: number) => z
  .object({
    firstName: z.string().min(1),
    lastName: z.string().min(1),
    email: z.string().email(),
    phone: z.string().min(6),
    adults: z.coerce.number().int().min(1).max(capacity),
    children: z.coerce.number().int().min(0).max(capacity - 1),
    message: z.string().optional(),
  })
  .refine((data) => data.adults + data.children <= capacity, {
    message: `Adults + children must not exceed ${capacity}`,
    path: ["children"],
  });

export type GuestData = z.infer<ReturnType<typeof schemaFor>>;

interface GuestFormProps {
  onSubmit: (data: GuestData) => Promise<void>;
  isLoading: boolean;
  capacity: number;
}

export function GuestForm({ onSubmit, isLoading, capacity }: GuestFormProps) {
  const { t } = useTranslation();
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<GuestData>({
    resolver: zodResolver(schemaFor(capacity)),
    // What was already typed, if the guest comes back from the payment page.
    defaultValues: { adults: 2, children: 0, ...readDraft<{ guest: GuestData }>().guest },
  });

  useEffect(() => {
    const sub = watch((guest) => saveDraft({ guest }));
    return () => sub.unsubscribe();
  }, [watch]);

  const adultsValue = watch("adults");
  const childrenValue = watch("children");

  const maxChildrenForAdults = Math.max(0, capacity - (adultsValue || 1));
  const maxAdultsForChildren = Math.max(1, capacity - (childrenValue || 0));

  const adultsOptions = Array.from({ length: maxAdultsForChildren }, (_, i) => i + 1);
  const childrenOptions = Array.from({ length: maxChildrenForAdults + 1 }, (_, i) => i);

  useEffect(() => {
    if (childrenValue > maxChildrenForAdults) {
      setValue("children", maxChildrenForAdults, { shouldValidate: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adultsValue, capacity]);

  useEffect(() => {
    if (adultsValue > maxAdultsForChildren) {
      setValue("adults", maxAdultsForChildren, { shouldValidate: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [childrenValue]);

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-3">
      <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground mb-3">
        {t("booking.form_title")}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Field label={t("booking.form_first")} error={errors.firstName && t("booking.err_required")}>
          <input
            {...register("firstName")}
            autoComplete="given-name"
            placeholder={t("booking.form_first")}
            className={inputCls(!!errors.firstName)}
          />
        </Field>
        <Field label={t("booking.form_last")} error={errors.lastName && t("booking.err_required")}>
          <input
            {...register("lastName")}
            autoComplete="family-name"
            placeholder={t("booking.form_last")}
            className={inputCls(!!errors.lastName)}
          />
        </Field>
      </div>

      <Field label={t("booking.form_email")} error={errors.email && t("booking.err_email")}>
        <input
          {...register("email")}
          autoComplete="email"
          type="email"
          placeholder="you@example.com"
          className={inputCls(!!errors.email)}
        />
      </Field>

      <Field label={t("booking.form_phone")} error={errors.phone && t("booking.err_phone")}>
        <input
          {...register("phone")}
          autoComplete="tel"
          type="tel"
          placeholder="+34 600 000 000"
          className={inputCls(!!errors.phone)}
        />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label={t("booking.form_adults")} error={errors.adults && t("booking.form_max_capacity", { n: capacity })}>
          <select
            {...register("adults", { valueAsNumber: true })}
            className={inputCls(!!errors.adults)}
          >
            {adultsOptions.map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </Field>
        <Field label={t("booking.form_children")} error={errors.children && t("booking.form_max_capacity", { n: capacity })}>
          <select
            {...register("children", { valueAsNumber: true })}
            className={inputCls(!!errors.children)}
          >
            {childrenOptions.map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </Field>
      </div>
      <p className="text-[10px] text-muted-foreground -mt-2">{t("booking.form_max_capacity", { n: capacity })}</p>

      <Field label={t("booking.form_message")} error={undefined}>
        <textarea
          {...register("message")}
          rows={2}
          placeholder={t("booking.form_message")}
          className={`${inputCls(false)} resize-none`}
        />
      </Field>

      <button
        type="submit"
        disabled={isLoading}
        className="mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-primary px-5 py-3.5 text-sm font-semibold text-primary-foreground glow-amber hover:brightness-110 disabled:opacity-60 disabled:cursor-not-allowed transition"
      >
        {isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
        {t("booking.form_submit")}
      </button>
    </form>
  );
}

export function inputCls(hasError: boolean) {
  return `w-full rounded-lg border px-3 py-2 text-base sm:text-sm bg-background/60 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary ${
    hasError ? "border-rose-500" : "border-border/60"
  }`;
}

export function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="mb-1 block text-xs text-muted-foreground">{label}</label>
      {children}
      {error && <p className="mt-0.5 text-[10px] text-rose-500">{error}</p>}
    </div>
  );
}
