import AppHeader from "@/components/Basic/AppHeader";
import {
  CardDivider,
  DisclosureCard,
} from "@/components/Basic/DisclosureSection";
import ListRow from "@/components/Basic/ListRow";
import ThemedText, { InlineError } from "@/components/Basic/ThemedText";
import { spacing } from "@/constants/theme";
import { useDatabase } from "@/db/DatabaseProvider";
import { setPrimaryCurrency } from "@/db/repositories";
import type { CurrencyDefinition } from "@/db/schema";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useCharacterCurrencies } from "@/hooks/useCharacterCurrencies";
import { useSelectedCharacter } from "@/stores/CharacterContext";
import { useTheme } from "@/stores/ThemeContext";
import { ScrollView, StyleSheet, View } from "react-native";

const PrimaryCurrency = () => {
  const theme = useTheme();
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

  return (
    <View style={[styles.flex, { backgroundColor: theme.colors.background }]}>
      <AppHeader title="Primary coin" />
      <ScrollView
        key={character.id}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        {currencies.error !== undefined ? (
          <ThemedText variant="body">
            Failed to load currency information
          </ThemedText>
        ) : currencies.isReady ? (
          <>
            <View
              accessibilityRole="radiogroup"
              accessibilityLabel="Primary coin"
            >
              <DisclosureCard>
                {currencies.definitions.map((definition, index) => (
                  <View key={definition.currency_id}>
                    {index > 0 ? <CardDivider /> : null}
                    <ListRow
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
                  </View>
                ))}
              </DisclosureCard>
            </View>
            <InlineError message={action.error} />
          </>
        ) : null}
      </ScrollView>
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
});

export default PrimaryCurrency;
