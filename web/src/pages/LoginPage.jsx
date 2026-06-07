import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import toast from "react-hot-toast";

export default function LoginPage() {
  const [tab, setTab] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [loading, setLoading] = useState(false);
  const { login, register, loginWithGoogle } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async () => {
    if (!email || !password) return toast.error("Fill in all fields");
    if (tab === "register") {
      if (!displayName.trim()) return toast.error("Enter your display name");
      if (!username.trim()) return toast.error("Choose a username");
      if (!/^[a-z0-9_]{3,20}$/.test(username.toLowerCase()))
        return toast.error(
          "Username: 3-20 chars, letters/numbers/underscores only",
        );
    }
    setLoading(true);
    try {
      if (tab === "login") {
        await login(email, password);
        navigate("/");
      } else {
        // Check username availability BEFORE creating the Firebase Auth account
        const API = import.meta.env.VITE_API_URL || "http://localhost:4000";
        const checkRes = await fetch(
          `${API}/api/auth/check-username?username=${encodeURIComponent(username.trim().toLowerCase())}`,
        );
        const contentType = checkRes.headers.get("content-type") || "";
        if (!contentType.includes("application/json")) {
          // Server unreachable or wrong URL — skip check and let server-side handle it
          console.warn("check-username: non-JSON response, skipping pre-check");
        } else {
          const checkData = await checkRes.json();
          if (!checkData.available) {
            toast.error(
              `@${username.trim().toLowerCase()} is already taken. Please choose another username.`,
            );
            setLoading(false);
            return;
          }
        }
        await register(
          email,
          password,
          displayName.trim(),
          username.trim().toLowerCase(),
        );
        navigate("/");
      }
    } catch (err) {
      const msg = err.message?.replace("Firebase: ", "") || "Auth failed";
      // Make Firebase's email-in-use error friendlier
      if (msg.includes("email-already-in-use")) {
        toast.error(
          "That email is already registered. Try signing in instead.",
        );
      } else {
        toast.error(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setLoading(true);
    try {
      await loginWithGoogle();
      navigate("/");
    } catch (err) {
      toast.error("Google sign-in failed");
    } finally {
      setLoading(false);
    }
  };

  const handleKey = (e) => {
    if (e.key === "Enter") handleSubmit();
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-logo">
          <div className="login-logo-icon">💬</div>
          <h1>
            Chat<span>Flow</span>
          </h1>
        </div>

        <div className="login-tabs">
          <button
            className={`login-tab ${tab === "login" ? "active" : ""}`}
            onClick={() => setTab("login")}
          >
            Sign In
          </button>
          <button
            className={`login-tab ${tab === "register" ? "active" : ""}`}
            onClick={() => setTab("register")}
          >
            Create Account
          </button>
        </div>

        {tab === "register" && (
          <>
            <div className="form-group">
              <label>Display Name</label>
              <input
                type="text"
                placeholder="How others see you"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                onKeyDown={handleKey}
              />
            </div>
            <div className="form-group">
              <label>
                Username{" "}
                <span style={{ color: "var(--text-muted)", fontWeight: 400 }}>
                  (cannot be changed later)
                </span>
              </label>
              <div style={{ position: "relative" }}>
                <span
                  style={{
                    position: "absolute",
                    left: 14,
                    top: "50%",
                    transform: "translateY(-50%)",
                    color: "var(--text-muted)",
                    pointerEvents: "none",
                  }}
                >
                  @
                </span>
                <input
                  type="text"
                  placeholder="username"
                  value={username}
                  onChange={(e) =>
                    setUsername(
                      e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""),
                    )
                  }
                  onKeyDown={handleKey}
                  style={{ paddingLeft: 28 }}
                  autoComplete="off"
                  autoCorrect="off"
                />
              </div>
              <p
                style={{
                  fontSize: 11,
                  color: "var(--text-muted)",
                  marginTop: 5,
                }}
              >
                3–20 characters · letters, numbers, underscores
              </p>
            </div>
          </>
        )}

        <div className="form-group">
          <label>
            Email{" "}
            {tab === "register" && (
              <span style={{ color: "var(--text-muted)", fontWeight: 400 }}>
                (cannot be changed later)
              </span>
            )}
          </label>
          <input
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onKeyDown={handleKey}
          />
        </div>

        <div className="form-group">
          <label>Password</label>
          <input
            type="password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={handleKey}
          />
        </div>

        <button
          className="btn-primary"
          onClick={handleSubmit}
          disabled={loading}
        >
          {loading
            ? "Please wait…"
            : tab === "login"
              ? "Sign In"
              : "Create Account"}
        </button>

        <div className="divider">or continue with</div>

        <button
          className="btn-google"
          onClick={handleGoogle}
          disabled={loading}
        >
          <svg width="18" height="18" viewBox="0 0 18 18">
            <path
              fill="#4285F4"
              d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.874 2.684-6.615z"
            />
            <path
              fill="#34A853"
              d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z"
            />
            <path
              fill="#FBBC05"
              d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332z"
            />
            <path
              fill="#EA4335"
              d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 6.29C4.672 4.163 6.656 3.58 9 3.58z"
            />
          </svg>
          Continue with Google
        </button>
      </div>
    </div>
  );
}
