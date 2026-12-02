import { router } from "expo-router";

/**
 * Leaves a full-screen form and lands back on the inventory tab, even when the
 * screen was opened from a deep link or via an intermediate picker screen.
 */
export const returnToInventory = () => {
  if (router.canDismiss()) {
    router.dismissTo("/(tabs)");
    return;
  }
  if (router.canGoBack()) {
    router.back();
    return;
  }
  router.replace("/(tabs)");
};
