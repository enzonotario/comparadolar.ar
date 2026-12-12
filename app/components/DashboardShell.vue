<script setup lang="ts">
/**
 * Dashboard chrome for dashboard layouts (/datos-abiertos): the site header, a resizable
 * sidebar (a drawer on mobile, opened from `UDashboardNavbar`) and the panel area.
 * On very wide screens the dashboard stops at `max-w-8xl` (1920px) and is centered.
 * Ported from comparatasas.ar's `DashboardShell`; `UDashboardGroup` provides the dashboard
 * context that the regular layouts get from `AppDashboardShell`.
 */
defineProps<{
  /** `UDashboardSidebar` id. */
  sidebarId: string;
  /** localStorage key for the sidebar size. */
  storageKey: string;
}>();

// Desktop: the panel is the only scroll container (fixed between the header and the bottom
// of the viewport), so the document never scrolls and the bottom sections stay reachable.
// Mobile keeps normal page scrolling.
useHead({ htmlAttrs: { class: "lg:overflow-hidden" } });

const open = ref(false);

function close() {
  open.value = false;
}
</script>

<template>
  <UApp>
    <!-- Site header (fixed) and global overlays, outside the dashboard group. -->
    <slot name="header" />

    <!-- localStorage, not cookie: a Set-Cookie on SSR responses stops the CDN from caching the HTML. -->
    <UDashboardGroup
      unit="rem"
      storage="local"
      :storage-key="storageKey"
      class="lg:mx-auto lg:max-w-8xl lg:border-x lg:border-default bg-neutral-50 dark:bg-neutral-950 max-lg:relative max-lg:!inset-auto max-lg:!top-auto max-lg:!bottom-auto max-lg:overflow-visible max-lg:h-auto max-lg:min-h-0 lg:fixed lg:!inset-x-0 lg:!top-[var(--ui-header-height)] lg:!bottom-0 lg:overflow-hidden"
    >
      <UDashboardSidebar
        :id="sidebarId"
        v-model:open="open"
        resizable
        :min-size="14"
        :default-size="18"
        :max-size="24"
        class="bg-elevated/25 h-full !min-h-0"
        :ui="{
          root: 'h-full !min-h-0',
          footer: 'lg:border-t lg:border-default',
        }"
      >
        <template #default>
          <slot name="sidebar" :close="close" />
        </template>

        <template v-if="$slots['sidebar-footer']" #footer>
          <slot name="sidebar-footer" />
        </template>
      </UDashboardSidebar>

      <div
        class="flex min-h-0 min-w-0 flex-1 flex-col max-lg:overflow-visible lg:overflow-hidden"
      >
        <slot />
      </div>
    </UDashboardGroup>
  </UApp>
</template>
