// What a place's height or length limit means for one of our campers (/mapa and the route pages).
import { useTranslation } from "react-i18next";
import { limitCheck } from "@/lib/route-corridor";
import { getVehicle } from "../../shared/vehicles.js";

export function LimitNote({
  place,
  vehicleId,
}: {
  /** OpenStreetMap places carry maxheight and maxlength; our checked ones have no such data. */
  place: object;
  vehicleId: string;
}) {
  const { t, i18n } = useTranslation();
  const camper = getVehicle(vehicleId)!;
  const check = limitCheck(
    place as { maxheight?: number | null; maxlength?: number | null },
    camper,
  );
  if (check.status === "unknown")
    return <p className="mt-1 text-xs text-muted-foreground">{t("alongRoute.limitUnknown")}</p>;
  const blocked = check.status === "blocked";
  const metres = (m: number) =>
    m.toLocaleString(i18n.language, { minimumFractionDigits: 1, maximumFractionDigits: 2 });
  return (
    <p className={`mt-1 text-xs ${blocked ? "font-semibold text-red-300" : "text-amber-200"}`}>
      {check.limits
        .map(({ dim, m }) => {
          const key = `${blocked ? "blocked" : "limit"}${dim === "height" ? "Height" : "Length"}`;
          return t(`alongRoute.${key}`, { m: metres(m) });
        })
        .join(". ")}
      {check.status === "limit" && check.unchecked && (
        <span className="text-muted-foreground">
          . {t("alongRoute.limitLater", { camper: camper.brand })}
        </span>
      )}
    </p>
  );
}
