import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { memo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { SectionLabel } from "@/components/Basic/DisclosureSection";
import RowActionPill from "@/components/Basic/RowActionPill";
import ThemedText from "@/components/Basic/ThemedText";
import { layout, radius, spacing } from "@/constants/theme";
import { LedgerKind } from "@/db/schema";
import { useTheme } from "@/stores/ThemeContext";
import type { LedgerEntry, LedgerRow } from "@/utils/ledger";

const ENTRY_ICON: Record<
  LedgerKind,
  "cube-outline" | "cash-outline" | "briefcase-outline"
> = {
  item: "cube-outline",
  currency: "cash-outline",
  container: "briefcase-outline",
};

const LedgerDayHeader = memo(function LedgerDayHeader({
  title,
}: {
  title: string;
}) {
  return (
    <View style={styles.dayHeader}>
      <SectionLabel label={title} />
    </View>
  );
});

interface LedgerEntryRowProps {
  entry: LedgerEntry;
  timeLabel: string;
  deltaLabel: string;
  isFirstInDay: boolean;
  isLastInDay: boolean;
  restoring: boolean;
  onRestore: (entry: LedgerEntry) => void;
}

const LedgerEntryRow = memo(function LedgerEntryRow({
  entry,
  timeLabel,
  deltaLabel,
  isFirstInDay,
  isLastInDay,
  restoring,
  onRestore,
}: LedgerEntryRowProps) {
  const theme = useTheme();
  const { activeItemId, restoreTarget } = entry;
  const deltaColor =
    (entry.value_delta ?? 0) > 0 ? theme.colors.success : theme.colors.error;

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
        <ThemedText variant="subhead" tone="default">
          {entry.message}
        </ThemedText>
        {timeLabel.length > 0 ? (
          <ThemedText variant="footnote" tabularNums>
            {timeLabel}
          </ThemedText>
        ) : null}
      </View>
      {deltaLabel.length > 0 ? (
        <ThemedText
          variant="footnote"
          emphasis="semibold"
          tabularNums
          style={{ color: deltaColor }}
        >
          {deltaLabel}
        </ThemedText>
      ) : null}
    </>
  );

  const restorePill =
    restoreTarget !== null ? (
      <RowActionPill
        label="Restore"
        accessibilityLabel="Restore"
        accessibilityHint={entry.message}
        disabled={restoring}
        onPress={() => onRestore(entry)}
        testID={
          restoreTarget === "item"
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
});

interface LedgerRowItemProps {
  row: LedgerRow;
  restoring: boolean;
  onRestore: (entry: LedgerEntry) => void;
}

const LedgerRowItem = ({ row, restoring, onRestore }: LedgerRowItemProps) => {
  if (row.type === "day") {
    return <LedgerDayHeader title={row.title} />;
  }

  return (
    <LedgerEntryRow
      entry={row.entry}
      timeLabel={row.timeLabel}
      deltaLabel={row.deltaLabel}
      isFirstInDay={row.isFirstInDay}
      isLastInDay={row.isLastInDay}
      restoring={restoring && row.entry.restoreTarget !== null}
      onRestore={onRestore}
    />
  );
};

const styles = StyleSheet.create({
  dayHeader: {
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
  },
  row: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: layout.rowMin,
    borderCurve: "continuous",
    borderLeftWidth: layout.hairline,
    borderRightWidth: layout.hairline,
    borderBottomWidth: layout.hairline,
  },
  rowFirst: {
    borderTopWidth: layout.hairline,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  rowLast: {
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
});

export default LedgerRowItem;
