import { BadgeChip } from "@/components/Basic/Badge";
import { Tag } from "@/db/schema";
import { useTheme } from "@/stores/ThemeContext";
import { View } from "react-native";

interface TagPickerProps {
  tags: readonly Tag[];
  selectedTagIds: readonly number[];
  onToggle: (tagId: number) => void;
}

/**
 * Selectable tag chips. A parent tag stays highlighted while any of its
 * children is selected, but only a directly selected tag is filled.
 */
const TagPicker = ({ tags, selectedTagIds, onToggle }: TagPickerProps) => {
  const theme = useTheme();

  const activeTagIds = new Set(tags.map((tag) => tag.tag_id));
  const visibleSelectedTagIds = selectedTagIds.filter((id) =>
    activeTagIds.has(id),
  );

  const childrenByParent = new Map<number, Tag[]>();
  for (const tag of tags) {
    if (tag.parent_tag_id !== null && activeTagIds.has(tag.parent_tag_id)) {
      const existing = childrenByParent.get(tag.parent_tag_id) ?? [];
      existing.push(tag);
      childrenByParent.set(tag.parent_tag_id, existing);
    }
  }

  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        gap: theme.spacing.xs,
      }}
    >
      {tags.map((tag) => {
        const children = childrenByParent.get(tag.tag_id) ?? [];
        const childSelected = children.some((child) =>
          visibleSelectedTagIds.includes(child.tag_id),
        );
        const selected = visibleSelectedTagIds.includes(tag.tag_id);

        return (
          <BadgeChip
            key={`item-tag-${tag.tag_id}`}
            label={tag.name}
            onPress={() => onToggle(tag.tag_id)}
            selected={selected || childSelected}
            filled={selected}
            color={
              selected || childSelected
                ? theme.colors.accent
                : theme.colors.border
            }
            testID={`item-tag-${tag.name.toLowerCase().replace(/\s+/g, "-")}`}
          />
        );
      })}
    </View>
  );
};

export default TagPicker;
