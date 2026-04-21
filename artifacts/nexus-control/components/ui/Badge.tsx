import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { useColors } from "@/hooks/useColors";

type BadgeVariant = "success" | "error" | "warning" | "info" | "default";

interface BadgeProps {
  label: string;
  variant?: BadgeVariant;
}

export function Badge({ label, variant = "default" }: BadgeProps) {
  const colors = useColors();

  const bgMap: Record<BadgeVariant, string> = {
    success: "#16432e",
    error: "#3b1212",
    warning: "#3b2a08",
    info: "#0c2a3b",
    default: colors.secondary,
  };
  const fgMap: Record<BadgeVariant, string> = {
    success: colors.success,
    error: colors.destructive,
    warning: colors.warning,
    info: colors.primary,
    default: colors.mutedForeground,
  };

  return (
    <View style={[styles.badge, { backgroundColor: bgMap[variant] }]}>
      <View style={[styles.dot, { backgroundColor: fgMap[variant] }]} />
      <Text style={[styles.label, { color: fgMap[variant] }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 20,
    gap: 5,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  label: {
    fontSize: 11,
    fontFamily: "Inter_500Medium",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
});
