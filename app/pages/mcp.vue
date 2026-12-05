<script setup lang="ts">
useStaticPage({
  title: "MCP — Usá ComparaDólar desde tu IA",
  description:
    "Conectá ComparaDólar a Cursor, Claude Desktop, Claude Code, VS Code, Windsurf u otro cliente MCP. Cotizaciones de dólar y cripto en Argentina vía Model Context Protocol.",
});

const colorMode = useColorMode();

const SERVER_JSON_URL = "https://comparadolar.ar/mcp/server.json";

/** Inline config for API Commons (avoids cross-origin fetch of server.json). */
const installConfig = {
  name: "ComparaDólar",
  description:
    "Argentine USD and crypto quotes across banks, wallets and exchanges.",
  package: {
    command: "npx",
    args: ["-y", "comparadolar@1.2.0", "mcp"],
  },
};

function toBase64Url(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  const b64 =
    typeof btoa === "function"
      ? btoa(binary)
      : Buffer.from(bytes).toString("base64");
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

const installConfigB64 = toBase64Url(JSON.stringify(installConfig));
const installChooserUrl = `https://install.apicommons.org/?config=${installConfigB64}`;

const buttonTheme = computed(() =>
  colorMode.value === "dark" ? "dark" : "light",
);

useHead({
  script: [
    {
      src: "https://install.apicommons.org/button.js",
      async: true,
      tagPosition: "bodyClose",
    },
  ],
  link: [
    {
      rel: "alternate",
      type: "application/json",
      href: "/mcp/server.json",
      title: "MCP server.json",
    },
  ],
});

const tools = [
  {
    name: "get_best",
    desc: "Resumen tipo web: Mejor para comprar, Mejor para vender, Menor Spread.",
  },
  {
    name: "get_quotes",
    desc: "Listado de cotizaciones por moneda (usd, usdc, usdt, btc, eth), con filtro opcional 24/7.",
  },
  {
    name: "get_health",
    desc: "Estado de la API pública.",
  },
] as const;
</script>

<template>
  <div class="max-w-4xl mx-auto space-y-8 px-4 py-8">
    <div class="flex items-center gap-4">
      <UButton
        to="/"
        icon="i-heroicons-arrow-left"
        variant="ghost"
        color="neutral"
        size="lg"
      >
        Volver
      </UButton>
    </div>

    <div class="space-y-4">
      <p
        class="text-sm font-medium uppercase tracking-wide text-emerald-700 dark:text-emerald-400"
      >
        Model Context Protocol
      </p>
      <h1 class="text-4xl font-bold text-zinc-900 dark:text-white">
        Usá ComparaDólar desde tu IA
      </h1>
      <p class="text-lg text-zinc-600 dark:text-zinc-400 max-w-2xl">
        El paquete
        <code class="text-sm bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 rounded"
          >comparadolar</code
        >
        incluye un servidor
        <strong class="font-semibold text-zinc-800 dark:text-zinc-200">MCP</strong>
        (stdio). Instalalo en Cursor, VS Code, Claude, Windsurf y más con un
        clic.
      </p>
    </div>

    <!-- No UCard: Card overflow-hidden clips the MCP Install dropdown. -->
    <section
      class="relative z-20 rounded-lg border border-default bg-default shadow-sm overflow-visible"
    >
      <div class="border-b border-default p-4 sm:px-6">
        <h2 class="text-2xl font-semibold">Instalar MCP</h2>
      </div>
      <div
        class="space-y-4 p-4 sm:p-6 text-zinc-700 dark:text-zinc-300 overflow-visible"
      >
        <div
          class="relative z-30 flex flex-col sm:flex-row sm:items-start gap-4 rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 sm:p-5 overflow-visible"
        >
          <div class="relative z-40 shrink-0 pb-2">
            <ClientOnly>
              <mcp-install-button
                :config="installConfigB64"
                label="Install MCP Server"
                color="#059669"
                :theme="buttonTheme"
              />
              <template #fallback>
                <UButton
                  :to="installChooserUrl"
                  target="_blank"
                  rel="noopener noreferrer"
                  color="primary"
                  icon="i-lucide-download"
                >
                  Install MCP Server
                </UButton>
              </template>
            </ClientOnly>
          </div>
          <div class="text-sm text-zinc-600 dark:text-zinc-400 space-y-1 min-w-0">
            <p>
              Vía
              <a
                class="underline"
                href="https://install.apicommons.org/"
                target="_blank"
                rel="noopener noreferrer"
                >API Commons</a
              >. Elegí tu cliente en el menú o abrí el
              <a
                class="underline"
                :href="installChooserUrl"
                target="_blank"
                rel="noopener noreferrer"
                >chooser</a
              >.
            </p>
            <p>
              Manifesto:
              <a class="underline" :href="SERVER_JSON_URL">/mcp/server.json</a>
              · comando:
              <code class="text-xs">npx -y comparadolar@1.2.0 mcp</code>
            </p>
          </div>
        </div>
      </div>
    </section>

    <UCard>
      <template #header>
        <h2 class="text-2xl font-semibold">Herramientas MCP</h2>
      </template>
      <ul class="space-y-3">
        <li
          v-for="tool in tools"
          :key="tool.name"
          class="border border-zinc-200 dark:border-zinc-700 rounded-lg p-4"
        >
          <code
            class="text-sm font-semibold text-emerald-700 dark:text-emerald-400"
            >{{ tool.name }}</code
          >
          <p class="mt-1 text-zinc-600 dark:text-zinc-400">
            {{ tool.desc }}
          </p>
        </li>
      </ul>
    </UCard>

    <UCard>
      <template #header>
        <h2 class="text-2xl font-semibold">Sin MCP: API y CLI</h2>
      </template>
      <div class="space-y-3 text-zinc-700 dark:text-zinc-300">
        <ul class="list-disc list-inside space-y-2">
          <li>
            API JSON:
            <a class="underline" href="https://api.comparadolar.ar/usd"
              >api.comparadolar.ar/usd</a
            >
          </li>
          <li>
            CLI:
            <code class="text-sm">npx comparadolar usd --json</code>
          </li>
          <li>
            <a class="underline" href="/llms.txt">/llms.txt</a>
            ·
            <a class="underline" href="/openapi.json">/openapi.json</a>
          </li>
        </ul>
      </div>
    </UCard>
  </div>
</template>
