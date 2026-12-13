<script setup lang="ts">
import {
  OPEN_DATA_DAILY_ENDPOINTS,
  OPEN_DATA_ENDPOINTS,
  openDataDownloadName,
  openDataEndpointPath,
  openDataEndpointUrl,
  type OpenDataEndpoint,
} from "~/lib/open-data-analytics";

const groups: ReadonlyArray<{
  key: string;
  title?: string;
  description?: string;
  endpoints: readonly OpenDataEndpoint[];
}> = [
  { key: "files", endpoints: OPEN_DATA_ENDPOINTS },
  {
    key: "daily",
    title: "Desgloses diarios",
    description:
      "La base de los archivos anteriores: los conteos de cada día, que se acumulan corrida a corrida porque Google Analytics solo desglosa los parámetros de los últimos dos meses. Los archivos de clics, interacciones y alertas se calculan sumando estas filas.",
    endpoints: OPEN_DATA_DAILY_ENDPOINTS,
  },
];
</script>

<template>
  <div class="space-y-6">
    <section v-for="group in groups" :key="group.key" class="space-y-2">
      <div v-if="group.title" class="space-y-1 border-t border-default pt-4">
        <h3 class="text-sm font-semibold text-highlighted">
          {{ group.title }}
        </h3>
        <p class="text-sm text-muted">{{ group.description }}</p>
      </div>
      <ul class="divide-y divide-default">
        <li
          v-for="endpoint in group.endpoints"
          :key="endpoint.file"
          class="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
        >
          <div class="min-w-0 space-y-1">
            <p
              class="flex flex-wrap items-center gap-2 text-sm font-medium text-highlighted"
            >
              {{ endpoint.title }}
            </p>
            <p class="text-sm text-muted">{{ endpoint.description }}</p>
            <code class="block truncate text-xs text-muted">{{
              openDataEndpointUrl(endpoint.file)
            }}</code>
          </div>
          <div class="flex shrink-0 gap-2">
            <UButton
              :to="openDataEndpointPath(endpoint.file)"
              target="_blank"
              external
              size="xs"
              color="neutral"
              variant="outline"
              icon="i-lucide-external-link"
              :aria-label="`Abrir ${endpoint.file}`"
            >
              Abrir
            </UButton>
            <UButton
              :to="openDataEndpointPath(endpoint.file)"
              :download="openDataDownloadName(endpoint.file)"
              external
              size="xs"
              color="neutral"
              variant="soft"
              icon="i-lucide-download"
              :aria-label="`Descargar ${endpoint.file}`"
            >
              Descargar
            </UButton>
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>
