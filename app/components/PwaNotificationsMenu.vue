<script setup lang="ts">
import { currencies } from "~/lib/currencies-config";
import type { UsdProviderType } from "~/lib/types";
import type {
  Top3DeliveryMode,
  Top3EnableResult,
  Top3NotificationMode,
} from "~/composables/useTop3Notifications";
import { PUSH_USD_TYPES } from "~/composables/useTop3Notifications";

const {
  canInstall,
  isInstalled,
  serviceWorkerReady,
  serviceWorkerSupported,
  updateAvailable,
  install,
  applyUpdate,
} = usePwaInstall();
const {
  preferences,
  permission,
  supportsNotifications,
  enabledCurrencies,
  enabledUsdTypes,
  isSyncing,
  requestPermission,
  setEnabled,
  toggleCurrency,
  toggleUsdType,
  setNotifyOn,
  setDeliveryMode,
  sendTestNotification,
} = useTop3Notifications();

const toast = useToast();
const {
  trackPwaInstall,
  trackNotificationSubscription,
  trackNotificationTest,
} = useAnalytics();

const open = ref(false);

const handleInstallClick = async () => {
  const outcome = await install();
  if (outcome) trackPwaInstall(outcome, "notifications-menu");
};

const notifyModes: Array<{ value: Top3NotificationMode; label: string }> = [
  { value: "both", label: "Compra y venta" },
  { value: "buy", label: "Solo compra" },
  { value: "sell", label: "Solo venta" },
];

const deliveryModes: Array<{ value: Top3DeliveryMode; label: string }> = [
  { value: "combined", label: "Una sola (compra y venta juntas)" },
  { value: "separate", label: "Separadas (una por lado)" },
];

const statusLabel = computed(() => {
  if (!supportsNotifications.value) return "No soportadas";
  if (permission.value === "granted" && preferences.value.enabled)
    return "Activas";
  if (permission.value === "denied") return "Bloqueadas";
  return "Inactivas";
});

const statusColor = computed<"success" | "error" | "neutral">(() => {
  if (permission.value === "granted" && preferences.value.enabled)
    return "success";
  if (permission.value === "denied") return "error";
  return "neutral";
});

const iconName = computed(() =>
  preferences.value.enabled ? "i-lucide-bell-ring" : "i-lucide-bell",
);

const showUsdTypes = computed(() => enabledCurrencies.value.has("usd"));

const notifyEnableResult = (result: Top3EnableResult) => {
  if (result === "unavailable") {
    toast.add({
      title: "Alertas no disponibles",
      description:
        "Tu navegador o el servicio de alertas no admiten notificaciones push en este momento.",
      color: "warning",
      icon: "i-lucide-bell-off",
    });
  } else if (result === "error") {
    toast.add({
      title: "No se pudieron activar las alertas",
      description: "Intenta de nuevo en unos minutos.",
      color: "error",
      icon: "i-lucide-bell-off",
    });
  }
};

const notifySyncResult = (ok: boolean) => {
  if (ok) return;
  toast.add({
    title: "No se pudieron guardar los cambios",
    description: "Intenta de nuevo en unos minutos.",
    color: "error",
    icon: "i-lucide-bell-off",
  });
};

const handleEnableClick = async () => {
  if (preferences.value.enabled && permission.value === "granted") {
    const followed = [...enabledCurrencies.value];
    await setEnabled(false);
    trackNotificationSubscription("unsubscribe", followed);
    return;
  }

  const result = await requestPermission();
  if (result === "enabled") {
    trackNotificationSubscription("subscribe", enabledCurrencies.value);
  }
  notifyEnableResult(result);
};

const handleModeChange = async (event: Event) => {
  const value = (event.target as HTMLSelectElement)
    .value as Top3NotificationMode;
  notifySyncResult(await setNotifyOn(value));
};

const handleDeliveryModeChange = async (event: Event) => {
  const value = (event.target as HTMLSelectElement).value as Top3DeliveryMode;
  notifySyncResult(await setDeliveryMode(value));
};

const handleCurrencyChange = async (
  currency: (typeof currencies)[number]["value"],
) => {
  const active = preferences.value.enabled && permission.value === "granted";
  const ok = await toggleCurrency(currency);
  if (active && ok) {
    trackNotificationSubscription(
      enabledCurrencies.value.has(currency) ? "subscribe" : "unsubscribe",
      [currency],
    );
  }
  notifySyncResult(ok);
};

const handleUsdTypeChange = async (usdType: UsdProviderType) => {
  notifySyncResult(await toggleUsdType(usdType));
};

const handleTestClick = async () => {
  if (permission.value === "denied") {
    toast.add({
      title: "Notificaciones bloqueadas",
      description:
        "Habilitalas desde los permisos del navegador para probarlas.",
      color: "error",
      icon: "i-lucide-bell-off",
    });
    return;
  }

  if (enabledCurrencies.value.size === 0) {
    toast.add({
      title: "Elegí al menos una moneda",
      description: "La prueba reenvía la última alerta de las monedas que seguís.",
      color: "warning",
      icon: "i-lucide-bell-off",
    });
    return;
  }

  const ok = await sendTestNotification();
  trackNotificationTest(ok ? "sent" : "failed");

  if (!ok) {
    toast.add({
      title: "No se pudo enviar la prueba",
      description:
        "Activá las alertas y esperá al menos un cambio del Top 3 para poder reenviar la última.",
      color: "error",
      icon: "i-lucide-bell-off",
    });
    return;
  }

  toast.add({
    title: "Prueba enviada",
    description: "Es la última alerta real que te llegó, reenviada tal cual.",
    color: "success",
    icon: "i-lucide-check",
  });
};
</script>

<template>
  <UModal
    v-model:open="open"
    title="App y alertas Top 3"
    description="Recibí avisos si cambia el ranking de compra o venta."
    :ui="{ content: 'sm:max-w-xl' }"
  >
    <UButton
      class="h-7"
      color="neutral"
      :variant="preferences.enabled ? 'soft' : 'ghost'"
      square
      :icon="iconName"
      aria-label="Configurar PWA y notificaciones"
    />

    <template #body>
      <div class="space-y-4 text-sm text-zinc-700 dark:text-zinc-200">
        <div class="flex items-start justify-between gap-3">
          <p class="text-xs text-zinc-500 dark:text-zinc-400">
            Estado de las alertas push en este dispositivo.
          </p>
          <UBadge :color="statusColor" variant="soft" size="xs">
            {{ statusLabel }}
          </UBadge>
        </div>

        <div
          class="space-y-2 rounded-lg border border-zinc-200 p-3 dark:border-zinc-800"
        >
          <div class="flex items-center justify-between gap-3">
            <div>
              <p class="font-medium">Instalar app</p>
              <p class="text-xs text-zinc-500 dark:text-zinc-400">
                Abrí ComparaDólar como PWA desde el escritorio.
              </p>
            </div>
            <UButton
              v-if="updateAvailable"
              size="xs"
              color="primary"
              variant="soft"
              icon="i-lucide-refresh-cw"
              @click="applyUpdate"
            >
              Actualizar
            </UButton>
            <UButton
              v-else-if="canInstall"
              size="xs"
              color="primary"
              variant="soft"
              @click="handleInstallClick"
            >
              Instalar
            </UButton>
            <UBadge
              v-else-if="isInstalled"
              color="success"
              variant="soft"
              size="xs"
            >
              Instalada
            </UBadge>
          </div>
          <p
            v-if="updateAvailable"
            class="text-xs text-teal-700 dark:text-teal-300"
          >
            Hay una nueva versión disponible. Actualizá para tomar el último
            deploy.
          </p>
          <p
            v-else-if="!canInstall && !isInstalled"
            class="text-xs text-zinc-500 dark:text-zinc-400"
          >
            Si tu navegador lo permite, usá “Agregar a pantalla de inicio”.
          </p>
        </div>

        <div
          class="space-y-3 rounded-lg border border-zinc-200 p-3 dark:border-zinc-800"
        >
          <div class="flex items-center justify-between gap-3">
            <div>
              <p class="font-medium">Notificaciones</p>
              <p class="text-xs text-zinc-500 dark:text-zinc-400">
                Te avisamos aunque tengas la app cerrada.
              </p>
            </div>
            <UButton
              size="xs"
              :color="preferences.enabled ? 'error' : 'primary'"
              variant="soft"
              :loading="isSyncing"
              :disabled="!supportsNotifications || permission === 'denied'"
              @click="handleEnableClick"
            >
              {{ preferences.enabled ? "Pausar" : "Activar" }}
            </UButton>
          </div>

          <div
            v-if="permission === 'denied'"
            class="rounded-md bg-red-50 p-2 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-200"
          >
            El navegador bloqueó las notificaciones. Habilitalas desde los
            permisos del sitio.
          </div>

          <label class="block space-y-1">
            <span class="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Avisar cuando cambie
            </span>
            <select
              class="w-full rounded-md border border-zinc-200 bg-white px-2 py-1.5 text-sm dark:border-zinc-800 dark:bg-zinc-950"
              :value="preferences.notifyOn"
              @change="handleModeChange"
            >
              <option
                v-for="mode in notifyModes"
                :key="mode.value"
                :value="mode.value"
              >
                {{ mode.label }}
              </option>
            </select>
          </label>

          <label
            v-if="preferences.notifyOn === 'both'"
            class="block space-y-1"
          >
            <span class="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Cómo enviar el Top 3
            </span>
            <select
              class="w-full rounded-md border border-zinc-200 bg-white px-2 py-1.5 text-sm dark:border-zinc-800 dark:bg-zinc-950"
              :value="preferences.deliveryMode"
              @change="handleDeliveryModeChange"
            >
              <option
                v-for="mode in deliveryModes"
                :key="mode.value"
                :value="mode.value"
              >
                {{ mode.label }}
              </option>
            </select>
          </label>

          <div class="space-y-2">
            <p class="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Monedas
            </p>
            <div class="grid grid-cols-2 gap-2">
              <label
                v-for="currency in currencies"
                :key="currency.value"
                class="flex cursor-pointer items-center gap-2 rounded-md border border-zinc-200 px-2 py-1.5 dark:border-zinc-800"
              >
                <input
                  type="checkbox"
                  class="size-3.5 accent-teal-500"
                  :checked="enabledCurrencies.has(currency.value)"
                  @change="handleCurrencyChange(currency.value)"
                />
                <UIcon :name="currency.icon" class="size-4" />
                <span>{{ currency.label }}</span>
              </label>
            </div>
          </div>

          <div v-if="showUsdTypes" class="space-y-2">
            <p class="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Tipos de USD
            </p>
            <div class="grid grid-cols-2 gap-2">
              <label
                v-for="usdType in PUSH_USD_TYPES"
                :key="usdType"
                class="flex cursor-pointer items-center gap-2 rounded-md border border-zinc-200 px-2 py-1.5 dark:border-zinc-800"
              >
                <input
                  type="checkbox"
                  class="size-3.5 accent-teal-500"
                  :checked="enabledUsdTypes.has(usdType)"
                  @change="handleUsdTypeChange(usdType)"
                />
                <span>{{ usdType }}</span>
              </label>
            </div>
            <p class="text-xs text-zinc-500 dark:text-zinc-400">
              Por defecto solo Oficial y MEP.
            </p>
          </div>

          <div class="flex items-center justify-between gap-2 pt-1">
            <span class="text-xs text-zinc-500 dark:text-zinc-400">
              SW:
              {{
                serviceWorkerSupported
                  ? serviceWorkerReady
                    ? "listo"
                    : "registrando…"
                  : "no soportado"
              }}
            </span>
            <UButton
              size="xs"
              color="neutral"
              variant="outline"
              :disabled="
                enabledCurrencies.size === 0 || permission === 'denied'
              "
              @click="handleTestClick"
            >
              Probar ahora
            </UButton>
          </div>
        </div>
      </div>
    </template>
  </UModal>
</template>
