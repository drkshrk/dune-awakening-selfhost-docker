# GM Console (experimental)

An opt-in, FLS-gated game-master toolkit for **self-hosted** Dune: Awakening
servers, in the Console under **Settings → GM Console**. It changes nothing
until an operator installs the server gate (`patches/fls-gm-gate/README.md`)
and authorizes players. Players use it in game through Dune Pulse.

## Sections

| Section | What it shows |
| :--- | :--- |
| **Status** (always on top) | Whether the server gate is installed, whether `run-server.sh` loads it, whether the live Hagga process has it, and how many players are authorized. |
| **Overview** | What the in-game GM interface unlocks and how access is gated. |
| **In-game panels** | The nine panel screenshots of the in-game GM interface. |
| **Player setup** | Points players to Dune Pulse on GitHub. |
| **Authorized players** | Add players by 16-character FLS ID; the Console checks the ID against the server and shows the character name first. List and remove entries; removing an online player offers to kick them too. |
| **Activity** | What each authorized player has switched on, and a log of recent GM commands across all maps. |

## Architecture

```
Web (SettingsPanel → GmIngameConsole)
  → /api/gm-console/status|whitelist|player-lookup
      → dune gm-console … (runtime/scripts/gm-console.sh)
  → /api/gm-console/activity
      → api/src/gmActivity.js: `docker logs` of each dune-server-* container
        → [FLS-GM-Gate] lines written by patches/fls-gm-gate
```

## Activity

The gate logs every command a player sends through `ServerExecRPC`, at the
server's `CanServerExec` check: allowed or refused, the player's FLS ID as the
server knows it, their GM level and the cheat modes in their controller's
cheat array. It also logs GM grants, refused elevations and removals.

The console reads these lines from every running map container once a minute
(and on page load when the last read is over 10 s old), and keeps them in
`runtime/generated/gm-activity.json` (last 5,000), so they survive a container
being recreated. The first read of a container covers its last seven days.

For each player, the page shows the state since their latest GM grant:

* **Server** (solid tags): no stamina cost, no power cost, infinite ammo and
  infinite ammo without reload, read from the server at the player's last
  command, and updated by the gate's own switch lines. God mode too: `God`
  takes no argument and flips, so the gate reads the character's
  `bCanBeDamaged` before and after the command (`GOD FLS=… before=… after=…`).
* **As last set** (dashed tags): Fly, Ghost, Demigod and other switches,
  worked out from the commands sent. God shows here only for a map whose gate
  predates the God read-back. The game can clear these without a command, for
  example on death or map travel; the God read-back is also only as fresh as
  the last `God` command.

**Recent GM commands** groups rows under a header per day (Today, Yesterday,
then the date); hovering a time shows the full timestamp in your time zone.
Each `God` row says what the gate read: turned on, turned off, no change (the
command did nothing) or not read (no character).

A removal, a refused command or a new grant (such as after map travel) ends
the earlier state. An offline player shows nothing active.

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
  or an addon. The gate caps its command lines at 40 per 10 seconds so a
  client cannot flood a map's log.

## Changes

* **Dune Pulse build:** taken from upstream PR #429 without the UE4SS client,
  its download and the command relay (`/api/gm-relay/*`). The relay's Commands
  section was replaced by Activity.
* **God read-back and day headers:** the gate logs God's before and after
  state, which replaces the inferred God tag; the command list gained day
  headers. Needs a map restart to load the new gate.
