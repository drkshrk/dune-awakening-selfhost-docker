import { api, apiDownload, post } from "../../api/client";
import { playersApi } from "../../api/players";

export type GmConsoleStatus = {
  ok: boolean;
  installed: boolean;
  preloadConfigured: boolean;
  liveLoaded: "loaded" | "notloaded" | "unknown";
  active: boolean;
  buildId: string | null;
  whitelistCount: number;
  vaultPresent: boolean;
  // Running maps whose game process has not loaded the gate yet.
  mapsWithoutGate?: string[];
};

export type GmWhitelistEntry = {
  fls: string;
  found: boolean;
  name: string | null;
  online: string;
};

export type GmPlayerLookup = {
  ok: boolean;
  fls: string;
  found: boolean;
  name: string | null;
  online: string;
  whitelisted: boolean;
};

export type GmClientStatus = {
  ok: boolean;
  staged: boolean;
  fileCount: number;
  bytes: number;
};

// One line the server gate logged in a map container. "exec" is a command a
// player sent through ServerExecRPC; priv and cheats are read from the server
// after the gate decided.
export type GmActivityEvent =
  // result: what the gate read on the character after a God command.
  | { type: "exec"; at: string; map: string; fls: string; allowed: boolean; priv: number; cheats: number[]; command: string; result?: "on" | "off" | "unchanged" | "unknown" }
  | { type: "granted"; at: string; map: string; fls: string; priv: number }
  | { type: "denied" | "revoked"; at: string; map: string; fls: string }
  | { type: "suppressed"; at: string; map: string; fls: string | null; count: number };

export type GmActivityPlayer = {
  fls: string;
  map: string;
  grantedAt: string;
  elevated: boolean;
  endedAt?: string;
  lastCommandAt: string | null;
  // Cheat modes read from the server at the player's last command.
  // god: read from the character after the last God command; null if never read.
  live: { checkedAt: string; cheats: number[]; god?: boolean | null } | null;
  // Switches inferred from the commands since the grant.
  lastSet: string[];
};

export type GmActivity = {
  ok: boolean;
  installed: boolean;
  collectedAt: string | null;
  error: string | null;
  players: GmActivityPlayer[];
  events: GmActivityEvent[];
};

export const gmConsoleApi = {
  status: () => api<GmConsoleStatus>("/api/gm-console/status"),
  whitelist: () => api<{ ok: boolean; entries: GmWhitelistEntry[] }>("/api/gm-console/whitelist"),
  activity: () => api<GmActivity>("/api/gm-console/activity", { cache: "no-store" }),
  clientStatus: () => api<GmClientStatus>("/api/gm-console/client-status"),
  clientSetup: () => api<{ ok: boolean; markdown: string }>("/api/gm-console/client-setup"),
  downloadClient: () => apiDownload("/api/gm-console/client-files.zip"),
  lookup: (fls: string) => api<GmPlayerLookup>(`/api/gm-console/player-lookup?fls=${encodeURIComponent(fls)}`),
  addWhitelist: (fls: string, force = false) =>
    post<{ ok: boolean; added?: boolean; found: boolean; name: string | null; online: string; error?: string }>("/api/gm-console/whitelist", { fls, force }),
  removeWhitelist: (fls: string) =>
    api<{ ok: boolean; removed: boolean }>(`/api/gm-console/whitelist?fls=${encodeURIComponent(fls)}`, { method: "DELETE" }),
  // The Players page's kick route; it accepts the FLS ID as the player id.
  kick: (fls: string) => playersApi.kick(fls),
};

export const isOnline = (entry: GmWhitelistEntry) => entry.online.toLowerCase() === "online";
