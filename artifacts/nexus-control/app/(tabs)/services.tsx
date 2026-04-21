import React, { useState, useCallback } from "react";
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  Pressable,
  RefreshControl,
  Alert,
  Platform,
} from "react-native";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";
import { useApiClient } from "@/hooks/useApiClient";
import { useWebSocket } from "@/hooks/useWebSocket";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { LoadingState } from "@/components/ui/LoadingState";
import { SectionHeader } from "@/components/ui/SectionHeader";
import type { Service } from "@/lib/api";

export default function ServicesScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const api = useApiClient();
  const qc = useQueryClient();
  const [logsOpen, setLogsOpen] = useState(false);
  const { messages: wsLogs, status: wsStatus } = useWebSocket("/services/logs");

  const {
    data: services,
    isLoading,
    isError,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["services"],
    queryFn: () => api!.getServices(),
    enabled: !!api,
    refetchInterval: 10000,
  });

  const startMutation = useMutation({
    mutationFn: (name: string) => api!.startService(name),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["services"] });
      if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    },
  });

  const stopMutation = useMutation({
    mutationFn: (name: string) => api!.stopService(name),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["services"] });
      if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    },
  });

  const handleStart = useCallback(
    (name: string) => {
      startMutation.mutate(name);
    },
    [startMutation]
  );

  const handleStop = useCallback(
    (name: string) => {
      Alert.alert("Stop Service", `Stop "${name}"?`, [
        { text: "Cancel", style: "cancel" },
        {
          text: "Stop",
          style: "destructive",
          onPress: () => stopMutation.mutate(name),
        },
      ]);
    },
    [stopMutation]
  );

  const renderService = useCallback(
    ({ item }: { item: Service }) => {
      const isRunning = item.status === "running";
      const isLoading =
        (startMutation.isPending && startMutation.variables === item.name) ||
        (stopMutation.isPending && stopMutation.variables === item.name);

      return (
        <Card style={styles.serviceCard}>
          <View style={styles.serviceHeader}>
            <View style={styles.serviceInfo}>
              <View
                style={[
                  styles.serviceIcon,
                  { backgroundColor: isRunning ? "#16432e" : colors.secondary },
                ]}
              >
                <Feather
                  name="cpu"
                  size={16}
                  color={isRunning ? colors.success : colors.mutedForeground}
                />
              </View>
              <View style={styles.serviceText}>
                <Text style={[styles.serviceName, { color: colors.foreground }]}>
                  {item.name}
                </Text>
                {item.uptime ? (
                  <Text style={[styles.serviceUptime, { color: colors.mutedForeground }]}>
                    Up {item.uptime}
                  </Text>
                ) : null}
              </View>
            </View>
            <Badge
              label={item.status}
              variant={
                item.status === "running"
                  ? "success"
                  : item.status === "error"
                  ? "error"
                  : "default"
              }
            />
          </View>
          {item.description ? (
            <Text style={[styles.serviceDesc, { color: colors.mutedForeground }]}>
              {item.description}
            </Text>
          ) : null}
          <View style={styles.serviceActions}>
            {item.pid ? (
              <Text style={[styles.pid, { color: colors.mutedForeground }]}>PID {item.pid}</Text>
            ) : (
              <View />
            )}
            <View style={styles.actionBtns}>
              {!isRunning ? (
                <Pressable
                  style={({ pressed }) => [
                    styles.actionBtn,
                    { backgroundColor: "#16432e", opacity: pressed || isLoading ? 0.6 : 1 },
                  ]}
                  onPress={() => handleStart(item.name)}
                  disabled={isLoading}
                >
                  <Feather name="play" size={13} color={colors.success} />
                  <Text style={[styles.actionBtnText, { color: colors.success }]}>Start</Text>
                </Pressable>
              ) : (
                <Pressable
                  style={({ pressed }) => [
                    styles.actionBtn,
                    { backgroundColor: "#3b1212", opacity: pressed || isLoading ? 0.6 : 1 },
                  ]}
                  onPress={() => handleStop(item.name)}
                  disabled={isLoading}
                >
                  <Feather name="square" size={13} color={colors.destructive} />
                  <Text style={[styles.actionBtnText, { color: colors.destructive }]}>Stop</Text>
                </Pressable>
              )}
            </View>
          </View>
        </Card>
      );
    },
    [colors, handleStart, handleStop, startMutation, stopMutation]
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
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
        <SectionHeader
          title="Services"
          subtitle={`${services?.filter((s) => s.status === "running").length ?? 0} running`}
          right={
            <Pressable
              style={({ pressed }) => [
                styles.logsBtn,
                {
                  backgroundColor: logsOpen ? "#0c2a3b" : colors.secondary,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
              onPress={() => setLogsOpen(!logsOpen)}
            >
              <Feather name="terminal" size={14} color={logsOpen ? colors.primary : colors.mutedForeground} />
              <Text style={[styles.logsBtnText, { color: logsOpen ? colors.primary : colors.mutedForeground }]}>
                Logs
              </Text>
            </Pressable>
          }
        />
      </View>

      {logsOpen && (
        <View style={[styles.logsPanel, { backgroundColor: "#0d1424", borderColor: colors.border }]}>
          <View style={styles.logsHeader}>
            <View style={styles.wsIndicator}>
              <View
                style={[
                  styles.wsDot,
                  {
                    backgroundColor:
                      wsStatus === "open"
                        ? colors.success
                        : wsStatus === "error"
                        ? colors.destructive
                        : colors.warning,
                  },
                ]}
              />
              <Text style={[styles.wsLabel, { color: colors.mutedForeground }]}>
                {wsStatus === "open" ? "Live" : wsStatus}
              </Text>
            </View>
            <Pressable onPress={() => setLogsOpen(false)}>
              <Feather name="x" size={16} color={colors.mutedForeground} />
            </Pressable>
          </View>
          <View style={styles.logsContent}>
            {wsLogs.length === 0 ? (
              <Text style={[styles.logLine, { color: colors.mutedForeground }]}>
                Waiting for log stream…
              </Text>
            ) : (
              wsLogs.slice(-20).map((msg, i) => (
                <Text key={i} style={[styles.logLine, { color: "#22d3ee" }]}>
                  {msg}
                </Text>
              ))
            )}
          </View>
        </View>
      )}

      {isLoading ? (
        <LoadingState message="Fetching services…" />
      ) : isError ? (
        <EmptyState
          icon="wifi-off"
          title="Cannot reach server"
          description="Check your server URL in settings"
        />
      ) : (
        <FlatList
          data={services ?? []}
          keyExtractor={(item) => item.name}
          renderItem={renderService}
          contentContainerStyle={[
            styles.list,
            { paddingBottom: Platform.OS === "web" ? 34 : insets.bottom + 16 },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={isFetching && !isLoading}
              onRefresh={refetch}
              tintColor={colors.primary}
            />
          }
          ListEmptyComponent={
            <EmptyState
              icon="layers"
              title="No services found"
              description="The server returned an empty service list"
            />
          }
          showsVerticalScrollIndicator={false}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  list: { paddingHorizontal: 16, paddingTop: 16, gap: 12 },
  serviceCard: { gap: 10 },
  serviceHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  serviceInfo: { flexDirection: "row", alignItems: "center", gap: 12, flex: 1 },
  serviceIcon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  serviceText: { flex: 1 },
  serviceName: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  serviceUptime: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 2 },
  serviceDesc: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: -4 },
  serviceActions: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 4 },
  pid: { fontSize: 11, fontFamily: "Inter_400Regular" },
  actionBtns: { flexDirection: "row", gap: 8 },
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  actionBtnText: { fontSize: 12, fontFamily: "Inter_500Medium" },
  logsBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  logsBtnText: { fontSize: 12, fontFamily: "Inter_500Medium" },
  logsPanel: {
    marginHorizontal: 16,
    marginTop: 8,
    borderRadius: 12,
    borderWidth: 1,
    overflow: "hidden",
    maxHeight: 180,
  },
  logsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#1e2a3a",
  },
  wsIndicator: { flexDirection: "row", alignItems: "center", gap: 6 },
  wsDot: { width: 7, height: 7, borderRadius: 3.5 },
  wsLabel: { fontSize: 11, fontFamily: "Inter_500Medium" },
  logsContent: { padding: 12, gap: 2 },
  logLine: { fontSize: 11, fontFamily: "Inter_400Regular" },
});
