# patches/fls-gm-gate: FLS-gated GM gate (dune2 test build)

Server half of the in-game admin path that Dune Pulse's admin panel uses
(route B). An opt-in `LD_PRELOAD` shim for the Linux dedicated server: it grants
`Server_TryElevatePlayerPermissions` and lets GM commands through only for
players whose FLS ID is on `runtime/container/fls-gm-whitelist.txt`.

Taken from upstream PR #429 (Red-Blink/dune-awakening-selfhost-docker, by
Prophet). The PR's UE4SS client and overlay (`client/`) are kept as a second
client beside Dune Pulse. Left out: the command relay, the shipped
`offsets.conf`, and the root systemd guard (`install-safeguard.sh`),
which re-injects the preload and restarts the server. The gate records each GM
command, grant, refusal and switch as one JSON line in the map's
`Saved/Logs/fls-gm-activity.jsonl`, which the console's GM Console → Activity
section reads ([docs](../../docs/console/GM-INGAME-CONSOLE.md)). Added on this
build: God's state before and after a `God` command, read from the character's
`bCanBeDamaged` (`{"type":"god","before":…,"after":…}`, and
`GOD FLS=… before=1|0|? after=1|0|?` in the container log), and refused
elevations limited like other strangers' lines.

## Enable

1. `patches/fls-gm-gate/build-and-stage.sh` builds the `.so` in `ubuntu:24.04`
   and stages it and a template whitelist into `runtime/container/`.
2. Add one FLS ID per line to `runtime/container/fls-gm-whitelist.txt`. It is
   re-read on each request, so edits need no restart.
3. Restart a map. `run-server.sh` loads the gate whenever the `.so` is staged.
   Check `docker logs <map container> | grep FLS-GM-Gate`.

## Disable

Delete `runtime/container/libdune_fls_gm_gate.so` and restart the maps.

While the gate is loaded, the game's own admin-password login is ignored.
