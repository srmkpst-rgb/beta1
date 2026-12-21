import { useState } from 'react'
import { Swords, Shield, Navigation, ChevronRight } from 'lucide-react'
import { type View, provinces, terrain, type War } from '../shared/model'
import { RULES as R, types, terrains, terms } from '../shared/config'
import { count, load, org, control, enemies, travel, score, side } from '../shared/rules'
import { useGame, Block, Price, Action, Place, Row, Value, human, timer, Queue } from './ui'
function Formation({ a }: { a: View['armies'][number] }) {
  const { v, me, now } = useGame()
  const [name, setName] = useState(a.name),
    [split, setSplit] = useState('New Guard')
  const here = provinces[a.at]
  const battle = v.combats.find((b) => b.id === a.battle)
  const merge = v.armies.filter(
    (t) => t !== a && t.at === a.at && !t.battle && !t.move && count(t) + count(a) <= R.stackLimit
  )
  return (
    <div className="entry">
      <div className="spread">
        <h4>
          <Shield />
          {a.name}
        </h4>
        <small>
          {count(a)} / {R.stackLimit}
        </small>
      </div>
      <div className="spread">
        <Place id={a.at} />
        <span className={a.supply ? 'bad' : 'gain'}>{['Good', 'Low', 'Critical'][a.supply]} supply</span>
      </div>
      <p>
        {types
          .filter((t) => a.units[t])
          .map((t) => t + ' ×' + a.units[t])
          .join(' · ')}
      </p>
      <Row label="Organization">
        {org(a, now)}% · Load {load(a)}
      </Row>
      {a.move ? (
        <div className="notice">
          <Navigation />
          {provinces[a.move.destination].name} · {timer(a.move.arrivesAt - now)}
        </div>
      ) : battle ? (
        <div className="notice">
          <Swords />
          {provinces[battle.at].name} · {timer(battle.ends - now)}
        </div>
      ) : (
        <>
          <details>
            <summary>
              Move or attack <ChevronRight size={16} />
            </summary>
            {here.adj.map((i) => {
              const target = control(v.land[i])
              const war = v.wars.find((w) => target && enemies(w, me.id, target))
              const home = target === me.id
              const allowed =
                home ||
                (war?.status === 'ACTIVE' &&
                  side(war, v.land[i].owner!) &&
                  (!v.land[i].warId || v.land[i].warId === war.id))
              return (
                <div className="route" key={i}>
                  <div className="spread">
                    <Place id={i} />
                    <small>{v.countries.find((c) => c.id === target)?.tag ?? 'Neutral'}</small>
                  </div>
                  <p>
                    {terrain(i)} · +{terrains[terrain(i)].def - 100}% defense ·{' '}
                    {human(
                      travel(
                        a,
                        i,
                        v.own.find((c) => c.id === a.at),
                        me.tech,
                        a.supply
                      )
                    )}
                  </p>
                  <Action
                    tone={'wide ' + (home ? '' : allowed ? 'danger' : '')}
                    disabled={!allowed}
                    a={{ type: 'move', id: a.id, at: i }}
                    confirm={home ? undefined : 'Attack ' + provinces[i].name + '?'}
                  >
                    {home
                      ? 'Move here'
                      : allowed
                        ? 'Attack'
                        : war?.status === 'MOBILIZING'
                          ? 'Mobilizing'
                          : target
                            ? 'No active war'
                            : 'Claim first'}
                  </Action>
                </div>
              )
            })}
          </details>
          <details>
            <summary>Organize army</summary>
            <div className="line">
              <input
                aria-label="Army name"
                value={name}
                maxLength={24}
                onChange={(e) => setName(e.target.value)}
              />
              <Action a={{ type: 'rename', id: a.id, name }} disabled={name === a.name || name.length < 2}>
                Rename
              </Action>
            </div>
            {count(a) > 1 && (
              <>
                <label>
                  Detach one unit into
                  <input value={split} onChange={(e) => setSplit(e.target.value)} maxLength={24} />
                </label>
                <div className="wrap">
                  {types
                    .filter((t) => a.units[t])
                    .map((item) => (
                      <Action
                        key={item}
                        a={{ type: 'split', id: a.id, item, name: split }}
                        disabled={split.length < 2}
                      >
                        Split {item}
                      </Action>
                    ))}
                </div>
              </>
            )}
            {merge.map((b) => (
              <Action key={b.id} a={{ type: 'merge', id: a.id, other: b.id }}>
                Merge {b.name}
              </Action>
            ))}
          </details>
        </>
      )}
    </div>
  )
}
export function MilitaryPanel() {
  const { me, v, go, selected, now } = useGame()
  const training = v.jobs.filter((j) => j.kind === 'train')
  const battles = v.combats.filter((b) => v.wars.some((w) => w.id === b.warId && side(w, me.id)))
  const armies = [...v.armies].sort((a, b) => Number(b.at === selected) - Number(a.at === selected))
  return (
    <>
      <Row label="Manpower">
        <Value k="manpower" n={me.stock.manpower} />
      </Row>
      <p>
        Train units in a city. They join a local formation or create a new guard. Roads and depots extend
        supply.
      </p>
      <button className="primary wide" onClick={() => go('Cities', me.capital, 'Training')}>
        Open military production
      </button>
      {battles.length > 0 && (
        <Block title="Live battles">
          {battles.map((b) => (
            <Row key={b.id} label={<Place id={b.at} />}>
              {timer(b.ends - now)}
            </Row>
          ))}
        </Block>
      )}
      {training.length > 0 && (
        <Block title="Training">
          <Queue jobs={training} />
        </Block>
      )}
      <Block title={'Armies · ' + armies.length}>
        {armies.length ? (
          armies.map((a) => <Formation key={a.id} a={a} />)
        ) : (
          <p>Build Barracks under Defense, then train Infantry.</p>
        )}
      </Block>
    </>
  )
}
export function WarCard({ w }: { w: War }) {
  const { me, v, now } = useGame()
  const [concede, set] = useState(false)
  const n = (i: number) => v.countries.find((c) => c.id === i)!
  const team = side(w, me.id),
    leader = [w.attacker, w.defender].includes(me.id)
  const to = leader ? (team === 1 ? w.defender : w.attacker) : team === 1 ? w.attacker : w.defender
  const points = score(w, v.land, v.cities, v.countries)
  const winner = concede ? to : me.id,
    loser = concede ? me.id : to
  const demand =
    leader && team && points * team * (concede ? -1 : 1) >= R.demandScore && w.status === 'ACTIVE'
  const held = v.land.filter((p) => p.warId === w.id)
  const eligible = held.filter(
    (p) =>
      p.owner === loser &&
      p.occupier === winner &&
      p.id !== n(loser).capital &&
      (w.goal === 'Territorial conquest' ||
        (w.goal === 'Border conquest' && provinces[p.id].adj.some((i) => v.land[i].owner === winner)))
  )
  const pending = v.offers.some((o) => o.from === me.id && o.kind === 'Peace' && o.warId === w.id)
  const offer = (term: (typeof terms)[number], province?: number) => ({
    type: 'peace' as const,
    term,
    warId: w.id,
    to,
    concede,
    province,
  })
  return (
    <div className="war">
      <small>
        <Swords size={16} /> War declared · {w.goal}
      </small>
      <h4>
        {n(w.attacker).name} vs {n(w.defender).name}
      </h4>
      <div className="notice">
        {w.status === 'MOBILIZING' ? 'Mobilization · ' + timer(w.activeAt - now) : 'Active war'}
      </div>
      <Row label="Attacker score">
        {points > 0 ? '+' : ''}
        {points}
      </Row>
      <div className="balance">
        <div
          style={{
            width: Math.max(0, Math.min(100, 50 + points / 2)) + '%',
            background: n(w.attacker).color,
          }}
        />
      </div>
      <p>
        Battles {w.points} · Occupation {points - w.points}. Negative favors defenders. Battle +5, land +7,
        city +12, capital +30, goal +8.
      </p>
      {w.participants.map((p) => (
        <Row key={p.countryId} label={(p.side === 1 ? '▲ ' : '▼ ') + n(p.countryId).tag}>
          {p.reason}
        </Row>
      ))}
      {v.combats
        .filter((b) => b.warId === w.id)
        .map((b) => (
          <Row key={b.id} label={<Place id={b.at} />}>
            Battle · {timer(b.ends - now)}
          </Row>
        ))}
      {held.map((p) => (
        <Row label={<Place id={p.id} />} key={p.id}>
          Held by {n(p.occupier!).tag}
        </Row>
      ))}
      {team && (
        <details>
          <summary>
            {leader ? 'Propose peace to ' : 'Ask your leader for peace · '}
            {n(to).tag}
          </summary>
          <p>
            {!leader ? 'Your leader must forward the proposal. ' : ''}Acceptance by both leaders ends this war
            for everyone. Occupations revert except agreed transfers. Pending work on transferred land is
            canceled.
          </p>
          <Action a={offer('Status quo')} disabled={pending}>
            Status quo
          </Action>
          {leader && (
            <>
              <div className="tabs">
                <button className={!concede ? 'active' : ''} onClick={() => set(false)}>
                  Demand
                </button>
                <button className={concede ? 'active' : ''} onClick={() => set(true)}>
                  Concede
                </button>
              </div>
              {!demand ? (
                <p>
                  Requires {R.demandScore} points for {n(winner).tag}.
                </p>
              ) : w.goal === 'Reparations' ? (
                <>
                  <Price cost={{ money: R.reparations }} />
                  <Action
                    a={offer('Reparations')}
                    disabled={pending || (concede && me.stock.money < R.reparations)}
                  >
                    Propose reparations
                  </Action>
                </>
              ) : eligible.length ? (
                eligible.map((p) => (
                  <Action key={p.id} a={offer('Transfer', p.id)} disabled={pending}>
                    Transfer {provinces[p.id].name} to {n(winner).tag}
                  </Action>
                ))
              ) : (
                <p>No eligible occupation. Capitals are protected from transfer.</p>
              )}
            </>
          )}
          {pending && <p>Awaiting reply.</p>}
        </details>
      )}
    </div>
  )
}
