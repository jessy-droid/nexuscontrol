import { BlurView } from "expo-blur";
import { isLiquidGlassAvailable } from "expo-glass-effect";
import { Tabs } from "expo-router";
import { Icon, Label, NativeTabs } from "expo-router/unstable-native-tabs";
import { SymbolView } from "expo-symbols";
import { Feather } from "@expo/vector-icons";
import React from "react";
import { Platform, StyleSheet, View, useColorScheme } from "react-native";

import { useColors } from "@/hooks/useColors";

function NativeTabLayout() {
  return (
    <NativeTabs>
      <NativeTabs.Trigger name="index">
        <Icon sf={{ default: "cpu", selected: "cpu.fill" }} />
        <Label>Services</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="serverinfo">
        <Icon sf={{ default: "info.circle", selected: "info.circle.fill" }} />
        <Label>Serveur</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="monitoring">
        <Icon sf={{ default: "chart.bar", selected: "chart.bar.fill" }} />
        <Label>Monitor</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="files">
        <Icon sf={{ default: "folder", selected: "folder.fill" }} />
        <Label>Fichiers</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="scripts">
        <Icon sf={{ default: "terminal", selected: "terminal.fill" }} />
        <Label>Scripts</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="tailnet">
        <Icon sf={{ default: "network", selected: "network" }} />
        <Label>Tailnet</Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="settings">
        <Icon sf={{ default: "gearshape", selected: "gearshape.fill" }} />
        <Label>Réglages</Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}

function ClassicTabLayout() {
  const colors = useColors();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const isIOS = Platform.OS === "ios";
  const isWeb = Platform.OS === "web";

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.mutedForeground,
        headerShown: false,
        tabBarStyle: {
          position: "absolute",
          backgroundColor: isIOS ? "transparent" : colors.tabBar,
          borderTopWidth: 1,
          borderTopColor: colors.border,
          elevation: 0,
          ...(isWeb ? { height: 84 } : {}),
        },
        tabBarBackground: () =>
          isIOS ? (
            <BlurView
              intensity={90}
              tint={isDark ? "dark" : "light"}
              style={StyleSheet.absoluteFill}
            />
          ) : isWeb ? (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.tabBar }]} />
          ) : null,
        tabBarLabelStyle: {
          fontSize: 9,
          fontFamily: "Inter_500Medium",
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Services",
          tabBarIcon: ({ color }) =>
            isIOS ? (
              <SymbolView name="cpu" tintColor={color} size={20} />
            ) : (
              <Feather name="cpu" size={18} color={color} />
            ),
        }}
      />
      <Tabs.Screen
        name="serverinfo"
        options={{
          title: "Serveur",
          tabBarIcon: ({ color }) =>
            isIOS ? (
              <SymbolView name="info.circle" tintColor={color} size={20} />
            ) : (
              <Feather name="info" size={18} color={color} />
            ),
        }}
      />
      <Tabs.Screen
        name="monitoring"
        options={{
          title: "Monitor",
          tabBarIcon: ({ color }) =>
            isIOS ? (
              <SymbolView name="chart.bar" tintColor={color} size={20} />
            ) : (
              <Feather name="activity" size={18} color={color} />
            ),
        }}
      />
      <Tabs.Screen
        name="files"
        options={{
          title: "Fichiers",
          tabBarIcon: ({ color }) =>
            isIOS ? (
              <SymbolView name="folder" tintColor={color} size={20} />
            ) : (
              <Feather name="folder" size={18} color={color} />
            ),
        }}
      />
      <Tabs.Screen
        name="scripts"
        options={{
          title: "Scripts",
          tabBarIcon: ({ color }) =>
            isIOS ? (
              <SymbolView name="terminal" tintColor={color} size={20} />
            ) : (
              <Feather name="terminal" size={18} color={color} />
            ),
        }}
      />
      <Tabs.Screen
        name="tailnet"
        options={{
          title: "Tailnet",
          tabBarIcon: ({ color }) =>
            isIOS ? (
              <SymbolView name="network" tintColor={color} size={20} />
            ) : (
              <Feather name="wifi" size={18} color={color} />
            ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: "Réglages",
          tabBarIcon: ({ color }) =>
            isIOS ? (
              <SymbolView name="gearshape" tintColor={color} size={20} />
            ) : (
              <Feather name="settings" size={18} color={color} />
            ),
        }}
      />
    </Tabs>
  );
}

export default function TabLayout() {
  if (isLiquidGlassAvailable()) {
    return <NativeTabLayout />;
  }
  return <ClassicTabLayout />;
}
