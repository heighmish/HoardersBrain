import AppHeader from "@/components/Basic/AppHeader";
import FormFooter, { FORM_FOOTER_OFFSET } from "@/components/Basic/FormFooter";
import { spacing } from "@/constants/theme";
import type { ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import { StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";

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
  scrollEnabled?: boolean;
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
  scrollEnabled,
  testID,
  children,
}: PageScrollProps) => {
  const scrollView = (
    <KeyboardAwareScrollView
      style={styles.root}
      contentContainerStyle={[
        styles.content,
        gap === "lg" ? styles.gapLg : styles.gapMd,
        contentStyle,
      ]}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      bottomOffset={footer !== undefined ? FORM_FOOTER_OFFSET : undefined}
      scrollEnabled={scrollEnabled}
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
    padding: spacing.md,
  },
  gapMd: {
    gap: spacing.md,
  },
  gapLg: {
    gap: spacing.lg,
  },
});
