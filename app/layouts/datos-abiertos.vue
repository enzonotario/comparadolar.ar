<script setup lang="ts">
import DashboardShell from "~/components/DashboardShell.vue";
import OpenDataDashboardSidebar from "~/components/open-data/OpenDataDashboardSidebar.vue";
</script>

<template>
  <DashboardShell
    sidebar-id="datos-abiertos"
    storage-key="datos-abiertos-dashboard"
  >
    <template #header>
      <TheNavbar wide />
      <NuxtRouteAnnouncer />
      <GlobalProviderSearch />
    </template>

    <template #sidebar="{ close }">
      <OpenDataDashboardSidebar @select="close" />
    </template>

    <slot />
  </DashboardShell>
</template>
