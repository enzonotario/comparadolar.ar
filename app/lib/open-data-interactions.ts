/**
 * Types and labels for the public `interactions.json` (`scripts/analytics-interactions.ts`):
 * counts of the site's interaction events per period, with breakdowns by parameter once the
 * parameter is registered as a custom dimension in GA4.
 */
import { INTERACTION_EVENTS, type InteractionEvent } from "./analytics-events";
import { pickWindow, type OpenDataPeriod } from "./open-data-periods";
import { trafficSectionLabel } from "./traffic-sections";

export interface InteractionBreakdownRow {
  value: string;
  type?: string;
  count: number;
}

export interface InteractionEventSummary {
  event: string;
  count: number;
  users: number;
  param: string | null;
  /** null while the parameter is not registered as a custom dimension in GA4. */
  breakdown: InteractionBreakdownRow[] | null;
}

export interface InteractionsWindow {
  key?: OpenDataPeriod;
  label?: string;
  start_date: string;
  end_date: string;
  events: InteractionEventSummary[];
}

export interface InteractionsFile extends InteractionsWindow {
  windows?: Partial<Record<OpenDataPeriod, InteractionsWindow>>;
  /** Parameter → registered as a custom dimension in GA4. */
  dimensions?: Record<string, boolean>;
  generated_at?: string;
}

export interface InteractionMeta {
  label: string;
  description: string;
  icon: string;
}

export const INTERACTION_META: Record<InteractionEvent, InteractionMeta> = {
  [INTERACTION_EVENTS.pwaInstall]: {
    label: "Instalaciones de la app",
    description: "Respuestas al aviso de instalación de la PWA.",
    icon: "i-lucide-download",
  },
  [INTERACTION_EVENTS.notificationSubscribe]: {
    label: "Alertas Top 3 activadas",
    description: "Una por moneda seguida.",
    icon: "i-lucide-bell-ring",
  },
  [INTERACTION_EVENTS.notificationUnsubscribe]: {
    label: "Alertas Top 3 desactivadas",
    description: "Una por moneda que se deja de seguir.",
    icon: "i-lucide-bell-off",
  },
  [INTERACTION_EVENTS.notificationTest]: {
    label: "Pruebas de alertas",
    description: "Notificaciones de prueba pedidas.",
    icon: "i-lucide-bell-dot",
  },
  [INTERACTION_EVENTS.sectionSelect]: {
    label: "Cambios de sección",
    description: "Comparar, Terminal, Gráficos o Remesas.",
    icon: "i-lucide-layout-grid",
  },
  [INTERACTION_EVENTS.currencySelect]: {
    label: "Cambios de moneda",
    description: "Pestañas de moneda.",
    icon: "i-heroicons-currency-dollar",
  },
  [INTERACTION_EVENTS.searchSelect]: {
    label: "Resultados del buscador",
    description: "Proveedores y páginas elegidos en la búsqueda.",
    icon: "i-lucide-search",
  },
};

export function interactionMeta(event: string): InteractionMeta {
  return (
    INTERACTION_META[event as InteractionEvent] ?? {
      label: event,
      description: "",
      icon: "i-lucide-mouse-pointer-click",
    }
  );
}

const VALUE_LABELS: Record<string, Record<string, string>> = {
  outcome: {
    accepted: "Aceptada",
    dismissed: "Descartada",
    sent: "Enviada",
    failed: "Falló",
  },
  section: {
    compare: "Comparar",
    terminal: "Terminal",
    charts: "Gráficos",
    remesas: "Remesas",
  },
};

const COMMON_LABELS: Record<string, string> = {
  other: "Otro",
  "(not set)": "Sin dato",
};

/** Human label of a parameter value (`currency` values reuse the section labels). */
export function interactionValueLabel(param: string | null, value: string) {
  if (COMMON_LABELS[value]) return COMMON_LABELS[value];
  if (param === "currency" || param === "quote_currency")
    return trafficSectionLabel(value);
  return (param && VALUE_LABELS[param]?.[value]) ?? value;
}

/** Events of a period (`windows.<period>`), or the top-level 30-day payload of older files. */
export function interactionsForPeriod(
  file: InteractionsFile | null | undefined,
  period: OpenDataPeriod,
): InteractionEventSummary[] {
  return pickWindow<InteractionsWindow>(file, period)?.events ?? [];
}

/** Parameters GA4 rejected (to register as custom dimensions). */
export function unregisteredParams(
  file: InteractionsFile | null | undefined,
): string[] {
  return Object.entries(file?.dimensions ?? {})
    .filter(([, registered]) => !registered)
    .map(([param]) => param);
}
