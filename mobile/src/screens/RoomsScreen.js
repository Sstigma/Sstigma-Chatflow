import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  TextInput,
  Modal,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { useAuth } from "../context/AuthContext";
import { useSocket } from "../context/SocketContext";
import { API_URL } from "../config/api";
import { format } from "date-fns";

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

export default function RoomsScreen({ navigation }) {
  const { user, getToken, logout } = useAuth();
  const { isConnected, onlineUsers, onNewMessage } = useSocket();
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [settingsForm, setSettingsForm] = useState({
    username: "",
    displayName: "",
  });
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsError, setSettingsError] = useState("");
  const [searchEmail, setSearchEmail] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);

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

  const loadRooms = useCallback(async () => {
    try {
      const res = await authFetch(`${API_URL}/api/rooms`);
      const data = await res.json();
      setRooms(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Load rooms error:", err);
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    loadRooms();
  }, []);

  // Update room list on new message
  useEffect(() => {
    const unsub = onNewMessage((msg) => {
      setRooms((prev) =>
        prev
          .map((r) =>
            r.id === msg.roomId
              ? {
                  ...r,
                  lastMessage: {
                    text: msg.text || `📎 media`,
                    timestamp: msg.createdAt,
                  },
                  updatedAt: msg.createdAt,
                }
              : r,
          )
          .sort(
            (a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0),
          ),
      );
    });
    return unsub;
  }, []);

  const searchUsers = async () => {
    if (!searchEmail.trim()) return;
    setSearching(true);
    try {
      const res = await authFetch(
        `${API_URL}/api/auth/search?q=${encodeURIComponent(searchEmail)}`,
      );
      const data = await res.json();
      setSearchResults(Array.isArray(data) ? data : []);
    } catch {
      Alert.alert("Error", "Search failed");
    } finally {
      setSearching(false);
    }
  };

  const startDM = async (targetUserId) => {
    try {
      const res = await authFetch(`${API_URL}/api/rooms/direct`, {
        method: "POST",
        body: JSON.stringify({ targetUserId }),
      });
      const room = await res.json();
      setRooms((prev) =>
        prev.find((r) => r.id === room.id) ? prev : [room, ...prev],
      );
      setShowModal(false);
      setSearchEmail("");
      setSearchResults([]);
      const otherId =
        room.type !== "group"
          ? room.members?.find((id) => id !== user.uid)
          : null;
      navigation.navigate("Chat", {
        roomId: room.id,
        roomName: getRoomName(room),
        otherUserId: otherId,
      });
    } catch {
      Alert.alert("Error", "Could not start conversation");
    }
  };

  const getRoomName = (room) => {
    if (room.type === "group") return room.name;
    const otherId = room.members?.find((id) => id !== user.uid);
    const info = room.memberInfo?.[otherId];
    if (!info) return "Unknown";
    return info.username ? `@${info.username}` : info.displayName || "Unknown";
  };

  const isRoomOnline = (room) => {
    if (room.type === "group") return false;
    const otherId = room.members?.find((id) => id !== user.uid);
    return onlineUsers.includes(otherId);
  };

  const openSettings = () => {
    setSettingsForm({
      username: user.username || "",
      displayName: user.displayName || "",
    });
    setSettingsError("");
    setShowMenu(false);
    setShowSettings(true);
  };

  const saveSettings = async () => {
    const uname = settingsForm.username.trim().toLowerCase().replace(/^@/, "");
    const dname = settingsForm.displayName.trim();
    if (!uname || uname.length < 3 || !/^[a-z0-9_]+$/.test(uname)) {
      setSettingsError(
        "Username must be 3+ characters: letters, numbers, underscores only.",
      );
      return;
    }
    setSettingsSaving(true);
    setSettingsError("");
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/api/auth/update-profile`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ username: uname, displayName: dname }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save");
      Alert.alert("Saved!", "Your profile has been updated.");
      setShowSettings(false);
    } catch (err) {
      setSettingsError(err.message);
    } finally {
      setSettingsSaving(false);
    }
  };

  const renderRoom = ({ item }) => (
    <TouchableOpacity
      style={styles.roomItem}
      onPress={() => {
        const otherId =
          item.type !== "group"
            ? item.members?.find((id) => id !== user.uid)
            : null;
        navigation.navigate("Chat", {
          roomId: item.id,
          roomName: getRoomName(item),
          otherUserId: otherId,
        });
      }}
    >
      <View style={styles.avatarContainer}>
        <View
          style={[
            styles.avatar,
            { backgroundColor: stringToColor(getRoomName(item)) },
          ]}
        >
          <Text style={styles.avatarText}>
            {getInitials(getRoomName(item))}
          </Text>
        </View>
        {isRoomOnline(item) && <View style={styles.onlineDot} />}
      </View>
      <View style={styles.roomInfo}>
        <Text style={styles.roomName} numberOfLines={1}>
          {getRoomName(item)}
        </Text>
        <Text style={styles.roomLastMsg} numberOfLines={1}>
          {item.lastMessage?.text || "No messages yet"}
        </Text>
      </View>
      {item.lastMessage?.timestamp && (
        <Text style={styles.roomTime}>
          {format(new Date(item.lastMessage.timestamp), "h:mm a")}
        </Text>
      )}
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>
            Chat<Text style={styles.headerAccent}>Flow</Text>
          </Text>
          <Text style={styles.headerStatus}>
            {isConnected ? "● Connected" : "○ Connecting…"}
          </Text>
        </View>
        <View style={styles.headerActions}>
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => setShowModal(true)}
          >
            <Text style={styles.iconBtnText}>✏️</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => setShowMenu(true)}
          >
            <Text style={styles.iconBtnText}>☰</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Rooms list */}
      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color="#6c63ff" />
      ) : (
        <FlatList
          data={rooms}
          keyExtractor={(item) => item.id}
          renderItem={renderRoom}
          contentContainerStyle={
            rooms.length === 0 ? styles.emptyContainer : { paddingBottom: 16 }
          }
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Text style={styles.emptyIcon}>💬</Text>
              <Text style={styles.emptyText}>No conversations yet</Text>
              <Text style={styles.emptySubtext}>Tap ✏️ to start chatting</Text>
            </View>
          }
        />
      )}

      {/* ── Hamburger Menu Bottom Sheet ────────────────────────────── */}
      <Modal
        visible={showMenu}
        transparent
        animationType="slide"
        onRequestClose={() => setShowMenu(false)}
      >
        <TouchableOpacity
          style={styles.menuOverlay}
          activeOpacity={1}
          onPress={() => setShowMenu(false)}
        >
          <TouchableOpacity
            activeOpacity={1}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.menuSheet}>
              <View style={styles.menuHandle} />
              <Text style={styles.menuTitle}>Menu</Text>

              <TouchableOpacity style={styles.menuItem} onPress={openSettings}>
                <Text style={styles.menuItemIcon}>⚙️</Text>
                <View>
                  <Text style={styles.menuItemLabel}>Settings</Text>
                  <Text style={styles.menuItemSub}>
                    Update username & display name
                  </Text>
                </View>
              </TouchableOpacity>

              <View style={styles.menuDivider} />

              <TouchableOpacity
                style={styles.menuItem}
                onPress={() => {
                  setShowMenu(false);
                  logout();
                }}
              >
                <Text style={styles.menuItemIcon}>🚪</Text>
                <View>
                  <Text style={[styles.menuItemLabel, { color: "#ef4444" }]}>
                    Sign Out
                  </Text>
                  <Text style={styles.menuItemSub}>
                    Log out of your account
                  </Text>
                </View>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* ── Settings Modal ────────────────────────────────────────── */}
      <Modal
        visible={showSettings}
        transparent
        animationType="slide"
        onRequestClose={() => setShowSettings(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={{ flex: 1 }}
        >
          <TouchableOpacity
            style={styles.menuOverlay}
            activeOpacity={1}
            onPress={() => setShowSettings(false)}
          >
            <TouchableOpacity
              activeOpacity={1}
              onPress={(e) => e.stopPropagation()}
            >
              <View style={[styles.menuSheet, { paddingBottom: 40 }]}>
                <View style={styles.menuHandle} />
                <Text style={styles.menuTitle}>⚙️ Settings</Text>

                <Text style={styles.settingsLabel}>Display Name</Text>
                <TextInput
                  style={styles.settingsInput}
                  value={settingsForm.displayName}
                  onChangeText={(v) =>
                    setSettingsForm((f) => ({ ...f, displayName: v }))
                  }
                  placeholder="Your name"
                  placeholderTextColor="#5a5a80"
                />

                <Text style={styles.settingsLabel}>Username</Text>
                <View style={{ position: "relative" }}>
                  <Text style={styles.atSign}>@</Text>
                  <TextInput
                    style={[styles.settingsInput, { paddingLeft: 28 }]}
                    value={settingsForm.username}
                    onChangeText={(v) =>
                      setSettingsForm((f) => ({
                        ...f,
                        username: v.replace(/^@/, ""),
                      }))
                    }
                    placeholder="username"
                    placeholderTextColor="#5a5a80"
                    autoCapitalize="none"
                  />
                </View>
                <Text style={styles.settingsHint}>
                  Letters, numbers, underscores. Min 3 characters.
                </Text>

                {!!settingsError && (
                  <Text style={styles.settingsError}>{settingsError}</Text>
                )}

                <TouchableOpacity
                  style={[
                    styles.settingsSaveBtn,
                    settingsSaving && { opacity: 0.6 },
                  ]}
                  onPress={saveSettings}
                  disabled={settingsSaving}
                >
                  <Text style={styles.settingsSaveBtnText}>
                    {settingsSaving ? "Saving…" : "Save Changes"}
                  </Text>
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          </TouchableOpacity>
        </KeyboardAvoidingView>
      </Modal>

      {/* New Chat Modal */}
      <Modal visible={showModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>New Conversation</Text>

            <View style={styles.searchRow}>
              <TextInput
                style={styles.searchInput}
                placeholder="@username or email…"
                placeholderTextColor="#5a5a80"
                value={searchEmail}
                onChangeText={setSearchEmail}
                autoCapitalize="none"
                keyboardType="email-address"
              />
              <TouchableOpacity
                style={styles.searchBtn}
                onPress={searchUsers}
                disabled={searching}
              >
                {searching ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={styles.searchBtnText}>Search</Text>
                )}
              </TouchableOpacity>
            </View>

            {searchResults.map((u) => (
              <TouchableOpacity
                key={u.uid}
                style={styles.searchResult}
                onPress={() => startDM(u.uid)}
              >
                <View
                  style={[
                    styles.avatar,
                    { backgroundColor: stringToColor(u.displayName) },
                  ]}
                >
                  <Text style={styles.avatarText}>
                    {getInitials(u.displayName)}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.resultName}>
                    {u.username ? `@${u.username}` : u.displayName}
                  </Text>
                  <Text style={styles.resultEmail}>
                    {u.username && u.displayName !== u.email
                      ? `${u.displayName}  ·  `
                      : ""}
                    {u.email}
                  </Text>
                </View>
                <Text style={styles.chatArrow}>→</Text>
              </TouchableOpacity>
            ))}

            {searchResults.length === 0 &&
              searchEmail.length > 0 &&
              !searching && (
                <Text style={styles.noResults}>No users found</Text>
              )}

            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={() => {
                setShowModal(false);
                setSearchEmail("");
                setSearchResults([]);
              }}
            >
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// Consistent color from string
function stringToColor(str = "") {
  const colors = [
    "#6c63ff",
    "#ff6584",
    "#43b89c",
    "#f5a623",
    "#4a90d9",
    "#9b59b6",
  ];
  let hash = 0;
  for (let c of str) hash = c.charCodeAt(0) + ((hash << 5) - hash);
  return colors[Math.abs(hash) % colors.length];
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0d0d1a" },

  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 20,
    paddingTop: 56,
    borderBottomWidth: 1,
    borderBottomColor: "#252540",
    backgroundColor: "#111122",
  },
  headerTitle: { fontSize: 22, fontWeight: "800", color: "#e8e8f4" },
  headerAccent: { color: "#6c63ff" },
  headerStatus: { fontSize: 11, color: "#22d473", marginTop: 2 },
  headerActions: { flexDirection: "row", gap: 4 },
  iconBtn: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
  },
  iconBtnText: { fontSize: 20 },

  roomItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    marginHorizontal: 12,
    marginTop: 4,
    borderRadius: 14,
    backgroundColor: "#111122",
  },
  avatarContainer: { position: "relative", marginRight: 12 },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: "#fff", fontWeight: "700", fontSize: 16 },
  onlineDot: {
    position: "absolute",
    bottom: 1,
    right: 1,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: "#22d473",
    borderWidth: 2,
    borderColor: "#111122",
  },
  roomInfo: { flex: 1 },
  roomName: {
    color: "#e8e8f4",
    fontWeight: "600",
    fontSize: 15,
    marginBottom: 3,
  },
  roomLastMsg: { color: "#5a5a80", fontSize: 13 },
  roomTime: { color: "#5a5a80", fontSize: 11 },

  emptyContainer: { flex: 1, justifyContent: "center" },
  emptyState: { alignItems: "center", paddingTop: 80, gap: 8 },
  emptyIcon: { fontSize: 56, marginBottom: 8 },
  emptyText: { color: "#9090b8", fontSize: 18, fontWeight: "600" },
  emptySubtext: { color: "#5a5a80", fontSize: 14 },

  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "flex-end",
  },
  modal: {
    backgroundColor: "#161628",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: 40,
  },
  modalTitle: {
    color: "#e8e8f4",
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 20,
  },

  searchRow: { flexDirection: "row", gap: 10, marginBottom: 16 },
  searchInput: {
    flex: 1,
    backgroundColor: "#1e1e38",
    borderRadius: 10,
    padding: 12,
    color: "#e8e8f4",
    fontSize: 14,
    borderWidth: 1,
    borderColor: "#252540",
  },
  searchBtn: {
    backgroundColor: "#6c63ff",
    borderRadius: 10,
    paddingHorizontal: 16,
    justifyContent: "center",
  },
  searchBtnText: { color: "#fff", fontWeight: "700", fontSize: 14 },

  searchResult: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    backgroundColor: "#1e1e38",
    borderRadius: 12,
    marginBottom: 8,
  },
  resultName: { color: "#e8e8f4", fontWeight: "600", fontSize: 15 },
  resultEmail: { color: "#5a5a80", fontSize: 12 },
  chatArrow: { color: "#6c63ff", fontSize: 18, fontWeight: "700" },
  noResults: {
    color: "#5a5a80",
    fontSize: 13,
    textAlign: "center",
    marginTop: 8,
  },

  cancelBtn: {
    marginTop: 16,
    backgroundColor: "#1e1e38",
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
  },
  cancelBtnText: { color: "#9090b8", fontWeight: "600", fontSize: 15 },

  // ── Hamburger menu bottom sheet ────────────────────────────────────
  menuOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "flex-end",
  },
  menuSheet: {
    backgroundColor: "#1a1a2e",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: Platform.OS === "ios" ? 40 : 28,
  },
  menuHandle: {
    width: 40,
    height: 4,
    backgroundColor: "#3a3a5c",
    borderRadius: 2,
    alignSelf: "center",
    marginBottom: 20,
  },
  menuTitle: {
    color: "#e8e8f4",
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 16,
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 14,
    paddingHorizontal: 4,
  },
  menuItemIcon: { fontSize: 22, width: 30, textAlign: "center" },
  menuItemLabel: { color: "#e8e8f4", fontSize: 15, fontWeight: "600" },
  menuItemSub: { color: "#5a5a80", fontSize: 12, marginTop: 2 },
  menuDivider: { height: 1, backgroundColor: "#252540", marginVertical: 4 },

  // ── Settings form ──────────────────────────────────────────────────
  settingsLabel: {
    color: "#9090b8",
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.8,
    marginTop: 18,
    marginBottom: 6,
  },
  settingsInput: {
    backgroundColor: "#111122",
    borderWidth: 1,
    borderColor: "#2e2e50",
    borderRadius: 10,
    padding: 12,
    color: "#e8e8f4",
    fontSize: 15,
  },
  atSign: {
    position: "absolute",
    left: 12,
    top: 13,
    color: "#5a5a80",
    fontSize: 15,
    zIndex: 1,
  },
  settingsHint: { color: "#5a5a80", fontSize: 11, marginTop: 5 },
  settingsError: { color: "#ef4444", fontSize: 13, marginTop: 10 },
  settingsSaveBtn: {
    backgroundColor: "#6c63ff",
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
    marginTop: 24,
  },
  settingsSaveBtnText: { color: "#fff", fontWeight: "700", fontSize: 15 },
});
