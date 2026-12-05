# comparadolar

CLI oficial para la API pública de [ComparaDólar](https://comparadolar.ar).

## Cotizaciones

```bash
npx comparadolar usd
npx comparadolar dolar
npx comparadolar usdt
npx comparadolar btc
```

## Conversor

```bash
npx comparadolar convertir 100 usd
npx comparadolar convert 50 usdt
npx comparadolar 100 usd
npx comparadolar convertir 100000 ars --a usd
npx comparadolar convertir 100 usd --casa balanz
```

## Otros

```bash
npx comparadolar salud    # o: health, estado
npx comparadolar openapi
npx comparadolar ayuda
```

Flags: `--json`, `--casa <slug>`, `--a <moneda>`.

API: `https://api.comparadolar.ar` · OpenAPI: `https://api.comparadolar.ar/openapi.json`
