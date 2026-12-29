import { StaticBadge } from "@/components/Basic/Badge";
import Button from "@/components/Basic/Button";
import { DisclosureCard, Section } from "@/components/Basic/DisclosureSection";
import ListRow from "@/components/Basic/ListRow";
import { Page, PageScroll } from "@/components/Basic/Page";
import ScreenState from "@/components/Basic/ScreenState";
import ThemedText from "@/components/Basic/ThemedText";
import type { CurrencyDefinition } from "@/db/schema";
import { useCharacterCurrencies } from "@/hooks/useCharacterCurrencies";
import { useSelectedCharacter } from "@/stores/CharacterContext";
import {
  CURRENCY_LOAD_ERROR,
  describeCoinRate,
  MAX_CURRENCIES,
} from "@/utils/currencyDefinitions";
import { router } from "expo-router";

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
  const character = useSelectedCharacter();
  const currencies = useCharacterCurrencies(character.id);

  if (currencies.error !== undefined) {
    return (
      <Page title="Currencies">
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
      <Page title="Currencies">
        <ScreenState kind="loading" />
      </Page>
    );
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

        <Section label={`Coins · ${definitions.length} of ${MAX_CURRENCIES}`}>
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
                    definition.is_primary ? (
                      <StaticBadge label="Primary" variant="accent" />
                    ) : undefined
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

export default CurrencySettings;
