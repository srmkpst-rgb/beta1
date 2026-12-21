# Movement and logistics

Select an adjacent destination or use Military → Move or attack. Orders have exactly one graph edge. A march records origin, destination, start, arrival and the relevant war. Friendly marches and active-war attacks are legal. Neutral land requires a claim. A pact grants no free movement through a partner's territory. The engine rechecks the front on arrival. A changed target can cause a recall.

The base march takes six minutes. Multiply by destination terrain time, divide by the slowest counter's mobility factor, then divide by the combined origin infrastructure and Logistics speed factor and the supply factor. Round up to a millisecond. Each multiplier is expressed relative to 100. A dashed route and moving marker visualize the command. Server time determines arrival.

The server traces controlled paths to friendly, unoccupied cities. Shorter paths, roads, supply depots and Logistics tiers improve reach. The base range is two edges. Each infrastructure level adds one edge, each hub level two, and every second Logistics tier one. Mountains and heavy formations increase effective distance. A disconnected army is critical.

| State | Distance beyond effective range | Effectiveness |
|---|---|---:|
| Good | None | 100% |
| Low | 1–2 edges | 80% |
| Critical | Greater than 2 or disconnected | 55% |

Supply scales speed, attack and defense, and delays recovery of organization after battle. Units unable to legally remain after a battle or settlement withdraw to their capital or another controlled province. A formation with no safe destination disbands. This forced withdrawal is distinct from a player-issued march.
