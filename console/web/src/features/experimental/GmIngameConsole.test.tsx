import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { GmIngameConsole } from "./GmIngameConsole";
import { gmConsoleApi } from "./gmConsoleApi";

vi.mock("./gmConsoleApi", () => ({
  gmConsoleApi: {
    status: vi.fn(),
    whitelist: vi.fn(),
    clientStatus: vi.fn(),
    clientSetup: vi.fn(),
    lookup: vi.fn(),
    addWhitelist: vi.fn(),
    removeWhitelist: vi.fn(),
    relay: vi.fn(),
    relayCatalog: vi.fn(),
    itemSearch: vi.fn(),
    relayRecent: vi.fn(),
    downloadClient: vi.fn(),
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  vi.mocked(gmConsoleApi.status).mockResolvedValue({
    ok: true, installed: true, preloadConfigured: true, liveLoaded: "loaded",
    active: true, buildId: "auto:834ff7eeb118", whitelistCount: 1, vaultPresent: true,
  });
  vi.mocked(gmConsoleApi.clientStatus).mockResolvedValue({ ok: true, staged: true, fileCount: 25, bytes: 23320696, zipReady: true, zipBytes: 9671705 });
  vi.mocked(gmConsoleApi.whitelist).mockResolvedValue({ ok: true, entries: [{ fls: "A1B2C3D4E5F60718", found: true, name: "aster-vale", online: "Offline" }] });
  vi.mocked(gmConsoleApi.clientSetup).mockResolvedValue({ ok: true, markdown: "# GM Ingame Console — Client Setup" });
  vi.mocked(gmConsoleApi.itemSearch).mockResolvedValue({ rows: [] });
  vi.mocked(gmConsoleApi.relayCatalog).mockResolvedValue({ ok: true, categories: [
    { id: "player", title: "Player", groups: [{ title: "Player flags", commands: [
      { key: "god", label: "God Mode", description: "Toggles invulnerability.", kind: "toggle", danger: false, params: [] },
      { key: "demigod", label: "Demigod", description: "Cannot die.", kind: "switch", danger: false, params: [] },
      { key: "set_health", label: "Set Health", description: "Player health.", kind: "action", danger: false, params: [{ name: "value", label: "Health", type: "int", min: 10, max: 2000, default: 150 }] },
    ] }] },
    { id: "world", title: "World & Weather", groups: [{ title: "Time & biome", commands: [
      { key: "time_of_day", label: "Set Time of Day", description: "Hour.", kind: "action", danger: false, params: [{ name: "hour", label: "Hour", type: "float", min: 0, max: 24, default: 12 }] },
    ] }] },
  ] });
  vi.mocked(gmConsoleApi.relayRecent).mockResolvedValue({ ok: true, entries: [] });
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

test("sends demigod on and off to the selected authorized player", async () => {
  vi.mocked(gmConsoleApi.relay).mockResolvedValue({ ok: true });
  render(<GmIngameConsole confirmAction={vi.fn().mockResolvedValue(true)} />);
  await openSection("Commands");
  const onButton = await screen.findByRole("button", { name: "Demigod on" });
  // Enabled once the authorized players have loaded and a target is selected.
  await waitFor(() => expect(onButton).toBeEnabled());
  fireEvent.click(onButton);
  await waitFor(() => expect(gmConsoleApi.relay).toHaveBeenCalledWith("A1B2C3D4E5F60718", "demigod", "on", {}));
  fireEvent.click(screen.getByRole("button", { name: "Demigod off" }));
  await waitFor(() => expect(gmConsoleApi.relay).toHaveBeenCalledWith("A1B2C3D4E5F60718", "demigod", "off", {}));
});

test("shows the client's execution result for a relayed command", async () => {
  vi.mocked(gmConsoleApi.relayRecent).mockResolvedValue({ ok: true, entries: [{
    id: "abcdef123456", target: "A1B2C3D4E5F60718", key: "god", label: "God Mode", action: "on",
    createdAt: 1, expiresAt: 2, expired: false,
    deliveries: [{ fls: "A1B2C3D4E5F60718", status: "executed", at: 1, message: "" }],
  }] });
  render(<GmIngameConsole confirmAction={vi.fn().mockResolvedValue(true)} />);
  await openSection("Commands");
  expect(await screen.findByText(/aster-vale: Executed/)).toBeInTheDocument();
});

test("shows whether the selected player's relay client is connected", async () => {
  vi.mocked(gmConsoleApi.relayRecent).mockResolvedValue({ ok: true, entries: [], clients: [
    { fls: "A1B2C3D4E5F60718", name: "aster-vale", via: "token", at: 1, secondsAgo: 3 },
    { fls: null, name: "Stranger", via: "rejected", at: 1, secondsAgo: 4 },
  ] });
  render(<GmIngameConsole confirmAction={vi.fn().mockResolvedValue(true)} />);
  await openSection("Commands");
  expect(await screen.findByText(/Relay connected — the player’s client checked in 3s ago\./)).toBeInTheDocument();
  expect(screen.getByText(/outdated or invalid client package is polling \(character “Stranger”\)/)).toBeInTheDocument();
});

test("explains when no relay client is connected", async () => {
  render(<GmIngameConsole confirmAction={vi.fn().mockResolvedValue(true)} />);
  await openSection("Commands");
  expect(await screen.findByText(/No relay client from this player right now/)).toBeInTheDocument();
});

test("commands are grouped in selectable categories and searchable across all of them", async () => {
  render(<GmIngameConsole confirmAction={vi.fn().mockResolvedValue(true)} />);
  await openSection("Commands");
  const worldTab = await screen.findByRole("tab", { name: /World & Weather/ });
  expect(screen.getByText("Set Health")).toBeInTheDocument();
  expect(screen.queryByText("Set Time of Day")).not.toBeInTheDocument();
  fireEvent.click(worldTab);
  expect(await screen.findByText("Set Time of Day")).toBeInTheDocument();
  expect(screen.queryByText("Set Health")).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Search commands"), { target: { value: "health" } });
  expect(await screen.findByText("Set Health")).toBeInTheDocument();
  expect(screen.getByText("Player · Player flags")).toBeInTheDocument();
});

test("sends parameter values with the command", async () => {
  vi.mocked(gmConsoleApi.relay).mockResolvedValue({ ok: true });
  render(<GmIngameConsole confirmAction={vi.fn().mockResolvedValue(true)} />);
  await openSection("Commands");
  const run = await screen.findByRole("button", { name: "Set Health run" });
  await waitFor(() => expect(run).toBeEnabled());
  fireEvent.change(screen.getByLabelText(/Health \(10–2000\)/), { target: { value: "700" } });
  fireEvent.click(run);
  await waitFor(() => expect(gmConsoleApi.relay).toHaveBeenCalledWith("A1B2C3D4E5F60718", "set_health", "on", { value: "700" }));
});

test("points players to Dune Pulse on GitHub instead of a client download", async () => {
  render(<GmIngameConsole confirmAction={vi.fn().mockResolvedValue(true)} />);
  await openSection("Player setup");
  const link = await screen.findByRole("link", { name: /Dune Pulse on GitHub/ });
  expect(link).toHaveAttribute("href", "https://github.com/DuneDocker-app/dune-pulse");
  expect(link).toHaveAttribute("rel", "noopener noreferrer");
  expect(screen.queryByRole("button", { name: /Download Client Files/ })).not.toBeInTheDocument();
  expect(gmConsoleApi.clientStatus).not.toHaveBeenCalled();
});
