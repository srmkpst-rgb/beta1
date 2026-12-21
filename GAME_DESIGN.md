# Sovereign • game design

This is the source of truth for the Meridian ruleset. Exact tunable parameters are in [shared/config.ts](../shared/config.ts). Change the rules and their tests together.

## The world

One student or friend governs one independent country. No teams share a treasury or orders. A single persistent continent has 144 provinces. The server assigns up to 24 starting triples, each with a capital. Unassigned triples are reserved. The other 72 provinces begin as neutral expansion space. New nations have 12 hours without offensive war in either direction. There is no elimination or instant win. The group defines its own political objectives.

Use the political map for ownership, control, flags, cities, armies, routes and active fronts. The terrain layer reduces political tint. A plus on neighboring neutral land indicates a possible claim. A striped province has a foreign occupier. The crown identifies the capital. A crossed-swords marker means combat is underway. The flag count is the number of your stationary formations. Select a province for details and follow its country banner to diplomacy. Your exact strengths, jobs, offers and balances are private.

## First session

1. Create a country and visit its capital. Build a Farm, queue a Power Plant and add Barracks under Defense.
2. Choose a research branch. The initial slot operates independently of construction.
3. Inspect a neutral neighbor. Claiming spends treasury and political power. A successful claim expands your legal border. Found cities on controlled land to open additional construction lanes.
4. Open Military and train Infantry after the Barracks finish. Units join a guard automatically. Split, merge or rename idle formations as desired.
5. Search Diplomacy to inspect other countries, offer a trade or request a pact. Read Dispatches for returning-player history. First orders can be dismissed permanently.

## Time contract

The browser submits intentions. Only the server chooses timestamps, costs, eligibility and results. Work has a fixed duration at start. The world advances offline, including when a server is restarted. Income accumulates for up to 24 hours after last presence. Returning resumes income going forward. Work never earns retroactive speed or production bonuses. A job that can pay starts at the first eligible instant, including between visits. The oldest order in each lane has priority.

## Government and development

The economy has money, food, steel, oil, manpower and political power. Energy is a capacity. Cities have population and local industry. Infrastructure increases population. Five levels of buildings, reversible city specializations and 28 technologies support different strategies. Upkeep pressure comes from administrative expense, marginal taxation, higher claim and war costs, power demand and logistics. See [economy](ECONOMY.md), [buildings](BUILDINGS.md) and [research](RESEARCH.md).

## International play

Trade is a single exchange on acceptance. Pacts require consent. Defensive and full allies receive optional invitations from original leaders. There are no automatic call chains. Every declaration requires exactly 60 minutes of mobilization. Countries may prepare and reposition at home during this hour. No invasion order is legal before activation.

Combat is abstract and resolves on the server. Supply, organization, terrain, army mix, defenses, research and timely reinforcements matter. Victory establishes occupation while preserving legal ownership. An occupied capital carries severe temporary penalties but is never transferable. Peace can restore borders, award eligible occupied land, or settle a reparations goal. See [diplomacy](DIPLOMACY.md) and [war](WAR_AND_COMBAT.md).

## Operational boundaries

One private world per database schema. Deploy one service instance. This version has ground forces, deterministic battles, bilateral relations and a finite map. It omits AI rulers, player chat, real-money systems, and persistent client-side credentials. The admin can moderate accounts and names. There is no admin resource-grant or fast-forward command.
