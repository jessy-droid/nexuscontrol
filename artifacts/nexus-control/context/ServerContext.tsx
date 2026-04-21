import React, { createContext, useContext, useState, useEffect, ReactNode } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

interface ServerConfig {
  baseUrl: string;
  wsUrl: string;
  name: string;
}

interface ServerContextValue {
  config: ServerConfig | null;
  setConfig: (config: ServerConfig) => void;
  isConnected: boolean;
  setIsConnected: (v: boolean) => void;
}

const DEFAULT_CONFIG: ServerConfig = {
  baseUrl: "https://your-server.tailnet.ts.net",
  wsUrl: "wss://your-server.tailnet.ts.net",
  name: "Android Server",
};

const ServerContext = createContext<ServerContextValue>({
  config: null,
  setConfig: () => {},
  isConnected: false,
  setIsConnected: () => {},
});

export function ServerProvider({ children }: { children: ReactNode }) {
  const [config, setConfigState] = useState<ServerConfig | null>(null);
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem("server_config").then((val) => {
      if (val) {
        setConfigState(JSON.parse(val));
      } else {
        setConfigState(DEFAULT_CONFIG);
      }
    });
  }, []);

  const setConfig = (newConfig: ServerConfig) => {
    setConfigState(newConfig);
    AsyncStorage.setItem("server_config", JSON.stringify(newConfig));
  };

  return (
    <ServerContext.Provider value={{ config, setConfig, isConnected, setIsConnected }}>
      {children}
    </ServerContext.Provider>
  );
}

export function useServer() {
  return useContext(ServerContext);
}
