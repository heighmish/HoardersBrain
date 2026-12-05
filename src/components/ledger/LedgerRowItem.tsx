import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { SectionLabel } from "@/components/Basic/DisclosureSection";
import RowActionPill from "@/components/Basic/RowActionPill";
import ThemedText from "@/components/Basic/ThemedText";
import { layout, radius, spacing } from "@/constants/theme";
import { Ledger, LedgerKind } from "@/db/schema";
import { LedgerRowStates } from "@/hooks/useLedgerRowStates";
import { useTheme } from "@/stores/ThemeContext";
import {
  formatSignedLedgerCopper,
  type CurrencySystem,
} from "@/utils/currency";
import {
  formatLedgerTime,
  groupLedgerEntriesByDay,
  parseLedgerTimestamp,
} from "@/utils/ledger";

export type LedgerRow =
  | { key: string; type: "day"; title: string }
  | {
      key: string;
      type: "entry";
      entry: Ledger;
      deltaLabel: string;
      isFirstInDay: boolean;
      isLastInDay: boolean;
    };

export const buildLedgerRows = (
  entries: readonly Ledger[],
  /** Null while currencies load; delta labels stay empty until then. */
  system: CurrencySystem | null,
): LedgerRow[] => {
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
        deltaLabel:
          system !== null &&
          entry.copper_delta !== null &&
          entry.copper_delta !== 0
            ? formatSignedLedgerCopper(system, entry.copper_delta)
            : "",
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
      <View style={styles.dayHeader}>
        <SectionLabel label={row.title} />
      </View>
    );
  }

  const { entry, deltaLabel, isFirstInDay, isLastInDay } = row;
  const parsedTimestamp = parseLedgerTimestamp(entry.timestamp);
  const timeLabel =
    parsedTimestamp !== null ? formatLedgerTime(parsedTimestamp) : "";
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

  const activeItemId =
    entry.item_id !== null && rowStates.activeItemIds.has(entry.item_id)
      ? entry.item_id
      : null;

  const rowMetaSummary = [timeLabel, deltaLabel]
    .filter((part) => part.length > 0)
    .join(", ");
  const a11yProps = {
    accessibilityLabel: entry.message,
    accessibilityValue:
      rowMetaSummary.length > 0 ? { text: rowMetaSummary } : undefined,
  };

  const bodyContent = (
    <>
      <Ionicons
        name={ENTRY_ICON[entry.kind]}
        size={18}
        color={theme.colors.textMuted}
        accessible={false}
        importantForAccessibility="no"
      />
      <View style={styles.textBlock}>
        <ThemedText variant="subhead" style={{ color: theme.colors.text }}>
          {entry.message}
        </ThemedText>
        {timeLabel.length > 0 ? (
          <ThemedText variant="caption" tabularNums>
            {timeLabel}
          </ThemedText>
        ) : null}
      </View>
      {deltaLabel.length > 0 ? (
        <ThemedText
          variant="caption"
          tabularNums
          style={[styles.delta, { color: deltaColor }]}
        >
          {deltaLabel}
        </ThemedText>
      ) : null}
    </>
  );

  const restorePill =
    showItemRestore || showContainerRestore ? (
      <RowActionPill
        label="Restore"
        accessibilityLabel="Restore"
        accessibilityHint={entry.message}
        disabled={restoring}
        onPress={() => onRestore(entry)}
        testID={
          showItemRestore
            ? `ledger-restore-item-${entry.item_id}`
            : `ledger-restore-container-${entry.storage_location_id}`
        }
      />
    ) : null;

  return (
    <View
      style={[
        styles.row,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
        },
        isFirstInDay && styles.rowFirst,
        isLastInDay && styles.rowLast,
      ]}
    >
      <View style={styles.rowInner}>
        {activeItemId !== null ? (
          <Pressable
            {...a11yProps}
            accessibilityRole="button"
            onPress={() => {
              router.push({
                pathname: "/ItemDetail",
                params: { itemId: activeItemId },
              });
            }}
            style={({ pressed }) => [
              styles.body,
              pressed && { opacity: theme.opacity.pressed },
            ]}
            testID={`ledger-entry-${entry.ledger_id}`}
          >
            {bodyContent}
          </Pressable>
        ) : (
          <View accessible {...a11yProps} style={styles.body}>
            {bodyContent}
          </View>
        )}
        {restorePill}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  dayHeader: {
    paddingHorizontal: spacing.xs,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
  },
  row: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: layout.touchMin,
    borderCurve: "continuous",
    borderBottomWidth: layout.hairline,
  },
  rowFirst: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  rowLast: {
    borderBottomWidth: 0,
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
    marginBottom: spacing.sm,
  },
  rowInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  body: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  textBlock: {
    flex: 1,
    gap: spacing.xs,
  },
  delta: {
    fontWeight: "600",
  },
});

export default LedgerRowItem;
