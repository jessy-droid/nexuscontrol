import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Platform,
  RefreshControl,
} from "react-native";
import { useQuery } from "@tanstack/react-query";
import { Feather } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";
import { useApiClient } from "@/hooks/useApiClient";
import { useWebSocket } from "@/hooks/useWebSocket";
import { Card } from "@/components/ui/Card";
import { CircularProgress } from "@/components/ui/CircularProgress";
import { MiniChart } from "@/components/ui/MiniChart";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { LoadingState } from "@/components/ui/LoadingState";
import type { SystemStats } from "@/lib/api";

function formatBytes(bytes: number): string {
  if (bytes >= 1073741824) return (bytes / 1073741824).toFixed(1) + " GB";
  if (bytes >= 1048576) return (bytes / 1048576).toFixed(1) + " MB";
  return (bytes / 1024).toFixed(0) + " KB";
}

export default function MonitoringScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const api = useApiClient();

  const [cpuHistory, setCpuHistory] = useState<number[]>(Array(20).fill(0));
  const [ramHistory, setRamHistory] = useState<number[]>(Array(20).fill(0));
  const [rxHistory, setRxHistory] = useState<number[]>(Array(20).fill(0));

  const { messages: wsMessages } = useWebSocket("/system/live");

  const { data: stats, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["system-stats"],
    queryFn: () => api!.getSystemStats(),
    enabled: !!api,
    refetchInterval: 5000,
  });

  useEffect(() => {
    if (!stats) return;
    setCpuHistory((prev) => [...prev.slice(1), stats.cpu]);
    setRamHistory((prev) => [...prev.slice(1), stats.ram.percent]);
    setRxHistory((prev) => [...prev.slice(1), stats.network.rx]);
  }, [stats]);

  useEffect(() => {
    if (wsMessages.length === 0) return;
    try {
      const latest = JSON.parse(wsMessages[wsMessages.length - 1]) as Partial<SystemStats>;
      if (latest.cpu !== undefined) setCpuHistory((p) => [...p.slice(1), latest.cpu!]);
      if (latest.ram?.percent !== undefined) setRamHistory((p) => [...p.slice(1), latest.ram!.percent]);
      if (latest.network?.rx !== undefined) setRxHistory((p) => [...p.slice(1), latest.network!.rx]);
    } catch {}
  }, [wsMessages]);

  if (isLoading) return <LoadingState message="Loading system stats…" />;

  const s = stats;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[
        styles.content,
        { paddingBottom: Platform.OS === "web" ? 34 : insets.bottom + 16 },
      ]}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={isFetching && !isLoading} onRefresh={refetch} tintColor={colors.primary} />
      }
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
        <SectionHeader
          title="Monitoring"
          subtitle={s?.uptime ? `Uptime ${s.uptime}` : "System overview"}
        />
      </View>

      <View style={styles.gaugeRow}>
        <Card style={styles.gaugeCard} elevated>
          <CircularProgress
            value={s?.cpu ?? 0}
            color={colors.primary}
            label={`${Math.round(s?.cpu ?? 0)}%`}
            sublabel="CPU"
          />
          <MiniChart data={cpuHistory} color={colors.primary} width={72} height={28} />
        </Card>
        <Card style={styles.gaugeCard} elevated>
          <CircularProgress
            value={s?.ram.percent ?? 0}
            color="#a78bfa"
            label={`${Math.round(s?.ram.percent ?? 0)}%`}
            sublabel="RAM"
          />
          <MiniChart data={ramHistory} color="#a78bfa" width={72} height={28} />
        </Card>
        <Card style={styles.gaugeCard} elevated>
          <CircularProgress
            value={s?.battery.level ?? 0}
            color={
              (s?.battery.level ?? 0) > 50
                ? colors.success
                : (s?.battery.level ?? 0) > 20
                ? colors.warning
                : colors.destructive
            }
            label={`${Math.round(s?.battery.level ?? 0)}%`}
            sublabel={s?.battery.charging ? "Charging" : "Battery"}
          />
        </Card>
      </View>

      <View style={styles.section}>
        <SectionHeader title="Memory" />
        <Card>
          <View style={styles.statRow}>
            <View style={[styles.statIcon, { backgroundColor: "#2a1e4a" }]}>
              <Feather name="database" size={16} color="#a78bfa" />
            </View>
            <View style={styles.statInfo}>
              <Text style={[styles.statLabel, { color: colors.foreground }]}>RAM Usage</Text>
              <View style={styles.barOuter}>
                <View
                  style={[
                    styles.barInner,
                    {
                      width: `${s?.ram.percent ?? 0}%` as any,
                      backgroundColor: "#a78bfa",
                    },
                  ]}
                />
              </View>
            </View>
            <Text style={[styles.statValue, { color: colors.mutedForeground }]}>
              {formatBytes(s?.ram.used ?? 0)} / {formatBytes(s?.ram.total ?? 0)}
            </Text>
          </View>
        </Card>
      </View>

      <View style={styles.section}>
        <SectionHeader title="Storage" />
        <Card>
          <View style={styles.statRow}>
            <View style={[styles.statIcon, { backgroundColor: "#1a2e1a" }]}>
              <Feather name="hard-drive" size={16} color={colors.success} />
            </View>
            <View style={styles.statInfo}>
              <Text style={[styles.statLabel, { color: colors.foreground }]}>Disk Usage</Text>
              <View style={styles.barOuter}>
                <View
                  style={[
                    styles.barInner,
                    {
                      width: `${s?.storage.percent ?? 0}%` as any,
                      backgroundColor: colors.success,
                    },
                  ]}
                />
              </View>
            </View>
            <Text style={[styles.statValue, { color: colors.mutedForeground }]}>
              {formatBytes(s?.storage.used ?? 0)} / {formatBytes(s?.storage.total ?? 0)}
            </Text>
          </View>
        </Card>
      </View>

      <View style={styles.section}>
        <SectionHeader title="Network" subtitle={s?.network.interface} />
        <View style={styles.netRow}>
          <Card style={styles.netCard}>
            <View style={[styles.statIcon, { backgroundColor: "#0c2a3b", marginBottom: 8 }]}>
              <Feather name="arrow-down" size={16} color={colors.primary} />
            </View>
            <Text style={[styles.netLabel, { color: colors.mutedForeground }]}>Incoming</Text>
            <Text style={[styles.netValue, { color: colors.primary }]}>
              {formatBytes(s?.network.rx ?? 0)}/s
            </Text>
            <MiniChart data={rxHistory} color={colors.primary} width={100} height={32} />
          </Card>
          <Card style={styles.netCard}>
            <View style={[styles.statIcon, { backgroundColor: "#1a2e1a", marginBottom: 8 }]}>
              <Feather name="arrow-up" size={16} color={colors.success} />
            </View>
            <Text style={[styles.netLabel, { color: colors.mutedForeground }]}>Outgoing</Text>
            <Text style={[styles.netValue, { color: colors.success }]}>
              {formatBytes(s?.network.tx ?? 0)}/s
            </Text>
          </Card>
        </View>
      </View>

      <View style={styles.section}>
        <SectionHeader title="Battery" />
        <Card>
          <View style={styles.batteryRow}>
            <View style={[styles.statIcon, { backgroundColor: (s?.battery.charging ? "#1a2e1a" : "#3b2a08") }]}>
              <Feather
                name={s?.battery.charging ? "zap" : "battery"}
                size={16}
                color={s?.battery.charging ? colors.success : colors.warning}
              />
            </View>
            <View style={styles.batteryInfo}>
              <Text style={[styles.statLabel, { color: colors.foreground }]}>
                {s?.battery.charging ? "Charging" : "On battery"}
              </Text>
              <View style={styles.barOuter}>
                <View
                  style={[
                    styles.barInner,
                    {
                      width: `${s?.battery.level ?? 0}%` as any,
                      backgroundColor:
                        (s?.battery.level ?? 0) > 50
                          ? colors.success
                          : (s?.battery.level ?? 0) > 20
                          ? colors.warning
                          : colors.destructive,
                    },
                  ]}
                />
              </View>
            </View>
            <Text style={[styles.statValue, { color: colors.mutedForeground }]}>
              {Math.round(s?.battery.level ?? 0)}%
            </Text>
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
    marginBottom: 16,
  },
  gaugeRow: {
    flexDirection: "row",
    paddingHorizontal: 16,
    gap: 10,
    marginBottom: 16,
  },
  gaugeCard: {
    flex: 1,
    alignItems: "center",
    gap: 8,
    paddingVertical: 16,
  },
  section: {
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  statRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  statIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  statInfo: { flex: 1, gap: 6 },
  statLabel: { fontSize: 13, fontFamily: "Inter_500Medium" },
  statValue: { fontSize: 11, fontFamily: "Inter_400Regular" },
  barOuter: {
    height: 4,
    backgroundColor: "#1e2a3a",
    borderRadius: 2,
    overflow: "hidden",
  },
  barInner: {
    height: 4,
    borderRadius: 2,
  },
  netRow: { flexDirection: "row", gap: 10 },
  netCard: { flex: 1, alignItems: "flex-start" },
  netLabel: { fontSize: 11, fontFamily: "Inter_400Regular", marginBottom: 2 },
  netValue: { fontSize: 15, fontFamily: "Inter_600SemiBold", marginBottom: 8 },
  batteryRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  batteryInfo: { flex: 1, gap: 6 },
});
