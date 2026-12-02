import {
  StorageAllItemsHeader,
  StorageContainerFooter,
  StorageContainerHeader,
  StorageContainerItemRow,
} from "@/components/StorageContainer";
import type { InventoryRow } from "@/components/inventory/types";
import type { Tag } from "@/db/schema";
import type {
  InventoryUiAction,
  InventoryViewScope,
} from "@/hooks/useInventoryUiState";
import type { InventorySortState } from "@/utils/inventorySort";
import type { Dispatch } from "react";

interface InventoryRowItemProps {
  row: InventoryRow;
  sort: InventorySortState | null;
  scope: InventoryViewScope;
  tagsByItemId: ReadonlyMap<number, Tag[]>;
  hasTemplates: boolean;
  dispatch: Dispatch<InventoryUiAction>;
}

const InventoryRowItem: React.FC<InventoryRowItemProps> = ({
  row,
  sort,
  scope,
  tagsByItemId,
  hasTemplates,
  dispatch,
}) => {
  switch (row.type) {
    case "all-items-header":
      return (
        <StorageAllItemsHeader
          itemCount={row.itemCount}
          valueCopper={row.valueCopper}
          sort={sort}
          hasTemplates={hasTemplates}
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
          sort={sort}
          hasTemplates={hasTemplates}
          onToggleSort={(key) => dispatch({ type: "TOGGLE_SORT", key })}
          onToggleCollapse={() =>
            dispatch({
              type: "TOGGLE_COLLAPSE",
              scope,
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
          nextPageCount={row.nextPageCount}
          canCollapse={row.canCollapse}
          onShowMore={() =>
            dispatch({
              type: "SHOW_MORE_CONTAINER",
              scope,
              storageId: row.storageId,
            })
          }
          onShowFewer={() =>
            dispatch({
              type: "SHOW_FEWER_CONTAINER",
              scope,
              storageId: row.storageId,
            })
          }
        />
      );
  }
};

export default InventoryRowItem;
