import { createRoot } from 'react-dom/client'
import { useState, useEffect, useRef } from 'react'
import { io } from 'socket.io-client'
import {
  Map as Atlas,
  Landmark,
  Castle,
  ChartNoAxesCombined,
  FlaskConical,
  Swords,
  Handshake,
  Bell,
  X,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  Maximize2,
  Minimize2,
} from 'lucide-react'
import '@fontsource-variable/manrope/index.css'
import '@fontsource/cinzel/latin-700.css'
import './style.css'
import MapBoard from './Map'
import { Auth, Found, api } from './auth'
import { ProvincePanel, CountryPanel, CitiesPanel, EconomyPanel, ResearchPanel } from './domestic'
import { MilitaryPanel } from './military'
import { Admin, DiplomacyPanel, Dispatches } from './foreign'
import { Context, type Game, type Section, Flag, icons, short, signed, timer } from './ui'
import { type View, provinces } from '../shared/model'
import { resources, labels, HOUR } from '../shared/config'
import { side } from '../shared/rules'
import type { Command } from '../shared/validation'
const nav = {
  Map: Atlas,
  Country: Landmark,
  Cities: Castle,
  Economy: ChartNoAxesCombined,
  Research: FlaskConical,
  Military: Swords,
  Diplomacy: Handshake,
}
const panels = {
  Map: ProvincePanel,
  Country: CountryPanel,
  Cities: CitiesPanel,
  Economy: EconomyPanel,
  Research: ResearchPanel,
  Military: MilitaryPanel,
  Diplomacy: DiplomacyPanel,
  Dispatches,
  Admin,
}
function Shell({
  v,
  now,
  online,
  ...callbacks
}: Pick<Game, 'send' | 'pending' | 'toast' | 'refresh' | 'logout'> & {
  v: View
  now: number
  online: boolean
}) {
  const me = v.me!,
    economy = v.economy!
  const [section, set] = useState<Section>('Map'),
    [selected, pick] = useState(me.capital),
    [other, setOther] = useState(0)
  const [show, open] = useState(innerWidth >= 1100),
    [large, expand] = useState(false),
    [focus, locate] = useState<{ id: number }>()
  const [lesson, guide] = useState(true)
  const scroll = useRef<HTMLDivElement>(null)
  const [cityTab, changeTab] = useState('Buildings')
  function go(s: Section, id?: number, tab = 'Buildings') {
    if (s === 'Cities') changeTab(tab)
    if (id != null) {
      pick(id)
      locate({ id })
    } else if (s === 'Cities' && !v.own.some((c) => c.id === selected)) pick(me.capital)
    set(s)
    open(true)
    expand(s !== 'Map')
    const step =
      s === 'Cities' && (id ?? selected) === me.capital
        ? 'capital'
        : s === 'Diplomacy'
          ? 'diplomacy'
          : s === 'Map' && id != null && !v.land[id].owner && !provinces[id].zone
            ? 'inspect'
            : null
    if (step && !me.tutorial.includes(step) && !me.tutorial.includes('dismiss'))
      void callbacks.send({ type: 'tutorial', step })
  }
  function inspect(id: number) {
    setOther(id)
    go(id === me.id ? 'Country' : 'Diplomacy')
  }
  const Panel = panels[section]
  const unread = v.notes.filter((n) => !n.read).length
  const war = v.wars.find((w) => side(w, me.id) && w.status === 'MOBILIZING')
  const close = () => {
    open(false)
    set('Map')
  }
  useEffect(() => {
    if (scroll.current) scroll.current.scrollTop = 0
  }, [section, selected, show])
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [])
  return (
    <Context.Provider
      value={{ ...callbacks, me, now, selected, v, other, setOther, section, cityTab, go, inspect }}
    >
      <div className={'game ' + (show ? 'opened ' : '') + (large ? 'tall' : '')}>
        <header>
          <button className="identity" onClick={() => go('Country')}>
            <Flag n={me} />
            <span>
              {me.name}
              <small>
                <i className={online ? 'online' : ''} />
                {me.tag} · {online ? 'Live' : 'Connecting'}
              </small>
            </span>
          </button>
          <div className="resources">
            {([...resources, 'energy'] as const).map((k) => {
              const Icon = icons[k],
                n =
                  k === 'energy'
                    ? economy.generated - economy.used
                    : me.stock[k] +
                      Math.floor(
                        (me.carry[k] + Math.max(0, Math.min(now - v.now, 60000)) * economy.rates[k]) / HOUR
                      )
              return (
                <button className={k} aria-label={labels[k]} key={k} onClick={() => go('Economy')}>
                  <Icon />
                  <span>
                    <small>{k === 'power' ? 'Political' : labels[k]}</small>
                    <b className={n < 0 ? 'bad' : ''}>{k === 'energy' ? signed(n) : short(n)}</b>
                    <em>
                      {k === 'energy'
                        ? economy.used + ' / ' + economy.generated
                        : '+' + economy.rates[k] + '/h'}
                    </em>
                  </span>
                </button>
              )
            })}
          </div>
          <button className="bell" aria-label="Dispatches" onClick={() => go('Dispatches')}>
            <Bell />
            <i className={online ? 'mobStatus live' : 'mobStatus'} />
            {unread > 0 && <sup>{unread > 99 ? '99+' : unread}</sup>}
          </button>
        </header>
        <nav>
          <div className="logo">
            <img alt="Sovereign" src="/crest.svg" />
          </div>
          {(Object.keys(nav) as (keyof typeof nav)[]).map((s) => {
            const Icon = nav[s]
            return (
              <button
                key={s}
                className={s === section ? 'active' : ''}
                onClick={() => (s === 'Map' && show ? close() : go(s))}
              >
                <Icon />
                {s}
                {s === 'Diplomacy' && v.offers.some((o) => o.to === me.id) && <i className="dot" />}
              </button>
            )
          })}
        </nav>
        <main>
          <MapBoard v={v} now={now} selected={selected} focus={focus} select={(id) => go('Map', id)} />
          {war ? (
            <button className="status warning" onClick={() => go('Diplomacy')}>
              <Swords size={17} /> Mobilizing · {timer(war.activeAt - now)}
            </button>
          ) : (
            me.protectedUntil > now && (
              <button className="status" onClick={() => go('Country')}>
                <ShieldCheck size={18} /> Protection · {timer(me.protectedUntil - now)}
              </button>
            )
          )}
          {lesson && !show && !me.tutorial.includes('capital') && !me.tutorial.includes('dismiss') && (
            <div className="lesson">
              <button onClick={() => go('Cities', me.capital)}>
                <Castle size={17} />
                Visit your capital
              </button>
              <button aria-label="Hide hint" onClick={() => guide(false)}>
                <X size={17} />
              </button>
            </div>
          )}
        </main>
        {show && (
          <aside>
            <div className="panelHead">
              <button className="sheetToggle" aria-label="Resize panel" onClick={() => expand(!large)}>
                {large ? <ChevronDown /> : <ChevronUp />}
              </button>
              <h2>{section === 'Map' ? 'Province' : section}</h2>
              <button className="resize" title="Resize panel" onClick={() => expand(!large)}>
                {large ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
              </button>
              <button aria-label="Close panel" onClick={close}>
                <X size={20} />
              </button>
            </div>
            <div className="contents" ref={scroll}>
              <Panel
                key={section === 'Cities' ? selected + cityTab : section === 'Map' ? selected : section}
              />
            </div>
          </aside>
        )}
      </div>
    </Context.Provider>
  )
}
function App() {
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const resize = () => {
      if (vv.scale !== 1) return
      document.documentElement.style.setProperty('--vh', vv.height + 'px')
      if (document.activeElement instanceof HTMLInputElement)
        document.activeElement.scrollIntoView({ block: 'nearest' })
    }
    resize()
    vv.addEventListener('resize', resize)
    return () => vv.removeEventListener('resize', resize)
  }, [])
  const [v, update] = useState<View | null>(),
    [online, connect] = useState(false)
  const [message, toast] = useState(''),
    [pending, wait] = useState(false),
    [now, time] = useState(0)
  const lock = useRef(false),
    stamp = useRef(0)
  function receive(next: Partial<View>, full = false) {
    update((prev) => {
      if (!full && prev && prev.revision > next.revision!) return prev
      return full ? (next as View) : ({ ...prev, ...next } as View)
    })
  }
  useEffect(() => {
    if (!v) return
    stamp.current = performance.now()
    time(v.now)
    const id = setInterval(() => time(v.now + Math.floor(performance.now() - stamp.current)), 1000)
    return () => clearInterval(id)
  }, [v?.revision])
  async function refresh() {
    try {
      const next = await api<View>('state')
      receive(next, true)
      history.replaceState(null, '', '/game')
    } catch (e) {
      if ((e as Error).message !== 'Sign in required')
        toast('Could not reach the world. Reload to reconnect.')
      update(null)
    }
  }
  useEffect(() => {
    void refresh()
  }, [])
  useEffect(() => {
    if (!v) return
    const socket = io({ transports: ['websocket', 'polling'], tryAllTransports: true })
    socket.on('snapshot', (s) => {
      connect(true)
      receive(s, true)
    })
    socket.on('patch', (p) => receive(p))
    socket.on('disconnect', (reason) => {
      connect(false)
      if (reason === 'io server disconnect') void refresh()
    })
    socket.on('connect_error', (e) => {
      if (e.message === 'Sign in required') void refresh()
    })
    const visible = () => {
      if (!document.hidden) {
        if (!socket.connected) socket.connect()
        void refresh()
      }
    }
    document.addEventListener('visibilitychange', visible)
    return () => {
      socket.disconnect()
      document.removeEventListener('visibilitychange', visible)
    }
  }, [v?.user.username])
  useEffect(() => {
    if (message) {
      const t = setTimeout(() => toast(''), 4400)
      return () => clearTimeout(t)
    }
  }, [message])
  async function send(action: Command) {
    if (lock.current) return false
    lock.current = true
    wait(true)
    try {
      const key = crypto.randomUUID()
      const next = await api<View>('command', { key, version: v?.me?.version ?? 0, action })
      receive(next)
      if (!['read', 'tutorial', 'create'].includes(action.type)) toast('Order confirmed')
      return true
    } catch (e) {
      toast((e as Error).message)
      await refresh()
      return false
    } finally {
      wait(false)
      lock.current = false
    }
  }
  async function logout() {
    try {
      await api('logout', {})
      update(null)
      history.replaceState(null, '', '/login')
    } catch {
      void refresh()
    }
  }
  return (
    <>
      {v === undefined ? (
        <div className="loading">
          <img src="/crest.svg" alt="" />
          Sovereign
        </div>
      ) : !v ? (
        <Auth refresh={refresh} />
      ) : !v.me ? (
        <Found send={send} pending={pending} logout={logout} />
      ) : (
        <Shell
          v={v}
          now={now || v.now}
          online={online}
          send={send}
          pending={pending}
          refresh={refresh}
          logout={logout}
          toast={toast}
        />
      )}
      {message && (
        <button role="alert" className="toast" onClick={() => toast('')}>
          {message}
          <X size={16} />
        </button>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
