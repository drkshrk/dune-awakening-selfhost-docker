import { render, screen, waitFor, fireEvent, within } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { GmIngameConsole } from "./GmIngameConsole";
import { gmConsoleApi, type GmActivity } from "./gmConsoleApi";

vi.mock("./gmConsoleApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./gmConsoleApi")>()),
  gmConsoleApi: {
    status: vi.fn(),
    whitelist: vi.fn(),
    activity: vi.fn(),
    lookup: vi.fn(),
    addWhitelist: vi.fn(),
    removeWhitelist: vi.fn(),
    kick: vi.fn(),
    clientStatus: vi.fn(),
    clientSetup: vi.fn(),
    downloadClient: vi.fn(),
  },
}));

const ASTER = "A1B2C3D4E5F60718";
const now = new Date().toISOString();

function activity(overrides: Partial<GmActivity> = {}): GmActivity {
  return { ok: true, installed: true, collectedAt: now, error: null, players: [], events: [], ...overrides };
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  vi.mocked(gmConsoleApi.status).mockResolvedValue({
    ok: true, installed: true, preloadConfigured: true, liveLoaded: "loaded",
    active: true, buildId: "auto:834ff7eeb118", whitelistCount: 1, vaultPresent: true,
  });
  vi.mocked(gmConsoleApi.whitelist).mockResolvedValue({ ok: true, entries: [{ fls: ASTER, found: true, name: "aster-vale", online: "Offline" }] });
  vi.mocked(gmConsoleApi.activity).mockResolvedValue(activity());
  vi.mocked(gmConsoleApi.clientStatus).mockResolvedValue({ ok: true, staged: true, fileCount: 25, bytes: 23320696 });
  vi.mocked(gmConsoleApi.clientSetup).mockResolvedValue({ ok: true, markdown: "# GM Ingame Console Client Setup" });
});

async function openSection(name: string) {
  fireEvent.click(await screen.findByRole("tab", { name }));
}

test("shows active status, screenshots and the authorized player", async () => {
  render(<GmIngameConsole confirmAction={vi.fn().mockResolvedValue(true)} />);
  expect(await screen.findByText("Integrated and active")).toBeInTheDocument();
  await openSection("In-game panels");
  // All nine GM interface panels are shown.
  expect(screen.getAllByRole("img").length).toBeGreaterThanOrEqual(9);
  await openSection("Authorized players");
  await waitFor(() => expect(screen.getAllByText("aster-vale").length).toBeGreaterThan(0));
});

test("the side menu shows one section at a time and remembers the choice", async () => {
  const { unmount } = render(<GmIngameConsole confirmAction={vi.fn().mockResolvedValue(true)} />);
  const menu = await screen.findByRole("tablist", { name: "GM Console sections" });
  expect(menu).toHaveAttribute("aria-orientation", "vertical");
  expect(screen.getByText("What this feature unlocks")).toBeInTheDocument();
  expect(screen.queryByLabelText("Player FLS ID")).not.toBeInTheDocument();
  await openSection("Authorized players");
  expect(screen.getByRole("tab", { name: "Authorized players" })).toHaveAttribute("aria-selected", "true");
  expect(await screen.findByLabelText("Player FLS ID")).toBeInTheDocument();
  expect(screen.queryByText("What this feature unlocks")).not.toBeInTheDocument();
  // The status card stays visible whichever section is open.
  expect(screen.getByText("Integrated and active")).toBeInTheDocument();
  unmount();
  render(<GmIngameConsole confirmAction={vi.fn().mockResolvedValue(true)} />);
  expect(await screen.findByLabelText("Player FLS ID")).toBeInTheDocument();
});

test("checks an FLS id against the server before adding and shows the resolved name", async () => {
  vi.mocked(gmConsoleApi.lookup).mockResolvedValue({ ok: true, fls: "AABBCCDDEEFF0011", found: true, name: "TestGuy", online: "Online", whitelisted: false });
  render(<GmIngameConsole confirmAction={vi.fn().mockResolvedValue(true)} />);
  await openSection("Authorized players");
  const input = await screen.findByLabelText("Player FLS ID");
  fireEvent.change(input, { target: { value: "aabbccddeeff0011" } });
  fireEvent.click(screen.getByRole("button", { name: /Check/ }));
  await waitFor(() => expect(gmConsoleApi.lookup).toHaveBeenCalledWith("AABBCCDDEEFF0011"));
  expect(await screen.findByText("TestGuy")).toBeInTheDocument();
});

async function removeAster(confirmAction: Parameters<typeof GmIngameConsole>[0]["confirmAction"]) {
  render(<GmIngameConsole confirmAction={confirmAction} />);
  await openSection("Authorized players");
  fireEvent.click(await screen.findByRole("button", { name: `Remove ${ASTER}` }));
  await waitFor(() => expect(gmConsoleApi.removeWhitelist).toHaveBeenCalledWith(ASTER));
}

test("removing an online player offers a kick and sends it", async () => {
  vi.mocked(gmConsoleApi.whitelist).mockResolvedValue({ ok: true, entries: [{ fls: ASTER, found: true, name: "aster-vale", online: "Online" }] });
  vi.mocked(gmConsoleApi.removeWhitelist).mockResolvedValue({ ok: true, removed: true });
  vi.mocked(gmConsoleApi.kick).mockResolvedValue({ task: {} } as Awaited<ReturnType<typeof gmConsoleApi.kick>>);
  const confirmAction = vi.fn().mockResolvedValue(true);
  await removeAster(confirmAction);
  await waitFor(() => expect(gmConsoleApi.kick).toHaveBeenCalledWith(ASTER));
  expect(confirmAction).toHaveBeenLastCalledWith(expect.stringContaining("aster-vale is online"), expect.objectContaining({ confirmLabel: "Kick now" }));
  expect(await screen.findByText("Kick sent for aster-vale.")).toBeInTheDocument();
});

test("keeping a removed player online sends no kick", async () => {
  vi.mocked(gmConsoleApi.whitelist).mockResolvedValue({ ok: true, entries: [{ fls: ASTER, found: true, name: "aster-vale", online: "Online" }] });
  vi.mocked(gmConsoleApi.removeWhitelist).mockResolvedValue({ ok: true, removed: true });
  const confirmAction = vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false);
  await removeAster(confirmAction);
  await waitFor(() => expect(confirmAction).toHaveBeenCalledTimes(2));
  expect(gmConsoleApi.kick).not.toHaveBeenCalled();
});

test("removing an offline player asks only once and sends no kick", async () => {
  vi.mocked(gmConsoleApi.removeWhitelist).mockResolvedValue({ ok: true, removed: true });
  const confirmAction = vi.fn().mockResolvedValue(true);
  await removeAster(confirmAction);
  expect(confirmAction).toHaveBeenCalledTimes(1);
  expect(gmConsoleApi.kick).not.toHaveBeenCalled();
});

test("shows an online GM's server-read and inferred switches", async () => {
  vi.mocked(gmConsoleApi.whitelist).mockResolvedValue({ ok: true, entries: [{ fls: ASTER, found: true, name: "aster-vale", online: "Online" }] });
  vi.mocked(gmConsoleApi.activity).mockResolvedValue(activity({
    players: [{ fls: ASTER, map: "survival-1", grantedAt: now, elevated: true, lastCommandAt: now, live: { checkedAt: now, cheats: [3, 9] }, lastSet: ["god", "fly"] }],
  }));
  render(<GmIngameConsole confirmAction={vi.fn().mockResolvedValue(true)} />);
  await openSection("Activity");
  expect(await screen.findByText(/Online · GM on survival-1 since/)).toBeInTheDocument();
  expect(screen.getByText("No stamina cost")).toHaveClass("gm-switch");
  expect(screen.getByText("Cheat mode 9")).toBeInTheDocument();
  expect(screen.getByText("God mode")).toHaveClass("inferred");
  expect(screen.getByText("Fly")).toHaveClass("inferred");
});

test("an offline player shows nothing active even with earlier state", async () => {
  vi.mocked(gmConsoleApi.activity).mockResolvedValue(activity({
    players: [{ fls: ASTER, map: "survival-1", grantedAt: now, elevated: true, lastCommandAt: now, live: { checkedAt: now, cheats: [3] }, lastSet: ["god"] }],
  }));
  render(<GmIngameConsole confirmAction={vi.fn().mockResolvedValue(true)} />);
  await openSection("Activity");
  expect(await screen.findByText("Offline · nothing active")).toBeInTheDocument();
  expect(screen.queryByText("God mode")).not.toBeInTheDocument();
});

test("an activity refresh also picks up a player coming online", async () => {
  render(<GmIngameConsole confirmAction={vi.fn().mockResolvedValue(true)} />);
  await openSection("Activity");
  expect(await screen.findByText("Offline · nothing active")).toBeInTheDocument();
  vi.mocked(gmConsoleApi.whitelist).mockResolvedValue({ ok: true, entries: [{ fls: ASTER, found: true, name: "aster-vale", online: "Online" }] });
  fireEvent.click(screen.getByRole("button", { name: "Refresh activity" }));
  expect(await screen.findByText("Online · no GM rights")).toBeInTheDocument();
});

test("lists recent commands with refused ones marked", async () => {
  vi.mocked(gmConsoleApi.activity).mockResolvedValue(activity({
    events: [
      { type: "exec", at: now, map: "survival-1", fls: ASTER, allowed: true, priv: 255, cheats: [], command: "Fly" },
      { type: "exec", at: now, map: "survival-1", fls: "0C4F2A9E61D8B357", allowed: false, priv: 0, cheats: [], command: "God" },
      { type: "granted", at: now, map: "survival-1", fls: ASTER, priv: 255 },
    ],
  }));
  render(<GmIngameConsole confirmAction={vi.fn().mockResolvedValue(true)} />);
  await openSection("Activity");
  const log = await screen.findByRole("table", { name: "Recent GM commands" });
  expect(within(log).getByText("Fly")).toBeInTheDocument();
  expect(within(log).getAllByText("aster-vale").length).toBe(2);
  const refused = within(log).getByText("Refused: God");
  expect(refused.closest(".gm-log-row")).toHaveClass("refused");
  expect(within(log).getByText("0C4F…B357")).toBeInTheDocument();
  expect(within(log).getByText("GM rights granted")).toBeInTheDocument();
});

test("God read from the server shows as a solid tag and on each God row", async () => {
  vi.mocked(gmConsoleApi.whitelist).mockResolvedValue({ ok: true, entries: [{ fls: ASTER, found: true, name: "aster-vale", online: "Online" }] });
  vi.mocked(gmConsoleApi.activity).mockResolvedValue(activity({
    players: [{ fls: ASTER, map: "survival-1", grantedAt: now, elevated: true, lastCommandAt: now, live: { checkedAt: now, cheats: [], god: true }, lastSet: [] }],
    events: [
      { type: "exec", at: now, map: "survival-1", fls: ASTER, allowed: true, priv: 255, cheats: [], command: "God", result: "on" },
      { type: "exec", at: now, map: "survival-1", fls: ASTER, allowed: true, priv: 255, cheats: [], command: "God", result: "unchanged" },
    ],
  }));
  render(<GmIngameConsole confirmAction={vi.fn().mockResolvedValue(true)} />);
  await openSection("Activity");
  const tag = await screen.findByText("God mode");
  expect(tag).toHaveClass("gm-switch");
  expect(tag).not.toHaveClass("inferred");
  const log = screen.getByRole("table", { name: "Recent GM commands" });
  expect(within(log).getByText("turned on")).toBeInTheDocument();
  expect(within(log).getByText("no change: the command did nothing")).toBeInTheDocument();
});

test("groups commands under a header for each day", async () => {
  const yesterday = new Date(Date.now() - 24 * 3600 * 1000);
  yesterday.setHours(12, 0, 0, 0);
  const older = new Date(Date.now() - 5 * 24 * 3600 * 1000);
  older.setHours(12, 0, 0, 0);
  vi.mocked(gmConsoleApi.activity).mockResolvedValue(activity({
    events: [
      { type: "exec", at: now, map: "survival-1", fls: ASTER, allowed: true, priv: 255, cheats: [], command: "Fly" },
      { type: "exec", at: yesterday.toISOString(), map: "survival-1", fls: ASTER, allowed: true, priv: 255, cheats: [], command: "Walk" },
      { type: "granted", at: yesterday.toISOString(), map: "survival-1", fls: ASTER, priv: 255 },
      { type: "granted", at: older.toISOString(), map: "survival-1", fls: ASTER, priv: 255 },
    ],
  }));
  render(<GmIngameConsole confirmAction={vi.fn().mockResolvedValue(true)} />);
  await openSection("Activity");
  const log = await screen.findByRole("table", { name: "Recent GM commands" });
  const headers = within(log).getAllByRole("rowheader").map((cell) => cell.textContent);
  expect(headers).toEqual(["Today", "Yesterday", older.toLocaleDateString([], { month: "short", day: "numeric", year: older.getFullYear() === new Date().getFullYear() ? undefined : "numeric" })]);
});

test("says so when the server gate is not installed", async () => {
  vi.mocked(gmConsoleApi.activity).mockResolvedValue(activity({ installed: false }));
  render(<GmIngameConsole confirmAction={vi.fn().mockResolvedValue(true)} />);
  await openSection("Activity");
  expect(await screen.findByText(/The server gate is not installed/)).toBeInTheDocument();
  expect(screen.queryByRole("table", { name: "Recent GM commands" })).not.toBeInTheDocument();
});

test("Player setup offers Dune Pulse and the client package", async () => {
  render(<GmIngameConsole confirmAction={vi.fn().mockResolvedValue(true)} />);
  await openSection("Player setup");
  const link = await screen.findByRole("link", { name: /Dune Pulse on GitHub/ });
  expect(link).toHaveAttribute("href", "https://github.com/DuneDocker-app/dune-pulse");
  expect(link).toHaveAttribute("rel", "noopener noreferrer");
  expect(await screen.findByText(/25 files/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Download client files/ })).toBeEnabled();
  expect(screen.getByText("Client package setup instructions (English)")).toBeInTheDocument();
  expect(screen.getByText("Use one client, not both: they both open on F8.")).toBeInTheDocument();
});

test("downloads the client package (the same for every player)", async () => {
  vi.mocked(gmConsoleApi.downloadClient).mockResolvedValue({
    headers: new Headers({ "content-disposition": 'attachment; filename="x.zip"' }),
    blob: async () => new Blob(["zip"]),
  } as unknown as Response);
  Object.assign(URL, { createObjectURL: vi.fn(() => "blob:x"), revokeObjectURL: vi.fn() });
  render(<GmIngameConsole confirmAction={vi.fn().mockResolvedValue(true)} />);
  await openSection("Player setup");
  await screen.findByText(/25 files/);
  fireEvent.click(screen.getByRole("button", { name: /Download client files/ }));
  await waitFor(() => expect(gmConsoleApi.downloadClient).toHaveBeenCalledWith());
});

test("an unstaged client package keeps the download off and says why", async () => {
  vi.mocked(gmConsoleApi.clientStatus).mockResolvedValue({ ok: true, staged: false, fileCount: 0, bytes: 0 });
  render(<GmIngameConsole confirmAction={vi.fn().mockResolvedValue(true)} />);
  await openSection("Player setup");
  expect(await screen.findByText(/The client package is not staged on this server yet/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Download client files/ })).toBeDisabled();
  expect(screen.getByRole("link", { name: /Dune Pulse on GitHub/ })).toBeInTheDocument();
});
