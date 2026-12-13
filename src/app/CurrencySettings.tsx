import Button from "@/components/Basic/Button";
import { DisclosureCard, Section } from "@/components/Basic/DisclosureSection";
import ListRow from "@/components/Basic/ListRow";
import { Page, PageScroll } from "@/components/Basic/Page";
import ThemedText from "@/components/Basic/ThemedText";
import { layout, radius, spacing } from "@/constants/theme";
import type { CurrencyDefinition } from "@/db/schema";
import { useCharacterCurrencies } from "@/hooks/useCharacterCurrencies";
import { useSelectedCharacter } from "@/stores/CharacterContext";
import { useTheme } from "@/stores/ThemeContext";
import {
  CURRENCY_LOAD_ERROR,
  describeCoinRate,
  formatCoinRate,
  MAX_CURRENCIES,
} from "@/utils/currencyDefinitions";
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";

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
    ? formatCoinRate(
        definition.abbreviation,
        rate.direction,
        rate.count,
        rate.referenceAbbreviation,
      )
    : undefined;
};

const CurrencySettings = () => {
  const character = useSelectedCharacter();
  const currencies = useCharacterCurrencies(character.id);

  if (currencies.error !== undefined) {
    return (
      <Page title="Currencies">
        <PageScroll gap="lg">
          <ThemedText variant="body">{CURRENCY_LOAD_ERROR}</ThemedText>
        </PageScroll>
      </Page>
    );
  }

  if (!currencies.isReady) {
    return null;
  }

  const definitions = currencies.definitions;
  const primary = definitions.find((definition) => definition.is_primary);

  return (
    <Page title="Currencies">
      <PageScroll key={character.id} gap="lg">
        <DisclosureCard>
          <ListRow
            title="Primary coin"
            subtitle={
              primary !== undefined
                ? `${primary.name} ${primary.abbreviation}`
                : undefined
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

        <Section
          label={`Coins · ${definitions.length} of ${MAX_CURRENCIES}`}
          gap="sm"
        >
          <DisclosureCard divided>
            {definitions.map((definition, index) => {
              const subtitle = coinSubtitle(definitions, definition, index);
              return (
                <ListRow
                  key={definition.currency_id}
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
        </Section>
      </PageScroll>
    </Page>
  );
};

const styles = StyleSheet.create({
  badge: {
    borderRadius: radius.full,
    borderWidth: layout.hairline,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
});

export default CurrencySettings;
