import { FontAwesome } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import type { ComponentProps } from "react";
import type { ColorValue } from "react-native";
import { layout } from "@/constants/theme";
import { useTheme } from "@/stores/ThemeContext";

const tabIcon =
  (name: ComponentProps<typeof FontAwesome>["name"]) =>
  ({ color }: { color: ColorValue }) => (
    <FontAwesome
      size={layout.icon.lg}
      name={name}
      color={typeof color === "string" ? color : undefined}
    />
  );

export default function TabLayout() {
  const theme = useTheme();

  return (
    <Tabs
      screenOptions={{
        sceneStyle: { backgroundColor: theme.colors.background },
        headerStyle: { backgroundColor: theme.colors.surface },
        headerTintColor: theme.colors.accent,
        headerTitleStyle: { color: theme.colors.text },
        headerShadowVisible: false,
        tabBarActiveTintColor: theme.colors.accent,
        tabBarInactiveTintColor: theme.colors.textMuted,
        tabBarStyle: {
          backgroundColor: theme.colors.surface,
          borderTopColor: theme.colors.border,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Inventory",
          tabBarButtonTestID: "tab-inventory",
          tabBarIcon: tabIcon("shopping-bag"),
        }}
      />
      <Tabs.Screen
        name="ledger"
        options={{
          title: "Ledger",
          tabBarButtonTestID: "tab-ledger",
          tabBarIcon: tabIcon("book"),
        }}
      />
    </Tabs>
  );
}
