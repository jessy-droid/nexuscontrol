import { useMemo } from "react";
import { useServer } from "@/context/ServerContext";
import { ApiClient } from "@/lib/api";

export function useApiClient(): ApiClient | null {
  const { config } = useServer();
  return useMemo(() => {
    if (!config?.baseUrl) return null;
    return new ApiClient(config.baseUrl);
  }, [config?.baseUrl]);
}
