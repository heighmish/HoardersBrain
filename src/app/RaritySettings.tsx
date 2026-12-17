import Button from "@/components/Basic/Button";
import { Section } from "@/components/Basic/DisclosureSection";
import EmptyState from "@/components/Basic/EmptyState";
import { Page, PageScroll } from "@/components/Basic/Page";
import ThemedText, { InlineError } from "@/components/Basic/ThemedText";
import { resolveRarityToken } from "@/constants/rarity";
import { layout, radius, spacing } from "@/constants/theme";
import { useDatabase } from "@/db/DatabaseProvider";
import { reorderRarities } from "@/db/repositories";
import type { RarityDefinition } from "@/db/schema";
import { useCharacterRarities } from "@/hooks/useCharacterRarities";
import { useSelectedCharacter } from "@/stores/CharacterContext";
import { useTheme } from "@/stores/ThemeContext";
import { RARITY_LOAD_ERROR, reorderRarityIds } from "@/utils/rarity";
import { testIDSlug } from "@/utils/text";
import { AntDesign } from "@expo/vector-icons";
import { router } from "expo-router";
import { Fragment, useState } from "react";
import {
  AccessibilityInfo,
  type AccessibilityActionEvent,
  type LayoutChangeEvent,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

type RowLayout = { y: number; height: number };

const REORDER_ERROR = "Failed to reorder rarities.";
const INSERTION_LINE_HEIGHT = 2;

interface RarityRowProps {
  rarity: RarityDefinition;
  index: number;
  count: number;
  activeIndex: SharedValue<number>;
  targetIndex: SharedValue<number>;
  dragY: SharedValue<number>;
  rowLayouts: SharedValue<RowLayout[]>;
  onDragStart: () => void;
  onDragEnd: (from: number, to: number) => void;
  onMove: (from: number, to: number) => void;
}

const RarityRow = ({
  rarity,
  index,
  count,
  activeIndex,
  targetIndex,
  dragY,
  rowLayouts,
  onDragStart,
  onDragEnd,
  onMove,
}: RarityRowProps) => {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const token = resolveRarityToken(
    rarity.color,
    theme.resolvedMode,
    theme.colors,
  );
  const slug = testIDSlug(rarity.name);
  const raisedShadow = theme.shadows.raised;
  const liftDuration = theme.motion.fast;

  const dragging = useSharedValue(false);

  const pan = usePanGesture({
    enabled: count > 1,
    minDistance: 4,
    onActivate: () => {
      "worklet";
      dragging.set(true);
      activeIndex.set(index);
      targetIndex.set(index);
      dragY.set(0);
      scheduleOnRN(onDragStart);
    },
    onUpdate: (event) => {
      "worklet";
      const layouts = rowLayouts.get();
      const own = layouts[index];
      const last = layouts[count - 1];
      if (own === undefined || last === undefined) {
        return;
      }
      const minY = -own.y;
      const maxY = last.y + last.height - own.y - own.height;
      const y = Math.min(Math.max(event.translationY, minY), maxY);
      dragY.set(y);

      const center = own.y + own.height / 2 + y;
      let target = 0;
      for (let i = 0; i < count; i += 1) {
        const row = layouts[i];
        if (i !== index && row !== undefined && row.y + row.height / 2 < center) {
          target += 1;
        }
      }
      targetIndex.set(target);
    },
    onFinalize: () => {
      "worklet";
      if (!dragging.get()) {
        return;
      }
      dragging.set(false);
      const from = activeIndex.get();
      const to = targetIndex.get();
      activeIndex.set(-1);
      targetIndex.set(-1);
      dragY.set(0);
      scheduleOnRN(onDragEnd, from, to);
    },
  });

  const liftStyle = useAnimatedStyle(() => {
    const active = activeIndex.get() === index;
    const scale = active ? 1.02 : 1;
    return {
      zIndex: active ? 10 : 0,
      boxShadow: active ? raisedShadow : [],
      transform: [
        { translateY: active ? dragY.get() : 0 },
        {
          scale: reducedMotion
            ? 1
            : withTiming(scale, { duration: liftDuration }),
        },
      ],
    };
  });

  const handleLayout = (event: LayoutChangeEvent) => {
    const { y, height } = event.nativeEvent.layout;
    rowLayouts.modify((layouts) => {
      "worklet";
      layouts[index] = { y, height };
      return layouts;
    });
  };

  const accessibilityActions = [
    ...(index > 0 ? [{ name: "decrement", label: "Move up" }] : []),
    ...(index < count - 1 ? [{ name: "increment", label: "Move down" }] : []),
  ];

  const handleAccessibilityAction = (event: AccessibilityActionEvent) => {
    const nextIndex =
      event.nativeEvent.actionName === "decrement"
        ? index - 1
        : event.nativeEvent.actionName === "increment"
          ? index + 1
          : index;
    if (nextIndex === index || nextIndex < 0 || nextIndex >= count) {
      return;
    }
    onMove(index, nextIndex);
    AccessibilityInfo.announceForAccessibility(
      `${rarity.name}, ${nextIndex + 1} of ${count}`,
    );
  };

  return (
    <Animated.View
      onLayout={handleLayout}
      style={[
        styles.row,
        { backgroundColor: theme.colors.surface },
        liftStyle,
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={rarity.name}
        onPress={() =>
          router.push({
            pathname: "/RarityForm",
            params: { rarityId: String(rarity.rarity_id) },
          })
        }
        testID={`rarity-row-${slug}`}
        style={({ pressed }) => [
          styles.edit,
          pressed && { opacity: theme.opacity.pressed },
        ]}
      >
        <View
          style={[styles.dot, { backgroundColor: token.color }]}
          importantForAccessibility="no"
          accessibilityElementsHidden
        />
        <ThemedText variant="body" numberOfLines={1} style={styles.name}>
          {rarity.name}
        </ThemedText>
        <AntDesign
          name="right"
          size={layout.icon.xs}
          color={theme.colors.textMuted}
          importantForAccessibility="no"
          accessibilityElementsHidden
        />
      </Pressable>
      {count > 1 ? (
        <GestureDetector gesture={pan}>
          <View
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={`Reorder ${rarity.name}`}
            accessibilityValue={{ text: `${index + 1} of ${count}` }}
            accessibilityActions={accessibilityActions}
            onAccessibilityAction={handleAccessibilityAction}
            testID={`rarity-drag-handle-${slug}`}
            style={styles.handle}
          >
            <AntDesign
              name="holder"
              size={layout.icon.md}
              color={theme.colors.textMuted}
            />
          </View>
        </GestureDetector>
      ) : null}
    </Animated.View>
  );
};

interface InsertionLineProps {
  activeIndex: SharedValue<number>;
  targetIndex: SharedValue<number>;
  rowLayouts: SharedValue<RowLayout[]>;
}

const InsertionLine = ({
  activeIndex,
  targetIndex,
  rowLayouts,
}: InsertionLineProps) => {
  const theme = useTheme();

  const lineStyle = useAnimatedStyle(() => {
    const active = activeIndex.get();
    const target = targetIndex.get();
    const row = rowLayouts.get()[target];
    if (active < 0 || target === active || row === undefined) {
      return { opacity: 0, top: 0 };
    }
    const edge = target < active ? row.y : row.y + row.height;
    return { opacity: 1, top: edge - INSERTION_LINE_HEIGHT / 2 };
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.insertionLine,
        { backgroundColor: theme.colors.accent },
        lineStyle,
      ]}
    />
  );
};

type PendingOrder = {
  base: readonly RarityDefinition[];
  ordered: readonly RarityDefinition[];
};

const RaritySettings = () => {
  const theme = useTheme();
  const db = useDatabase();
  const character = useSelectedCharacter();
  const { rarities: liveRarities, isReady, error } = useCharacterRarities(
    character.id,
  );
  const [isDragging, setIsDragging] = useState(false);
  const [reorderError, setReorderError] = useState<string | null>(null);
  // Holds the dropped order until the live query re-emits, so a dropped row
  // does not snap back for the frames the write takes.
  const [pending, setPending] = useState<PendingOrder | null>(null);

  const activeIndex = useSharedValue(-1);
  const targetIndex = useSharedValue(-1);
  const dragY = useSharedValue(0);
  const rowLayouts = useSharedValue<RowLayout[]>([]);

  if (error !== undefined) {
    return (
      <Page title="Rarities">
        <PageScroll gap="lg">
          <ThemedText variant="body">{RARITY_LOAD_ERROR}</ThemedText>
        </PageScroll>
      </Page>
    );
  }

  if (!isReady) {
    return null;
  }

  const rarities =
    pending !== null && pending.base === liveRarities
      ? pending.ordered
      : liveRarities;

  const commitReorder = (from: number, to: number) => {
    const ids = rarities.map((rarity) => rarity.rarity_id);
    const nextIds = reorderRarityIds(ids, from, to);
    if (nextIds === ids) {
      return;
    }
    const byId = new Map(rarities.map((rarity) => [rarity.rarity_id, rarity]));
    setPending({
      base: liveRarities,
      ordered: nextIds.flatMap((id) => {
        const rarity = byId.get(id);
        return rarity === undefined ? [] : [rarity];
      }),
    });
    setReorderError(null);
    reorderRarities(db, character.id, nextIds).catch((err: unknown) => {
      console.error(err);
      setPending(null);
      setReorderError(REORDER_ERROR);
    });
  };

  const startDrag = () => setIsDragging(true);

  const finishDrag = (from: number, to: number) => {
    setIsDragging(false);
    if (from >= 0 && to >= 0 && from !== to) {
      commitReorder(from, to);
    }
  };

  const addButton = (
    <Button
      title="Add Rarity"
      onPress={() => router.push("/RarityForm")}
      testID="rarity-add-button"
      fullWidth
    />
  );

  return (
    <Page title="Rarities">
      <PageScroll key={character.id} gap="lg" scrollEnabled={!isDragging}>
        {rarities.length === 0 ? (
          <>
            <EmptyState message="No rarities" showIcon={false} />
            {addButton}
          </>
        ) : (
          <Section label="Rarities" gap="sm">
            <View
              style={[
                styles.card,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                },
              ]}
            >
              {rarities.map((rarity, index) => (
                <Fragment key={rarity.rarity_id}>
                  {index > 0 ? (
                    <View
                      style={[
                        styles.divider,
                        { backgroundColor: theme.colors.border },
                      ]}
                    />
                  ) : null}
                  <RarityRow
                    rarity={rarity}
                    index={index}
                    count={rarities.length}
                    activeIndex={activeIndex}
                    targetIndex={targetIndex}
                    dragY={dragY}
                    rowLayouts={rowLayouts}
                    onDragStart={startDrag}
                    onDragEnd={finishDrag}
                    onMove={commitReorder}
                  />
                </Fragment>
              ))}
              <InsertionLine
                activeIndex={activeIndex}
                targetIndex={targetIndex}
                rowLayouts={rowLayouts}
              />
            </View>
            <InlineError message={reorderError} />
            {addButton}
          </Section>
        )}
      </PageScroll>
    </Page>
  );
};

const styles = StyleSheet.create({
  card: {
    borderWidth: layout.hairline,
    borderRadius: radius.md,
    borderCurve: "continuous",
  },
  divider: {
    height: layout.hairline,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: radius.md,
    borderCurve: "continuous",
  },
  edit: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    minHeight: layout.rowMin,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  // Off-grid 12pt swatch dot.
  dot: {
    width: 12,
    height: 12,
    borderRadius: radius.full,
  },
  name: {
    flex: 1,
  },
  handle: {
    minWidth: layout.touchMin,
    minHeight: layout.touchMin,
    alignItems: "center",
    justifyContent: "center",
    marginRight: spacing.xs,
  },
  insertionLine: {
    position: "absolute",
    left: 0,
    right: 0,
    height: INSERTION_LINE_HEIGHT,
    zIndex: 11,
  },
});

export default RaritySettings;
