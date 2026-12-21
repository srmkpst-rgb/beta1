import { useState } from 'react'
import {
  Wheat,
  Building2,
  Zap,
  Anvil,
  Droplet,
  Factory,
  Route,
  Warehouse,
  FlaskConical,
  Tent,
  Shield,
  Truck,
  Crosshair,
  RadioTower,
  Castle,
  Crown,
  Lock,
  Check,
  ChevronRight,
  MapPin,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { provinces, terrain, type City } from '../shared/model'
import {
  RULES as R,
  structures,
  terrains,
  resources,
  labels,
  buildings,
  buildingCost,
  branches,
  techs,
  techBonus,
  techCost,
  effects,
  types,
  units,
  roles,
  roleEffect,
  type Building,
  type Branch,
} from '../shared/config'
import {
  claimPrice,
  canPay,
  duration,
  count,
  territory,
  control,
  travel,
  enemies,
  side,
} from '../shared/rules'
import {
  useGame,
  Block,
  Flag,
  Price,
  Value,
  Action,
  Place,
  Row,
  fmt,
  short,
  signed,
  human,
  timer,
  Queue,
  Tasks,
  icons,
} from './ui'
const symbols = [
  Wheat,
  Building2,
  Zap,
  Anvil,
  Droplet,
  Factory,
  Route,
  Warehouse,
  FlaskConical,
  Tent,
  Shield,
  Truck,
  Crosshair,
  RadioTower,
  Castle,
]
function localEnergy(city: City) {
  let power = 0
  for (const b of buildings) power -= structures[b][3] * (city.buildings[b] ?? 0)
  return power
}
export function ProvincePanel() {
  const { v, me, selected, go, inspect } = useGame(),
    p = provinces[selected],
    l = v.land[selected],
    t = terrains[terrain(selected)]
  const owner = v.countries.find((n) => n.id === l.owner),
    occupier = v.countries.find((n) => n.id === l.occupier)
  const [name, set] = useState(p.name)
  const city = v.cities.find((c) => c.id === selected),
    mine = l.owner === me.id,
    capital = owner?.capital === p.id
  const claim = v.jobs.find((j) => j.kind === 'claim'),
    cost = claimPrice(v.land, me.id)
  const adjacent = p.adj.some((i) => v.land[i].owner === me.id && !v.land[i].occupier)
  const arrivals = v.armies.filter((a) => p.adj.includes(a.at) && !a.move && !a.battle)
  const target = control(l),
    war = v.wars.find((w) => target && enemies(w, me.id, target))
  const attack = war?.status === 'ACTIVE' && side(war, l.owner!) && (!l.warId || l.warId === war.id)
  const armies = v.armies.filter((a) => a.at === p.id),
    founding = v.jobs.filter((j) => j.kind === 'found' && j.at === p.id)
  return (
    <>
      <div className={'scene ' + p.terrain}>
        <div className="ridge" />
        <div className="woods" />
        <div className="landmark">{capital ? <Crown /> : city ? <Castle /> : <MapPin />}</div>
        <div>
          <small>
            {capital ? 'National capital' : city ? 'City' : p.terrain} · {String(p.id + 1).padStart(3, '0')}
          </small>
          <h2>{city?.name || p.name}</h2>
        </div>
      </div>
      {owner ? (
        <button className="countryRow wide" onClick={() => inspect(owner.id)}>
          <Flag n={owner} />
          {owner.name}
          <ChevronRight size={17} />
        </button>
      ) : (
        <Row label="Sovereignty">{p.zone ? 'Starter reserve' : 'Neutral'}</Row>
      )}
      {occupier && <p className="bad">Occupied by {occupier.name}</p>}
      {mine && city && (
        <>
          <button className="primary wide" onClick={() => go('Cities', p.id)}>
            Manage city <ChevronRight size={17} />
          </button>
          <Row label="Population">{fmt(v.own.find((c) => c.id === p.id)!.population)}</Row>
          <Row label="Province">{p.name}</Row>
          <Queue jobs={v.jobs.filter((j) => j.at === p.id && j.kind === 'build' && !!j.startedAt)} />
        </>
      )}
      {!owner && !p.zone && (
        <Block title="Peaceful expansion">
          {claim ? (
            <Queue jobs={[claim]} />
          ) : (
            <>
              <Price cost={cost} time={R.claimTime} />
              <Action
                a={{ type: 'claim', at: p.id }}
                disabled={!adjacent || !canPay(me.stock, cost)}
                tone="primary wide"
              >
                {adjacent ? 'Claim province' : 'Requires adjacent territory'}
              </Action>
            </>
          )}
        </Block>
      )}
      {mine && !city && !occupier && (
        <Block title="Found a city">
          {founding.length ? (
            <Queue jobs={founding} />
          ) : (
            <>
              <label>
                City name
                <input value={name} maxLength={24} onChange={(e) => set(e.target.value)} />
              </label>
              <Price cost={R.founding} time={R.foundTime} />
              <Action
                tone="primary wide"
                a={{ type: 'found', at: p.id, name }}
                disabled={name.length < 2 || !canPay(me.stock, R.founding)}
              >
                Found city
              </Action>
            </>
          )}
        </Block>
      )}
      {arrivals.length > 0 && (target === me.id || attack) && (
        <Block title={attack ? 'Attack province' : 'Move here'}>
          {arrivals.map((a) => (
            <div key={a.id} className="spread">
              <div>
                <b>{a.name}</b>
                <p>
                  {count(a)} units ·{' '}
                  {human(
                    travel(
                      a,
                      p.id,
                      v.own.find((c) => c.id === a.at),
                      me.tech,
                      a.supply
                    )
                  )}
                </p>
              </div>
              <Action
                a={{ type: 'move', id: a.id, at: p.id }}
                tone={attack ? 'danger' : ''}
                confirm={attack ? 'Attack ' + p.name + ' with ' + a.name + '?' : undefined}
              >
                {attack ? 'Attack' : 'Move'}
              </Action>
            </div>
          ))}
        </Block>
      )}
      <Block title="Province detail">
        <Row label="Terrain">{p.terrain}</Row>
        <Row label="Potential / h">
          <Value k={t.resource} n={p.potential} plus />
        </Row>
        <Row label="Defense">{signed(t.def - 100)}%</Row>
        <Row label="Travel time">{signed(t.move - 100)}%</Row>
        <Row label="Armor attack">{signed(t.armor - 100)}%</Row>
      </Block>
      {armies.length > 0 && (
        <Block title="Garrison">
          {armies.map((a) => (
            <Row key={a.id} label={a.name}>
              {count(a)} units
            </Row>
          ))}
          <button className="wide" onClick={() => go('Military', p.id)}>
            Army orders
          </button>
        </Block>
      )}
      <Tasks />
      <details>
        <summary>Adjacent provinces · {p.adj.length}</summary>
        <div className="wrap">
          {p.adj.map((i) => (
            <Place key={i} id={i} />
          ))}
        </div>
      </details>
    </>
  )
}
export function CountryPanel() {
  const { v, me, now, go, logout } = useGame()
  const tech = v.jobs.filter((j) => j.kind === 'research')
  return (
    <>
      <div className="banner" style={{ borderColor: me.color }}>
        <Flag n={me} big />
        <div>
          <small>
            {me.tag} · {v.user.display}
          </small>
          <h2>{me.name}</h2>
        </div>
      </div>
      {now < me.protectedUntil && (
        <div className="notice">
          <ShieldCheck />
          Protected · {timer(me.protectedUntil - now)}
        </div>
      )}
      <Tasks />
      <Block title="National overview">
        <Row label="Capital">{v.own.find((c) => c.id === me.capital)?.name}</Row>
        <Row label="Population">{fmt(v.own.reduce((s, c) => s + c.population, 0))}</Row>
        <Row label="Provinces">{territory(v.land, me.id).length}</Row>
        <Row label="Cities">{v.own.length}</Row>
        <Row label="Treasury / h">
          <Value k="money" n={v.economy!.rates.money} plus />
        </Row>
        <Row label="Building levels">
          {v.own.reduce((n, c) => n + Object.values(c.buildings).reduce((a, b) => a + b, 0), 0)}
        </Row>
        <Row label="Army strength">{v.armies.reduce((n, a) => n + count(a), 0)} units</Row>
        <Row label="Active pacts">
          {v.relations.filter((r) => r.kind !== 'Truce' && [r.a, r.b].includes(me.id)).length}
        </Row>
        <Row label="Wars">
          {v.wars.filter((w) => w.participants.some((t) => t.countryId === me.id)).length}
        </Row>
      </Block>
      <Block title="National modifiers">
        <Row label="Production efficiency">{v.economy!.efficiency}%</Row>
        {v.economy!.penalty ? (
          <p className="bad">Capital occupied · −15% efficiency, −10% organization and research.</p>
        ) : (
          <p>Capital bonuses · +15% construction, +10% training, research and local taxes.</p>
        )}
        {branches
          .filter((k) => me.tech[k])
          .map((k) => (
            <Row key={k} label={effects[k]}>
              +{techBonus[k] * me.tech[k]}%
            </Row>
          ))}
      </Block>
      <Block title="Research">
        {tech.length ? (
          <Queue jobs={tech} />
        ) : (
          <button onClick={() => go('Research')}>Choose technology</button>
        )}
      </Block>
      {v.user.admin && (
        <button className="wide" onClick={() => go('Admin')}>
          Administration
        </button>
      )}
      <button className="link wide" onClick={logout}>
        Sign out · {v.user.username}
      </button>
    </>
  )
}
export function EconomyPanel() {
  const { v, me } = useGame(),
    e = v.economy!
  return (
    <>
      <div className="notice">
        <Zap />
        Power grid · {signed(e.generated - e.used)} energy
      </div>
      <Row label="Production">{e.generated}</Row>
      <Row label="Consumption">{e.used}</Row>
      <progress max={Math.max(e.used, e.generated)} value={e.used} />
      <Row label="Efficiency">{e.efficiency}%</Row>
      {e.used > e.generated && <p className="bad">Energy deficit. Build a power plant.</p>}
      <Block title="Treasury & reserves" extra={<small>Net / hour</small>}>
        {resources.map((k) => {
          const Icon = icons[k]
          return (
            <div className={'meter ' + k} key={k}>
              <div className="spread">
                <b>
                  <Icon size={17} /> {labels[k]}
                </b>
                <strong>{fmt(me.stock[k])}</strong>
                <span className="gain">{signed(e.rates[k])}</span>
              </div>
              <i style={{ width: Math.min(100, (100 * e.rates[k] * 24) / (me.stock[k] || 1)) + '%' }} />
            </div>
          )
        })}
        <p>
          Bars show how much of each reserve one day of production would replace. Passive income stops after
          24 hours offline. Timed orders continue.
        </p>
      </Block>
      <Block title="Gross sources / h">
        {e.sources.map((s, i) => (
          <div className="source" key={i}>
            <b>{s.name}</b>
            <Price cost={s.amount} />
          </div>
        ))}
        <Row label="Administration / h">
          <Value k="money" n={-e.admin} />
        </Row>
        <p>
          Taxes, technology and efficiency modify gross yields. Construction and recruitment draw resources
          when work starts.
        </p>
      </Block>
    </>
  )
}
const effect = (b: Building, l: number) => {
  const [, , , , key, n] = structures[b]
  if (!l) return 'Unbuilt'
  if (types.some((t) => t === key)) return key + ' · +' + (l - 1) * n + '% speed'
  if (['money', 'food', 'oil', 'steel'].includes(key)) return '+' + n * l + ' ' + key + '/h'
  return '+' + n * l + (['energy', 'range'].includes(key) ? ' ' : '% ') + key
}
export function CitiesPanel() {
  const { v, selected, go, me, cityTab } = useGame()
  const city = v.own.find((c) => c.id === selected) ?? v.own[0],
    at = city.id,
    cap = me.capital === at
  const [tab, set] = useState(cityTab),
    [role, choose] = useState(city.role)
  const queue = v.jobs.filter((j) => j.at === at && j.kind === 'build'),
    mil = v.jobs.filter((j) => j.at === at && j.kind === 'train'),
    occupied = !!v.land[at].occupier
  const list = tab === 'Buildings' ? buildings.slice(0, 9) : buildings.slice(9)
  return (
    <>
      <select aria-label="City" value={at} onChange={(e) => go('Cities', Number(e.target.value), tab)}>
        {v.own.map((c) => (
          <option value={c.id} key={c.id}>
            {c.id === me.capital ? '♛ ' : ''}
            {c.name}
          </option>
        ))}
      </select>
      <div className="spread">
        <strong>
          {cap ? 'Capital · ' : ''}
          {city.role}
        </strong>
        <Place id={at} />
      </div>
      <div className="wrap">
        <span className="value">
          <Users size={16} />
          {short(city.population)}
        </span>
        <span className="value">
          <Route size={16} /> Lv {city.buildings.Roads ?? 0}
        </span>
        <Value k="energy" n={localEnergy(city)} plus />
      </div>
      {occupied && <p className="bad">Occupied. New orders unavailable.</p>}
      <Block
        title="Construction"
        extra={
          <small>
            {queue.length} / {R.queue}
          </small>
        }
      >
        {queue.length ? <Queue jobs={queue} /> : <p>No construction underway.</p>}
      </Block>
      {!!mil.length && (
        <Block title="Unit production">
          <Queue jobs={mil} />
        </Block>
      )}
      <div className="tabs">
        {['Buildings', 'Defense', 'Training', 'Role'].map((t) => (
          <button className={tab === t ? 'active' : ''} key={t} onClick={() => set(t)}>
            {t}
          </button>
        ))}
      </div>
      {tab === 'Role' ? (
        <>
          <p>Choose a reversible specialization. Capital bonuses remain in effect.</p>
          <select aria-label="Role" value={role} onChange={(e) => choose(e.target.value as typeof role)}>
            {roles.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
          <p>
            {role === 'General' ? '' : '+30% '}
            {roleEffect[roles.indexOf(role)]}
          </p>
          <Price cost={R.specialtyCost} />
          <Action
            a={{ type: 'specialize', at, role }}
            disabled={occupied || city.role === role || !canPay(me.stock, R.specialtyCost)}
            tone="wide primary"
          >
            Change role
          </Action>
        </>
      ) : tab === 'Training' ? (
        types.map((t) => {
          const u = units[t],
            ready = !!city.buildings[u.building],
            known = me.tech.Military >= u.tech
          const time = duration('train', 1, t, city, cap, me.tech, v.own, false),
            n = mil.filter((j) => j.item === t).length
          return (
            <div className="entry" key={t}>
              <div className="spread">
                <h4>{t}</h4>
                <small>
                  {n} / {R.queue}
                </small>
              </div>
              <p>
                Attack {u.attack} · Defense {u.defense} · Mobility {u.mobility} · Supply {u.load}
              </p>
              <Price cost={u.cost} time={time} />
              <Action
                a={{ type: 'train', at, item: t }}
                disabled={occupied || !ready || !known || n >= R.queue}
                tone="wide"
              >
                {!ready
                  ? 'Build ' + structures[u.building][0]
                  : !known
                    ? 'Requires Military ' + u.tech
                    : n >= R.queue
                      ? 'Queue full'
                      : n
                        ? 'Queue unit'
                        : 'Train ' + t}
              </Action>
            </div>
          )
        })
      ) : (
        list.map((b) => {
          const level = city.buildings[b] ?? 0,
            l = level + 1 + queue.filter((j) => j.item === b).length
          const Icon = symbols[buildings.indexOf(b)],
            max = l > R.buildMinutes.length
          return (
            <div className="entry" key={b}>
              <div className="spread">
                <h4>
                  <Icon />
                  {structures[b][0]}
                </h4>
                <small>Lv {level}</small>
              </div>
              <p>
                {effect(b, level)}
                {b === 'Roads' ? ' · +4k residents/level' : ''}
                {!max && <> → {effect(b, l)}</>}
              </p>
              {!max && (
                <>
                  <Price
                    cost={buildingCost(b, l)}
                    time={duration('build', l, b, city, cap, me.tech, v.own, false)}
                  />
                  <div className="spread">
                    <Value k="energy" n={-structures[b][3]} plus />
                    <Action a={{ type: 'build', at, item: b }} disabled={occupied || queue.length >= R.queue}>
                      {queue.length >= R.queue
                        ? 'Queue full'
                        : queue.length
                          ? 'Queue Lv ' + l
                          : l === 1
                            ? 'Build'
                            : 'Upgrade to ' + l}
                    </Action>
                  </div>
                </>
              )}
            </div>
          )
        })
      )}
    </>
  )
}
export function ResearchPanel() {
  const { v, me } = useGame(),
    [branch, set] = useState<Branch>('Economy')
  const labs = v.own.filter((c) => !v.land[c.id].occupier),
    slots = labs.some((c) => (c.buildings.Lab ?? 0) >= R.secondSlot) ? 2 : 1
  const active = v.jobs.filter((j) => j.kind === 'research')
  return (
    <>
      <div className="spread">
        <small>Research slots</small>
        <b>
          {active.length} / {slots}
        </b>
      </div>
      <Queue jobs={active} />
      <p>Complete tiers in sequence. A level {R.secondSlot} Research Center unlocks a second slot.</p>
      <div className="branches">
        {branches.map((b) => (
          <button key={b} className={b === branch ? 'active' : ''} onClick={() => set(b)}>
            {b}
            <span>{me.tech[b]}/4</span>
          </button>
        ))}
      </div>
      <div className="tree">
        {techs[branch].map((name, i) => {
          const level = i + 1,
            done = level <= me.tech[branch],
            running = active.some((j) => j.item === branch && j.level === level),
            locked = level > me.tech[branch] + 1
          const cost = techCost(level)
          return (
            <div key={name} className={'node ' + (done ? 'done' : locked ? 'locked' : 'available')}>
              <small>
                {done ? <Check size={15} /> : locked ? <Lock size={14} /> : <FlaskConical size={14} />} Tier{' '}
                {level} ·{' '}
                {done
                  ? 'Completed'
                  : running
                    ? 'Researching'
                    : locked
                      ? 'Requires ' + techs[branch][i - 1]
                      : 'Available'}
              </small>
              <h4>{name}</h4>
              <p>
                +{techBonus[branch]}% {effects[branch]}
                {branch === 'Military' &&
                  (level === 1 ? ' · Mechanized, artillery, air defense' : level === 2 ? ' · Armor' : '')}
                {branch === 'Logistics' && level % 2 === 0 ? ' · +1 supply range' : ''}
              </p>
              {!done && !running && (
                <Price
                  cost={cost}
                  time={duration(
                    'research',
                    level,
                    branch,
                    undefined,
                    true,
                    me.tech,
                    labs,
                    v.economy!.penalty
                  )}
                />
              )}
              {!done && !running && !locked && (
                <Action
                  a={{ type: 'research', item: branch }}
                  tone="primary wide"
                  disabled={active.length >= slots || !canPay(me.stock, cost)}
                >
                  Start research
                </Action>
              )}
            </div>
          )
        })}
      </div>
    </>
  )
}
