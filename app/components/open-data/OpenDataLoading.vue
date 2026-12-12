<template>
  <div class="space-y-3" role="status" aria-label="Cargando datos">
    <div class="grid grid-cols-2 gap-2 lg:grid-cols-4">
      <USkeleton v-for="n in 4" :key="n" class="h-28 rounded-xl" />
    </div>
    <USkeleton class="h-80 w-full rounded-xl" />
  </div>
</template>
