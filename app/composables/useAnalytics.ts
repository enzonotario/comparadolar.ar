import type { AnalyticsCategory } from "~/lib/analytics-categories";

/** Sent when a caller omits `contentType`; callers should pass an explicit category. */
const FALLBACK_CONTENT_TYPE = "link";

/**
 * Outbound links are also tracked automatically by GA4 Enhanced Measurement (`click`), so
 * there is no manual outbound-link event: it would duplicate the automatic one.
 * `scripts/analytics-clicks.ts` deduplicates `click` against these events.
 */
export function useAnalytics() {
  const { gtag } = useGtag();

  function trackProviderClick(params: {
    providerName: string;
    providerUrl: string;
    section: string;
    /** Canonical category (`ANALYTICS_CATEGORY`), e.g. the currency of the page. */
    contentType?: AnalyticsCategory | (string & {});
    /**
     * Optional detail (e.g. the route currency `usd-ccl`). Sent as the `content_detail`
     * event parameter; GA4 keeps it but only reports it once registered as a custom
     * dimension.
     */
    contentDetail?: string;
  }) {
    gtag("event", "provider_click", {
      event_category: "outbound",
      provider_name: params.providerName,
      link_url: params.providerUrl,
      section: params.section,
      content_type: params.contentType || FALLBACK_CONTENT_TYPE,
      ...(params.contentDetail ? { content_detail: params.contentDetail } : {}),
    });
  }

  function trackSponsorClick(params: {
    sponsorName: string;
    sponsorUrl: string;
    bannerId: number;
  }) {
    gtag("event", "sponsor_click", {
      event_category: "advertising",
      sponsor_name: params.sponsorName,
      link_url: params.sponsorUrl,
      banner_id: params.bannerId,
    });
  }

  return {
    trackProviderClick,
    trackSponsorClick,
  };
}
