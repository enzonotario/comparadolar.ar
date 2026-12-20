/**
 * Helpers for schema.org JSON-LD in Nuxt head.
 * Prefer `innerHTML` over legacy `children` — modern Unhead treats unknown
 * keys as HTML attributes, which breaks JSON-LD parsers.
 */

export function jsonLdScript(data: object) {
  return {
    type: "application/ld+json" as const,
    innerHTML: JSON.stringify(data).replace(/</g, "\\u003c"),
  };
}

export const sitePublisher = {
  "@type": "Organization",
  name: "ComparaDólar",
  url: "https://comparadolar.ar",
  logo: "https://ik.imagekit.io/ferminrp/Meta%20Images/comparadolar-logo.png",
} as const;

export const siteCreator = {
  "@type": "Organization",
  name: "ComparaDólar",
  url: "https://comparadolar.ar",
  logo: "https://ik.imagekit.io/ferminrp/Meta%20Images/comparadolar-logo.png",
  email: "hi@enzonotario.me",
} as const;

export const OPEN_DATA_LICENSE_URL = "https://comparadolar.ar/uso";
export const OPEN_DATA_PAGE_URL = "https://comparadolar.ar/datos-abiertos";
export const OPEN_DATA_DESCRIPTION =
  "Estadísticas públicas de ComparaDólar: visitas al sitio y clics hacia bancos, exchanges, billeteras y plataformas de remesas, por día, sección y proveedor. Se actualizan todos los días.";

type OpenDataEndpointRef = {
  title: string;
  file: string;
};

export function openDataDatasetJsonLd(
  endpoints: readonly OpenDataEndpointRef[],
  endpointUrl: (file: string) => string,
) {
  return {
    "@context": "https://schema.org",
    "@type": "Dataset",
    name: "Estadísticas públicas de ComparaDólar: visitas y clics salientes",
    alternateName: ["Datos abiertos de ComparaDólar", "comparadolar-open-data"],
    description: OPEN_DATA_DESCRIPTION,
    url: OPEN_DATA_PAGE_URL,
    identifier: OPEN_DATA_PAGE_URL,
    isAccessibleForFree: true,
    inLanguage: "es-AR",
    license: OPEN_DATA_LICENSE_URL,
    creator: siteCreator,
    publisher: sitePublisher,
    keywords: [
      "datos abiertos",
      "analytics",
      "clics salientes",
      "visitas",
      "dólar",
      "bancos",
      "exchanges",
      "Argentina",
    ],
    spatialCoverage: {
      "@type": "Place",
      name: "Argentina",
    },
    variableMeasured: [
      "visitas",
      "sesiones",
      "páginas vistas",
      "clics salientes",
      "proveedores",
    ],
    distribution: endpoints.map((endpoint) => ({
      "@type": "DataDownload",
      name: endpoint.title,
      encodingFormat: "application/json",
      contentUrl: endpointUrl(endpoint.file),
    })),
  };
}

export function quotesDatasetJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Dataset",
    name: "Cotizaciones de dólar y criptomonedas de ComparaDólar",
    alternateName: ["API pública de ComparaDólar", "comparadolar-quotes"],
    description:
      "Cotizaciones de compra y venta de dólar y criptomonedas en Argentina, reunidas por ComparaDólar a partir de bancos, casas de cambio, billeteras y exchanges. JSON público, sin autenticación.",
    url: "https://comparadolar.ar/",
    identifier: "https://api.comparadolar.ar",
    isAccessibleForFree: true,
    inLanguage: "es-AR",
    license: OPEN_DATA_LICENSE_URL,
    creator: siteCreator,
    publisher: sitePublisher,
    keywords: [
      "dólar",
      "cotizaciones",
      "criptomonedas",
      "USDC",
      "USDT",
      "Argentina",
    ],
    spatialCoverage: {
      "@type": "Place",
      name: "Argentina",
    },
    variableMeasured: ["precio de compra", "precio de venta", "spread"],
    distribution: [
      {
        "@type": "DataDownload",
        name: "Cotizaciones en USD",
        encodingFormat: "application/json",
        contentUrl: "https://api.comparadolar.ar/usd",
      },
      {
        "@type": "DataDownload",
        name: "OpenAPI",
        encodingFormat: "application/json",
        contentUrl: "https://comparadolar.ar/openapi.json",
      },
    ],
  };
}
