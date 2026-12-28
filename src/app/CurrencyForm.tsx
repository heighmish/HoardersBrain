import { ChipRadioGroup } from "@/components/Basic/Badge";
import Button from "@/components/Basic/Button";
import { Section } from "@/components/Basic/DisclosureSection";
import Field from "@/components/Basic/Field";
import IconButton from "@/components/Basic/IconButton";
import Input, { InputRef } from "@/components/Basic/Input";
import { Page, PageScroll } from "@/components/Basic/Page";
import ScreenState from "@/components/Basic/ScreenState";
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
import { useAsyncAction } from "@/hooks/useAsyncAction";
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
  CURRENCY_LOAD_ERROR,
  type CurrencyDeletionPlan,
  type CurrencyFormInput,
  type CurrencyValidationError,
  countItemsPricedIn,
  describePrimaryRate,
  MAX_ABBREVIATION_LENGTH,
  planCurrencyDeletion,
  planCurrencyWrite,
} from "@/utils/currencyDefinitions";
import { parsePositiveInt } from "@/utils/numbers";
import { parseIdParam } from "@/utils/params";
import { AntDesign } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useRef } from "react";
import { Alert, Keyboard, StyleSheet, View } from "react-native";

type DeletionCopyRow = Pick<
  CurrencyDefinition,
  "currency_id" | "abbreviation" | "is_primary"
>;

/** Form copy for a write-plan validation error. */
const currencyValidationMessage = (error: CurrencyValidationError): string => {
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

/** Confirmation copy for a planned deletion, one line per consequence. */
const currencyDeletionMessage = (
  definition: DeletionCopyRow,
  plan: CurrencyDeletionPlan,
  definitions: readonly DeletionCopyRow[],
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
  const { currencyId } = useLocalSearchParams<{ currencyId?: string }>();
  const parsedId = parseIdParam(currencyId);
  const character = useSelectedCharacter();
  const currencies = useCharacterCurrencies(character.id);
  const title = currencyId === undefined ? "New currency" : "Edit currency";

  if (currencyId !== undefined && parsedId === null) {
    return (
      <Page title={title}>
        <ScreenState
          kind="message"
          message="Currency not found"
          actionLabel="Back"
          onAction={() => router.back()}
        />
      </Page>
    );
  }

  if (currencies.error !== undefined) {
    return (
      <Page title={title}>
        <ScreenState
          kind="message"
          message={CURRENCY_LOAD_ERROR}
          actionLabel="Back"
          onAction={() => router.back()}
        />
      </Page>
    );
  }

  if (!currencies.isReady) {
    return (
      <Page title={title}>
        <ScreenState kind="loading" />
      </Page>
    );
  }

  const editing =
    parsedId !== null
      ? (currencies.definitions.find(
          (definition) => definition.currency_id === parsedId,
        ) ?? null)
      : null;

  if (parsedId !== null && editing === null) {
    return (
      <Page title={title}>
        <ScreenState
          kind="message"
          message="Currency not found"
          actionLabel="Back"
          onAction={() => router.back()}
        />
      </Page>
    );
  }

  return (
    <Page title={title}>
      <CurrencyForm
        key={`${character.id}-${parsedId ?? "new"}`}
        characterId={character.id}
        definitions={currencies.definitions}
        purse={currencies.purse}
        editing={editing}
      />
    </Page>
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
  const action = useAsyncAction<"save" | "delete">({
    keepBusyOnSuccess: true,
  });
  const abbreviationRef = useRef<InputRef>(null);
  const countRef = useRef<InputRef>(null);

  const update = (next: CurrencyFormAction) => {
    action.clearError();
    dispatch(next);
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
      ? currencyValidationMessage(planResult.error)
      : null;

  const primary = definitions.find((definition) => definition.is_primary);
  const ratePreview =
    planResult.ok && !input.isPrimary && primary !== undefined
      ? describePrimaryRate(planResult.plan, primary)
      : null;

  const abbreviationLabel =
    state.abbreviation.trim().length > 0 ? state.abbreviation.trim() : "?";

  const currencyError =
    (fallback: string) =>
    (err: unknown): string =>
      err instanceof CurrencyValidationErrorException
        ? currencyValidationMessage(err.error)
        : fallback;

  const save = () => {
    if (!planResult.ok || action.submitting) {
      return;
    }

    Keyboard.dismiss();
    void action.run(
      async () => {
        if (editing === null) {
          await addCurrency(db, characterId, input);
        } else {
          await updateCurrency(db, characterId, editing.currency_id, input);
        }
        router.back();
      },
      currencyError("Failed to save currency."),
      "save",
    );
  };

  const performDelete = () => {
    if (editing === null || action.submitting) {
      return;
    }

    void action.run(
      async () => {
        await deleteCurrency(db, characterId, editing.currency_id);
        router.back();
      },
      currencyError("Failed to delete currency."),
      "delete",
    );
  };

  const affectedItems =
    items.isReady && items.error === undefined
      ? countItemsPricedIn(items.data, editing?.abbreviation ?? null)
      : 0;

  const confirmDelete = () => {
    if (editing === null || action.submitting) {
      return;
    }

    const deletion = planCurrencyDeletion(
      definitions,
      purse,
      editing.currency_id,
    );
    if (!deletion.ok) {
      action.fail(currencyValidationMessage(deletion.error));
      return;
    }
    action.clearError();

    const balance = purse[editing.abbreviation] ?? 0;
    if (balance === 0 && affectedItems === 0) {
      performDelete();
      return;
    }

    const message = currencyDeletionMessage(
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

  const countInput = (
    <Input
      ref={countRef}
      keyboardType="number-pad"
      returnKeyType="done"
      onSubmitEditing={Keyboard.dismiss}
      value={state.countText}
      onChangeText={(value) => update({ type: "SET_COUNT", value })}
      accessibilityLabel="Rate count"
      style={styles.countInput}
      testID="currency-count-input"
    />
  );
  const fixedValue = <FixedValue value="1" />;
  const abbrLabel = (
    <ThemedText
      variant="body"
      emphasis="semibold"
      numberOfLines={1}
      style={styles.rateAbbreviation}
    >
      {abbreviationLabel}
    </ThemedText>
  );

  return (
    <PageScroll
      footer={
        <Button
          title={editing === null ? "Add Currency" : "Save"}
          onPress={save}
          disabled={!planResult.ok || action.submitting}
          loading={action.isLoading("save")}
          testID="currency-save-button"
          fullWidth
        />
      }
    >
      <Field label="Name">
        <Input
          placeholder="Name"
          value={state.name}
          onChangeText={(value) => update({ type: "SET_NAME", value })}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => abbreviationRef.current?.focus()}
          testID="currency-name-input"
        />
      </Field>
      <Field label="Abbreviation">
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
      </Field>

      {others.length > 0 ? (
        <Section label="Value">
          <View style={styles.rateRow}>
            {state.direction === "each" ? (
              <>
                {fixedValue}
                {abbrLabel}
                <ThemedText variant="body">=</ThemedText>
                {countInput}
              </>
            ) : (
              <>
                {countInput}
                {abbrLabel}
                <ThemedText variant="body">=</ThemedText>
                {fixedValue}
              </>
            )}
            <IconButton
              accessibilityLabel="Swap direction"
              onPress={() => update({ type: "TOGGLE_DIRECTION" })}
              testID="currency-direction-swap"
            >
              <AntDesign
                name="swap"
                size={theme.layout.icon.md}
                color={theme.colors.accent}
              />
            </IconButton>
          </View>

          <ChipRadioGroup
            options={others.map((definition) => ({
              value: definition.currency_id,
              label: definition.abbreviation,
              testID: `currency-reference-${definition.abbreviation}`,
            }))}
            value={state.referenceCurrencyId}
            onChange={(value) => update({ type: "SET_REFERENCE", value })}
          />
        </Section>
      ) : null}

      {ratePreview !== null ? (
        <ThemedText variant="footnote">{ratePreview}</ThemedText>
      ) : null}

      <InlineError message={action.error ?? validationMessage} />

      {editing !== null && !editing.is_primary ? (
        <Button
          title="Delete Currency"
          variant="destructiveOutline"
          onPress={confirmDelete}
          disabled={
            action.submitting || !items.isReady || items.error !== undefined
          }
          loading={action.isLoading("delete")}
          testID="currency-delete-button"
          fullWidth
        />
      ) : null}
    </PageScroll>
  );
};

const styles = StyleSheet.create({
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
  },
  countInput: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: layout.touchMin,
    textAlign: "center",
    fontVariant: ["tabular-nums"],
  },
});

export default CurrencyFormPage;
