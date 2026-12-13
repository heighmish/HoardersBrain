import { Ionicons } from "@expo/vector-icons";
import { Stack, useIsFocused } from "expo-router";
import React, { useDeferredValue, useRef, useState } from "react";
import { AccessibilityInfo, FlatList, StyleSheet, View } from "react-native";
import { useBottomTabBarHeight } from "expo-router/js-tabs";
import Button from "@/components/Basic/Button";
import EmptyState from "@/components/Basic/EmptyState";
import ScreenState from "@/components/Basic/ScreenState";
import ThemedText, { InlineError } from "@/components/Basic/ThemedText";
import FloatingSearchDock, {
  DockActionButton,
  SEARCH_PILL_MIN_HEIGHT,
} from "@/components/FloatingSearchDock";
import LedgerRowItem from "@/components/ledger/LedgerRowItem";
import {
  CharacterSwitcherButton,
  HeaderIconButton,
  SettingsHeaderButton,
} from "@/components/TabHeaderActions";
import { LEDGER_GROUP_BY } from "@/constants/CacheKeys";
import { layout, spacing } from "@/constants/theme";
import { useDatabase } from "@/db/DatabaseProvider";
import { restoreDeletedContainer, restoreDeletedItem } from "@/db/repositories";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useCharacterCurrencies } from "@/hooks/useCharacterCurrencies";
import {
  LedgerSortOrder,
  useCharacterLedger,
} from "@/hooks/useCharacterLedger";
import {
  SelectedCharacter,
  useCharacterContext,
} from "@/stores/CharacterContext";
import { useTheme } from "@/stores/ThemeContext";
import { usePersistedState } from "@/stores/usePersistedState";
import {
  buildLedgerRows,
  type LedgerEntry,
  type LedgerGroupBy,
  type LedgerRow,
} from "@/utils/ledger";

const DEFAULT_DOCK_CLEARANCE = 76; // Initial bottom clearance before floating dock onLayout measures it

const keyExtractor = (row: LedgerRow): string => row.key;

const parseLedgerGroupBy = (raw: unknown): LedgerGroupBy =>
  raw === "session" ? "session" : "day";

const LedgerScreen = () => {
  const { state } = useCharacterContext();

  if (state.status !== "characterSelected") {
    return null;
  }

  return <LedgerContent key={state.character.id} character={state.character} />;
};

const LedgerContent = ({ character }: { character: SelectedCharacter }) => {
  const theme = useTheme();
  const isFocused = useIsFocused();
  const tabBarHeight = useBottomTabBarHeight();
  const db = useDatabase();
  const [query, setQuery] = useState("");
  const [sortOrder, setSortOrder] = useState<LedgerSortOrder>("desc");
  const [groupBy, setGroupBy] = usePersistedState<LedgerGroupBy>(
    LEDGER_GROUP_BY,
    parseLedgerGroupBy,
    "day",
  );
  const [dockHeight, setDockHeight] = useState(DEFAULT_DOCK_CLEARANCE);
  const listRef = useRef<FlatList<LedgerRow>>(null);
  const deferredQuery = useDeferredValue(query);

  const scrollToTop = (animated = false) => {
    listRef.current?.scrollToOffset({ offset: 0, animated });
  };

  const handleQueryChange = (nextQuery: string) => {
    setQuery(nextQuery);
    scrollToTop(false);
  };

  const ledger = useCharacterLedger(character.id, {
    query: deferredQuery,
    sortOrder,
  });
  const currencies = useCharacterCurrencies(character.id);

  const restoreAction = useAsyncAction();

  const flatRows = buildLedgerRows(
    ledger.data,
    currencies.isReady ? currencies.system : null,
    groupBy,
  );

  const isError = ledger.error !== undefined;

  const handleRestore = (entry: LedgerEntry) => {
    if (entry.restoreTarget === "item" && entry.item_id !== null) {
      const itemId = entry.item_id;
      void restoreAction.run(async () => {
        await restoreDeletedItem(db, itemId);
        AccessibilityInfo.announceForAccessibility(`Restored ${entry.message}`);
      }, "Failed to restore item.");
      return;
    }

    if (
      entry.restoreTarget === "container" &&
      entry.storage_location_id !== null
    ) {
      const storageId = entry.storage_location_id;
      void restoreAction.run(async () => {
        await restoreDeletedContainer(db, storageId);
        AccessibilityInfo.announceForAccessibility(`Restored ${entry.message}`);
      }, "Failed to restore container.");
    }
  };

  const isFiltering = deferredQuery.trim().length > 0;

  return (
    <View style={[styles.screen, { backgroundColor: theme.colors.background }]}>
      <Stack.Screen
        options={{
          headerLeft: () => (
            <CharacterSwitcherButton
              characterName={character.name}
              testID="ledger-character-switcher"
            />
          ),
          headerTitle: () => <></>,
          headerRight: () => (
            <View style={styles.headerActions}>
              <HeaderIconButton
                accessibilityLabel={
                  groupBy === "session" ? "Group by day" : "Group by session"
                }
                selected={groupBy === "session"}
                testID="ledger-group-toggle"
                onPress={() => {
                  setGroupBy((prev) => (prev === "day" ? "session" : "day"));
                  scrollToTop(true);
                }}
              >
                <Ionicons
                  name={groupBy === "session" ? "time" : "time-outline"}
                  size={22}
                  color={theme.colors.accent}
                />
              </HeaderIconButton>
              <SettingsHeaderButton testID="ledger-settings-button" />
            </View>
          ),
        }}
      />

      {isError ? (
        <ScreenState kind="message" message="Failed to load ledger" />
      ) : !ledger.isReady ? (
        <ScreenState kind="loading" />
      ) : (
        <>
          <InlineError message={restoreAction.error} style={styles.errorText} />

          <FlatList
            ref={listRef}
            data={flatRows}
            initialNumToRender={20}
            maxToRenderPerBatch={12}
            windowSize={7}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            keyExtractor={keyExtractor}
            onEndReachedThreshold={1.5}
            onEndReached={ledger.loadMore}
            contentContainerStyle={[
              styles.listContent,
              { paddingBottom: dockHeight + theme.spacing.md },
            ]}
            renderItem={({ item: row }) => (
              <LedgerRowItem
                row={row}
                restoring={restoreAction.submitting}
                onRestore={handleRestore}
              />
            )}
            ListFooterComponent={
              ledger.hasMore ? (
                <View style={styles.loadMoreContainer}>
                  <Button
                    title="Load more"
                    variant="secondary"
                    size="sm"
                    onPress={ledger.loadMore}
                    testID="ledger-load-more"
                  />
                </View>
              ) : undefined
            }
            ListEmptyComponent={
              <View style={styles.emptyList}>
                <EmptyState
                  message={
                    isFiltering ? "No matching entries" : "No activity yet"
                  }
                  showIcon={isFiltering}
                />
              </View>
            }
          />

          <FloatingSearchDock
            enabled={isFocused}
            tabBarOffset={tabBarHeight}
            onHeightChange={setDockHeight}
            placeholder="Search ledger"
            value={query}
            onChangeText={handleQueryChange}
            searchTestID="ledger-search-input"
            showClear={query.length > 0}
            clearTestID="ledger-search-clear"
            onClear={() => handleQueryChange("")}
            trailingSlot={
              <DockActionButton
                accessibilityLabel={
                  sortOrder === "desc"
                    ? "Sort oldest first"
                    : "Sort newest first"
                }
                onPress={() => {
                  setSortOrder((prev) => (prev === "desc" ? "asc" : "desc"));
                  scrollToTop(true);
                }}
                testID="ledger-sort-toggle"
                style={[
                  styles.sortButton,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.borderControl,
                  },
                ]}
              >
                <Ionicons
                  name={sortOrder === "desc" ? "arrow-down" : "arrow-up"}
                  size={14}
                  color={theme.colors.accent}
                />
                <ThemedText
                  variant="caption"
                  style={[styles.accentLabel, { color: theme.colors.accent }]}
                >
                  {sortOrder === "desc" ? "Newest" : "Oldest"}
                </ThemedText>
              </DockActionButton>
            }
          />
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  errorText: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  listContent: {
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.sm,
    flexGrow: 1,
  },
  loadMoreContainer: {
    alignItems: "center",
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
  },
  emptyList: {
    flex: 1,
    justifyContent: "center",
  },
  sortButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    minHeight: SEARCH_PILL_MIN_HEIGHT,
    borderWidth: layout.hairline,
  },
  accentLabel: {
    fontWeight: "600",
  },
});

export default LedgerScreen;
