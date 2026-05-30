import React, { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Image,
  StyleSheet,
  Alert,
  Modal,
  StatusBar,
  Dimensions,
  ActivityIndicator,
  Linking,
  Platform,
} from "react-native";
import * as MediaLibrary from "expo-media-library";
import * as FileSystem from "expo-file-system";
import { useAuth } from "../context/AuthContext";
import { API_URL } from "../config/api";

const { width: SW, height: SH } = Dimensions.get("window");

function getInitials(name = "") {
  return (
    name
      .split(" ")
      .map((w) => w[0])
      .join("")
      .toUpperCase()
      .slice(0, 2) || "?"
  );
}

export default function ProfileScreen({ route, navigation }) {
  const { room, currentUserId, messages = [], isOnline } = route.params;
  const { getToken } = useAuth();

  const [lightboxUrl, setLightboxUrl] = useState(null);
  const [downloading, setDownloading] = useState(false);

  // Other person's info
  const otherId =
    room.type !== "group"
      ? room.members?.find((id) => id !== currentUserId)
      : null;
  const info = otherId ? room.memberInfo?.[otherId] : null;
  const name =
    room.type === "group"
      ? room.name
      : info?.username
        ? `@${info.username}`
        : info?.displayName || "Unknown";
  const avatar = info?.photoURL || null;

  // Media / docs / links
  const images = messages.filter((m) => m.mediaUrl && m.mediaType === "image");
  const videos = messages.filter((m) => m.mediaUrl && m.mediaType === "video");
  const docs = messages.filter((m) => m.mediaUrl && m.mediaType === "file");
  const links = [
    ...new Set(
      messages.flatMap((m) => (m.text || "").match(/https?:\/\/[^\s]+/g) || []),
    ),
  ];

  const authFetch = async (url, opts = {}) => {
    const token = await getToken();
    return fetch(url, {
      ...opts,
      headers: { Authorization: `Bearer ${token}`, ...(opts.headers || {}) },
    });
  };

  const confirmClearChat = () => {
    Alert.alert(
      "Clear Chat",
      "All messages will be permanently deleted. The conversation will remain.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Clear All Messages",
          style: "destructive",
          onPress: async () => {
            try {
              await authFetch(`${API_URL}/api/messages/${room.id}/clear`, {
                method: "DELETE",
              });
              // ChatScreen receives chat:cleared socket event and wipes messages instantly
              Alert.alert("Done", "Chat cleared.");
              navigation.goBack();
            } catch {
              Alert.alert("Error", "Failed to clear chat.");
            }
          },
        },
      ],
    );
  };

  const confirmDeleteRoom = () => {
    Alert.alert(
      "Delete Conversation",
      "The entire conversation and all messages will be permanently deleted and cannot be recovered.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await authFetch(`${API_URL}/api/messages/${room.id}/room`, {
                method: "DELETE",
              });
              // ChatScreen receives room:deleted socket event and calls popToTop instantly
            } catch {
              Alert.alert("Error", "Failed to delete conversation.");
            }
          },
        },
      ],
    );
  };

  const downloadImage = async (url) => {
    if (downloading) return;
    setDownloading(true);
    try {
      const { status } = await MediaLibrary.requestPermissionsAsync();
      if (status !== "granted") {
        Alert.alert(
          "Permission needed",
          "Please allow photo library access in Settings.",
        );
        return;
      }
      const filename =
        url.split("/").pop().split("?")[0] || `chatflow_${Date.now()}.jpg`;
      const localUri = `${FileSystem.cacheDirectory}${filename}`;
      const { uri } = await FileSystem.downloadAsync(url, localUri);
      const asset = await MediaLibrary.createAssetAsync(uri);
      await MediaLibrary.createAlbumAsync("ChatFlow", asset, false);
      Alert.alert("Saved!", "Image saved to your Photos.");
    } catch {
      Alert.alert("Failed", "Could not save the image.");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        {/* ── Hero ─────────────────────────────────────────────────────── */}
        <View style={styles.hero}>
          <TouchableOpacity
            onPress={() => avatar && setLightboxUrl(avatar)}
            activeOpacity={avatar ? 0.8 : 1}
          >
            {avatar ? (
              <Image source={{ uri: avatar }} style={styles.heroAvatar} />
            ) : (
              <View style={[styles.heroAvatar, styles.heroAvatarFallback]}>
                <Text style={styles.heroInitials}>{getInitials(name)}</Text>
              </View>
            )}
          </TouchableOpacity>
          <Text style={styles.heroName}>{name}</Text>
          <Text style={isOnline ? styles.statusOnline : styles.statusOffline}>
            {isOnline ? "● Online" : "Offline"}
          </Text>
        </View>

        {/* ── Details ──────────────────────────────────────────────────── */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Details</Text>
          {info?.username && (
            <View style={styles.infoRow}>
              <Text style={styles.infoIcon}>👤</Text>
              <View>
                <Text style={styles.infoLabel}>Username</Text>
                <Text style={styles.infoValue}>@{info.username}</Text>
              </View>
            </View>
          )}
          {info?.email && (
            <View style={styles.infoRow}>
              <Text style={styles.infoIcon}>✉️</Text>
              <View>
                <Text style={styles.infoLabel}>Email</Text>
                <Text style={styles.infoValue}>{info.email}</Text>
              </View>
            </View>
          )}
        </View>

        {/* ── Media ────────────────────────────────────────────────────── */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            Media ({images.length + videos.length})
          </Text>
          {images.length === 0 && videos.length === 0 ? (
            <Text style={styles.emptyText}>No media shared yet</Text>
          ) : (
            <View style={styles.mediaGrid}>
              {images.map((m, i) => (
                <TouchableOpacity
                  key={i}
                  onPress={() => setLightboxUrl(m.mediaUrl)}
                >
                  <Image
                    source={{ uri: m.mediaUrl }}
                    style={styles.mediaThumbnail}
                  />
                </TouchableOpacity>
              ))}
              {videos.map((m, i) => (
                <TouchableOpacity
                  key={i}
                  style={styles.videoThumb}
                  onPress={() => Linking.openURL(m.mediaUrl)}
                >
                  <Text style={{ fontSize: 28 }}>▶️</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        {/* ── Documents ────────────────────────────────────────────────── */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Documents ({docs.length})</Text>
          {docs.length === 0 ? (
            <Text style={styles.emptyText}>No documents shared yet</Text>
          ) : (
            docs.map((m, i) => (
              <TouchableOpacity
                key={i}
                style={styles.docRow}
                onPress={() => Linking.openURL(m.mediaUrl)}
              >
                <Text style={{ fontSize: 22 }}>📎</Text>
                <Text style={styles.docName} numberOfLines={1}>
                  {m.filename || "Document"}
                </Text>
              </TouchableOpacity>
            ))
          )}
        </View>

        {/* ── Links ────────────────────────────────────────────────────── */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Links ({links.length})</Text>
          {links.length === 0 ? (
            <Text style={styles.emptyText}>No links shared yet</Text>
          ) : (
            links.map((link, i) => (
              <TouchableOpacity
                key={i}
                onPress={() => Linking.openURL(link)}
                style={styles.linkRow}
              >
                <Text style={styles.linkText} numberOfLines={1}>
                  {link}
                </Text>
              </TouchableOpacity>
            ))
          )}
        </View>

        {/* ── Danger Zone ──────────────────────────────────────────────── */}
        <View style={styles.dangerZone}>
          <TouchableOpacity
            style={styles.btnClearChat}
            onPress={confirmClearChat}
          >
            <Text style={styles.btnClearChatText}>🗑 Clear Chat</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.btnDeleteRoom}
            onPress={confirmDeleteRoom}
          >
            <Text style={styles.btnDeleteRoomText}>🗑 Delete Conversation</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* ── Lightbox ─────────────────────────────────────────────────── */}
      <Modal
        visible={!!lightboxUrl}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setLightboxUrl(null)}
      >
        <StatusBar
          backgroundColor="rgba(0,0,0,0.95)"
          barStyle="light-content"
        />
        <TouchableOpacity
          style={styles.lightboxOverlay}
          activeOpacity={1}
          onPress={() => setLightboxUrl(null)}
        >
          <TouchableOpacity activeOpacity={1} onPress={() => {}}>
            <Image
              source={{ uri: lightboxUrl }}
              style={styles.lightboxImage}
              resizeMode="contain"
            />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.lightboxClose}
            onPress={() => setLightboxUrl(null)}
          >
            <Text style={styles.lightboxCloseText}>✕</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.lightboxDownload, downloading && { opacity: 0.6 }]}
            onPress={() => downloadImage(lightboxUrl)}
            disabled={downloading}
          >
            {downloading ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Text style={styles.lightboxDownloadText}>⬇ Save to Photos</Text>
            )}
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const THUMB = (SW - 40 - 6) / 3;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#111122" },
  scroll: { paddingBottom: 40 },

  hero: {
    alignItems: "center",
    paddingVertical: 32,
    borderBottomWidth: 1,
    borderBottomColor: "#252540",
  },
  heroAvatar: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 3,
    borderColor: "#6c63ff",
  },
  heroAvatarFallback: {
    backgroundColor: "#6c63ff",
    alignItems: "center",
    justifyContent: "center",
  },
  heroInitials: { color: "#fff", fontSize: 32, fontWeight: "700" },
  heroName: {
    color: "#e8e8f4",
    fontSize: 20,
    fontWeight: "700",
    marginTop: 12,
  },
  statusOnline: { color: "#4ade80", fontSize: 12, marginTop: 4 },
  statusOffline: { color: "#5a5a80", fontSize: 12, marginTop: 4 },

  section: { padding: 20, borderBottomWidth: 1, borderBottomColor: "#252540" },
  sectionTitle: {
    color: "#5a5a80",
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.8,
    marginBottom: 14,
  },
  emptyText: {
    color: "#5a5a80",
    fontSize: 13,
    textAlign: "center",
    paddingVertical: 10,
  },

  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 12,
  },
  infoIcon: { fontSize: 18 },
  infoLabel: { color: "#5a5a80", fontSize: 11 },
  infoValue: { color: "#e8e8f4", fontSize: 14, marginTop: 1 },

  mediaGrid: { flexDirection: "row", flexWrap: "wrap", gap: 3 },
  mediaThumbnail: { width: THUMB, height: THUMB, borderRadius: 8 },
  videoThumb: {
    width: THUMB,
    height: THUMB,
    borderRadius: 8,
    backgroundColor: "#1e1e38",
    alignItems: "center",
    justifyContent: "center",
  },

  docRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#252540",
  },
  docName: { color: "#e8e8f4", fontSize: 13, flex: 1 },

  linkRow: {
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#252540",
  },
  linkText: { color: "#6c63ff", fontSize: 13 },

  dangerZone: { padding: 20, gap: 12 },
  btnClearChat: {
    borderWidth: 1,
    borderColor: "#ef4444",
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
  },
  btnClearChatText: { color: "#ef4444", fontWeight: "700", fontSize: 15 },
  btnDeleteRoom: {
    backgroundColor: "#ef4444",
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
  },
  btnDeleteRoomText: { color: "#fff", fontWeight: "700", fontSize: 15 },

  // Lightbox
  lightboxOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.92)",
    alignItems: "center",
    justifyContent: "center",
  },
  lightboxImage: { width: SW, height: SH * 0.8 },
  lightboxClose: {
    position: "absolute",
    top: Platform.OS === "ios" ? 56 : 40,
    right: 20,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.15)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
    alignItems: "center",
    justifyContent: "center",
  },
  lightboxCloseText: { color: "#fff", fontSize: 18, fontWeight: "700" },
  lightboxDownload: {
    position: "absolute",
    bottom: Platform.OS === "ios" ? 48 : 32,
    backgroundColor: "#6c63ff",
    paddingVertical: 12,
    paddingHorizontal: 28,
    borderRadius: 24,
    minWidth: 160,
    alignItems: "center",
  },
  lightboxDownloadText: { color: "#fff", fontSize: 15, fontWeight: "700" },
});
