import AppHeader from "@/components/Basic/AppHeader";
import Button from "@/components/Basic/Button";
import {
  CardDivider,
  DisclosureCard,
} from "@/components/Basic/DisclosureSection";
import Input from "@/components/Basic/Input";
import ScreenState from "@/components/Basic/ScreenState";
import ThemedText from "@/components/Basic/ThemedText";
import LibraryTemplateRow from "@/components/LibraryTemplateRow";
import { useItemTemplates } from "@/hooks/useItemTemplates";
import { useTheme } from "@/stores/ThemeContext";
import { filterItemTemplates } from "@/utils/itemTemplates";
import { AntDesign } from "@expo/vector-icons";
import { router } from "expo-router";
import { ReactNode, useState } from "react";
import { ScrollView, View } from "react-native";

const ItemLibrary = () => {
  const theme = useTheme();
  const templates = useItemTemplates();
  const [query, setQuery] = useState("");

  let content: ReactNode;

  if (templates.error !== undefined) {
    content = (
      <ScreenState
        kind="message"
        message="Failed to load templates"
        actionLabel="Back"
        onAction={() => router.back()}
      />
    );
  } else if (!templates.isReady) {
    content = <ScreenState kind="loading" />;
  } else {
    const filtered = filterItemTemplates(templates.data, query);

    content = (
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: theme.spacing.md,
          gap: theme.spacing.md,
        }}
      >
        <Input
          placeholder="Search library"
          value={query}
          onChangeText={setQuery}
          testID="library-search-input"
        />
        {templates.data.length === 0 ? (
          <ThemedText variant="subhead">No templates</ThemedText>
        ) : filtered.length === 0 ? (
          <ThemedText variant="subhead">No matching templates</ThemedText>
        ) : (
          <DisclosureCard>
            {filtered.map((template, index) => (
              <View key={template.template_id}>
                {index > 0 ? <CardDivider /> : null}
                <LibraryTemplateRow
                  template={template}
                  testID={`library-template-row-${template.template_id}`}
                  onPress={() =>
                    router.push({
                      pathname: "/CreateItemForm",
                      params: {
                        mode: "template",
                        templateId: String(template.template_id),
                      },
                    })
                  }
                  trailing={
                    <AntDesign
                      name="right"
                      size={theme.layout.icon.xs}
                      color={theme.colors.textMuted}
                    />
                  }
                />
              </View>
            ))}
          </DisclosureCard>
        )}
      </ScrollView>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <AppHeader
        title="Item Library"
        rightAction={
          <Button
            title="New"
            size="sm"
            testID="new-template-button"
            onPress={() =>
              router.push({
                pathname: "/CreateItemForm",
                params: { mode: "template" },
              })
            }
          />
        }
      />
      {content}
    </View>
  );
};

export default ItemLibrary;
