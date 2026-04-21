import React, { useCallback } from "react";
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  Pressable,
  RefreshControl,
  Platform,
} from "react-native";
import { useQuery } from "@tanstack/react-query";
import { Feather } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";
import { useApiClient } from "@/hooks/useApiClient";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { LoadingState } from "@/components/ui/LoadingState";
import { SectionHeader } from "@/components/ui/SectionHeader";
import type { TailscaleDevice } from "@/lib/api";

export default function TailnetScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const api = useApiClient();

  const {
    data: devices,
    isLoading: devLoading,
    isError: devError,
    refetch: refetchDevices,
    isFetching: devFetching,
  } = useQuery({
    queryKey: ["tailscale-devices"],
    queryFn: () => api!.getTailscaleDevices(),
    enabled: !!api,
    refetchInterval: 30000,
  });

  const {
    data: status,
    isLoading: statusLoading,
  } = useQuery({
    queryKey: ["tailscale-status"],
    queryFn: () => api!.getTailscaleStatus(),
    enabled: !!api,
    refetchInterval: 30000,
  });

  const renderDevice = useCallback(
    ({ item }: { item: TailscaleDevice }) => (
      <Card style={styles.deviceCard}>
        <View style={styles.deviceHeader}>
          <View style={styles.deviceLeft}>
            <View
              style={[
                styles.deviceIcon,
                { backgroundColor: item.online ? "#16432e" : colors.secondary },
              ]}
            >
              <Feather
                name={item.os === "android" ? "smartphone" : item.os === "ios" ? "smartphone" : "monitor"}
                size={16}
                color={item.online ? colors.success : colors.mutedForeground}
              />
            </View>
            <View style={styles.deviceInfo}>
              <Text style={[styles.deviceName, { color: colors.foreground }]}>{item.name}</Text>
              {item.addresses.length > 0 ? (
                <Text style={[styles.deviceAddr, { color: colors.mutedForeground }]}>
                  {item.addresses[0]}
                </Text>
              ) : null}
            </View>
          </View>
          <Badge label={item.online ? "online" : "offline"} variant={item.online ? "success" : "default"} />
        </View>
        <View style={styles.deviceMeta}>
          {item.os ? (
            <View style={styles.metaChip}>
              <Feather name="layers" size={11} color={colors.mutedForeground} />
              <Text style={[styles.metaText, { color: colors.mutedForeground }]}>{item.os}</Text>
            </View>
          ) : null}
          {item.lastSeen ? (
            <View style={styles.metaChip}>
              <Feather name="clock" size={11} color={colors.mutedForeground} />
              <Text style={[styles.metaText, { color: colors.mutedForeground }]}>
                {item.lastSeen}
              </Text>
            </View>
          ) : null}
        </View>
      </Card>
    ),
    [colors]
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
          title="Tailnet"
          subtitle={`${devices?.filter((d) => d.online).length ?? 0} online`}
        />

        {status && (
          <Card style={styles.statusCard} elevated>
            <View style={styles.statusRow}>
              <View style={styles.statusLeft}>
                <View style={[styles.selfIcon, { backgroundColor: "#16432e" }]}>
                  <Feather name="shield" size={16} color={colors.success} />
                </View>
                <View>
                  <Text style={[styles.selfName, { color: colors.foreground }]}>
                    {status.self.name}
                  </Text>
                  <Text style={[styles.selfAddr, { color: colors.mutedForeground }]}>
                    {status.self.address}
                  </Text>
                </View>
              </View>
              <View style={styles.statusRight}>
                <Badge label={status.self.online ? "connected" : "offline"} variant={status.self.online ? "success" : "error"} />
                {status.version ? (
                  <Text style={[styles.version, { color: colors.mutedForeground }]}>
                    v{status.version}
                  </Text>
                ) : null}
              </View>
            </View>
            <View style={[styles.peerRow, { borderTopColor: colors.border }]}>
              <Feather name="users" size={13} color={colors.mutedForeground} />
              <Text style={[styles.peerText, { color: colors.mutedForeground }]}>
                {status.peers} peer{status.peers !== 1 ? "s" : ""} in tailnet
              </Text>
            </View>
          </Card>
        )}
      </View>

      {devLoading ? (
        <LoadingState message="Loading devices…" />
      ) : devError ? (
        <EmptyState icon="wifi-off" title="Cannot reach server" description="Check your Tailscale configuration" />
      ) : (
        <FlatList
          data={devices ?? []}
          keyExtractor={(item) => item.id}
          renderItem={renderDevice}
          contentContainerStyle={[
            styles.list,
            { paddingBottom: Platform.OS === "web" ? 34 : insets.bottom + 16 },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={devFetching && !devLoading}
              onRefresh={refetchDevices}
              tintColor={colors.primary}
            />
          }
          ListHeaderComponent={
            <Text style={[styles.listLabel, { color: colors.mutedForeground }]}>Devices</Text>
          }
          ListEmptyComponent={
            <EmptyState icon="wifi" title="No devices found" description="No Tailscale devices detected" />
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
    paddingBottom: 16,
    borderBottomWidth: 1,
    gap: 12,
  },
  statusCard: { paddingVertical: 12 },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  statusLeft: { flexDirection: "row", alignItems: "center", gap: 10 },
  selfIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  selfName: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  selfAddr: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 2 },
  statusRight: { alignItems: "flex-end", gap: 4 },
  version: { fontSize: 11, fontFamily: "Inter_400Regular" },
  peerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  peerText: { fontSize: 12, fontFamily: "Inter_400Regular" },
  list: { paddingHorizontal: 16, paddingTop: 16, gap: 10 },
  listLabel: { fontSize: 12, fontFamily: "Inter_500Medium", marginBottom: 4, textTransform: "uppercase", letterSpacing: 0.6 },
  deviceCard: { gap: 10 },
  deviceHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  deviceLeft: { flexDirection: "row", alignItems: "center", gap: 12, flex: 1 },
  deviceIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  deviceInfo: { flex: 1 },
  deviceName: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  deviceAddr: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 2 },
  deviceMeta: { flexDirection: "row", gap: 10 },
  metaChip: { flexDirection: "row", alignItems: "center", gap: 4 },
  metaText: { fontSize: 11, fontFamily: "Inter_400Regular" },
});
