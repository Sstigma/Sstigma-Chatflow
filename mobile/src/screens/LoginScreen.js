import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
  Alert,
} from "react-native";
import { useAuth } from "../context/AuthContext";
import { API_URL } from "../config/api";

export default function LoginScreen() {
  const [tab, setTab] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [loading, setLoading] = useState(false);
  const { login, register } = useAuth();

  const handleSubmit = async () => {
    if (!email.trim() || !password.trim())
      return Alert.alert("Error", "Please fill in all fields");

    if (tab === "register") {
      if (!displayName.trim())
        return Alert.alert("Error", "Please enter your display name");
      if (!username.trim())
        return Alert.alert("Error", "Please choose a username");
      if (!/^[a-z0-9_]{3,20}$/.test(username))
        return Alert.alert(
          "Error",
          "Username: 3–20 characters, letters/numbers/underscores only",
        );
    }

    setLoading(true);
    try {
      if (tab === "login") {
        await login(email.trim(), password);
      } else {
        // Check username availability BEFORE creating Firebase Auth account
        const checkRes = await fetch(
          `${API_URL}/api/auth/check-username?username=${encodeURIComponent(username.trim().toLowerCase())}`,
        );
        const contentType = checkRes.headers.get("content-type") || "";
        if (contentType.includes("application/json")) {
          const checkData = await checkRes.json();
          if (!checkData.available) {
            Alert.alert(
              "Username Taken",
              `@${username.trim()} is already taken. Please choose another username.`,
            );
            setLoading(false);
            return;
          }
        }
        await register(
          email.trim(),
          password,
          displayName.trim(),
          username.trim(),
        );
      }
    } catch (err) {
      const msg =
        err.message?.replace("Firebase: ", "") || "Authentication failed";
      if (msg.includes("email-already-in-use")) {
        Alert.alert(
          "Email In Use",
          "That email is already registered. Try signing in instead.",
        );
      } else {
        Alert.alert("Error", msg);
      }
    } finally {
      setLoading(false);
    }
  };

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
            <Text style={styles.logoEmoji}>💬</Text>
          </View>
          <Text style={styles.logoText}>
            Chat<Text style={styles.logoAccent}>Flow</Text>
          </Text>
        </View>
        <Text style={styles.tagline}>
          Real-time messaging, beautifully simple
        </Text>

        {/* Tabs */}
        <View style={styles.tabRow}>
          <TouchableOpacity
            style={[styles.tab, tab === "login" && styles.tabActive]}
            onPress={() => setTab("login")}
          >
            <Text
              style={[styles.tabText, tab === "login" && styles.tabTextActive]}
            >
              Sign In
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, tab === "register" && styles.tabActive]}
            onPress={() => setTab("register")}
          >
            <Text
              style={[
                styles.tabText,
                tab === "register" && styles.tabTextActive,
              ]}
            >
              Create Account
            </Text>
          </TouchableOpacity>
        </View>

        {/* Form */}
        <View style={styles.card}>
          {tab === "register" && (
            <>
              {/* Display Name */}
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>DISPLAY NAME</Text>
                <TextInput
                  style={styles.input}
                  placeholder="How others see you"
                  placeholderTextColor="#5a5a80"
                  value={displayName}
                  onChangeText={setDisplayName}
                  autoCapitalize="words"
                />
              </View>

              {/* Username */}
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>
                  USERNAME{"  "}
                  <Text
                    style={{ color: "#6c63ff", fontSize: 9, fontWeight: "400" }}
                  >
                    CANNOT BE CHANGED LATER
                  </Text>
                </Text>
                <View style={styles.inputRow}>
                  <Text style={styles.atSign}>@</Text>
                  <TextInput
                    style={[styles.input, styles.inputWithPrefix]}
                    placeholder="username"
                    placeholderTextColor="#5a5a80"
                    value={username}
                    onChangeText={(v) =>
                      setUsername(v.toLowerCase().replace(/[^a-z0-9_]/g, ""))
                    }
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                </View>
                <Text style={styles.hint}>
                  3–20 characters · letters, numbers, underscores
                </Text>
              </View>
            </>
          )}

          {/* Email */}
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>
              EMAIL
              {tab === "register" && (
                <Text
                  style={{ color: "#6c63ff", fontSize: 9, fontWeight: "400" }}
                >
                  {"  "}CANNOT BE CHANGED LATER
                </Text>
              )}
            </Text>
            <TextInput
              style={styles.input}
              placeholder="you@example.com"
              placeholderTextColor="#5a5a80"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>

          {/* Password */}
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>PASSWORD</Text>
            <TextInput
              style={styles.input}
              placeholder="••••••••"
              placeholderTextColor="#5a5a80"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
            />
          </View>

          <TouchableOpacity
            style={[styles.primaryBtn, loading && styles.btnDisabled]}
            onPress={handleSubmit}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.primaryBtnText}>
                {tab === "login" ? "Sign In" : "Create Account"}
              </Text>
            )}
          </TouchableOpacity>
        </View>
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
    shadowColor: "#6c63ff",
    shadowOpacity: 0.4,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  logoEmoji: { fontSize: 24 },
  logoText: {
    fontSize: 28,
    fontWeight: "800",
    color: "#e8e8f4",
    letterSpacing: -0.5,
  },
  logoAccent: { color: "#6c63ff" },
  tagline: { color: "#5a5a80", fontSize: 14, marginBottom: 32 },

  tabRow: {
    flexDirection: "row",
    backgroundColor: "#1e1e38",
    borderRadius: 10,
    padding: 4,
    marginBottom: 20,
  },
  tab: { flex: 1, paddingVertical: 10, alignItems: "center", borderRadius: 8 },
  tabActive: { backgroundColor: "#161628" },
  tabText: { color: "#5a5a80", fontWeight: "600", fontSize: 14 },
  tabTextActive: { color: "#e8e8f4" },

  card: {
    backgroundColor: "#161628",
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    borderColor: "#252540",
  },

  fieldGroup: { marginBottom: 16 },
  label: {
    fontSize: 11,
    fontWeight: "700",
    color: "#5a5a80",
    letterSpacing: 1,
    marginBottom: 8,
    textTransform: "uppercase",
  },
  input: {
    backgroundColor: "#1e1e38",
    borderWidth: 1,
    borderColor: "#252540",
    borderRadius: 10,
    padding: 13,
    color: "#e8e8f4",
    fontSize: 15,
    flex: 1,
  },

  inputRow: { flexDirection: "row", alignItems: "center" },
  inputWithPrefix: { borderTopLeftRadius: 0, borderBottomLeftRadius: 0 },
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
  hint: { color: "#5a5a80", fontSize: 11, marginTop: 5 },

  primaryBtn: {
    backgroundColor: "#6c63ff",
    borderRadius: 10,
    padding: 14,
    alignItems: "center",
    marginTop: 8,
  },
  btnDisabled: { opacity: 0.5 },
  primaryBtnText: { color: "#fff", fontWeight: "700", fontSize: 16 },
});
