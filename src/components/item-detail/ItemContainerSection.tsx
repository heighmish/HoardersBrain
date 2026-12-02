import { BadgeChip } from "@/components/Basic/Badge";
import Button from "@/components/Basic/Button";
import { DisclosureBody } from "@/components/Basic/DisclosureSection";
import NumericInput from "@/components/Basic/NumericInput";
import ThemedText from "@/components/Basic/ThemedText";
import type { Item, Storage } from "@/db/schema";
import { useTheme } from "@/stores/ThemeContext";
import type { PositiveInt } from "@/utils/numbers";
import { parsePositiveInt, stepIntText } from "@/utils/numbers";
import { useEffect, useReducer } from "react";
import { View } from "react-native";

type MoveMode = "all" | "split";

interface SplitState {
  moveMode: MoveMode;
  splitAmountText: string;
  splitDestinationId: number | null;
}

type SplitAction =
  | { type: "PATCH"; patch: Partial<SplitState> }
  | { type: "SYNC_QUANTITY"; quantity: number };

const maxSplitFor = (quantity: number) => (quantity > 1 ? quantity - 1 : 1);

const createInitialSplitState = (): SplitState => ({
  moveMode: "all",
  splitAmountText: "1",
  splitDestinationId: null,
});

const splitReducer = (state: SplitState, action: SplitAction): SplitState => {
  switch (action.type) {
    case "PATCH":
      return { ...state, ...action.patch };
    case "SYNC_QUANTITY": {
      // Keep the field in range when the live stack shrinks under it.
      const maxSplit = maxSplitFor(action.quantity);
      return Number.parseInt(state.splitAmountText, 10) > maxSplit
        ? { ...state, splitAmountText: String(maxSplit) }
        : state;
    }
    default:
      return state;
  }
};

interface ItemContainerSectionProps {
  item: Item;
  containers: Storage[];
  busy: boolean;
  splitLoading: boolean;
  onMoveTo: (destinationId: number) => void;
  onSplit: (
    amount: PositiveInt,
    destinationId: number,
    onSuccess: () => void,
  ) => void;
}

/** Expanded body of the Container disclosure row: move-all chips or split. */
const ItemContainerSection = ({
  item,
  containers,
  busy,
  splitLoading,
  onMoveTo,
  onSplit,
}: ItemContainerSectionProps) => {
  const theme = useTheme();
  const [state, dispatch] = useReducer(
    splitReducer,
    undefined,
    createInitialSplitState,
  );

  useEffect(() => {
    dispatch({ type: "SYNC_QUANTITY", quantity: item.quantity });
  }, [item.quantity]);

  const patch = (next: Partial<SplitState>) =>
    dispatch({ type: "PATCH", patch: next });

  const chipRow = {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: theme.spacing.xs,
  } as const;

  const otherContainers = containers.filter(
    (container) => container.storage_location_id !== item.storage_location_id,
  );
  const parsedSplitAmount = parsePositiveInt(state.splitAmountText);
  const splitAmountValid =
    parsedSplitAmount !== null && parsedSplitAmount <= item.quantity - 1;
  const splitMode =
    state.moveMode === "split" &&
    item.quantity > 1 &&
    otherContainers.length > 0;
  const validSplitDestinationId = otherContainers.some(
    (container) => container.storage_location_id === state.splitDestinationId,
  )
    ? state.splitDestinationId
    : null;

  const adjustSplitAmount = (delta: number) =>
    patch({
      splitAmountText: stepIntText(state.splitAmountText, delta, {
        min: 1,
        max: item.quantity - 1,
      }),
    });

  const handleSplit = () => {
    if (
      !splitAmountValid ||
      parsedSplitAmount === null ||
      validSplitDestinationId === null
    ) {
      return;
    }
    onSplit(parsedSplitAmount, validSplitDestinationId, () =>
      patch({
        splitAmountText: "1",
        splitDestinationId: null,
        moveMode: "all",
      }),
    );
  };

  const handleMoveTo = (destinationId: number) => {
    if (destinationId === state.splitDestinationId) {
      patch({ splitDestinationId: null });
    }
    onMoveTo(destinationId);
  };

  return (
    <DisclosureBody>
      {item.quantity > 1 && otherContainers.length > 0 ? (
        <View style={chipRow}>
          <BadgeChip
            label={`Move all (${item.quantity})`}
            onPress={() => patch({ moveMode: "all" })}
            selected={state.moveMode === "all"}
            testID="move-mode-all"
          />
          <BadgeChip
            label="Split stack"
            onPress={() => patch({ moveMode: "split" })}
            selected={state.moveMode === "split"}
            testID="move-mode-split"
          />
        </View>
      ) : null}
      {splitMode ? (
        <View style={{ gap: theme.spacing.sm }}>
          <NumericInput
            keyboardType="number-pad"
            value={state.splitAmountText}
            testID="split-amount-input"
            onChangeText={(text) => patch({ splitAmountText: text })}
            buttonDecrement={() => adjustSplitAmount(-1)}
            buttonIncrement={() => adjustSplitAmount(1)}
          />
          <ThemedText variant="caption">
            {`Choose 1 to ${item.quantity - 1}`}
          </ThemedText>
          <View style={chipRow}>
            {otherContainers.map((container) => {
              const selected =
                state.splitDestinationId === container.storage_location_id;
              return (
                <BadgeChip
                  key={`split-destination-${container.storage_location_id}`}
                  label={container.name}
                  onPress={() =>
                    patch({
                      splitDestinationId: container.storage_location_id,
                    })
                  }
                  selected={selected}
                  testID={`split-destination-${container.storage_location_id}`}
                />
              );
            })}
          </View>
          <Button
            title="Split"
            size="sm"
            testID="confirm-split-button"
            onPress={handleSplit}
            loading={splitLoading}
            disabled={
              busy || !splitAmountValid || validSplitDestinationId === null
            }
            fullWidth
          />
        </View>
      ) : (
        <View style={chipRow}>
          {containers.map((container) => {
            const selected =
              container.storage_location_id === item.storage_location_id;
            return (
              <BadgeChip
                key={`item-container-${container.storage_location_id}`}
                label={container.name}
                onPress={() => handleMoveTo(container.storage_location_id)}
                selected={selected}
                testID={`item-container-${container.storage_location_id}`}
              />
            );
          })}
        </View>
      )}
    </DisclosureBody>
  );
};

export default ItemContainerSection;
