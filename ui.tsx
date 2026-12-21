import { createContext, useContext, type ReactNode } from 'react'
import {
  Coins,
  Wheat,
  Anvil,
  Droplet,
  Users,
  Landmark,
  Zap,
  Clock3,
  Check,
  ChevronRight,
  MapPin,
} from 'lucide-react'
import { type Cost, labels, resources, MIN, HOUR, type Resource } from '../shared/config'
import { type Country, type Nation, type Job, type View, provinces } from '../shared/model'
import type { Command } from '../shared/validation'
import { glyph } from './art'
export type Section =
  'Map' | 'Country' | 'Cities' | 'Economy' | 'Research' | 'Military' | 'Diplomacy' | 'Dispatches' | 'Admin'
export type Game = {
  v: View
  me: Omit<Country, 'userId'>
  now: number
  selected: number
  other: number
  setOther: (n: number) => void
  section: Section
  cityTab: string
  go: (s: Section, i?: number, tab?: string) => void
  send: (a: Command) => Promise<boolean>
  inspect: (id: number) => void
  pending: boolean
  logout: () => void
  refresh: () => void
  toast: (s: string) => void
}
export const Context = createContext<Game>(null!)
export const useGame = () => useContext(Context)
export const icons = {
  money: Coins,
  food: Wheat,
  steel: Anvil,
  oil: Droplet,
  manpower: Users,
  power: Landmark,
  energy: Zap,
}
export const fmt = (n: number) => n.toLocaleString('en-US')
export const short = (n: number) =>
  n >= 1000000 ? (n / 1000000).toFixed(1) + 'M' : n >= 10000 ? (n / 1000).toFixed(1) + 'k' : fmt(n)
export const signed = (n: number) => (n > 0 ? '+' : '') + short(n)
export const human = (ms: number) =>
  ms >= HOUR
    ? Math.floor(ms / HOUR) + 'h ' + Math.ceil((ms % HOUR) / MIN) + 'm'
    : ms >= MIN
      ? Math.floor(ms / MIN) + 'm ' + Math.ceil((ms % MIN) / 1000) + 's'
      : Math.ceil(ms / 1000) + 's'
export const timer = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
}
export function Flag({ n, big = false }: { n: Pick<Nation, 'color' | 'flag'>; big?: boolean }) {
  return (
    <span className={'flag ' + (big ? 'big' : '')} style={{ backgroundColor: n.color }}>
      <i>{glyph[n.flag]}</i>
    </span>
  )
}
export function Value({
  k,
  n,
  plus = false,
  full = false,
}: {
  k: Resource | 'energy'
  n: number
  plus?: boolean
  full?: boolean
}) {
  const Icon = icons[k]
  return (
    <span title={labels[k]} className={'value ' + k}>
      <Icon size={16} />
      {plus ? signed(n) : full ? fmt(n) : short(n)}
    </span>
  )
}
export function Price({ cost, time }: { cost: Cost; time?: number }) {
  const { me } = useGame()
  return (
    <div className="price">
      {resources
        .filter((r) => cost[r])
        .map((r) => (
          <span key={r} className={me.stock[r] < (cost[r] ?? 0) ? 'bad' : ''}>
            <Value k={r} n={cost[r]!} full />
          </span>
        ))}
      {time != null && (
        <span className="value">
          <Clock3 size={14} />
          {human(time)}
        </span>
      )}
    </div>
  )
}
export function Action({
  a,
  children,
  disabled = false,
  tone = '',
  confirm,
}: {
  a: Command
  children: ReactNode
  disabled?: boolean
  tone?: string
  confirm?: string
}) {
  const { send, pending } = useGame()
  return (
    <button
      disabled={pending || disabled}
      className={tone}
      onClick={() => {
        if (!confirm || window.confirm(confirm)) void send(a)
      }}
    >
      {children}
    </button>
  )
}
export function Block({ title, children, extra }: { title: string; children: ReactNode; extra?: ReactNode }) {
  return (
    <section>
      <div className="title">
        <h3>{title}</h3>
        {extra}
      </div>
      {children}
    </section>
  )
}
export function Row({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="row">
      <span>{label}</span>
      <strong>{children}</strong>
    </div>
  )
}
export function Place({ id }: { id: number }) {
  const { go } = useGame()
  return (
    <button className="link" onClick={() => go('Map', id)}>
      <MapPin size={15} />
      {provinces[id].name}
      <ChevronRight size={15} />
    </button>
  )
}
export function Queue({ jobs }: { jobs: Job[] }) {
  const { now, v } = useGame()
  return (
    <div>
      {jobs.map((j) => {
        const q = jobs.filter((t) => t.lane === j.lane),
          index = q.indexOf(j),
          prior = q[index - 1]
        return (
          <div className="queue" key={j.id}>
            <div className="spread">
              <b>
                {j.item}
                {j.kind === 'build' ? ' · Lv ' + j.level : ''}
              </b>
              {j.finishesAt ? (
                <span className="gold">{timer(j.finishesAt - now)}</span>
              ) : (
                <span className={index ? '' : 'bad'}>
                  {index
                    ? 'Queued ' + index
                    : v.land[j.at].occupier
                      ? 'Occupied'
                      : 'Blocked · waiting for resources'}
                </span>
              )}
            </div>
            {j.finishesAt ? (
              <progress max={j.finishesAt - j.startedAt!} value={Math.max(0, now - j.startedAt!)} />
            ) : (
              <>
                <Price cost={j.cost} />
                <div className="line">
                  {prior && !prior.startedAt && prior.item !== j.item && (
                    <Action a={{ type: 'promote', id: j.id }}>Move up</Action>
                  )}
                  <Action a={{ type: 'cancel', id: j.id }} tone="link">
                    Cancel
                  </Action>
                </div>
              </>
            )}
          </div>
        )
      })}
    </div>
  )
}
export function Tasks() {
  const { v, me, go, send } = useGame()
  const neutral = provinces.find(
    (p) => !p.zone && !v.land[p.id].owner && p.adj.some((i) => v.land[i].owner === me.id)
  )
  const tasks: [string, string, Section, number?][] = [
    ['capital', 'Visit your capital', 'Cities', me.capital],
    ['Farm', 'Build a farm', 'Cities', me.capital],
    ['Grid', 'Build a power plant', 'Cities', me.capital],
    ['research', 'Start your first research', 'Research'],
    ['inspect', 'Inspect a neutral province', 'Map', neutral?.id],
    ['claim', 'Claim a province', 'Map', neutral?.id],
    ['diplomacy', 'Open diplomacy', 'Diplomacy'],
    ['Barracks', 'Build barracks', 'Cities', me.capital],
    ['train', 'Train your first unit', 'Cities', me.capital],
  ]
  const i = tasks.findIndex(([id]) => !me.tutorial.includes(id))
  if (me.tutorial.includes('dismiss') || i < 0) return null
  const [, title, section, id] = tasks[i]
  return (
    <div className="task">
      <div className="spread">
        <small>
          First orders · {i + 1} / {tasks.length}
        </small>
        <button className="link" onClick={() => send({ type: 'tutorial', step: 'dismiss' })}>
          Dismiss
        </button>
      </div>
      <button
        className="link"
        onClick={() =>
          go(
            section,
            id,
            tasks[i][0] === 'Barracks' ? 'Defense' : tasks[i][0] === 'train' ? 'Training' : undefined
          )
        }
      >
        <Check size={16} />
        {title}
        <ChevronRight size={17} />
      </button>
    </div>
  )
}
