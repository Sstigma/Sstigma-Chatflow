import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import toast from "react-hot-toast";

export default function EditProfilePage() {
  const { user, updateDisplayName, changePassword } = useAuth();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState(user?.displayName || "");
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [savingName, setSavingName] = useState(false);
  const [savingPw, setSavingPw] = useState(false);

  const handleSaveName = async () => {
    if (!displayName.trim()) return toast.error("Display name cannot be empty");
    setSavingName(true);
    try {
      await updateDisplayName(displayName.trim());
      toast.success("Display name updated!");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingName(false);
    }
  };

  const handleChangePassword = async () => {
    if (!currentPw) return toast.error("Enter your current password");
    if (newPw.length < 6)
      return toast.error("New password must be at least 6 characters");
    if (newPw !== confirmPw) return toast.error("Passwords do not match");
    setSavingPw(true);
    try {
      await changePassword(currentPw, newPw);
      toast.success("Password changed!");
      setCurrentPw("");
      setNewPw("");
      setConfirmPw("");
    } catch (err) {
      toast.error(
        err.message.includes("wrong-password")
          ? "Current password is incorrect"
          : err.message,
      );
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-card" style={{ maxWidth: 480 }}>
        <button
          onClick={() => navigate(-1)}
          style={{
            background: "none",
            border: "none",
            color: "var(--text-muted)",
            cursor: "pointer",
            fontSize: 13,
            marginBottom: 16,
            padding: 0,
          }}
        >
          ← Back
        </button>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 14,
            marginBottom: 28,
          }}
        >
          {user?.photoURL ? (
            <img
              src={user.photoURL}
              alt=""
              style={{
                width: 56,
                height: 56,
                borderRadius: "50%",
                border: "2px solid var(--accent)",
              }}
            />
          ) : (
            <div
              style={{
                width: 56,
                height: 56,
                borderRadius: "50%",
                background: "var(--accent)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#fff",
                fontSize: 22,
                fontWeight: 700,
              }}
            >
              {(user?.displayName || user?.email || "?")[0].toUpperCase()}
            </div>
          )}
          <div>
            <div
              style={{
                fontSize: 18,
                fontWeight: 700,
                color: "var(--text-primary)",
              }}
            >
              {user?.displayName}
            </div>
            <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
              {user?.email}
            </div>
            {user?.username && (
              <div
                style={{ fontSize: 12, color: "var(--accent)", marginTop: 2 }}
              >
                @{user.username}
              </div>
            )}
          </div>
        </div>

        {/* Read-only info */}
        <div
          style={{
            background: "var(--bg-hover)",
            borderRadius: 10,
            padding: "12px 16px",
            marginBottom: 24,
            border: "1px solid var(--border)",
          }}
        >
          <p style={{ fontSize: 12, color: "var(--text-muted)", margin: 0 }}>
            🔒 <strong>Username</strong> and <strong>Email</strong> cannot be
            changed after sign up.
          </p>
        </div>

        {/* Display Name */}
        <div className="field-group">
          <label className="field-label">Display Name</label>
          <input
            className="input"
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Your name"
          />
        </div>
        <button
          className="btn-primary"
          onClick={handleSaveName}
          disabled={savingName}
          style={{ marginBottom: 32, opacity: savingName ? 0.6 : 1 }}
        >
          {savingName ? "Saving…" : "Save Display Name"}
        </button>

        <hr
          style={{
            border: "none",
            borderTop: "1px solid var(--border)",
            marginBottom: 24,
          }}
        />

        {/* Password */}
        <h3
          style={{
            fontSize: 15,
            fontWeight: 700,
            marginBottom: 16,
            color: "var(--text-primary)",
          }}
        >
          🔒 Change Password
        </h3>
        <div className="field-group">
          <label className="field-label">Current Password</label>
          <input
            className="input"
            type="password"
            value={currentPw}
            onChange={(e) => setCurrentPw(e.target.value)}
            placeholder="••••••••"
          />
        </div>
        <div className="field-group">
          <label className="field-label">New Password</label>
          <input
            className="input"
            type="password"
            value={newPw}
            onChange={(e) => setNewPw(e.target.value)}
            placeholder="Min 6 characters"
          />
        </div>
        <div className="field-group">
          <label className="field-label">Confirm New Password</label>
          <input
            className="input"
            type="password"
            value={confirmPw}
            onChange={(e) => setConfirmPw(e.target.value)}
            placeholder="••••••••"
          />
        </div>
        <button
          className="btn-primary"
          onClick={handleChangePassword}
          disabled={savingPw}
          style={{ opacity: savingPw ? 0.6 : 1 }}
        >
          {savingPw ? "Changing…" : "Change Password"}
        </button>
      </div>
    </div>
  );
}
