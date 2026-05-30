import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  View,
  Text,
  FlatList,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Image,
  Linking,
  Alert,
  Modal,
  StatusBar,
  Dimensions,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import * as MediaLibrary from "expo-media-library";
import * as FileSystem from "expo-file-system";
import { useAuth } from "../context/AuthContext";
import { useSocket } from "../context/SocketContext";
import { API_URL } from "../config/api";
import { format, isToday, isYesterday } from "date-fns";

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");

function formatDate(dateStr) {
  const d = new Date(dateStr);
  if (isToday(d)) return "Today";
  if (isYesterday(d)) return "Yesterday";
  return format(d, "MMMM d, yyyy");
}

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

export default function ChatScreen({ route, navigation }) {
  const { roomId, roomName, otherUserId } = route.params;
  const { user, getToken } = useAuth();
  const {
    joinRoom,
    leaveRoom,
    sendMessage,
    sendTyping,
    onNewMessage,
    onTypingUpdate,
    onMessageDeleted,
    onChatCleared,
    onRoomDeleted,
    onlineUsers,
  } = useSocket();

  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [typingUsers, setTypingUsers] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState(null);
  const [downloading, setDownloading] = useState(false);

  const downloadImage = async () => {
    if (!lightboxUrl || downloading) return;
    setDownloading(true);
    try {
      // Request permission to save to media library
      const { status } = await MediaLibrary.requestPermissionsAsync();
      if (status !== "granted") {
        Alert.alert(
          "Permission needed",
          "Please allow access to your photo library in Settings to save images.",
        );
        return;
      }

      // Download the image to a local temp file first
      const filename =
        lightboxUrl.split("/").pop().split("?")[0] ||
        `chatflow_${Date.now()}.jpg`;
      const localUri = `${FileSystem.cacheDirectory}${filename}`;

      const { uri } = await FileSystem.downloadAsync(lightboxUrl, localUri);

      // Save the local file into the camera roll / gallery
      const asset = await MediaLibrary.createAssetAsync(uri);
      await MediaLibrary.createAlbumAsync("ChatFlow", asset, false);

      Alert.alert("Saved!", "Image saved to your Photos.");
    } catch (err) {
      console.error("Download error:", err);
      Alert.alert("Failed", "Could not save the image. Please try again.");
    } finally {
      setDownloading(false);
    }
  };

  const isOtherOnline = otherUserId ? onlineUsers.includes(otherUserId) : false;

  const flatListRef = useRef(null);
  const typingTimerRef = useRef(null);

  // Update header — tap to open profile
  useEffect(() => {
    const { room } = route.params;
    navigation.setOptions({
      headerTitle: () => (
        <TouchableOpacity
          onPress={() =>
            navigation.navigate("Profile", {
              room: route.params.room || {
                id: roomId,
                members: [user.uid, otherUserId],
                memberInfo: {},
              },
              currentUserId: user.uid,
              messages,
              isOnline: isOtherOnline,
            })
          }
          style={{ alignItems: "center" }}
        >
          <Text style={{ color: "#e8e8f4", fontSize: 16, fontWeight: "700" }}>
            {roomName}
          </Text>
          <Text
            style={{
              color: isOtherOnline ? "#4ade80" : "#5a5a80",
              fontSize: 11,
              marginTop: 1,
            }}
          >
            {isOtherOnline
              ? "● Online · tap for info"
              : "Offline · tap for info"}
          </Text>
        </TouchableOpacity>
      ),
    });
  }, [isOtherOnline, roomName, messages]);

  const authFetch = useCallback(
    async (url, opts = {}) => {
      const token = await getToken();
      const isForm = opts.body instanceof FormData;
      return fetch(url, {
        ...opts,
        headers: {
          ...(isForm ? {} : { "Content-Type": "application/json" }),
          Authorization: `Bearer ${token}`,
          ...(opts.headers || {}),
        },
      });
    },
    [getToken],
  );

  // Load messages
  useEffect(() => {
    const load = async () => {
      try {
        const res = await authFetch(
          `${API_URL}/api/messages/${roomId}?limit=50`,
        );
        const data = await res.json();
        setMessages(data.messages || []);
        setHasMore(data.hasMore || false);
      } catch (err) {
        console.error("Load messages error:", err);
      } finally {
        setLoading(false);
      }
    };
    load();
    joinRoom(roomId);
    return () => leaveRoom(roomId);
  }, [roomId]);

  // Socket listeners
  useEffect(() => {
    const unsubMsg = onNewMessage((msg) => {
      if (msg.roomId === roomId) setMessages((prev) => [...prev, msg]);
    });

    const unsubTyping = onTypingUpdate(
      ({ userId, displayName, isTyping, roomId: rid }) => {
        if (rid !== roomId || userId === user.uid) return;
        setTypingUsers((prev) =>
          isTyping
            ? prev.includes(displayName)
              ? prev
              : [...prev, displayName]
            : prev.filter((n) => n !== displayName),
        );
      },
    );

    const unsubDeleted = onMessageDeleted(({ messageId }) => {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? { ...m, deleted: true, text: null, mediaUrl: null }
            : m,
        ),
      );
    });

    const unsubCleared = onChatCleared(({ roomId: rid }) => {
      if (rid !== roomId) return;
      setMessages([]);
    });

    const unsubRoomDeleted = onRoomDeleted(({ roomId: rid }) => {
      if (rid !== roomId) return;
      navigation.popToTop();
    });

    return () => {
      unsubMsg();
      unsubTyping();
      unsubDeleted();
      unsubCleared();
      unsubRoomDeleted();
    };
  }, [roomId, user.uid]);

  const handleSend = async () => {
    const trimmed = text.trim();
    if (!trimmed) return;
    sendTyping(roomId, false);
    clearTimeout(typingTimerRef.current);
    sendMessage({ roomId, text: trimmed });
    setText("");
  };

  const handleTextChange = (val) => {
    setText(val);
    sendTyping(roomId, true);
    clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => sendTyping(roomId, false), 2000);
  };

  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      return Alert.alert(
        "Permission needed",
        "Please allow photo access in Settings.",
      );
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.All,
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0])
      await uploadAndSend(result.assets[0]);
  };

  const pickDocument = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: "*/*",
      copyToCacheDirectory: true,
    });
    if (!result.canceled && result.assets[0])
      await uploadAndSend(result.assets[0]);
  };

  const uploadAndSend = async (asset) => {
    setUploading(true);
    try {
      const token = await getToken();
      const fd = new FormData();
      const isImage =
        asset.mimeType?.startsWith("image/") ||
        asset.uri?.match(/\.(jpg|jpeg|png|gif|webp)$/i);

      fd.append("file", {
        uri: asset.uri,
        name: asset.fileName || asset.name || `file_${Date.now()}`,
        type:
          asset.mimeType ||
          (isImage ? "image/jpeg" : "application/octet-stream"),
      });
      fd.append("roomId", roomId);

      const res = await fetch(`${API_URL}/api/upload`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");
      sendMessage({
        roomId,
        text: null,
        mediaUrl: data.url,
        mediaType: data.mediaType,
      });
    } catch (err) {
      Alert.alert("Upload Failed", err.message);
    } finally {
      setUploading(false);
    }
  };

  const buildItems = () => {
    const items = [];
    let lastDate = null;
    messages.forEach((msg) => {
      const label = formatDate(msg.createdAt);
      if (label !== lastDate) {
        items.push({ type: "date", label, key: `date-${msg.id}` });
        lastDate = label;
      }
      items.push({ type: "message", msg, key: msg.id });
    });
    if (typingUsers.length > 0) items.push({ type: "typing", key: "typing" });
    return items;
  };

  const isOwn = (msg) => msg.senderId === user.uid;

  const renderItem = ({ item }) => {
    if (item.type === "date") {
      return (
        <View style={styles.dateSep}>
          <View style={styles.dateLine} />
          <Text style={styles.dateLabel}>{item.label}</Text>
          <View style={styles.dateLine} />
        </View>
      );
    }

    if (item.type === "typing") {
      return (
        <View style={styles.typingRow}>
          <View style={styles.typingBubble}>
            <Text style={styles.typingText}>
              {typingUsers.join(", ")} is typing
            </Text>
            <View style={styles.typingDots}>
              <Text style={styles.dot}>●</Text>
              <Text style={[styles.dot, { opacity: 0.6 }]}>●</Text>
              <Text style={[styles.dot, { opacity: 0.3 }]}>●</Text>
            </View>
          </View>
        </View>
      );
    }

    const { msg } = item;
    const own = isOwn(msg);

    return (
      <View style={[styles.msgRow, own && styles.msgRowOwn]}>
        {!own && (
          <View style={styles.msgAvatarWrap}>
            <View style={[styles.msgAvatar, { backgroundColor: "#6c63ff" }]}>
              <Text style={styles.msgAvatarText}>
                {getInitials(msg.senderName)}
              </Text>
            </View>
          </View>
        )}
        <View style={{ maxWidth: "72%" }}>
          {!own && <Text style={styles.senderName}>{msg.senderName}</Text>}
          <View
            style={[styles.bubble, own ? styles.bubbleOwn : styles.bubbleOther]}
          >
            {msg.deleted ? (
              <Text style={styles.deletedText}>🚫 Message deleted</Text>
            ) : (
              <>
                {msg.mediaUrl && msg.mediaType === "image" && (
                  /* Tap image → open lightbox instead of browser */
                  <TouchableOpacity
                    onPress={() => setLightboxUrl(msg.mediaUrl)}
                    activeOpacity={0.85}
                  >
                    <Image
                      source={{ uri: msg.mediaUrl }}
                      style={styles.mediaImage}
                      resizeMode="cover"
                    />
                    <Text style={styles.tapHint}>Tap to enlarge</Text>
                  </TouchableOpacity>
                )}
                {msg.mediaUrl && msg.mediaType === "video" && (
                  <TouchableOpacity
                    style={styles.videoPlaceholder}
                    onPress={() => Linking.openURL(msg.mediaUrl)}
                  >
                    <Text style={styles.videoIcon}>▶️</Text>
                    <Text style={styles.videoText}>Tap to play video</Text>
                  </TouchableOpacity>
                )}
                {msg.mediaUrl && msg.mediaType === "file" && (
                  <TouchableOpacity
                    style={styles.fileRow}
                    onPress={() => Linking.openURL(msg.mediaUrl)}
                  >
                    <Text style={{ fontSize: 28 }}>📎</Text>
                    <View>
                      <Text style={styles.fileName}>Attachment</Text>
                      <Text style={styles.fileSize}>Tap to open</Text>
                    </View>
                  </TouchableOpacity>
                )}
                {msg.text && (
                  <Text style={[styles.msgText, own && styles.msgTextOwn]}>
                    {msg.text}
                  </Text>
                )}
                <Text style={[styles.msgTime, own && styles.msgTimeOwn]}>
                  {format(new Date(msg.createdAt), "h:mm a")}
                </Text>
              </>
            )}
          </View>
        </View>
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}
    >
      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color="#6c63ff" />
      ) : (
        <FlatList
          ref={flatListRef}
          data={buildItems()}
          keyExtractor={(item) => item.key}
          renderItem={renderItem}
          contentContainerStyle={styles.messagesList}
          onContentSizeChange={() =>
            flatListRef.current?.scrollToEnd({ animated: false })
          }
          onLayout={() => flatListRef.current?.scrollToEnd({ animated: false })}
          ListEmptyComponent={
            <View style={styles.emptyChat}>
              <Text style={{ fontSize: 48 }}>👋</Text>
              <Text style={styles.emptyChatText}>Start the conversation!</Text>
            </View>
          }
        />
      )}

      {/* Input bar */}
      <View style={styles.inputArea}>
        <TouchableOpacity
          style={styles.attachBtn}
          onPress={pickImage}
          disabled={uploading}
        >
          <Text style={{ fontSize: 22 }}>🖼️</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.attachBtn}
          onPress={pickDocument}
          disabled={uploading}
        >
          <Text style={{ fontSize: 22 }}>📎</Text>
        </TouchableOpacity>
        <View style={styles.inputRow}>
          <TextInput
            style={styles.textInput}
            placeholder="Message…"
            placeholderTextColor="#5a5a80"
            value={text}
            onChangeText={handleTextChange}
            multiline
            maxLength={4000}
          />
          {uploading ? (
            <ActivityIndicator color="#6c63ff" style={{ padding: 10 }} />
          ) : (
            <TouchableOpacity
              style={[
                styles.sendBtn,
                !text.trim() && !uploading && styles.sendBtnDisabled,
              ]}
              onPress={handleSend}
              disabled={!text.trim() || uploading}
            >
              <Text style={styles.sendBtnText}>➤</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* ── Lightbox Modal ───────────────────────────────────────────────────── */}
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
          {/* Stop propagation so tapping the image itself doesn't close */}
          <TouchableOpacity activeOpacity={1} onPress={() => {}}>
            <Image
              source={{ uri: lightboxUrl }}
              style={styles.lightboxImage}
              resizeMode="contain"
            />
          </TouchableOpacity>

          {/* Close button */}
          <TouchableOpacity
            style={styles.lightboxClose}
            onPress={() => setLightboxUrl(null)}
          >
            <Text style={styles.lightboxCloseText}>✕</Text>
          </TouchableOpacity>

          {/* Download button */}
          <TouchableOpacity
            style={[
              styles.lightboxDownload,
              downloading && styles.lightboxDownloadDisabled,
            ]}
            onPress={downloadImage}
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
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#111122" },
  messagesList: { padding: 12, paddingBottom: 8 },

  dateSep: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 16,
    gap: 10,
  },
  dateLine: { flex: 1, height: 1, backgroundColor: "#252540" },
  dateLabel: {
    color: "#5a5a80",
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.8,
  },

  msgRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    marginBottom: 6,
    gap: 8,
  },
  msgRowOwn: { flexDirection: "row-reverse" },
  msgAvatarWrap: { marginBottom: 2 },
  msgAvatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  msgAvatarText: { color: "#fff", fontSize: 11, fontWeight: "700" },

  senderName: {
    color: "#6c63ff",
    fontSize: 11,
    fontWeight: "700",
    marginBottom: 3,
    marginLeft: 2,
  },

  bubble: { borderRadius: 18, padding: 10, paddingHorizontal: 14 },
  bubbleOwn: { backgroundColor: "#6c63ff", borderBottomRightRadius: 4 },
  bubbleOther: { backgroundColor: "#1e1e38", borderBottomLeftRadius: 4 },

  msgText: { color: "#e8e8f4", fontSize: 15, lineHeight: 21 },
  msgTextOwn: { color: "#fff" },
  msgTime: { color: "#5a5a80", fontSize: 10, marginTop: 4, textAlign: "right" },
  msgTimeOwn: { color: "rgba(255,255,255,0.6)" },
  deletedText: { color: "#5a5a80", fontStyle: "italic", fontSize: 13 },

  mediaImage: { width: 220, height: 180, borderRadius: 12, marginBottom: 2 },
  tapHint: {
    color: "rgba(255,255,255,0.45)",
    fontSize: 10,
    textAlign: "center",
    marginBottom: 4,
  },

  videoPlaceholder: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "rgba(255,255,255,0.1)",
    borderRadius: 10,
    padding: 12,
    marginBottom: 4,
  },
  videoIcon: { fontSize: 28 },
  videoText: { color: "#e8e8f4", fontSize: 13, fontWeight: "600" },

  fileRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 4,
  },
  fileName: { color: "#e8e8f4", fontSize: 13, fontWeight: "600" },
  fileSize: { color: "rgba(255,255,255,0.6)", fontSize: 11 },

  typingRow: { flexDirection: "row", marginBottom: 6 },
  typingBubble: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#1e1e38",
    borderRadius: 18,
    padding: 10,
    paddingHorizontal: 14,
  },
  typingText: { color: "#5a5a80", fontSize: 12 },
  typingDots: { flexDirection: "row", gap: 2 },
  dot: { color: "#6c63ff", fontSize: 10 },

  emptyChat: { flex: 1, alignItems: "center", paddingTop: 80, gap: 12 },
  emptyChatText: { color: "#5a5a80", fontSize: 16 },

  inputArea: {
    flexDirection: "row",
    alignItems: "flex-end",
    padding: 10,
    paddingBottom: Platform.OS === "ios" ? 24 : 10,
    borderTopWidth: 1,
    borderTopColor: "#252540",
    backgroundColor: "#111122",
    gap: 6,
  },
  attachBtn: { padding: 8, alignSelf: "flex-end" },
  inputRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "flex-end",
    backgroundColor: "#1e1e38",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#252540",
    paddingLeft: 14,
    paddingRight: 4,
    paddingVertical: 4,
  },
  textInput: {
    flex: 1,
    color: "#e8e8f4",
    fontSize: 15,
    maxHeight: 100,
    paddingVertical: 8,
  },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#6c63ff",
    alignItems: "center",
    justifyContent: "center",
    margin: 3,
  },
  sendBtnDisabled: { opacity: 0.4 },
  sendBtnText: { color: "#fff", fontSize: 16, fontWeight: "700" },

  // ── Lightbox ──────────────────────────────────────────────────────────────
  lightboxOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.92)",
    alignItems: "center",
    justifyContent: "center",
  },
  lightboxImage: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT * 0.8,
  },
  lightboxClose: {
    position: "absolute",
    top: Platform.OS === "ios" ? 56 : 40,
    right: 20,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
  },
  lightboxCloseText: { color: "#fff", fontSize: 18, fontWeight: "700" },

  lightboxDownload: {
    position: "absolute",
    bottom: Platform.OS === "ios" ? 48 : 32,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#6c63ff",
    paddingVertical: 12,
    paddingHorizontal: 28,
    borderRadius: 24,
    gap: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 8,
    minWidth: 160,
    justifyContent: "center",
  },
  lightboxDownloadDisabled: { opacity: 0.6 },
  lightboxDownloadText: { color: "#fff", fontSize: 15, fontWeight: "700" },
});
