import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from "react-native";
import { useAuth } from "../context/AuthContext";
import { API_URL } from "../config/api";

export default function UsernameSetupScreen() {
  const { user, setUsername } = useAuth();
  const [username, setUsernameVal] = useState("");
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [availability, setAvailability] = useState(null);

  const handleChange = (val) => {
    const clean = val
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, "")
      .slice(0, 20);
    setUsernameVal(clean);
    setAvailability(null);
  };

  const checkAvailability = async () => {
    if (!username || username.length < 3) return;
    setChecking(true);
    try {
      const res = await fetch(
        `${API_URL}/api/auth/check-username?username=${encodeURIComponent(username)}`,
      );
      const data = await res.json();
      setAvailability(data.available);
    } catch {
      Alert.alert("Error", "Could not check availability. Please try again.");
    } finally {
      setChecking(false);
    }
  };

  const handleSave = async () => {
    if (!username || username.length < 3) {
      Alert.alert("Invalid", "Username must be at least 3 characters");
      return;
    }
    setSaving(true);
    try {
      await setUsername(username);
    } catch (err) {
      Alert.alert("Error", err.message);
    } finally {
      setSaving(false);
    }
  };

  const isValid = username.length >= 3 && /^[a-z0-9_]+$/.test(username);

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        {/* Logo */}
        <View style={styles.logoRow}>
          <View style={styles.logoIcon}>
            <Text style={{ fontSize: 24 }}>💬</Text>
          </View>
          <Text style={styles.logoText}>
            Chat<Text style={styles.logoAccent}>Flow</Text>
          </Text>
        </View>

        <Text style={styles.title}>One last step</Text>
        <Text style={styles.subtitle}>
          Choose a unique username.{"\n"}
          <Text style={{ color: "#9090b8", fontWeight: "600" }}>
            This cannot be changed later.
          </Text>
        </Text>

        {/* Google account info */}
        <View style={styles.accountCard}>
          {user?.photoURL ? (
            <Image source={{ uri: user.photoURL }} style={styles.avatar} />
          ) : (
            <View style={[styles.avatar, styles.avatarFallback]}>
              <Text style={{ color: "#fff", fontSize: 18, fontWeight: "700" }}>
                {(user?.displayName || user?.email || "?")[0].toUpperCase()}
              </Text>
            </View>
          )}
          <View>
            <Text style={styles.accountName}>
              {user?.displayName || "Google User"}
            </Text>
            <Text style={styles.accountEmail}>{user?.email}</Text>
          </View>
        </View>

        {/* Username field */}
        <Text style={styles.label}>USERNAME</Text>
        <View style={styles.inputRow}>
          <Text style={styles.atSign}>@</Text>
          <TextInput
            style={styles.input}
            placeholder="your_username"
            placeholderTextColor="#5a5a80"
            value={username}
            onChangeText={handleChange}
            onBlur={checkAvailability}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={20}
          />
        </View>

        {/* Availability status */}
        {checking && (
          <Text style={styles.hintText}>Checking availability…</Text>
        )}
        {!checking && availability === true && (
          <Text style={styles.available}>✓ @{username} is available!</Text>
        )}
        {!checking && availability === false && (
          <Text style={styles.unavailable}>✗ @{username} is already taken</Text>
        )}
        {!checking && availability === null && isValid && (
          <Text style={styles.hintText}>Tab out to check availability</Text>
        )}
        <Text style={styles.hint}>
          3–20 characters · letters, numbers, underscores only
        </Text>

        <TouchableOpacity
          style={[styles.btn, (!isValid || saving) && styles.btnDisabled]}
          onPress={handleSave}
          disabled={!isValid || saving}
        >
          {saving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.btnText}>Confirm Username</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0d0d1a" },
  scroll: { flexGrow: 1, justifyContent: "center", padding: 24 },

  logoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 8,
  },
  logoIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: "#6c63ff",
    alignItems: "center",
    justifyContent: "center",
  },
  logoText: { fontSize: 28, fontWeight: "800", color: "#e8e8f4" },
  logoAccent: { color: "#6c63ff" },

  title: {
    fontSize: 22,
    fontWeight: "700",
    color: "#e8e8f4",
    marginTop: 24,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: "#5a5a80",
    lineHeight: 22,
    marginBottom: 24,
  },

  accountCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#161628",
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: "#252540",
    marginBottom: 28,
  },
  avatar: { width: 44, height: 44, borderRadius: 22 },
  avatarFallback: {
    backgroundColor: "#6c63ff",
    alignItems: "center",
    justifyContent: "center",
  },
  accountName: { color: "#e8e8f4", fontSize: 14, fontWeight: "600" },
  accountEmail: { color: "#5a5a80", fontSize: 12, marginTop: 2 },

  label: {
    color: "#5a5a80",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
    marginBottom: 8,
  },
  inputRow: { flexDirection: "row", alignItems: "center", marginBottom: 8 },
  atSign: {
    backgroundColor: "#1e1e38",
    borderWidth: 1,
    borderColor: "#252540",
    borderRightWidth: 0,
    borderTopLeftRadius: 10,
    borderBottomLeftRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 13,
    color: "#5a5a80",
    fontSize: 15,
  },
  input: {
    flex: 1,
    backgroundColor: "#1e1e38",
    borderWidth: 1,
    borderColor: "#252540",
    borderTopRightRadius: 10,
    borderBottomRightRadius: 10,
    padding: 13,
    color: "#e8e8f4",
    fontSize: 15,
  },

  hintText: { color: "#5a5a80", fontSize: 12, marginBottom: 4 },
  available: { color: "#4ade80", fontSize: 12, marginBottom: 4 },
  unavailable: { color: "#ef4444", fontSize: 12, marginBottom: 4 },
  hint: { color: "#5a5a80", fontSize: 11, marginBottom: 24 },

  btn: {
    backgroundColor: "#6c63ff",
    borderRadius: 12,
    padding: 15,
    alignItems: "center",
  },
  btnDisabled: { opacity: 0.5 },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 16 },
});
