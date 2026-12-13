import type {
  ActiveTagChip,
  InventoryRow,
  TagFilterChip,
} from "@/components/inventory/types";
import {
  INVENTORY_COLUMNS_BY_KEY,
  isColumnVisible,
} from "@/constants/inventoryColumns";
import type { AttributeDefinition, Item, Storage, Tag } from "@/db/schema";
import type { LiveListResult } from "@/hooks/queryState";
import type {
  ContainerScopeState,
  InventoryViewScope,
} from "@/hooks/useInventoryUiState";
import type { InventoryDisplayPrefs } from "@/stores/InventoryDisplayContext";
import {
  CurrencySystem,
  formatBaseInPrimary,
  sumItemBaseValue,
} from "@/utils/currency";
import {
  itemMatchesFilter,
  parseAttributeFilterToken,
} from "@/utils/inventoryFilter";
import type { TagFilterToken } from "@/utils/inventoryFilter";
import type { InventorySortState } from "@/utils/inventorySort";
import { sortInventoryItems } from "@/utils/inventorySort";
import { testIDSlug } from "@/utils/text";

const DEFAULT_VISIBLE_LIMIT = 5;
const CONTAINER_PAGE_SIZE = 50;

interface InventoryViewInput {
  prefs: InventoryDisplayPrefs;
  sort: InventorySortState | null;
  tagFilters: readonly TagFilterToken[];
  containers: Record<InventoryViewScope, ContainerScopeState>;
  effectiveQuery: string;
  storageLocations: LiveListResult<Storage>;
  allItems: LiveListResult<Item>;
  allTags: readonly Tag[];
  allAttributes: readonly AttributeDefinition[];
  tagsByItemId: ReadonlyMap<number, Tag[]>;
  currencySystem: CurrencySystem;
}

interface InventoryViewModel {
  rows: InventoryRow[];
  effectiveSort: InventorySortState | null;
  scope: InventoryViewScope;
  isFiltering: boolean;
  activeTagChips: ActiveTagChip[];
  tagFilterChips: TagFilterChip[];
}

interface BuildRowsInput {
  prefs: InventoryDisplayPrefs;
  containers: Record<InventoryViewScope, ContainerScopeState>;
  scope: InventoryViewScope;
  isFiltering: boolean;
  effectiveSort: InventorySortState | null;
  filteredItems: readonly Item[];
  itemsByContainer: ReadonlyMap<number, Item[]>;
  visibleContainers: readonly Storage[];
  containerById: ReadonlyMap<number, Storage>;
  currencySystem: CurrencySystem;
  isReady: boolean;
}

const headerValueLabel = (
  system: CurrencySystem,
  items: readonly Item[],
): string | null => {
  const base = sumItemBaseValue(system, items);
  return base > 0 ? formatBaseInPrimary(system, base) : null;
};

const buildInventoryRows = ({
  prefs,
  containers,
  scope,
  isFiltering,
  effectiveSort,
  filteredItems,
  itemsByContainer,
  visibleContainers,
  containerById,
  currencySystem,
  isReady,
}: BuildRowsInput): InventoryRow[] => {
  const rows: InventoryRow[] = [];

  if (prefs.flatView) {
    if (!isReady) {
      return rows;
    }
    const sortedItems = sortInventoryItems(
      filteredItems,
      effectiveSort,
      currencySystem,
    );
    // A filtered empty list belongs to ListEmptyComponent; only an unfiltered
    // empty inventory shows the "All items" card with "No items".
    if (sortedItems.length === 0 && isFiltering) {
      return rows;
    }
    rows.push({
      key: "all-items-header",
      type: "all-items-header",
      itemCount: sortedItems.length,
      valueLabel: headerValueLabel(currencySystem, sortedItems),
    });
    sortedItems.forEach((item, i) => {
      const isLastItem = i === sortedItems.length - 1;
      rows.push({
        key: `item-${item.item_id}`,
        type: "item",
        item,
        isLastItem,
        isCardEnd: isLastItem,
        containerName: containerById.get(item.storage_location_id)?.name,
      });
    });
    return rows;
  }

  const scopeUi = containers[scope];

  for (const storage of visibleContainers) {
    const storageId = storage.storage_location_id;
    const items = sortInventoryItems(
      itemsByContainer.get(storageId) ?? [],
      effectiveSort,
      currencySystem,
    );
    const isCollapsed = isFiltering
      ? Boolean(scopeUi.collapsed[storageId])
      : (scopeUi.collapsed[storageId] ?? !storage.carrying);

    const contentsWeight = items.reduce(
      (sum, item) => sum + item.weight * item.quantity,
      0,
    );
    const effectiveWeight = storage.is_fixed_weight
      ? storage.weight
      : storage.weight + contentsWeight;

    rows.push({
      key: `header-${storageId}`,
      type: "container-header",
      storage,
      itemCount: items.length,
      effectiveWeight,
      valueLabel: headerValueLabel(currencySystem, items),
      isCollapsed,
    });

    if (isCollapsed || items.length === 0) {
      continue;
    }

    const baseLimit = isFiltering ? CONTAINER_PAGE_SIZE : DEFAULT_VISIBLE_LIMIT;
    const extraPages = scopeUi.extraPages[storageId] ?? 0;
    const visibleLimit = baseLimit + extraPages * CONTAINER_PAGE_SIZE;
    const visibleItems = items.slice(0, visibleLimit);
    const remainingCount = items.length - visibleItems.length;
    const nextPageCount = Math.min(CONTAINER_PAGE_SIZE, remainingCount);
    const canCollapse = extraPages > 0 && items.length > baseLimit;
    const hasFooter = nextPageCount > 0 || canCollapse;

    visibleItems.forEach((item, i) => {
      const isLastItem = i === visibleItems.length - 1;
      rows.push({
        key: `item-${item.item_id}`,
        type: "item",
        item,
        isLastItem,
        isCardEnd: isLastItem && !hasFooter,
      });
    });

    if (hasFooter) {
      rows.push({
        key: `footer-${storageId}`,
        type: "container-footer",
        storageId,
        nextPageCount,
        canCollapse,
      });
    }
  }

  return rows;
};

const buildActiveTagChips = (
  tagFilters: readonly TagFilterToken[],
  tagById: ReadonlyMap<number, Tag>,
  attributeById: ReadonlyMap<number, AttributeDefinition>,
): ActiveTagChip[] => {
  const chips: ActiveTagChip[] = [];
  for (const token of tagFilters) {
    if (token === "usable") {
      chips.push({ token, label: "Usable" });
      continue;
    }
    if (typeof token === "number") {
      const tag = tagById.get(token);
      if (tag !== undefined) {
        chips.push({ token, label: tag.name });
      }
      continue;
    }
    const attributeId = parseAttributeFilterToken(token);
    const attribute =
      attributeId === null ? undefined : attributeById.get(attributeId);
    if (attribute !== undefined) {
      chips.push({ token, label: attribute.name });
    }
  }
  return chips;
};

const buildTagFilterChips = (
  allTags: readonly Tag[],
  allAttributes: readonly AttributeDefinition[],
): TagFilterChip[] => [
  {
    key: "filter-tag-usable",
    label: "Usable",
    testID: "filter-tag-usable",
    value: "usable",
  },
  ...allTags.map((tag) => ({
    key: `filter-tag-${tag.tag_id}`,
    label: tag.name,
    testID: `filter-tag-${testIDSlug(tag.name)}`,
    value: tag.tag_id,
  })),
  ...allAttributes.map((attribute) => ({
    key: `filter-attr-${attribute.attribute_id}`,
    label: attribute.name,
    testID: `filter-attr-${testIDSlug(attribute.name)}`,
    value: `attr:${attribute.attribute_id}` as const,
  })),
];

/**
 * Derives everything the inventory screen renders from raw live-query data.
 * React Compiler memoizes the derived values, so this stays plain and direct.
 */
export const useInventoryView = ({
  prefs,
  sort,
  tagFilters,
  containers,
  effectiveQuery,
  storageLocations,
  allItems,
  allTags,
  allAttributes,
  tagsByItemId,
  currencySystem,
}: InventoryViewInput): InventoryViewModel => {
  // Pure hooks call no other hooks, so the compiler's inference skips them;
  // this directive opts the derivation into its memo cache instead of useMemo.
  "use memo";

  const tagById = new Map(allTags.map((tag) => [tag.tag_id, tag]));
  const attributeById = new Map(
    allAttributes.map((attribute) => [attribute.attribute_id, attribute]),
  );

  // Ignore filters for tags or attributes that were deleted in settings.
  const effectiveTagFilters = tagFilters.filter((token) => {
    if (token === "usable") {
      return true;
    }
    if (typeof token === "number") {
      return tagById.has(token);
    }
    const attributeId = parseAttributeFilterToken(token);
    return attributeId !== null && attributeById.has(attributeId);
  });

  const isFiltering =
    effectiveQuery.trim().length > 0 || effectiveTagFilters.length > 0;
  const scope: InventoryViewScope = isFiltering ? "filter" : "browse";

  const activeTagChips = buildActiveTagChips(
    effectiveTagFilters,
    tagById,
    attributeById,
  );
  const tagFilterChips = buildTagFilterChips(allTags, allAttributes);

  // Drop active sort when its column is hidden so rows never stay sorted by an
  // invisible criterion with no indicator.
  const effectiveSort: InventorySortState | null =
    sort !== null && isColumnVisible(INVENTORY_COLUMNS_BY_KEY[sort.key], prefs)
      ? sort
      : null;

  const containerById = new Map(
    storageLocations.data.map((container) => [
      container.storage_location_id,
      container,
    ]),
  );

  // Exclude items inside soft-deleted containers (container soft-delete keeps
  // item.deleted_at null so restoring the container restores its items).
  const activeItems = allItems.data.filter((item) =>
    containerById.has(item.storage_location_id),
  );

  const filteredItems = !isFiltering
    ? activeItems
    : activeItems.filter((item) =>
        itemMatchesFilter(
          item,
          tagsByItemId.get(item.item_id) ?? [],
          tagById,
          {
            query: effectiveQuery,
            tagFilters: effectiveTagFilters,
          },
          allAttributes,
        ),
      );

  const itemsByContainer = new Map<number, Item[]>();
  for (const item of filteredItems) {
    const list = itemsByContainer.get(item.storage_location_id) ?? [];
    list.push(item);
    itemsByContainer.set(item.storage_location_id, list);
  }

  const visibleContainers = !isFiltering
    ? storageLocations.data
    : storageLocations.data.filter(
        (container) =>
          (itemsByContainer.get(container.storage_location_id)?.length ?? 0) >
          0,
      );

  const rows = buildInventoryRows({
    prefs,
    containers,
    scope,
    isFiltering,
    effectiveSort,
    filteredItems,
    itemsByContainer,
    visibleContainers,
    containerById,
    currencySystem,
    isReady: allItems.isReady && storageLocations.isReady,
  });

  return {
    rows,
    effectiveSort,
    scope,
    isFiltering,
    activeTagChips,
    tagFilterChips,
  };
};
