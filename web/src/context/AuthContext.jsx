import { createContext, useContext, useEffect, useState, useRef } from "react";
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  updateProfile,
  updatePassword,
  EmailAuthProvider,
  reauthenticateWithCredential,
} from "firebase/auth";
import { auth, googleProvider } from "../config/firebase";

const AuthContext = createContext(null);
const API = import.meta.env.VITE_API_URL || "http://localhost:4000";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [needsUsername, setNeedsUsername] = useState(false);
  const [loading, setLoading] = useState(true);
  // Flag to skip the onAuthStateChanged auto-sync during manual registration
  const skipAutoSync = useRef(false);

  const syncProfile = async (firebaseUser, body = null) => {
    const token = await firebaseUser.getIdToken(true);
    const res = await fetch(`${API}/api/auth/sync`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : "{}",
    });
    if (res.ok) {
      const data = await res.json();
      setProfile(data.user);
      setNeedsUsername(!!data.needsUsername);
      return data.user;
    }
  };

  useEffect(() => {
    return onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        setUser(firebaseUser);
        // Skip auto-sync if registration is handling it manually
        if (!skipAutoSync.current) {
          try {
            await syncProfile(firebaseUser);
          } catch (e) {
            console.error(e);
          }
        }
      } else {
        setUser(null);
        setProfile(null);
      }
      setLoading(false);
    });
  }, []);

  const getToken = () => user?.getIdToken();

  const login = (email, password) =>
    signInWithEmailAndPassword(auth, email, password);

  const register = async (email, password, displayName, username) => {
    // Block auto-sync so onAuthStateChanged doesn't race with our manual sync
    skipAutoSync.current = true;
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);

      // Set displayName in Firebase Auth first
      await updateProfile(cred.user, { displayName: displayName.trim() });

      // Now sync to Firestore with ALL correct data in one call
      const token = await cred.user.getIdToken(true);
      const syncRes = await fetch(`${API}/api/auth/sync`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          username: username.trim().toLowerCase(),
          displayName: displayName.trim(),
        }),
      });
      if (!syncRes.ok) {
        const errData = await syncRes.json();
        // Delete the just-created Firebase Auth account so user can try again cleanly
        await cred.user.delete();
        throw new Error(errData.error || "Registration failed");
      }
      const syncData = await syncRes.json();
      const profileData = syncData.user;

      setUser(cred.user);
      setProfile(profileData);
      return cred;
    } finally {
      // Always re-enable auto-sync
      skipAutoSync.current = false;
    }
  };

  const loginWithGoogle = () => signInWithPopup(auth, googleProvider);
  const logout = () => signOut(auth);

  const updateDisplayName = async (displayName) => {
    const token = await getToken();
    const res = await fetch(`${API}/api/auth/update-profile`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ displayName }),
    });
    if (!res.ok) throw new Error((await res.json()).error || "Failed");
    await updateProfile(user, { displayName });
    setProfile((p) => ({ ...p, displayName }));
  };

  const changePassword = async (currentPassword, newPassword) => {
    const cred = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, cred);
    await updatePassword(user, newPassword);
  };

  const setUsername = async (username) => {
    const token = await getToken();
    const res = await fetch(`${API}/api/auth/set-username`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ username }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to set username");
    setProfile((p) => ({ ...p, username }));
    setNeedsUsername(false);
    return data;
  };

  const mergedUser = user
    ? {
        ...user,
        username: profile?.username,
        displayName: profile?.displayName || user.displayName,
      }
    : null;

  return (
    <AuthContext.Provider
      value={{
        user: mergedUser,
        profile,
        loading,
        getToken,
        login,
        register,
        loginWithGoogle,
        logout,
        updateDisplayName,
        changePassword,
        setUsername,
        needsUsername,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
