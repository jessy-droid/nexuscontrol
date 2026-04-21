import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  StyleSheet,
  Platform,
  Alert,
  Image,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { useColors } from "@/hooks/useColors";
import { useServer } from "@/context/ServerContext";
import { Card } from "@/components/ui/Card";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { Divider } from "@/components/ui/Divider";

export default function SettingsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { config, setConfig, isConnected } = useServer();

  const [baseUrl, setBaseUrl] = useState(config?.baseUrl ?? "");
  const [wsUrl, setWsUrl] = useState(config?.wsUrl ?? "");
  const [serverName, setServerName] = useState(config?.name ?? "");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (config) {
      setBaseUrl(config.baseUrl);
      setWsUrl(config.wsUrl);
      setServerName(config.name);
    }
  }, [config]);

  const handleSave = () => {
    if (!baseUrl.trim()) {
      Alert.alert("Error", "Base URL is required");
      return;
    }
    setConfig({ baseUrl: baseUrl.trim(), wsUrl: wsUrl.trim(), name: serverName.trim() });
    setSaved(true);
    if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[
        styles.content,
        { paddingBottom: Platform.OS === "web" ? 34 : insets.bottom + 16 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <View
        style={[
          styles.header,
          {
            paddingTop: Platform.OS === "web" ? 67 : insets.top + 12,
            backgroundColor: colors.headerBg,
            borderBottomColor: colors.border,
          },
        ]}
      >
        <SectionHeader title="Settings" />
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>Server Connection</Text>
        <Card>
          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.mutedForeground }]}>Server Name</Text>
            <View style={[styles.inputWrap, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
              <Feather name="tag" size={14} color={colors.mutedForeground} />
              <TextInput
                style={[styles.input, { color: colors.foreground }]}
                value={serverName}
                onChangeText={setServerName}
                placeholder="My Android Server"
                placeholderTextColor={colors.mutedForeground}
                autoCapitalize="none"
              />
            </View>
          </View>
          <Divider />
          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.mutedForeground }]}>API Base URL</Text>
            <View style={[styles.inputWrap, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
              <Feather name="server" size={14} color={colors.mutedForeground} />
              <TextInput
                style={[styles.input, { color: colors.foreground }]}
                value={baseUrl}
                onChangeText={setBaseUrl}
                placeholder="https://device.tailnet.ts.net"
                placeholderTextColor={colors.mutedForeground}
                autoCapitalize="none"
                keyboardType="url"
              />
            </View>
            <Text style={[styles.hint, { color: colors.mutedForeground }]}>
              Your Tailscale Serve endpoint (HTTPS)
            </Text>
          </View>
          <Divider />
          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.mutedForeground }]}>WebSocket URL</Text>
            <View style={[styles.inputWrap, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
              <Feather name="activity" size={14} color={colors.mutedForeground} />
              <TextInput
                style={[styles.input, { color: colors.foreground }]}
                value={wsUrl}
                onChangeText={setWsUrl}
                placeholder="wss://device.tailnet.ts.net"
                placeholderTextColor={colors.mutedForeground}
                autoCapitalize="none"
                keyboardType="url"
              />
            </View>
            <Text style={[styles.hint, { color: colors.mutedForeground }]}>
              WebSocket endpoint for live data
            </Text>
          </View>
          <Pressable
            style={({ pressed }) => [
              styles.saveBtn,
              {
                backgroundColor: saved ? "#16432e" : colors.primary,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
            onPress={handleSave}
          >
            <Feather name={saved ? "check" : "save"} size={16} color={saved ? colors.success : colors.primaryForeground} />
            <Text style={[styles.saveBtnText, { color: saved ? colors.success : colors.primaryForeground }]}>
              {saved ? "Saved" : "Save Configuration"}
            </Text>
          </Pressable>
        </Card>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>About</Text>
        <Card>
          <View style={styles.logoBlock}>
            <Image
              source={require("@/assets/images/logo.jpeg")}
              style={styles.logo}
              resizeMode="contain"
            />
            <Text style={[styles.logoTitle, { color: colors.foreground }]}>NexusControl</Text>
            <Text style={[styles.logoVersion, { color: colors.mutedForeground }]}>
              v1.0.0 · Mobile Server Manager
            </Text>
          </View>
          <Divider />
          <View style={styles.aboutRow}>
            <View style={[styles.aboutIcon, { backgroundColor: "#1a2e1a" }]}>
              <Feather name="shield" size={16} color={colors.success} />
            </View>
            <View style={styles.aboutInfo}>
              <Text style={[styles.aboutTitle, { color: colors.foreground }]}>Tailscale Auth</Text>
              <Text style={[styles.aboutSub, { color: colors.mutedForeground }]}>
                Authenticated via Tailscale identity
              </Text>
            </View>
          </View>
          <Divider />
          <View style={styles.aboutRow}>
            <View style={[styles.aboutIcon, { backgroundColor: "#1e2a3a" }]}>
              <Feather name="lock" size={16} color={colors.mutedForeground} />
            </View>
            <View style={styles.aboutInfo}>
              <Text style={[styles.aboutTitle, { color: colors.foreground }]}>No SSH · No Shell</Text>
              <Text style={[styles.aboutSub, { color: colors.mutedForeground }]}>
                REST API + WebSockets only
              </Text>
            </View>
          </View>
        </Card>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { gap: 0 },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 12,
    borderBottomWidth: 1,
    marginBottom: 20,
  },
  section: {
    paddingHorizontal: 16,
    marginBottom: 20,
    gap: 8,
  },
  sectionLabel: {
    fontSize: 11,
    fontFamily: "Inter_500Medium",
    textTransform: "uppercase",
    letterSpacing: 0.7,
    marginBottom: 4,
  },
  field: { gap: 6 },
  label: { fontSize: 12, fontFamily: "Inter_500Medium" },
  hint: { fontSize: 11, fontFamily: "Inter_400Regular" },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  input: { flex: 1, fontSize: 14, fontFamily: "Inter_400Regular" },
  saveBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 12,
    paddingVertical: 13,
    marginTop: 8,
  },
  saveBtnText: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  logoBlock: {
    alignItems: "center",
    paddingVertical: 8,
    gap: 6,
  },
  logo: {
    width: 100,
    height: 100,
    borderRadius: 20,
    marginBottom: 4,
  },
  logoTitle: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
  },
  logoVersion: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
  },
  aboutRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  aboutIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  aboutInfo: { flex: 1 },
  aboutTitle: { fontSize: 14, fontFamily: "Inter_500Medium" },
  aboutSub: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 2 },
});
