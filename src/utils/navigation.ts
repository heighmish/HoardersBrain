import { router } from "expo-router";

/**
 * Leaves a full-screen form and lands back on the inventory tab, even when the
 * screen was opened from a deep link and has no history to pop.
 */
export const returnToInventory = () => {
  if (router.canGoBack()) {
    router.back();
    return;
  }
  router.replace("/(tabs)");
};
