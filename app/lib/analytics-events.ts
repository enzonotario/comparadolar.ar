/**
 * Interaction events sent to GA4 besides outbound clicks (`useAnalytics`), and the parameters
 * they carry. Every parameter is a bucketed value from a closed list or a catalog slug: never
 * free text, search queries or anything personal.
 *
 * GA4 keeps event parameters but only reports them once they are registered as event-scoped
 * custom dimensions (`EVENT_PARAMS`). Until then the public generator
 * (`scripts/generate-analytics-api.ts`) only publishes event counts.
 */
import type { CurrencyType } from "./types";

export const INTERACTION_EVENTS = {
  pwaInstall: "pwa_install",
  notificationSubscribe: "notification_subscribe",
  notificationUnsubscribe: "notification_unsubscribe",
  notificationTest: "notification_test",
  sectionSelect: "section_select",
  currencySelect: "currency_select",
  searchSelect: "search_select",
} as const;

export type InteractionEvent =
  (typeof INTERACTION_EVENTS)[keyof typeof INTERACTION_EVENTS];

export const INTERACTION_EVENT_NAMES: readonly InteractionEvent[] =
  Object.values(INTERACTION_EVENTS);

/** Parameter names to register as custom dimensions in GA4 (Admin > Custom definitions). */
export const EVENT_PARAMS = {
  outcome: "outcome",
  placement: "placement",
  // `currency` is reserved by GA4 (ecommerce) and cannot be registered as a custom dimension.
  currency: "quote_currency",
  section: "section",
  resultType: "result_type",
  resultId: "result_id",
} as const;

/** Value sent when a parameter is outside its closed list. */
export const OTHER_VALUE = "other";

export const PWA_INSTALL_OUTCOMES = ["accepted", "dismissed"] as const;
export type PwaInstallOutcome = (typeof PWA_INSTALL_OUTCOMES)[number];

export const PWA_INSTALL_PLACEMENTS = ["footer", "notifications-menu"] as const;
export type PwaInstallPlacement = (typeof PWA_INSTALL_PLACEMENTS)[number];

export const NOTIFICATION_TEST_OUTCOMES = ["sent", "failed"] as const;
export type NotificationTestOutcome =
  (typeof NOTIFICATION_TEST_OUTCOMES)[number];

export const TRACKED_CURRENCIES = [
  "usd",
  "usd-ccl",
  "usdc",
  "usdt",
  "btc",
  "eth",
] as const satisfies readonly CurrencyType[];

/** Top-level tabs of `SectionSelector` (`useNavigationItems` values). */
export const TRACKED_SECTIONS = [
  "compare",
  "terminal",
  "charts",
  "remesas",
] as const;
export type TrackedSection = (typeof TRACKED_SECTIONS)[number];

export const SEARCH_RESULT_TYPES = ["provider", "page", "compare"] as const;
export type SearchResultType = (typeof SEARCH_RESULT_TYPES)[number];

type EventParams = Record<string, string>;

/** `value` when it belongs to `allowed`, otherwise `other`. */
export function bucket<T extends string>(
  value: unknown,
  allowed: readonly T[],
): T | typeof OTHER_VALUE {
  return typeof value === "string" &&
    (allowed as readonly string[]).includes(value)
    ? (value as T)
    : OTHER_VALUE;
}

export function pwaInstallParams(
  outcome: PwaInstallOutcome,
  placement: PwaInstallPlacement,
): EventParams {
  return {
    [EVENT_PARAMS.outcome]: bucket(outcome, PWA_INSTALL_OUTCOMES),
    [EVENT_PARAMS.placement]: bucket(placement, PWA_INSTALL_PLACEMENTS),
  };
}

/**
 * One parameter set per currency (one event each), so the subscribe/unsubscribe counts can be
 * broken down by currency. Duplicates are dropped.
 */
export function notificationParams(
  currencies: Iterable<string>,
): EventParams[] {
  const unique = new Set(
    [...currencies].map((currency) => bucket(currency, TRACKED_CURRENCIES)),
  );
  return [...unique].map((currency) => ({
    [EVENT_PARAMS.currency]: currency,
  }));
}

export function notificationTestParams(
  outcome: NotificationTestOutcome,
): EventParams {
  return {
    [EVENT_PARAMS.outcome]: bucket(outcome, NOTIFICATION_TEST_OUTCOMES),
  };
}

export function sectionSelectParams(section: string): EventParams {
  return { [EVENT_PARAMS.section]: bucket(section, TRACKED_SECTIONS) };
}

export function currencySelectParams(currency: string): EventParams {
  return { [EVENT_PARAMS.currency]: bucket(currency, TRACKED_CURRENCIES) };
}

/** Catalog ids are lowercase slugs; anything else (or too long) is not sent. */
const RESULT_ID = /^[a-z0-9][a-z0-9-]{0,79}$/;

export function searchSelectParams(
  resultType: SearchResultType,
  resultId: string,
): EventParams {
  const id = resultId.trim().toLowerCase();
  return {
    [EVENT_PARAMS.resultType]: bucket(resultType, SEARCH_RESULT_TYPES),
    [EVENT_PARAMS.resultId]: RESULT_ID.test(id) ? id : OTHER_VALUE,
  };
}
