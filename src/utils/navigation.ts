import { router } from "expo-router";

/**
 * Leaves a pushed screen and returns to the previous route, or falls back to
 * the inventory tab when opened from a deep link with no history to pop.
 */
export const returnToInventory = () => {
  if (router.canGoBack()) {
    router.back();
    return;
  }
  router.replace("/(tabs)");
};

/**
 * Dismisses a multi-step item creation stack (e.g. Inventory -> AddFromLibrary
 * -> CreateItemForm) straight back to the inventory tab.
 */
export const dismissToInventory = () => {
  if (router.canDismiss()) {
    router.dismissTo("/(tabs)");
    return;
  }
  returnToInventory();
};
