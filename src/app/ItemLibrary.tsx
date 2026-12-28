import Button from "@/components/Basic/Button";
import { DisclosureCard } from "@/components/Basic/DisclosureSection";
import EmptyState from "@/components/Basic/EmptyState";
import { Page, PageScroll } from "@/components/Basic/Page";
import ScreenState from "@/components/Basic/ScreenState";
import SearchField from "@/components/Basic/SearchField";
import LibraryTemplateRow from "@/components/LibraryTemplateRow";
import { useItemTemplates } from "@/hooks/useItemTemplates";
import { filterItemTemplates } from "@/utils/itemTemplates";
import { openTemplateEditor } from "@/utils/navigation";
import { router } from "expo-router";
import { ReactNode, useState } from "react";

const ItemLibrary = () => {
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
      <PageScroll>
        <SearchField
          placeholder="Search library"
          value={query}
          onChangeText={setQuery}
          testID="library-search-input"
        />
        {templates.data.length === 0 ? (
          <EmptyState message="No templates" showIcon={false} />
        ) : filtered.length === 0 ? (
          <EmptyState message="No matching templates" />
        ) : (
          <DisclosureCard divided>
            {filtered.map((template) => (
              <LibraryTemplateRow
                key={template.template_id}
                template={template}
                showChevron
                testID={`library-template-row-${template.template_id}`}
                onPress={() => openTemplateEditor(template.template_id)}
              />
            ))}
          </DisclosureCard>
        )}
      </PageScroll>
    );
  }

  return (
    <Page
      title="Item Library"
      rightAction={
        <Button
          title="New"
          size="sm"
          testID="new-template-button"
          onPress={() => openTemplateEditor()}
        />
      }
    >
      {content}
    </Page>
  );
};

export default ItemLibrary;
