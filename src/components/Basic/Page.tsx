import AppHeader from "@/components/Basic/AppHeader";
import FormFooter, { FORM_FOOTER_OFFSET } from "@/components/Basic/FormFooter";
import { layout, spacing } from "@/constants/theme";
import type { ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import { Platform, StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

interface PageProps {
  title: string;
  rightAction?: ReactNode;
  children: ReactNode;
}

/** Pushed page shell: token-themed `AppHeader` above screen content. */
export const Page = ({ title, rightAction, children }: PageProps) => (
  <View style={styles.root}>
    <AppHeader title={title} rightAction={rightAction} />
    {children}
  </View>
);

interface PageScrollProps {
  gap?: "md" | "lg";
  contentStyle?: StyleProp<ViewStyle>;
  footer?: ReactNode;
  testID?: string;
  children: ReactNode;
}

/**
 * Keyboard-aware scroll body for a pushed page, with an optional sticky
 * footer that shifts the focus target above itself.
 */
export const PageScroll = ({
  gap = "md",
  contentStyle,
  footer,
  testID,
  children,
}: PageScrollProps) => {
  const insets = useSafeAreaInsets();
  // `contentInsetAdjustmentBehavior="automatic"` only pads bottom safe area
  // on iOS; Android edge-to-edge pages without a footer add `insets.bottom`.
  const bottomInset =
    footer === undefined && Platform.OS === "android"
      ? spacing.lg + insets.bottom
      : undefined;

  const scrollView = (
    <KeyboardAwareScrollView
      style={styles.root}
      contentContainerStyle={[
        styles.content,
        gap === "lg" ? styles.gapLg : styles.gapMd,
        bottomInset !== undefined && { paddingBottom: bottomInset },
        contentStyle,
      ]}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      bottomOffset={footer !== undefined ? FORM_FOOTER_OFFSET : undefined}
      testID={testID}
    >
      {children}
    </KeyboardAwareScrollView>
  );

  if (footer === undefined) {
    return scrollView;
  }

  return (
    <View style={styles.root}>
      {scrollView}
      <FormFooter>{footer}</FormFooter>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  content: {
    padding: layout.gutter.page,
  },
  gapMd: {
    gap: spacing.md,
  },
  gapLg: {
    gap: spacing.lg,
  },
});
