import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, KeyboardAvoidingView, Platform,
  ScrollView, ActivityIndicator, Alert,
} from 'react-native';
import { useAuth } from '../context/AuthContext';

export default function LoginScreen() {
  const [tab, setTab] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const { login, register } = useAuth();

  const handleSubmit = async () => {
    if (!email.trim() || !password.trim()) {
      return Alert.alert('Error', 'Please fill in all fields');
    }
    if (tab === 'register' && !name.trim()) {
      return Alert.alert('Error', 'Please enter your name');
    }

    setLoading(true);
    try {
      if (tab === 'login') {
        await login(email.trim(), password);
      } else {
        await register(email.trim(), password, name.trim());
      }
    } catch (err) {
      Alert.alert('Error', err.message?.replace('Firebase: ', '') || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {/* Logo */}
        <View style={styles.logoRow}>
          <View style={styles.logoIcon}>
            <Text style={styles.logoEmoji}>💬</Text>
          </View>
          <Text style={styles.logoText}>
            Chat<Text style={styles.logoAccent}>Flow</Text>
          </Text>
        </View>

        <Text style={styles.tagline}>Real-time messaging, beautifully simple</Text>

        {/* Tabs */}
        <View style={styles.tabRow}>
          <TouchableOpacity
            style={[styles.tab, tab === 'login' && styles.tabActive]}
            onPress={() => setTab('login')}
          >
            <Text style={[styles.tabText, tab === 'login' && styles.tabTextActive]}>Sign In</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, tab === 'register' && styles.tabActive]}
            onPress={() => setTab('register')}
          >
            <Text style={[styles.tabText, tab === 'register' && styles.tabTextActive]}>Create Account</Text>
          </TouchableOpacity>
        </View>

        {/* Form */}
        <View style={styles.card}>
          {tab === 'register' && (
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>DISPLAY NAME</Text>
              <TextInput
                style={styles.input}
                placeholder="Your name"
                placeholderTextColor="#5a5a80"
                value={name}
                onChangeText={setName}
                autoCapitalize="words"
              />
            </View>
          )}

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>EMAIL</Text>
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
            {loading
              ? <ActivityIndicator color="#fff" />
              : <Text style={styles.primaryBtnText}>
                  {tab === 'login' ? 'Sign In' : 'Create Account'}
                </Text>
            }
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0d0d1a' },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 24 },

  logoRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 },
  logoIcon: {
    width: 48, height: 48, borderRadius: 14,
    backgroundColor: '#6c63ff',
    alignItems: 'center', justifyContent: 'center',
    shadowColor: '#6c63ff', shadowOpacity: 0.4, shadowRadius: 12, shadowOffset: { width: 0, height: 4 },
  },
  logoEmoji: { fontSize: 24 },
  logoText: { fontSize: 28, fontWeight: '800', color: '#e8e8f4', letterSpacing: -0.5 },
  logoAccent: { color: '#6c63ff' },
  tagline: { color: '#5a5a80', fontSize: 14, marginBottom: 32 },

  tabRow: {
    flexDirection: 'row', backgroundColor: '#1e1e38',
    borderRadius: 10, padding: 4, marginBottom: 20,
  },
  tab: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 8 },
  tabActive: { backgroundColor: '#161628' },
  tabText: { color: '#5a5a80', fontWeight: '600', fontSize: 14 },
  tabTextActive: { color: '#e8e8f4' },

  card: {
    backgroundColor: '#161628', borderRadius: 20,
    padding: 24, borderWidth: 1, borderColor: '#252540',
  },

  fieldGroup: { marginBottom: 16 },
  label: {
    fontSize: 11, fontWeight: '700', color: '#5a5a80',
    letterSpacing: 1, marginBottom: 8, textTransform: 'uppercase',
  },
  input: {
    backgroundColor: '#1e1e38', borderWidth: 1, borderColor: '#252540',
    borderRadius: 10, padding: 13, color: '#e8e8f4', fontSize: 15,
  },

  primaryBtn: {
    backgroundColor: '#6c63ff', borderRadius: 10,
    padding: 14, alignItems: 'center', marginTop: 8,
  },
  btnDisabled: { opacity: 0.5 },
  primaryBtnText: { color: '#fff', fontWeight: '700', fontSize: 16 },
});
