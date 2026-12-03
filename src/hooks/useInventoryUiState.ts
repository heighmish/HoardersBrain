import type { TagFilterToken } from "@/utils/inventoryFilter";
import type {
  InventorySortKey,
  InventorySortState,
} from "@/utils/inventorySort";
import { cycleInventorySort } from "@/utils/inventorySort";
import type { Dispatch } from "react";
import { useReducer } from "react";

export const DEFAULT_VISIBLE_LIMIT = 5;
export const CONTAINER_PAGE_SIZE = 50;

export interface InventoryUiState {
  query: string;
  focused: boolean;
  tagFilters: TagFilterToken[];
  collapsed: Record<number, boolean>;
  filterCollapsed: Record<number, boolean>;
  visibleLimits: Record<number, number>;
  filterVisibleLimits: Record<number, number>;
  sort: InventorySortState | null;
}

export type InventoryUiAction =
  | { type: "SET_QUERY"; query: string }
  | { type: "SET_FOCUSED"; focused: boolean }
  | { type: "TOGGLE_TAG"; tag: TagFilterToken }
  | { type: "REMOVE_TAG"; tag: TagFilterToken }
  | { type: "CLEAR_ALL" }
  | {
      type: "TOGGLE_COLLAPSE";
      storageId: number;
      currentCollapsed: boolean;
      isFiltering: boolean;
    }
  | { type: "SHOW_MORE_CONTAINER"; storageId: number; isFiltering: boolean }
  | { type: "SHOW_FEWER_CONTAINER"; storageId: number; isFiltering: boolean }
  | { type: "TOGGLE_SORT"; key: InventorySortKey };

const INITIAL_UI_STATE: InventoryUiState = {
  query: "",
  focused: false,
  tagFilters: [],
  collapsed: {},
  filterCollapsed: {},
  visibleLimits: {},
  filterVisibleLimits: {},
  sort: null,
};

export const inventoryUiReducer = (
  state: InventoryUiState,
  action: InventoryUiAction,
): InventoryUiState => {
  switch (action.type) {
    case "SET_QUERY":
      return {
        ...state,
        query: action.query,
        filterCollapsed: {},
        filterVisibleLimits: {},
      };
    case "SET_FOCUSED":
      return { ...state, focused: action.focused };
    case "TOGGLE_TAG":
      return {
        ...state,
        filterCollapsed: {},
        filterVisibleLimits: {},
        tagFilters: state.tagFilters.includes(action.tag)
          ? state.tagFilters.filter((tag) => tag !== action.tag)
          : [...state.tagFilters, action.tag],
      };
    case "REMOVE_TAG":
      return {
        ...state,
        filterCollapsed: {},
        filterVisibleLimits: {},
        tagFilters: state.tagFilters.filter((tag) => tag !== action.tag),
      };
    case "CLEAR_ALL":
      return {
        ...state,
        query: "",
        tagFilters: [],
        filterCollapsed: {},
        filterVisibleLimits: {},
      };
    case "TOGGLE_COLLAPSE":
      if (action.isFiltering) {
        return {
          ...state,
          filterCollapsed: {
            ...state.filterCollapsed,
            [action.storageId]: !action.currentCollapsed,
          },
        };
      }
      return {
        ...state,
        collapsed: {
          ...state.collapsed,
          [action.storageId]: !action.currentCollapsed,
        },
      };
    case "SHOW_MORE_CONTAINER":
      if (action.isFiltering) {
        return {
          ...state,
          filterVisibleLimits: {
            ...state.filterVisibleLimits,
            [action.storageId]:
              (state.filterVisibleLimits[action.storageId] ??
                CONTAINER_PAGE_SIZE) + CONTAINER_PAGE_SIZE,
          },
        };
      }
      return {
        ...state,
        visibleLimits: {
          ...state.visibleLimits,
          [action.storageId]:
            (state.visibleLimits[action.storageId] ?? DEFAULT_VISIBLE_LIMIT) +
            CONTAINER_PAGE_SIZE,
        },
      };
    case "SHOW_FEWER_CONTAINER": {
      if (action.isFiltering) {
        const filterVisibleLimits = { ...state.filterVisibleLimits };
        delete filterVisibleLimits[action.storageId];
        return { ...state, filterVisibleLimits };
      }
      const visibleLimits = { ...state.visibleLimits };
      delete visibleLimits[action.storageId];
      return { ...state, visibleLimits };
    }
    case "TOGGLE_SORT":
      return { ...state, sort: cycleInventorySort(state.sort, action.key) };
  }
};

export const useInventoryUiState = (): [
  InventoryUiState,
  Dispatch<InventoryUiAction>,
] => useReducer(inventoryUiReducer, INITIAL_UI_STATE);
