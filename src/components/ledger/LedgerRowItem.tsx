import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { SectionLabel } from "@/components/Basic/DisclosureSection";
import RowActionPill from "@/components/Basic/RowActionPill";
import ThemedText from "@/components/Basic/ThemedText";
import { Ledger, LedgerKind } from "@/db/schema";
import { LedgerRowStates } from "@/hooks/useLedgerRowStates";
import { useTheme } from "@/stores/ThemeContext";
import {
  formatLedgerTime,
  formatSignedCopper,
  groupLedgerEntriesByDay,
  parseLedgerTimestamp,
} from "@/utils/ledger";

export type LedgerRow =
  | { key: string; type: "day"; title: string }
  | {
      key: string;
      type: "entry";
      entry: Ledger;
      isFirstInDay: boolean;
      isLastInDay: boolean;
    };

export const buildLedgerRows = (entries: readonly Ledger[]): LedgerRow[] => {
  const rows: LedgerRow[] = [];
  for (const group of groupLedgerEntriesByDay(entries)) {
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
};

const ENTRY_ICON: Record<
  LedgerKind,
  "cube-outline" | "cash-outline" | "briefcase-outline"
> = {
  item: "cube-outline",
  currency: "cash-outline",
  container: "briefcase-outline",
};

interface LedgerRowItemProps {
  row: LedgerRow;
  rowStates: LedgerRowStates;
  restoring: boolean;
  onRestore: (entry: Ledger) => void;
}

const LedgerRowItem = ({
  row,
  rowStates,
  restoring,
  onRestore,
}: LedgerRowItemProps) => {
  const theme = useTheme();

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

  const { entry, isFirstInDay, isLastInDay } = row;
  const parsedTimestamp = parseLedgerTimestamp(entry.timestamp);
  const hasDelta = entry.copper_delta !== null && entry.copper_delta !== 0;
  const deltaColor =
    (entry.copper_delta ?? 0) > 0 ? theme.colors.success : theme.colors.error;

  // Only the newest ledger entry for a still-deleted row offers Restore, so a
  // delete/restore history never shows duplicate buttons. Highest ledger_id
  // wins because the list can be sorted Oldest-first, and the lookup is global
  // so the button survives pagination and search.
  const showItemRestore =
    entry.item_id !== null &&
    entry.event_type !== "item_restored" &&
    rowStates.latestDeletedItemLedgerId.get(entry.item_id) === entry.ledger_id;
  const showContainerRestore =
    entry.kind === "container" &&
    entry.storage_location_id !== null &&
    entry.event_type !== "container_restored" &&
    rowStates.latestDeletedContainerLedgerId.get(entry.storage_location_id) ===
      entry.ledger_id;

  const isPressable =
    entry.item_id !== null && rowStates.activeItemIds.has(entry.item_id);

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
          <RowActionPill
            label="Restore"
            accessibilityLabel="Restore"
            disabled={restoring}
            hitSlop={8}
            onPress={(event) => {
              event.stopPropagation();
              onRestore(entry);
            }}
            testID={
              showItemRestore
                ? `ledger-restore-item-${entry.item_id}`
                : `ledger-restore-container-${entry.storage_location_id}`
            }
          />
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

export default LedgerRowItem;
