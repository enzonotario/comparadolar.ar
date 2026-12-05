<script setup lang="ts">
useStaticPage({
  title: "MCP — Usá ComparaDólar desde tu IA",
  description:
    "Conectá ComparaDólar a Cursor, Claude Desktop, Claude Code, VS Code, Windsurf u otro cliente MCP. Cotizaciones de dólar y cripto en Argentina vía Model Context Protocol.",
});

const toast = useToast();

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

function toBase64Utf8(value: string): string {
  // ASCII-only config (npx + package name); btoa is enough in browser and Node.
  const btoaFn =
    typeof btoa === "function"
      ? btoa
      : (s: string) => Buffer.from(s, "binary").toString("base64");
  return btoaFn(value);
}

const cursorConfigB64 = toBase64Utf8(JSON.stringify(serverConfig));
const cursorInstallHref = `https://cursor.com/install-mcp?name=${encodeURIComponent(SERVER_NAME)}&config=${encodeURIComponent(cursorConfigB64)}`;

const vscodeInstallConfig = {
  type: "stdio",
  ...serverConfig,
};
const vscodeInstallHref = `https://vscode.dev/redirect/mcp/install?name=${encodeURIComponent(SERVER_NAME)}&config=${encodeURIComponent(JSON.stringify(vscodeInstallConfig))}`;

const gooseInstallHref = `goose://extension?cmd=${encodeURIComponent(mcpCommand)}&arg=${encodeURIComponent(mcpArgs[0])}&arg=${encodeURIComponent(mcpArgs[1])}&arg=${encodeURIComponent(mcpArgs[2])}&name=${encodeURIComponent("ComparaDólar")}&description=${encodeURIComponent("Cotizaciones de dólar y cripto en Argentina")}`;

const quickInstalls = [
  {
    id: "cursor",
    label: "Add to Cursor",
    href: cursorInstallHref,
    external: true,
    color: "neutral" as const,
    icon: "i-lucide-mouse-pointer-2",
    hint: "Abre Cursor y confirma la instalación",
  },
  {
    id: "vscode",
    label: "Install in VS Code",
    href: vscodeInstallHref,
    external: true,
    color: "primary" as const,
    icon: "i-lucide-code-2",
    hint: "Abre VS Code / Copilot MCP",
  },
  {
    id: "goose",
    label: "Add to Goose",
    href: gooseInstallHref,
    external: true,
    color: "neutral" as const,
    icon: "i-lucide-bird",
    hint: "Requiere Goose Desktop instalado",
  },
  {
    id: "claude-code",
    label: "Copiar Claude Code",
    copy: claudeCodeCli,
    color: "neutral" as const,
    icon: "i-lucide-terminal",
    hint: "Pegá el comando en la terminal",
  },
  {
    id: "claude-desktop",
    label: "Copiar Claude Desktop",
    copy: claudeDesktopJson,
    color: "neutral" as const,
    icon: "i-lucide-copy",
    hint: "Pegá en claude_desktop_config.json",
  },
  {
    id: "generic",
    label: "Copiar JSON genérico",
    copy: genericJson,
    color: "neutral" as const,
    icon: "i-lucide-braces",
    hint: "Windsurf y otros clientes MCP",
  },
] as const;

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

async function onQuickInstall(item: (typeof quickInstalls)[number]) {
  if ("copy" in item && item.copy) {
    await copyText(item.id, item.copy);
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

    <UCard>
      <template #header>
        <h2 class="text-2xl font-semibold">Instalación rápida</h2>
      </template>
      <div class="space-y-4 text-zinc-700 dark:text-zinc-300">
        <p>
          Un clic para abrir el instalador del cliente, o copiá la config lista
          para pegar.
        </p>
        <div class="grid gap-3 sm:grid-cols-2">
          <div
            v-for="item in quickInstalls"
            :key="item.id"
            class="rounded-xl border border-zinc-200 dark:border-zinc-700 p-4 space-y-3"
          >
            <div class="space-y-1">
              <p class="font-medium text-zinc-900 dark:text-zinc-100">
                {{ item.label }}
              </p>
              <p class="text-sm text-zinc-500 dark:text-zinc-400">
                {{ item.hint }}
              </p>
            </div>
            <UButton
              v-if="'href' in item && item.href"
              :to="item.href"
              :target="item.external ? '_blank' : undefined"
              :rel="item.external ? 'noopener noreferrer' : undefined"
              :color="item.color"
              :icon="item.icon"
              trailing-icon="i-lucide-external-link"
              block
            >
              {{ item.label }}
            </UButton>
            <UButton
              v-else
              :color="item.color"
              :icon="copiedId === item.id ? 'i-lucide-check' : item.icon"
              variant="soft"
              block
              @click="onQuickInstall(item)"
            >
              {{ copiedId === item.id ? "Copiado" : item.label }}
            </UButton>
          </div>
        </div>
        <p class="text-sm text-zinc-500 dark:text-zinc-400">
          Claude.ai (web) solo acepta conectores MCP remotos por URL; ComparaDólar
          hoy es stdio local (`npx`). Usá Claude Desktop o Claude Code con los
          botones de copiar.
        </p>
      </div>
    </UCard>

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
        <p>Equivalente en JSON (formato más común):</p>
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

      <UCard>
        <template #header>
          <div class="flex flex-wrap items-center justify-between gap-3">
            <h3 class="text-xl font-semibold">Cursor</h3>
            <UButton
              :to="cursorInstallHref"
              target="_blank"
              rel="noopener noreferrer"
              size="sm"
              color="neutral"
              icon="i-lucide-mouse-pointer-2"
              trailing-icon="i-lucide-external-link"
            >
              Add to Cursor
            </UButton>
          </div>
        </template>
        <div class="space-y-3 text-zinc-700 dark:text-zinc-300">
          <p>
            Preferí el botón de instalación rápida. Alternativa: Settings → MCP,
            o editá
            <code class="text-sm">~/.cursor/mcp.json</code>
            (proyecto:
            <code class="text-sm">.cursor/mcp.json</code>):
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
              :icon="copiedId === 'claude-desktop-card' ? 'i-lucide-check' : 'i-lucide-copy'"
              @click="copyText('claude-desktop-card', claudeDesktopJson)"
            >
              {{ copiedId === "claude-desktop-card" ? "Copiado" : "Copiar JSON" }}
            </UButton>
          </div>
        </template>
        <div class="space-y-3 text-zinc-700 dark:text-zinc-300">
          <p>
            Editá la config de Claude Desktop
            (<code class="text-sm">claude_desktop_config.json</code>) y
            reiniciá la app:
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
              :icon="copiedId === 'claude-code-card' ? 'i-lucide-check' : 'i-lucide-copy'"
              @click="copyText('claude-code-card', claudeCodeCli)"
            >
              {{ copiedId === "claude-code-card" ? "Copiado" : "Copiar comando" }}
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
              :to="vscodeInstallHref"
              target="_blank"
              rel="noopener noreferrer"
              size="sm"
              color="primary"
              icon="i-lucide-code-2"
              trailing-icon="i-lucide-external-link"
            >
              Install in VS Code
            </UButton>
          </div>
        </template>
        <div class="space-y-3 text-zinc-700 dark:text-zinc-300">
          <p>
            Preferí el botón de instalación. Alternativa: editá
            <code class="text-sm">.vscode/mcp.json</code>
            del workspace (o la config de usuario MCP):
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
              :icon="copiedId === 'generic-card' ? 'i-lucide-check' : 'i-lucide-copy'"
              @click="copyText('generic-card', genericJson)"
            >
              {{ copiedId === "generic-card" ? "Copiado" : "Copiar JSON" }}
            </UButton>
          </div>
        </template>
        <div class="space-y-3 text-zinc-700 dark:text-zinc-300">
          <p>
            Buscá “MCP servers” en la config del IDE y usá el
            <strong>JSON genérico</strong> (
            <code class="text-sm">command</code> +
            <code class="text-sm">args</code> stdio). El protocolo es el mismo.
          </p>
        </div>
      </UCard>
    </div>

    <UCard>
      <template #header>
        <h2 class="text-2xl font-semibold">Sin MCP: API y CLI</h2>
      </template>
      <div class="space-y-3 text-zinc-700 dark:text-zinc-300">
        <p>
          Si tu IA no soporta MCP, igual puede usar:
        </p>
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
