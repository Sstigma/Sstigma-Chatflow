import { createContext, useContext, useEffect, useState } from "react";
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
  const [profile, setProfile] = useState(null); // Firestore profile (has username)
  const [loading, setLoading] = useState(true);

  const syncProfile = async (firebaseUser) => {
    const token = await firebaseUser.getIdToken();
    const res = await fetch(`${API}/api/auth/sync`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = await res.json();
      setProfile(data.user);
    }
  };

  useEffect(() => {
    return onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        setUser(firebaseUser);
        try {
          await syncProfile(firebaseUser);
        } catch (e) {
          console.error(e);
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

  // Register with username — passed to server on sync
  const register = async (email, password, displayName, username) => {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    await updateProfile(cred.user, { displayName });
    // Sync immediately so server stores username on first write
    const token = await cred.user.getIdToken();
    await fetch(`${API}/api/auth/sync`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ username }),
    });
    return cred;
  };

  const loginWithGoogle = () => signInWithPopup(auth, googleProvider);
  const logout = () => signOut(auth);

  // Update display name only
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

  // Change password with re-auth
  const changePassword = async (currentPassword, newPassword) => {
    const cred = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, cred);
    await updatePassword(user, newPassword);
  };

  // Merged user object — Firestore profile data merged with Firebase Auth user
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
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
