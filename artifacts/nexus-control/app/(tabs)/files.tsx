import React, { useState, useCallback } from "react";
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  Pressable,
  TextInput,
  Alert,
  Platform,
  ActivityIndicator,
} from "react-native";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";
import { useApiClient } from "@/hooks/useApiClient";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { LoadingState } from "@/components/ui/LoadingState";
import { SectionHeader } from "@/components/ui/SectionHeader";
import type { FileEntry } from "@/lib/api";

function formatSize(bytes?: number): string {
  if (!bytes) return "—";
  if (bytes >= 1073741824) return (bytes / 1073741824).toFixed(1) + " GB";
  if (bytes >= 1048576) return (bytes / 1048576).toFixed(1) + " MB";
  if (bytes >= 1024) return (bytes / 1024).toFixed(0) + " KB";
  return bytes + " B";
}

const BREADCRUMB_MAX = 4;

export default function FilesScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const api = useApiClient();
  const qc = useQueryClient();
  const [currentPath, setCurrentPath] = useState("/");
  const [searchText, setSearchText] = useState("");

  const pathParts = currentPath === "/" ? ["/"] : ["/", ...currentPath.replace(/^\//, "").split("/")];

  const { data: files, isLoading, isError } = useQuery({
    queryKey: ["files", currentPath],
    queryFn: () => api!.listFiles(currentPath),
    enabled: !!api,
  });

  const deleteMutation = useMutation({
    mutationFn: (path: string) => api!.deleteFile(path),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["files", currentPath] });
      if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    },
    onError: (e: Error) => Alert.alert("Error", e.message),
  });

  const handleNavigate = useCallback((item: FileEntry) => {
    if (item.type === "directory") {
      setCurrentPath(item.path);
    }
  }, []);

  const handleDelete = useCallback(
    (item: FileEntry) => {
      Alert.alert("Delete", `Delete "${item.name}"?`, [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => deleteMutation.mutate(item.path),
        },
      ]);
    },
    [deleteMutation]
  );

  const handleBreadcrumb = useCallback((index: number) => {
    if (index === 0) {
      setCurrentPath("/");
    } else {
      const parts = currentPath.replace(/^\//, "").split("/");
      const newPath = "/" + parts.slice(0, index).join("/");
      setCurrentPath(newPath);
    }
  }, [currentPath]);

  const goBack = useCallback(() => {
    if (currentPath === "/") return;
    const parts = currentPath.replace(/^\//, "").split("/");
    const newPath = parts.length === 1 ? "/" : "/" + parts.slice(0, -1).join("/");
    setCurrentPath(newPath);
  }, [currentPath]);

  const filteredFiles = (files ?? []).filter((f) =>
    searchText ? f.name.toLowerCase().includes(searchText.toLowerCase()) : true
  );

  const renderItem = useCallback(
    ({ item }: { item: FileEntry }) => {
      const isDir = item.type === "directory";
      return (
        <Pressable
          onPress={() => handleNavigate(item)}
          style={({ pressed }) => [{ opacity: pressed ? 0.7 : 1 }]}
        >
          <Card style={styles.fileRow}>
            <View style={styles.fileLeft}>
              <View
                style={[
                  styles.fileIcon,
                  { backgroundColor: isDir ? "#0c2a3b" : colors.secondary },
                ]}
              >
                <Feather
                  name={isDir ? "folder" : "file"}
                  size={16}
                  color={isDir ? colors.primary : colors.mutedForeground}
                />
              </View>
              <View style={styles.fileInfo}>
                <Text style={[styles.fileName, { color: colors.foreground }]} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={[styles.fileMeta, { color: colors.mutedForeground }]}>
                  {isDir ? "Folder" : formatSize(item.size)}
                  {item.modified ? ` · ${item.modified}` : ""}
                </Text>
              </View>
            </View>
            <View style={styles.fileActions}>
              {!isDir && (
                <Pressable
                  onPress={() =>
                    Alert.alert(
                      "Download",
                      `Download URL:\n${api?.getDownloadUrl(item.path)}`
                    )
                  }
                  hitSlop={8}
                >
                  <Feather name="download" size={16} color={colors.mutedForeground} />
                </Pressable>
              )}
              <Pressable onPress={() => handleDelete(item)} hitSlop={8}>
                <Feather name="trash-2" size={16} color={colors.destructive} />
              </Pressable>
              {isDir && (
                <Feather name="chevron-right" size={16} color={colors.mutedForeground} />
              )}
            </View>
          </Card>
        </Pressable>
      );
    },
    [colors, handleNavigate, handleDelete, api]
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
        <SectionHeader title="Files" />
        <View style={styles.breadcrumbs}>
          {currentPath !== "/" && (
            <Pressable onPress={goBack} style={styles.backBtn}>
              <Feather name="arrow-left" size={14} color={colors.primary} />
            </Pressable>
          )}
          <Text style={[styles.breadcrumbText, { color: colors.mutedForeground }]} numberOfLines={1}>
            {currentPath}
          </Text>
        </View>
        <View style={[styles.searchBar, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
          <Feather name="search" size={14} color={colors.mutedForeground} />
          <TextInput
            style={[styles.searchInput, { color: colors.foreground }]}
            placeholder="Search files…"
            placeholderTextColor={colors.mutedForeground}
            value={searchText}
            onChangeText={setSearchText}
          />
          {searchText ? (
            <Pressable onPress={() => setSearchText("")}>
              <Feather name="x" size={14} color={colors.mutedForeground} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {isLoading ? (
        <LoadingState message="Loading files…" />
      ) : isError ? (
        <EmptyState icon="wifi-off" title="Cannot reach server" description="Check your connection" />
      ) : (
        <FlatList
          data={filteredFiles}
          keyExtractor={(item) => item.path}
          renderItem={renderItem}
          contentContainerStyle={[
            styles.list,
            { paddingBottom: Platform.OS === "web" ? 34 : insets.bottom + 16 },
          ]}
          ListEmptyComponent={
            <EmptyState
              icon="folder"
              title="Empty folder"
              description="No files in this directory"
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
    gap: 10,
  },
  breadcrumbs: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  backBtn: {
    padding: 2,
  },
  breadcrumbText: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    flex: 1,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
  },
  list: { paddingHorizontal: 16, paddingTop: 12, gap: 8 },
  fileRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
  },
  fileLeft: { flexDirection: "row", alignItems: "center", gap: 12, flex: 1 },
  fileIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  fileInfo: { flex: 1 },
  fileName: { fontSize: 14, fontFamily: "Inter_500Medium" },
  fileMeta: { fontSize: 11, fontFamily: "Inter_400Regular", marginTop: 2 },
  fileActions: { flexDirection: "row", alignItems: "center", gap: 14 },
});
