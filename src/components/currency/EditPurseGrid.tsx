import Button from "@/components/Basic/Button";
import Input, { type InputRef } from "@/components/Basic/Input";
import ThemedText from "@/components/Basic/ThemedText";
import {
  EDIT_COIN_ROWS,
  currencySheetInputStyle,
} from "@/constants/currencySheet";
import { useTheme } from "@/stores/ThemeContext";
import {
  type CoinDenomination,
  type CoinPurse,
  formatPurseSummary,
  purseToCopper,
} from "@/utils/currency";
import { formatSignedCopper } from "@/utils/ledger";
import React, { useRef } from "react";
import { Pressable, View } from "react-native";

interface EditPurseGridProps {
  purse: CoinPurse;
  editedPurse: CoinPurse;
  draft: Record<CoinDenomination, string>;
  note: string;
  submitting: boolean;
  onChangeCoin: (currency: CoinDenomination, value: string) => void;
  onChangeNote: (value: string) => void;
  onSubmit: () => void;
}

const EditPurseGrid: React.FC<EditPurseGridProps> = ({
  purse,
  editedPurse,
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

  const editChanged =
    editedPurse.platinum !== purse.platinum ||
    editedPurse.gold !== purse.gold ||
    editedPurse.silver !== purse.silver ||
    editedPurse.copper !== purse.copper;
  const editCopperDelta = purseToCopper(editedPurse) - purseToCopper(purse);

  return (
    <View style={{ gap: theme.spacing.md }}>
      <View style={{ gap: theme.spacing.sm }}>
        {EDIT_COIN_ROWS.map((row) => (
          <View
            key={row.map((coin) => coin.unit).join("-")}
            style={{ flexDirection: "row", gap: theme.spacing.sm }}
          >
            {row.map((coin) => {
              const isChanged = editedPurse[coin.key] !== purse[coin.key];
              return (
                <Pressable
                  key={coin.unit}
                  accessible={false}
                  onPress={() => editInputRefs.current[coin.unit]?.focus()}
                  style={({ pressed }) => ({
                    flex: 1,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: theme.spacing.xs,
                    backgroundColor: theme.colors.background,
                    borderColor: isChanged
                      ? theme.colors.accent
                      : theme.colors.border,
                    borderWidth: theme.layout.hairline,
                    borderRadius: theme.radius.md,
                    borderCurve: "continuous",
                    paddingHorizontal: theme.spacing.md,
                    minHeight: theme.layout.touchMin,
                    opacity: pressed ? theme.opacity.pressed : 1,
                  })}
                >
                  <Input
                    ref={(node) => {
                      editInputRefs.current[coin.unit] = node;
                    }}
                    keyboardType="number-pad"
                    value={draft[coin.unit]}
                    onChangeText={(value) => onChangeCoin(coin.unit, value)}
                    placeholder="0"
                    accessibilityLabel={coin.label}
                    testID={`currency-edit-${coin.unit}-input`}
                    style={{
                      flex: 1,
                      alignSelf: "stretch",
                      borderWidth: 0,
                      backgroundColor: "transparent",
                      paddingHorizontal: 0,
                      paddingVertical: theme.spacing.xs,
                      textAlignVertical: "center",
                      fontVariant: ["tabular-nums"],
                    }}
                  />
                  <ThemedText
                    variant="subhead"
                    style={{ fontWeight: "600", flexShrink: 0 }}
                  >
                    {coin.unit}
                  </ThemedText>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
      {editChanged ? (
        <ThemedText
          variant="caption"
          style={{ fontVariant: ["tabular-nums"] }}
          testID="currency-edit-preview"
        >
          After editing: {formatPurseSummary(editedPurse)}
          {editCopperDelta !== 0 ? (
            <ThemedText
              variant="caption"
              style={{
                color:
                  editCopperDelta > 0
                    ? theme.colors.success
                    : theme.colors.error,
                fontWeight: "600",
                fontVariant: ["tabular-nums"],
              }}
            >
              {" "}
              ({formatSignedCopper(editCopperDelta)})
            </ThemedText>
          ) : null}
        </ThemedText>
      ) : null}
      <Input
        placeholder="Note (optional)"
        value={note}
        onChangeText={onChangeNote}
        testID="currency-edit-note-input"
        style={currencySheetInputStyle(theme)}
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

export default EditPurseGrid;
