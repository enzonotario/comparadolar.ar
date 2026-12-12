<script setup lang="ts">
const { navigationItems } = useNavigationItems();
const { trackSectionSelect } = useAnalytics();

function handleSelect(link: { value: string; active: boolean }) {
  if (!link.active) trackSectionSelect(link.value);
}
</script>

<template>
  <div
    class="h-full w-max max-w-full min-w-0 flex flex-nowrap items-stretch gap-2 justify-start overflow-x-auto overflow-y-hidden overscroll-x-contain [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
  >
    <UButton
      v-for="link in navigationItems"
      :key="link.value"
      :variant="link.active ? 'link' : 'ghost'"
      color="neutral"
      size="sm"
      :to="link.to"
      @click="handleSelect(link)"
      :class="[
        'h-full shrink-0 inline-flex items-center transition-all duration-200 rounded-none',
        link.active
          ? 'border-b border-zinc-900 dark:border-white text-neutral'
          : 'border-b border-transparent text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white',
      ]"
    >
      <UIcon :name="link.icon" class="mr-2" />
      {{ link.label }}
    </UButton>
  </div>
</template>
