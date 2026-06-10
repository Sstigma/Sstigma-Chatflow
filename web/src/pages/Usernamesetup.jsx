import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import toast from "react-hot-toast";

const API = import.meta.env.VITE_API_URL || "http://localhost:4000";

export default function UsernameSetup() {
  const { user, setUsername } = useAuth();
  const [username, setUsernameVal] = useState("");
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [availability, setAvailability] = useState(null); // null | true | false

  const handleUsernameChange = (val) => {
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
        `${API}/api/auth/check-username?username=${encodeURIComponent(username)}`,
      );
      const data = await res.json();
      setAvailability(data.available);
    } catch {
      toast.error("Could not check availability. Please try again.");
    } finally {
      setChecking(false);
    }
  };

  const handleSave = async () => {
    if (!username || username.length < 3) {
      toast.error("Username must be at least 3 characters");
      return;
    }
    if (!/^[a-z0-9_]+$/.test(username)) {
      toast.error("Letters, numbers and underscores only");
      return;
    }
    setSaving(true);
    try {
      await setUsername(username);
      toast.success(`Welcome, @${username}!`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const isValid = username.length >= 3 && /^[a-z0-9_]+$/.test(username);

  return (
    <div className="login-page">
      <div className="login-card" style={{ maxWidth: 420 }}>
        <div className="login-logo">
          <div className="login-logo-icon">💬</div>
          <h1>
            Chat<span>Flow</span>
          </h1>
        </div>

        <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 6 }}>
          One last step
        </h2>
        <p
          style={{
            color: "var(--text-muted)",
            fontSize: 14,
            marginBottom: 24,
            lineHeight: 1.5,
          }}
        >
          Choose a unique username for your account.
          <br />
          <strong style={{ color: "var(--text-secondary)" }}>
            This cannot be changed later.
          </strong>
        </p>

        {/* Google account info */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            background: "var(--bg-hover)",
            borderRadius: 10,
            padding: "10px 14px",
            marginBottom: 24,
            border: "1px solid var(--border)",
          }}
        >
          {user?.photoURL ? (
            <img
              src={user.photoURL}
              alt=""
              style={{ width: 36, height: 36, borderRadius: "50%" }}
            />
          ) : (
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: "50%",
                background: "var(--accent)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#fff",
                fontWeight: 700,
              }}
            >
              {(user?.displayName || user?.email || "?")[0].toUpperCase()}
            </div>
          )}
          <div>
            <div
              style={{
                fontSize: 13,
                fontWeight: 600,
                color: "var(--text-primary)",
              }}
            >
              {user?.displayName || "Google User"}
            </div>
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
              {user?.email}
            </div>
          </div>
        </div>

        <div className="form-group">
          <label>Username</label>
          <div style={{ position: "relative" }}>
            <span
              style={{
                position: "absolute",
                left: 14,
                top: "50%",
                transform: "translateY(-50%)",
                color: "var(--text-muted)",
                fontSize: 14,
                pointerEvents: "none",
              }}
            >
              @
            </span>
            <input
              type="text"
              placeholder="your_username"
              value={username}
              onChange={(e) => handleUsernameChange(e.target.value)}
              onBlur={checkAvailability}
              style={{ paddingLeft: 28 }}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              maxLength={20}
            />
          </div>

          {/* Availability indicator */}
          {checking && (
            <p
              style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 6 }}
            >
              Checking availability…
            </p>
          )}
          {!checking && availability === true && (
            <p style={{ fontSize: 12, color: "#4ade80", marginTop: 6 }}>
              ✓ @{username} is available!
            </p>
          )}
          {!checking && availability === false && (
            <p style={{ fontSize: 12, color: "#ef4444", marginTop: 6 }}>
              ✗ @{username} is already taken
            </p>
          )}
          {!checking && availability === null && isValid && (
            <p
              style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 6 }}
            >
              Tab out to check availability
            </p>
          )}
          <p style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 6 }}>
            3–20 characters · letters, numbers, underscores only
          </p>
        </div>

        <button
          className="btn-primary"
          onClick={handleSave}
          disabled={saving || !isValid}
          style={{ opacity: saving || !isValid ? 0.6 : 1 }}
        >
          {saving ? "Setting up your account…" : "Confirm Username"}
        </button>
      </div>
    </div>
  );
}
