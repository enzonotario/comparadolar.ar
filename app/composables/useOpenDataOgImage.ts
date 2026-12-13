import {
  openDataEndpointPath,
  openDataEndpointUrl,
  OPEN_DATA_SITE_URL,
} from "~/lib/open-data-analytics";
import { buildOpenDataOgProps } from "~/lib/open-data-og";
import type { ProvidersFile } from "~/lib/open-data-icons";
import type { ClicksByWindow } from "~/lib/open-data-periods";
import type { TrafficSummary } from "~/lib/open-data-traffic";
import { defineOgImageWithContext } from "~/utils/reactive-og-image";

const OG_TITLE = "Datos Abiertos";

/**
 * Static files are served by Nitro on Node/Bun, but not by the Cloudflare Pages worker, so a
 * failed internal fetch retries against the public site. Missing files resolve to `null`.
 */
async function fetchAnalyticsForOg<T>(file: string): Promise<T | null> {
  for (const url of [openDataEndpointPath(file), openDataEndpointUrl(file)]) {
    try {
      return await $fetch<T>(url, { timeout: 4000 });
    } catch {
      // Try the next source.
    }
  }
  return null;
}

/**
 * Dynamic OG image for `/datos-abiertos`: last-30-days KPIs and top providers, read on the
 * server from the daily analytics files. Falls back to the branded card without data.
 */
export async function useOpenDataOgImage() {
  const nuxtApp = useNuxtApp();

  const { data } = await useAsyncData("open-data-og", async () => {
    const [traffic, clicks, providers] = await Promise.all([
      fetchAnalyticsForOg<TrafficSummary>("traffic-summary.json"),
      fetchAnalyticsForOg<ClicksByWindow>("clicks-by-window.json"),
      fetchAnalyticsForOg<ProvidersFile>("providers.json"),
    ]);
    // Only the small, shaped props travel in the payload.
    return buildOpenDataOgProps({
      traffic,
      clicks,
      providers,
      siteUrl: OPEN_DATA_SITE_URL,
    });
  });

  const props = data.value;
  if (props) {
    defineOgImageWithContext(nuxtApp, "DatosAbiertos.takumi", {
      title: OG_TITLE,
      ...props,
    });
  } else {
    defineOgImageWithContext(nuxtApp, "Brand", { title: OG_TITLE });
  }
}
