<script setup lang="ts">
import type { NavigationMenuItem } from "@nuxt/ui";
import {
  scrollToOpenDataSection,
  useOpenDataActiveSection,
} from "~/composables/useOpenDataDashboard";
import { OPEN_DATA_NAV } from "~/lib/open-data-dashboard";

const emit = defineEmits<{
  select: [];
}>();

const active = useOpenDataActiveSection();

const mainLinks = computed<NavigationMenuItem[]>(() =>
  OPEN_DATA_NAV.flatMap((group) => [
    ...(group.label ? [{ label: group.label, type: "label" as const }] : []),
    ...group.items.map((item) => ({
      label: item.label,
      icon: item.icon,
      active: active.value === item.id,
      onSelect: (event: Event) => {
        event.preventDefault();
        scrollToOpenDataSection(item.id);
        emit("select");
      },
    })),
  ]),
);

const secondaryLinks: NavigationMenuItem[] = [
  {
    label: "Volver a comparar",
    icon: "i-heroicons-arrows-up-down",
    to: "/",
    onSelect: () => emit("select"),
  },
  {
    label: "Acerca de",
    icon: "i-lucide-info",
    to: "/about",
    onSelect: () => emit("select"),
  },
];
</script>

<template>
  <UNavigationMenu :items="mainLinks" orientation="vertical" color="neutral" />

  <UNavigationMenu
    :items="secondaryLinks"
    orientation="vertical"
    color="neutral"
    class="mt-auto"
  />
</template>
