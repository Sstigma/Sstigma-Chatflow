import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { io } from "socket.io-client";
import { useAuth } from "./AuthContext";
import { SOCKET_URL } from "../config/api";

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const { user, getToken } = useAuth();
  const socketRef = useRef(null);
  const [isConnected, setIsConnected] = useState(false);
  const [onlineUsers, setOnlineUsers] = useState([]);

  useEffect(() => {
    if (!user) {
      socketRef.current?.disconnect();
      socketRef.current = null;
      setIsConnected(false);
      return;
    }

    let socket;

    const connect = async () => {
      const token = await getToken();
      socket = io(SOCKET_URL, {
        auth: { token },
        transports: ["websocket"],
        reconnectionAttempts: 5,
      });

      socket.on("connect", () => setIsConnected(true));
      socket.on("disconnect", () => setIsConnected(false));

      socket.on("presence:list", (users) => setOnlineUsers(users));
      socket.on("presence:update", ({ userId, status }) => {
        setOnlineUsers((prev) =>
          status === "online"
            ? prev.includes(userId)
              ? prev
              : [...prev, userId]
            : prev.filter((id) => id !== userId),
        );
      });

      socketRef.current = socket;
    };

    connect();
    return () => socket?.disconnect();
  }, [user]);

  const joinRoom = (roomId) => socketRef.current?.emit("room:join", { roomId });
  const leaveRoom = (roomId) =>
    socketRef.current?.emit("room:leave", { roomId });
  const sendMessage = (data) => socketRef.current?.emit("message:send", data);
  const sendTyping = (roomId, isTyping) =>
    socketRef.current?.emit(isTyping ? "typing:start" : "typing:stop", {
      roomId,
    });

  const onNewMessage = (handler) => {
    socketRef.current?.on("message:new", handler);
    return () => socketRef.current?.off("message:new", handler);
  };

  const onTypingUpdate = (handler) => {
    socketRef.current?.on("typing:update", handler);
    return () => socketRef.current?.off("typing:update", handler);
  };

  const onMessageDeleted = (handler) => {
    socketRef.current?.on("message:deleted", handler);
    return () => socketRef.current?.off("message:deleted", handler);
  };

  // Chat cleared — all messages wiped, room stays
  const onChatCleared = (handler) => {
    socketRef.current?.on("chat:cleared", handler);
    return () => socketRef.current?.off("chat:cleared", handler);
  };

  // Room deleted — room and all messages gone
  const onRoomDeleted = (handler) => {
    socketRef.current?.on("room:deleted", handler);
    return () => socketRef.current?.off("room:deleted", handler);
  };

  return (
    <SocketContext.Provider
      value={{
        socket: socketRef.current,
        isConnected,
        onlineUsers,
        joinRoom,
        leaveRoom,
        sendMessage,
        sendTyping,
        onNewMessage,
        onTypingUpdate,
        onMessageDeleted,
        onChatCleared,
        onRoomDeleted,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}

export const useSocket = () => useContext(SocketContext);
