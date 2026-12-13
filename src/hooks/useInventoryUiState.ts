import type { InventoryFilterToken } from "@/utils/inventoryFilter";
import type {
  InventorySortKey,
  InventorySortState,
} from "@/utils/inventorySort";
import { cycleInventorySort } from "@/utils/inventorySort";
import type { Dispatch } from "react";
import { useReducer } from "react";

/** Container collapse and pagination are tracked separately per view mode. */
export type InventoryViewScope = "browse" | "filter";

export interface ContainerScopeState {
  collapsed: Record<number, boolean>;
  extraPages: Record<number, number>;
}

const EMPTY_SCOPE: ContainerScopeState = {
  collapsed: {},
  extraPages: {},
};

export interface InventoryUiState {
  query: string;
  focused: boolean;
  tagFilters: InventoryFilterToken[];
  containers: Record<InventoryViewScope, ContainerScopeState>;
  sort: InventorySortState | null;
}

export type InventoryUiAction =
  | { type: "SET_QUERY"; query: string }
  | { type: "SET_FOCUSED"; focused: boolean }
  | { type: "TOGGLE_TAG"; tag: InventoryFilterToken }
  | { type: "REMOVE_TAG"; tag: InventoryFilterToken }
  | { type: "CLEAR_ALL" }
  | {
      type: "TOGGLE_COLLAPSE";
      scope: InventoryViewScope;
      storageId: number;
      currentCollapsed: boolean;
    }
  | {
      type: "SHOW_MORE_CONTAINER";
      scope: InventoryViewScope;
      storageId: number;
    }
  | {
      type: "SHOW_FEWER_CONTAINER";
      scope: InventoryViewScope;
      storageId: number;
    }
  | { type: "TOGGLE_SORT"; key: InventorySortKey };

const INITIAL_UI_STATE: InventoryUiState = {
  query: "",
  focused: false,
  tagFilters: [],
  containers: { browse: EMPTY_SCOPE, filter: EMPTY_SCOPE },
  sort: null,
};

const resetFilterScope = (
  state: InventoryUiState,
): Record<InventoryViewScope, ContainerScopeState> =>
  // Avoid handing downstream derivations a new containers object on every
  // keystroke when the filter scope is already empty.
  state.containers.filter === EMPTY_SCOPE
    ? state.containers
    : { ...state.containers, filter: EMPTY_SCOPE };

const updateContainerScope = (
  state: InventoryUiState,
  scope: InventoryViewScope,
  patch: ContainerScopeState,
): Record<InventoryViewScope, ContainerScopeState> => ({
  ...state.containers,
  [scope]: patch,
});

const inventoryUiReducer = (
  state: InventoryUiState,
  action: InventoryUiAction,
): InventoryUiState => {
  switch (action.type) {
    case "SET_QUERY":
      return {
        ...state,
        query: action.query,
        containers: resetFilterScope(state),
      };
    case "SET_FOCUSED":
      return state.focused === action.focused
        ? state
        : { ...state, focused: action.focused };
    case "TOGGLE_TAG":
      return {
        ...state,
        containers: resetFilterScope(state),
        tagFilters: state.tagFilters.includes(action.tag)
          ? state.tagFilters.filter((tag) => tag !== action.tag)
          : [...state.tagFilters, action.tag],
      };
    case "REMOVE_TAG":
      return {
        ...state,
        containers: resetFilterScope(state),
        tagFilters: state.tagFilters.filter((tag) => tag !== action.tag),
      };
    case "CLEAR_ALL":
      return {
        ...state,
        query: "",
        tagFilters: [],
        containers: resetFilterScope(state),
      };
    case "TOGGLE_COLLAPSE": {
      const scopeState = state.containers[action.scope];
      return {
        ...state,
        containers: updateContainerScope(state, action.scope, {
          ...scopeState,
          collapsed: {
            ...scopeState.collapsed,
            [action.storageId]: !action.currentCollapsed,
          },
        }),
      };
    }
    case "SHOW_MORE_CONTAINER": {
      const scopeState = state.containers[action.scope];
      return {
        ...state,
        containers: updateContainerScope(state, action.scope, {
          ...scopeState,
          extraPages: {
            ...scopeState.extraPages,
            [action.storageId]:
              (scopeState.extraPages[action.storageId] ?? 0) + 1,
          },
        }),
      };
    }
    case "SHOW_FEWER_CONTAINER": {
      const scopeState = state.containers[action.scope];
      const extraPages = { ...scopeState.extraPages };
      delete extraPages[action.storageId];
      return {
        ...state,
        containers: updateContainerScope(state, action.scope, {
          ...scopeState,
          extraPages,
        }),
      };
    }
    case "TOGGLE_SORT":
      return { ...state, sort: cycleInventorySort(state.sort, action.key) };
  }
};

export const useInventoryUiState = (): [
  InventoryUiState,
  Dispatch<InventoryUiAction>,
] => useReducer(inventoryUiReducer, INITIAL_UI_STATE);
