import AppHeader from "@/components/Basic/AppHeader";
import { BadgeChip, ChipGroup } from "@/components/Basic/Badge";
import Button from "@/components/Basic/Button";
import { SectionLabel } from "@/components/Basic/DisclosureSection";
import FormFooter, { FORM_FOOTER_OFFSET } from "@/components/Basic/FormFooter";
import Input, { InputRef } from "@/components/Basic/Input";
import ThemedText, { InlineError } from "@/components/Basic/ThemedText";
import { layout, radius, spacing } from "@/constants/theme";
import { useDatabase } from "@/db/DatabaseProvider";
import {
  addCurrency,
  CurrencyValidationErrorException,
  deleteCurrency,
  updateCurrency,
} from "@/db/repositories";
import type { CurrencyDefinition } from "@/db/schema";
import { useCharacterCurrencies } from "@/hooks/useCharacterCurrencies";
import { useCharacterItems } from "@/hooks/useCharacterItems";
import {
  type CurrencyFormAction,
  useCurrencyFormState,
} from "@/hooks/useCurrencyFormState";
import { useSelectedCharacter } from "@/stores/CharacterContext";
import { useTheme } from "@/stores/ThemeContext";
import type { CoinPurse } from "@/utils/currency";
import {
  type CurrencyDeletionPlan,
  type CurrencyFormInput,
  type CurrencyValidationError,
  MAX_ABBREVIATION_LENGTH,
  planCurrencyDeletion,
  planCurrencyWrite,
} from "@/utils/currencyDefinitions";
import { formatDecimal, parsePositiveInt } from "@/utils/numbers";
import { parseIdParam } from "@/utils/params";
import { AntDesign } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { Alert, Keyboard, Pressable, StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";

const errorMessage = (error: CurrencyValidationError): string => {
  switch (error.code) {
    case "name_required":
      return "Name is required";
    case "abbreviation_invalid":
      return "Use 1–3 characters";
    case "abbreviation_taken":
      return "Abbreviation already used";
    case "count_invalid":
      return "Enter a whole number";
    case "reference_missing":
      return "Pick a coin";
    case "too_many":
      return "Up to 6 currencies";
    case "duplicate_value":
      return "Another coin has this value";
    case "not_whole_multiple":
      return `Every coin must be a whole number of ${error.smallestAbbreviation}`;
    case "ratio_too_large":
      return "Value out of range";
    default:
      return "Failed to save currency.";
  }
};

const deletionMessage = (
  definition: CurrencyDefinition,
  plan: CurrencyDeletionPlan,
  definitions: readonly CurrencyDefinition[],
  balance: number,
  affectedItems: number,
): string => {
  const lines: string[] = [];
  const converted = [...plan.convertedPurse].flatMap(([currencyId, amount]) => {
    const coin = definitions.find(
      (candidate) => candidate.currency_id === currencyId,
    );
    return coin === undefined ? [] : [`+${amount} ${coin.abbreviation}`];
  });

  if (balance > 0 && converted.length > 0) {
    lines.push(
      `${balance} ${definition.abbreviation} converts to ${converted.join(", ")}.`,
    );
  }
  if (plan.lostCoins > 0) {
    lines.push(
      `${Math.floor(plan.lostCoins)} ${definition.abbreviation} can't be converted and will be lost.`,
    );
  }
  if (affectedItems > 0) {
    const primary = definitions.find((candidate) => candidate.is_primary);
    if (primary !== undefined) {
      lines.push(
        `${affectedItems} item price${affectedItems === 1 ? "" : "s"} change to ${primary.abbreviation}.`,
      );
    }
  }

  return lines.join("\n");
};

const FixedValue = ({ value }: { value: string }) => {
  const theme = useTheme();

  return (
    <View
      style={[
        styles.fixedValue,
        {
          backgroundColor: theme.colors.background,
          borderColor: theme.colors.border,
        },
      ]}
    >
      <ThemedText variant="body" tabularNums>
        {value}
      </ThemedText>
    </View>
  );
};

const CurrencyFormPage = () => {
  const theme = useTheme();
  const { currencyId } = useLocalSearchParams<{ currencyId?: string }>();
  const parsedId = parseIdParam(currencyId);
  const character = useSelectedCharacter();
  const currencies = useCharacterCurrencies(character.id);
  const title = currencyId === undefined ? "New currency" : "Edit currency";

  if (currencyId !== undefined && parsedId === null) {
    return (
      <View style={[styles.flex, { backgroundColor: theme.colors.background }]}>
        <AppHeader title={title} />
      </View>
    );
  }

  if (currencies.error !== undefined) {
    return (
      <View style={[styles.flex, { backgroundColor: theme.colors.background }]}>
        <AppHeader title={title} />
        <View style={styles.content}>
          <ThemedText variant="body">
            Failed to load currency information
          </ThemedText>
        </View>
      </View>
    );
  }

  const editing =
    currencies.isReady && parsedId !== null
      ? (currencies.definitions.find(
          (definition) => definition.currency_id === parsedId,
        ) ?? null)
      : null;

  return (
    <View style={[styles.flex, { backgroundColor: theme.colors.background }]}>
      <AppHeader title={title} />
      {currencies.isReady && (parsedId === null || editing !== null) ? (
        <CurrencyForm
          key={`${character.id}-${parsedId ?? "new"}`}
          characterId={character.id}
          definitions={currencies.definitions}
          purse={currencies.purse}
          editing={editing}
        />
      ) : null}
    </View>
  );
};

interface CurrencyFormProps {
  characterId: number;
  definitions: readonly CurrencyDefinition[];
  purse: CoinPurse;
  editing: CurrencyDefinition | null;
}

const CurrencyForm = ({
  characterId,
  definitions,
  purse,
  editing,
}: CurrencyFormProps) => {
  const theme = useTheme();
  const db = useDatabase();
  const items = useCharacterItems(characterId);
  const [state, dispatch] = useCurrencyFormState({ definitions, editing });
  const [submitting, setSubmitting] = useState<"save" | "delete" | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const lockRef = useRef(false);
  const abbreviationRef = useRef<InputRef>(null);
  const countRef = useRef<InputRef>(null);

  const update = (action: CurrencyFormAction) => {
    setActionError(null);
    dispatch(action);
  };

  const others = definitions.filter(
    (definition) => definition.currency_id !== editing?.currency_id,
  );
  // A lone coin has no rate to express, and the planner still requires a
  // positive count, so a hidden rate supplies 1.
  const count =
    others.length === 0 ? 1 : (parsePositiveInt(state.countText) ?? 0);
  const input: CurrencyFormInput = {
    name: state.name,
    abbreviation: state.abbreviation,
    rate: {
      direction: state.direction,
      count,
      referenceCurrencyId: state.referenceCurrencyId,
    },
    isPrimary: editing?.is_primary ?? false,
  };
  const planResult = planCurrencyWrite(
    definitions,
    editing?.currency_id ?? null,
    input,
  );

  // On Add, a field the user hasn't reached yet shouldn't raise its own error.
  const pendingEmptyField =
    !planResult.ok &&
    editing === null &&
    ((planResult.error.code === "name_required" &&
      state.name.trim().length === 0) ||
      (planResult.error.code === "abbreviation_invalid" &&
        state.abbreviation.trim().length === 0) ||
      (planResult.error.code === "count_invalid" &&
        state.countText.trim().length === 0));
  const validationMessage =
    !planResult.ok && !pendingEmptyField
      ? errorMessage(planResult.error)
      : null;

  const primary = definitions.find((definition) => definition.is_primary);
  let ratePreview: string | null = null;
  if (planResult.ok && !input.isPrimary && primary !== undefined) {
    const plannedPrimary =
      planResult.plan.factor > 1
        ? (planResult.plan.unitValues.get(primary.currency_id) ??
          primary.unit_value * planResult.plan.factor)
        : primary.unit_value;
    const ratio = planResult.plan.targetUnitValue / plannedPrimary;
    if (
      plannedPrimary > 0 &&
      Number.isFinite(ratio) &&
      Math.abs(ratio * 100 - Math.round(ratio * 100)) < 1e-9
    ) {
      ratePreview = `1 ${planResult.plan.abbreviation} = ${formatDecimal(ratio)} ${primary.abbreviation}`;
    }
  }

  const abbreviationLabel =
    state.abbreviation.trim().length > 0 ? state.abbreviation.trim() : "?";

  const save = () => {
    if (lockRef.current || !planResult.ok) {
      return;
    }

    Keyboard.dismiss();
    lockRef.current = true;
    setSubmitting("save");
    setActionError(null);

    void (async () => {
      try {
        if (editing === null) {
          await addCurrency(db, characterId, input);
        } else {
          await updateCurrency(db, characterId, editing.currency_id, input);
        }
        router.back();
      } catch (error) {
        setActionError(
          error instanceof CurrencyValidationErrorException
            ? errorMessage(error.error)
            : "Failed to save currency.",
        );
        lockRef.current = false;
        setSubmitting(null);
      }
    })();
  };

  const performDelete = () => {
    if (editing === null || lockRef.current) {
      return;
    }

    lockRef.current = true;
    setSubmitting("delete");
    setActionError(null);

    void (async () => {
      try {
        await deleteCurrency(db, characterId, editing.currency_id);
        router.back();
      } catch (error) {
        setActionError(
          error instanceof CurrencyValidationErrorException
            ? errorMessage(error.error)
            : "Failed to delete currency.",
        );
        lockRef.current = false;
        setSubmitting(null);
      }
    })();
  };

  const affectedItems =
    items.isReady && items.error === undefined
      ? items.data.filter(
          (item) =>
            item.value !== null &&
            item.value_currency !== null &&
            editing !== null &&
            item.value_currency.toLowerCase() ===
              editing.abbreviation.toLowerCase(),
        ).length
      : 0;

  const confirmDelete = () => {
    if (editing === null || lockRef.current) {
      return;
    }

    setActionError(null);
    const balances = new Map(
      definitions.map((definition) => [
        definition.currency_id,
        purse[definition.abbreviation] ?? 0,
      ]),
    );
    const deletion = planCurrencyDeletion(
      definitions,
      balances,
      editing.currency_id,
    );
    if (!deletion.ok) {
      setActionError(errorMessage(deletion.error));
      return;
    }

    const balance = purse[editing.abbreviation] ?? 0;
    if (balance === 0 && affectedItems === 0) {
      performDelete();
      return;
    }

    const message = deletionMessage(
      editing,
      deletion.plan,
      definitions,
      balance,
      affectedItems,
    );
    Alert.alert(
      `Delete ${editing.name}?`,
      message.length > 0 ? message : undefined,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: performDelete },
      ],
    );
  };

  return (
    <View style={styles.flex}>
      <KeyboardAwareScrollView
        style={styles.flex}
        bottomOffset={FORM_FOOTER_OFFSET}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        <Input
          placeholder="Name"
          value={state.name}
          onChangeText={(value) => update({ type: "SET_NAME", value })}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => abbreviationRef.current?.focus()}
          testID="currency-name-input"
        />
        <Input
          ref={abbreviationRef}
          placeholder="Abbreviation"
          value={state.abbreviation}
          onChangeText={(value) => update({ type: "SET_ABBREVIATION", value })}
          maxLength={MAX_ABBREVIATION_LENGTH}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType={others.length > 0 ? "next" : "done"}
          submitBehavior={others.length > 0 ? "submit" : "blurAndSubmit"}
          onSubmitEditing={() => countRef.current?.focus()}
          testID="currency-abbreviation-input"
        />

        {others.length > 0 ? (
          <View style={styles.section}>
            <SectionLabel label="Value" />
            <View style={styles.rateRow}>
              {state.direction === "each" ? (
                <>
                  <FixedValue value="1" />
                  <ThemedText
                    variant="body"
                    numberOfLines={1}
                    style={styles.rateAbbreviation}
                  >
                    {abbreviationLabel}
                  </ThemedText>
                  <ThemedText variant="body">=</ThemedText>
                  <Input
                    ref={countRef}
                    keyboardType="number-pad"
                    returnKeyType="done"
                    onSubmitEditing={Keyboard.dismiss}
                    value={state.countText}
                    onChangeText={(value) =>
                      update({ type: "SET_COUNT", value })
                    }
                    accessibilityLabel="Rate count"
                    style={styles.countInput}
                    testID="currency-count-input"
                  />
                </>
              ) : (
                <>
                  <Input
                    ref={countRef}
                    keyboardType="number-pad"
                    returnKeyType="done"
                    onSubmitEditing={Keyboard.dismiss}
                    value={state.countText}
                    onChangeText={(value) =>
                      update({ type: "SET_COUNT", value })
                    }
                    accessibilityLabel="Rate count"
                    style={styles.countInput}
                    testID="currency-count-input"
                  />
                  <ThemedText
                    variant="body"
                    numberOfLines={1}
                    style={styles.rateAbbreviation}
                  >
                    {abbreviationLabel}
                  </ThemedText>
                  <ThemedText variant="body">=</ThemedText>
                  <FixedValue value="1" />
                </>
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Swap direction"
                onPress={() => update({ type: "TOGGLE_DIRECTION" })}
                style={({ pressed }) => [
                  styles.swapButton,
                  pressed && { opacity: theme.opacity.pressed },
                ]}
                testID="currency-direction-swap"
              >
                <AntDesign
                  name="swap"
                  size={theme.layout.icon.md}
                  color={theme.colors.accent}
                />
              </Pressable>
            </View>

            <ChipGroup accessibilityRole="radiogroup">
              {others.map((definition) => (
                <BadgeChip
                  key={definition.currency_id}
                  label={definition.abbreviation}
                  selected={
                    state.referenceCurrencyId === definition.currency_id
                  }
                  accessibilityRole="radio"
                  onPress={() =>
                    update({
                      type: "SET_REFERENCE",
                      value: definition.currency_id,
                    })
                  }
                  testID={`currency-reference-${definition.abbreviation}`}
                />
              ))}
            </ChipGroup>
          </View>
        ) : null}

        {ratePreview !== null ? (
          <ThemedText variant="caption">{ratePreview}</ThemedText>
        ) : null}

        <InlineError message={actionError ?? validationMessage} />

        {editing !== null && !editing.is_primary ? (
          <Button
            title="Delete Currency"
            variant="destructiveOutline"
            onPress={confirmDelete}
            disabled={
              submitting !== null || !items.isReady || items.error !== undefined
            }
            loading={submitting === "delete"}
            testID="currency-delete-button"
            fullWidth
          />
        ) : null}
      </KeyboardAwareScrollView>
      <FormFooter>
        <Button
          title={editing === null ? "Add Currency" : "Save"}
          onPress={save}
          disabled={!planResult.ok || submitting !== null}
          loading={submitting === "save"}
          testID="currency-save-button"
          fullWidth
        />
      </FormFooter>
    </View>
  );
};

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    padding: spacing.md,
    gap: spacing.md,
  },
  section: {
    gap: spacing.sm,
  },
  rateRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing.xs,
  },
  fixedValue: {
    minWidth: layout.touchMin,
    minHeight: layout.touchMin,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: layout.hairline,
    borderRadius: radius.md,
    borderCurve: "continuous",
    paddingHorizontal: spacing.sm,
  },
  rateAbbreviation: {
    flexShrink: 1,
    fontWeight: "600",
  },
  countInput: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: layout.touchMin,
    textAlign: "center",
    fontVariant: ["tabular-nums"],
  },
  swapButton: {
    minWidth: layout.touchMin,
    minHeight: layout.touchMin,
    alignItems: "center",
    justifyContent: "center",
  },
});

export default CurrencyFormPage;
