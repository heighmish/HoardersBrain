import React, { useDeferredValue, useMemo, useReducer, useState } from "react";
import { FlatList, Pressable, ScrollView, View } from "react-native";
import { useBottomTabBarHeight } from "expo-router/js-tabs";
import type { Item, Storage } from "@/db/schema";
import {
  DEFAULT_VISIBLE_LIMIT,
  StorageAllItemsHeader,
  StorageContainerFooter,
  StorageContainerHeader,
  StorageContainerItemRow,
} from "@/components/StorageContainer";
import { router, Stack, useIsFocused } from "expo-router";
import { AntDesign, Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/stores/ThemeContext";
import {
  SelectedCharacter,
  useCharacterContext,
} from "@/stores/CharacterContext";
import InventorySummaryStrip from "@/components/InventorySummaryStrip";
import FloatingSearchDock from "@/components/FloatingSearchDock";
import Button from "@/components/Basic/Button";
import ThemedText from "@/components/Basic/ThemedText";
import {
  CharacterSwitcherButton,
  SettingsHeaderButton,
} from "@/components/TabHeaderActions";
import { useCharacterContainers } from "@/hooks/useCharacterContainers";
import { useCharacterItems } from "@/hooks/useCharacterItems";
import { useCharacterItemTags } from "@/hooks/useCharacterItemTags";
import { useCharacterTags } from "@/hooks/useCharacterTags";
import { useInventoryDisplay } from "@/stores/InventoryDisplayContext";
import { sumItemCopperValue } from "@/utils/currency";
import { itemMatchesFilter, TagFilterToken } from "@/utils/inventoryFilter";
import {
  cycleInventorySort,
  InventorySortKey,
  InventorySortState,
  sortInventoryItems,
} from "@/utils/inventorySort";

const DEFAULT_DOCK_CLEARANCE = 96; // Initial bottom clearance before floating dock onLayout measures it
const FAB_SIZE = 52; // Floating action button and Add Container row height

type InventoryRow =
  | {
      key: string;
      type: "all-items-header";
      itemCount: number;
      totalValueCopper: number;
    }
  | {
      key: string;
      type: "container-header";
      storage: Storage;
      itemCount: number;
      effectiveWeight: number;
      totalValueCopper: number;
      isCollapsed: boolean;
    }
  | {
      key: string;
      type: "item";
      item: Item;
      isLastItem: boolean;
      isCardEnd: boolean;
      containerName?: string;
    }
  | {
      key: string;
      type: "container-footer";
      storageId: number;
      hiddenCount: number;
      isExpanded: boolean;
    };

interface InventoryUiState {
  query: string;
  focused: boolean;
  tagFilters: TagFilterToken[];
  collapsed: Record<number, boolean>;
  expanded: Record<number, boolean>;
  sort: InventorySortState | null;
}

type InventoryUiAction =
  | { type: "SET_QUERY"; query: string }
  | { type: "SET_FOCUSED"; focused: boolean }
  | { type: "TOGGLE_TAG"; tag: TagFilterToken }
  | { type: "REMOVE_TAG"; tag: TagFilterToken }
  | { type: "CLEAR_ALL" }
  | { type: "TOGGLE_COLLAPSE"; storageId: number; currentCollapsed: boolean }
  | { type: "TOGGLE_EXPAND"; storageId: number }
  | { type: "TOGGLE_SORT"; key: InventorySortKey };

const INITIAL_UI_STATE: InventoryUiState = {
  query: "",
  focused: false,
  tagFilters: [],
  collapsed: {},
  expanded: {},
  sort: null,
};

const inventoryUiReducer = (
  state: InventoryUiState,
  action: InventoryUiAction,
): InventoryUiState => {
  switch (action.type) {
    case "SET_QUERY":
      return { ...state, query: action.query };
    case "SET_FOCUSED":
      return { ...state, focused: action.focused };
    case "TOGGLE_TAG":
      return {
        ...state,
        tagFilters: state.tagFilters.includes(action.tag)
          ? state.tagFilters.filter((tag) => tag !== action.tag)
          : [...state.tagFilters, action.tag],
      };
    case "REMOVE_TAG":
      return {
        ...state,
        tagFilters: state.tagFilters.filter((tag) => tag !== action.tag),
      };
    case "CLEAR_ALL":
      return { ...state, query: "", tagFilters: [] };
    case "TOGGLE_COLLAPSE":
      return {
        ...state,
        collapsed: {
          ...state.collapsed,
          [action.storageId]: !action.currentCollapsed,
        },
      };
    case "TOGGLE_EXPAND":
      return {
        ...state,
        expanded: {
          ...state.expanded,
          [action.storageId]: !state.expanded[action.storageId],
        },
      };
    case "TOGGLE_SORT":
      return { ...state, sort: cycleInventorySort(state.sort, action.key) };
  }
};

interface TagFilterChip {
  key: string;
  label: string;
  testID: string;
  value: TagFilterToken;
}

const Inventory = () => {
  const { state } = useCharacterContext();

  if (state.status !== "characterSelected") {
    return null;
  }

  return (
    <InventoryContent key={state.character.id} character={state.character} />
  );
};

const InventoryContent = ({ character }: { character: SelectedCharacter }) => {
  const theme = useTheme();
  const isFocused = useIsFocused();
  const tabBarHeight = useBottomTabBarHeight();
  const { prefs, togglePref } = useInventoryDisplay();
  const [ui, dispatch] = useReducer(inventoryUiReducer, INITIAL_UI_STATE);
  const [dockHeight, setDockHeight] = useState(DEFAULT_DOCK_CLEARANCE);
  const effectiveQuery = useDeferredValue(ui.query);

  const storageLocations = useCharacterContainers(character.id);
  const allItems = useCharacterItems(character.id);
  const allTags = useCharacterTags(character.id);
  const tagsByItemId = useCharacterItemTags(allTags);

  const tagById = useMemo(
    () => new Map(allTags.map((tag) => [tag.tag_id, tag])),
    [allTags],
  );

  // Ignore tag filters for tags that were deleted in settings.
  const effectiveTagFilters = useMemo(
    () =>
      ui.tagFilters.filter((token) => token === "usable" || tagById.has(token)),
    [ui.tagFilters, tagById],
  );

  const isFiltering =
    effectiveQuery.trim().length > 0 || effectiveTagFilters.length > 0;
  const hasSearchInput = ui.query.length > 0 || effectiveTagFilters.length > 0;

  const activeTagChips = useMemo(() => {
    const chips: { token: TagFilterToken; label: string }[] = [];
    for (const token of effectiveTagFilters) {
      if (token === "usable") {
        chips.push({ token, label: "Usable" });
        continue;
      }
      const tag = tagById.get(token);
      if (tag !== undefined) {
        chips.push({ token, label: tag.name });
      }
    }
    return chips;
  }, [effectiveTagFilters, tagById]);

  const tagFilterChips = useMemo<TagFilterChip[]>(() => {
    const chips: TagFilterChip[] = [
      {
        key: "filter-tag-usable",
        label: "Usable",
        testID: "filter-tag-usable",
        value: "usable",
      },
    ];
    for (const tag of allTags) {
      chips.push({
        key: `filter-tag-${tag.tag_id}`,
        label: tag.name,
        testID: `filter-tag-${tag.name.toLowerCase().replace(/\s+/g, "-")}`,
        value: tag.tag_id,
      });
    }
    return chips;
  }, [allTags]);

  const containerById = useMemo(
    () =>
      new Map(
        storageLocations.data.map((container) => [
          container.storage_location_id,
          container,
        ]),
      ),
    [storageLocations.data],
  );

  // Exclude items inside soft-deleted containers (container soft-delete keeps
  // item.deleted_at null so restoring the container restores its items).
  const activeItems = useMemo(
    () =>
      allItems.data.filter((item) =>
        containerById.has(item.storage_location_id),
      ),
    [allItems.data, containerById],
  );

  // Drop active sort when its column is hidden so rows never stay sorted by an
  // invisible criterion with no indicator.
  const effectiveSort: InventorySortState | null = useMemo(() => {
    if (ui.sort === null) {
      return null;
    }
    if (ui.sort.key === "quantity" && !prefs.showQuantity) {
      return null;
    }
    if (ui.sort.key === "weight" && !prefs.showWeight) {
      return null;
    }
    if (ui.sort.key === "value" && !prefs.showValue) {
      return null;
    }
    return ui.sort;
  }, [ui.sort, prefs.showQuantity, prefs.showWeight, prefs.showValue]);

  const filteredItems = useMemo(() => {
    if (!isFiltering) {
      return activeItems;
    }
    return activeItems.filter((item) => {
      const itemTags = tagsByItemId.get(item.item_id) ?? [];
      return itemMatchesFilter(item, itemTags, tagById, {
        query: effectiveQuery,
        tagFilters: effectiveTagFilters,
      });
    });
  }, [
    activeItems,
    isFiltering,
    effectiveQuery,
    effectiveTagFilters,
    tagById,
    tagsByItemId,
  ]);

  const itemsByContainer = useMemo(() => {
    const grouped = new Map<number, Item[]>();
    for (const item of filteredItems) {
      const list = grouped.get(item.storage_location_id) ?? [];
      list.push(item);
      grouped.set(item.storage_location_id, list);
    }
    return grouped;
  }, [filteredItems]);

  const visibleContainers = useMemo(() => {
    if (!isFiltering) {
      return storageLocations.data;
    }
    return storageLocations.data.filter(
      (container) =>
        (itemsByContainer.get(container.storage_location_id)?.length ?? 0) > 0,
    );
  }, [isFiltering, itemsByContainer, storageLocations.data]);

  const flatRows = useMemo<InventoryRow[]>(() => {
    const rows: InventoryRow[] = [];

    if (prefs.flatView) {
      if (!allItems.isReady || !storageLocations.isReady) {
        return rows;
      }
      const sortedItems = sortInventoryItems(filteredItems, effectiveSort);
      // A filtered empty list belongs to ListEmptyComponent; only an
      // unfiltered empty inventory shows the "All items" card with "No items".
      if (sortedItems.length === 0 && isFiltering) {
        return rows;
      }
      rows.push({
        key: "all-items-header",
        type: "all-items-header",
        itemCount: sortedItems.length,
        totalValueCopper: sumItemCopperValue(sortedItems),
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

    for (const storage of visibleContainers) {
      const storageId = storage.storage_location_id;
      const items = sortInventoryItems(
        itemsByContainer.get(storageId) ?? [],
        effectiveSort,
      );
      const isCollapsed =
        !isFiltering && (ui.collapsed[storageId] ?? !storage.carrying);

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
        totalValueCopper: sumItemCopperValue(items),
        isCollapsed,
      });

      if (isCollapsed || items.length === 0) {
        continue;
      }

      const isExpanded = Boolean(ui.expanded[storageId]);
      const visibleItems =
        isFiltering || isExpanded
          ? items
          : items.slice(0, DEFAULT_VISIBLE_LIMIT);
      const hasFooter = !isFiltering && items.length > DEFAULT_VISIBLE_LIMIT;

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
          hiddenCount: items.length - DEFAULT_VISIBLE_LIMIT,
          isExpanded,
        });
      }
    }

    return rows;
  }, [
    prefs.flatView,
    allItems.isReady,
    storageLocations.isReady,
    filteredItems,
    containerById,
    isFiltering,
    effectiveSort,
    itemsByContainer,
    ui.collapsed,
    ui.expanded,
    visibleContainers,
  ]);

  const singleActiveTagChip =
    !ui.focused && activeTagChips.length === 1 ? activeTagChips[0] : undefined;

  const renderActiveTagChip = (
    chip: { token: TagFilterToken; label: string },
    index: number,
    compact: boolean,
  ) => (
    <Pressable
      key={chip.token}
      accessibilityRole="button"
      accessibilityLabel={`Remove ${chip.label} filter`}
      onPress={() => dispatch({ type: "REMOVE_TAG", tag: chip.token })}
      hitSlop={8}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: theme.spacing.xs,
        // Cap compact pill width so long tag names leave room for search text.
        maxWidth: compact ? 160 : undefined,
        backgroundColor: theme.colors.accent,
        borderRadius: theme.radius.full,
        paddingHorizontal: theme.spacing.sm,
        // 2 is off-grid: a compact active chip must not grow the search pill.
        paddingVertical: compact ? 2 : theme.spacing.xs,
        opacity: pressed ? theme.opacity.pressed : 1,
      })}
      testID={
        index === 0
          ? "active-tag-filter-chip"
          : `active-tag-filter-chip-${index}`
      }
    >
      <ThemedText
        variant="caption"
        numberOfLines={1}
        style={{
          color: theme.colors.accentText,
          fontWeight: "600",
          flexShrink: 1,
        }}
      >
        {chip.label}
      </ThemedText>
      <AntDesign name="close" size={10} color={theme.colors.accentText} />
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <Stack.Screen
        options={{
          headerLeft: () => (
            <CharacterSwitcherButton
              characterName={character.name}
              testID="character-switcher"
            />
          ),
          headerTitle: () => <></>,
          headerRight: () => (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: theme.spacing.xs,
              }}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Inventory display options"
                testID="inventory-display-button"
                onPress={() => {
                  router.push("/InventoryDisplaySheet");
                }}
                style={({ pressed }) => ({
                  padding: theme.spacing.sm,
                  opacity: pressed ? 0.6 : 1,
                })}
              >
                <Ionicons
                  name="options-outline"
                  size={22}
                  color={theme.colors.accent}
                />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  prefs.flatView ? "Group by container" : "Show flat list"
                }
                accessibilityState={{ selected: prefs.flatView }}
                testID="inventory-view-mode-button"
                onPress={() => togglePref("flatView")}
                style={({ pressed }) => ({
                  padding: theme.spacing.sm,
                  borderRadius: theme.radius.sm,
                  backgroundColor: prefs.flatView
                    ? theme.colors.background
                    : undefined,
                  opacity: pressed ? theme.opacity.pressed : 1,
                })}
              >
                <Ionicons
                  name={prefs.flatView ? "list" : "list-outline"}
                  size={22}
                  color={theme.colors.accent}
                />
              </Pressable>
              <SettingsHeaderButton
                testID="settings-button"
                pressedOpacity={0.6}
              />
            </View>
          ),
        }}
      />

      <FlatList
        data={flatRows}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={16}
        maxToRenderPerBatch={12}
        windowSize={7}
        ListHeaderComponent={
          <View style={{ marginBottom: theme.spacing.sm }}>
            <InventorySummaryStrip
              characterId={character.id}
              items={allItems.data}
              containers={storageLocations.data}
              encumbranceReady={allItems.isReady && storageLocations.isReady}
            />
          </View>
        }
        renderItem={({ item: row }) => {
          switch (row.type) {
            case "all-items-header":
              return (
                <StorageAllItemsHeader
                  itemCount={row.itemCount}
                  totalValueCopper={row.totalValueCopper}
                  sort={effectiveSort}
                  onToggleSort={(key) => dispatch({ type: "TOGGLE_SORT", key })}
                />
              );
            case "container-header":
              return (
                <StorageContainerHeader
                  storage={row.storage}
                  itemCount={row.itemCount}
                  effectiveWeight={row.effectiveWeight}
                  totalValueCopper={row.totalValueCopper}
                  isCollapsed={row.isCollapsed}
                  isSearching={isFiltering}
                  sort={effectiveSort}
                  onToggleSort={(key) => dispatch({ type: "TOGGLE_SORT", key })}
                  onToggleCollapse={() =>
                    dispatch({
                      type: "TOGGLE_COLLAPSE",
                      storageId: row.storage.storage_location_id,
                      currentCollapsed: row.isCollapsed,
                    })
                  }
                />
              );
            case "item":
              return (
                <StorageContainerItemRow
                  item={row.item}
                  tags={tagsByItemId.get(row.item.item_id)}
                  isLastItem={row.isLastItem}
                  isCardEnd={row.isCardEnd}
                  containerName={row.containerName}
                />
              );
            case "container-footer":
              return (
                <StorageContainerFooter
                  storageId={row.storageId}
                  hiddenCount={row.hiddenCount}
                  isExpanded={row.isExpanded}
                  onToggleExpand={() =>
                    dispatch({
                      type: "TOGGLE_EXPAND",
                      storageId: row.storageId,
                    })
                  }
                />
              );
          }
        }}
        contentContainerStyle={{
          paddingHorizontal: theme.spacing.sm,
          paddingTop: theme.spacing.sm,
          paddingBottom: dockHeight + theme.spacing.md,
        }}
        keyExtractor={(row) => row.key}
        ListEmptyComponent={
          isFiltering ? (
            <View
              style={{
                alignItems: "center",
                gap: theme.spacing.sm,
                paddingVertical: theme.spacing.xl,
              }}
            >
              <Ionicons
                name="search-outline"
                size={24}
                color={theme.colors.textMuted}
              />
              <ThemedText variant="subhead">No matching items</ThemedText>
              <Button
                title="Clear filters"
                variant="secondary"
                size="sm"
                onPress={() => dispatch({ type: "CLEAR_ALL" })}
                testID="inventory-clear-filters-button"
              />
            </View>
          ) : undefined
        }
        ListFooterComponent={
          isFiltering ? undefined : (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                router.push("/CreateStorageForm");
              }}
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: theme.spacing.sm,
                minHeight: FAB_SIZE,
                paddingVertical: theme.spacing.md,
                paddingHorizontal: theme.spacing.md,
                borderRadius: theme.radius.lg,
                borderCurve: "continuous",
                borderWidth: 1.5,
                borderStyle: "dashed",
                borderColor: theme.colors.border,
                opacity: pressed ? 0.7 : 1,
              })}
              testID="add-container-button"
            >
              <AntDesign name="plus" size={16} color={theme.colors.accent} />
              <ThemedText
                variant="subhead"
                style={{
                  color: theme.colors.accent,
                  fontWeight: "600",
                  flexShrink: 1,
                  textAlign: "center",
                }}
              >
                Add Container
              </ThemedText>
            </Pressable>
          )
        }
      />

      <FloatingSearchDock
        enabled={isFocused}
        tabBarOffset={tabBarHeight}
        onHeightChange={setDockHeight}
        placeholder={
          effectiveTagFilters.length > 0 ? "Filter..." : "Search items or tags"
        }
        value={ui.query}
        onChangeText={(query) => dispatch({ type: "SET_QUERY", query })}
        onFocus={() => dispatch({ type: "SET_FOCUSED", focused: true })}
        onBlur={() => dispatch({ type: "SET_FOCUSED", focused: false })}
        searchTestID="inventory-search-input"
        showClear={hasSearchInput}
        clearTestID="inventory-search-clear"
        clearPressedOpacity={0.6}
        onClear={() => dispatch({ type: "CLEAR_ALL" })}
        leadingSlot={
          singleActiveTagChip !== undefined
            ? renderActiveTagChip(singleActiveTagChip, 0, true)
            : null
        }
        topSlot={
          ui.focused ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="always"
              contentContainerStyle={{
                gap: theme.spacing.xs,
                paddingHorizontal: theme.spacing.xs,
              }}
            >
              {tagFilterChips.map((chip) => {
                const selected = effectiveTagFilters.includes(chip.value);
                return (
                  <Pressable
                    key={chip.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() =>
                      dispatch({ type: "TOGGLE_TAG", tag: chip.value })
                    }
                    style={({ pressed }) => ({
                      backgroundColor: selected
                        ? theme.colors.accent
                        : theme.colors.surface,
                      borderColor: selected
                        ? theme.colors.accent
                        : theme.colors.border,
                      borderWidth: 1,
                      borderRadius: theme.radius.full,
                      paddingHorizontal: theme.spacing.md,
                      paddingVertical: theme.spacing.xs,
                      boxShadow: theme.shadows.card,
                      opacity: pressed ? theme.opacity.pressed : 1,
                    })}
                    testID={chip.testID}
                  >
                    <ThemedText
                      variant="caption"
                      style={{
                        color: selected
                          ? theme.colors.accentText
                          : theme.colors.text,
                        fontWeight: "600",
                      }}
                    >
                      {chip.label}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : activeTagChips.length > 1 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="always"
              contentContainerStyle={{
                gap: theme.spacing.xs,
                paddingHorizontal: theme.spacing.xs,
              }}
            >
              {activeTagChips.map((chip, index) =>
                renderActiveTagChip(chip, index, false),
              )}
            </ScrollView>
          ) : null
        }
        trailingSlot={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add Item"
            testID="fab-add-item"
            onPress={() => {
              router.push("/CreateItemForm");
            }}
            style={({ pressed }) => ({
              width: FAB_SIZE,
              height: FAB_SIZE,
              borderRadius: theme.radius.full,
              backgroundColor: theme.colors.accent,
              alignItems: "center",
              justifyContent: "center",
              boxShadow: theme.shadows.raised,
              opacity: pressed ? theme.opacity.pressed : 1,
            })}
          >
            <AntDesign
              name="plus"
              size={theme.layout.icon.lg}
              color={theme.colors.accentText}
            />
          </Pressable>
        }
      />
    </View>
  );
};

export default Inventory;
