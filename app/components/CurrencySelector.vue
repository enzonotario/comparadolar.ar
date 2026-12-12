<script setup lang="ts">
import type { CurrencyType } from "@/lib/types";
import { currencies } from "@/lib/currencies-config";

const props = withDefaults(
  defineProps<{
    /** Filtros Oficial/MEP/… bajo USD. En menú móvil conviene apagarlos. */
    showUsdTypeFilters?: boolean;
  }>(),
  { showUsdTypeFilters: true },
);

const { getCurrentCurrency, getFullRoute, getCurrentSection } = useNavigation();
const { buildRouteWithState } = useTerminalState();

const { trackCurrencySelect } = useAnalytics();

const isActive = (currency: CurrencyType) => {
  return getCurrentCurrency() === currency;
};

const handleSelect = (currency: CurrencyType) => {
  if (!isActive(currency)) trackCurrencySelect(currency);
};

const getCurrencyRoute = (currency: CurrencyType) => {
  // Remesas no tiene rutas por moneda: el selector vuelve a Comparar.
  const currentSection =
    getCurrentSection() === "remesas" ? "compare" : getCurrentSection();
  const basePath = getFullRoute(currentSection, currency);

  // Load saved state from localStorage for this currency
  if (currentSection === "terminal") {
    return buildRouteWithState(basePath, currency);
  }

  return basePath;
};

const showUsdFilters = computed(
  () => props.showUsdTypeFilters && isActive("usd"),
);
</script>

<template>
  <div class="flex flex-col items-center gap-2">
    <div class="flex flex-wrap items-center justify-center gap-2">
      <UButton
        v-for="currency in currencies"
        :key="currency.value"
        :variant="isActive(currency.value) ? 'solid' : 'outline'"
        color="neutral"
        size="sm"
        :to="getCurrencyRoute(currency.value)"
        class="transition-all duration-200"
        @click="handleSelect(currency.value)"
      >
        <UIcon :name="currency.icon" class="mr-2" />
        {{ currency.label }}
      </UButton>
    </div>

    <UsdTypeFilters v-if="showUsdFilters" variant="subtabs" />
  </div>
</template>
