import type { MarketMode } from "~/composables/useMarketMode";

/** Horario comercial en zona local del navegador (`HH:MM`). `null` = 24/7. */
export type TradingHours = {
  open: string;
  close: string;
} | null;

export const DEFAULT_USD_BANK_HOURS: NonNullable<TradingHours> = {
  open: "10:00",
  close: "17:00",
};

/** Fallback local hasta que la API publique `hours` para todos. */
const KNOWN_USD_HOURS: Record<string, NonNullable<TradingHours>> = {
  "banco-del-sol": { open: "10:00", close: "15:00" },
  "banco-masventas": { open: "10:00", close: "16:00" },
};

function parseTimeToMinutes(hhmm: string): number {
  const [hoursRaw, minutesRaw] = hhmm.split(":");
  const hours = Number(hoursRaw);
  const minutes = Number(minutesRaw || 0);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return 0;
  return hours * 60 + minutes;
}

function formatHourLabel(hhmm: string): string {
  if (hhmm.endsWith(":00")) {
    return String(Number.parseInt(hhmm, 10));
  }
  return hhmm;
}

export function resolveTradingHours(provider: {
  slug?: string;
  is24x7?: boolean;
  hours?: TradingHours;
}): NonNullable<TradingHours> | null {
  if (provider.is24x7) return null;
  if (provider.hours) return provider.hours;
  if (provider.slug && KNOWN_USD_HOURS[provider.slug]) {
    return KNOWN_USD_HOURS[provider.slug];
  }
  return DEFAULT_USD_BANK_HOURS;
}

export function isWithinTradingHours(
  hours: NonNullable<TradingHours>,
  date = new Date(),
): boolean {
  const minutes = date.getHours() * 60 + date.getMinutes();
  return (
    minutes >= parseTimeToMinutes(hours.open) &&
    minutes < parseTimeToMinutes(hours.close)
  );
}

export function formatTradingHoursTitle(
  hours: NonNullable<TradingHours>,
): string {
  return `Opera solo en horario bancario (lunes a viernes hábiles, de ${formatHourLabel(hours.open)} a ${formatHourLabel(hours.close)} h)`;
}

/** Compacto para stats: `10-15h`. */
export function formatTradingHoursCompact(
  hours: NonNullable<TradingHours>,
): string {
  return `${formatHourLabel(hours.open)}-${formatHourLabel(hours.close)}h`;
}

/** Prosa: `de lunes a viernes de 10:00 a 15:00 horas`. */
export function formatTradingHoursProse(
  hours: NonNullable<TradingHours>,
): string {
  return `de lunes a viernes de ${hours.open} a ${hours.close} horas`;
}

export function isProviderOffHours(
  provider: { is24x7?: boolean; hours?: TradingHours },
  options: { marketMode: MarketMode; now?: Date },
): boolean {
  if (provider.is24x7) return false;
  if (options.marketMode === "weekend") return true;

  const hours = resolveTradingHours(provider);
  if (!hours) return false;

  return !isWithinTradingHours(hours, options.now);
}
