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

const LedgerSectionHeader = memo(function LedgerSectionHeader({
  title,
}: {
  title: string;
}) {
  return (
    <View style={styles.sectionHeader}>
      <SectionLabel label={title} />
    </View>
  );
});

interface LedgerEntryRowProps {
  entry: LedgerEntry;
  timeLabel: string;
  deltaLabel: string;
  isFirstInGroup: boolean;
  isLastInGroup: boolean;
  restoring: boolean;
  onRestore: (entry: LedgerEntry) => void;
}

const LedgerEntryRow = memo(function LedgerEntryRow({
  entry,
  timeLabel,
  deltaLabel,
  isFirstInGroup,
  isLastInGroup,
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
        isFirstInGroup && styles.rowFirst,
        isLastInGroup && styles.rowLast,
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
  if (row.type === "section") {
    return <LedgerSectionHeader title={row.title} />;
  }

  return (
    <LedgerEntryRow
      entry={row.entry}
      timeLabel={row.timeLabel}
      deltaLabel={row.deltaLabel}
      isFirstInGroup={row.isFirstInGroup}
      isLastInGroup={row.isLastInGroup}
      restoring={restoring && row.entry.restoreTarget !== null}
      onRestore={onRestore}
    />
  );
};

const styles = StyleSheet.create({
  sectionHeader: {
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
