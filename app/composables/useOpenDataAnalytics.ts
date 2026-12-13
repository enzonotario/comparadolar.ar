import {
  openDataEndpointPath,
  type AnalyticsSummary,
  type CategoryTotal,
  type DailyCategoryRow,
  type DailyTrendRow,
  type EventTypeStats,
  type ProviderComparisonRow,
  type ProviderTotal,
  type ProviderTrendRow,
  type TopProvider,
  type TopProvidersByCategory,
} from "~/lib/open-data-analytics";
import {
  buildProviderLogos,
  type ProviderLogos,
  type ProvidersFile,
} from "~/lib/open-data-icons";
import type { InteractionsFile } from "~/lib/open-data-interactions";
import type { AlertsApiFile } from "~/lib/open-data-alerts";
import type {
  TrafficBreakdown,
  TrafficDailyRow,
  TrafficGeo,
  TrafficHours,
  TrafficLandingPages,
  TrafficMonthlyRow,
  TrafficPages,
  TrafficSections,
  TrafficSummary,
  Windowed,
} from "~/lib/open-data-traffic";
import {
  DEFAULT_OPEN_DATA_PERIOD,
  parseOpenDataPeriod,
  type ClicksByWindow,
  type OpenDataPeriod,
} from "~/lib/open-data-periods";

export interface OpenDataAnalytics {
  summary: AnalyticsSummary;
  dailyTrend: DailyTrendRow[];
  dailyTrendByCategory: DailyCategoryRow[];
  clicksByCategory: CategoryTotal[];
  clicksByProvider: ProviderTotal[];
  eventTypeStats: EventTypeStats | null;
  providerComparison: ProviderComparisonRow[];
  topProviders: TopProvider[];
  topProvidersByCategory: TopProvidersByCategory;
  byWindow: ClicksByWindow | null;
  /** Provider name → logo, from `providers.json`. */
  logos: ProviderLogos;
}

function fetchAnalyticsFile<T>(file: string) {
  return $fetch<T>(openDataEndpointPath(file));
}

/**
 * Missing files (before the first run of the daily sync) resolve to `null`, so the page shows
 * an empty state instead of an error.
 */
async function fetchOptionalFile<T>(
  file: string,
  isValid: (value: unknown) => boolean,
) {
  try {
    const value = await fetchAnalyticsFile<unknown>(file);
    return isValid(value) ? (value as T) : null;
  } catch {
    return null;
  }
}

const isObject = (value: unknown) =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isArray = (value: unknown) => Array.isArray(value);

/**
 * Fetches the static analytics files on the client, so a prerendered page never ships stale
 * numbers: they are refreshed daily, independently of deploys. `provider-trend.json` is
 * excluded and loaded on demand. Resolves to `null` until the generator has published data.
 */
export function useOpenDataAnalytics() {
  const { data, status, error, refresh } = useAsyncData(
    "open-data-analytics",
    async (): Promise<OpenDataAnalytics | null> => {
      const [
        summary,
        dailyTrend,
        dailyTrendByCategory,
        clicksByCategory,
        clicksByProvider,
        eventTypeStats,
        providerComparison,
        topProviders,
        topProvidersByCategory,
        byWindow,
        providers,
      ] = await Promise.all([
        fetchOptionalFile<AnalyticsSummary>("summary.json", isObject),
        fetchOptionalFile<DailyTrendRow[]>("daily-trend.json", isArray),
        fetchOptionalFile<DailyCategoryRow[]>(
          "daily-trend-by-category.json",
          isArray,
        ),
        fetchOptionalFile<CategoryTotal[]>("clicks-by-category.json", isArray),
        fetchOptionalFile<ProviderTotal[]>("clicks-by-provider.json", isArray),
        fetchOptionalFile<EventTypeStats>("event-type-stats.json", isObject),
        fetchOptionalFile<ProviderComparisonRow[]>(
          "provider-comparison.json",
          isArray,
        ),
        fetchOptionalFile<TopProvider[]>("top-providers.json", isArray),
        fetchOptionalFile<TopProvidersByCategory>(
          "top-providers-by-category.json",
          isObject,
        ),
        fetchOptionalFile<ClicksByWindow>("clicks-by-window.json", isObject),
        fetchOptionalFile<ProvidersFile>("providers.json", isObject),
      ]);
      if (!summary) return null;
      return {
        summary,
        dailyTrend: dailyTrend ?? [],
        dailyTrendByCategory: dailyTrendByCategory ?? [],
        clicksByCategory: clicksByCategory ?? [],
        clicksByProvider: clicksByProvider ?? [],
        eventTypeStats,
        providerComparison: providerComparison ?? [],
        topProviders: topProviders ?? [],
        topProvidersByCategory: topProvidersByCategory ?? {},
        byWindow,
        logos: buildProviderLogos(providers),
      };
    },
    { server: false, lazy: true },
  );

  const loading = computed(
    () => status.value === "idle" || status.value === "pending",
  );

  return { data, loading, error, refresh };
}

/** On-demand loader for the heavy per-provider daily series. */
export function useOpenDataProviderTrend() {
  const rows = shallowRef<ProviderTrendRow[] | null>(null);
  const loading = ref(false);
  const error = ref<unknown>(null);

  async function load() {
    if (rows.value || loading.value) return;
    loading.value = true;
    error.value = null;
    try {
      rows.value = await fetchAnalyticsFile<ProviderTrendRow[]>(
        "provider-trend.json",
      );
    } catch (err) {
      error.value = err;
    } finally {
      loading.value = false;
    }
  }

  return { rows, loading, error, load };
}

export interface OpenDataTraffic {
  summary: TrafficSummary | null;
  daily: TrafficDailyRow[] | null;
  monthly: TrafficMonthlyRow[] | null;
  sections: Windowed<TrafficSections> | null;
  pages: Windowed<TrafficPages> | null;
  devices: Windowed<TrafficBreakdown> | null;
  channels: Windowed<TrafficBreakdown> | null;
  geo: Windowed<TrafficGeo> | null;
  newReturning: Windowed<TrafficBreakdown> | null;
  landingPages: Windowed<TrafficLandingPages> | null;
  hours: Windowed<TrafficHours> | null;
  os: Windowed<TrafficBreakdown> | null;
}

/**
 * Site traffic files, fetched on the client like the click data. Each file is optional;
 * `hasData` is false until the daily sync has published them.
 */
export function useOpenDataTraffic() {
  const { data, status } = useAsyncData(
    "open-data-traffic",
    async (): Promise<OpenDataTraffic> => {
      const [
        summary,
        daily,
        monthly,
        sections,
        pages,
        devices,
        channels,
        geo,
        newReturning,
        landingPages,
        hours,
        os,
      ] = await Promise.all([
        fetchOptionalFile<TrafficSummary>("traffic-summary.json", isObject),
        fetchOptionalFile<TrafficDailyRow[]>("traffic-daily.json", isArray),
        fetchOptionalFile<TrafficMonthlyRow[]>("traffic-monthly.json", isArray),
        fetchOptionalFile<TrafficSections>("traffic-sections.json", isObject),
        fetchOptionalFile<TrafficPages>("traffic-pages.json", isObject),
        fetchOptionalFile<TrafficBreakdown>("traffic-devices.json", isObject),
        fetchOptionalFile<TrafficBreakdown>("traffic-channels.json", isObject),
        fetchOptionalFile<TrafficGeo>("traffic-geo.json", isObject),
        fetchOptionalFile<TrafficBreakdown>(
          "traffic-new-returning.json",
          isObject,
        ),
        fetchOptionalFile<TrafficLandingPages>(
          "traffic-landing-pages.json",
          isObject,
        ),
        fetchOptionalFile<TrafficHours>("traffic-hours.json", isObject),
        fetchOptionalFile<TrafficBreakdown>("traffic-os.json", isObject),
      ]);
      return {
        summary,
        daily,
        monthly,
        sections,
        pages,
        devices,
        channels,
        geo,
        newReturning,
        landingPages,
        hours,
        os,
      };
    },
    { server: false, lazy: true },
  );

  const loading = computed(
    () => status.value === "idle" || status.value === "pending",
  );
  const hasData = computed(() =>
    Boolean(
      data.value && Object.values(data.value).some((value) => value !== null),
    ),
  );

  return { data, loading, hasData };
}

/** `interactions.json`, fetched on the client; `null` until the daily sync publishes it. */
export function useOpenDataInteractions() {
  const { data, status } = useAsyncData(
    "open-data-interactions",
    () => fetchOptionalFile<InteractionsFile>("interactions.json", isObject),
    { server: false, lazy: true },
  );
  const loading = computed(
    () => status.value === "idle" || status.value === "pending",
  );
  return { data, loading };
}

/** Push alerts and CLI/MCP API usage (`alerts-api.json`); null before its first publication. */
export function useOpenDataAlertsApi() {
  const { data, status } = useAsyncData(
    "open-data-alerts-api",
    () => fetchOptionalFile<AlertsApiFile>("alerts-api.json", isObject),
    { server: false, lazy: true },
  );
  const loading = computed(
    () => status.value === "idle" || status.value === "pending",
  );
  return { data, loading };
}

/**
 * Selected period of the dashboard, kept in the URL query (`?periodo=90d`) so links are
 * shareable. The default period is left out of the URL.
 */
export function useOpenDataPeriodQuery(key: string) {
  const route = useRoute();
  const router = useRouter();
  return computed<OpenDataPeriod>({
    get: () => parseOpenDataPeriod(route.query[key]),
    set: (value) => {
      void router.replace({
        query: {
          ...route.query,
          [key]: value === DEFAULT_OPEN_DATA_PERIOD ? undefined : value,
        },
      });
    },
  });
}
