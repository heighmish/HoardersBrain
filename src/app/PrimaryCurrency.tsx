import { DisclosureCard } from "@/components/Basic/DisclosureSection";
import ListRow from "@/components/Basic/ListRow";
import { Page, PageScroll } from "@/components/Basic/Page";
import ScreenState from "@/components/Basic/ScreenState";
import ThemedText, { InlineError } from "@/components/Basic/ThemedText";
import { useDatabase } from "@/db/DatabaseProvider";
import { setPrimaryCurrency } from "@/db/repositories";
import type { CurrencyDefinition } from "@/db/schema";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useCharacterCurrencies } from "@/hooks/useCharacterCurrencies";
import { useSelectedCharacter } from "@/stores/CharacterContext";
import { CURRENCY_LOAD_ERROR } from "@/utils/currencyDefinitions";
import { router } from "expo-router";
import { View } from "react-native";

const PrimaryCurrency = () => {
  const db = useDatabase();
  const character = useSelectedCharacter();
  const currencies = useCharacterCurrencies(character.id);
  const action = useAsyncAction();

  const select = (definition: CurrencyDefinition) => {
    if (definition.is_primary) {
      return;
    }

    void action.run(async () => {
      await setPrimaryCurrency(db, character.id, definition.currency_id);
    }, "Failed to update primary coin.");
  };

  if (currencies.error !== undefined) {
    return (
      <Page title="Primary coin">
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
      <Page title="Primary coin">
        <ScreenState kind="loading" />
      </Page>
    );
  }

  return (
    <Page title="Primary coin">
      <PageScroll key={character.id}>
        <View accessibilityRole="radiogroup" accessibilityLabel="Primary coin">
          <DisclosureCard divided>
            {currencies.definitions.map((definition) => (
              <ListRow
                key={definition.currency_id}
                title={definition.name}
                titleAccessory={
                  <ThemedText variant="caption">
                    {definition.abbreviation}
                  </ThemedText>
                }
                selected={definition.is_primary}
                accessibilityRole="radio"
                accessibilityLabel={`${definition.name}, ${definition.abbreviation}`}
                onPress={() => select(definition)}
                testID={`primary-currency-option-${definition.abbreviation}`}
              />
            ))}
          </DisclosureCard>
        </View>
        <InlineError message={action.error} />
      </PageScroll>
    </Page>
  );
};

export default PrimaryCurrency;
