import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Platform,
  Pressable,
  RefreshControl,
  Animated,
} from "react-native";
import { useQuery } from "@tanstack/react-query";
import { Feather } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path, Defs, LinearGradient, Stop } from "react-native-svg";

import { useColors } from "@/hooks/useColors";
import { useApiClient } from "@/hooks/useApiClient";
import { useWebSocket } from "@/hooks/useWebSocket";
import { Card } from "@/components/ui/Card";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import type { ServerInfo, ExposedPort } from "@/lib/api";

// ─── Helpers ───────────────────────────────────────────────

function fmtBytes(bytes: number): string {
  if (!bytes || bytes === 0) return "0 B";
  if (bytes >= 1_073_741_824) return (bytes / 1_073_741_824).toFixed(1) + " GB";
  if (bytes >= 1_048_576) return (bytes / 1_048_576).toFixed(1) + " MB";
  if (bytes >= 1024) return (bytes / 1024).toFixed(0) + " KB";
  return bytes + " B";
}

function fmtDate(iso?: string): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

function timeAgo(iso?: string): string {
  if (!iso) return "—";
  try {
    const diff = Date.now() - new Date(iso).getTime();
    const s = Math.floor(diff / 1000);
    if (s < 60) return `Il y a ${s}s`;
    if (s < 3600) return `Il y a ${Math.floor(s / 60)}min`;
    if (s < 86400) return `Il y a ${Math.floor(s / 3600)}h`;
    return `Il y a ${Math.floor(s / 86400)}j`;
  } catch {
    return iso;
  }
}

// ─── Sparkline ────────────────────────────────────────────

interface SparklineProps {
  data: number[];
  color: string;
  width?: number;
  height?: number;
}

function Sparkline({ data, color, width = 120, height = 36 }: SparklineProps) {
  if (!data || data.length < 2) return <View style={{ width, height }} />;
  const max = Math.max(...data, 1);
  const min = Math.min(...data, 0);
  const range = max - min || 1;
  const pts = data.map((v, i) => {
    const x = (i / (data.length - 1)) * width;
    const y = height - ((v - min) / range) * height * 0.88;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const pathD = `M ${pts.join(" L ")}`;
  const fillD = `M 0,${height} L ${pts.join(" L ")} L ${width},${height} Z`;
  return (
    <Svg width={width} height={height}>
      <Defs>
        <LinearGradient id={`sg-${color.replace("#", "")}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={color} stopOpacity="0.35" />
          <Stop offset="1" stopColor={color} stopOpacity="0" />
        </LinearGradient>
      </Defs>
      <Path d={fillD} fill={`url(#sg-${color.replace("#", "")})`} />
      <Path d={pathD} stroke={color} strokeWidth={1.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

// ─── Info Row ─────────────────────────────────────────────

interface InfoRowProps {
  label: string;
  value: string | number;
  unit?: string;
  accent?: string;
  bold?: boolean;
}

function InfoRow({ label, value, unit, accent, bold }: InfoRowProps) {
  const colors = useColors();
  return (
    <View style={rowStyles.row}>
      <Text style={[rowStyles.label, { color: colors.mutedForeground }]}>{label}</Text>
      <Text
        style={[
          rowStyles.value,
          { color: accent ?? colors.foreground },
          bold ? { fontFamily: "Inter_600SemiBold" } : {},
        ]}
      >
        {String(value)}
        {unit ? <Text style={{ color: colors.mutedForeground, fontSize: 11 }}> {unit}</Text> : null}
      </Text>
    </View>
  );
}

const rowStyles = StyleSheet.create({
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 6,
  },
  label: { fontSize: 13, fontFamily: "Inter_400Regular", flex: 1 },
  value: { fontSize: 13, fontFamily: "Inter_500Medium", textAlign: "right", flexShrink: 1, marginLeft: 8 },
});

// ─── Section Header ───────────────────────────────────────

interface SectionProps {
  icon: string;
  title: string;
  iconBg: string;
  iconColor: string;
  children: React.ReactNode;
  right?: React.ReactNode;
}

function Section({ icon, title, iconBg, iconColor, children, right }: SectionProps) {
  const colors = useColors();
  return (
    <Card style={sectionStyles.card}>
      <View style={sectionStyles.header}>
        <View style={[sectionStyles.iconWrap, { backgroundColor: iconBg }]}>
          <Feather name={icon as any} size={15} color={iconColor} />
        </View>
        <Text style={[sectionStyles.title, { color: colors.foreground }]}>{title}</Text>
        {right}
      </View>
      <View style={[sectionStyles.divider, { backgroundColor: colors.border }]} />
      {children}
    </Card>
  );
}

const sectionStyles = StyleSheet.create({
  card: { gap: 0, paddingBottom: 8 },
  header: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 10 },
  iconWrap: { width: 30, height: 30, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 14, fontFamily: "Inter_600SemiBold", flex: 1 },
  divider: { height: 1, marginBottom: 6 },
});

// ─── Progress Bar ─────────────────────────────────────────

function ProgressBar({ value, color }: { value: number; color: string }) {
  return (
    <View style={pbStyles.outer}>
      <View style={[pbStyles.inner, { width: `${Math.min(value, 100)}%` as any, backgroundColor: color }]} />
    </View>
  );
}

const pbStyles = StyleSheet.create({
  outer: { height: 4, backgroundColor: "#1e2a3a", borderRadius: 2, overflow: "hidden", marginTop: 4, marginBottom: 2 },
  inner: { height: 4, borderRadius: 2 },
});

// ─── Live dot ─────────────────────────────────────────────

function LiveDot({ active }: { active: boolean }) {
  const pulse = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!active) return;
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.3, duration: 800, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 800, useNativeDriver: true }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [active, pulse]);
  return (
    <Animated.View
      style={{
        width: 7,
        height: 7,
        borderRadius: 3.5,
        backgroundColor: active ? "#22c55e" : "#ef4444",
        opacity: active ? pulse : 1,
      }}
    />
  );
}

// ─── Main Screen ──────────────────────────────────────────

export default function ServerInfoScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const api = useApiClient();

  // Historiques pour les graphiques (30 points)
  const [cpuHistory, setCpuHistory] = useState<number[]>(Array(30).fill(0));
  const [ramHistory, setRamHistory] = useState<number[]>(Array(30).fill(0));
  const [rxHistory, setRxHistory] = useState<number[]>(Array(30).fill(0));
  const [txHistory, setTxHistory] = useState<number[]>(Array(30).fill(0));
  const [lastSync, setLastSync] = useState<Date | null>(null);

  // WebSocket live pour les données temps réel
  const { messages: wsMessages, status: wsStatus } = useWebSocket("/server/live");

  // Requête REST toutes les 10 secondes
  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["server-info"],
    queryFn: () => api!.getServerInfo(),
    enabled: !!api,
    refetchInterval: 10_000,
  });

  // Met à jour les historiques quand de nouvelles données arrivent via REST
  useEffect(() => {
    if (!data) return;
    setCpuHistory((p) => [...p.slice(1), data.system.cpuPercent]);
    setRamHistory((p) => [...p.slice(1), data.system.ramPercent]);
    setRxHistory((p) => [...p.slice(1), data.system.networkRx]);
    setTxHistory((p) => [...p.slice(1), data.system.networkTx]);
    setLastSync(new Date());
  }, [data]);

  // Mise à jour via WebSocket (priorité sur le polling)
  useEffect(() => {
    if (wsMessages.length === 0) return;
    try {
      const msg = JSON.parse(wsMessages[wsMessages.length - 1]) as Partial<ServerInfo["system"]>;
      if (msg.cpuPercent !== undefined) setCpuHistory((p) => [...p.slice(1), msg.cpuPercent!]);
      if (msg.ramPercent !== undefined) setRamHistory((p) => [...p.slice(1), msg.ramPercent!]);
      if (msg.networkRx !== undefined) setRxHistory((p) => [...p.slice(1), msg.networkRx!]);
      if (msg.networkTx !== undefined) setTxHistory((p) => [...p.slice(1), msg.networkTx!]);
      setLastSync(new Date());
    } catch {}
  }, [wsMessages]);

  const handleRefresh = useCallback(() => refetch(), [refetch]);

  const batteryColor =
    !data
      ? colors.mutedForeground
      : data.battery.level > 60
      ? colors.success
      : data.battery.level > 20
      ? colors.warning
      : colors.destructive;

  if (isLoading) return <LoadingState message="Chargement des infos serveur…" />;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[
        styles.content,
        { paddingBottom: Platform.OS === "web" ? 34 : insets.bottom + 20 },
      ]}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={isFetching && !isLoading}
          onRefresh={handleRefresh}
          tintColor={colors.primary}
        />
      }
    >
      {/* ── En-tête ── */}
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
        <View style={styles.headerLeft}>
          <Text style={[styles.headerTitle, { color: colors.foreground }]}>Infos du serveur</Text>
          {data?.system.deviceName ? (
            <Text style={[styles.headerSub, { color: colors.mutedForeground }]}>
              {data.system.deviceName}
            </Text>
          ) : null}
        </View>
        <View style={styles.headerRight}>
          <View style={styles.liveRow}>
            <LiveDot active={wsStatus === "open"} />
            <Text style={[styles.liveLabel, { color: colors.mutedForeground }]}>
              {wsStatus === "open" ? "Live" : "Polling"}
            </Text>
          </View>
          <Pressable
            onPress={handleRefresh}
            style={({ pressed }) => [
              styles.refreshBtn,
              { backgroundColor: colors.secondary, opacity: pressed ? 0.6 : 1 },
            ]}
          >
            <Feather name="refresh-cw" size={14} color={colors.primary} />
          </Pressable>
        </View>
      </View>

      {/* Dernière sync */}
      {lastSync && (
        <Text style={[styles.syncLabel, { color: colors.mutedForeground }]}>
          Mis à jour : {lastSync.toLocaleTimeString()}
        </Text>
      )}

      {isError && !data ? (
        <EmptyState
          icon="wifi-off"
          title="Serveur inaccessible"
          description="Vérifiez l'URL Tailscale dans les paramètres"
        />
      ) : (
        <View style={styles.sections}>
          {/* ── 1. BATTERIE ── */}
          <Section
            icon="battery-charging"
            title="Batterie"
            iconBg="#16432e"
            iconColor={colors.success}
            right={
              data ? (
                <Text style={[styles.bigPercent, { color: batteryColor }]}>
                  {data.battery.level}%
                </Text>
              ) : null
            }
          >
            {data ? (
              <>
                <ProgressBar value={data.battery.level} color={batteryColor} />
                <InfoRow
                  label="État"
                  value={data.battery.charging ? "En charge" : "Sur batterie"}
                  accent={data.battery.charging ? colors.success : colors.warning}
                  bold
                />
                <InfoRow label="Statut" value={data.battery.status} />
                <InfoRow label="Température" value={data.battery.temperature.toFixed(1)} unit="°C"
                  accent={data.battery.temperature > 40 ? colors.destructive : data.battery.temperature > 35 ? colors.warning : undefined}
                />
                {data.battery.voltage !== undefined && (
                  <InfoRow label="Tension" value={data.battery.voltage} unit="mV" />
                )}
                {data.battery.current !== undefined && (
                  <InfoRow
                    label="Courant"
                    value={Math.abs(data.battery.current / 1000).toFixed(0)}
                    unit="mA"
                    accent={data.battery.current > 0 ? colors.success : colors.warning}
                  />
                )}
                {data.battery.health && (
                  <InfoRow label="Santé" value={data.battery.health}
                    accent={data.battery.health === "Good" ? colors.success : colors.warning}
                  />
                )}
              </>
            ) : <NoData />}
          </Section>

          {/* ── 2. UPTIME ── */}
          <Section icon="clock" title="Uptime" iconBg="#0c2a3b" iconColor={colors.primary}>
            {data ? (
              <>
                <InfoRow label="Actif depuis" value={data.uptime.formatted} bold accent={colors.primary} />
                <InfoRow label="Démarré le" value={fmtDate(data.uptime.bootTime)} />
                {data.uptime.totalUptime && (
                  <InfoRow label="Uptime total" value={data.uptime.totalUptime} />
                )}
              </>
            ) : <NoData />}
          </Section>

          {/* ── 3. SYSTÈME ── */}
          <Section icon="smartphone" title="Système" iconBg="#1a1a2e" iconColor="#a78bfa">
            {data ? (
              <>
                <InfoRow label="Appareil" value={data.system.model} bold />
                <InfoRow label="Android" value={data.system.androidVersion} />
                <InfoRow label="Hostname" value={data.system.hostname} />
                <InfoRow label="IP Tailscale" value={data.system.tailscaleIp} accent={colors.primary} />

                {/* CPU */}
                <View style={styles.chartRow}>
                  <View style={styles.chartLabel}>
                    <Text style={[styles.chartTitle, { color: colors.mutedForeground }]}>CPU</Text>
                    <Text style={[styles.chartValue, { color: "#a78bfa" }]}>
                      {data.system.cpuPercent.toFixed(1)}%
                    </Text>
                  </View>
                  <Sparkline data={cpuHistory} color="#a78bfa" />
                </View>
                <ProgressBar value={data.system.cpuPercent} color="#a78bfa" />

                {/* RAM */}
                <View style={[styles.chartRow, { marginTop: 10 }]}>
                  <View style={styles.chartLabel}>
                    <Text style={[styles.chartTitle, { color: colors.mutedForeground }]}>RAM</Text>
                    <Text style={[styles.chartValue, { color: colors.primary }]}>
                      {data.system.ramPercent.toFixed(1)}%
                    </Text>
                  </View>
                  <Sparkline data={ramHistory} color={colors.primary} />
                </View>
                <ProgressBar value={data.system.ramPercent} color={colors.primary} />
                <InfoRow
                  label="Mémoire"
                  value={`${fmtBytes(data.system.ramUsed)} / ${fmtBytes(data.system.ramTotal)}`}
                />

                {/* Disque */}
                <View style={styles.separator} />
                <InfoRow
                  label="Disque libre"
                  value={fmtBytes(data.system.diskFree)}
                  accent={
                    data.system.diskFree / data.system.diskTotal < 0.1
                      ? colors.destructive
                      : data.system.diskFree / data.system.diskTotal < 0.2
                      ? colors.warning
                      : colors.success
                  }
                />
                <InfoRow
                  label="Disque total"
                  value={fmtBytes(data.system.diskTotal)}
                />
                <ProgressBar
                  value={((data.system.diskTotal - data.system.diskFree) / data.system.diskTotal) * 100}
                  color={
                    data.system.diskFree / data.system.diskTotal < 0.1
                      ? colors.destructive
                      : colors.success
                  }
                />

                {/* CPU Temp */}
                {data.system.cpuTemp !== undefined && (
                  <>
                    <View style={styles.separator} />
                    <InfoRow
                      label="Temp. CPU"
                      value={data.system.cpuTemp.toFixed(1)}
                      unit="°C"
                      accent={
                        data.system.cpuTemp > 80
                          ? colors.destructive
                          : data.system.cpuTemp > 70
                          ? colors.warning
                          : undefined
                      }
                    />
                  </>
                )}

                {/* Réseau */}
                <View style={styles.separator} />
                <Text style={[styles.subLabel, { color: colors.mutedForeground }]}>
                  Réseau · {data.system.networkInterface}
                </Text>
                <View style={styles.netCharts}>
                  <View style={styles.netChartBlock}>
                    <View style={styles.netChartHeader}>
                      <Feather name="arrow-down" size={12} color={colors.primary} />
                      <Text style={[styles.chartTitle, { color: colors.mutedForeground }]}>Entrée</Text>
                      <Text style={[styles.chartValue, { color: colors.primary }]}>
                        {fmtBytes(data.system.networkRx)}/s
                      </Text>
                    </View>
                    <Sparkline data={rxHistory} color={colors.primary} width={110} height={32} />
                  </View>
                  <View style={styles.netChartBlock}>
                    <View style={styles.netChartHeader}>
                      <Feather name="arrow-up" size={12} color={colors.success} />
                      <Text style={[styles.chartTitle, { color: colors.mutedForeground }]}>Sortie</Text>
                      <Text style={[styles.chartValue, { color: colors.success }]}>
                        {fmtBytes(data.system.networkTx)}/s
                      </Text>
                    </View>
                    <Sparkline data={txHistory} color={colors.success} width={110} height={32} />
                  </View>
                </View>
              </>
            ) : <NoData />}
          </Section>

          {/* ── 4. CONNECTIVITÉ ── */}
          <Section icon="wifi" title="Connectivité" iconBg="#0c2a3b" iconColor={colors.primary}>
            {data ? (
              <>
                <InfoRow
                  label="Wi-Fi"
                  value={data.connectivity.wifiConnected ? (data.connectivity.wifiSsid ?? "Connecté") : "Déconnecté"}
                  accent={data.connectivity.wifiConnected ? colors.success : colors.destructive}
                  bold
                />
                {data.connectivity.wifiSignal !== undefined && (
                  <InfoRow
                    label="Signal"
                    value={data.connectivity.wifiSignal}
                    unit="dBm"
                    accent={
                      data.connectivity.wifiSignal > -60
                        ? colors.success
                        : data.connectivity.wifiSignal > -75
                        ? colors.warning
                        : colors.destructive
                    }
                  />
                )}
                {data.connectivity.macAddress && (
                  <InfoRow label="Adresse MAC" value={data.connectivity.macAddress} />
                )}
                {data.connectivity.tailnetLatency !== undefined && (
                  <InfoRow
                    label="Latence tailnet"
                    value={data.connectivity.tailnetLatency.toFixed(1)}
                    unit="ms"
                    accent={
                      data.connectivity.tailnetLatency < 20
                        ? colors.success
                        : data.connectivity.tailnetLatency < 60
                        ? colors.warning
                        : colors.destructive
                    }
                  />
                )}
                <InfoRow
                  label="Services actifs"
                  value={data.connectivity.activeServices}
                  accent={colors.primary}
                  bold
                />
                <InfoRow label="Dernière synchro" value={timeAgo(data.connectivity.lastSync)} />
              </>
            ) : <NoData />}
          </Section>

          {/* ── 5. SÉCURITÉ ── */}
          <Section icon="shield" title="Sécurité Tailscale" iconBg="#16432e" iconColor={colors.success}>
            {data ? (
              <>
                <View style={styles.statusBadge}>
                  <LiveDot active={data.security.tailscaleConnected} />
                  <Text
                    style={[
                      styles.statusText,
                      { color: data.security.tailscaleConnected ? colors.success : colors.destructive },
                    ]}
                  >
                    {data.security.tailscaleStatus}
                  </Text>
                </View>
                <InfoRow
                  label="Appareils connectés"
                  value={data.security.connectedDevices}
                  accent={colors.primary}
                  bold
                />
                {data.security.lastAclUpdate && (
                  <InfoRow label="Dernière ACL" value={fmtDate(data.security.lastAclUpdate)} />
                )}

                {/* Ports exposés */}
                {data.security.exposedPorts.length > 0 && (
                  <>
                    <View style={styles.separator} />
                    <Text style={[styles.subLabel, { color: colors.mutedForeground }]}>
                      Ports exposés via Tailscale Serve
                    </Text>
                    {data.security.exposedPorts.map((p) => (
                      <PortRow key={`${p.port}-${p.protocol}`} port={p} />
                    ))}
                  </>
                )}
              </>
            ) : <NoData />}
          </Section>
        </View>
      )}
    </ScrollView>
  );
}

// ─── Sub-components ──────────────────────────────────────

function NoData() {
  const colors = useColors();
  return (
    <Text style={{ color: colors.mutedForeground, fontSize: 13, fontFamily: "Inter_400Regular", paddingVertical: 8 }}>
      Données non disponibles
    </Text>
  );
}

function PortRow({ port }: { port: ExposedPort }) {
  const colors = useColors();
  return (
    <View style={portStyles.row}>
      <View style={portStyles.left}>
        <View style={[portStyles.badge, { backgroundColor: port.protocol === "tcp" ? "#0c2a3b" : "#1a2e1a" }]}>
          <Text style={[portStyles.proto, { color: port.protocol === "tcp" ? colors.primary : colors.success }]}>
            {port.protocol.toUpperCase()}
          </Text>
        </View>
        <Text style={[portStyles.portNum, { color: colors.foreground }]}>{port.port}</Text>
        {port.service && (
          <Text style={[portStyles.service, { color: colors.mutedForeground }]}>{port.service}</Text>
        )}
      </View>
      {port.description && (
        <Text style={[portStyles.desc, { color: colors.mutedForeground }]} numberOfLines={1}>
          {port.description}
        </Text>
      )}
    </View>
  );
}

const portStyles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 5,
  },
  left: { flexDirection: "row", alignItems: "center", gap: 8 },
  badge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  proto: { fontSize: 10, fontFamily: "Inter_600SemiBold" },
  portNum: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  service: { fontSize: 12, fontFamily: "Inter_400Regular" },
  desc: { fontSize: 11, fontFamily: "Inter_400Regular", maxWidth: "45%" },
});

// ─── Styles principaux ───────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { gap: 0 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
    marginBottom: 8,
  },
  headerLeft: { flex: 1 },
  headerTitle: { fontSize: 20, fontFamily: "Inter_700Bold" },
  headerSub: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 2 },
  headerRight: { flexDirection: "row", alignItems: "center", gap: 10 },
  liveRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  liveLabel: { fontSize: 11, fontFamily: "Inter_500Medium" },
  refreshBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  syncLabel: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    textAlign: "right",
    paddingHorizontal: 20,
    paddingBottom: 4,
    paddingTop: 4,
  },
  sections: { paddingHorizontal: 16, gap: 12, paddingTop: 4 },
  bigPercent: { fontSize: 22, fontFamily: "Inter_700Bold" },
  chartRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 10,
  },
  chartLabel: { gap: 2 },
  chartTitle: { fontSize: 11, fontFamily: "Inter_400Regular" },
  chartValue: { fontSize: 16, fontFamily: "Inter_700Bold" },
  separator: { height: 1, backgroundColor: "#1e2a3a", marginVertical: 8 },
  subLabel: { fontSize: 11, fontFamily: "Inter_500Medium", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 6 },
  netCharts: { flexDirection: "row", justifyContent: "space-between", marginTop: 6, gap: 8 },
  netChartBlock: { flex: 1 },
  netChartHeader: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 4 },
  statusBadge: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6 },
  statusText: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
});
