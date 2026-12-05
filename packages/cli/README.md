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

## Modo terminal (OpenTUI)

Tabla live estilo web: compra/venta, ordenar, refresh cada 5 minutos.

```bash
npx comparadolar tui
npx comparadolar terminal usdt
npx comparadolar live dolar
```

Requiere [Bun](https://bun.sh) ≥ 1.3.14 (OpenTUI).

Teclas: `←/→` moneda · `Tab`/`m` modo comprar/vender · `c`/`v`/`s`/`n` orden · `r` refresh · `q` salir.

## Otros

```bash
npx comparadolar salud
npx comparadolar openapi
npx comparadolar ayuda
```

Flags: `--json`, `--casa <slug>`, `--a <moneda>`.

API: `https://api.comparadolar.ar`
