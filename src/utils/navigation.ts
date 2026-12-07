import type { AppDatabase } from "@/db/DatabaseProvider";
import { hasItemTemplates } from "@/db/repositories";
import { router } from "expo-router";
import type { Href } from "expo-router";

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
 * Leaves the current screen, replacing it with `fallback` when there is no
 * history to pop.
 */
export const goBackOr = (fallback: Href): void => {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace(fallback);
  }
};

/**
 * Leaves a pushed screen and returns to the previous route, or falls back to
 * the inventory tab when opened from a deep link with no history to pop.
 */
export const returnToInventory = (): void => goBackOr("/(tabs)");

/**
 * Dismisses a multi-step item creation stack (e.g. Inventory -> AddFromLibrary
 * -> CreateItemForm) straight back to the inventory tab.
 */
export const dismissToInventory = (): void => {
  if (router.canDismiss()) {
    router.dismissTo("/(tabs)");
    return;
  }
  returnToInventory();
};

/** Opens the item form, optionally seeded from a container, template, or name. */
export const openItemForm = (params?: {
  storageId?: number;
  templateId?: number;
  initialName?: string;
}): void => {
  router.push({
    pathname: "/CreateItemForm",
    params: {
      ...(params?.storageId === undefined
        ? {}
        : { storageId: String(params.storageId) }),
      ...(params?.templateId === undefined
        ? {}
        : { templateId: String(params.templateId) }),
      ...(params?.initialName === undefined
        ? {}
        : { initialName: params.initialName }),
    },
  });
};

/** Opens the template editor; without an id it starts a new template. */
export const openTemplateEditor = (templateId?: number): void => {
  router.push({
    pathname: "/CreateItemForm",
    params: {
      mode: "template",
      ...(templateId === undefined ? {} : { templateId: String(templateId) }),
    },
  });
};
