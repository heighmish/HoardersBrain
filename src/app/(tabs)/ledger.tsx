import { AntDesign, Ionicons } from "@expo/vector-icons";
import { router, Stack } from "expo-router";
import React, { useDeferredValue, useMemo, useReducer, useRef, useState } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Button from "@/components/Basic/Button";
import Input from "@/components/Basic/Input";
import ScreenState from "@/components/Basic/ScreenState";
import ThemedText from "@/components/Basic/ThemedText";
import { SectionLabel } from "@/components/Basic/DisclosureSection";
import { useDatabase } from "@/db/DatabaseProvider";
import { restoreDeletedContainer, restoreDeletedItem } from "@/db/repositories";
import { Ledger, LedgerKind } from "@/db/schema";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useCharacterItems } from "@/hooks/useCharacterItems";
import {
  LedgerSortOrder,
  useCharacterLedger,
} from "@/hooks/useCharacterLedger";
import { useDeletedCharacterContainers } from "@/hooks/useDeletedCharacterContainers";
import { useDeletedCharacterItems } from "@/hooks/useDeletedCharacterItems";
import { useLatestDeletedLedgerIds } from "@/hooks/useLatestDeletedLedgerIds";
import {
  SelectedCharacter,
  useCharacterContext,
} from "@/stores/CharacterContext";
import { useTheme } from "@/stores/ThemeContext";
import {
  formatLedgerTime,
  formatSignedCopper,
  groupLedgerEntriesByDay,
  parseLedgerTimestamp,
} from "@/utils/ledger";

const DEFAULT_DOCK_CLEARANCE = 76; // Initial bottom clearance before floating dock onLayout measures it
const SEARCH_PILL_MIN_HEIGHT = 48; // Floating search pill minimum touch height

type LedgerUiState = {
  query: string;
  sortOrder: LedgerSortOrder;
};

type LedgerUiAction =
  | { type: "SET_QUERY"; query: string }
  | { type: "CLEAR_QUERY" }
  | { type: "TOGGLE_SORT" };

const createLedgerUiState = (): LedgerUiState => ({
  query: "",
  sortOrder: "desc",
});

const ledgerUiReducer = (
  state: LedgerUiState,
  action: LedgerUiAction,
): LedgerUiState => {
  switch (action.type) {
    case "SET_QUERY":
      return { ...state, query: action.query };
    case "CLEAR_QUERY":
      return { ...state, query: "" };
    case "TOGGLE_SORT":
      return {
        ...state,
        sortOrder: state.sortOrder === "desc" ? "asc" : "desc",
      };
  }
};

const ENTRY_ICON: Record<
  LedgerKind,
  "cube-outline" | "cash-outline" | "briefcase-outline"
> = {
  item: "cube-outline",
  currency: "cash-outline",
  container: "briefcase-outline",
};

type LedgerRow =
  | { key: string; type: "day"; title: string }
  | {
      key: string;
      type: "entry";
      entry: Ledger;
      isFirstInDay: boolean;
      isLastInDay: boolean;
    };

const LedgerScreen = () => {
  const { state } = useCharacterContext();

  if (state.status !== "characterSelected") {
    return null;
  }

  return <LedgerContent key={state.character.id} character={state.character} />;
};

const LedgerContent = ({ character }: { character: SelectedCharacter }) => {
  const theme = useTheme();
  const db = useDatabase();
  const insets = useSafeAreaInsets();
  const [ui, dispatch] = useReducer(
    ledgerUiReducer,
    undefined,
    createLedgerUiState,
  );
  const [dockHeight, setDockHeight] = useState(DEFAULT_DOCK_CLEARANCE);
  const listRef = useRef<FlatList<LedgerRow>>(null);
  const deferredQuery = useDeferredValue(ui.query);

  const ledger = useCharacterLedger(character.id, {
    query: deferredQuery,
    sortOrder: ui.sortOrder,
  });
  const items = useCharacterItems(character.id);
  const deletedItems = useDeletedCharacterItems(character.id);
  const deletedContainers = useDeletedCharacterContainers(character.id);

  const restoreAction = useAsyncAction();

  const activeItemIds = useMemo(
    () => new Set(items.data.map((item) => item.item_id)),
    [items.data],
  );

  const deletedItemIds = useMemo(
    () => deletedItems.data.map((item) => item.item_id),
    [deletedItems.data],
  );

  const deletedContainerIds = useMemo(
    () =>
      deletedContainers.data.map((container) => container.storage_location_id),
    [deletedContainers.data],
  );

  const deletedItemIdSet = useMemo(
    () => new Set(deletedItemIds),
    [deletedItemIds],
  );
  const deletedContainerIdSet = useMemo(
    () => new Set(deletedContainerIds),
    [deletedContainerIds],
  );

  // Only the newest ledger entry for a still-deleted row offers Restore, so a
  // delete/restore history never shows duplicate buttons. Highest ledger_id
  // wins because the list can be sorted Oldest-first, and the lookup is global
  // so the button survives pagination and search.
  const latestDeletedIds = useLatestDeletedLedgerIds(
    character.id,
    deletedItemIds,
    deletedContainerIds,
  );

  const flatRows = useMemo<LedgerRow[]>(() => {
    const rows: LedgerRow[] = [];
    for (const group of groupLedgerEntriesByDay(ledger.data)) {
      rows.push({
        key: `day-${group.dayKey}`,
        type: "day",
        title: group.title,
      });
      group.entries.forEach((entry, index) => {
        rows.push({
          key: `entry-${entry.ledger_id}`,
          type: "entry",
          entry,
          isFirstInDay: index === 0,
          isLastInDay: index === group.entries.length - 1,
        });
      });
    }
    return rows;
  }, [ledger.data]);

  const isError =
    ledger.error !== undefined ||
    latestDeletedIds.error !== undefined ||
    items.error !== undefined ||
    deletedItems.error !== undefined ||
    deletedContainers.error !== undefined;

  const isReady =
    ledger.isReady &&
    items.isReady &&
    deletedItems.isReady &&
    deletedContainers.isReady;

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

  const renderEntryRow = (
    entry: Ledger,
    isFirstInDay: boolean,
    isLastInDay: boolean,
  ) => {
    const parsedTimestamp = parseLedgerTimestamp(entry.timestamp);
    const hasDelta = entry.copper_delta !== null && entry.copper_delta !== 0;
    const deltaColor =
      (entry.copper_delta ?? 0) > 0 ? theme.colors.success : theme.colors.error;

    const latestItemEntryId =
      entry.item_id === null
        ? undefined
        : latestDeletedIds.latestByItemId.get(entry.item_id);
    const latestContainerEntryId =
      entry.kind === "container" && entry.storage_location_id !== null
        ? latestDeletedIds.latestByContainerId.get(entry.storage_location_id)
        : undefined;

    const showItemRestore =
      entry.item_id !== null &&
      entry.event_type !== "item_restored" &&
      deletedItemIdSet.has(entry.item_id) &&
      latestItemEntryId === entry.ledger_id;
    const showContainerRestore =
      entry.storage_location_id !== null &&
      entry.event_type !== "container_restored" &&
      deletedContainerIdSet.has(entry.storage_location_id) &&
      latestContainerEntryId === entry.ledger_id;

    const isPressable =
      entry.item_id !== null && activeItemIds.has(entry.item_id);

    const rowStyle = {
      backgroundColor: theme.colors.surface,
      paddingHorizontal: theme.spacing.md,
      paddingVertical: theme.spacing.sm,
      minHeight: theme.layout.touchMin,
      borderTopLeftRadius: isFirstInDay ? theme.radius.lg : 0,
      borderTopRightRadius: isFirstInDay ? theme.radius.lg : 0,
      borderBottomLeftRadius: isLastInDay ? theme.radius.lg : 0,
      borderBottomRightRadius: isLastInDay ? theme.radius.lg : 0,
      borderCurve: "continuous" as const,
      borderColor: theme.colors.border,
      borderBottomWidth: isLastInDay ? 0 : theme.layout.hairline,
      marginBottom: isLastInDay ? theme.spacing.sm : 0,
    } as const;

    const body = (
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: theme.spacing.sm,
        }}
      >
        <Ionicons
          name={ENTRY_ICON[entry.kind]}
          size={18}
          color={theme.colors.textMuted}
        />
        <View style={{ flex: 1, gap: theme.spacing.xs }}>
          <ThemedText variant="subhead" style={{ color: theme.colors.text }}>
            {entry.message}
          </ThemedText>
          {parsedTimestamp !== null ? (
            <ThemedText
              variant="caption"
              style={{ fontVariant: ["tabular-nums"] }}
            >
              {formatLedgerTime(parsedTimestamp)}
            </ThemedText>
          ) : null}
        </View>
        <View style={{ alignItems: "flex-end", gap: theme.spacing.xs }}>
          {hasDelta && entry.copper_delta !== null ? (
            <ThemedText
              variant="caption"
              style={{
                color: deltaColor,
                fontWeight: "600",
                fontVariant: ["tabular-nums"],
              }}
            >
              {formatSignedCopper(entry.copper_delta)}
            </ThemedText>
          ) : null}
          {showItemRestore || showContainerRestore ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Restore"
              disabled={restoreAction.submitting}
              hitSlop={8}
              onPress={(event) => {
                event.stopPropagation();
                handleRestore(entry);
              }}
              style={({ pressed }) => ({
                borderWidth: 1,
                borderColor: theme.colors.accent,
                borderRadius: theme.radius.full,
                paddingHorizontal: theme.spacing.sm,
                paddingVertical: theme.spacing.xs,
                opacity: restoreAction.submitting
                  ? theme.opacity.disabled
                  : pressed
                    ? theme.opacity.pressed
                    : 1,
              })}
              testID={
                showItemRestore
                  ? `ledger-restore-item-${entry.item_id}`
                  : `ledger-restore-container-${entry.storage_location_id}`
              }
            >
              <ThemedText
                variant="caption"
                style={{ color: theme.colors.accent, fontWeight: "600" }}
              >
                Restore
              </ThemedText>
            </Pressable>
          ) : null}
        </View>
      </View>
    );

    if (!isPressable || entry.item_id === null) {
      return <View style={rowStyle}>{body}</View>;
    }

    const itemId = entry.item_id;
    return (
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          router.push({ pathname: "/ItemDetail", params: { itemId } });
        }}
        style={({ pressed }) => ({
          ...rowStyle,
          opacity: pressed ? theme.opacity.pressed : 1,
        })}
        testID={`ledger-entry-${entry.ledger_id}`}
      >
        {body}
      </Pressable>
    );
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      // 44pt is the standard iOS navigation bar height above the tab scene.
      keyboardVerticalOffset={Platform.OS === "ios" ? insets.top + 44 : 0}
      style={{ flex: 1, backgroundColor: theme.colors.background }}
    >
      <Stack.Screen
        options={{
          headerLeft: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={character.name}
              testID="ledger-character-switcher"
              onPress={() => {
                router.push("/ChangeCharacterSheet");
              }}
              style={({ pressed }) => ({
                paddingLeft: theme.spacing.sm,
                maxWidth: 220, // Keeps switcher clear of headerRight icons on narrow screens
                flexDirection: "row",
                alignItems: "center",
                gap: theme.spacing.xs,
                opacity: pressed ? theme.opacity.pressed : 1,
              })}
            >
              <ThemedText
                variant="headline"
                numberOfLines={1}
                // Cap Dynamic Type inside the fixed-height native nav bar to prevent vertical clipping.
                maxFontSizeMultiplier={1.35}
                style={{ color: theme.colors.accent, flexShrink: 1 }}
              >
                {character.name}
              </ThemedText>
              <AntDesign
                name="down"
                size={theme.layout.icon.xs}
                color={theme.colors.accent}
              />
            </Pressable>
          ),
          headerTitle: () => <></>,
          headerRight: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Settings"
              testID="ledger-settings-button"
              onPress={() => {
                router.push("/Settings");
              }}
              style={({ pressed }) => ({
                padding: theme.spacing.sm,
                opacity: pressed ? theme.opacity.pressed : 1,
              })}
            >
              <AntDesign name="setting" size={22} color={theme.colors.accent} />
            </Pressable>
          ),
        }}
      />

      <View style={{ flex: 1 }}>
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
              renderItem={({ item: row }) => {
                if (row.type === "day") {
                  return (
                    <View
                      style={{
                        paddingHorizontal: theme.spacing.xs,
                        paddingTop: theme.spacing.sm,
                        paddingBottom: theme.spacing.xs,
                      }}
                    >
                      <SectionLabel label={row.title} />
                    </View>
                  );
                }
                return renderEntryRow(
                  row.entry,
                  row.isFirstInDay,
                  row.isLastInDay,
                );
              }}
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
                  }}
                >
                  <ThemedText variant="subhead">
                    {deferredQuery.trim().length > 0
                      ? "No matching entries"
                      : "No activity yet"}
                  </ThemedText>
                </View>
              }
            />

            <View
              pointerEvents="box-none"
              onLayout={(event) => {
                const measured = Math.ceil(event.nativeEvent.layout.height);
                if (measured > 0 && measured !== dockHeight) {
                  setDockHeight(measured);
                }
              }}
              style={{
                position: "absolute",
                left: theme.spacing.sm,
                right: theme.spacing.sm,
                bottom: theme.spacing.md,
                flexDirection: "row",
                alignItems: "center",
                gap: theme.spacing.sm,
              }}
            >
              <View
                style={{
                  flex: 1,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: theme.spacing.xs,
                  borderRadius: theme.radius.full,
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                  borderWidth: 1,
                  paddingHorizontal: theme.spacing.md,
                  minHeight: SEARCH_PILL_MIN_HEIGHT,
                  boxShadow: theme.shadows.raised,
                }}
              >
                <Ionicons
                  name="search-outline"
                  size={18}
                  color={theme.colors.textMuted}
                />
                <Input
                  placeholder="Search ledger"
                  value={ui.query}
                  onChangeText={(query) => dispatch({ type: "SET_QUERY", query })}
                  returnKeyType="search"
                  testID="ledger-search-input"
                  style={{
                    flex: 1,
                    borderWidth: 0,
                    backgroundColor: "transparent",
                    paddingHorizontal: 0,
                    paddingVertical: theme.spacing.xs,
                  }}
                />
                {ui.query.length > 0 ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Clear search"
                    hitSlop={8}
                    onPress={() => dispatch({ type: "CLEAR_QUERY" })}
                    style={({ pressed }) => ({
                      opacity: pressed ? theme.opacity.pressed : 1,
                    })}
                    testID="ledger-search-clear"
                  >
                    <Ionicons
                      name="close-circle"
                      size={18}
                      color={theme.colors.textMuted}
                    />
                  </Pressable>
                ) : null}
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  ui.sortOrder === "desc"
                    ? "Sort oldest first"
                    : "Sort newest first"
                }
                onPress={() => {
                  dispatch({ type: "TOGGLE_SORT" });
                  listRef.current?.scrollToOffset({ offset: 0, animated: true });
                }}
                style={({ pressed }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  gap: theme.spacing.xs,
                  paddingHorizontal: theme.spacing.md,
                  minHeight: SEARCH_PILL_MIN_HEIGHT,
                  borderRadius: theme.radius.full,
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                  borderWidth: 1,
                  boxShadow: theme.shadows.raised,
                  opacity: pressed ? theme.opacity.pressed : 1,
                })}
                testID="ledger-sort-toggle"
              >
                <Ionicons
                  name={ui.sortOrder === "desc" ? "arrow-down" : "arrow-up"}
                  size={14}
                  color={theme.colors.accent}
                />
                <ThemedText
                  variant="caption"
                  style={{ color: theme.colors.accent, fontWeight: "600" }}
                >
                  {ui.sortOrder === "desc" ? "Newest" : "Oldest"}
                </ThemedText>
              </Pressable>
            </View>
          </>
        )}
      </View>
    </KeyboardAvoidingView>
  );
};

export default LedgerScreen;
