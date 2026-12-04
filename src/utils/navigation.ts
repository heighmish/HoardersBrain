import type { AppDatabase } from "@/db/DatabaseProvider";
import { hasItemTemplates } from "@/db/repositories";
import { router } from "expo-router";

/**
 * Opens the library picker when templates exist, otherwise the plain item form.
 * Reads the database directly so callers never need to pass a `hasTemplates`
 * prop down shared inventory components.
 */
export const openAddItemFlow = (db: AppDatabase, storageId?: number): void => {
  const pathname = hasItemTemplates(db) ? "/AddFromLibrary" : "/CreateItemForm";
  if (storageId !== undefined) {
    router.push({ pathname, params: { storageId } });
    return;
  }
  router.push(pathname);
};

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
