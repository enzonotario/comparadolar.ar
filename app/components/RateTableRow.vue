<script setup lang="ts">
import type { ExchangeRate } from "@/lib/types";
import {
  getProviderDisplayName,
  getProviderNameNote,
} from "@/lib/provider-display";
import { getProviderConditions } from "@/lib/provider-conditions";
import { getResizedImageUrl } from "@/lib/image-url";
import {
  formatTradingHoursTitle,
  isProviderOffHours,
  resolveTradingHours,
} from "@/lib/trading-hours";
import { outboundClickHandlers } from "~/lib/outbound-click";

const VOII_BANNER = {
  sponsorName: "Banco Voii",
  sponsorUrl: "https://voii.com.ar/",
  bannerId: "voii-rate-row",
  section: "rate-table",
} as const;

interface Props {
  rate: ExchangeRate;
  currency: string;
  activeTab: "buy" | "sell";
  trendValues?: number[];
  offHours?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  trendValues: () => [],
  offHours: false,
});

const { marketMode } = useMarketMode();
const conditions = computed(() => getProviderConditions(props.rate));
const nameNote = computed(() => getProviderNameNote(props.rate));
const showOffHours = computed(
  () =>
    props.currency === "usd" &&
    isProviderOffHours(props.rate, { marketMode: marketMode.value }),
);
const hoursTitle = computed(() => {
  const hours = resolveTradingHours(props.rate);
  return hours ? formatTradingHoursTitle(hours) : undefined;
});

const hasValidSpread = computed(() => {
  return (
    props.rate.ask != null &&
    props.rate.ask > 0 &&
    props.rate.bid != null &&
    props.rate.bid > 0
  );
});

const getSpread = computed(() => {
  if (!hasValidSpread.value) return 0;
  return props.rate.ask! - props.rate.bid!;
});

const getSpreadPercentage = computed(() => {
  if (!hasValidSpread.value) return "0.00";
  const spread = getSpread.value;
  const midPrice = (props.rate.ask! + props.rate.bid!) / 2;
  return ((spread / midPrice) * 100).toFixed(2);
});

const { trackSponsorClick } = useAnalytics();

/** Stops the row's own click handler and records the sponsor click (also on middle-click). */
const voiiBannerHandlers = outboundClickHandlers((event: MouseEvent) => {
  event.stopPropagation();
  trackSponsorClick(VOII_BANNER);
});

const handleImageError = (event: Event) => {
  const img = event.target as HTMLImageElement;
  img.src = "/assets/placeholder.svg";
};
</script>

<template>
  <div :class="rate.sponsoredBanner ? 'space-y-3' : undefined">
    <div
      v-if="!rate.sponsoredBanner"
      class="flex flex-col gap-2 md:flex-row md:items-center md:justify-between md:gap-3"
    >
      <NuxtLink
        :to="`/${currency}/${rate.slug}`"
        class="min-w-0 hover:underline"
      >
        <div class="flex items-center gap-3">
          <img
            :src="
              getResizedImageUrl(
                rate.logoUrl || rate.logo || '/assets/placeholder.svg',
                32,
              )
            "
            :alt="getProviderDisplayName(rate)"
            width="32"
            height="32"
            class="h-8 w-8 shrink-0 rounded-full"
            loading="lazy"
            decoding="async"
            @error="handleImageError"
          />
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <h3 class="text-sm font-medium text-gray-900 dark:text-white">
                {{ getProviderDisplayName(rate) }}
              </h3>
              <UBadge v-if="rate.is24x7" color="success" size="xs">
                24/7
              </UBadge>
              <UBadge
                v-else-if="showOffHours"
                color="neutral"
                variant="subtle"
                size="xs"
                icon="i-heroicons-moon"
                :title="hoursTitle"
              >
                Fuera de horario
              </UBadge>
              <UsdTypeBadge
                :usd-type="rate.usdType"
                :slug="rate.slug"
                :name="rate.name"
              />
            </div>
            <p
              v-if="hasValidSpread"
              class="text-xs text-gray-500 dark:text-gray-400"
            >
              Spread: {{ getSpreadPercentage }}%
            </p>
            <p v-else class="text-xs text-gray-500 dark:text-gray-400">
              Spread: N/A
            </p>
            <p
              v-if="nameNote"
              class="text-xs text-gray-500 dark:text-gray-400"
            >
              {{ nameNote }}
            </p>
            <p
              v-if="conditions"
              class="flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400"
            >
              <UIcon
                name="i-heroicons-information-circle"
                class="h-3.5 w-3.5 shrink-0"
              />
              {{ conditions }}
            </p>
          </div>
        </div>
      </NuxtLink>
      <NuxtLink
        :to="`/${currency}/${rate.slug}`"
        class="hidden shrink-0 self-start pl-11 md:block md:pl-0"
        :aria-label="`Ver detalle de ${getProviderDisplayName(rate)}`"
      >
        <ClientOnly>
          <RateSparkline :values="trendValues" />
        </ClientOnly>
      </NuxtLink>
    </div>

    <template v-else>
      <div
        class="flex flex-col gap-2 md:flex-row md:items-center md:justify-between md:gap-3"
      >
        <div class="flex min-w-0 items-center gap-3">
          <img
            :src="
              getResizedImageUrl(
                rate.logoUrl || rate.logo || '/assets/placeholder.svg',
                32,
              )
            "
            :alt="getProviderDisplayName(rate)"
            width="32"
            height="32"
            class="h-8 w-8 shrink-0 rounded-full"
            loading="lazy"
            decoding="async"
            @error="handleImageError"
          />
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-1.5">
              <h3 class="text-sm font-medium text-gray-900 dark:text-white">
                {{ getProviderDisplayName(rate) }}
              </h3>
              <UBadge v-if="rate.is24x7" color="success" size="xs">
                24/7
              </UBadge>
              <UBadge
                v-else-if="showOffHours"
                color="neutral"
                variant="subtle"
                size="xs"
                icon="i-heroicons-moon"
                :title="hoursTitle"
              >
                Fuera de horario
              </UBadge>
              <UsdTypeBadge
                :usd-type="rate.usdType"
                :slug="rate.slug"
                :name="rate.name"
              />
              <UBadge
                color="warning"
                variant="solid"
                size="xs"
                class="!font-semibold tracking-wide"
              >
                La mejor cotización
              </UBadge>
            </div>
            <p
              v-if="hasValidSpread"
              class="text-xs text-gray-500 dark:text-gray-400"
            >
              Spread: {{ getSpreadPercentage }}%
            </p>
          </div>
        </div>
        <NuxtLink
          :to="`/${currency}/${rate.slug}`"
          class="hidden shrink-0 self-start pl-11 md:block md:pl-0"
          :aria-label="`Ver detalle de ${getProviderDisplayName(rate)}`"
        >
          <ClientOnly>
            <RateSparkline :values="trendValues" />
          </ClientOnly>
        </NuxtLink>
      </div>

      <a
        :href="VOII_BANNER.sponsorUrl"
        target="_blank"
        rel="noopener noreferrer"
        class="voii-banner group relative mt-2 block w-full overflow-hidden rounded-md shadow-sm ring-1 ring-amber-300/70 transition hover:ring-amber-400 dark:ring-amber-600/50"
        aria-label="Banner Banco Voii (mockup)"
        v-bind="voiiBannerHandlers"
      >
        <div
          class="absolute inset-0 bg-gradient-to-r from-[#FFD100] via-[#FFE566] to-[#FFF3B0]"
        />
        <div
          class="absolute inset-0 opacity-[0.12]"
          style="
            background-image: radial-gradient(
              circle at 20% 50%,
              #000 1px,
              transparent 1px
            );
            background-size: 8px 8px;
          "
        />
        <div
          class="relative flex h-full items-center justify-between gap-2 px-2.5 sm:gap-3 sm:px-4"
        >
          <div class="flex min-w-0 flex-1 items-center gap-2 sm:gap-2.5">
            <img
              src="https://api.argentinadatos.com/static/logos/banco-voii.jpg"
              alt="Banco Voii"
              class="h-7 w-7 shrink-0 rounded-full object-cover sm:h-8 sm:w-8"
            />
            <div class="min-w-0 leading-tight">
              <p
                class="truncate text-[11px] font-black uppercase tracking-wide text-zinc-900 sm:text-xs"
              >
                Banco Voii
              </p>
              <p
                class="truncate text-[10px] font-medium text-zinc-800/80 sm:text-[11px]"
              >
                <span class="sm:hidden">Mejor precio en USD</span>
                <span class="hidden sm:inline"
                  >Operá dólares al mejor precio</span
                >
              </p>
            </div>
          </div>
          <span
            class="shrink-0 rounded-full bg-zinc-900 px-2 py-1 text-[10px] font-bold text-[#FFD100] transition group-hover:bg-zinc-800 sm:px-2.5 sm:text-[11px]"
          >
            <span class="sm:hidden">Más →</span>
            <span class="hidden sm:inline">Conocer más →</span>
          </span>
        </div>
      </a>
    </template>
  </div>
</template>

<style scoped>
/* Mobile: alto fijo usable; no forzar ratio 468/60 (aplana el contenido) */
.voii-banner {
  width: 100%;
  height: 52px;
  max-width: 100%;
}

@media (min-width: 640px) {
  .voii-banner {
    width: 468px;
    height: 60px;
    max-width: 468px;
  }
}
</style>
