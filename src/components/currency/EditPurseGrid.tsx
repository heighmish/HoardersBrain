import Button from "@/components/Basic/Button";
import Input, { type InputRef } from "@/components/Basic/Input";
import ThemedText from "@/components/Basic/ThemedText";
import { layout, radius, spacing } from "@/constants/theme";
import { useTheme } from "@/stores/ThemeContext";
import {
  type CoinDenomination,
  type CoinPurse,
  type CurrencySystem,
  formatPurseSummary,
  formatSignedBase,
  parseEditPurseDraft,
  purseToBase,
} from "@/utils/currency";
import React, { useRef } from "react";
import { Pressable, StyleSheet, View } from "react-native";

interface EditCoin {
  unit: CoinDenomination;
  label: string;
}

interface EditCoinRows {
  /** Coins per full row; a shorter last row is padded with spacers. */
  columns: number;
  rows: readonly (readonly EditCoin[])[];
}

// Coin count → columns: 1–3 fit one row, 4 is the 2×2 5e grid, and wider
// sets cap at three so boxes keep a usable input width.
const columnsForCount = (count: number): number => {
  if (count <= 3) {
    return Math.max(1, count);
  }
  return count === 4 ? 2 : 3;
};

/** Definition rows in display order, laid out by coin count. */
const buildEditCoinRows = (system: CurrencySystem): EditCoinRows => {
  const columns = columnsForCount(system.definitions.length);
  const rows: EditCoin[][] = [];
  for (let index = 0; index < system.definitions.length; index += columns) {
    rows.push(
      system.definitions.slice(index, index + columns).map((definition) => ({
        unit: definition.abbreviation,
        label: definition.name,
      })),
    );
  }
  return { columns, rows };
};

interface EditPurseGridProps {
  purse: CoinPurse;
  system: CurrencySystem;
  draft: Record<CoinDenomination, string>;
  note: string;
  submitting: boolean;
  onChangeCoin: (currency: CoinDenomination, value: string) => void;
  onChangeNote: (value: string) => void;
  onSubmit: () => void;
}

const EditPurseGrid: React.FC<EditPurseGridProps> = ({
  purse,
  system,
  draft,
  note,
  submitting,
  onChangeCoin,
  onChangeNote,
  onSubmit,
}) => {
  const theme = useTheme();
  const editInputRefs = useRef<
    Partial<Record<CoinDenomination, InputRef | null>>
  >({});

  const { columns, rows: coinRows } = buildEditCoinRows(system);
  const editedPurse = parseEditPurseDraft(system, draft);
  const isChanged = (currency: CoinDenomination) =>
    (editedPurse[currency] ?? 0) !== (purse[currency] ?? 0);
  const editChanged = system.definitions.some(({ abbreviation }) =>
    isChanged(abbreviation),
  );
  const editBaseDelta =
    purseToBase(system, editedPurse) - purseToBase(system, purse);

  return (
    <View style={styles.panel}>
      <View style={styles.rows}>
        {coinRows.map((row, rowIndex) => (
          <View key={row.map((coin) => coin.unit).join("-")} style={styles.row}>
            {row.map((coin) => (
              <Pressable
                key={coin.unit}
                accessible={false}
                onPress={() => editInputRefs.current[coin.unit]?.focus()}
                style={({ pressed }) => [
                  styles.coinBox,
                  {
                    backgroundColor: theme.colors.background,
                    // borderControl keeps an unchanged field edge above the
                    // 3:1 non-text contrast floor (WCAG 1.4.11).
                    borderColor: isChanged(coin.unit)
                      ? theme.colors.accent
                      : theme.colors.borderControl,
                    opacity: pressed ? theme.opacity.pressed : 1,
                  },
                ]}
              >
                <Input
                  ref={(node) => {
                    editInputRefs.current[coin.unit] = node;
                  }}
                  variant="bare"
                  keyboardType="number-pad"
                  value={draft[coin.unit]}
                  onChangeText={(value) => onChangeCoin(coin.unit, value)}
                  placeholder="0"
                  accessibilityLabel={coin.label}
                  testID={`currency-edit-${coin.unit}-input`}
                  style={styles.coinInput}
                />
                <ThemedText variant="subhead" style={styles.coinUnit}>
                  {coin.unit}
                </ThemedText>
              </Pressable>
            ))}
            {Array.from({ length: columns - row.length }, (_, index) => (
              <View
                key={`spacer-${rowIndex}-${index}`}
                style={styles.coinSpacer}
              />
            ))}
          </View>
        ))}
      </View>
      {editChanged ? (
        <ThemedText
          variant="caption"
          tabularNums
          accessibilityLiveRegion="polite"
          testID="currency-edit-preview"
        >
          After editing: {formatPurseSummary(system, editedPurse)}
          {editBaseDelta !== 0 ? (
            <ThemedText
              variant="caption"
              tabularNums
              style={[
                styles.previewDelta,
                {
                  color:
                    editBaseDelta > 0
                      ? theme.colors.success
                      : theme.colors.error,
                },
              ]}
            >
              {" "}
              ({formatSignedBase(system, editBaseDelta)})
            </ThemedText>
          ) : null}
        </ThemedText>
      ) : null}
      <Input
        variant="inset"
        returnKeyType="done"
        placeholder="Note (optional)"
        value={note}
        onChangeText={onChangeNote}
        testID="currency-edit-note-input"
      />
      <Button
        title="Save"
        onPress={onSubmit}
        loading={submitting}
        disabled={submitting || !editChanged}
        testID="update-currency-button"
        fullWidth
      />
    </View>
  );
};

const styles = StyleSheet.create({
  panel: {
    gap: spacing.md,
  },
  rows: {
    gap: spacing.sm,
  },
  row: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  coinSpacer: {
    flex: 1,
  },
  coinBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    borderWidth: layout.hairline,
    borderRadius: radius.md,
    borderCurve: "continuous",
    paddingHorizontal: spacing.md,
    minHeight: layout.touchMin,
  },
  coinInput: {
    flex: 1,
    alignSelf: "stretch",
    textAlignVertical: "center",
    fontVariant: ["tabular-nums"],
  },
  coinUnit: {
    fontWeight: "600",
    flexShrink: 0,
  },
  previewDelta: {
    fontWeight: "600",
  },
});

export default EditPurseGrid;
