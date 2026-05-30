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
  const { user, getToken, logout } = useAuth();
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
    onChatCleared,
    onRoomDeleted,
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
  const [searchEmail, setSearchEmail] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(!roomId);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState(null);
  const [showProfile, setShowProfile] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const menuPosRef = useRef({ bottom: 60, left: 8 });
  const menuBtnRef = useRef(null);
  const [settingsForm, setSettingsForm] = useState({
    username: "",
    displayName: "",
  });
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsError, setSettingsError] = useState(""); // { type: 'clear'|'delete', label, fn }
  const [emojiSearch, setEmojiSearch] = useState("");
  const [emojiTab, setEmojiTab] = useState(0);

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

    const unsubCleared = onChatCleared(({ roomId: rid }) => {
      if (rid !== roomId) return;
      // Instantly wipe messages and reset room preview
      setMessages([]);
      setRooms((prev) =>
        prev.map((r) => (r.id === rid ? { ...r, lastMessage: null } : r)),
      );
    });

    const unsubRoomDeleted = onRoomDeleted(({ roomId: rid }) => {
      if (rid !== roomId) return;
      // Instantly remove room from sidebar and navigate away
      setRooms((prev) => prev.filter((r) => r.id !== rid));
      setCurrentRoom(null);
      navigate("/");
    });

    return () => {
      unsubMsg();
      unsubTyping();
      unsubDeleted();
      unsubCleared();
      unsubRoomDeleted();
    };
  }, [roomId, user.uid]);

  // Close emoji picker on outside click
  useEffect(() => {
    if (!showEmojiPicker) return;
    const handler = (e) => {
      if (!e.target.closest(".emoji-picker-wrap")) setShowEmojiPicker(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [showEmojiPicker]);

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

  const insertEmoji = (emoji) => {
    const ta = textareaRef.current;
    if (!ta) return;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const newText = text.slice(0, start) + emoji + text.slice(end);
    setText(newText);
    // Restore cursor after emoji
    setTimeout(() => {
      ta.focus();
      const pos = start + emoji.length;
      ta.setSelectionRange(pos, pos);
    }, 0);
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

  const searchUsers = async () => {
    if (!searchEmail.trim()) return;
    try {
      const res = await authFetch(
        `${API}/api/auth/search?q=${encodeURIComponent(searchEmail)}`,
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
      setSearchEmail("");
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
    const info = room.memberInfo?.[otherId];
    if (!info) return "Unknown";
    // Show @username if available, otherwise fall back to displayName
    return info.username ? `@${info.username}` : info.displayName || "Unknown";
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

  // Detect if message is emoji-only (for large emoji rendering)
  const isEmojiOnly = (text) => {
    if (!text) return false;
    const stripped = text.replace(/\s/g, "");
    // Match emoji sequences (handles ZWJ sequences, skin tones, flags etc)
    const emojiRegex =
      /^(\p{Emoji_Presentation}|\p{Extended_Pictographic})(\u200d(\p{Emoji_Presentation}|\p{Extended_Pictographic}))*[\ufe0e\ufe0f]?$/u;
    // Allow up to 3 emoji
    const segments = [...new Intl.Segmenter().segment(stripped)].map(
      (s) => s.segment,
    );
    return (
      segments.length <= 3 &&
      segments.every((s) =>
        /\p{Emoji_Presentation}|\p{Extended_Pictographic}/u.test(s),
      )
    );
  };

  // Extract media, links and docs from all messages
  const getMediaItems = () =>
    messages.filter((m) => m.mediaUrl && m.mediaType === "image");
  const getVideoItems = () =>
    messages.filter((m) => m.mediaUrl && m.mediaType === "video");
  const getDocItems = () =>
    messages.filter((m) => m.mediaUrl && m.mediaType === "file");
  const getLinkItems = () => {
    const urlRegex = /https?:\/\/[^\s]+/g;
    const links = [];
    messages.forEach((m) => {
      if (m.text) {
        const found = m.text.match(urlRegex);
        if (found) links.push(...found);
      }
    });
    return [...new Set(links)];
  };

  // Clear chat handler
  const handleClearChat = () => {
    setConfirmAction({
      type: "clear",
      label: "Clear Chat",
      description:
        "All messages will be permanently deleted. The conversation will remain.",
      btnLabel: "Clear All Messages",
      fn: async () => {
        await authFetch(`${API}/api/messages/${roomId}/clear`, {
          method: "DELETE",
        });
        // State is updated via socket event chat:cleared — no manual update needed
        setConfirmAction(null);
        setShowProfile(false);
      },
    });
  };

  // Delete room handler
  const handleDeleteRoom = () => {
    setConfirmAction({
      type: "delete",
      label: "Delete Chat",
      description:
        "The entire conversation and all messages will be permanently deleted and cannot be recovered.",
      btnLabel: "Delete Conversation",
      fn: async () => {
        await authFetch(`${API}/api/messages/${roomId}/room`, {
          method: "DELETE",
        });
        // State is updated via socket event room:deleted — no manual update needed
        setConfirmAction(null);
        setShowProfile(false);
      },
    });
  };

  const openSettings = () => {
    setSettingsForm({
      username: user.username || "",
      displayName: user.displayName || "",
    });
    setSettingsError("");
    setShowSettings(true);
  };

  const saveSettings = async () => {
    const uname = settingsForm.username.trim().toLowerCase().replace(/^@/, "");
    const dname = settingsForm.displayName.trim();
    if (!uname) {
      setSettingsError("Username cannot be empty.");
      return;
    }
    if (uname.length < 3) {
      setSettingsError("Username must be at least 3 characters.");
      return;
    }
    if (!/^[a-z0-9_]+$/.test(uname)) {
      setSettingsError(
        "Username can only contain letters, numbers, and underscores.",
      );
      return;
    }
    setSettingsSaving(true);
    setSettingsError("");
    try {
      const res = await authFetch(`${API}/api/auth/update-profile`, {
        method: "PATCH",
        body: JSON.stringify({ username: uname, displayName: dname }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save");
      // Reload page so AuthContext picks up new profile
      window.location.reload();
    } catch (err) {
      setSettingsError(err.message);
    } finally {
      setSettingsSaving(false);
    }
  };

  // Emoji picker data
  const EMOJI_CATEGORIES = [
    {
      icon: "😀",
      label: "Smileys",
      emojis: [
        "😀",
        "😃",
        "😄",
        "😁",
        "😆",
        "😅",
        "🤣",
        "😂",
        "🙂",
        "🙃",
        "😉",
        "😊",
        "😇",
        "🥰",
        "😍",
        "🤩",
        "😘",
        "😗",
        "😚",
        "😙",
        "🥲",
        "😋",
        "😛",
        "😜",
        "🤪",
        "😝",
        "🤑",
        "🤗",
        "🤭",
        "🤫",
        "🤔",
        "🤐",
        "🤨",
        "😐",
        "😑",
        "😶",
        "😏",
        "😒",
        "🙄",
        "😬",
        "🤥",
        "😌",
        "😔",
        "😪",
        "🤤",
        "😴",
        "😷",
        "🤒",
        "🤕",
        "🤢",
        "🤮",
        "🤧",
        "🥵",
        "🥶",
        "🥴",
        "😵",
        "💫",
        "🤯",
        "🤠",
        "🥳",
        "🥸",
        "😎",
        "🤓",
        "🧐",
        "😕",
        "😟",
        "🙁",
        "☹️",
        "😮",
        "😯",
        "😲",
        "😳",
        "🥺",
        "😦",
        "😧",
        "😨",
        "😰",
        "😥",
        "😢",
        "😭",
        "😱",
        "😖",
        "😣",
        "😞",
        "😓",
        "😩",
        "😫",
        "🥱",
        "😤",
        "😡",
        "😠",
        "🤬",
        "😈",
        "👿",
        "💀",
        "☠️",
        "💩",
        "🤡",
        "👹",
        "👺",
        "👻",
        "👽",
        "👾",
        "🤖",
      ],
    },
    {
      icon: "👋",
      label: "People",
      emojis: [
        "👋",
        "🤚",
        "🖐",
        "✋",
        "🖖",
        "👌",
        "🤌",
        "🤏",
        "✌️",
        "🤞",
        "🤟",
        "🤘",
        "🤙",
        "👈",
        "👉",
        "👆",
        "🖕",
        "👇",
        "☝️",
        "👍",
        "👎",
        "✊",
        "👊",
        "🤛",
        "🤜",
        "👏",
        "🙌",
        "👐",
        "🤲",
        "🤝",
        "🙏",
        "✍️",
        "💅",
        "🤳",
        "💪",
        "🦾",
        "🦿",
        "🦵",
        "🦶",
        "👂",
        "🦻",
        "👃",
        "🫀",
        "🫁",
        "🧠",
        "🦷",
        "🦴",
        "👀",
        "👁",
        "👅",
        "👄",
        "💋",
        "🫦",
        "👶",
        "🧒",
        "👦",
        "👧",
        "🧑",
        "👱",
        "👨",
        "🧔",
        "👩",
        "🧓",
        "👴",
        "👵",
        "🙍",
        "🙎",
        "🙅",
        "🙆",
        "💁",
        "🙋",
        "🧏",
        "🙇",
        "🤦",
        "🤷",
      ],
    },
    {
      icon: "🐶",
      label: "Animals",
      emojis: [
        "🐶",
        "🐱",
        "🐭",
        "🐹",
        "🐰",
        "🦊",
        "🐻",
        "🐼",
        "🐻‍❄️",
        "🐨",
        "🐯",
        "🦁",
        "🐮",
        "🐷",
        "🐸",
        "🐵",
        "🙈",
        "🙉",
        "🙊",
        "🐔",
        "🐧",
        "🐦",
        "🐤",
        "🦆",
        "🦅",
        "🦉",
        "🦇",
        "🐺",
        "🐗",
        "🐴",
        "🦄",
        "🐝",
        "🪱",
        "🐛",
        "🦋",
        "🐌",
        "🐞",
        "🐜",
        "🪲",
        "🦟",
        "🦗",
        "🕷",
        "🦂",
        "🐢",
        "🦎",
        "🐍",
        "🐲",
        "🦕",
        "🦖",
        "🦎",
        "🐳",
        "🐋",
        "🦈",
        "🐬",
        "🦭",
        "🐟",
        "🐠",
        "🐡",
        "🦐",
        "🦑",
        "🐙",
        "🦞",
        "🦀",
        "🐚",
        "🐌",
        "🦔",
        "🦦",
        "🦥",
        "🦨",
        "🦡",
      ],
    },
    {
      icon: "🍕",
      label: "Food",
      emojis: [
        "🍕",
        "🍔",
        "🍟",
        "🌭",
        "🍿",
        "🧂",
        "🥓",
        "🥚",
        "🍳",
        "🧇",
        "🥞",
        "🧈",
        "🍞",
        "🥐",
        "🥖",
        "🫓",
        "🥨",
        "🥯",
        "🧀",
        "🥗",
        "🥙",
        "🥪",
        "🌮",
        "🌯",
        "🫔",
        "🥫",
        "🍝",
        "🍜",
        "🍲",
        "🍛",
        "🍣",
        "🍱",
        "🥟",
        "🦪",
        "🍤",
        "🍙",
        "🍚",
        "🍘",
        "🍥",
        "🥮",
        "🍢",
        "🧆",
        "🥚",
        "🍮",
        "🍭",
        "🍬",
        "🍫",
        "🍿",
        "🍩",
        "🍪",
        "🎂",
        "🍰",
        "🧁",
        "🥧",
        "🍦",
        "🍧",
        "🍨",
        "🍡",
        "🧃",
        "🥤",
        "🧋",
        "☕",
        "🍵",
        "🫖",
        "🍶",
        "🍺",
        "🍻",
        "🥂",
        "🍷",
        "🥃",
        "🍸",
        "🍹",
        "🧉",
      ],
    },
    {
      icon: "⚽",
      label: "Activity",
      emojis: [
        "⚽",
        "🏀",
        "🏈",
        "⚾",
        "🥎",
        "🏐",
        "🏉",
        "🥏",
        "🎾",
        "🪃",
        "🏸",
        "🏒",
        "🏑",
        "🥍",
        "🏓",
        "🏏",
        "🪁",
        "🥅",
        "⛳",
        "🎣",
        "🤿",
        "🎽",
        "🎿",
        "🛷",
        "🥌",
        "🎯",
        "🪀",
        "🪆",
        "🎱",
        "🔮",
        "🪄",
        "🎮",
        "🕹",
        "🎲",
        "🎰",
        "🎳",
        "🧩",
        "🪅",
        "🪩",
        "🎭",
        "🎨",
        "🖼",
        "🎪",
        "🤹",
        "🎬",
        "🎤",
        "🎧",
        "🎼",
        "🎵",
        "🎶",
        "🥇",
        "🥈",
        "🥉",
        "🏆",
        "🏅",
        "🎖",
        "🎗",
        "🎫",
        "🎟",
        "🎠",
      ],
    },
    {
      icon: "✈️",
      label: "Travel",
      emojis: [
        "🚗",
        "🚕",
        "🚙",
        "🚌",
        "🚎",
        "🏎",
        "🚓",
        "🚑",
        "🚒",
        "🚐",
        "🛻",
        "🚚",
        "🚛",
        "🚜",
        "🦯",
        "🦽",
        "🦼",
        "🛴",
        "🚲",
        "🛵",
        "🏍",
        "🛺",
        "🚨",
        "🚔",
        "🚍",
        "🚘",
        "🚖",
        "🚡",
        "🚠",
        "🚟",
        "🚃",
        "🚋",
        "🚞",
        "🚝",
        "🚄",
        "🚅",
        "🚈",
        "🚂",
        "🚆",
        "🚇",
        "🚊",
        "🚉",
        "✈️",
        "🛫",
        "🛬",
        "🛩",
        "💺",
        "🛰",
        "🚀",
        "🛸",
        "🚁",
        "🛶",
        "⛵",
        "🚤",
        "🛥",
        "🛳",
        "⛴",
        "🚢",
        "⚓",
        "🪝",
        "⛽",
        "🚧",
        "🚦",
        "🚥",
        "🛑",
        "🚏",
        "🗺",
        "🗿",
        "🗽",
        "🗼",
        "🏰",
        "🏯",
        "🏟",
        "🎡",
        "🎢",
        "🎠",
        "⛲",
        "⛺",
        "🌁",
        "🌃",
        "🌄",
        "🌅",
        "🌆",
        "🌇",
        "🌉",
        "🎑",
        "🏞",
        "🌌",
        "🌠",
        "🎇",
        "🎆",
      ],
    },
    {
      icon: "💡",
      label: "Objects",
      emojis: [
        "⌚",
        "📱",
        "📲",
        "💻",
        "⌨️",
        "🖥",
        "🖨",
        "🖱",
        "🖲",
        "🕹",
        "🗜",
        "💽",
        "💾",
        "💿",
        "📀",
        "📼",
        "📷",
        "📸",
        "📹",
        "🎥",
        "📽",
        "🎞",
        "📞",
        "☎️",
        "📟",
        "📠",
        "📺",
        "📻",
        "🧭",
        "⏱",
        "⏰",
        "🕰",
        "⏳",
        "📡",
        "🔋",
        "🔌",
        "💡",
        "🔦",
        "🕯",
        "🪔",
        "🧱",
        "💰",
        "💴",
        "💵",
        "💶",
        "💷",
        "💸",
        "💳",
        "🧾",
        "💹",
        "✉️",
        "📧",
        "📨",
        "📩",
        "📤",
        "📥",
        "📦",
        "📫",
        "📪",
        "📬",
        "📭",
        "📮",
        "🗳",
        "✏️",
        "✒️",
        "🖊",
        "🖋",
        "📝",
        "📁",
        "📂",
        "🗂",
        "📅",
        "📆",
        "🗒",
        "🗓",
        "📇",
        "📈",
        "📉",
        "📊",
        "📋",
        "📌",
        "📍",
        "🗺",
        "📎",
        "🖇",
        "📏",
        "📐",
        "✂️",
        "🗃",
        "🗄",
        "🗑",
        "🔒",
        "🔓",
        "🔏",
        "🔐",
        "🔑",
        "🗝",
        "🔨",
        "🪓",
        "⛏",
        "⚒",
        "🛠",
        "🗡",
        "⚔️",
        "🔫",
        "🪃",
        "🛡",
        "🪚",
        "🔧",
        "🪛",
        "🔩",
        "⚙️",
        "🗜",
        "⚖️",
        "🦯",
        "🔗",
        "⛓",
        "🪝",
        "🧲",
        "🪜",
      ],
    },
    {
      icon: "❤️",
      label: "Symbols",
      emojis: [
        "❤️",
        "🧡",
        "💛",
        "💚",
        "💙",
        "💜",
        "🖤",
        "🤍",
        "🤎",
        "💔",
        "❤️‍🔥",
        "❤️‍🩹",
        "❣️",
        "💕",
        "💞",
        "💓",
        "💗",
        "💖",
        "💘",
        "💝",
        "💟",
        "☮️",
        "✝️",
        "☪️",
        "🕉",
        "☸️",
        "✡️",
        "🔯",
        "🕎",
        "☯️",
        "☦️",
        "🛐",
        "⛎",
        "♈",
        "♉",
        "♊",
        "♋",
        "♌",
        "♍",
        "♎",
        "♏",
        "♐",
        "♑",
        "♒",
        "♓",
        "🆔",
        "⚛️",
        "🉑",
        "☢️",
        "☣️",
        "📴",
        "📳",
        "🈶",
        "🈚",
        "🈸",
        "🈺",
        "🈷️",
        "✴️",
        "🆚",
        "💮",
        "🉐",
        "㊙️",
        "㊗️",
        "🈴",
        "🈵",
        "🈹",
        "🈲",
        "🅰️",
        "🅱️",
        "🆎",
        "🆑",
        "🅾️",
        "🆘",
        "❌",
        "⭕",
        "🛑",
        "⛔",
        "📛",
        "🚫",
        "💯",
        "💢",
        "♨️",
        "🚷",
        "🚯",
        "🚳",
        "🚱",
        "🔞",
        "📵",
        "🚭",
        "❗",
        "❕",
        "❓",
        "❔",
        "‼️",
        "⁉️",
        "🔅",
        "🔆",
        "〽️",
        "⚠️",
        "🚸",
        "🔱",
        "⚜️",
        "🔰",
        "♻️",
        "✅",
        "🈯",
        "💹",
        "❇️",
        "✳️",
        "❎",
        "🌐",
        "💠",
        "Ⓜ️",
        "🌀",
        "💤",
        "🏧",
        "🚾",
        "♿",
        "🅿️",
        "🛗",
        "🈳",
        "🈹",
        "🚹",
        "🚺",
        "🚼",
        "⚧",
        "🚻",
        "🚮",
        "🎦",
        "📶",
        "🈁",
        "🔣",
        "ℹ️",
        "🔤",
        "🔡",
        "🔠",
        "🆖",
        "🆗",
        "🆙",
        "🆒",
        "🆕",
        "🆓",
        "0️⃣",
        "1️⃣",
        "2️⃣",
        "3️⃣",
        "4️⃣",
        "5️⃣",
        "6️⃣",
        "7️⃣",
        "8️⃣",
        "9️⃣",
        "🔟",
        "🔢",
        "#️⃣",
        "*️⃣",
        "▶️",
        "⏸",
        "⏹",
        "⏺",
        "⏭",
        "⏮",
        "⏩",
        "⏪",
        "⏫",
        "⏬",
        "◀️",
        "🔼",
        "🔽",
        "➡️",
        "⬅️",
        "⬆️",
        "⬇️",
        "↗️",
        "↘️",
        "↙️",
        "↖️",
        "↕️",
        "↔️",
        "↪️",
        "↩️",
        "⤴️",
        "⤵️",
        "🔀",
        "🔁",
        "🔂",
        "🔄",
        "🔃",
        "🎵",
        "🎶",
        "➕",
        "➖",
        "➗",
        "✖️",
        "💲",
        "💱",
        "™️",
        "©️",
        "®️",
        "〰️",
        "➰",
        "➿",
        "🔚",
        "🔛",
        "🔜",
        "🔝",
        "🔙",
        "▪️",
        "▫️",
        "◾",
        "◽",
        "◼️",
        "◻️",
        "⬛",
        "⬜",
        "🟥",
        "🟧",
        "🟨",
        "🟩",
        "🟦",
        "🟪",
        "🟫",
        "⚫",
        "⚪",
        "🔴",
        "🟠",
        "🟡",
        "🟢",
        "🔵",
        "🟣",
        "🟤",
        "🔶",
        "🔷",
        "🔸",
        "🔹",
        "🔺",
        "🔻",
        "💠",
        "🔘",
        "🔳",
        "🔲",
      ],
    },
  ];

  const currentRoomName = currentRoom ? getRoomName(currentRoom) : "";
  const currentRoomOnline = currentRoom ? isRoomOnline(currentRoom) : false;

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
            {user.username && (
              <div
                style={{
                  fontSize: 11,
                  color: "var(--text-muted)",
                  marginTop: 1,
                }}
              >
                @{user.username}
              </div>
            )}
            <div className="sidebar-user-status">
              {isConnected ? "Online" : "Connecting…"}
            </div>
          </div>
          <div style={{ position: "relative", flexShrink: 0 }}>
            <button
              className="icon-btn"
              title="Menu"
              onClick={(e) => {
                // Read position synchronously before any setState
                const rect = e.currentTarget.getBoundingClientRect();
                menuPosRef.current = {
                  bottom: window.innerHeight - rect.top + 8,
                  left: rect.left,
                };
                setShowUserMenu((v) => !v);
              }}
            >
              ⚙️
            </button>
          </div>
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
            <div
              className="chat-header-info"
              style={{ cursor: "pointer" }}
              onClick={() => currentRoom && setShowProfile(true)}
              title="View profile"
            >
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
                      className={`msg-bubble ${own ? "own" : "other"} ${msg.deleted ? "deleted" : ""} ${msg.text && isEmojiOnly(msg.text) ? "emoji-only" : ""}`}
                    >
                      {msg.deleted ? (
                        <span>🚫 Message deleted</span>
                      ) : (
                        <>
                          {/* Media */}
                          {msg.mediaUrl && msg.mediaType === "image" && (
                            <div
                              className="msg-media"
                              onClick={() => setLightboxUrl(msg.mediaUrl)}
                              style={{ cursor: "zoom-in" }}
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
                          {msg.text && <span>{msg.text}</span>}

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
          {/* ── Contact Profile Panel ──────────────────────────────────── */}
          {showProfile &&
            currentRoom &&
            (() => {
              const otherId =
                currentRoom.type !== "group"
                  ? currentRoom.members?.find((id) => id !== user.uid)
                  : null;
              const info = otherId ? currentRoom.memberInfo?.[otherId] : null;
              const name = getRoomName(currentRoom);
              const avatar = getRoomAvatar(currentRoom);
              const isOnline = currentRoomOnline;
              const images = getMediaItems();
              const videos = getVideoItems();
              const docs = getDocItems();
              const links = getLinkItems();

              return (
                <div
                  className="profile-panel-overlay"
                  onClick={(e) =>
                    e.target === e.currentTarget && setShowProfile(false)
                  }
                >
                  <div className="profile-panel">
                    {/* Header */}
                    <div className="profile-panel-header">
                      <h3>Contact Info</h3>
                      <button
                        className="icon-btn"
                        onClick={() => setShowProfile(false)}
                      >
                        ✕
                      </button>
                    </div>

                    {/* Avatar + name */}
                    <div className="profile-panel-hero">
                      <div
                        className="profile-panel-avatar"
                        onClick={() => avatar && setLightboxUrl(avatar)}
                        title={avatar ? "Click to enlarge" : ""}
                      >
                        {avatar ? (
                          <img src={avatar} alt={name} />
                        ) : (
                          <div className="avatar-fallback-lg">
                            {getInitials(name)}
                          </div>
                        )}
                      </div>
                      <div className="profile-panel-name">{name}</div>
                      <div
                        className={
                          isOnline
                            ? "profile-panel-online"
                            : "profile-panel-offline"
                        }
                      >
                        {isOnline ? "● Online" : "Offline"}
                      </div>
                    </div>

                    {/* Info */}
                    <div className="profile-panel-section">
                      <h4>Details</h4>
                      {info?.username && (
                        <div className="profile-info-row">
                          <span style={{ fontSize: 16 }}>👤</span>
                          <div>
                            <div className="profile-info-label">Username</div>
                            <div>@{info.username}</div>
                          </div>
                        </div>
                      )}
                      {otherId && (
                        <div className="profile-info-row">
                          <span style={{ fontSize: 16 }}>✉️</span>
                          <div>
                            <div className="profile-info-label">Email</div>
                            <div>
                              {currentRoom.memberInfo?.[otherId]?.email ||
                                messages.find((m) => m.senderId === otherId)
                                  ?.senderEmail ||
                                "—"}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Media */}
                    <div className="profile-panel-section">
                      <h4>Media ({images.length + videos.length})</h4>
                      {images.length === 0 && videos.length === 0 ? (
                        <p className="empty-media">No media shared yet</p>
                      ) : (
                        <div className="media-grid">
                          {images.map((m, i) => (
                            <div
                              key={i}
                              className="media-thumb"
                              onClick={() => setLightboxUrl(m.mediaUrl)}
                            >
                              <img src={m.mediaUrl} alt="" loading="lazy" />
                            </div>
                          ))}
                          {videos.map((m, i) => (
                            <div
                              key={i}
                              className="media-thumb-video"
                              onClick={() => window.open(m.mediaUrl, "_blank")}
                            >
                              ▶️
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Docs */}
                    <div className="profile-panel-section">
                      <h4>Documents ({docs.length})</h4>
                      {docs.length === 0 ? (
                        <p className="empty-media">No documents shared yet</p>
                      ) : (
                        docs.map((m, i) => (
                          <a
                            key={i}
                            className="doc-item"
                            href={m.mediaUrl}
                            target="_blank"
                            rel="noreferrer"
                          >
                            <span>📎</span>
                            <span>{m.filename || "Document"}</span>
                          </a>
                        ))
                      )}
                    </div>

                    {/* Links */}
                    <div className="profile-panel-section">
                      <h4>Links ({links.length})</h4>
                      {links.length === 0 ? (
                        <p className="empty-media">No links shared yet</p>
                      ) : (
                        links.map((link, i) => (
                          <a
                            key={i}
                            className="link-item"
                            href={link}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {link}
                          </a>
                        ))
                      )}
                    </div>

                    {/* Danger zone */}
                    <div className="profile-danger-zone">
                      <button
                        className="btn-danger-outline"
                        onClick={handleClearChat}
                      >
                        🗑 Clear Chat
                      </button>
                      <button className="btn-danger" onClick={handleDeleteRoom}>
                        🗑 Delete Conversation
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}

          {/* ── Confirm Modal ───────────────────────────────────────────────── */}
          {confirmAction && (
            <div
              className="modal-overlay"
              onClick={(e) =>
                e.target === e.currentTarget && setConfirmAction(null)
              }
            >
              <div className="modal">
                <h2>{confirmAction.label}</h2>
                <p
                  style={{
                    color: "var(--text-secondary)",
                    fontSize: 14,
                    lineHeight: 1.6,
                  }}
                >
                  {confirmAction.description}
                </p>
                <div className="modal-actions">
                  <button
                    className="btn-secondary"
                    onClick={() => setConfirmAction(null)}
                  >
                    Cancel
                  </button>
                  <button
                    className={
                      confirmAction.type === "delete"
                        ? "btn-danger"
                        : "btn-danger-outline"
                    }
                    style={{ flex: 1, padding: 11 }}
                    onClick={confirmAction.fn}
                  >
                    {confirmAction.btnLabel}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ── User Menu Popover ─────────────────────────────────────────── */}
          {showUserMenu && (
            <>
              {/* backdrop — z-index BELOW the popover so it doesn't eat clicks */}
              <div
                style={{ position: "fixed", inset: 0, zIndex: 198 }}
                onClick={() => setShowUserMenu(false)}
              />
              {/* popover — z-index ABOVE backdrop */}
              <div
                className="user-menu-popover"
                style={{
                  position: "fixed",
                  bottom: menuPosRef.current.bottom,
                  left: menuPosRef.current.left,
                  zIndex: 300,
                }}
              >
                <div className="user-menu-header">
                  <div className="user-menu-name">
                    {user.displayName || user.email}
                  </div>
                  {user.username && (
                    <div className="user-menu-username">@{user.username}</div>
                  )}
                  <div className="user-menu-email">{user.email}</div>
                </div>
                <div className="user-menu-divider" />
                <button
                  className="user-menu-item"
                  onClick={() => {
                    setShowUserMenu(false);
                    openSettings();
                  }}
                >
                  <span>👤</span> Edit Profile
                </button>
                <div className="user-menu-divider" />
                <button
                  className="user-menu-item user-menu-item-danger"
                  onClick={() => {
                    setShowUserMenu(false);
                    logout();
                  }}
                >
                  <span>🚪</span> Sign Out
                </button>
              </div>
            </>
          )}

          {/* ── Settings Modal ─────────────────────────────────────────── */}
          {showSettings && (
            <div
              className="modal-overlay"
              onClick={(e) =>
                e.target === e.currentTarget && setShowSettings(false)
              }
            >
              <div className="modal">
                <h2>⚙️ Settings</h2>

                {/* Display Name */}
                <div className="field-group">
                  <label className="field-label">Display Name</label>
                  <input
                    className="input"
                    type="text"
                    placeholder="How others see your name"
                    value={settingsForm.displayName}
                    onChange={(e) =>
                      setSettingsForm((f) => ({
                        ...f,
                        displayName: e.target.value,
                      }))
                    }
                    autoComplete="off"
                  />
                </div>

                {/* Username */}
                <div className="field-group">
                  <label className="field-label">Username</label>
                  <div className="input-prefix-wrap">
                    <span className="input-prefix">@</span>
                    <input
                      className="input"
                      type="text"
                      placeholder="username"
                      value={settingsForm.username}
                      onChange={(e) =>
                        setSettingsForm((f) => ({
                          ...f,
                          username: e.target.value.replace(/^@/, ""),
                        }))
                      }
                      autoComplete="off"
                      autoCorrect="off"
                      spellCheck={false}
                    />
                  </div>
                  <p className="field-hint">
                    Letters, numbers and underscores only · min 3 characters
                  </p>
                </div>

                {settingsError && (
                  <p className="field-error">⚠️ {settingsError}</p>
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
                    onClick={saveSettings}
                    disabled={settingsSaving}
                    style={{ opacity: settingsSaving ? 0.6 : 1 }}
                  >
                    {settingsSaving ? "Saving…" : "Save Changes"}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ── Lightbox ───────────────────────────────────────────────── */}
          {lightboxUrl && (
            <div
              className="lightbox-overlay"
              onClick={() => setLightboxUrl(null)}
            >
              <button
                className="lightbox-close"
                onClick={() => setLightboxUrl(null)}
              >
                ✕
              </button>
              <img
                className="lightbox-img"
                src={lightboxUrl}
                alt="Full size"
                onClick={(e) => e.stopPropagation()}
              />
            </div>
          )}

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
              <div className="emoji-picker-wrap">
                <button
                  className="icon-btn"
                  title="Emoji"
                  onClick={() => {
                    setShowEmojiPicker((p) => !p);
                    setEmojiSearch("");
                  }}
                >
                  😊
                </button>
                {showEmojiPicker && (
                  <div className="emoji-picker-panel">
                    <input
                      className="emoji-search"
                      placeholder="Search emoji…"
                      value={emojiSearch}
                      onChange={(e) => setEmojiSearch(e.target.value)}
                      autoFocus
                    />
                    {!emojiSearch && (
                      <div className="emoji-picker-tabs">
                        {EMOJI_CATEGORIES.map((cat, i) => (
                          <button
                            key={i}
                            className={`emoji-tab ${emojiTab === i ? "active" : ""}`}
                            title={cat.label}
                            onClick={() => setEmojiTab(i)}
                          >
                            {cat.icon}
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="emoji-grid">
                      {(emojiSearch
                        ? EMOJI_CATEGORIES.flatMap((c) => c.emojis).filter(
                            (e) =>
                              e
                                .toLowerCase()
                                .includes(emojiSearch.toLowerCase()),
                          )
                        : EMOJI_CATEGORIES[emojiTab].emojis
                      ).map((emoji, i) => (
                        <button
                          key={i}
                          className="emoji-btn"
                          onClick={() => {
                            insertEmoji(emoji);
                          }}
                          title={emoji}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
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

            <div className="form-group">
              <label>Search by @username or email</label>
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  type="text"
                  placeholder="@username or email"
                  value={searchEmail}
                  onChange={(e) => setSearchEmail(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && searchUsers()}
                  style={{
                    flex: 1,
                    background: "var(--bg-hover)",
                    border: "1px solid var(--border)",
                    borderRadius: "var(--radius-sm)",
                    padding: "10px 14px",
                    color: "var(--text-primary)",
                    fontFamily: "var(--font-body)",
                    fontSize: 14,
                    outline: "none",
                  }}
                />
                <button
                  className="btn-primary"
                  style={{ width: "auto", padding: "10px 18px", margin: 0 }}
                  onClick={searchUsers}
                >
                  Search
                </button>
              </div>
            </div>

            {searchResults.length > 0 && (
              <div
                style={{
                  marginTop: 12,
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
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
                        width: 36,
                        height: 36,
                        fontSize: 13,
                        flexShrink: 0,
                      }}
                    >
                      {getInitials(u.displayName)}
                    </div>
                    <div className="room-info">
                      <div className="room-name">{u.displayName}</div>
                      <div className="room-last-msg">
                        {u.username ? `@${u.username} · ` : ""}
                        {u.email}
                      </div>
                    </div>
                    <span style={{ color: "var(--accent)", fontSize: 13 }}>
                      Chat →
                    </span>
                  </div>
                ))}
              </div>
            )}

            {searchResults.length === 0 && searchEmail && (
              <p
                style={{
                  color: "var(--text-muted)",
                  fontSize: 13,
                  marginTop: 12,
                }}
              >
                No users found. Try an exact @username or full email address.
              </p>
            )}

            <div className="modal-actions">
              <button
                className="btn-secondary"
                onClick={() => {
                  setShowNewChat(false);
                  setSearchEmail("");
                  setSearchResults([]);
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
