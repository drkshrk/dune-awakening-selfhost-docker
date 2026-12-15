# GM Console (experimental)

An opt-in, FLS-gated game-master toolkit for **self-hosted** Dune: Awakening
servers, in the Console under **Settings → GM Console**. It changes nothing
until an operator installs the server gate (`patches/fls-gm-gate/README.md`)
and authorizes players. Players use it in game through Dune Pulse or the
client package (a UE4SS mod); each player uses one of them.

## Sections

| Section | What it shows |
| :--- | :--- |
| **Status** (always on top) | Whether the server gate is installed, whether `run-server.sh` loads it, whether the live Hagga process has it, and how many players are authorized. |
| **Overview** | What the in-game GM interface unlocks and how access is gated. |
| **In-game panels** | The nine panel screenshots of the in-game GM interface. |
| **Player setup** | Dune Pulse on GitHub, and the client package as a ZIP with English setup notes. The ZIP is built on demand from files an operator stages in `runtime/gm-console/client-files` (see `runtime/gm-console/README.md`); until then the download is off. Both clients open on F8, so a player uses one. |
| **Authorized players** | Add players by 16-character FLS ID; the Console checks the ID against the server and shows the character name first. List and remove entries; removing an online player offers to kick them too. |
| **Activity** | What each authorized player has switched on, and a log of recent GM commands across all maps. |

## Architecture

```
Web (SettingsPanel → GmIngameConsole)
  → /api/gm-console/status|whitelist|player-lookup|client-*  (api/src/server.js, scopes in api/src/actions.js)
    → dune gm-console … (runtime/scripts/gm-console.sh)
      → status: inspects runtime/container + live process
      → whitelist: edits runtime/container/fls-gm-whitelist.txt + Postgres name check
      → pack: zips runtime/gm-console/client-files + CLIENT-SETUP-EN.md → generated zip
  → /api/gm-console/activity
    → api/src/gmActivity.js: runtime/game/<map>/Saved/Logs/fls-gm-activity.jsonl
      ← one JSON line per event, written by patches/fls-gm-gate
```

The elevation gate itself is `patches/fls-gm-gate/`. `runtime/container/run-server.sh`
loads it whenever `runtime/container/libdune_fls_gm_gate.so` is staged.

## Activity

The gate records every command a player sends through `ServerExecRPC`, at the
server's `CanServerExec` check: allowed or refused, the player's FLS ID as the
server knows it, their GM level and the cheat modes in their controller's cheat
array. It also records GM grants, refused elevations, removals, the gate's own
switches and God's state before and after each `God` command. The game checks each command twice; the gate records it once.
Each player may record 20 commands per 10 seconds (200 for the whole map), so
one player cannot push other players' entries out. Refused commands from players
who are not on the allow-list get a much smaller budget (2 per player, 20 per
map), and so do refused elevations, so ordinary accounts cannot rotate GM
history away. Dropped entries are
counted per player.

The entries go to `fls-gm-activity.jsonl` in the map's `Saved/Logs` folder
(`runtime/game/<map>/Saved/Logs`; the game process runs as an unprivileged user
and owns that folder, while `Saved` itself may belong to root), so
they survive a container being recreated; the file is rotated at 2 MB, keeping
`.1` and `.2`. The Console reads these files when the Activity section loads or
refreshes, reading only what was appended since the last read, and shows the
newest 5,000 entries. The
same lines also appear as `[FLS-GM-Gate]` in the map's container log.

For each player, the page shows the state since their latest GM grant:

* **Server** (solid tags): no stamina cost, no power cost, infinite ammo and
  infinite ammo without reload, read from the server at the player's last
  command and updated by the gate's own switch lines. God mode too: `God`
  takes no argument and flips, so the gate reads the character's
  `bCanBeDamaged` before and after the command.
* **As last set** (dashed tags): Fly, Ghost, Demigod and other switches,
  worked out from the commands sent. God shows here only for a map whose gate
  predates the God read-back. The game can clear these without a command, for
  example on death or map travel; the God read-back is also only as fresh as
  the last `God` command.

**Recent GM commands** groups rows under a header per day (Today, Yesterday,
then the date); hovering a time shows the full timestamp in your time zone.
Each `God` row says what the gate read: turned on, turned off, no change (the
command did nothing) or not read (no character).

A removal, a refused command or a new grant ends the earlier state. An offline
player shows nothing active.

**Not seen:** actions that never reach `CanServerExec`, such as the game's own
admin panel buttons or cheats that call their own server functions.

## Security

* The gate checks the player's FLS ID (as the server knows it, not as the
  client reports it) against the allow-list when they ask for GM rights and on
  every GM command. A removed player is demoted with their next command and the
  gate's own switches are turned off; no restart is needed. Switches the game
  applied (God mode, Fly and the like) stay on until the player logs out, so
  when the removed player is online the Console offers to kick them
  (`POST /api/players/<FLS ID>/kick`).
* The game's admin password is never accepted while the gate is loaded.
* The endpoints are owner-only Settings scopes, never reachable with an API key
  or an addon.

## Changes

* **Dune Pulse build:** taken from upstream PR #429 without the UE4SS client,
  its download and the command relay (`/api/gm-relay/*`). The relay's Commands
  section was replaced by Activity.
* **God read-back and day headers:** the gate logs God's before and after
  state, which replaces the inferred God tag; the command list gained day
  headers. Needs a map restart to load the new gate.
* **PR #429's activity file:** the gate writes `fls-gm-activity.jsonl` instead
  of the console reading container logs, with per-player log limits; God
  read-back and day headers were carried over, and refused elevations share
  the strangers' limit. History read from container logs before this was not
  carried over.
* **Client package beside Dune Pulse:** Player setup offers PR #429's client
  package (UE4SS mod, ZIP download and setup notes) next to Dune Pulse. The
  gate is unchanged; it serves both.
* **Setup notes in the ZIP:** `pack` adds `CLIENT-SETUP-EN.md` at the ZIP's
  root, and an edit to the notes rebuilds the ZIP. Player setup shows the
  notes formatted rather than as raw markdown.
