import { API_BASE_URL, SITE_CONFIG } from "./app/lib/types";
import { currenciesConfig } from "./app/lib/currencies-config";
import { getSitemapUrls } from "./app/lib/sitemap-config";

export default defineNuxtConfig({
  compatibilityDate: "2025-07-15",
  // Devtools only in local dev - avoids extra work in CF Pages builds.
  // https://nuxt.com/docs/api/nuxt-config#devtools
  devtools: { enabled: process.env.NODE_ENV !== "production" },
  // Skip shipping .map files on Cloudflare Pages (smaller artifact, less Nitro work).
  // https://nuxt.com/docs/api/nuxt-config#sourcemap
  // https://nitro.build/config#sourcemap
  sourcemap: { client: false, server: false },

  routeRules: {
    "/usdc/dolarapp": { redirect: "/usdc/arq" },
    "/usd/brubank": { redirect: "/usd/brubank-ultra" },
    "/terminal": { redirect: "/terminal/usd" },
    "/graficos": { redirect: "/graficos/usd" },
    "/usd-ccl": { redirect: "/usd" },
    "/terminal/usd-ccl": { redirect: "/terminal/usd" },
    "/graficos/usd-ccl": { redirect: "/graficos/usd" },
    // Short CDN/browser cache for HTML shells — data still refreshes via client fetch.
    "/": {
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
      },
    },
    "/usd": {
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
      },
    },
    "/usd/**": {
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
      },
    },
    "/usdt": {
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
      },
    },
    "/usdc": {
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
      },
    },
    "/btc": {
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
      },
    },
    "/eth": {
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
      },
    },
    "/terminal/**": {
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
      },
    },
    "/graficos/**": {
      headers: {
        "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600",
      },
    },
    // Allow install.apicommons.org (and others) to fetch the MCP manifest.
    "/mcp/server.json": {
      cors: true,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
        "Cache-Control": "public, max-age=300, s-maxage=300",
      },
    },
  },

  ssr: true,
  // Coolify/Docker sets NITRO_PRESET=bun. Cloudflare Pages keeps the default.
  nitro: {
    preset: process.env.NITRO_PRESET || "cloudflare-pages",
    compressPublicAssets: true,
    minify: true,
    sourceMap: false,
  },

  appDir: "app",

  modules: [
    "@nuxt/ui",
    "@nuxtjs/color-mode",
    "@pinia/nuxt",
    "@vueuse/nuxt",
    "@nuxt/image",
    "@nuxtjs/sitemap",
    "@nuxt/eslint",
    "nuxt-gtag",
    "nuxt-echarts",
    "nuxt-og-image",
  ],

  experimental: {
    payloadExtraction: false,
    // Reload immediately when a hashed chunk 404s after deploy (lazy components too).
    // https://nuxt.com/docs/guide/going-further/experimental-features#emitroutechunkerror
    emitRouteChunkError: "automatic-immediate",
  },

  vite: {
    build: {
      cssCodeSplit: true,
      cssMinify: true,
      minify: "esbuild",
      sourcemap: false,
    },
  },

  sitemap: {
    hostname: SITE_CONFIG.baseUrl,
    urls: getSitemapUrls,
    zeroRuntime: true,
  },

  ui: {
    global: true,
    icons: ["heroicons", "lucide"],
  },

  colorMode: {
    preference: "system",
    fallback: "light",
    hid: "nuxt-color-mode-script",
    globalName: "__NUXT_COLOR_MODE__",
    componentName: "ColorScheme",
    classPrefix: "",
    classSuffix: "",
    storageKey: "nuxt-color-mode",
  },

  css: ["@/assets/css/main.css"],

  image: {
    domains: [
      "v0.blob.com",
      "ik.imagekit.io",
      "images.compara.ar",
      "api.argentinadatos.com",
    ],
    format: ["avif", "webp"],
    quality: 80,
  },

  runtimeConfig: {
    public: {
      baseUrl: process.env.NUXT_PUBLIC_BASE_URL || SITE_CONFIG.baseUrl,
      /** API used for Web Push subscriptions (override for local backend dev). */
      pushApiBaseUrl: process.env.NUXT_PUBLIC_PUSH_API_BASE_URL || API_BASE_URL,
      siteUrl: SITE_CONFIG.baseUrl,
      siteName: SITE_CONFIG.name,
      siteDescription: currenciesConfig.usd.description,
      opinaUrl: process.env.NUXT_PUBLIC_OPINA_URL || 'https://opina.enzonotario.me',
      opinaKey: process.env.NUXT_PUBLIC_OPINA_KEY || 'pk_0iquuzgu7sf14tgw',
      /** CSAT survey for visit-gated prompt + footer (page-feedback slot is separate). */
      opinaCsatSurveyId:
        process.env.NUXT_PUBLIC_OPINA_CSAT_SURVEY_ID || 'srv_2iwfa3izwvg10z1j',
    },
  },

  app: {
    head: {
      htmlAttrs: {
        lang: "es-AR",
      },
      charset: "utf-8",
      viewport: "width=device-width, initial-scale=1",
      title: `${SITE_CONFIG.name} | Cotizaciones del dólar en tiempo real`,
      meta: [
        {
          name: "description",
          content: currenciesConfig.usd.description,
        },
        {
          name: "keywords",
          content: currenciesConfig.usd.keywords.join(", "),
        },
        { name: "author", content: SITE_CONFIG.name },
        // ... rest of meta tags

        { name: "format-detection", content: "telephone=no" },
        { name: "theme-color", content: "#10b981" },
        { name: "msapplication-TileColor", content: "#10b981" },
        { name: "mobile-web-app-capable", content: "yes" },
        { name: "apple-mobile-web-app-capable", content: "yes" },
        { name: "apple-mobile-web-app-title", content: SITE_CONFIG.name },
        {
          name: "apple-mobile-web-app-status-bar-style",
          content: "black-translucent",
        },
        { name: "robots", content: "index, follow" },
        { property: "og:type", content: "website" },
        { property: "og:site_name", content: "ComparaDólar" },
        { property: "og:locale", content: "es_AR" },
        {
          property: "og:image",
          content: "https://comparadolar.ar/assets/og-image.png",
        },
        { property: "og:image:width", content: "1200" },
        { property: "og:image:height", content: "630" },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:creator", content: "@enzonotario_" },
      ],
      noscript: [
        {
          children:
            '<div class="max-w-7xl mx-auto px-4 py-4 border-b border-zinc-200 dark:border-zinc-700"><p class="text-sm font-semibold text-zinc-700 dark:text-zinc-300 mb-2">Navegación:</p><nav class="flex flex-wrap gap-x-4 gap-y-1 text-sm"><a href="/">Inicio</a><a href="/graficos">Gráficos</a><a href="/terminal">Terminal</a><a href="/remesas">Remesas</a><a href="/sumarse">Sumarse</a></nav></div>',
        },
      ],
      link: [
        { rel: "manifest", href: "/manifest.webmanifest" },
        { rel: "icon", type: "image/png", href: "/assets/favicon.png" },
        {
          rel: "apple-touch-icon",
          sizes: "180x180",
          href: "/assets/icons/apple-touch-icon.png",
        },
        {
          rel: "preload",
          href: "/assets/favicon.png",
          as: "image",
          type: "image/png",
        },
        { rel: "preconnect", href: "https://api.argentinadatos.com" },
        { rel: "dns-prefetch", href: "https://api.argentinadatos.com" },
        { rel: "dns-prefetch", href: "https://dolarapi.com" },
        { rel: "preconnect", href: "https://wsrv.nl" },
        { rel: "dns-prefetch", href: "https://wsrv.nl" },
      ],
    },
  },

  gtag: {
    // Dev builds get the module's no-op mocks (`useGtag().initialize/gtag`), so the deferred
    // init plugin and every tracking call stay harmless locally. Preview deploys are
    // production builds: the analytics generator filters them out by hostname.
    enabled: process.env.NODE_ENV === "production",
    id: "G-YY8KZ56EWT",
    initMode: "manual",
    loadingStrategy: "defer",
  },

  echarts: {
    charts: ["LineChart", "BarChart", "ScatterChart"],
    components: [
      "DatasetComponent",
      "GridComponent",
      "TooltipComponent",
      "LegendComponent",
      "DataZoomComponent",
    ],
  },
});
