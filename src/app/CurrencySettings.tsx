import AppHeader from "@/components/Basic/AppHeader";
import Button from "@/components/Basic/Button";
import {
  CardDivider,
  DisclosureCard,
  SectionLabel,
} from "@/components/Basic/DisclosureSection";
import ListRow from "@/components/Basic/ListRow";
import ThemedText from "@/components/Basic/ThemedText";
import { layout, radius, spacing } from "@/constants/theme";
import type { CurrencyDefinition } from "@/db/schema";
import { useCharacterCurrencies } from "@/hooks/useCharacterCurrencies";
import { useSelectedCharacter } from "@/stores/CharacterContext";
import { useTheme } from "@/stores/ThemeContext";
import { describeCoinRate, MAX_CURRENCIES } from "@/utils/currencyDefinitions";
import { router } from "expo-router";
import { ScrollView, StyleSheet, View } from "react-native";

const PrimaryBadge = () => {
  const theme = useTheme();

  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: theme.colors.accent,
          borderColor: theme.colors.accent,
        },
      ]}
    >
      <ThemedText variant="caption" style={{ color: theme.colors.accentText }}>
        Primary
      </ThemedText>
    </View>
  );
};

const coinSubtitle = (
  definitions: readonly CurrencyDefinition[],
  definition: CurrencyDefinition,
  index: number,
): string | undefined => {
  if (definitions.length < 2) {
    return undefined;
  }
  if (index === definitions.length - 1) {
    return "Smallest coin";
  }

  const rate = describeCoinRate(definitions, definition.currency_id);
  return rate !== null && rate.direction === "each"
    ? `1 ${definition.abbreviation} = ${rate.count} ${rate.referenceAbbreviation}`
    : undefined;
};

const CurrencySettings = () => {
  const theme = useTheme();
  const character = useSelectedCharacter();
  const currencies = useCharacterCurrencies(character.id);

  if (currencies.error !== undefined) {
    return (
      <View style={[styles.flex, { backgroundColor: theme.colors.background }]}>
        <AppHeader title="Currencies" />
        <View style={styles.content}>
          <ThemedText variant="body">
            Failed to load currency information
          </ThemedText>
        </View>
      </View>
    );
  }

  if (!currencies.isReady) {
    return null;
  }

  const definitions = currencies.definitions;
  const primary = definitions.find((definition) => definition.is_primary);

  return (
    <View style={[styles.flex, { backgroundColor: theme.colors.background }]}>
      <AppHeader title="Currencies" />
      <ScrollView
        key={character.id}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        <View style={styles.section}>
          <DisclosureCard>
            <ListRow
              title="Primary coin"
              trailing={
                primary !== undefined ? (
                  <ThemedText variant="subhead">
                    {primary.name} {primary.abbreviation}
                  </ThemedText>
                ) : undefined
              }
              showChevron
              accessibilityLabel={
                primary !== undefined
                  ? `Primary coin, ${primary.name} ${primary.abbreviation}`
                  : "Primary coin"
              }
              onPress={() => router.push("/PrimaryCurrency")}
              testID="currency-primary-row"
            />
          </DisclosureCard>
        </View>

        <View style={styles.section}>
          <SectionLabel
            label={`Coins · ${definitions.length} of ${MAX_CURRENCIES}`}
          />
          <DisclosureCard>
            {definitions.map((definition, index) => {
              const subtitle = coinSubtitle(definitions, definition, index);
              return (
                <View key={definition.currency_id}>
                  {index > 0 ? <CardDivider /> : null}
                  <ListRow
                    title={definition.name}
                    titleAccessory={
                      <ThemedText variant="caption">
                        {definition.abbreviation}
                      </ThemedText>
                    }
                    subtitle={subtitle}
                    trailing={
                      definition.is_primary ? <PrimaryBadge /> : undefined
                    }
                    showChevron
                    accessibilityLabel={[
                      definition.name,
                      definition.abbreviation,
                      definition.is_primary ? "primary" : null,
                      subtitle,
                    ]
                      .filter((part) => part != null)
                      .join(", ")}
                    onPress={() =>
                      router.push({
                        pathname: "/CurrencyForm",
                        params: {
                          currencyId: String(definition.currency_id),
                        },
                      })
                    }
                    testID={`currency-row-${definition.abbreviation}`}
                  />
                </View>
              );
            })}
          </DisclosureCard>
          <Button
            title="Add Currency"
            onPress={() => router.push("/CurrencyForm")}
            disabled={definitions.length >= MAX_CURRENCIES}
            testID="currency-add-button"
            fullWidth
          />
        </View>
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
    gap: spacing.lg,
  },
  section: {
    gap: spacing.sm,
  },
  badge: {
    borderRadius: radius.full,
    borderWidth: layout.hairline,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
});

export default CurrencySettings;
