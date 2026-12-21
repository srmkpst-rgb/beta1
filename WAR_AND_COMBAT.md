# War and combat

## Declaration and activation

New countries are protected for 12 hours. The server rejects offensive declarations involving a protected country, duplicate enemies, partners already fighting together, pacts, truces, and declarations inside the six-hour attacker cooldown. For S total legal provinces of the two leaders and N declarations by the aggressor in the previous day, charge 900 + 70S money before Diplomacy discounts, and 20 + 8N + 2 floor(S/5) political power.

The server records MOBILIZING and the two leaders in the same transaction that debits the cost. The activation deadline equals declaration time plus exactly 3,600,000 milliseconds. No speed modifier affects this duration. Both leaders get dispatches. Only original eligible allies receive calls. Preparation, home movement, training, building, research and income continue. Enemy orders are rejected with MOBILIZATION NOT COMPLETE, even when an early march would arrive after activation.

At the deadline the status becomes ACTIVE. Every command reconciles first. A delayed scheduler or sleeping browser never postpones the authoritative activation instant. Clients display an approximate countdown until they receive the authoritative update.

## Battles and control

An invading formation starts a persisted battle on arrival. The initial duration is three minutes plus 20 seconds per committed unit. Additional arrivals at the same battle can reinforce before resolution. Defenders include idle local formations and an abstract provincial garrison of three plus one per 10,000 local residents for a friendly city. The server resolves ties for the defender.

- Attack and defense sum the corresponding counter statistics, then incorporate technology, supply, organization, capital penalties, terrain and unit mix.
- Fortifications add 25 percentage points per level to terrain defense. Each attacking artillery counter offsets 12 points of that bonus, floored at zero. Fortress specialization adds 30 points.
- Winners lose 18% of units rounded down per formation. Losers lose 55% rounded up. Depleted formations disappear. Organization drops to 80 or 50 respectively and recovers after a 15-minute base rest adjusted for supply.
- The map retains legal ownership and records occupation separately. Liberation clears occupation. Occupied sources cease contributing. A captured capital adds national penalties of 15 percentage points to production, 10% to combat organization and 10 percentage points to research speed. The country remains playable.

## Score and peace

A positive net score favors the attacking side. A battle grants 5 points. Active occupations grant 7 for ordinary land, 12 for a city or 30 for a capital. The appropriate goal adds 8 for qualifying border or territorial occupations, or for battle wins in a reparations war. Liberation removes the occupation component.

Any participant can initiate a peace discussion. Allies can suggest status quo to their own leader. Forwarding that suggestion sends it to the opposing leader. Both leaders must agree to end the war.

- **Status quo** restores legal borders. It can be accepted during mobilization.
- **Border conquest** can transfer a noncapital province occupied by the recipient, owned by the other leader and adjacent to the recipient's legal territory.
- **Territorial conquest** allows one similarly occupied noncapital province without the border condition.
- **Reparations** requires the paying leader to have 1,200 money at both checks.

Material terms require an active war and at least 10 net points for the beneficiary. A leader may demand or concede. On settlement the server ends battles, cancels hostile moves, clears occupations, transfers the agreed province and city or payment, cancels work on a transferred site, repatriates affected units, removes pending conflict offers and imposes six-hour truces across sides. A settlement cannot execute twice.
