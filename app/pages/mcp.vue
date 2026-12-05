<script setup lang="ts">
useStaticPage({
  title: "MCP — Usá ComparaDólar desde tu IA",
  description:
    "Conectá ComparaDólar a Cursor, Claude Desktop, Claude Code, VS Code, Windsurf u otro cliente MCP. Cotizaciones de dólar y cripto en Argentina vía Model Context Protocol.",
});

const mcpCommand = "npx";
const mcpArgs = ["-y", "comparadolar@1.2.0", "mcp"];

const genericJson = `{
  "mcpServers": {
    "comparadolar": {
      "command": "${mcpCommand}",
      "args": ${JSON.stringify(mcpArgs)}
    }
  }
}`;

const cursorJson = genericJson;

const claudeDesktopJson = `{
  "mcpServers": {
    "comparadolar": {
      "command": "${mcpCommand}",
      "args": ${JSON.stringify(mcpArgs)}
    }
  }
}`;

const vscodeJson = `{
  "servers": {
    "comparadolar": {
      "type": "stdio",
      "command": "${mcpCommand}",
      "args": ${JSON.stringify(mcpArgs)}
    }
  }
}`;

const claudeCodeCli = `claude mcp add comparadolar -- ${mcpCommand} -y comparadolar@1.2.0 mcp`;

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
          <h3 class="text-xl font-semibold">Cursor</h3>
        </template>
        <div class="space-y-3 text-zinc-700 dark:text-zinc-300">
          <p>
            Settings → MCP → agregá el servidor, o editá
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
          <h3 class="text-xl font-semibold">Claude Desktop</h3>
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
          <h3 class="text-xl font-semibold">Claude Code</h3>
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
          <h3 class="text-xl font-semibold">VS Code (Copilot / MCP)</h3>
        </template>
        <div class="space-y-3 text-zinc-700 dark:text-zinc-300">
          <p>
            En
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
          <h3 class="text-xl font-semibold">Windsurf / otros</h3>
        </template>
        <div class="space-y-3 text-zinc-700 dark:text-zinc-300">
          <p>
            Buscá “MCP servers” en la config del IDE y usá el
            <strong>JSON genérico</strong> de arriba (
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
