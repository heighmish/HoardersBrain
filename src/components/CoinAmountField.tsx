import Badge from "@/components/Basic/Badge";
import Input from "@/components/Basic/Input";
import ThemedText from "@/components/Basic/ThemedText";
import { useLayout } from "@/hooks/useLayout";
import { useTheme } from "@/stores/ThemeContext";
import {
  amountToCopper,
  COIN_DENOMINATIONS,
  CoinDenomination,
  CoinPurse,
  creditPurse,
  deductFromPurse,
  formatPurseSummary,
  purseToCopper,
} from "@/utils/currency";
import { formatDecimal, parseNonNegative } from "@/utils/numbers";
import React from "react";
import { Pressable, Switch, View } from "react-native";

export interface CoinQuickAmount {
  label: string;
  amount: string;
  currency: CoinDenomination;
}

export interface CoinAmountFieldProps {
  direction: "spend" | "receive";
  amountText: string;
  onChangeAmountText: (value: string) => void;
  amountPlaceholder: string;
  currency: CoinDenomination;
  onChangeCurrency: (value: CoinDenomination) => void;
  purse: CoinPurse | null;
  applyToPurse?: boolean;
  onChangeApplyToPurse?: (value: boolean) => void;
  toggleTitle?: string;
  toggleSubtitle?: string;
  toggleTestID?: string;
  quickAmounts?: readonly CoinQuickAmount[];
  amountTestID: string;
  unitTestIdPrefix: string;
  dontDeductTestID?: string;
  useAvailableTestID?: string;
  previewLabel?: string;
  showPurseSummary?: boolean;
}

const CoinAmountField: React.FC<CoinAmountFieldProps> = ({
  direction,
  amountText,
  onChangeAmountText,
  amountPlaceholder,
  currency,
  onChangeCurrency,
  purse,
  applyToPurse,
  onChangeApplyToPurse,
  toggleTitle,
  toggleSubtitle,
  toggleTestID,
  quickAmounts,
  amountTestID,
  unitTestIdPrefix,
  dontDeductTestID,
  useAvailableTestID,
  previewLabel,
  showPurseSummary = true,
}) => {
  const theme = useTheme();
  const { isLargeText, isCompactWidth } = useLayout();

  const parsedAmount = parseNonNegative(amountText);
  const appliesToPurse = applyToPurse ?? true;
  const hasToggle = onChangeApplyToPurse !== undefined;
  const hasPositiveCopper = amountToCopper(parsedAmount, currency) > 0;
  const showPurseState = purse !== null && hasPositiveCopper;
  const stackField = isLargeText || isCompactWidth;

  const deduction =
    direction === "spend" && showPurseState && appliesToPurse && purse !== null
      ? deductFromPurse(purse, parsedAmount, currency)
      : null;
  const credited =
    direction === "receive" &&
    showPurseState &&
    appliesToPurse &&
    purse !== null
      ? creditPurse(purse, parsedAmount, currency)
      : null;
  const nextPurse =
    credited ??
    (deduction !== null && deduction.status !== "insufficient"
      ? deduction.nextPurse
      : null);
  const insufficient =
    deduction !== null && deduction.status === "insufficient"
      ? deduction
      : null;

  const availableCopper = purse === null ? 0 : purseToCopper(purse);
  const chipRow = {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: theme.spacing.xs,
  } as const;

  return (
    <View style={{ gap: theme.spacing.sm }}>
      <View
        style={
          stackField
            ? { gap: theme.spacing.sm }
            : {
                flexDirection: "row",
                gap: theme.spacing.sm,
                alignItems: "center",
              }
        }
      >
        <View style={stackField ? undefined : { flex: 1 }}>
          <Input
            keyboardType="decimal-pad"
            placeholder={amountPlaceholder}
            value={amountText}
            onChangeText={onChangeAmountText}
            testID={amountTestID}
          />
        </View>
        <View style={chipRow}>
          {COIN_DENOMINATIONS.map((unit) => {
            const selected = currency === unit;
            return (
              <Pressable
                key={`${unitTestIdPrefix}-${unit}`}
                onPress={() => onChangeCurrency(unit)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={({ pressed }) => ({
                  opacity: pressed ? theme.opacity.pressed : 1,
                })}
                testID={`${unitTestIdPrefix}-${unit}`}
              >
                <Badge
                  text={unit}
                  color={selected ? theme.colors.accent : theme.colors.border}
                  filled={selected}
                />
              </Pressable>
            );
          })}
        </View>
      </View>

      {quickAmounts !== undefined && quickAmounts.length > 0 ? (
        <View style={chipRow}>
          {quickAmounts.map((option) => {
            const selected =
              amountText.trim() === option.amount &&
              currency === option.currency;
            return (
              <Pressable
                key={`quick-${option.label}`}
                onPress={() => {
                  onChangeAmountText(option.amount);
                  onChangeCurrency(option.currency);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={({ pressed }) => ({
                  opacity: pressed ? theme.opacity.pressed : 1,
                })}
              >
                <Badge
                  text={option.label}
                  color={theme.colors.accent}
                  filled={selected}
                />
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {showPurseSummary && purse !== null ? (
        <ThemedText variant="caption" style={{ fontVariant: ["tabular-nums"] }}>
          Purse: {formatPurseSummary(purse)}
        </ThemedText>
      ) : null}

      {hasToggle && hasPositiveCopper ? (
        <Pressable
          style={({ pressed }) => ({
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            gap: theme.spacing.md,
            opacity: pressed ? theme.opacity.pressed : 1,
          })}
          accessibilityRole="switch"
          accessibilityState={{ checked: appliesToPurse }}
          onPress={() => onChangeApplyToPurse(!appliesToPurse)}
          testID={toggleTestID}
        >
          <View style={{ flex: 1, gap: theme.spacing.xs }}>
            {toggleTitle !== undefined ? (
              <ThemedText variant="body">{toggleTitle}</ThemedText>
            ) : null}
            {toggleSubtitle !== undefined ? (
              <ThemedText variant="caption">{toggleSubtitle}</ThemedText>
            ) : null}
          </View>
          <Switch
            accessible={false}
            value={appliesToPurse}
            onValueChange={onChangeApplyToPurse}
            trackColor={{
              false: theme.colors.border,
              true: theme.colors.accent,
            }}
          />
        </Pressable>
      ) : null}

      {previewLabel !== undefined && nextPurse !== null ? (
        <ThemedText variant="caption" style={{ fontVariant: ["tabular-nums"] }}>
          {previewLabel}: {formatPurseSummary(nextPurse)}
        </ThemedText>
      ) : null}

      {insufficient !== null ? (
        <View style={{ gap: theme.spacing.xs }}>
          <ThemedText
            variant="caption"
            style={{
              color: theme.colors.warning,
              fontVariant: ["tabular-nums"],
            }}
          >
            Exceeds purse ({insufficient.availableGold.toFixed(2)} gp available)
            {hasToggle ? " — purse will not be changed" : ""}
          </ThemedText>
          {hasToggle || availableCopper > 0 ? (
            <View style={chipRow}>
              {hasToggle ? (
                <Pressable
                  onPress={() => onChangeApplyToPurse(false)}
                  accessibilityRole="button"
                  style={({ pressed }) => ({
                    opacity: pressed ? theme.opacity.pressed : 1,
                  })}
                  testID={dontDeductTestID}
                >
                  <Badge
                    text="Don't deduct"
                    color={theme.colors.accent}
                    filled={false}
                  />
                </Pressable>
              ) : null}
              {availableCopper > 0 ? (
                <Pressable
                  onPress={() => {
                    onChangeAmountText(formatDecimal(availableCopper / 100));
                    onChangeCurrency("gp");
                  }}
                  accessibilityRole="button"
                  style={({ pressed }) => ({
                    opacity: pressed ? theme.opacity.pressed : 1,
                  })}
                  testID={useAvailableTestID}
                >
                  <Badge
                    text="Use available"
                    color={theme.colors.accent}
                    filled={false}
                  />
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
};

export default CoinAmountField;
