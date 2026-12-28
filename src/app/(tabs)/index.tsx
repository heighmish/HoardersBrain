import EmptyState from "@/components/Basic/EmptyState";
import AddContainerButton from "@/components/inventory/AddContainerButton";
import { InventoryColumnWidthProvider } from "@/components/inventory/InventoryColumnWidths";
import InventoryHeaderActions from "@/components/inventory/InventoryHeaderActions";
import InventoryRowItem from "@/components/inventory/InventoryRowItem";
import InventorySearchDock from "@/components/inventory/InventorySearchDock";
import type { InventoryRow } from "@/components/inventory/types";
import InventorySummaryStrip from "@/components/InventorySummaryStrip";
import { CharacterSwitcherButton } from "@/components/TabHeaderActions";
import { useCharacterContainers } from "@/hooks/useCharacterContainers";
import { useCharacterCurrencies } from "@/hooks/useCharacterCurrencies";
import { useCharacterItems } from "@/hooks/useCharacterItems";
import { useCharacterItemTags } from "@/hooks/useCharacterItemTags";
import { useCharacterRarities } from "@/hooks/useCharacterRarities";
import { useCharacterTags } from "@/hooks/useCharacterTags";
import { useInventoryUiState } from "@/hooks/useInventoryUiState";
import { useInventoryView } from "@/hooks/useInventoryView";
import {
  SelectedCharacter,
  useCharacterContext,
} from "@/stores/CharacterContext";
import { useInventoryDisplay } from "@/stores/InventoryDisplayContext";
import { useTheme } from "@/stores/ThemeContext";
import { Stack, useIsFocused } from "expo-router";
import { useBottomTabBarHeight } from "expo-router/js-tabs";
import { useDeferredValue, useEffect, useRef, useState } from "react";
import { FlatList, View } from "react-native";

const DEFAULT_DOCK_CLEARANCE = 96; // Initial bottom clearance before floating dock onLayout measures it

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
  const { prefs } = useInventoryDisplay();
  const [ui, dispatch] = useInventoryUiState();
  const [dockHeight, setDockHeight] = useState(DEFAULT_DOCK_CLEARANCE);
  const effectiveQuery = useDeferredValue(ui.query);
  const listRef = useRef<FlatList<InventoryRow>>(null);

  const storageLocations = useCharacterContainers(character.id);
  const allItems = useCharacterItems(character.id);
  const allTags = useCharacterTags(character.id);
  const tagsByItemId = useCharacterItemTags(character.id, allTags);
  const currencies = useCharacterCurrencies(character.id);
  const rarities = useCharacterRarities(character.id);

  const {
    rows,
    effectiveSort,
    scope,
    isFiltering,
    activeTagChips,
    tagFilterChips,
  } = useInventoryView({
    prefs,
    sort: ui.sort,
    tagFilters: ui.tagFilters,
    containers: ui.containers,
    effectiveQuery,
    storageLocations,
    allItems,
    allTags,
    tagsByItemId,
    rarityById: rarities.byId,
    currencySystem: currencies.system,
  });

  const hasSearchInput = ui.query.length > 0 || activeTagChips.length > 0;

  useEffect(() => {
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [prefs.flatView, effectiveQuery, ui.tagFilters]);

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
          headerRight: () => <InventoryHeaderActions />,
        }}
      />
      <InventoryColumnWidthProvider items={allItems.data}>
        <FlatList
          ref={listRef}
          data={rows}
          extraData={rarities.byId}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          initialNumToRender={16}
          maxToRenderPerBatch={12}
          windowSize={7}
          ListHeaderComponent={
            <View style={{ marginBottom: theme.spacing.sm }}>
              <InventorySummaryStrip
                characterId={character.id}
                currencies={currencies}
                items={allItems.data}
                containers={storageLocations.data}
                encumbranceReady={allItems.isReady && storageLocations.isReady}
              />
            </View>
          }
          renderItem={({ item: row }) => (
            <InventoryRowItem
              row={row}
              sort={effectiveSort}
              scope={scope}
              tagsByItemId={tagsByItemId}
              rarityById={rarities.byId}
              dispatch={dispatch}
            />
          )}
          contentContainerStyle={{
            paddingHorizontal: theme.spacing.sm,
            paddingTop: theme.spacing.sm,
            paddingBottom: dockHeight + theme.spacing.md,
          }}
          keyExtractor={(row) => row.key}
          ListEmptyComponent={
            isFiltering ? <EmptyState message="No matching items" /> : undefined
          }
          ListFooterComponent={isFiltering ? undefined : <AddContainerButton />}
        />
        <InventorySearchDock
          enabled={isFocused}
          tabBarHeight={tabBarHeight}
          onHeightChange={setDockHeight}
          ui={ui}
          dispatch={dispatch}
          hasSearchInput={hasSearchInput}
          activeTagChips={activeTagChips}
          tagFilterChips={tagFilterChips}
        />
      </InventoryColumnWidthProvider>
    </View>
  );
};

export default Inventory;
