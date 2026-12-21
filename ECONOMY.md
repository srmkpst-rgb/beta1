# Economy and offline progress

| Reserve | Initial stock | Base per hour | Additional income |
|---|---:|---:|---|
| Money | 10,000 | 120 | Tax, commercial centers and territory |
| Food | 2,500 | 55 | Farms and plains |
| Steel | 1,200 | 22 | Mills, mountains and hills |
| Oil | 500 | 10 | Refineries and desert |
| Manpower | 1,000 | 12 | Population |
| Political power | 100 | 4 | Administration research |

Local sources operate only on unoccupied owned land. Population contributes one money per 500 residents and one manpower per 4,000 per hour, rounded down. Capitals start at 50,000 residents and new cities at 12,000. Infrastructure adds 4,000 residents per completed level. The capital adds 10% to its taxes and commerce.

Administration deducts 12 money per province above three per hour, capped at 75% of gross money. Each province above nine reduces remaining tax income by one percentage point, up to 25. Production technology and national efficiency apply after local bonuses and expenses. Rates round down at each percentage step. Stock never accrues negative debt. Recruitment and construction consume inputs when they start. There is no recurring unit upkeep.

The national grid starts at 16 energy. Generation below consumption reduces production efficiency to 75%. Capital occupation subtracts 15 more percentage points. Build more generation or recover the capital to restore output. Energy has no stockpile.

## Accounting

For each resource, add the saved integer remainder to hourly rate times eligible elapsed milliseconds. Divide by 3,600,000, add the integer quotient to stock and save the remainder. The eligible end is the earlier of the event time and last presence plus 24 hours. Advance the accounting timestamp even when the income cap has been reached.

If food production was 100/h from 10:00 to 12:00 and a farm then raised it to 205/h until 18:00, the account earns 200 + 1,230 = 1,430. Passive production stops after one day away. A level-five upgrade ending on the second day still finishes at its scheduled time. An affordable next job may start after the cap. An unfunded job waits for credit or resumed income.

## Expansion

Claims take 18 minutes and one claim may be active per country. For each owned province beyond the initial three, add 140 money and 2 political power to the starting price of 550 and 10. The target must touch a controlled, legally owned province and be unowned, unreserved and uncontested. A new city requires 1,600 money, 200 steel, 12 political power and 30 minutes. Each owned, controlled province can have at most one city.
