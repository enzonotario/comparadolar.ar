import { API_BASE_URL } from "./types";
import { currencies } from "./currencies-config";
import { toApiCurrency } from "./market-constants";

export async function getSitemapUrls() {
  const urls: any[] = [];

  // Rutas estáticas base
  urls.push({
    loc: "/",
    changefreq: "daily",
    priority: 1.0,
  });
  urls.push({
    loc: "/graficos",
    changefreq: "daily",
    priority: 0.8,
  });
  urls.push({
    loc: "/terminal",
    changefreq: "daily",
    priority: 0.8,
  });
  urls.push({
    loc: "/remesas",
    changefreq: "daily",
    priority: 0.8,
  });
  urls.push({
    loc: "/sumarse",
    changefreq: "monthly",
    priority: 0.5,
  });
  urls.push({
    loc: "/mcp",
    changefreq: "monthly",
    priority: 0.7,
  });
  urls.push({
    loc: "/datos-abiertos",
    changefreq: "daily",
    priority: 0.5,
  });
  urls.push({
    loc: "/about",
    changefreq: "monthly",
    priority: 0.6,
  });
  urls.push({
    loc: "/contact",
    changefreq: "monthly",
    priority: 0.6,
  });
  urls.push({
    loc: "/privacy",
    changefreq: "monthly",
    priority: 0.5,
  });
  urls.push({
    loc: "/uso",
    changefreq: "monthly",
    priority: 0.5,
  });

  for (const currency of currencies) {
    // Rutas de índice de moneda
    if (currency.route !== "/") {
      urls.push({
        loc: currency.route,
        changefreq: "daily",
        priority: 0.9,
      });
    }

    // Páginas de herramientas por moneda
    urls.push({
      loc: `/graficos/${currency.value}`,
      changefreq: "daily",
      priority: 0.7,
    });
    urls.push({
      loc: `/terminal/${currency.value}`,
      changefreq: "daily",
      priority: 0.7,
    });

    try {
      // Fetch de proveedores en tiempo de build
      const apiCurrency = toApiCurrency(currency.value);
      const response = await fetch(`${API_BASE_URL}/${apiCurrency}`);
      const data = (await response.json()) as any[];

      if (Array.isArray(data)) {
        for (const provider of data) {
          if (!provider.slug) continue;

          urls.push({
            loc: `/${currency.value}/${provider.slug}`,
            changefreq: "daily",
            priority: 0.6,
          });
        }
      }
    } catch (e) {
      console.error(`Error sitemap para ${currency.value}:`, e);
    }
  }

  return urls;
}
