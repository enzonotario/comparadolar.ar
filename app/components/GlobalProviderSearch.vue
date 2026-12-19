<script setup lang="ts">
import type { CurrencyType } from "~/lib/types";
import { validCurrencies, currenciesConfig } from "~/lib/currencies-config";
import { toApiCurrency } from "~/lib/market-constants";
import {
  ensureProvidersCatalogsLoaded,
  filterProvidersCatalogForCurrency,
  getProviderEntityPath,
  useProvidersCatalogRegistry,
} from "~/composables/useProvidersCatalog";
import { getResizedImageUrl, isSvgImageUrl } from "~/lib/image-url";
import type { SearchResultType } from "~/lib/analytics-events";

const route = useRoute();
const { trackSearchSelect } = useAnalytics();

/** Records the picked result (catalog id and type only, never the typed query). */
function trackResult(resultType: SearchResultType, resultId: string) {
  return () => trackSearchSelect({ resultType, resultId });
}

const showPalette = computed(() => route.path !== "/sumarse");

const catalogs = useProvidersCatalogRegistry();

/** Tokens extra para Fuse (marca anterior, etc.). Clave = slug en minúsculas. */
const PROVIDER_SEARCH_ALIASES: Record<string, string> = {
  arq: "DolarApp",
  nexo: "Buenbit",
  "fiwind-cripto": "fiwind",
  "fiwind-mep": "fiwind",
  "uala-mep": "uala",
  "brubank-ultra": "brubank",
  letsbit: "Letsbit LB Finanzas",
  lbfinanzas: "LB Finanzas Letsbit",
  "banco-columbia": "Columbia",
  "banco-santa-cruz": "BSC Santa Cruz",
  vitawallet: "Vita",
  exa: "Exactly",
};

/** Páginas estáticas del sitio (mapa del sitio / navegación adicional). */
const SITE_PAGES = [
  {
    id: "inicio",
    label: "Inicio",
    description: "home / usd / dolar / comparar cotizaciones",
    to: "/",
    icon: "i-heroicons-home",
  },
  {
    id: "graficos",
    label: "Gráficos",
    description: "charts / histórico / usd usdc usdt btc eth",
    to: "/graficos",
    icon: "i-heroicons-chart-bar",
  },
  {
    id: "terminal",
    label: "Terminal",
    description: "vista densa / tabla / usd usdc usdt btc eth",
    to: "/terminal",
    icon: "i-heroicons-computer-desktop",
  },
  {
    id: "remesas",
    label: "Remesas",
    description: "cobrar del exterior / envíos",
    to: "/remesas",
    icon: "i-heroicons-banknotes",
  },
  {
    id: "sumarse",
    label: "Sumarse",
    description: "integrar / API / listado gratuito",
    to: "/sumarse",
    icon: "i-heroicons-plus-circle",
  },
  {
    id: "datos-abiertos",
    label: "Datos abiertos",
    description: "estadísticas / visitas / clics / analytics / transparencia",
    to: "/datos-abiertos",
    icon: "i-lucide-chart-pie",
  },
  {
    id: "mcp",
    label: "MCP / IA",
    description:
      "mcp / ia / llm / ai / model context protocol / cursor / claude / vs code / windsurf / agentes",
    to: "/mcp",
    icon: "i-lucide-bot",
  },
  {
    id: "api-docs",
    label: "API Docs",
    description: "api / openapi / documentación / developers",
    // VitePress estático: no es ruta Nuxt; abrir fuera del SPA.
    to: "https://comparadolar.ar/docs/",
    target: "_blank",
    external: true,
    icon: "i-heroicons-book-open",
  },
] as const;

/** Landing de comparación por moneda (aparecen al buscar el ticker). */
const CURRENCY_COMPARE_PAGES = validCurrencies.map((currency) => {
  const cfg = currenciesConfig[currency];
  return {
    id: `compare-${currency}`,
    label: `Comparar ${cfg.fullName}`,
    suffix: cfg.label,
    description: [
      cfg.label,
      cfg.fullName,
      currency,
      ...cfg.keywords,
      "comparar",
      "cotizaciones",
      "página",
    ].join(" / "),
    to: cfg.route,
    icon: cfg.icon,
  };
});

const open = ref(false);
const bootstrapping = ref(false);

/** Opina CSAT mounts at z-index ~max with aria-modal and covers the search palette. */
function dismissOpinaOverlay() {
  (window as Window & { Opina?: { hide?: () => void } }).Opina?.hide?.();
}

watch(open, async (isOpen) => {
  if (!isOpen) return;
  dismissOpinaOverlay();
  bootstrapping.value = true;
  try {
    await ensureProvidersCatalogsLoaded(catalogs);
  } finally {
    bootstrapping.value = false;
  }
});

const paletteGroups = computed(() => {
  type Item = {
    id: string;
    label: string;
    suffix?: string;
    description: string;
    to: string;
    target?: string;
    external?: boolean;
    icon?: string;
    avatar?: { src: string };
    onSelect?: () => void;
  };

  const groups: { id: string; label: string; items: Item[] }[] = [
    {
      id: "compare",
      label: "Comparar",
      items: CURRENCY_COMPARE_PAGES.map((page) => ({
        id: `page-${page.id}`,
        label: page.label,
        suffix: page.suffix,
        description: page.description,
        to: page.to,
        icon: page.icon,
        onSelect: trackResult("compare", page.id),
      })),
    },
    {
      id: "pages",
      label: "Páginas",
      items: SITE_PAGES.map((page) => ({
        id: `page-${page.id}`,
        label: page.label,
        suffix: "Página",
        description: page.description,
        to: page.to,
        icon: page.icon,
        onSelect: trackResult("page", page.id),
        ...("target" in page ? { target: page.target } : {}),
        ...("external" in page ? { external: page.external } : {}),
      })),
    },
  ];

  for (const currency of validCurrencies) {
    const c = currency as CurrencyType;
    const api = toApiCurrency(c);
    const raw = catalogs[api].data.value;
    if (!raw?.length) continue;

    const filtered = filterProvidersCatalogForCurrency(raw, c);
    if (!filtered.length) continue;

    const cfg = currenciesConfig[c];

    groups.push({
      id: `providers-${c}`,
      label: `${cfg.fullName} (${cfg.label})`,
      items: filtered.map((p) => {
        const slugKey = (p.slug || "").toLowerCase();
        const alias = PROVIDER_SEARCH_ALIASES[slugKey];
        return {
          id: `${c}-${p.slug}`,
          label: p.prettyName || p.name,
          suffix: cfg.label,
          description: [p.slug, alias].filter(Boolean).join(" / "),
          to: getProviderEntityPath(c, p.slug),
          onSelect: trackResult("provider", `${c}-${p.slug}`),
          // SVG via IPX 500 (css-tree); wsrv rasterizes them so UAvatar/NuxtImg works.
          avatar: p.logoUrl
            ? {
                src: isSvgImageUrl(p.logoUrl)
                  ? getResizedImageUrl(p.logoUrl, 32)
                  : p.logoUrl,
              }
            : undefined,
        };
      }),
    });
  }

  return groups;
});

const providerItemCount = computed(() =>
  paletteGroups.value.reduce((n, g) => n + g.items.length, 0),
);
</script>

<template>
  <UDashboardSearch
    v-if="showPalette"
    v-model:open="open"
    title="Buscar"
    description="Proveedores y páginas de ComparaDólar"
    :groups="paletteGroups"
    :loading="bootstrapping"
    :fuse="{
      fuseOptions: {
        keys: ['label', 'suffix', 'description'],
        threshold: 0.22,
        ignoreLocation: true,
      },
      resultLimit: 128,
    }"
    :color-mode="false"
    placeholder="Buscar proveedor o página…"
    :virtualize="providerItemCount > 48"
    :ui="{
      modal: 'z-[2147483647]',
    }"
  />
</template>
