import { useState, useEffect, useRef, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useSocket } from "../context/SocketContext";
import toast from "react-hot-toast";
import { format, isToday, isYesterday } from "date-fns";

const API = import.meta.env.VITE_API_URL || "http://localhost:4000";

function formatDate(dateStr) {
  const d = new Date(dateStr);
  if (isToday(d)) return "Today";
  if (isYesterday(d)) return "Yesterday";
  return format(d, "MMMM d, yyyy");
}

function formatTime(dateStr) {
  return format(new Date(dateStr), "h:mm a");
}

export default function ChatPage() {
  const { roomId } = useParams();
  const { user, getToken, logout, updateDisplayName, changePassword } =
    useAuth();
  const {
    isConnected,
    onlineUsers,
    joinRoom,
    leaveRoom,
    sendMessage,
    sendTyping,
    onMessage,
    onTyping,
    onMessageDeleted,
  } = useSocket();
  const navigate = useNavigate();

  const [rooms, setRooms] = useState([]);
  const [messages, setMessages] = useState([]);
  const [currentRoom, setCurrentRoom] = useState(null);
  const [text, setText] = useState("");
  const [typingUsers, setTypingUsers] = useState([]);
  const [uploadFile, setUploadFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [showNewChat, setShowNewChat] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(!roomId);

  const [showMenu, setShowMenu] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [settingsTab, setSettingsTab] = useState("profile");
  const [displayNameVal, setDisplayNameVal] = useState("");
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsError, setSettingsError] = useState("");
  const [settingsSuccess, setSettingsSuccess] = useState("");

  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const typingTimerRef = useRef(null);
  const textareaRef = useRef(null);

  const authFetch = useCallback(
    async (url, opts = {}) => {
      const token = await getToken();
      const isFormData = opts.body instanceof FormData;
      return fetch(url, {
        ...opts,
        headers: {
          ...(isFormData ? {} : { "Content-Type": "application/json" }),
          Authorization: `Bearer ${token}`,
          ...(opts.headers || {}),
        },
      });
    },
    [getToken],
  );

  // Load rooms
  useEffect(() => {
    authFetch(`${API}/api/rooms`)
      .then((r) => r.json())
      .then((data) => setRooms(Array.isArray(data) ? data : []))
      .catch(console.error);
  }, []);

  // Load room + messages when roomId changes
  useEffect(() => {
    if (!roomId) {
      setCurrentRoom(null);
      setMessages([]);
      return;
    }

    authFetch(`${API}/api/rooms/${roomId}`)
      .then((r) => r.json())
      .then(setCurrentRoom)
      .catch(console.error);

    authFetch(`${API}/api/messages/${roomId}`)
      .then((r) => r.json())
      .then((data) => setMessages(data.messages || []))
      .catch(console.error);

    joinRoom(roomId);
    setMobileSidebarOpen(false);
    return () => leaveRoom(roomId);
  }, [roomId]);

  // Socket listeners
  useEffect(() => {
    const unsubMsg = onMessage((msg) => {
      if (msg.roomId === roomId) {
        setMessages((prev) => [...prev, msg]);
      }
      setRooms((prev) =>
        prev
          .map((r) =>
            r.id === msg.roomId
              ? {
                  ...r,
                  lastMessage: {
                    text: msg.text || `📎 ${msg.mediaType}`,
                    senderName: msg.senderName,
                    timestamp: msg.createdAt,
                  },
                  updatedAt: msg.createdAt,
                }
              : r,
          )
          .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)),
      );
    });

    const unsubTyping = onTyping(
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

    return () => {
      unsubMsg();
      unsubTyping();
      unsubDeleted();
    };
  }, [roomId, user.uid]);

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, typingUsers]);

  const handleSend = async () => {
    const trimmed = text.trim();
    if (!trimmed && !uploadFile) return;
    if (!roomId) return;

    sendTyping(roomId, false);
    clearTimeout(typingTimerRef.current);

    let mediaUrl = null,
      mediaType = null;

    if (uploadFile) {
      setUploading(true);
      try {
        const fd = new FormData();
        fd.append("file", uploadFile);
        fd.append("roomId", roomId);
        const res = await authFetch(`${API}/api/upload`, {
          method: "POST",
          body: fd,
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        mediaUrl = data.url;
        mediaType = data.mediaType;
      } catch (err) {
        toast.error("Upload failed: " + err.message);
        setUploading(false);
        return;
      }
      setUploading(false);
      setUploadFile(null);
    }

    sendMessage({ roomId, text: trimmed || null, mediaUrl, mediaType });
    setText("");
    textareaRef.current?.focus();
  };

  const handleTextChange = (e) => {
    setText(e.target.value);
    if (!roomId) return;
    sendTyping(roomId, true);
    clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => sendTyping(roomId, false), 2000);
    // Auto-resize textarea
    const ta = e.target;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 120) + "px";
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (file) setUploadFile(file);
    e.target.value = "";
  };

  const searchUsers = async (q = searchQuery) => {
    const query = q.trim().replace(/^@/, "");
    if (!query) return;
    try {
      const res = await authFetch(
        `${API}/api/auth/search?q=${encodeURIComponent(query)}`,
      );
      const data = await res.json();
      setSearchResults(Array.isArray(data) ? data : []);
    } catch {
      toast.error("Search failed");
    }
  };

  const startDirectChat = async (targetUserId) => {
    try {
      const res = await authFetch(`${API}/api/rooms/direct`, {
        method: "POST",
        body: JSON.stringify({ targetUserId }),
      });
      const room = await res.json();
      setRooms((prev) =>
        prev.find((r) => r.id === room.id) ? prev : [room, ...prev],
      );
      setShowNewChat(false);
      setSearchQuery("");
      setSearchResults([]);
      navigate(`/chat/${room.id}`);
    } catch {
      toast.error("Could not start chat");
    }
  };

  const getRoomName = (room) => {
    if (!room) return "";
    if (room.type === "group") return room.name;
    const otherId = room.members?.find((id) => id !== user.uid);
    return room.memberInfo?.[otherId]?.displayName || "Unknown";
  };

  const getRoomAvatar = (room) => {
    if (!room) return null;
    if (room.type === "group") return null;
    const otherId = room.members?.find((id) => id !== user.uid);
    return room.memberInfo?.[otherId]?.photoURL || null;
  };

  const isRoomOnline = (room) => {
    if (!room || room.type === "group") return false;
    const otherId = room.members?.find((id) => id !== user.uid);
    return onlineUsers.includes(otherId);
  };

  const getInitials = (name = "") =>
    name
      .split(" ")
      .map((w) => w[0])
      .join("")
      .toUpperCase()
      .slice(0, 2) || "?";

  // Group messages by date for separators
  const groupedItems = [];
  let lastDate = null;
  messages.forEach((msg) => {
    const label = formatDate(msg.createdAt);
    if (label !== lastDate) {
      groupedItems.push({ type: "date", label, key: `date-${msg.id}` });
      lastDate = label;
    }
    groupedItems.push({ type: "message", msg, key: msg.id });
  });

  const isOwn = (msg) => msg.senderId === user.uid;

  const currentRoomName = currentRoom ? getRoomName(currentRoom) : "";
  const currentRoomOnline = currentRoom ? isRoomOnline(currentRoom) : false;

  const openSettings = (tab = "profile") => {
    setDisplayNameVal(user?.displayName || "");
    setCurrentPw("");
    setNewPw("");
    setConfirmPw("");
    setSettingsError("");
    setSettingsSuccess("");
    setSettingsTab(tab);
    setShowMenu(false);
    setShowSettings(true);
  };

  const saveDisplayName = async () => {
    if (!displayNameVal.trim()) {
      setSettingsError("Display name cannot be empty");
      return;
    }
    setSettingsSaving(true);
    setSettingsError("");
    setSettingsSuccess("");
    try {
      await updateDisplayName(displayNameVal.trim());
      setSettingsSuccess("Display name updated!");
    } catch (err) {
      setSettingsError(err.message);
    } finally {
      setSettingsSaving(false);
    }
  };

  const savePassword = async () => {
    if (!currentPw) {
      setSettingsError("Enter your current password");
      return;
    }
    if (newPw.length < 6) {
      setSettingsError("New password must be at least 6 characters");
      return;
    }
    if (newPw !== confirmPw) {
      setSettingsError("Passwords do not match");
      return;
    }
    setSettingsSaving(true);
    setSettingsError("");
    setSettingsSuccess("");
    try {
      await changePassword(currentPw, newPw);
      setSettingsSuccess("Password changed!");
      setCurrentPw("");
      setNewPw("");
      setConfirmPw("");
    } catch (err) {
      setSettingsError(
        err.message.includes("wrong-password")
          ? "Current password is incorrect"
          : err.message,
      );
    } finally {
      setSettingsSaving(false);
    }
  };

  return (
    <div className="chat-layout">
      {/* ════════════════════ SIDEBAR ════════════════════ */}
      <div className={`sidebar ${mobileSidebarOpen ? "" : "hidden-mobile"}`}>
        <div className="sidebar-header">
          <div className="sidebar-logo">
            💬 Chat<span className="dot">Flow</span>
          </div>
          <div className="sidebar-actions">
            <button
              className="icon-btn"
              title="New Chat"
              onClick={() => setShowNewChat(true)}
            >
              ✏️
            </button>
          </div>
        </div>

        <div className="search-bar">
          <span className="search-icon">🔍</span>
          <input type="text" placeholder="Search conversations…" />
        </div>

        <div className="rooms-list">
          {rooms.length === 0 && (
            <div
              style={{
                textAlign: "center",
                color: "var(--text-muted)",
                fontSize: 13,
                padding: "32px 16px",
              }}
            >
              No conversations yet.
              <br />
              Start one with ✏️
            </div>
          )}
          {rooms.map((room) => (
            <div
              key={room.id}
              className={`room-item ${room.id === roomId ? "active" : ""}`}
              onClick={() => navigate(`/chat/${room.id}`)}
            >
              <div className="avatar">
                {getRoomAvatar(room) ? (
                  <img
                    src={getRoomAvatar(room)}
                    alt=""
                    className="avatar-img"
                    style={{ width: 42, height: 42, borderRadius: "50%" }}
                  />
                ) : (
                  <div className="avatar-fallback">
                    {getInitials(getRoomName(room))}
                  </div>
                )}
                {isRoomOnline(room) && <span className="online-dot" />}
              </div>
              <div className="room-info">
                <div className="room-name">{getRoomName(room)}</div>
                <div className="room-last-msg">
                  {room.lastMessage?.text || "No messages yet"}
                </div>
              </div>
              {room.lastMessage?.timestamp && (
                <div className="room-meta">
                  <span className="room-time">
                    {format(new Date(room.lastMessage.timestamp), "h:mm a")}
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="sidebar-user">
          <div className="avatar">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt=""
                style={{ width: 36, height: 36, borderRadius: "50%" }}
              />
            ) : (
              <div
                className="avatar-fallback"
                style={{ width: 36, height: 36, fontSize: 13 }}
              >
                {getInitials(user.displayName || user.email)}
              </div>
            )}
            {isConnected && <span className="online-dot" />}
          </div>
          <div className="sidebar-user-info">
            <div className="sidebar-user-name">
              {user.displayName || user.email}
            </div>
            <div className="sidebar-user-status">
              {isConnected ? "Online" : "Connecting…"}
            </div>
          </div>
          <button
            id="gear-btn"
            className="icon-btn"
            title="Settings"
            onClick={() => setShowMenu((v) => !v)}
            style={{ flexShrink: 0 }}
          >
            ⚙️
          </button>
        </div>
      </div>

      {/* ════════════════════ CHAT AREA ════════════════════ */}
      {!roomId ? (
        <div className="no-chat-selected">
          <div className="no-chat-icon">💬</div>
          <h2>Welcome to ChatFlow</h2>
          <p>Select a conversation or start a new one</p>
          <button
            className="btn-primary"
            style={{ width: "auto", padding: "12px 28px", marginTop: 8 }}
            onClick={() => setShowNewChat(true)}
          >
            Start a Chat
          </button>
        </div>
      ) : (
        <div className="chat-area">
          {/* Header */}
          <div className="chat-header">
            <div className="chat-header-info">
              <button
                className="icon-btn"
                style={{ display: "none" }}
                id="back-btn"
                onClick={() => {
                  setMobileSidebarOpen(true);
                  navigate("/");
                }}
              >
                ←
              </button>
              {currentRoom && (
                <>
                  <div className="avatar" style={{ marginRight: 4 }}>
                    {getRoomAvatar(currentRoom) ? (
                      <img
                        src={getRoomAvatar(currentRoom)}
                        alt=""
                        style={{ width: 38, height: 38, borderRadius: "50%" }}
                      />
                    ) : (
                      <div
                        className="avatar-fallback"
                        style={{ width: 38, height: 38, fontSize: 14 }}
                      >
                        {getInitials(currentRoomName)}
                      </div>
                    )}
                    {currentRoomOnline && <span className="online-dot" />}
                  </div>
                  <div>
                    <div className="chat-header-name">{currentRoomName}</div>
                    <div
                      className={`chat-header-status ${currentRoomOnline ? "online" : ""}`}
                    >
                      {currentRoomOnline ? "● Online" : "Offline"}
                    </div>
                  </div>
                </>
              )}
            </div>
            <div className="sidebar-actions">
              <button
                className="icon-btn"
                title="Back"
                onClick={() => {
                  setMobileSidebarOpen(true);
                  navigate("/");
                }}
              >
                ☰
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="chat-messages">
            {messages.length === 0 && (
              <div className="empty-chat">
                <div className="empty-chat-icon">👋</div>
                <p>Say hello to {currentRoomName}!</p>
              </div>
            )}

            {groupedItems.map((item) => {
              if (item.type === "date") {
                return (
                  <div key={item.key} className="date-sep">
                    {item.label}
                  </div>
                );
              }

              const { msg } = item;
              const own = isOwn(msg);

              return (
                <div key={item.key} className={`msg-row ${own ? "own" : ""}`}>
                  {!own && (
                    <div className="msg-avatar">
                      {msg.senderPhoto ? (
                        <img
                          src={msg.senderPhoto}
                          alt=""
                          style={{ width: 28, height: 28, borderRadius: "50%" }}
                        />
                      ) : (
                        <div
                          className="avatar-fallback"
                          style={{ width: 28, height: 28, fontSize: 11 }}
                        >
                          {getInitials(msg.senderName)}
                        </div>
                      )}
                    </div>
                  )}

                  <div>
                    {!own && currentRoom?.type === "group" && (
                      <div className="msg-sender">{msg.senderName}</div>
                    )}

                    <div
                      className={`msg-bubble ${own ? "own" : "other"} ${msg.deleted ? "deleted" : ""}`}
                    >
                      {msg.deleted ? (
                        <span>🚫 Message deleted</span>
                      ) : (
                        <>
                          {/* Media */}
                          {msg.mediaUrl && msg.mediaType === "image" && (
                            <div
                              className="msg-media"
                              onClick={() =>
                                window.open(msg.mediaUrl, "_blank")
                              }
                            >
                              <img
                                src={msg.mediaUrl}
                                alt="shared"
                                loading="lazy"
                              />
                            </div>
                          )}
                          {msg.mediaUrl && msg.mediaType === "video" && (
                            <div className="msg-media">
                              <video
                                src={msg.mediaUrl}
                                controls
                                style={{ width: "100%", borderRadius: 12 }}
                              />
                            </div>
                          )}
                          {msg.mediaUrl && msg.mediaType === "file" && (
                            <a
                              className="msg-file"
                              href={msg.mediaUrl}
                              target="_blank"
                              rel="noreferrer"
                            >
                              <span className="msg-file-icon">📎</span>
                              <div className="msg-file-info">
                                <div className="msg-file-name">
                                  Download file
                                </div>
                                <div className="msg-file-size">Tap to open</div>
                              </div>
                            </a>
                          )}

                          {/* Text */}
                          {msg.text && (
                            <span style={{ whiteSpace: "pre-wrap" }}>
                              {msg.text}
                            </span>
                          )}

                          <div className="msg-time">
                            {formatTime(msg.createdAt)}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Typing indicator */}
            {typingUsers.length > 0 && (
              <div className="typing-indicator">
                <div className="typing-dots">
                  <span />
                  <span />
                  <span />
                </div>
                <span>
                  {typingUsers.join(", ")}{" "}
                  {typingUsers.length === 1 ? "is" : "are"} typing…
                </span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Upload preview */}
          {uploadFile && (
            <div className="upload-preview">
              {uploadFile.type.startsWith("image/") ? (
                <img src={URL.createObjectURL(uploadFile)} alt="preview" />
              ) : (
                <span style={{ fontSize: 28 }}>📎</span>
              )}
              <span className="upload-preview-name">{uploadFile.name}</span>
              <button className="icon-btn" onClick={() => setUploadFile(null)}>
                ✕
              </button>
            </div>
          )}

          {/* Input */}
          <div className="chat-input-area">
            <div className="chat-input-row">
              <button
                className="icon-btn"
                title="Attach file"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
              >
                📎
              </button>
              <input
                ref={fileInputRef}
                type="file"
                style={{ display: "none" }}
                accept="image/*,video/*,.pdf,.txt,.doc,.docx"
                onChange={handleFileSelect}
              />
              <textarea
                ref={textareaRef}
                rows={1}
                placeholder={`Message ${currentRoomName || ""}…`}
                value={text}
                onChange={handleTextChange}
                onKeyDown={handleKeyDown}
              />
              <div className="input-actions">
                <button
                  className="send-btn"
                  onClick={handleSend}
                  disabled={uploading || (!text.trim() && !uploadFile)}
                  title="Send"
                >
                  {uploading ? "⏳" : "➤"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ════════════════════ NEW CHAT MODAL ════════════════════ */}
      {showNewChat && (
        <div
          className="modal-overlay"
          onClick={(e) => e.target === e.currentTarget && setShowNewChat(false)}
        >
          <div className="modal">
            <h2>✏️ New Conversation</h2>

            <div className="field-group">
              <label className="field-label">
                Search by email or @username
              </label>
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  className="input"
                  type="text"
                  placeholder="user@example.com or @username"
                  value={searchQuery}
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && searchUsers()}
                  style={{ flex: 1 }}
                />
                <button
                  className="btn-primary"
                  style={{
                    width: "auto",
                    padding: "10px 18px",
                    margin: 0,
                    flexShrink: 0,
                  }}
                  onClick={() => searchUsers()}
                >
                  Search
                </button>
              </div>
              <p className="field-hint">
                Enter a full email address or @username to find someone
              </p>
            </div>

            {searchResults.length > 0 && (
              <div
                style={{
                  marginTop: 12,
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                }}
              >
                {searchResults.map((u) => (
                  <div
                    key={u.uid}
                    className="room-item"
                    style={{
                      background: "var(--bg-hover)",
                      borderRadius: "var(--radius-md)",
                      cursor: "pointer",
                    }}
                    onClick={() => startDirectChat(u.uid)}
                  >
                    <div
                      className="avatar-fallback"
                      style={{
                        width: 38,
                        height: 38,
                        fontSize: 13,
                        flexShrink: 0,
                      }}
                    >
                      {getInitials(u.displayName)}
                    </div>
                    <div className="room-info">
                      <div className="room-name">
                        {u.displayName}
                        {u.username && (
                          <span
                            style={{
                              color: "var(--accent)",
                              fontWeight: 400,
                              fontSize: 12,
                              marginLeft: 6,
                            }}
                          >
                            @{u.username}
                          </span>
                        )}
                      </div>
                      <div className="room-last-msg">{u.email}</div>
                    </div>
                    <span
                      style={{
                        color: "var(--accent)",
                        fontSize: 13,
                        flexShrink: 0,
                      }}
                    >
                      Chat →
                    </span>
                  </div>
                ))}
              </div>
            )}

            {searchResults.length === 0 && searchQuery.trim() && (
              <p
                style={{
                  color: "var(--text-muted)",
                  fontSize: 13,
                  marginTop: 12,
                }}
              >
                No users found. Try a full email address or exact @username.
              </p>
            )}

            <div className="modal-actions" style={{ marginTop: 16 }}>
              <button
                className="btn-secondary"
                onClick={() => {
                  setShowNewChat(false);
                  setSearchQuery("");
                  setSearchResults([]);
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Menu Bottom Sheet ──────────────────────────────────────── */}
      {showMenu && (
        <>
          <div className="sheet-backdrop" onClick={() => setShowMenu(false)} />
          <div className="sheet-popover">
            <div className="sheet-handle" />
            <div className="sheet-user-row">
              <div className="avatar" style={{ flexShrink: 0 }}>
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt=""
                    style={{ width: 40, height: 40, borderRadius: "50%" }}
                  />
                ) : (
                  <div
                    className="avatar-fallback"
                    style={{ width: 40, height: 40, fontSize: 14 }}
                  >
                    {getInitials(user.displayName || user.email)}
                  </div>
                )}
              </div>
              <div>
                <div
                  style={{
                    fontWeight: 700,
                    fontSize: 14,
                    color: "var(--text-primary)",
                  }}
                >
                  {user.displayName || user.email}
                </div>
                {user.username && (
                  <div style={{ fontSize: 12, color: "var(--accent)" }}>
                    @{user.username}
                  </div>
                )}
                <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                  {user.email}
                </div>
              </div>
            </div>
            <button
              className="sheet-item"
              onClick={() => openSettings("profile")}
            >
              <span className="sheet-item-icon">👤</span>
              <div>
                <div className="sheet-item-label">Edit Profile</div>
                <div className="sheet-item-sub">Update your display name</div>
              </div>
            </button>
            <button
              className="sheet-item"
              onClick={() => openSettings("password")}
            >
              <span className="sheet-item-icon">🔒</span>
              <div>
                <div className="sheet-item-label">Change Password</div>
                <div className="sheet-item-sub">Update your password</div>
              </div>
            </button>
            <div className="sheet-divider" />
            <button className="sheet-item sheet-item-danger" onClick={logout}>
              <span className="sheet-item-icon">🚪</span>
              <div>
                <div className="sheet-item-label">Sign Out</div>
                <div className="sheet-item-sub">Log out of your account</div>
              </div>
            </button>
          </div>
        </>
      )}

      {/* ── Settings Modal (centered, standard size) ─────────────── */}
      {showSettings && (
        <div
          className="settings-overlay"
          onClick={(e) =>
            e.target === e.currentTarget && setShowSettings(false)
          }
        >
          <div className="settings-modal">
            <h2>⚙️ Settings</h2>

            <div className="settings-tabs">
              {["profile", "password"].map((t) => (
                <button
                  key={t}
                  className={`settings-tab ${settingsTab === t ? "active" : ""}`}
                  onClick={() => {
                    setSettingsTab(t);
                    setSettingsError("");
                    setSettingsSuccess("");
                  }}
                >
                  {t === "profile" ? "👤 Profile" : "🔒 Password"}
                </button>
              ))}
            </div>

            {settingsTab === "profile" && (
              <>
                <div className="field-group">
                  <label className="field-label">
                    USERNAME{" "}
                    <span style={{ color: "var(--accent)", fontSize: 10 }}>
                      LOCKED
                    </span>
                  </label>
                  <input
                    className="input"
                    value={`@${user.username || ""}`}
                    readOnly
                    style={{ opacity: 0.45, cursor: "not-allowed" }}
                  />
                  <p className="field-hint">Cannot be changed after sign up</p>
                </div>
                <div className="field-group">
                  <label className="field-label">
                    EMAIL{" "}
                    <span style={{ color: "var(--accent)", fontSize: 10 }}>
                      LOCKED
                    </span>
                  </label>
                  <input
                    className="input"
                    value={user.email || ""}
                    readOnly
                    style={{ opacity: 0.45, cursor: "not-allowed" }}
                  />
                  <p className="field-hint">Cannot be changed after sign up</p>
                </div>
                <div className="field-group">
                  <label className="field-label">DISPLAY NAME</label>
                  <input
                    className="input"
                    type="text"
                    value={displayNameVal}
                    onChange={(e) => setDisplayNameVal(e.target.value)}
                    placeholder="Your name"
                    autoComplete="off"
                  />
                </div>
                {settingsError && (
                  <p className="field-error">⚠️ {settingsError}</p>
                )}
                {settingsSuccess && (
                  <p
                    style={{ color: "#4ade80", fontSize: 13, marginBottom: 8 }}
                  >
                    ✓ {settingsSuccess}
                  </p>
                )}
                <div className="modal-actions">
                  <button
                    className="btn-secondary"
                    onClick={() => setShowSettings(false)}
                  >
                    Cancel
                  </button>
                  <button
                    className="btn-primary"
                    onClick={saveDisplayName}
                    disabled={settingsSaving}
                    style={{ opacity: settingsSaving ? 0.6 : 1 }}
                  >
                    {settingsSaving ? "Saving…" : "Save Changes"}
                  </button>
                </div>
              </>
            )}

            {settingsTab === "password" && (
              <>
                {[
                  ["CURRENT PASSWORD", currentPw, setCurrentPw],
                  ["NEW PASSWORD", newPw, setNewPw],
                  ["CONFIRM NEW PASSWORD", confirmPw, setConfirmPw],
                ].map(([label, val, setter]) => (
                  <div className="field-group" key={label}>
                    <label className="field-label">{label}</label>
                    <input
                      className="input"
                      type="password"
                      placeholder="••••••••"
                      value={val}
                      onChange={(e) => setter(e.target.value)}
                    />
                  </div>
                ))}
                <p className="field-hint">Minimum 6 characters</p>
                {settingsError && (
                  <p className="field-error">⚠️ {settingsError}</p>
                )}
                {settingsSuccess && (
                  <p
                    style={{ color: "#4ade80", fontSize: 13, marginBottom: 8 }}
                  >
                    ✓ {settingsSuccess}
                  </p>
                )}
                <div className="modal-actions">
                  <button
                    className="btn-secondary"
                    onClick={() => setShowSettings(false)}
                  >
                    Cancel
                  </button>
                  <button
                    className="btn-primary"
                    onClick={savePassword}
                    disabled={settingsSaving}
                    style={{ opacity: settingsSaving ? 0.6 : 1 }}
                  >
                    {settingsSaving ? "Changing…" : "Change Password"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
