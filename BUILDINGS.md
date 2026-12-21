# Cities and construction

A city has one construction lane with five slots total. A military facility also has its own production lane. New orders enter the back. The first job that reaches the head starts if the country can pay. Otherwise it displays a blocked status and prevents later jobs passing it automatically. The engine computes the earliest affordable millisecond across all missing inputs and re-evaluates after rate changes or trades. A blocked job can be canceled. Waiting jobs for different buildings can swap places. Removing a waiting level renumbers later upgrades of that building and recalculates their costs. Started work is committed.

Base duration by level is 4 minutes, 18 minutes, 110 minutes, 520 minutes and 1,360 minutes. For target level L, both prices below multiply by L squared. Energy and output are per level.

| Structure | Money | Steel | Grid change | Purpose |
|---|---:|---:|---:|---|
| Farm | 230 | 35 | −1 | +105 food/h |
| Commercial Center | 380 | 50 | −2 | +170 money/h |
| Power Plant | 440 | 80 | +25 | Grid capacity |
| Steel Mill | 400 | 80 | −4 | +52 steel/h |
| Oil Refinery | 510 | 100 | −5 | +32 oil/h |
| Civilian Factory | 550 | 85 | −3 | +6% local build speed |
| Infrastructure | 320 | 65 | −1 | +8% march speed from city, population and range |
| Logistics Hub | 450 | 80 | −2 | +2 supply range |
| Research Center | 600 | 85 | −3 | +4% national research speed |
| Barracks | 270 | 50 | −1 | Infantry |
| Military Factory | 560 | 95 | −3 | Mechanized |
| Vehicle Plant | 720 | 150 | −5 | Armor |
| Artillery Works | 510 | 90 | −4 | Artillery |
| Air Defense Complex | 480 | 90 | −3 | Air Defense |
| Fortifications | 390 | 95 | −1 | +25% defensive strength |

Duration in milliseconds rounds up after multiplying base by 100 and dividing by 100 plus the combined speed bonus, capped at +60%. Capital construction gets +15%. Add local Civilian Factory levels and Industry research. Military facilities unlock production at level one. Each additional level adds 6% training speed for its unit type. Occupation blocks new local orders and pauses unpaid lane heads. Paid jobs retain their due times.

## Specialization

A change costs 400 money and 5 political power. General is neutral. Industrial increases steel and oil, Commercial increases money, Military speeds training, Research contributes national research speed, Fortress improves local defense, and Agricultural increases farm food. The specialty bonus is 30%. Roles are reversible. Capital status survives changes.
