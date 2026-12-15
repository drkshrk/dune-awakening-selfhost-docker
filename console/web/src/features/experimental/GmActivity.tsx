import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { friendlyApiError } from "../../api/client";
import { formatAbsoluteDateTime } from "../../lib/display";
import { gmConsoleApi, isOnline, type GmActivity, type GmActivityEvent, type GmActivityPlayer, type GmWhitelistEntry } from "./gmConsoleApi";

// Cheat modes the server gate switches itself (fls_gm_gate.c, ECHEAT_*).
const LIVE_LABELS: Record<number, string> = {
  3: "No stamina cost",
  4: "No power cost",
  5: "Infinite ammo",
  6: "Infinite ammo, no reload",
};

const LAST_SET_LABELS: Record<string, string> = {
  god: "God mode",
  fly: "Fly",
  ghost: "Ghost",
  demigod: "Demigod",
  invisibleToNpcs: "Invisible to NPCs",
  infiniteDurability: "Infinite durability",
  freeBuilding: "Free building",
  noCooldowns: "No cooldowns",
  noThirst: "No thirst",
  noInventoryLimits: "No inventory limits",
  speedBoost: "Speed boost",
};

const GOD_RESULT_LABELS: Record<string, string> = {
  on: "turned on",
  off: "turned off",
  unchanged: "no change: the command did nothing",
  unknown: "not read: no character",
};

const REFRESH_MS = 15000;

function shortFls(fls: string) {
  return fls.length === 16 ? `${fls.slice(0, 4)}…${fls.slice(-4)}` : fls;
}

const formatTime = (at: string) => formatAbsoluteDateTime(at, "—");

function clockTime(at: string) {
  const date = new Date(at);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

// Full timestamp in the viewer's time zone, named, for the hover title.
function fullTime(at: string) {
  const date = new Date(at);
  // dateStyle/timeStyle cannot be combined with timeZoneName, so the fields are spelled out.
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString([], {
    year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", timeZoneName: "short",
  });
}

function dayLabel(at: string, now = new Date()) {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return "—";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === now.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString([], { month: "short", day: "numeric", year: date.getFullYear() === now.getFullYear() ? undefined : "numeric" });
}

// Events come newest first; a day header goes before the first row of each day.
function withDayHeaders(events: GmActivityEvent[]) {
  const rows: Array<{ day: string } | { event: GmActivityEvent; index: number }> = [];
  let lastDay = "";
  events.forEach((event, index) => {
    const day = new Date(event.at).toDateString();
    if (day !== lastDay) rows.push({ day: event.at });
    lastDay = day;
    rows.push({ event, index });
  });
  return rows;
}

// onRefreshPlayers reloads the allow-list with each refresh: it carries the
// online status, which the tab otherwise reads only when it opens.
export function GmActivitySection({ whitelist, onRefreshPlayers }: { whitelist: GmWhitelistEntry[]; onRefreshPlayers: () => Promise<void> }) {
  const [activity, setActivity] = useState<GmActivity | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [next] = await Promise.all([gmConsoleApi.activity(), onRefreshPlayers()]);
      setActivity(next);
      setError("");
    } catch (err) {
      setError(friendlyApiError(err));
    } finally {
      setLoading(false);
    }
  }, [onRefreshPlayers]);

  // Polls only while the tab is visible, and once more when it becomes visible.
  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void refresh(); }, REFRESH_MS);
    const onVisible = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, [refresh]);

  const names = new Map(whitelist.map((entry) => [entry.fls, entry.name || null]));
  const byFls = new Map((activity?.players || []).map((player) => [player.fls, player]));
  const nameOf = (fls: string | null) => (fls && names.get(fls)) || (fls ? shortFls(fls) : "—");

  return (
    <>
      <section className="gm-section">
        <div className="gm-section-head">
          <h4>Active now</h4>
          <button type="button" className="gm-refresh" onClick={() => void refresh()} disabled={loading} aria-label="Refresh activity">
            {loading ? <Loader2 size={16} className="spin" aria-hidden /> : <RefreshCw size={16} aria-hidden />}
          </button>
        </div>
        <p className="muted">What each authorized player has switched on since the server last granted them GM rights. Solid tags are read from the server at the player's last command; dashed tags are worked out from the commands they sent, so the game can clear them without a command (on death or travel, for example).</p>
        {error && <p role="alert" className="attention-text">{error}</p>}
        {activity?.error && <p role="alert" className="attention-text">{activity.error}</p>}
        {activity && !activity.installed && <p className="muted">The server gate is not installed, so there is no GM activity to show.</p>}
        {activity?.installed && (
          <div className="gm-player-list">
            {whitelist.length === 0 && <p className="muted">No players are authorized yet.</p>}
            {whitelist.map((entry) => (
              <PlayerCard key={entry.fls} entry={entry} player={byFls.get(entry.fls)} />
            ))}
          </div>
        )}
      </section>

      {activity?.installed && (
        <section className="gm-section">
          <div className="gm-section-head">
            <h4>Recent GM commands</h4>
            <span className="muted">{activity.collectedAt ? `Read at ${formatTime(activity.collectedAt)}` : ""}</span>
          </div>
          <div className="gm-log" role="table" aria-label="Recent GM commands">
            <div className="gm-log-head" role="row"><span>Time</span><span>Player</span><span>Map</span><span>Command</span></div>
            {activity.events.length === 0 && <p className="muted gm-wl-empty">No GM commands have been logged yet.</p>}
            {withDayHeaders(activity.events).map((row) => ("day" in row
              ? <div key={`day-${row.day}`} className="gm-log-day" role="row"><span role="rowheader">{dayLabel(row.day)}</span></div>
              : <LogRow key={`${row.event.at}-${row.index}`} event={row.event} name={nameOf(row.event.fls)} />))}
          </div>
        </section>
      )}
    </>
  );
}

function PlayerCard({ entry, player }: { entry: GmWhitelistEntry; player?: GmActivityPlayer }) {
  const online = isOnline(entry);
  const live = online && player?.elevated && player.live ? player.live.cheats : [];
  const godOn = Boolean(online && player?.elevated && player.live?.god);
  const lastSet = online && player?.elevated ? player.lastSet : [];
  let meta: string;
  if (!online) meta = "Offline · nothing active";
  else if (!player?.elevated) meta = "Online · no GM rights";
  else meta = `Online · GM on ${player.map} since ${formatTime(player.grantedAt)}`;
  return (
    <article className="gm-player-card">
      <div className="gm-player-top">
        <span><span className="gm-player-name">{entry.name || shortFls(entry.fls)}</span> <span className="gm-mono muted">{shortFls(entry.fls)}</span></span>
        <span className="gm-player-meta">{meta}</span>
      </div>
      {online && player?.elevated && (
        <>
          <div className="gm-switch-row">
            <span className="gm-switch-label">{player.live ? `Server, at ${formatTime(player.live.checkedAt)}` : "Server"}</span>
            {live.length === 0 && !godOn && <span className="gm-switch-none">{player.live ? "None" : "Not read yet"}</span>}
            {godOn && <span className="gm-switch">God mode</span>}
            {live.map((mode) => <span key={mode} className="gm-switch">{LIVE_LABELS[mode] || `Cheat mode ${mode}`}</span>)}
          </div>
          <div className="gm-switch-row">
            <span className="gm-switch-label">As last set</span>
            {lastSet.length === 0 && <span className="gm-switch-none">None</span>}
            {lastSet.map((key) => <span key={key} className="gm-switch inferred">{LAST_SET_LABELS[key] || key}</span>)}
          </div>
        </>
      )}
    </article>
  );
}

function LogRow({ event, name }: { event: GmActivityEvent; name: string }) {
  let what: string;
  let tone = "";
  switch (event.type) {
    case "exec":
      what = event.allowed ? event.command : `Refused: ${event.command}`;
      tone = event.allowed ? "" : "refused";
      break;
    case "granted":
      what = "GM rights granted";
      tone = "granted";
      break;
    case "denied":
      what = "GM rights refused";
      tone = "refused";
      break;
    case "revoked":
      what = "GM rights removed (not on the allow-list)";
      tone = "refused";
      break;
    default:
      what = `${event.count} more commands were not logged (too many at once)`;
  }
  return (
    <div className={`gm-log-row ${tone}`} role="row">
      <span className="gm-faint" title={fullTime(event.at)}>{clockTime(event.at)}</span>
      <span>{event.type === "suppressed" ? "—" : name}</span>
      <span className="gm-faint">{event.map}</span>
      <span className="gm-log-what">
        <span className={event.type === "exec" ? "gm-mono" : undefined}>{what}</span>
        {event.type === "exec" && event.result && <span className={`gm-log-result ${event.result}`}>{GOD_RESULT_LABELS[event.result]}</span>}
      </span>
    </div>
  );
}
