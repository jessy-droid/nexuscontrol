export class ApiClient {
  private baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/$/, "");
  }

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
    headers?: Record<string, string>
  ): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`API Error ${res.status}: ${text}`);
    }
    return res.json() as Promise<T>;
  }

  // --- Services ---
  getServices() {
    return this.request<Service[]>("GET", "/services");
  }
  startService(name: string) {
    return this.request<{ ok: boolean }>("POST", "/services/start", { name });
  }
  stopService(name: string) {
    return this.request<{ ok: boolean }>("POST", "/services/stop", { name });
  }
  getServiceStatus(name: string) {
    return this.request<ServiceStatus>("GET", `/services/status?name=${encodeURIComponent(name)}`);
  }

  // --- System monitoring ---
  getSystemStats() {
    return this.request<SystemStats>("GET", "/system/stats");
  }

  // --- Server info (onglet dédié) ---
  getServerInfo() {
    return this.request<ServerInfo>("GET", "/server/info");
  }

  // --- Files ---
  listFiles(path: string = "/") {
    return this.request<FileEntry[]>("GET", `/files/list?path=${encodeURIComponent(path)}`);
  }
  deleteFile(path: string) {
    return this.request<{ ok: boolean }>("DELETE", "/files/delete", { path });
  }
  getDownloadUrl(path: string): string {
    return `${this.baseUrl}/files/download?path=${encodeURIComponent(path)}`;
  }
  async uploadFile(path: string, formData: FormData) {
    const res = await fetch(`${this.baseUrl}/files/upload?path=${encodeURIComponent(path)}`, {
      method: "POST",
      body: formData,
    });
    if (!res.ok) throw new Error(`Upload error: ${res.status}`);
    return res.json();
  }

  // --- Scripts ---
  getScripts() {
    return this.request<Script[]>("GET", "/scripts");
  }
  runScript(name: string, args?: string[]) {
    return this.request<{ jobId: string }>("POST", "/scripts/run", { name, args });
  }
  getScriptLogs(jobId: string) {
    return this.request<ScriptLog[]>("GET", `/scripts/logs?jobId=${encodeURIComponent(jobId)}`);
  }

  // --- Tailscale ---
  getTailscaleDevices() {
    return this.request<TailscaleDevice[]>("GET", "/tailscale/devices");
  }
  getTailscaleStatus() {
    return this.request<TailscaleStatus>("GET", "/tailscale/status");
  }
}

// ============================================================
// Types
// ============================================================

export interface Service {
  name: string;
  status: "running" | "stopped" | "error";
  pid?: number;
  uptime?: string;
  description?: string;
}

export interface ServiceStatus {
  name: string;
  status: "running" | "stopped" | "error";
  pid?: number;
  uptime?: string;
  cpu?: number;
  memory?: number;
}

export interface SystemStats {
  cpu: number;
  cpuHistory?: number[];
  ram: { used: number; total: number; percent: number };
  storage: { used: number; total: number; percent: number };
  battery: { level: number; charging: boolean };
  network: { rx: number; tx: number; interface: string };
  uptime?: string;
}

export interface FileEntry {
  name: string;
  path: string;
  type: "file" | "directory";
  size?: number;
  modified?: string;
}

export interface Script {
  name: string;
  description?: string;
  path: string;
  lastRun?: string;
  lastStatus?: "success" | "error" | "running";
}

export interface ScriptLog {
  jobId: string;
  line: string;
  timestamp: string;
  level?: "info" | "warn" | "error";
}

export interface TailscaleDevice {
  id: string;
  name: string;
  addresses: string[];
  os?: string;
  online: boolean;
  lastSeen?: string;
}

export interface TailscaleStatus {
  self: {
    name: string;
    address: string;
    online: boolean;
  };
  peers: number;
  version?: string;
}

/** Informations complètes du phone-server Android */
export interface ServerInfo {
  // Batterie
  battery: {
    level: number;            // 0-100 %
    charging: boolean;
    status: string;           // "Charging" | "Discharging" | "Full" | "Not charging"
    temperature: number;      // °C
    voltage?: number;         // mV
    current?: number;         // µA (positif = charge, négatif = décharge)
    health?: string;          // "Good" | "Overheat" | ...
  };

  // Uptime
  uptime: {
    seconds: number;          // Secondes depuis le boot
    formatted: string;        // "3j 4h 12m"
    bootTime: string;         // ISO 8601 datetime du dernier démarrage
    totalUptime?: string;     // Uptime cumulatif (si dispo)
  };

  // Système
  system: {
    deviceName: string;       // ex: "Pixel 7 Pro"
    model: string;            // ex: "Google Pixel 7 Pro"
    androidVersion: string;   // ex: "Android 14"
    hostname: string;         // ex: "pixel-7-pro"
    tailscaleIp: string;      // ex: "100.x.x.x"
    cpuPercent: number;       // 0-100
    ramPercent: number;       // 0-100
    ramUsed: number;          // bytes
    ramTotal: number;         // bytes
    diskFree: number;         // bytes
    diskTotal: number;        // bytes
    cpuTemp?: number;         // °C
    networkRx: number;        // bytes/s
    networkTx: number;        // bytes/s
    networkInterface: string;
  };

  // Connectivité
  connectivity: {
    wifiConnected: boolean;
    wifiSsid?: string;
    wifiSignal?: number;      // dBm
    macAddress?: string;
    tailnetLatency?: number;  // ms
    activeServices: number;   // nombre de services actifs
    lastSync: string;         // ISO 8601 datetime dernière synchro
  };

  // Sécurité Tailscale
  security: {
    tailscaleConnected: boolean;
    tailscaleStatus: string;  // "Connected" | "Disconnected" | "Authenticating"
    connectedDevices: number;
    lastAclUpdate?: string;   // ISO 8601
    exposedPorts: ExposedPort[];
    authKey?: string;         // masqué
  };
}

export interface ExposedPort {
  port: number;
  protocol: "tcp" | "udp";
  service?: string;
  description?: string;
}
