<script setup lang="ts">
useStaticPage({
  title: "MCP — Usá ComparaDólar desde tu IA",
  description:
    "Conectá ComparaDólar a Cursor, Claude Desktop, Claude Code, VS Code, Windsurf u otro cliente MCP. Cotizaciones de dólar y cripto en Argentina vía Model Context Protocol.",
});

const toast = useToast();
const colorMode = useColorMode();

const SERVER_JSON_URL = "https://comparadolar.ar/mcp/server.json";
const installChooserUrl = `https://install.apicommons.org/?server=${encodeURIComponent(SERVER_JSON_URL)}`;

const SERVER_NAME = "comparadolar";
const mcpCommand = "npx";
const mcpArgs = ["-y", "comparadolar@1.2.0", "mcp"] as const;

const serverConfig = {
  command: mcpCommand,
  args: [...mcpArgs],
};

const genericJson = JSON.stringify(
  {
    mcpServers: {
      [SERVER_NAME]: serverConfig,
    },
  },
  null,
  2,
);

const cursorJson = genericJson;
const claudeDesktopJson = genericJson;

const vscodeJson = JSON.stringify(
  {
    servers: {
      [SERVER_NAME]: {
        type: "stdio",
        ...serverConfig,
      },
    },
  },
  null,
  2,
);

const claudeCodeCli = `claude mcp add ${SERVER_NAME} -- ${mcpCommand} ${mcpArgs.join(" ")}`;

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

const copiedId = ref<string | null>(null);

async function copyText(id: string, text: string) {
  try {
    await navigator.clipboard.writeText(text);
    copiedId.value = id;
    toast.add({
      title: "Copiado",
      description: "Listo para pegar en tu cliente.",
      color: "success",
    });
    window.setTimeout(() => {
      if (copiedId.value === id) copiedId.value = null;
    }, 2000);
  } catch {
    toast.add({
      title: "No se pudo copiar",
      description: "Copiá el bloque de abajo manualmente.",
      color: "error",
    });
  }
}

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
        (stdio). Tu asistente puede consultar cotizaciones de dólar y cripto en
        Argentina sin scrapear la web.
      </p>
      <div class="flex flex-wrap gap-3">
        <UButton
          to="https://www.npmjs.com/package/comparadolar"
          target="_blank"
          icon="i-lucide-package"
          color="primary"
        >
          Ver en npm
        </UButton>
        <UButton
          to="https://api.comparadolar.ar/usd"
          target="_blank"
          variant="outline"
          color="neutral"
          icon="i-lucide-globe"
        >
          API pública
        </UButton>
      </div>
    </div>

    <!-- No UCard here: Card uses overflow-hidden and clips the MCP Install dropdown. -->
    <section
      class="relative z-20 rounded-lg border border-default bg-default shadow-sm overflow-visible"
    >
      <div class="border-b border-default p-4 sm:px-6">
        <h2 class="text-2xl font-semibold">Instalación rápida</h2>
      </div>
      <div class="space-y-4 p-4 sm:p-6 text-zinc-700 dark:text-zinc-300 overflow-visible">
        <p>
          Un botón para todos los clientes MCP (Cursor, VS Code, Claude Code,
          Claude Desktop, Windsurf, Goose, Codex, Gemini CLI y más), vía
          <a
            class="underline"
            href="https://install.apicommons.org/"
            target="_blank"
            rel="noopener noreferrer"
            >API Commons MCP Install</a
          >.
        </p>

        <div
          class="relative z-30 flex flex-col sm:flex-row sm:items-start gap-4 rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 sm:p-5 overflow-visible"
        >
          <div class="relative z-40 shrink-0 pb-2">
            <ClientOnly>
              <mcp-install-button
                :server="SERVER_JSON_URL"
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
              Elegí tu cliente en el menú, o abrí el
              <a
                class="underline"
                :href="installChooserUrl"
                target="_blank"
                rel="noopener noreferrer"
                >chooser completo</a
              >.
            </p>
            <p>
              Manifesto:
              <a class="underline" :href="SERVER_JSON_URL">/mcp/server.json</a>
            </p>
          </div>
        </div>

        <p class="text-sm text-zinc-500 dark:text-zinc-400">
          Claude.ai (web) y ChatGPT solo hablan MCP remoto por URL; ComparaDólar
          hoy es stdio local (<code class="text-xs">npx</code>). Usá Claude
          Desktop / Claude Code desde el mismo botón.
        </p>
      </div>
    </section>

    <UCard>
      <template #header>
        <h2 class="text-2xl font-semibold">Setup genérico (1 minuto)</h2>
      </template>
      <div class="space-y-4 text-zinc-700 dark:text-zinc-300">
        <p>
          En cualquier cliente que hable MCP por
          <strong>stdio</strong>, agregá un servidor con este comando:
        </p>
        <div
          class="bg-zinc-900 dark:bg-zinc-950 rounded-lg p-4 overflow-x-auto"
        >
          <pre class="text-sm text-zinc-100"><code>npx -y comparadolar@1.2.0 mcp</code></pre>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <p>Equivalente en JSON (formato más común):</p>
          <UButton
            size="xs"
            color="neutral"
            variant="soft"
            :icon="copiedId === 'generic' ? 'i-lucide-check' : 'i-lucide-copy'"
            @click="copyText('generic', genericJson)"
          >
            {{ copiedId === "generic" ? "Copiado" : "Copiar" }}
          </UButton>
        </div>
        <div
          class="bg-zinc-900 dark:bg-zinc-950 rounded-lg p-4 overflow-x-auto"
        >
          <pre class="text-sm text-zinc-100"><code>{{ genericJson }}</code></pre>
        </div>
        <p class="text-sm text-zinc-500 dark:text-zinc-400">
          Requiere Node.js ≥ 18. No hace falta API key. Variable opcional:
          <code class="text-xs">COMPARADOLAR_API_URL</code>.
        </p>
      </div>
    </UCard>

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

    <div class="space-y-6">
      <h2 class="text-2xl font-semibold text-zinc-900 dark:text-white">
        Clientes conocidos
      </h2>
      <p class="text-zinc-600 dark:text-zinc-400">
        Preferí el botón de instalación rápida. Acá están los snippets manuales
        por si preferís pegarlos vos.
      </p>

      <UCard>
        <template #header>
          <div class="flex flex-wrap items-center justify-between gap-3">
            <h3 class="text-xl font-semibold">Cursor</h3>
            <UButton
              size="sm"
              color="neutral"
              variant="soft"
              :icon="copiedId === 'cursor' ? 'i-lucide-check' : 'i-lucide-copy'"
              @click="copyText('cursor', cursorJson)"
            >
              {{ copiedId === "cursor" ? "Copiado" : "Copiar JSON" }}
            </UButton>
          </div>
        </template>
        <div class="space-y-3 text-zinc-700 dark:text-zinc-300">
          <p>
            Settings → MCP, o
            <code class="text-sm">~/.cursor/mcp.json</code>
            /
            <code class="text-sm">.cursor/mcp.json</code>:
          </p>
          <div
            class="bg-zinc-900 dark:bg-zinc-950 rounded-lg p-4 overflow-x-auto"
          >
            <pre class="text-sm text-zinc-100"><code>{{ cursorJson }}</code></pre>
          </div>
        </div>
      </UCard>

      <UCard>
        <template #header>
          <div class="flex flex-wrap items-center justify-between gap-3">
            <h3 class="text-xl font-semibold">Claude Desktop</h3>
            <UButton
              size="sm"
              color="neutral"
              variant="soft"
              :icon="
                copiedId === 'claude-desktop' ? 'i-lucide-check' : 'i-lucide-copy'
              "
              @click="copyText('claude-desktop', claudeDesktopJson)"
            >
              {{ copiedId === "claude-desktop" ? "Copiado" : "Copiar JSON" }}
            </UButton>
          </div>
        </template>
        <div class="space-y-3 text-zinc-700 dark:text-zinc-300">
          <p>
            Editá
            <code class="text-sm">claude_desktop_config.json</code>
            y reiniciá la app:
          </p>
          <div
            class="bg-zinc-900 dark:bg-zinc-950 rounded-lg p-4 overflow-x-auto"
          >
            <pre class="text-sm text-zinc-100"><code>{{ claudeDesktopJson }}</code></pre>
          </div>
          <p class="text-sm text-zinc-500 dark:text-zinc-400">
            macOS:
            <code class="text-xs"
              >~/Library/Application Support/Claude/claude_desktop_config.json</code
            >
            · Windows:
            <code class="text-xs">%APPDATA%\Claude\claude_desktop_config.json</code>
          </p>
        </div>
      </UCard>

      <UCard>
        <template #header>
          <div class="flex flex-wrap items-center justify-between gap-3">
            <h3 class="text-xl font-semibold">Claude Code</h3>
            <UButton
              size="sm"
              color="neutral"
              variant="soft"
              :icon="
                copiedId === 'claude-code' ? 'i-lucide-check' : 'i-lucide-copy'
              "
              @click="copyText('claude-code', claudeCodeCli)"
            >
              {{ copiedId === "claude-code" ? "Copiado" : "Copiar comando" }}
            </UButton>
          </div>
        </template>
        <div class="space-y-3 text-zinc-700 dark:text-zinc-300">
          <p>Desde la terminal:</p>
          <div
            class="bg-zinc-900 dark:bg-zinc-950 rounded-lg p-4 overflow-x-auto"
          >
            <pre class="text-sm text-zinc-100"><code>{{ claudeCodeCli }}</code></pre>
          </div>
        </div>
      </UCard>

      <UCard>
        <template #header>
          <div class="flex flex-wrap items-center justify-between gap-3">
            <h3 class="text-xl font-semibold">VS Code (Copilot / MCP)</h3>
            <UButton
              size="sm"
              color="neutral"
              variant="soft"
              :icon="copiedId === 'vscode' ? 'i-lucide-check' : 'i-lucide-copy'"
              @click="copyText('vscode', vscodeJson)"
            >
              {{ copiedId === "vscode" ? "Copiado" : "Copiar JSON" }}
            </UButton>
          </div>
        </template>
        <div class="space-y-3 text-zinc-700 dark:text-zinc-300">
          <p>
            <code class="text-sm">.vscode/mcp.json</code>
            del workspace (o config de usuario MCP):
          </p>
          <div
            class="bg-zinc-900 dark:bg-zinc-950 rounded-lg p-4 overflow-x-auto"
          >
            <pre class="text-sm text-zinc-100"><code>{{ vscodeJson }}</code></pre>
          </div>
        </div>
      </UCard>

      <UCard>
        <template #header>
          <div class="flex flex-wrap items-center justify-between gap-3">
            <h3 class="text-xl font-semibold">Windsurf / otros</h3>
            <UButton
              size="sm"
              color="neutral"
              variant="soft"
              :icon="copiedId === 'other' ? 'i-lucide-check' : 'i-lucide-copy'"
              @click="copyText('other', genericJson)"
            >
              {{ copiedId === "other" ? "Copiado" : "Copiar JSON" }}
            </UButton>
          </div>
        </template>
        <div class="space-y-3 text-zinc-700 dark:text-zinc-300">
          <p>
            Usá el JSON genérico (
            <code class="text-sm">command</code> +
            <code class="text-sm">args</code>
            stdio) o el chooser de API Commons, que ya conoce más clientes.
          </p>
        </div>
      </UCard>
    </div>

    <UCard>
      <template #header>
        <h2 class="text-2xl font-semibold">Sin MCP: API y CLI</h2>
      </template>
      <div class="space-y-3 text-zinc-700 dark:text-zinc-300">
        <p>Si tu IA no soporta MCP, igual puede usar:</p>
        <ul class="list-disc list-inside space-y-2">
          <li>
            API JSON:
            <a class="underline" href="https://api.comparadolar.ar/usd"
              >api.comparadolar.ar/usd</a
            >
            (sin API key)
          </li>
          <li>
            CLI:
            <code class="text-sm">npx comparadolar usd --json</code>
          </li>
          <li>
            Mapa para agentes:
            <a class="underline" href="/llms.txt">/llms.txt</a>
          </li>
          <li>
            OpenAPI:
            <a class="underline" href="/openapi.json">/openapi.json</a>
          </li>
        </ul>
      </div>
    </UCard>
  </div>
</template>
