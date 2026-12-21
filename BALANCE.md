# Balance reference

The authoritative tuning file is [shared/config.ts](../shared/config.ts). Use [GAME_DESIGN.md](GAME_DESIGN.md) for rules and the focused documents for examples.

| Configuration | Controls |
|---|---|
| RULES.provinces, zones, seed | Geometry generator inputs |
| initial, RULES.baseIncome | Starting reserves and hourly base |
| RULES.capital, occupation, protection, passiveCap | Capital, war and offline rules |
| RULES.energyBase, deficitEfficiency, adminPer, maxAdministration, taxThreshold | National limits |
| RULES.founding, claimBase, claimStep, specialty, population | Growth, roles and expansion |
| structures, buildingCost, RULES.buildMinutes, queue, maxSpeed | Prices, output and lane speed |
| techs, techCost, techBonus, RULES.techMinutes | Branches, effects and tier costs |
| units, terrains, RULES.supply, stackLimit, range | Combat counters, travel and logistics |
| RULES.declaration, pactCooldown, warCooldown, score, reparations | Diplomacy and wars |
| RULES.WAR_MOBILIZATION_MINUTES | Fixed at 60 for this ruleset |

Use shared/rules.ts for shared formulas, server/base.ts for production and supply, and server/combat.ts for battlefield resolution. Future tuning should include tests and matching copy updates. Existing paid jobs preserve committed finish timestamps. A production balance change should first reconcile the world at the old rates, then deploy the new rules promptly or add a versioned effective-time migration. Never regenerate live terrain as part of an ordinary balance patch.
