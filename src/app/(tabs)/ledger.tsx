import { Ionicons } from "@expo/vector-icons";
import { Stack, useIsFocused } from "expo-router";
import React, {
  useDeferredValue,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { FlatList, Pressable, View } from "react-native";
import { useBottomTabBarHeight } from "expo-router/js-tabs";
import Button from "@/components/Basic/Button";
import ScreenState from "@/components/Basic/ScreenState";
import ThemedText from "@/components/Basic/ThemedText";
import FloatingSearchDock, {
  SEARCH_PILL_MIN_HEIGHT,
} from "@/components/FloatingSearchDock";
import LedgerRowItem, {
  buildLedgerRows,
  LedgerRow,
} from "@/components/ledger/LedgerRowItem";
import {
  CharacterSwitcherButton,
  SettingsHeaderButton,
} from "@/components/TabHeaderActions";
import { useDatabase } from "@/db/DatabaseProvider";
import { restoreDeletedContainer, restoreDeletedItem } from "@/db/repositories";
import { Ledger } from "@/db/schema";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import {
  LedgerSortOrder,
  useCharacterLedger,
} from "@/hooks/useCharacterLedger";
import { useLedgerRowStates } from "@/hooks/useLedgerRowStates";
import {
  SelectedCharacter,
  useCharacterContext,
} from "@/stores/CharacterContext";
import { useTheme } from "@/stores/ThemeContext";

const DEFAULT_DOCK_CLEARANCE = 76; // Initial bottom clearance before floating dock onLayout measures it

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
  const [dockHeight, setDockHeight] = useState(DEFAULT_DOCK_CLEARANCE);
  const listRef = useRef<FlatList<LedgerRow>>(null);
  const deferredQuery = useDeferredValue(query);

  const didMountRef = useRef(false);
  useLayoutEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [deferredQuery]);

  const ledger = useCharacterLedger(character.id, {
    query: deferredQuery,
    sortOrder,
  });
  const rowStates = useLedgerRowStates(character.id, ledger.data);

  const restoreAction = useAsyncAction();

  const flatRows = buildLedgerRows(ledger.data);

  const isError = ledger.error !== undefined || rowStates.error !== undefined;

  const isReady = ledger.isReady && rowStates.isReady;

  const handleRestore = (entry: Ledger) => {
    if (entry.item_id !== null) {
      const itemId = entry.item_id;
      void restoreAction.run(async () => {
        await restoreDeletedItem(db, itemId);
      }, "Failed to restore item.");
      return;
    }
    if (entry.storage_location_id !== null) {
      const storageId = entry.storage_location_id;
      void restoreAction.run(async () => {
        await restoreDeletedContainer(db, storageId);
      }, "Failed to restore container.");
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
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
            <SettingsHeaderButton testID="ledger-settings-button" />
          ),
        }}
      />

      {isError ? (
        <ScreenState kind="message" message="Failed to load ledger" />
      ) : !isReady ? (
        <ScreenState kind="loading" />
      ) : (
        <>
          {restoreAction.error !== null ? (
            <ThemedText
              variant="caption"
              style={{
                color: theme.colors.error,
                paddingHorizontal: theme.spacing.md,
                paddingTop: theme.spacing.sm,
              }}
            >
              {restoreAction.error}
            </ThemedText>
          ) : null}

          <FlatList
            ref={listRef}
            data={flatRows}
            initialNumToRender={20}
            maxToRenderPerBatch={16}
            windowSize={9}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            keyExtractor={(row) => row.key}
            onEndReachedThreshold={0.4}
            onEndReached={ledger.loadMore}
            contentContainerStyle={{
              paddingHorizontal: theme.spacing.sm,
              paddingTop: theme.spacing.sm,
              paddingBottom: dockHeight + theme.spacing.md,
              flexGrow: 1,
            }}
            renderItem={({ item: row }) => (
              <LedgerRowItem
                row={row}
                rowStates={rowStates}
                restoring={restoreAction.submitting}
                onRestore={handleRestore}
              />
            )}
            ListFooterComponent={
              ledger.hasMore ? (
                <View
                  style={{
                    alignItems: "center",
                    paddingTop: theme.spacing.sm,
                    paddingBottom: theme.spacing.sm,
                  }}
                >
                  <Button
                    title="Load more"
                    variant="secondary"
                    size="sm"
                    onPress={ledger.loadMore}
                    loading={ledger.isLoadingMore}
                    disabled={ledger.isLoadingMore}
                    testID="ledger-load-more"
                  />
                </View>
              ) : undefined
            }
            ListEmptyComponent={
              <View
                style={{
                  flex: 1,
                  alignItems: "center",
                  justifyContent: "center",
                  paddingVertical: theme.spacing.xl,
                  gap: theme.spacing.sm,
                }}
              >
                {deferredQuery.trim().length > 0 ? (
                  <>
                    <Ionicons
                      name="search-outline"
                      size={24}
                      color={theme.colors.textMuted}
                    />
                    <ThemedText variant="subhead">
                      No matching entries
                    </ThemedText>
                  </>
                ) : (
                  <ThemedText variant="subhead">No activity yet</ThemedText>
                )}
              </View>
            }
          />

          <FloatingSearchDock
            enabled={isFocused}
            tabBarOffset={tabBarHeight}
            onHeightChange={setDockHeight}
            placeholder="Search ledger"
            value={query}
            onChangeText={setQuery}
            searchTestID="ledger-search-input"
            showClear={query.length > 0}
            clearTestID="ledger-search-clear"
            onClear={() => setQuery("")}
            trailingSlot={
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  sortOrder === "desc"
                    ? "Sort oldest first"
                    : "Sort newest first"
                }
                onPress={() => {
                  setSortOrder((prev) => (prev === "desc" ? "asc" : "desc"));
                  listRef.current?.scrollToOffset({
                    offset: 0,
                    animated: true,
                  });
                }}
                style={{
                  borderRadius: theme.radius.full,
                  backgroundColor: theme.colors.background,
                  boxShadow: theme.shadows.raised,
                }}
                testID="ledger-sort-toggle"
              >
                {({ pressed }) => (
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: theme.spacing.xs,
                      paddingHorizontal: theme.spacing.md,
                      minHeight: SEARCH_PILL_MIN_HEIGHT,
                      borderRadius: theme.radius.full,
                      backgroundColor: theme.colors.surface,
                      borderColor: theme.colors.border,
                      borderWidth: 1,
                      opacity: pressed ? theme.opacity.pressed : 1,
                    }}
                  >
                    <Ionicons
                      name={sortOrder === "desc" ? "arrow-down" : "arrow-up"}
                      size={14}
                      color={theme.colors.accent}
                    />
                    <ThemedText
                      variant="caption"
                      style={{ color: theme.colors.accent, fontWeight: "600" }}
                    >
                      {sortOrder === "desc" ? "Newest" : "Oldest"}
                    </ThemedText>
                  </View>
                )}
              </Pressable>
            }
          />
        </>
      )}
    </View>
  );
};

export default LedgerScreen;
