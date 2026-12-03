<script setup lang="ts">
import { getProviderDisplayName } from "@/lib/provider-display";
import { getProviderConditions } from "@/lib/provider-conditions";
import { getResizedImageUrl } from "@/lib/image-url";
import {
  formatTradingHoursTitle,
  isProviderOffHours,
  resolveTradingHours,
} from "@/lib/trading-hours";
import { resolveComponent } from "vue";
import type { ExchangeRate } from "@/lib/types";

interface Props {
  title: string;
  icon: string;
  iconClass: string;
  data: ExchangeRate | ExchangeRate[] | null;
  value: number;
  currency: string;
  offHours?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  offHours: false,
});
const NuxtLink = resolveComponent("NuxtLink");
const { marketMode } = useMarketMode();

function providerOffHours(provider: ExchangeRate): boolean {
  return (
    props.currency === "usd" &&
    isProviderOffHours(provider, { marketMode: marketMode.value })
  );
}

function providerHoursTitle(provider: ExchangeRate): string | undefined {
  const hours = resolveTradingHours(provider);
  return hours ? formatTradingHoursTitle(hours) : undefined;
}

const handleImageError = (event: Event) => {
  const img = event.target as HTMLImageElement;
  img.src = "/placeholder.svg";
};

const providers = computed(() => {
  if (!props.data) return [];
  return Array.isArray(props.data) ? props.data : [props.data];
});

const hasMultipleProviders = computed(() => providers.value.length > 1);
const singleProviderPath = computed(() => {
  const provider = providers.value[0];

  if (hasMultipleProviders.value || !provider?.url) return null;

  return `/${props.currency}/${provider.slug}`;
});
</script>

<template>
  <UCard
    :class="[
      singleProviderPath
        ? 'hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-all flex-1'
        : '',
    ]"
    :ui="{
      body: '!p-0 h-full',
    }"
  >
    <!--    <NuxtLink :to="`/${currency}/${data?.slug}`" class="block">-->
    <component
      :is="singleProviderPath ? NuxtLink : 'div'"
      v-bind="singleProviderPath ? { to: singleProviderPath } : {}"
      :class="[!hasMultipleProviders ? 'p-4 sm:p-6' : '']"
      class="block h-full"
    >
      <div
        :class="[hasMultipleProviders ? 'pt-4 px-4 sm:pt-6 sm:px-6' : '']"
        class="flex items-center justify-between mb-4"
      >
        <div class="flex items-center space-x-2">
          <UIcon :name="icon" :class="iconClass" />
          <h2 class="text-sm font-medium text-zinc-900 dark:text-white">
            {{ title }}
          </h2>
        </div>
        <UIcon
          v-if="!hasMultipleProviders"
          name="i-heroicons-chevron-right-solid"
          class="w-4 h-4 text-zinc-400"
        />
      </div>
      <div class="space-y-2">
        <div
          :class="[hasMultipleProviders ? 'px-4 sm:px-6' : '']"
          class="text-2xl font-bold text-zinc-900 dark:text-white"
        >
          <USkeleton v-if="providers.length === 0" class="h-8 w-32" />
          <template v-else>
            ${{
              value.toLocaleString("es-AR", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })
            }}
          </template>
        </div>

        <div v-if="hasMultipleProviders" class="space-y-2">
          <NuxtLink
            v-for="provider in providers"
            :key="provider.slug"
            :to="`/${currency}/${provider.slug}`"
            class="flex items-center space-x-2 p-2 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors group"
          >
            <img
              :src="
                getResizedImageUrl(
                  provider.logoUrl || provider.logo || '/placeholder.svg',
                  24,
                )
              "
              :alt="getProviderDisplayName(provider)"
              width="24"
              height="24"
              class="w-6 h-6 rounded-full flex-shrink-0"
              loading="lazy"
              decoding="async"
              @error="handleImageError"
            />
            <span
              class="text-sm font-medium text-zinc-600 dark:text-zinc-400 group-hover:text-zinc-900 dark:group-hover:text-white"
            >
              {{ getProviderDisplayName(provider) }}
            </span>
            <UBadge v-if="provider?.is24x7" color="success" size="xs">
              24/7
            </UBadge>
            <UBadge
              v-else-if="providerOffHours(provider)"
              color="neutral"
              variant="subtle"
              size="xs"
              icon="i-heroicons-moon"
              :title="providerHoursTitle(provider)"
            >
              Fuera de horario
            </UBadge>
            <UsdTypeBadge
              :usd-type="provider?.usdType"
              :slug="provider?.slug"
              :name="provider?.name"
            />
            <ConditionsBadge v-if="getProviderConditions(provider)" />
            <span class="flex-1" />
            <UIcon
              name="i-heroicons-chevron-right-solid"
              class="w-4 h-4 text-zinc-400"
            />
          </NuxtLink>
        </div>

        <div v-else-if="providers.length === 1" class="space-y-1">
          <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
            <img
              :src="
                getResizedImageUrl(
                  providers[0].logoUrl ||
                    providers[0].logo ||
                    '/placeholder.svg',
                  24,
                )
              "
              :alt="getProviderDisplayName(providers[0])"
              width="24"
              height="24"
              class="w-6 h-6 shrink-0 rounded-full"
              loading="lazy"
              decoding="async"
              @error="handleImageError"
            />
            <span class="text-sm font-medium text-zinc-600 dark:text-zinc-400">
              {{ getProviderDisplayName(providers[0]) }}
            </span>
            <UBadge v-if="providers[0]?.is24x7" color="success" size="xs">
              24/7
            </UBadge>
            <UBadge
              v-else-if="providerOffHours(providers[0])"
              color="neutral"
              variant="subtle"
              size="xs"
              icon="i-heroicons-moon"
              :title="providerHoursTitle(providers[0])"
            >
              Fuera de horario
            </UBadge>
            <UsdTypeBadge
              :usd-type="providers[0]?.usdType"
              :slug="providers[0]?.slug"
              :name="providers[0]?.name"
            />
            <ConditionsBadge v-if="getProviderConditions(providers[0])" />
          </div>
          <p
            v-if="getProviderConditions(providers[0])"
            class="flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400"
          >
            <UIcon
              name="i-heroicons-information-circle"
              class="h-3.5 w-3.5 shrink-0"
            />
            {{ getProviderConditions(providers[0]) }}
          </p>
        </div>

        <div v-else class="flex items-center space-x-2">
          <USkeleton class="h-6 w-6 rounded-full" />
          <USkeleton class="h-5 w-24" />
        </div>
      </div>
    </component>
  </UCard>
</template>
