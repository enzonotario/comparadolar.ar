import type { CurrencyType, UsdProviderType } from "~/lib/types";
import { API_BASE_URL } from "~/lib/types";
import { hasDifferentServerKey, urlBase64ToUint8Array } from "~/lib/web-push";

const STORAGE_KEY = "comparadolar:top3-notifications";
/** Baseline used by the old client-side polling; the server tracks it now. */
const LEGACY_LAST_TOP3_KEY = "comparadolar:last-top3";
const SERVICE_WORKER_TIMEOUT_MS = 10_000;

export type Top3NotificationMode = "buy" | "sell" | "both";
export type Top3DeliveryMode = "combined" | "separate";

/** Result of trying to turn alerts on. */
export type Top3EnableResult = "enabled" | "denied" | "unavailable" | "error";

export const PUSH_USD_TYPES: UsdProviderType[] = [
  "Oficial",
  "MEP",
  "CCL",
  "Cripto",
];

const DEFAULT_USD_TYPES: UsdProviderType[] = ["Oficial", "MEP"];

interface Top3NotificationPreferences {
  enabled: boolean;
  currencies: CurrencyType[];
  notifyOn: Top3NotificationMode;
  usdTypes: UsdProviderType[];
  deliveryMode: Top3DeliveryMode;
}

const DEFAULT_PREFERENCES: Top3NotificationPreferences = {
  enabled: false,
  currencies: ["usd"],
  notifyOn: "both",
  usdTypes: [...DEFAULT_USD_TYPES],
  deliveryMode: "combined",
};

let vapidKeyPromise: Promise<string> | null = null;

class PushUnavailableError extends Error {}

function normalizeUsdTypes(value: unknown): UsdProviderType[] {
  if (!Array.isArray(value)) return [...DEFAULT_USD_TYPES];
  const unique = new Set<UsdProviderType>();
  for (const item of value) {
    if (typeof item === "string" && PUSH_USD_TYPES.includes(item as UsdProviderType)) {
      unique.add(item as UsdProviderType);
    }
  }
  return unique.size > 0 ? [...unique] : [...DEFAULT_USD_TYPES];
}

function normalizeDeliveryMode(value: unknown): Top3DeliveryMode {
  return value === "separate" ? "separate" : "combined";
}

function loadPreferences(): Top3NotificationPreferences {
  if (!import.meta.client) return DEFAULT_PREFERENCES;

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;

    const parsed = JSON.parse(raw) as Partial<Top3NotificationPreferences>;
    return {
      ...DEFAULT_PREFERENCES,
      ...parsed,
      currencies: Array.isArray(parsed.currencies)
        ? parsed.currencies
        : DEFAULT_PREFERENCES.currencies,
      usdTypes: normalizeUsdTypes(parsed.usdTypes),
      deliveryMode: normalizeDeliveryMode(parsed.deliveryMode),
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

function savePreferences(preferences: Top3NotificationPreferences) {
  if (!import.meta.client) return;
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      enabled: Boolean(preferences.enabled),
      currencies: [...preferences.currencies],
      notifyOn: preferences.notifyOn,
      usdTypes: [...preferences.usdTypes],
      deliveryMode: preferences.deliveryMode,
    }),
  );
}

async function serviceWorkerRegistration(): Promise<ServiceWorkerRegistration> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error("Service worker not ready")),
      SERVICE_WORKER_TIMEOUT_MS,
    );
  });

  try {
    return await Promise.race([navigator.serviceWorker.ready, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Top 3 alerts delivered by Web Push: the API (api.comparadolar.ar) detects
 * ranking changes and pushes them, so alerts arrive with the app closed.
 */
export function useTop3Notifications() {
  const config = useRuntimeConfig();
  const apiBase = String(config.public.pushApiBaseUrl || API_BASE_URL).replace(
    /\/+$/,
    "",
  );

  const preferences = useState<Top3NotificationPreferences>(
    "top3-notifications:preferences",
    () => DEFAULT_PREFERENCES,
  );
  const permission = useState<NotificationPermission>(
    "top3-notifications:permission",
    () => "default",
  );
  /** null = not probed yet; false = API without push (e.g. 503). */
  const pushAvailable = useState<boolean | null>(
    "top3-notifications:push-available",
    () => null,
  );
  const isSyncing = useState("top3-notifications:is-syncing", () => false);

  const supportsPush = computed(
    () =>
      import.meta.client &&
      "Notification" in window &&
      "serviceWorker" in navigator &&
      "PushManager" in window,
  );

  const supportsNotifications = computed(
    () => supportsPush.value && pushAvailable.value !== false,
  );

  const enabledCurrencies = computed(
    () => new Set(preferences.value.currencies),
  );

  const enabledUsdTypes = computed(() => new Set(preferences.value.usdTypes));

  const fetchVapidKey = () => {
    if (!vapidKeyPromise) {
      vapidKeyPromise = $fetch<{ publicKey?: string }>(
        `${apiBase}/push/vapid-public-key`,
      )
        .then((response) => {
          if (!response?.publicKey) throw new PushUnavailableError();
          return response.publicKey;
        })
        .catch(() => {
          vapidKeyPromise = null;
          throw new PushUnavailableError();
        });
    }
    return vapidKeyPromise;
  };

  const ensurePushSubscription = async (publicKey: string) => {
    const serverKey = urlBase64ToUint8Array(publicKey);
    const registration = await serviceWorkerRegistration();
    let subscription = await registration.pushManager.getSubscription();

    if (
      subscription &&
      hasDifferentServerKey(
        subscription.options.applicationServerKey,
        serverKey,
      )
    ) {
      await subscription.unsubscribe().catch(() => false);
      subscription = null;
    }

    return (
      subscription ??
      (await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: serverKey,
      }))
    );
  };

  /** Creates (or reuses) the browser subscription and sends it with the preferences. */
  const syncSubscription = async () => {
    const publicKey = await fetchVapidKey();
    pushAvailable.value = true;
    const subscription = await ensurePushSubscription(publicKey);

    await $fetch(`${apiBase}/push/subscribe`, {
      method: "POST",
      body: {
        subscription: subscription.toJSON(),
        preferences: {
          currencies: [...preferences.value.currencies],
          notifyOn: preferences.value.notifyOn,
          usdTypes: [...preferences.value.usdTypes],
          deliveryMode: preferences.value.deliveryMode,
        },
      },
    });
  };

  const removeSubscription = async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    const subscription = await registration?.pushManager.getSubscription();
    if (!subscription) return;

    await $fetch(`${apiBase}/push/unsubscribe`, {
      method: "POST",
      body: { endpoint: subscription.endpoint },
    }).catch((error) => {
      console.warn("No se pudo dar de baja la suscripción push", error);
    });
    await subscription.unsubscribe().catch(() => false);
  };

  const updatePreferences = (next: Partial<Top3NotificationPreferences>) => {
    preferences.value = { ...preferences.value, ...next };
    savePreferences(preferences.value);
  };

  const enable = async (): Promise<Top3EnableResult> => {
    if (!supportsPush.value) return "unavailable";
    if (isSyncing.value) return "error";
    isSyncing.value = true;

    try {
      // Check the API first so we never ask for permission when push is off.
      await fetchVapidKey();
      pushAvailable.value = true;

      const result =
        Notification.permission === "granted"
          ? "granted"
          : await Notification.requestPermission();
      permission.value = result;
      if (result !== "granted") return "denied";

      await syncSubscription();
      updatePreferences({ enabled: true });
      return "enabled";
    } catch (error) {
      if (error instanceof PushUnavailableError) {
        pushAvailable.value = false;
        return "unavailable";
      }
      console.warn("No se pudieron activar las notificaciones push", error);
      return "error";
    } finally {
      isSyncing.value = false;
    }
  };

  const disable = async () => {
    isSyncing.value = true;
    try {
      updatePreferences({ enabled: false });
      if (supportsPush.value) await removeSubscription();
    } finally {
      isSyncing.value = false;
    }
  };

  /** Re-sends preferences after a change; returns false if the API rejected it. */
  const resyncIfEnabled = async () => {
    if (!preferences.value.enabled || permission.value !== "granted") {
      return true;
    }
    try {
      await syncSubscription();
      return true;
    } catch (error) {
      if (error instanceof PushUnavailableError) pushAvailable.value = false;
      console.warn("No se pudieron actualizar las alertas push", error);
      return false;
    }
  };

  const requestPermission = () => enable();

  const setEnabled = async (
    enabled: boolean,
  ): Promise<Top3EnableResult | undefined> => {
    if (enabled) return enable();
    await disable();
    return undefined;
  };

  const toggleCurrency = async (currency: CurrencyType) => {
    const selected = new Set(preferences.value.currencies);

    if (selected.has(currency)) {
      selected.delete(currency);
    } else {
      selected.add(currency);
    }

    updatePreferences({ currencies: Array.from(selected) });
    return resyncIfEnabled();
  };

  const toggleUsdType = async (usdType: UsdProviderType) => {
    const selected = new Set(preferences.value.usdTypes);

    if (selected.has(usdType)) {
      if (selected.size <= 1) return true;
      selected.delete(usdType);
    } else {
      selected.add(usdType);
    }

    updatePreferences({ usdTypes: Array.from(selected) as UsdProviderType[] });
    return resyncIfEnabled();
  };

  const setNotifyOn = async (notifyOn: Top3NotificationMode) => {
    updatePreferences({ notifyOn });
    return resyncIfEnabled();
  };

  const setDeliveryMode = async (deliveryMode: Top3DeliveryMode) => {
    updatePreferences({ deliveryMode });
    return resyncIfEnabled();
  };

  /**
   * Asks the API to replay the last real Top 3 alert(s) stored for this
   * subscription. Requires an active push subscription and at least one prior send.
   */
  const sendTestNotification = async (): Promise<boolean> => {
    if (Notification.permission !== "granted") return false;
    if (!supportsPush.value) return false;

    try {
      if (!preferences.value.enabled) {
        const result = await enable();
        if (result !== "enabled") return false;
      } else {
        await syncSubscription();
      }

      const registration = await serviceWorkerRegistration();
      const subscription = await registration.pushManager.getSubscription();
      if (!subscription) return false;

      await $fetch(`${apiBase}/push/test`, {
        method: "POST",
        body: { endpoint: subscription.endpoint },
      });
      return true;
    } catch (error) {
      if (error instanceof PushUnavailableError) pushAvailable.value = false;
      console.warn("No se pudo enviar la notificación de prueba", error);
      return false;
    }
  };

  if (import.meta.client) {
    onMounted(() => {
      preferences.value = loadPreferences();
      permission.value =
        "Notification" in window ? Notification.permission : "denied";
      localStorage.removeItem(LEGACY_LAST_TOP3_KEY);

      // Keep the server in sync (new key, expired subscription, old clients
      // that only had local alerts).
      if (supportsPush.value && preferences.value.enabled) {
        void resyncIfEnabled();
      }
    });
  }

  return {
    preferences,
    permission: readonly(permission),
    supportsNotifications,
    enabledCurrencies,
    enabledUsdTypes,
    isSyncing: readonly(isSyncing),
    requestPermission,
    setEnabled,
    toggleCurrency,
    toggleUsdType,
    setNotifyOn,
    setDeliveryMode,
    sendTestNotification,
  };
}
