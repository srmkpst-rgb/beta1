# Realtime delivery

The authenticated Socket.IO connection uses the same origin and session cookie as Express. The server sends a full authorized `snapshot` on connection and a top-level `patch` containing changed fields on later commits. Patches are compared against each socket's previous authorized view. A public land change replaces the small ownership array. Province geometry ships in the built assets once. The client keeps ID-indexed geography and derives marker maps from the authorized snapshot.

Public fields cover new countries, cities, ownership, occupation, relations, war declarations, activation, battle sites and settlement. Armies, moves, balances, queues, research, tutorial state, notifications and trade offers are filtered per viewer. Opponents can see a battle marker without learning the exact unit mix. No mutation is accepted over Socket.IO.

The server reconciles on startup, valid commands, connections, state requests and due events. Connected countries receive presence and resource checkpoints approximately once a minute. The browser estimates seconds and income between updates using elapsed monotonic time, then replaces estimates with server values. The map redraws on camera changes, selection, visible state changes or moving formations. Terrain is cached across frames.

On reconnect the first event is a fresh snapshot. Returning to a visible tab also refreshes the state. The command response includes a complete authorized view so an order has immediate feedback. A stale version prompts a refresh. Persistent dispatches preserve recent history if a socket was offline. There is no external push service.
