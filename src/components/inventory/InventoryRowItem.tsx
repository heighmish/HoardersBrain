import {
  StorageAllItemsHeader,
  StorageContainerFooter,
  StorageContainerHeader,
  StorageContainerItemRow,
} from "@/components/StorageContainer";
import type { InventoryRow } from "@/components/inventory/types";
import type { Tag } from "@/db/schema";
import type { InventoryUiAction } from "@/hooks/useInventoryUiState";
import type { InventorySortState } from "@/utils/inventorySort";
import type { Dispatch } from "react";

interface InventoryRowItemProps {
  row: InventoryRow;
  sort: InventorySortState | null;
  isSearching: boolean;
  tagsByItemId: ReadonlyMap<number, Tag[]>;
  dispatch: Dispatch<InventoryUiAction>;
}

const InventoryRowItem: React.FC<InventoryRowItemProps> = ({
  row,
  sort,
  isSearching,
  tagsByItemId,
  dispatch,
}) => {
  switch (row.type) {
    case "all-items-header":
      return (
        <StorageAllItemsHeader
          itemCount={row.itemCount}
          valueCopper={row.valueCopper}
          sort={sort}
          onToggleSort={(key) => dispatch({ type: "TOGGLE_SORT", key })}
        />
      );
    case "container-header":
      return (
        <StorageContainerHeader
          storage={row.storage}
          itemCount={row.itemCount}
          effectiveWeight={row.effectiveWeight}
          valueCopper={row.valueCopper}
          isCollapsed={row.isCollapsed}
          isSearching={isSearching}
          sort={sort}
          onToggleSort={(key) => dispatch({ type: "TOGGLE_SORT", key })}
          onToggleCollapse={() =>
            dispatch({
              type: "TOGGLE_COLLAPSE",
              storageId: row.storage.storage_location_id,
              currentCollapsed: row.isCollapsed,
            })
          }
        />
      );
    case "item":
      return (
        <StorageContainerItemRow
          item={row.item}
          tags={tagsByItemId.get(row.item.item_id)}
          isLastItem={row.isLastItem}
          isCardEnd={row.isCardEnd}
          containerName={row.containerName}
        />
      );
    case "container-footer":
      return (
        <StorageContainerFooter
          storageId={row.storageId}
          hiddenCount={row.hiddenCount}
          isExpanded={row.isExpanded}
          onToggleExpand={() =>
            dispatch({ type: "TOGGLE_EXPAND", storageId: row.storageId })
          }
        />
      );
  }
};

export default InventoryRowItem;
