import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useColors } from "@/hooks/useColors";

interface IconButtonProps {
  onPress: () => void;
  children: React.ReactNode;
  variant?: "ghost" | "filled" | "danger";
  size?: number;
  disabled?: boolean;
}

export function IconButton({
  onPress,
  children,
  variant = "ghost",
  size = 40,
  disabled,
}: IconButtonProps) {
  const colors = useColors();

  const bg: Record<string, string> = {
    ghost: "transparent",
    filled: colors.secondary,
    danger: "#3b1212",
  };

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.btn,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: bg[variant],
          opacity: pressed || disabled ? 0.5 : 1,
        },
      ]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    alignItems: "center",
    justifyContent: "center",
  },
});
