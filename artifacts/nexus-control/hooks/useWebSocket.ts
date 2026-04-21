import { useEffect, useRef, useState, useCallback } from "react";
import { useServer } from "@/context/ServerContext";

export type WsStatus = "connecting" | "open" | "closed" | "error";

export function useWebSocket(path: string) {
  const { config } = useServer();
  const wsRef = useRef<WebSocket | null>(null);
  const [status, setStatus] = useState<WsStatus>("closed");
  const [messages, setMessages] = useState<string[]>([]);

  const connect = useCallback(() => {
    if (!config?.wsUrl) return;
    const url = config.wsUrl.replace(/\/$/, "") + path;
    setStatus("connecting");
    const ws = new WebSocket(url);
    wsRef.current = ws;

    ws.onopen = () => setStatus("open");
    ws.onclose = () => setStatus("closed");
    ws.onerror = () => setStatus("error");
    ws.onmessage = (e) => {
      const data = typeof e.data === "string" ? e.data : String(e.data);
      setMessages((prev) => [...prev.slice(-200), data]);
    };
  }, [config?.wsUrl, path]);

  const disconnect = useCallback(() => {
    wsRef.current?.close();
    wsRef.current = null;
  }, []);

  useEffect(() => {
    connect();
    return () => disconnect();
  }, [connect, disconnect]);

  const send = useCallback((msg: string) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(msg);
    }
  }, []);

  const clearMessages = useCallback(() => setMessages([]), []);

  return { status, messages, send, connect, disconnect, clearMessages };
}
