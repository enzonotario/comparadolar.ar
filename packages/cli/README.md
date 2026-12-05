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

Instalación en un clic (todos los clientes): [install.apicommons.org](https://install.apicommons.org/?server=https%3A%2F%2Fcomparadolar.ar%2Fmcp%2Fserver.json) · manifest [`/mcp/server.json`](https://comparadolar.ar/mcp/server.json).

Herramientas: `get_best`, `get_quotes`, `get_health`. Guía: [comparadolar.ar/mcp](https://comparadolar.ar/mcp).

## Modo terminal (OpenTUI)

Tabla live estilo web: compra/venta, ordenar, refresh cada 5 minutos.

```bash
npx comparadolar tui
npx comparadolar terminal usdt
npx comparadolar live dolar
```

Requiere [Bun](https://bun.sh) ≥ 1.3.14 (OpenTUI). Bun viejo (p. ej. 1.2.x) crashea: actualizá con `curl -fsSL https://bun.sh/install | bash` y verificá `bun --version`.

Columnas al punto de vista del usuario (como la web): `Compras a` (ask) · `Vendes a` (bid) · Spread · Spread%.

Teclas: `←/→` moneda · `Tab`/`c`/`v` orden compras/vendés · `h` solo 24/7 (USD) · `s`/`n` spread/nombre · `r` refresh · `q` salir.

En USD respeta horario bancario (badge `fuera` / `24/7`). Fuera de mercado el switch “Solo 24/7” se enciende solo, como en la web.

## Otros

```bash
npx comparadolar salud
npx comparadolar openapi
npx comparadolar ayuda
```

Flags: `--json`, `--casa <slug>`, `--a <moneda>`.

API: `https://api.comparadolar.ar`
