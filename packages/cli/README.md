# comparadolar

CLI oficial para la API pública de [ComparaDólar](https://comparadolar.ar).

## Probar en local

Desde la raíz del monorepo:

```bash
pnpm cli ayuda
pnpm cli usd
pnpm cli convertir 100 usd
pnpm cli:tui
pnpm cli:tui usdt
pnpm cli:smoke          # smoke no interactivo
pnpm cli:smoke --tui    # smoke + abre el TUI
```

Desde `packages/cli`:

```bash
pnpm start usd
pnpm tui usdt
pnpm smoke
pnpm smoke --tui
pnpm test           # tests del TUI (createTestApp)
pnpm build          # compila src/*.ts → dist/*.js (corre solo en prepack)
```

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

## MCP (Model Context Protocol)

Servidor stdio para Cursor, Claude Desktop, VS Code, etc.:

```bash
npx -y comparadolar mcp
```

Instalación en un clic (todos los clientes): [comparadolar.ar/mcp](https://comparadolar.ar/mcp) · manifest [`/mcp/server.json`](https://comparadolar.ar/mcp/server.json).

Herramientas: `get_best`, `get_quotes`, `get_health`. Guía: [comparadolar.ar/mcp](https://comparadolar.ar/mcp).

## Modo terminal ([tui](https://tui-sdk.dev))

Tabla live estilo web: compra/venta, ordenar, refresh cada 5 minutos.

```bash
npx comparadolar tui
npx comparadolar terminal usdt
npx comparadolar live dolar
```

Requiere Node.js ≥ 24; con Node más viejo usa [Bun](https://bun.sh) si está en el PATH. Hecho con [tui](https://tui-sdk.dev).

Columnas al punto de vista del usuario (como la web): `Compras a` (ask) · `Vendes a` (bid) · Spread · Spread%.

Teclas: `←/→` o `1`–`5` moneda · `↑/↓`/`PgUp`/`PgDn`/rueda scroll · `Tab`/`c`/`v` orden compras/vendés · `h` solo 24/7 (USD) · `s`/`n` spread/nombre · `r` refresh · `q` salir.

Mouse: clic en las monedas, en “Solo 24/7”, en las tarjetas o en las cabeceras (`Proveedor`, `Compras a`, `Vendes a`, `Spread`) para ordenar. Para seleccionar texto, Shift+arrastrar.

En USD respeta horario bancario (badge `fuera` / `24/7`). Fuera de mercado el switch “Solo 24/7” se enciende solo, como en la web.

## Otros

```bash
npx comparadolar salud
npx comparadolar openapi
npx comparadolar ayuda
```

Flags: `--json`, `--casa <slug>`, `--a <moneda>`.

API: `https://api.comparadolar.ar`

## Privacidad

Las requests a la API identifican el cliente con su nombre y versión (`User-Agent: comparadolar-cli/<versión>` o `comparadolar-mcp/<versión>`, y los headers `X-Client` / `X-Client-Version`) para medir el uso agregado de la CLI y del MCP. No se envían datos personales y el CLI no manda telemetría propia.
