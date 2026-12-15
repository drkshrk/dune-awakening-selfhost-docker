// Fictional, public fixtures for Settings -> GM Console.
// Short stand-in for runtime/gm-console/CLIENT-SETUP-EN.md (the test server
// does not allow ?raw imports from outside console/web).
const clientSetup = [
  '# GM Ingame Console \u2014 Client Setup (Windows)',
  '',
  'This is the mod package that opens the in-game **GM Interface** on your own PC.',
  'You only need it if the server admin has added your **FLS ID** to the allow-list.',
  '',
  '> It has no effect on official servers.',
  '',
  '---',
  '',
  '## 1. Download & unzip',
  '',
  '1. Unzip the package into a new, empty folder.',
  '2. You should see `dwmapi.dll` and a `ue4ss\\` folder.',
  '',
  '## 2. Launch without BattlEye',
  '',
  'In Steam: right-click *Dune: Awakening* \u2192 **Properties \u2192 Launch Options** and add:',
  '',
  '```',
  '-nobattleye',
  '```',
  '',
  '## 3. In the game',
  '',
  '1. Join the server and press **F8**.',
  '   - **Allowed** \u2192 the GM Interface opens.',
  '   - **Not allowed** \u2192 nothing happens; ask the admin to add your FLS ID.',
].join('\n');

const ASTER = '5A1E9C37B04D2F18';
const KESTREL = '7B3D91A0E4C2F856';
const STRANGER = '0C4F2A9E61D8B357';
const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60000).toISOString();

const exec = (minutes: number, fls: string, command: string, cheats: number[] = [], allowed = true) =>
  ({ type: 'exec', at: minutesAgo(minutes), map: 'survival-1', fls, allowed, priv: allowed ? 255 : 0, cheats, command });

export function gmConsoleData(url: URL): unknown {
  const path = url.pathname;
  if (path === '/api/gm-console/status') return { ok: true, installed: true, preloadConfigured: true, liveLoaded: 'loaded', active: true, buildId: null, whitelistCount: 2, vaultPresent: false };
  if (path === '/api/gm-console/whitelist') return { ok: true, entries: [
    { fls: ASTER, found: true, name: 'Aster Vale', online: 'Online' },
    { fls: KESTREL, found: true, name: 'Kestrel', online: 'Offline' },
  ] };
  if (path === '/api/gm-console/client-status') return { ok: true, staged: true, fileCount: 26, bytes: 23371606 };
  if (path === '/api/gm-console/client-setup') return { ok: true, markdown: clientSetup };
  if (path === '/api/gm-console/player-lookup') return { ok: true, fls: (url.searchParams.get('fls') || '').toUpperCase(), found: true, name: 'Aster Vale', online: 'Online', whitelisted: true };
  if (path === '/api/gm-console/activity') return {
    ok: true,
    installed: true,
    collectedAt: minutesAgo(0),
    error: null,
    players: [
      { fls: ASTER, map: 'survival-1', grantedAt: minutesAgo(14), elevated: true, lastCommandAt: minutesAgo(2), live: { checkedAt: minutesAgo(2), cheats: [3, 5], god: true }, lastSet: ['fly'] },
      { fls: KESTREL, map: 'survival-1', grantedAt: minutesAgo(300), elevated: true, lastCommandAt: minutesAgo(290), live: { checkedAt: minutesAgo(290), cheats: [] }, lastSet: ['demigod'] },
    ],
    events: [
      exec(2, ASTER, 'WeaponInfiniteAmmo 1', [3]),
      exec(4, ASTER, 'AddItemToInventory Spice 100', [3]),
      exec(6, ASTER, 'SetStaminaConsumption 1'),
      exec(9, ASTER, 'Fly'),
      { ...exec(11, ASTER, 'God'), result: 'on' },
      { ...exec(12, ASTER, 'God'), result: 'unchanged' },
      { type: 'granted', at: minutesAgo(14), map: 'survival-1', fls: ASTER, priv: 255 },
      exec(25, STRANGER, 'God', [], false),
      { type: 'denied', at: minutesAgo(26), map: 'survival-1', fls: STRANGER },
      { type: 'granted', at: minutesAgo(1600), map: 'survival-1', fls: KESTREL, priv: 255 },
      { type: 'granted', at: minutesAgo(4500), map: 'survival-1', fls: ASTER, priv: 255 },
    ],
  };
  return undefined;
}
