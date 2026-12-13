import { isValidCurrency } from "@/lib/currencies-config";

export const useNavigationItems = () => {
  const { getCurrentSection, getFullRoute, getCurrentCurrency } =
    useNavigation();
  const { buildRouteWithState } = useTerminalState();
  const route = useRoute();

  const items = [
    {
      label: "Comparar",
      value: "compare",
      icon: "i-heroicons-arrows-up-down",
    },
    {
      label: "Terminal",
      value: "terminal",
      icon: "i-heroicons-computer-desktop",
    },
    {
      label: "Gráficos",
      value: "charts",
      icon: "i-heroicons-chart-bar",
    },
    {
      label: "Remesas",
      value: "remesas",
      icon: "i-heroicons-banknotes",
    },
  ];

  const getSectionRoute = (section: string) => {
    const currentCurrency = getCurrentCurrency();
    const basePath = getFullRoute(section, currentCurrency);

    // Load saved state from localStorage when navigating to terminal section
    if (section === "terminal") {
      return buildRouteWithState(basePath, currentCurrency);
    }

    return basePath;
  };

  // `getCurrentSection` falls back to "compare" for any other page (MCP, Datos Abiertos…);
  // the Comparar tab is only active on the home page and the currency pages.
  const isComparePage = () => {
    const first = route.path.split("/").filter(Boolean)[0];
    return !first || first === "usd-ccl" || isValidCurrency(first);
  };

  const isActive = (value: string) => {
    if (value === "compare") return isComparePage();
    return getCurrentSection() === value;
  };

  const navigationItems = computed(() => {
    return items.map((item) => ({
      ...item,
      to: getSectionRoute(item.value),
      active: isActive(item.value),
    }));
  });

  return {
    items,
    navigationItems,
    getSectionRoute,
    isActive,
  };
};
