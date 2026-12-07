import { ChipRadioGroup } from "@/components/Basic/Badge";
import Button from "@/components/Basic/Button";
import { SectionLabel } from "@/components/Basic/DisclosureSection";
import IconButton from "@/components/Basic/IconButton";
import Input, { InputRef } from "@/components/Basic/Input";
import { Page, PageScroll } from "@/components/Basic/Page";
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
  type CurrencyFormInput,
  countItemsPricedIn,
  currencyDeletionMessage,
  currencyValidationMessage,
  describePrimaryRate,
  MAX_ABBREVIATION_LENGTH,
  planCurrencyDeletion,
  planCurrencyWrite,
} from "@/utils/currencyDefinitions";
import { parsePositiveInt } from "@/utils/numbers";
import { parseIdParam } from "@/utils/params";
import { AntDesign } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { Alert, Keyboard, StyleSheet, View } from "react-native";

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
    return <Page title={title}>{null}</Page>;
  }

  if (currencies.error !== undefined) {
    return (
      <Page title={title}>
        <PageScroll>
          <ThemedText variant="body">{CURRENCY_LOAD_ERROR}</ThemedText>
        </PageScroll>
      </Page>
    );
  }

  const editing =
    currencies.isReady && parsedId !== null
      ? (currencies.definitions.find(
          (definition) => definition.currency_id === parsedId,
        ) ?? null)
      : null;

  return (
    <Page title={title}>
      {currencies.isReady && (parsedId === null || editing !== null) ? (
        <CurrencyForm
          key={`${character.id}-${parsedId ?? "new"}`}
          characterId={character.id}
          definitions={currencies.definitions}
          purse={currencies.purse}
          editing={editing}
        />
      ) : null}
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
  const [planError, setPlanError] = useState<string | null>(null);
  const action = useAsyncAction<"save" | "delete">({
    keepBusyOnSuccess: true,
  });
  const abbreviationRef = useRef<InputRef>(null);
  const countRef = useRef<InputRef>(null);

  const update = (next: CurrencyFormAction) => {
    setPlanError(null);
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

  const saveFailure = (error: unknown): string =>
    error instanceof CurrencyValidationErrorException
      ? currencyValidationMessage(error.error)
      : "Failed to save currency.";

  const deleteFailure = (error: unknown): string =>
    error instanceof CurrencyValidationErrorException
      ? currencyValidationMessage(error.error)
      : "Failed to delete currency.";

  const save = () => {
    if (!planResult.ok || action.submitting) {
      return;
    }

    Keyboard.dismiss();
    setPlanError(null);
    action.clearError();
    void action.run(
      async () => {
        if (editing === null) {
          await addCurrency(db, characterId, input);
        } else {
          await updateCurrency(db, characterId, editing.currency_id, input);
        }
        router.back();
      },
      saveFailure,
      "save",
    );
  };

  const performDelete = () => {
    if (editing === null || action.submitting) {
      return;
    }

    setPlanError(null);
    action.clearError();
    void action.run(
      async () => {
        await deleteCurrency(db, characterId, editing.currency_id);
        router.back();
      },
      deleteFailure,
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

    setPlanError(null);
    action.clearError();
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
      setPlanError(currencyValidationMessage(deletion.error));
      return;
    }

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
        </View>
      ) : null}

      {ratePreview !== null ? (
        <ThemedText variant="caption">{ratePreview}</ThemedText>
      ) : null}

      <InlineError message={action.error ?? planError ?? validationMessage} />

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
});

export default CurrencyFormPage;
