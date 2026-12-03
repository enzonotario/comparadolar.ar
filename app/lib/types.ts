import type { TradingHours } from "~/lib/trading-hours";

export type { TradingHours };

export type UsdProviderType = "Oficial" | "MEP" | "Cripto" | "CCL";
export type UsdFilterCategory = UsdProviderType;

export interface ExchangeRate {
  slug: string;
  name: string;
  bid: number | null;
  ask: number | null;
  logo?: string;
  logoUrl?: string;
  is24x7?: boolean;
  url?: string;
  prettyName?: string;
  pct_variation?: number | null;
  slowChange?: boolean;
  isBank?: boolean;
  usdType?: UsdProviderType;
  conditions?: string | null;
  /** Horario comercial USD; null si 24/7. */
  hours?: TradingHours;
  /** Última respuesta válida del fetcher (ISO). */
  lastSeenAt?: string | null;
  /** true si lastSeenAt tiene más de 12h — oculto en listados. */
  stale?: boolean;
  /** Solo mockups/demos de anuncio sponsored */
  sponsoredBanner?: boolean;
}

export interface CryptoRate {
  ask: number;
  totalAsk: number;
  bid: number;
  totalBid: number;
  time: number;
  logo: string;
  prettyName: string;
  url: string;
  slug: string;
}

export interface CryptoRatesResponse {
  [exchangeName: string]: CryptoRate;
}

export interface NormalizedCryptoRate {
  name: string;
  bid: number;
  ask: number;
  logo: string;
  logoUrl: string;
  is24x7: boolean;
  prettyName: string;
  url: string;
  slug: string;
  lastSeenAt?: string | null;
  stale?: boolean;
}

export interface ProviderInfo {
  slug: string;
  name: string;
  logoUrl: string;
  is24x7: boolean;
  url: string;
  prettyName: string;
  isBank: boolean;
  usdType?: UsdProviderType;
  hours?: TradingHours;
}

export type CryptoType = "usdc" | "usdt" | "btc" | "eth";

export type CurrencyType = "usd" | "usdc" | "usdt" | "btc" | "eth" | "usd-ccl";

export const API_BASE_URL = "https://api.comparadolar.ar";

export const API_ENDPOINTS = {
  usd: `${API_BASE_URL}/usd`,
  usdc: `${API_BASE_URL}/usdc`,
  usdt: `${API_BASE_URL}/usdt`,
  btc: `${API_BASE_URL}/btc`,
  eth: `${API_BASE_URL}/eth`,
} as const;

/** Short-window trends for list sparklines (7d hourly). Separate from 90d history. */
export type TrendSeries = {
  bid: number[];
  ask: number[];
};

export type TrendsPayload = {
  range: "7d";
  bucket: "1h";
  providers: Record<string, TrendSeries>;
};

export function getTrendsEndpoint(currency: string): string {
  const key = currency === "usd-ccl" ? "usd" : currency;
  return `${API_BASE_URL}/${key}/trends`;
}

export type WeeklyRankingSeriesItem = {
  slug: string;
  name: string;
  ranks: Array<number | null>;
  prices: Array<number | null>;
};

export type WeeklyRankingsPayload = {
  range: "7d";
  bucket: "1d";
  topN: number;
  labels: string[];
  buy: { series: WeeklyRankingSeriesItem[] };
  sell: { series: WeeklyRankingSeriesItem[] };
  /** Ranking recalculado solo entre proveedores 24/7. */
  buy24x7?: { series: WeeklyRankingSeriesItem[] };
  sell24x7?: { series: WeeklyRankingSeriesItem[] };
};

export function getWeeklyRankingsEndpoint(currency: string): string {
  const key = currency === "usd-ccl" ? "usd" : currency;
  return `${API_BASE_URL}/${key}/rankings/weekly`;
}

export const ASSET_CONFIG = {
  defaultOgImage: "https://i.imgur.com/MSynIzj.png",
  ogImageWidth: 1200,
  ogImageHeight: 630,
};

export const SITE_CONFIG = {
  baseUrl: "https://comparadolar.ar",
  name: "ComparaDólar",
  domain: "comparadolar.ar",
};
