import { useState, useEffect } from 'react'
import { Search, ScrollText, Handshake } from 'lucide-react'
import { type AdminData, type Offer, provinces } from '../shared/model'
import { RULES as R, resources, type Resource, pacts, goals, labels } from '../shared/config'
import { between, canPay, enemies, side, territory, warBlock, warPrice } from '../shared/rules'
import { useGame, Block, Price, Action, Place, Row, timer, Flag } from './ui'
import { WarCard } from './military'
import { api } from './auth'
function Proposal({ o }: { o: Offer }) {
  const { v, me, now } = useGame()
  const incoming = o.to === me.id
  const other = v.countries.find((c) => c.id === (incoming ? o.from : o.to))!
  const w = 'warId' in o ? v.wars.find((w) => w.id === o.warId) : null
  const suggestion = o.kind === 'Peace' && w && ![w.attacker, w.defender].includes(o.from)
  const blocked =
    (o.kind === 'Call' &&
      (me.protectedUntil > now ||
        w?.participants.some((p) => p.side !== o.side && v.relations.some(between(me.id, p.countryId))))) ||
    (o.kind === 'Trade' && !canPay(me.stock, o.want))
  return (
    <div className="entry">
      <small>
        {incoming ? 'From' : 'To'} {other.name} · {timer(o.expires - now)}
      </small>
      <h4>
        {o.kind === 'Pact'
          ? o.pact
          : o.kind === 'Call'
            ? 'Ally call · ' + (o.side === 1 ? 'Offense' : 'Defense')
            : o.kind + ' offer'}
      </h4>
      {o.kind === 'Trade' && (
        <>
          <p>Offered</p>
          <Price cost={o.give} />
          <p>Requested</p>
          <Price cost={o.want} />
        </>
      )}
      {suggestion && <p>Ally suggestion. Your approval forwards these terms to the opposing war leader.</p>}
      {o.kind === 'Peace' && (
        <p>
          {o.term}
          {o.term !== 'Status quo' &&
            ' · ' +
              (o.province != null ? provinces[o.province].name : R.reparations + ' money') +
              ' to ' +
              v.countries.find((c) => c.id === o.winner)?.name}
        </p>
      )}
      {w && (
        <p>
          {v.countries.find((c) => c.id === w.attacker)?.name} vs{' '}
          {v.countries.find((c) => c.id === w.defender)?.name}
        </p>
      )}
      {incoming && (
        <div className="line">
          <Action a={{ type: 'answer', id: o.id, accept: true }} tone="primary" disabled={!!blocked}>
            {o.kind === 'Call' ? 'Join war' : suggestion ? 'Forward terms' : 'Accept'}
          </Action>
          <Action a={{ type: 'answer', id: o.id, accept: false }}>
            {o.kind === 'Call' ? 'Stay neutral' : 'Decline'}
          </Action>
        </div>
      )}
      {incoming && blocked && <p className="bad">Check protection, pacts or available resources.</p>}
    </div>
  )
}
function Trade({ to }: { to: number }) {
  const { me, v } = useGame()
  const [give, setGive] = useState<Resource>('steel'),
    [want, setWant] = useState<Resource>('money')
  const [amount, setAmount] = useState(100),
    [ask, setAsk] = useState(500)
  const options = resources.map((r) => (
    <option value={r} key={r}>
      {labels[r]}
    </option>
  ))
  return (
    <details>
      <summary>One-time trade</summary>
      <label>
        Offer
        <div className="line">
          <select value={give} onChange={(e) => setGive(e.target.value as Resource)}>
            {options}
          </select>
          <input
            aria-label="Offer amount"
            type="number"
            min={1}
            value={amount || ''}
            onChange={(e) => setAmount(+e.target.value)}
          />
        </div>
      </label>
      <label>
        Request
        <div className="line">
          <select value={want} onChange={(e) => setWant(e.target.value as Resource)}>
            {options}
          </select>
          <input
            aria-label="Requested amount"
            type="number"
            min={1}
            value={ask || ''}
            onChange={(e) => setAsk(+e.target.value)}
          />
        </div>
      </label>
      <Action
        tone="wide"
        a={{ type: 'trade', to, give: { resource: give, amount }, want: { resource: want, amount: ask } }}
        disabled={
          amount < 1 ||
          ask < 1 ||
          !Number.isInteger(amount) ||
          !Number.isInteger(ask) ||
          amount > me.stock[give] ||
          give === want ||
          v.offers.some((o) => o.to === to && o.kind === 'Trade')
        }
      >
        Send trade
      </Action>
    </details>
  )
}
function Profile({ id }: { id: number }) {
  const { v, me, now, inspect } = useGame()
  const n = v.countries.find((t) => t.id === id)!,
    relation = v.relations.find(between(me.id, id))
  const cost = warPrice(v.land, [...v.wars, ...v.recent], now, me.id, id, me.tech.Diplomacy)
  const reason = warBlock(me, n, v.relations, [...v.wars, ...v.recent], now)
  const [goal, set] = useState<(typeof goals)[number]>(goals[0])
  const wars = v.wars.filter((w) => side(w, id))
  const hostile = wars.some((w) => enemies(w, me.id, id))
  return (
    <>
      <div className="banner" style={{ borderColor: n.color }}>
        <Flag n={n} big />
        <div>
          <small>
            {n.tag} · {hostile ? 'At war' : relation?.kind || 'Neutral'}
          </small>
          <h2>{n.name}</h2>
        </div>
      </div>
      <Row label="Provinces">{territory(v.land, id).length}</Row>
      {n.protectedUntil > now && <Row label="Protected">{timer(n.protectedUntil - now)}</Row>}
      {v.cities
        .filter((c) => c.countryId === id)
        .map((c) => (
          <Row label={(c.id === n.capital ? '♛ ' : '') + c.name} key={c.id}>
            <Place id={c.id} />
          </Row>
        ))}
      <details>
        <summary>Public relations</summary>
        {v.relations
          .filter((r) => [r.a, r.b].includes(id))
          .map((r) => {
            const i = r.a === id ? r.b : r.a
            return (
              <Row key={r.id} label={r.kind}>
                <button className="link" onClick={() => inspect(i)}>
                  {v.countries.find((c) => c.id === i)?.name}
                </button>
              </Row>
            )
          })}
        <p>{wars.length} ongoing wars</p>
      </details>
      {wars
        .filter((w) => !side(w, me.id))
        .map((w) => (
          <WarCard w={w} key={w.id} />
        ))}
      {!hostile && (
        <>
          <Trade to={id} />
          {!relation ? (
            <details>
              <summary>Offer a pact</summary>
              <p>
                Non-aggression blocks war. Defensive pacts call allies when attacked. Alliances also call them
                on offense. Joining is optional.
              </p>
              {pacts.map((pact) => (
                <Action
                  key={pact}
                  a={{ type: 'pact', to: id, pact }}
                  tone="wide"
                  disabled={v.offers.some((o) => o.kind === 'Pact' && o.to === id)}
                >
                  {pact}
                </Action>
              ))}
            </details>
          ) : relation.kind === 'Truce' ? (
            <Row label="Truce">{timer(relation.until - now)}</Row>
          ) : (
            <Action a={{ type: 'break', to: id }} confirm="End pact and begin a six-hour truce?" tone="wide">
              End {relation.kind}
            </Action>
          )}
          <details>
            <summary>Declare war</summary>
            <p>
              One hour of mobilization is mandatory. Only confirmed allies can opt in. Costs increase with
              size and recent wars.
            </p>
            <select aria-label="War goal" value={goal} onChange={(e) => set(e.target.value as typeof goal)}>
              {goals.map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
            <Price cost={cost} />
            <Action
              tone="danger wide"
              a={{ type: 'war', goal, to: id }}
              disabled={!!reason || !canPay(me.stock, cost)}
              confirm={'Pay declaration cost and mobilize against ' + n.name + '?'}
            >
              {reason || 'Declare war'}
            </Action>
          </details>
        </>
      )}
    </>
  )
}
export function DiplomacyPanel() {
  const { v, me, other, setOther } = useGame(),
    [query, set] = useState('')
  const countries = v.countries.filter(
    (n) => n.id !== me.id && (n.tag + ' ' + n.name).toLowerCase().includes(query.toLowerCase())
  )
  const target = countries.find((n) => n.id === other) ?? countries[0]
  const wars = v.wars.filter((w) => side(w, me.id))
  return (
    <>
      {wars.map((w) => (
        <WarCard w={w} key={w.id} />
      ))}
      {!!v.offers.length && (
        <Block title="Proposals">
          {v.offers.map((o) => (
            <Proposal key={o.id} o={o} />
          ))}
        </Block>
      )}
      {v.countries.length === 1 ? (
        <div className="empty">
          <Handshake />
          <h4>First on the atlas</h4>
          <p>
            Other countries will appear here when friends join this world. Share the game address privately to
            begin diplomacy.
          </p>
        </div>
      ) : (
        <>
          <div className="line">
            <Search size={18} />
            <input
              type="search"
              placeholder="Search country or tag"
              value={query}
              onChange={(e) => set(e.target.value)}
            />
          </div>
          {target ? (
            <>
              <select aria-label="Country" value={target.id} onChange={(e) => setOther(+e.target.value)}>
                {countries.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.tag} · {n.name}
                  </option>
                ))}
              </select>
              <Profile id={target.id} key={target.id} />
            </>
          ) : (
            <p>No matching country.</p>
          )}
        </>
      )}
    </>
  )
}
export function Dispatches() {
  const { v, go } = useGame()
  return (
    <>
      <div className="spread">
        <b>{v.notes.filter((n) => !n.read).length} unread</b>
        <Action a={{ type: 'read' }} disabled={!v.notes.some((n) => !n.read)}>
          Mark all read
        </Action>
      </div>
      {!!v.offers.length && (
        <button className="primary wide" onClick={() => go('Diplomacy')}>
          Review diplomacy
        </button>
      )}
      {v.notes.map((n) => (
        <div key={n.id} className={'entry ' + (!n.read ? 'unread' : '')}>
          <small>
            <ScrollText size={14} />
            {new Date(n.at).toLocaleString()}
          </small>
          <p>{n.text}</p>
        </div>
      ))}
    </>
  )
}
export function Admin() {
  const { v, toast, refresh } = useGame()
  const [data, set] = useState<AdminData>()
  const load = () =>
    api<AdminData>('admin')
      .then(set)
      .catch((e) => toast(e.message))
  useEffect(() => {
    void load()
  }, [])
  async function change(body: unknown) {
    try {
      await api('admin', body)
      await load()
      refresh()
    } catch (e) {
      toast((e as Error).message)
    }
  }
  if (!data) return <p>Checking access…</p>
  return (
    <>
      <Row label="World">
        {v.countries.length} nations · {data.jobs} orders
      </Row>
      <button className="wide" onClick={() => change({ type: 'registration', open: !data.open })}>
        {data.open ? 'Disable' : 'Enable'} registration
      </button>
      <button className="wide" onClick={() => change({ type: 'reconcile' })}>
        Reconcile world
      </button>
      <Block title="Accounts">
        {data.users.map((u) => (
          <div className="spread" key={u.id}>
            <span>
              {u.username} · {u.countryId || '—'}
            </span>
            <button
              disabled={u.role === 'ADMIN'}
              onClick={() => change({ type: 'suspend', userId: u.id, suspended: !u.suspended })}
            >
              {u.suspended ? 'Restore' : 'Suspend'}
            </button>
          </div>
        ))}
      </Block>
      <Block title="Name moderation">
        {[
          ...v.countries.map((n) => ({ ...n, type: 'country' })),
          ...v.cities.map((n) => ({ ...n, type: 'city' })),
        ].map((t) => (
          <Row label={t.type + ' · ' + t.name} key={t.type + t.id}>
            <button
              onClick={() => {
                const name = prompt('New name', t.name)
                if (name) void change({ type: t.type, id: t.id, name })
              }}
            >
              Rename
            </button>
          </Row>
        ))}
      </Block>
      <details>
        <summary>Recent events</summary>
        {data.events.map((e) => (
          <p key={e.id}>
            {new Date(e.at).toLocaleString()} · #{e.countryId} {e.text}
          </p>
        ))}
      </details>
      <details>
        <summary>Admin audit</summary>
        {data.audit.map((e, i) => (
          <p key={i}>
            {e.createdAt} · {e.action}
          </p>
        ))}
      </details>
      {data.development && (
        <button
          className="danger"
          onClick={() =>
            change({
              type: 'reset',
              confirm: prompt('Type RESET DEVELOPMENT WORLD to delete all game state'),
            })
          }
        >
          Reset development world
        </button>
      )}
    </>
  )
}
