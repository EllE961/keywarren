/** What the screen knows, and everything a person can do to it. */
import { useSyncExternalStore } from 'react'
import { checkDirectory, DOMAIN, type Directory, type Permission } from '../core/design.ts'
import { Realm, type Cause, type Edge } from '../core/engine.ts'
import { read, write } from '../core/file.ts'
import { commands } from '../core/powershell.ts'
import { importHound } from '../core/import.ts'
import { unzip } from '../core/zip.ts'
import { live, type Move, type Odds, type Week } from '../core/live.ts'
import { EXERCISES, solved, type Tool } from '../core/tasks.ts'
import { apply, exposed, sayFix, type Fix, type Plan } from '../core/repair.ts'

const files = import.meta.glob('../examples/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const ORDER = ['halden-freight', 'small-office', 'forgotten-sign-in', 'groups-in-groups', 'web-certificate', 'admin-template', 'old-service']
export const EXAMPLES = Object.entries(files).map(([k, text]) => ({ id: k.split('/').pop()!.replace('.yaml', ''), text, d: read(text) })).sort((a, b) => (ORDER.indexOf(a.id) + 99) % 99 - (ORDER.indexOf(b.id) + 99) % 99)

export type Panel = 'thing' | 'repair' | 'add' | 'file' | 'examples' | 'key' | null
export interface State {
  d: Directory; realm: Realm; start: string; way: Edge[] | null; exposed: string[]
  chosen: string | null; hover: string | null; panel: Panel
  /** Which step of the way is being read. */
  step: number | null
  /** The week that is played, and the minute it is at. */
  week: Week | null; at: number; playing: boolean; speed: number; seed: number; moves: { move: Move; said: string }[]
  plan: Plan | null; now: Odds | null; later: Odds | null; thinking: boolean
  /** Read from a real company: never kept in this browser. */
  real: boolean; notes: string[]
  /** The Windows-like console that is open, and the exercise. */
  tool: Tool | null; task: string | null; hints: number; done: string[]
  /** The changes made in the consoles, as commands. */
  shell: string[]
  said: string | null; back: Directory[]; forward: Directory[]
}
const KEY = 'keywarren.last'
const finished = (): string[] => { try { const l = JSON.parse(localStorage.getItem('keywarren.done') ?? '[]'); return Array.isArray(l) ? l.filter(x => EXERCISES.some(e => e.id === x)) : [] } catch { return [] } }
const first = () => { try { const t = localStorage.getItem(KEY); if (t) return read(t) } catch { /* an older file */ } return EXAMPLES[0]!.d }
const startOf = (d: Directory, old?: string) => old && d.people.some(p => p.id === old && !p.disabled) ? old : d.start ?? d.people.find(p => !p.disabled)?.id ?? ''
function look(d: Directory, start: string) { const realm = new Realm(d); return { d, realm, start, way: start ? realm.path(start) : null, exposed: exposed(realm) } }
const d0 = first()
export let state: State = { ...look(d0, startOf(d0)), chosen: null, hover: null, panel: null, step: null, week: null, at: 0, playing: false, speed: 1, seed: 2, moves: [], plan: null, now: null, later: null, thinking: true, real: false, notes: [], said: null, back: [], forward: [], tool: null, task: null, hints: 0, done: finished(), shell: [] }
const ears = new Set<() => void>()
export const subscribe = (f: () => void) => { ears.add(f); return () => { ears.delete(f) } }
export function set(x: Partial<State>) { state = { ...state, ...x }; for (const f of ears) f() }
export const useState_ = () => useSyncExternalStore(subscribe, () => state)

const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }); let asked = 0, soon = 0
worker.onmessage = e => { if (e.data.n === asked) set({ plan: e.data.plan, now: e.data.now, later: e.data.later, thinking: false }) }
function think() { clearTimeout(soon); set({ thinking: true }); soon = window.setTimeout(() => worker.postMessage({ n: ++asked, d: state.d, start: state.start, moves: [] }), 120) }
let quiet = 0
export function say(said: string) { clearTimeout(quiet); set({ said }); quiet = window.setTimeout(() => set({ said: null }), 4200) }

function put(d: Directory, more: Partial<State> = {}) {
  const l = look(d, startOf(d, state.start)); set({ ...l, step: null, week: null, playing: false, moves: [], ...more })
  if (state.chosen && !l.realm.things.has(state.chosen)) set({ chosen: null, panel: null })
  if (!state.real) try { localStorage.setItem(KEY, write(d)) } catch { /* private window */ }
  const task = EXERCISES.find(e => e.id === state.task); if (task && solved(task, d, l.realm)) act.finish(task.id)
  think()
}
/** The directory as it is at the minute that is on screen, with the repairs that were made during the week. */
let seen: { d: Directory; n: number; realm: Realm } | null = null
export function realmNow(s = state): Realm {
  const n = s.week ? s.moves.filter(m => m.move.at <= s.at).length : 0; if (!n) return s.realm
  if (seen?.d !== s.d || seen.n !== n) { let d = s.d; for (const m of s.moves.slice(0, n)) d = apply(d, m.move.fixes); seen = { d: s.d, n, realm: new Realm(d) } }
  return seen.realm
}
export const act = {
  /** Leaves a real company. It must not come back through undo, because then it would be saved in this browser. */
  forget: () => { if (state.real) { const x = EXAMPLES[0]!.d; set({ ...look(x, startOf(x)), back: [], forward: [], shell: [] }) } set({ real: false, notes: [] }) },
  tool: (tool: Tool | null) => { if (state.week) act.leave(); set({ tool, panel: null, chosen: null, step: null }) },
  exercise: (id: string | null) => {
    const e = EXERCISES.find(x => x.id === id); set({ task: null, hints: 0, said: null }); if (!e) return
    act.open(e.file); if (e.answer) set({ seed: e.answer.seed }); set({ task: e.id, tool: e.tool })
  },
  current: () => state.d,
  ran: (...lines: string[]) => set({ shell: [...state.shell, ...lines] }),
  clearShell: () => set({ shell: [] }),
  hint: () => set({ hints: state.hints + 1 }),
  reseed: () => set({ seed: state.seed + 1 }),
  finish: (id: string) => { if (state.done.includes(id)) return; const done = [...state.done, id]; set({ done }); try { localStorage.setItem('keywarren.done', JSON.stringify(done)) } catch { /* private window */ } },
  open: (id: string) => { act.forget(); const x = EXAMPLES.find(e => e.id === id)!; put(x.d, { start: x.d.start!, back: [...state.back, state.d], forward: [], chosen: null, panel: null, shell: [] }); act.begin(x.d.start!) },
  load: (text: string) => { const d = read(text); put(d, { back: [...state.back, state.d], forward: [], panel: null, chosen: null }) },
  /** Files from BloodHound's collector, or one of our own. Nothing leaves the browser. */
  files: async (list: File[]) => {
    const own = list.find(f => /\.ya?ml$/i.test(f.name)); if (own) { act.forget(); act.load(await own.text()); return }
    const parts: { name: string; text: string }[] = []; for (const f of list) if (/\.zip$/i.test(f.name)) parts.push(...await unzip(new Uint8Array(await f.arrayBuffer()))); else parts.push({ name: f.name, text: await f.text() })
    const { directory, notes } = importHound(parts), r = new Realm(directory), far = r.distances(), start = directory.people.filter(p => !p.disabled && far.has(p.id)).sort((a, b) => far.get(b.id)! - far.get(a.id)!)[0]?.id
    set({ real: true, notes }); put(directory, { back: [], forward: [], chosen: null }); if (start) act.begin(start); set({ panel: 'file' })
  },
  begin: (id: string) => { set({ start: id, way: state.realm.path(id), step: null, week: null, playing: false, moves: [] }); think() },
  choose: (id: string | null) => set({ chosen: id, panel: id ? 'thing' : state.panel === 'thing' ? null : state.panel }),
  panel: (p: Panel) => set({ panel: state.panel === p ? null : p, ...(p !== 'thing' && { chosen: null }) }),
  hover: (id: string | null) => { if (id !== state.hover) set({ hover: id }) },
  step: (n: number | null) => set({ step: n }),
  change: (d: Directory, said?: string) => { put(checkDirectory(JSON.parse(JSON.stringify(d))), { back: [...state.back.slice(-60), state.d], forward: [], ...(state.tool && { shell: [...state.shell, ...commands(state.d, d)].slice(-200) }) }); if (said) say(said) },
  /** Takes something away: for good, or from this minute on while a week is played. */
  fix: (f: Fix) => {
    if (state.week) {
      const r = realmNow(), said = sayFix(r.d, f), moves = [...state.moves.filter(m => m.move.at <= state.at), { move: { at: state.at, fixes: [f] }, said }]
      set({ moves, week: live(state.d, { seed: state.seed, start: state.start, moves: moves.map(m => m.move) }) }); say(said); return
    }
    const said = sayFix(state.d, f), before = state.exposed.length; act.change(apply(state.d, [f])); const n = before - state.exposed.length
    say(n > 0 ? `${said} ${n} ${n === 1 ? 'person is' : 'people are'} now outside the wall.` : said)
  },
  drop: (cause: Cause) => act.fix({ cause }),
  give: (p: Permission) => act.change({ ...state.d, permissions: [...state.d.permissions, p] }),
  undo: () => { const b = state.back.at(-1); if (b) put(b, { back: state.back.slice(0, -1), forward: [state.d, ...state.forward] }) },
  redo: () => { const f = state.forward[0]; if (f) put(f, { forward: state.forward.slice(1), back: [...state.back, state.d] }) },
  play: () => {
    if (!state.week) { const week = live(state.d, { seed: state.seed, start: state.start }); set({ week, at: Math.max(0, (week.events[0]?.at ?? 0) - 20), playing: true, moves: [], step: null, panel: null, chosen: null }); return }
    set({ playing: !state.playing, ...(state.at >= endOf(state.week) && { at: state.week.events[0]!.at - 20, playing: true }) })
  },
  leave: () => set({ week: null, playing: false, moves: [] }),
  seek: (at: number) => set({ at }),
  another: () => { const seed = state.seed + 1, week = live(state.d, { seed, start: state.start }); set({ seed, week, at: week.events[0]!.at - 20, moves: [], playing: true }) },
}
export const endOf = (w: Week) => Math.min(7200, (w.events.at(-1)?.at ?? 0) + 30)
/** Runs the clock. Quiet hours pass quickly. */
export function tick(dt: number) {
  const { week, playing } = state; if (!week || !playing) return
  const next = week.events.find(e => e.at > state.at)?.at ?? endOf(week), busy = week.events.some(e => e.what === 'tries' && e.at <= state.at && e.until > state.at)
  const gap = next - state.at, pace = busy ? 7 : Math.max(10, gap * 1.3), at = Math.min(endOf(week), state.at + Math.min(gap + .01, dt * pace * state.speed))
  set({ at, playing: at < endOf(week) })
}
export interface Moment { mine: Set<string>; locked: Set<string>; doing: { edge: Edge; part: number } | null; waits: Edge | null; alarm: { id: string; at: number } | null; taken: Edge[] }
export function moment(s = state): Moment | null {
  if (!s.week) return null
  const by = new Map<string, string>(), real = (id: string) => ['person', 'service', 'computer'].includes(s.realm.get(id)?.kind ?? '')
  const m: Moment = { mine: new Set(), locked: new Set(), doing: null, waits: null, alarm: null, taken: [] }
  for (const e of s.week.events) {
    if (e.at > s.at) break
    if (e.what === 'begins') m.mine.add(e.id)
    if (e.what === 'tries') { m.doing = s.at < e.until ? { edge: e.edge, part: (s.at - e.at) / (e.until - e.at) } : null; m.waits = null }
    if (e.what === 'takes') { m.doing = null; m.mine.add(e.id); if (!real(e.id) && e.by) by.set(e.id, e.by); m.taken.push(e.edge) }
    if (e.what === 'fails') m.doing = null
    if (e.what === 'waits') m.waits = e.edge
    if (e.what === 'alarm') m.alarm = { id: e.id, at: e.at }
    if (e.what === 'locked') for (const x of e.ids) { m.locked.add(x); m.mine.delete(x); for (const [g, a] of by) if (a === x) m.mine.delete(g) }
    if (e.what === 'won') m.mine.add(DOMAIN)
    if (e.what === 'out' || e.what === 'won') { m.doing = null; m.waits = null }
  }
  // what a taken account may do, its groups may do
  const r = realmNow(s); for (const id of m.mine) for (const e of r.out.get(id) ?? []) if (e.step === 'MemberOf') m.mine.add(e.to)
  return m
}
think()
Object.assign(window, { keywarren: { get state() { return state }, act, set, moment } })
