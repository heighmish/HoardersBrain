import { BadgeChip, ChipGroup } from "@/components/Basic/Badge";
import { Tag } from "@/db/schema";
import { selectVisibleTags } from "@/utils/itemDraft";
import { testIDSlug } from "@/utils/text";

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
  const activeTagIds = new Set(tags.map((tag) => tag.tag_id));
  const { ids: visibleSelectedTagIds } = selectVisibleTags(
    tags,
    selectedTagIds,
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
    <ChipGroup>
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
            testID={`item-tag-${testIDSlug(tag.name)}`}
          />
        );
      })}
    </ChipGroup>
  );
};

export default TagPicker;
