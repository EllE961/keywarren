import type React from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { OWNERS } from '../core/design.ts'
import { steps, type Edge } from '../core/engine.ts'
import { clock, DAY, type Happening } from '../core/live.ts'
import { sayFix } from '../core/repair.ts'
import { WORDS } from '../core/words.ts'
import { Console, Coach } from './Console.tsx'
import { Scene } from './scene.ts'
import { AddPanel, Examples, FilePanel, Icon, ThingPanel, Watching } from './Side.tsx'
import { act, endOf, moment, realmNow, set, state, useState_ } from './store.ts'

let scene: Scene | null = null
export function App() {
  const s = useState_(), box = useRef<HTMLDivElement>(null)
  useEffect(() => { if (box.current && !scene) { scene = new Scene(box.current); Object.assign(window, { scene }) } }, [])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input,textarea,select')) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) act.redo(); else act.undo(); return }
      if (e.ctrlKey || e.metaKey || e.altKey || state.tool) return
      if (e.key === 'Escape') { if (state.panel || state.chosen) set({ panel: null, chosen: null }); else if (state.week) act.leave(); else act.step(null) }
      if (e.key === ' ' && !(e.target as HTMLElement).closest('button')) { e.preventDefault(); act.play() }
      if (e.key === 'f') scene?.view()
    }
    addEventListener('keydown', key); return () => removeEventListener('keydown', key)
  }, [])
  // the hill gets another place beside the consoles, and is looked at anew
  useEffect(() => { const t = setTimeout(() => scene?.view(), 80); return () => clearTimeout(t) }, [!!s.tool, s.task])
  return <div className={`app ${s.panel ? 'open' : ''} ${s.chosen ? 'looking' : ''} ${s.tool ? 'admin' : ''}`}>
    <div className="stage" ref={box} />
    <header>
      <button className="name" aria-expanded={s.panel === 'examples'} onClick={() => act.panel('examples')}><b>Keywarren</b><span>{s.d.name}</span><Icon n="down" /></button>
      <nav>
        <button className="icon" title="Undo (Ctrl+Z)" disabled={!s.back.length} onClick={act.undo}><Icon n="undo" /></button><button className="icon redo" title="Redo (Ctrl+Shift+Z)" disabled={!s.forward.length} onClick={act.redo}><Icon n="redo" /></button>
        {!s.tool && <button className="icon fit" title="See everything (F)" onClick={() => scene?.view()}><Icon n="fit" /></button>}{!s.tool && <button className="icon" title="What the pieces mean" aria-pressed={s.panel === 'key'} onClick={() => act.panel('key')}><Icon n="help" /></button>}<i />
        <button className="tool" aria-pressed={!!s.tool} title="Practise with consoles like the ones in Windows Server" onClick={() => act.tool(s.tool ? null : 'server')}><Icon n="window" />{s.tool ? 'Back to the hill' : 'Admin tools'}</button>{!s.tool && <button className="tool" aria-pressed={s.panel === 'add'} onClick={() => act.panel('add')}><Icon n="plus" />Add</button>}<button className="tool" aria-pressed={s.panel === 'file'} onClick={() => act.panel('file')}><Icon n="file" />File</button>
        {!s.tool && <button className="tool main" aria-pressed={s.panel === 'repair'} onClick={() => act.panel('repair')}><Icon n="shield" />Repair</button>}
      </nav>
    </header>
    {s.panel === 'examples' && <Examples />}
    {s.tool ? <><Console /><Coach /></> : !s.week && <Question />}
    {!s.tool && s.panel === 'thing' && s.chosen && <ThingPanel id={s.chosen} look={() => scene?.view(s.chosen!)} />}
    {s.panel === 'key' && <Key />}{s.panel === 'repair' && <Repair />}{s.panel === 'add' && <AddPanel />}{s.panel === 'file' && <FilePanel />}
    {s.week ? <WeekBar /> : !s.tool && <Foot />}
    {s.said && <div className="said" role="status">{s.said}</div>}
  </div>
}
const PIECES: [string, string, React.ReactNode][] = [
  ['Person', 'An account of somebody who works here', <><circle cx="16" cy="9" r="5" /><path d="M7 28c0-3 4-4 6-13h6c2 9 6 10 6 13z" /></>],
  ['Group', 'Whoever is in it may do what it may do', <><path className="teal" d="M3 24h26v4H3z" /><circle cx="10" cy="12" r="3.500" /><path d="M5 24c0-2 2-3 3-9h4c1 6 3 7 3 9z" /><circle cx="22" cy="12" r="3.500" /><path d="M17 24c0-2 2-3 3-9h4c1 6 3 7 3 9z" /></>],
  ['Service', 'An account that a program uses', <><circle className="gold ring" cx="16" cy="15" r="7" /><path className="gold line" d="M16 4v4M16 22v4M5 15h4M23 15h4M8.200 7.200l2.800 2.800M21 20l2.800 2.800M8.200 22.800L11 20M21 10l2.800-2.800" /></>],
  ['Computer', 'Somebody works on it', <><path className="slate" d="M4 6h24v16H4zM13 22h6v4h-6z" /><path className="blue" d="M7 9h18v10H7z" /></>],
  ['Server', 'With a golden crown it holds the domain', <><path className="slate" d="M8 3h16v26H8z" /><path className="line pale" d="M11 9h10M11 14h10M11 19h10" /></>],
  ['Policy', 'Settings for many computers at once', <><path className="plum" d="M7 4h18v22H7z" /><path className="line pale" d="M11 10h10M11 15h10M11 20h6" /></>],
  ['Certificate', 'A form that can turn into a key', <><path className="pale" d="M4 7h24v17H4z" /><circle className="red" cx="22" cy="20" r="4" /></>],
  ['Folder', 'Holds accounts, and passes rights on to them', <path className="gold" d="M4 8h9l2 3h13v14H4z" />],
]
/** What stands on the island, for somebody who sees it for the first time. */
function Key() {
  return <aside className="side" aria-label="What the pieces mean"><div className="title"><div><h2>The island</h2></div><button className="icon" title="Close" onClick={() => act.panel('key')}><Icon n="cross" /></button></div>
    <p className="note">The castle is the whole domain: who takes it, owns the company. Each terrace is one more step away from it.</p>
    <ul className="rules"><li><i style={{ background: '#9F392E' }} />Red rock: very few steps to the castle</li><li><i style={{ background: '#EDC68E' }} />Sand: many steps, but there is a way</li><li><i style={{ background: '#93C07A' }} />Meadow: outside the wall, no way up</li><li><i style={{ background: '#6B35D6' }} />Violet: stolen, or on the way that is shown</li></ul>
    <h3>The pieces</h3><ul className="pieces">{PIECES.map(([n, t, p]) => <li key={n}><svg viewBox="0 0 32 32" aria-hidden>{p}</svg><div><b>{n}</b><small>{t}</small></div></li>)}</ul>
    <h3>Looking around</h3><p className="note">Drag to turn, use the wheel to come closer, click a piece to read it. F shows everything again.</p></aside>
}
const Pct = (x: number) => `${Math.round(x * 100)}`
function Question() {
  const s = useState_(), n = s.way ? steps(s.way) : 0, me = s.realm.name(s.start), admin = OWNERS.some(g => s.realm.token.get(s.start)?.has(g)), parts = split(s.way ?? [])
  const people = [...s.d.people].filter(p => !p.disabled).sort((a, b) => a.name.localeCompare(b.name))
  return <section className="ask">
    <h1>If somebody stole the account of <select aria-label="Whose account is stolen" value={s.start} onChange={e => act.begin(e.target.value)}>{people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></h1>
    {admin ? <p className="answer">everything would be lost at once. {me} runs the domain.</p> : s.way ? <p className="answer bad">they could take over the whole company in {n} {n === 1 ? 'step' : 'steps'}.</p> : <p className="answer good">they could not reach the top. {me} stands outside the wall.</p>}
    {s.way && !admin && <ol className="way">{parts.steps.map((p, i) => <Line key={i} n={i + 1} e={p.e} by={p.by} i={s.way!.indexOf(p.e)} />)}{parts.rest.length > 0 && <li className="last">{s.realm.name(parts.rest[0]!.from)} runs the domain.</li>}</ol>}
  </section>
}
/** Membership costs nothing, so it belongs to the step that it makes possible. */
function split(way: Edge[]) { const steps: { e: Edge; by: Edge[] }[] = []; let by: Edge[] = []; for (const e of way) if (WORDS[e.step].free) by.push(e); else { steps.push({ e, by }); by = [] } return { steps, rest: by } }
function Line({ e, i, n, by }: { e: Edge; i: number; n: number; by: Edge[] }) {
  const s = useState_(), w = WORDS[e.step], on = s.step === i, r = s.realm
  return <li className={on ? 'on' : ''}><button aria-expanded={on} onClick={() => act.step(on ? null : i)}><i className="n">{n}</i><span><b>{r.name(by[0]?.from ?? e.from)}</b> {w.plain} <b>{r.name(e.to)}</b></span>{by.length > 0 && <small>as a member of {by.map(x => r.name(x.to)).join(', which is in ')}</small>}{w.chance && <small>{w.chance}</small>}</button>
    {on && <div className="more"><p>{w.does}</p>{e.cause && <button className="do" onClick={() => act.drop(e.cause!)}>Close this step</button>}<dl><dt>What you would see</dt><dd>{w.seen}</dd><dt>How to close it</dt><dd>{w.close}</dd><dt>Its real name</dt><dd className="num">{e.step === 'Certificate' ? 'ADCSESC1' : e.step === 'WeakService' ? 'Kerberoasting' : e.step}</dd></dl></div>}</li>
}
function Foot() {
  const s = useState_(), all = s.d.people.filter(p => !p.disabled && !p.service).length, out = s.exposed.filter(id => !s.d.people.find(p => p.id === id)?.service).length
  return <footer className="foot">
    <button className="play" onClick={act.play}><Icon n="play" /><span><b>Play a week</b><small>with an intruder as {s.realm.name(s.start)}</small></span></button>
    <div className="fact"><b className={out ? 'bad' : 'good'}>{out} of {all}</b><small>people could take over the company</small></div>
    <div className="fact" aria-busy={s.thinking}>{s.now ? <><Dots x={s.now.falls} /><small>it falls in {Pct(s.now.falls)} of 100 weeks</small></> : <small>Playing 200 weeks</small>}</div>
  </footer>
}
/** A hundred weeks as a hundred dots. */
function Dots({ x }: { x: number }) { const n = Math.round(x * 100); return <svg className="dots" viewBox="0 0 125 25" role="img" aria-label={`${n} of 100`}>{Array.from({ length: 100 }, (_, i) => <circle key={i} cx={Math.floor(i / 4) * 5 + 2.5} cy={i % 4 * 6 + 3.5} r="1.9" className={i < n ? 'lost' : ''} />)}</svg> }
function Repair() {
  const s = useState_(), p = s.plan, r = realmNow(s), [watch, setWatch] = useState(false); let before = s.d
  return <aside className="side" aria-label="Repair"><div className="tabs"><button aria-pressed={!watch} onClick={() => setWatch(false)}>Close the ways</button><button aria-pressed={watch} disabled={!!s.week} onClick={() => setWatch(true)}>Watch them</button></div>
    {watch && !s.week ? <Watching /> : <>
    {s.week && <p className="hint">You are inside a week. A repair now works from {clock(s.at)} on.</p>}
    {!p ? <p className="hint">Trying every repair</p> : !p.fixes.length ? <p className="hint">{s.exposed.length ? 'No single repair helps without stopping work that is still needed.' : 'Nobody can climb the hill. There is nothing to repair.'}</p> : <>
      <p className="hint">{p.left.length ? `These repairs help the most. ${p.left.length} would still have a way.` : `${p.fixes.length === 1 ? 'One repair is' : `${p.fixes.length} repairs are`} enough to put everybody outside the wall, and nobody loses a right they need.`}</p>
      <ol className="fixes">{p.fixes.map((f, i) => { const said = sayFix(before, f), was = s.realm === r && i === 0 ? s.exposed.length : null; before = p.after[i]!; return <li key={i}><span className="n">{i + 1}</span><div><p>{said}</p>{(s.week ? i === 0 && s.moves.length === 0 : was !== null) && <button className="do" onClick={() => act.fix(f)}>{s.week ? 'Do it now' : 'Do it'}</button>}</div></li> })}</ol>
      {!s.week && p.fixes.length > 1 && <button className="wide" onClick={() => { act.change(p.after.at(-1)!, 'All repairs are done. You can undo them.') }}>Do all {p.fixes.length}</button>}
      {s.now && s.later && <div className="odds"><h3>The same 200 weeks</h3><div><Dots x={s.now.falls} /><span><b>{Pct(s.now.falls)} of 100</b> fall now</span></div><div><Dots x={s.later.falls} /><span><b>{Pct(s.later.falls)} of 100</b> after the plan</span></div><p className="hint">How long each step takes is assumed, not measured. Compare the two, do not read them as a forecast.</p></div>}
    </>}
    {s.d.needs.length > 0 && <><h3>Work that must go on</h3><ul className="needs">{s.d.needs.map((n, i) => { const ok = r.holds(n); return <li key={i} className={ok ? '' : 'bad'}><Icon n={ok ? 'tick' : 'cross'} /><span>{n.why ?? `${r.name(n.who)}: ${n.right}`}<small>{r.name(n.who)}, {r.name(n.on)}</small></span></li> })}</ul></>}</>}
  </aside>
}
function tell(e: Happening): [string, string] | null {
  const n = (id: string) => state.realm.name(id)
  switch (e.what) {
    case 'begins': return [`The intruder signs in as ${n(e.id)}.`, 'mine']
    case 'looks': return ['They look around, quietly.', '']
    case 'tries': return null
    case 'takes': return [`${n(e.edge.from)} ${WORDS[e.edge.step].plain} ${n(e.edge.to)}: taken.`, 'mine']
    case 'fails': return [`${n(e.edge.to)} is not taken. ${e.why}`, 'good']
    case 'waits': return [`They wait until ${n(e.edge.to)} signs in on ${n(e.edge.from)}.`, '']
    case 'alarm': return [e.signal === 'the person' ? `${n(e.id)} notices that the password no longer works, and calls.` : `Alarm: ${e.signal}, by ${n(e.id)}.`, 'warn']
    case 'locked': return [`Defenders lock ${e.ids.map(n).join(' and ')}.`, 'good']
    case 'won': return ['The company is lost.', 'bad']
    case 'out': return ['The intruder has nothing left. The company is safe.', 'good']
    case 'stuck': return ['The intruder finds no way on.', 'good']
  }
}
function WeekBar() {
  const s = useState_(), w = s.week!, end = endOf(w), from = Math.max(0, (w.events[0]?.at ?? 0) - 20), m = moment(s), list = useMemo(() => w.events.map(e => ({ e, t: tell(e) })).filter(x => x.t), [w]), past = list.filter(x => x.e.at <= s.at), log = useRef<HTMLOListElement>(null), [open, setOpen] = useState(true), x = (t: number) => `${Math.min(100, Math.max(0, (t - from) / (end - from) * 100))}%`
  useEffect(() => { log.current?.scrollTo({ top: 1e6 }) }, [past.length, open])
  return <>
    <section className="log"><button className="head" aria-expanded={open} onClick={() => setOpen(!open)}><span className="num">{clock(s.at)}</span><Icon n={open ? 'up' : 'down'} /></button>
      {open && <ol ref={log}>{past.map(({ e, t }, i) => <li key={i} className={t![1]}><span className="num">{clock(e.at)}</span><p>{t![0]}</p></li>)}{m?.doing && <li className="now"><span className="num">now</span><p>{s.realm.name(m.doing.edge.from)} {WORDS[m.doing.edge.step].plain} {s.realm.name(m.doing.edge.to)}</p></li>}</ol>}</section>
    <footer className="bar">
      <button className="round" title={s.playing ? 'Pause (Space)' : 'Play (Space)'} onClick={act.play}><Icon n={s.playing ? 'pause' : 'play'} /></button>
      <div className="line"><div className="marks">{Array.from({ length: 6 }, (_, i) => (i + 1) * DAY).filter(t => t > from && t < end).map(t => <i key={t} className="day" style={{ left: x(t) }} />)}{list.map(({ e, t }, i) => t![1] && <i key={i} className={t![1]} style={{ left: x(e.at) }} title={t![0]} />)}{s.moves.map((mv, i) => <i key={'m' + i} className="move" style={{ left: x(mv.move.at) }} title={mv.said} />)}</div><input type="range" aria-label="Time" min={from} max={end} step="1" value={s.at} onChange={e => act.seek(Number(e.target.value))} /></div>
      <select aria-label="Speed" value={s.speed} onChange={e => set({ speed: Number(e.target.value) })}><option value={.5}>Slow</option><option value={1}>Normal</option><option value={3}>Fast</option></select>
      <button className="tool" onClick={act.another}><Icon n="again" />Another week</button><button className="icon" title="Leave the week (Esc)" onClick={act.leave}><Icon n="cross" /></button>
    </footer></>
}
