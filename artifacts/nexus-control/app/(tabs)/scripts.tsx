import React, { useState, useCallback } from "react";
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  Pressable,
  RefreshControl,
  Modal,
  ScrollView,
  Platform,
  Alert,
} from "react-native";
import { useQuery, useMutation } from "@tanstack/react-query";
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
import type { Script } from "@/lib/api";

export default function ScriptsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const api = useApiClient();
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [logsModalOpen, setLogsModalOpen] = useState(false);

  const { messages: wsLogs, status: wsStatus } = useWebSocket(
    activeJobId ? `/scripts/logs/live?jobId=${activeJobId}` : "/scripts/logs/live"
  );

  const { data: scripts, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["scripts"],
    queryFn: () => api!.getScripts(),
    enabled: !!api,
  });

  const runMutation = useMutation({
    mutationFn: (name: string) => api!.runScript(name),
    onSuccess: (result) => {
      setActiveJobId(result.jobId);
      setLogsModalOpen(true);
      if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    },
    onError: (e: Error) => Alert.alert("Error", e.message),
  });

  const renderScript = useCallback(
    ({ item }: { item: Script }) => (
      <Card style={styles.scriptCard}>
        <View style={styles.scriptHeader}>
          <View style={styles.scriptLeft}>
            <View style={[styles.scriptIcon, { backgroundColor: "#0c2a3b" }]}>
              <Feather name="terminal" size={16} color={colors.primary} />
            </View>
            <View style={styles.scriptInfo}>
              <Text style={[styles.scriptName, { color: colors.foreground }]}>{item.name}</Text>
              {item.description ? (
                <Text style={[styles.scriptDesc, { color: colors.mutedForeground }]}>
                  {item.description}
                </Text>
              ) : null}
            </View>
          </View>
          {item.lastStatus ? (
            <Badge
              label={item.lastStatus}
              variant={
                item.lastStatus === "success"
                  ? "success"
                  : item.lastStatus === "error"
                  ? "error"
                  : "info"
              }
            />
          ) : null}
        </View>
        {item.lastRun ? (
          <Text style={[styles.scriptMeta, { color: colors.mutedForeground }]}>
            Last run: {item.lastRun}
          </Text>
        ) : null}
        <View style={styles.scriptFooter}>
          <Text style={[styles.scriptPath, { color: colors.mutedForeground }]} numberOfLines={1}>
            {item.path}
          </Text>
          <Pressable
            style={({ pressed }) => [
              styles.runBtn,
              {
                backgroundColor: "#0c2a3b",
                opacity:
                  pressed || (runMutation.isPending && runMutation.variables === item.name)
                    ? 0.6
                    : 1,
              },
            ]}
            onPress={() => runMutation.mutate(item.name)}
            disabled={runMutation.isPending && runMutation.variables === item.name}
          >
            <Feather name="play" size={13} color={colors.primary} />
            <Text style={[styles.runBtnText, { color: colors.primary }]}>Run</Text>
          </Pressable>
        </View>
      </Card>
    ),
    [colors, runMutation]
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
          title="Scripts"
          subtitle={`${scripts?.length ?? 0} available`}
          right={
            activeJobId ? (
              <Pressable
                style={({ pressed }) => [
                  styles.logsBtn,
                  { backgroundColor: "#0c2a3b", opacity: pressed ? 0.7 : 1 },
                ]}
                onPress={() => setLogsModalOpen(true)}
              >
                <View
                  style={[
                    styles.liveDot,
                    {
                      backgroundColor:
                        wsStatus === "open" ? colors.success : colors.mutedForeground,
                    },
                  ]}
                />
                <Text style={[styles.logsBtnText, { color: colors.primary }]}>Live Logs</Text>
              </Pressable>
            ) : null
          }
        />
      </View>

      {isLoading ? (
        <LoadingState message="Loading scripts…" />
      ) : isError ? (
        <EmptyState icon="wifi-off" title="Cannot reach server" />
      ) : (
        <FlatList
          data={scripts ?? []}
          keyExtractor={(item) => item.name}
          renderItem={renderScript}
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
            <EmptyState icon="terminal" title="No scripts found" description="No scripts available on this server" />
          }
          showsVerticalScrollIndicator={false}
        />
      )}

      <Modal
        visible={logsModalOpen}
        animationType="slide"
        presentationStyle="formSheet"
        onRequestClose={() => setLogsModalOpen(false)}
      >
        <View style={[styles.modal, { backgroundColor: colors.background }]}>
          <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>Script Logs</Text>
            <View style={styles.modalRight}>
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
                  {wsStatus}
                </Text>
              </View>
              <Pressable onPress={() => setLogsModalOpen(false)}>
                <Feather name="x" size={20} color={colors.mutedForeground} />
              </Pressable>
            </View>
          </View>
          <ScrollView
            style={styles.logsScroll}
            contentContainerStyle={styles.logsContent}
            showsVerticalScrollIndicator={false}
          >
            {wsLogs.length === 0 ? (
              <Text style={[styles.logLine, { color: colors.mutedForeground }]}>
                Waiting for output…
              </Text>
            ) : (
              wsLogs.map((msg, i) => (
                <Text key={i} style={[styles.logLine, { color: "#22d3ee" }]}>
                  {msg}
                </Text>
              ))
            )}
          </ScrollView>
        </View>
      </Modal>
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
  scriptCard: { gap: 8 },
  scriptHeader: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8 },
  scriptLeft: { flexDirection: "row", alignItems: "flex-start", gap: 12, flex: 1 },
  scriptIcon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  scriptInfo: { flex: 1 },
  scriptName: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  scriptDesc: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 2 },
  scriptMeta: { fontSize: 11, fontFamily: "Inter_400Regular" },
  scriptFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
  },
  scriptPath: { fontSize: 11, fontFamily: "Inter_400Regular", flex: 1, marginRight: 8 },
  runBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  runBtnText: { fontSize: 12, fontFamily: "Inter_500Medium" },
  logsBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  liveDot: { width: 6, height: 6, borderRadius: 3 },
  logsBtnText: { fontSize: 12, fontFamily: "Inter_500Medium" },
  modal: { flex: 1 },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 16,
    paddingTop: 20,
    borderBottomWidth: 1,
  },
  modalTitle: { fontSize: 17, fontFamily: "Inter_600SemiBold" },
  modalRight: { flexDirection: "row", alignItems: "center", gap: 14 },
  wsIndicator: { flexDirection: "row", alignItems: "center", gap: 6 },
  wsDot: { width: 7, height: 7, borderRadius: 3.5 },
  wsLabel: { fontSize: 11, fontFamily: "Inter_500Medium" },
  logsScroll: { flex: 1 },
  logsContent: { padding: 16, gap: 3 },
  logLine: { fontSize: 12, fontFamily: "Inter_400Regular" },
});
