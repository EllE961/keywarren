/**
 * Lets the company live for a week, with an intruder inside. People come and go, sign-ins open and close, defenders answer.
 * The same seed always gives the same week, so a repair can be tried on exactly the same days.
 * How long things take is assumed, not measured. The numbers are in PACE, and they only serve to compare.
 */
import { DOMAIN, type Directory, type Signal } from './design.ts'
import { Realm, type Edge } from './engine.ts'
import { apply, type Fix } from './repair.ts'
import { WORDS, type Step } from './words.ts'

export const DAY = 1440, WEEK = 5 * DAY, MORNING = 480
/** Minutes for one step, from and to, and the trace it leaves. */
export const PACE: Record<Step, { time: [number, number]; signal?: Signal }> = {
  MemberOf: { time: [0, 0] }, Owner: { time: [0, 0] }, Contains: { time: [5, 15], signal: 'changed object' }, AdminTo: { time: [5, 25], signal: 'administrator sign-in' }, HasSession: { time: [10, 40] },
  GenericAll: { time: [5, 20], signal: 'changed object' }, GenericWrite: { time: [5, 20], signal: 'changed object' }, WriteDacl: { time: [5, 20], signal: 'changed object' }, WriteOwner: { time: [8, 25], signal: 'changed object' }, Owns: { time: [5, 20], signal: 'changed object' },
  ForceChangePassword: { time: [2, 10], signal: 'password reset' }, AddMember: { time: [5, 20], signal: 'new member' }, AddSelf: { time: [5, 20], signal: 'new member' }, AddKeyCredentialLink: { time: [10, 30], signal: 'changed object' },
  WriteSPN: { time: [240, 1440], signal: 'service ticket' }, WeakService: { time: [120, 900], signal: 'service ticket' }, AllowedToDelegate: { time: [15, 45], signal: 'service ticket' }, AddAllowedToAct: { time: [20, 60], signal: 'changed object' },
  ReadLAPSPassword: { time: [2, 10], signal: 'password read' }, ReadGMSAPassword: { time: [2, 10], signal: 'password read' }, WriteGPLink: { time: [20, 60], signal: 'changed object' }, GPLink: { time: [60, 120], signal: 'changed object' },
  DCSync: { time: [5, 20], signal: 'directory copy' }, Certificate: { time: [10, 40], signal: 'certificate' }, TemplateControl: { time: [20, 60], signal: 'certificate' }, Controller: { time: [5, 20], signal: 'directory copy' },
}
export type Happening =
  | { at: number; what: 'begins'; id: string } | { at: number; what: 'looks'; until: number }
  | { at: number; what: 'tries'; edge: Edge; until: number } | { at: number; what: 'takes'; edge: Edge; id: string; /** The account that did it. */ by: string } | { at: number; what: 'fails'; edge: Edge; why: string }
  | { at: number; what: 'waits'; edge: Edge } | { at: number; what: 'alarm'; id: string; signal: Signal | 'the person'; edge: Edge } | { at: number; what: 'locked'; ids: string[] }
  | { at: number; what: 'won' } | { at: number; what: 'out' } | { at: number; what: 'stuck' }
export interface Move { at: number; fixes: Fix[] }
export interface Week { events: Happening[]; won: number | null; out: number | null; noticed: number | null }

/** A number from 0 to 1 that belongs to this seed and this question, whatever was asked before. */
export function chance(seed: number, ...of: (string | number)[]): number {
  let h = 2166136261 ^ seed; const s = of.join('|')
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  h = Math.imul(h ^ h >>> 15, 2246822519); h = Math.imul(h ^ h >>> 13, 3266489917); return ((h ^ h >>> 16) >>> 0) / 2 ** 32
}
const between = ([a, b]: [number, number], x: number) => a + (b - a) * x

/** When a sign-in is open on a day. The first name on a workstation works there. Everybody else only visits. */
export function visit(d: Directory, seed: number, who: string, on: string, day: number): [number, number] {
  const c = d.computers.find(x => x.id === on), r = (k: string) => chance(seed, who, on, day, k)
  if (c && (c.role ?? 'workstation') === 'workstation' && c.signedIn?.[0] === who) return [day * DAY + 480 + r('in') * 60, day * DAY + 960 + r('out') * 75]
  const from = day * DAY + 540 + r('in') * 360
  return [from, r('left') < .25 ? (day + 1) * DAY + 540 : from + 30 + r('out') * 90]
}
export function isOpen(d: Directory, seed: number, who: string, on: string, t: number) { const day = Math.floor(t / DAY); for (const x of [day, day - 1]) if (x >= 0) { const [a, b] = visit(d, seed, who, on, x); if (t >= a && t < b) return true } return false }
function opens(d: Directory, seed: number, who: string, on: string, t: number) { if (isOpen(d, seed, who, on, t)) return t; for (let x = Math.floor(t / DAY); x < 7; x++) { const [a] = visit(d, seed, who, on, x); if (a >= t) return a } return Infinity }

export interface Asked { seed?: number; moves?: Move[]; start?: string; until?: number; realms?: Map<string, Realm> }
export function live(d: Directory, { seed = 1, moves = [], start = d.start ?? d.people.find(p => !p.disabled)?.id, until = WEEK, realms = new Map() }: Asked = {}): Week {
  const events: Happening[] = [], locked = new Set<string>(), mine = new Set<string>()
  /** Which account brought each group. A locked account takes its groups with it. */
  const holder = new Map<string, string>()
  /** Which account took each thing. Defenders who lock an account also look at what it did. */
  const trail = new Map<string, string>()
  const week: Week = { events, won: null, out: null, noticed: null }
  if (!start) return week
  const line = [...moves].sort((a, b) => a.at - b.at)
  const at = (t: number) => { let n = 0; while (n < line.length && line[n]!.at <= t) n++; let r = realms.get(String(n)); if (!r) { let now = d; for (let i = 0; i < n; i++) now = apply(now, line[i]!.fixes); realms.set(String(n), r = new Realm(now)) } return r }
  const answers: { at: number; ids: string[] }[] = []
  let t = MORNING + 30 + chance(seed, 'begin') * 240, tries = 0
  const alarm = (when: number, id: string, signal: Signal | 'the person', edge: Edge, answer: number, ids: string[]) => { if (when > until) return; events.push({ at: when, what: 'alarm', id, signal, edge }); week.noticed = Math.min(week.noticed ?? Infinity, when); answers.push({ at: when + answer, ids }) }
  /** Defenders lock what they saw. Whatever happens before `now` is done first. */
  const settle = (now: number) => {
    for (const a of answers.filter(a => a.at <= now).sort((x, y) => x.at - y.at)) {
      answers.splice(answers.indexOf(a), 1); const all = new Set(a.ids); for (const x of all) for (const [thing, by] of trail) if (by === x && thing !== DOMAIN) all.add(thing)
      const ids = [...all].filter(x => !locked.has(x) && real(x)); if (!ids.length) continue
      for (const x of ids) { locked.add(x); mine.delete(x); for (const [g, by] of holder) if (by === x) { mine.delete(g); holder.delete(g) } } events.push({ at: a.at, what: 'locked', ids })
      if (![...mine].some(x => real(x)) && week.out === null) { week.out = a.at; events.push({ at: a.at, what: 'out' }) }
    }
  }
  const real = (id: string) => { const k = at(t).get(id)?.kind; return k === 'person' || k === 'service' || k === 'computer' }
  const answer = () => d.watch?.answer ?? 60
  mine.add(start); events.push({ at: t, what: 'begins', id: start })
  const look = 20 + chance(seed, 'look') * 60; events.push({ at: t, what: 'looks', until: t + look }); t += look
  const failed = new Set<string>()
  while (t < until && tries++ < 400) {
    settle(t); if (week.out !== null) break
    const r = at(t), way = choose(r, mine, locked, failed, e => e.step === 'HasSession' ? Math.min(600, opens(r.d, seed, e.to, e.from, t) - t > 0 ? 180 : 0) : 0)
    if (!way) { events.push({ at: t, what: 'stuck' }); const next = [...line.map(m => m.at), ...answers.map(a => a.at)].filter(x => x > t).sort((a, b) => a - b)[0]; if (!next) break; t = next + .01; failed.clear(); continue }
    const e = way.find(x => !WORDS[x.step].free)
    if (!e) { week.won = t; events.push({ at: t, what: 'won' }); break }
    if (e.step === 'HasSession' && !isOpen(r.d, seed, e.to, e.from, t)) {
      const last = events.at(-1); if (!(last?.what === 'waits' && last.edge.to === e.to && last.edge.from === e.from)) events.push({ at: t, what: 'waits', edge: e })
      t = Math.min(t + 60, Math.max(t + 1, opens(r.d, seed, e.to, e.from, t))); continue
    }
    const p = PACE[e.step], done = t + between(p.time, chance(seed, e.from, e.to, e.step, 'time')); events.push({ at: t, what: 'tries', edge: e, until: done }); settle(done); t = done
    if (t > until) break
    if (week.out !== null) break
    const still = at(t).edges.some(x => x.from === e.from && x.to === e.to && x.step === e.step)
    // the account that did it: the nearest one on the way that a defender can lock
    const doer = [...way.slice(0, way.indexOf(e)).flatMap(x => [x.from, x.to]), e.from].reverse().map(x => holder.get(x) ?? x).find(x => mine.has(x) && real(x)) ?? [...mine].filter(real).at(-1) ?? start
    if (!still || locked.has(e.from) || locked.has(doer)) { events.push({ at: t, what: 'fails', edge: e, why: still ? 'The account was locked in time.' : 'That way was closed in the meantime.' }); continue }
    if (e.step === 'WriteSPN' && chance(seed, e.to, 'guess') > .3) { failed.add(`${e.from}>${e.to}>${e.step}`); events.push({ at: t, what: 'fails', edge: e, why: 'The password could not be guessed.' }); continue }
    const get = (x: string) => { mine.add(x); if (!real(x)) holder.set(x, doer) }
    for (const x of way.slice(0, way.indexOf(e))) get(x.to)
    get(e.to); if (real(e.to) && e.to !== doer) trail.set(e.to, doer); events.push({ at: t, what: 'takes', edge: e, id: e.to, by: doer })
    const both = [doer, ...(e.to !== DOMAIN && real(e.to) ? [e.to] : [])]
    if (p.signal && d.watch?.signals.includes(p.signal)) alarm(t + 1 + chance(seed, e.to, 'seen') * 9, doer, p.signal, e, answer(), both)
    else if (e.step === 'ForceChangePassword' && chance(seed, e.to, 'tells') < .5) { const day = Math.floor(t / DAY), m = t % DAY, near = m > 480 && m < 1000 ? t + 10 + chance(seed, e.to, 'when') * 120 : (m <= 480 ? day : day + 1) * DAY + 500 + chance(seed, e.to, 'when') * 60; alarm(near, e.to, 'the person', e, answer(), both) }
    if (e.to === DOMAIN) { week.won = t; events.push({ at: t, what: 'won' }); break }
  }
  if (week.won === null && week.out === null) settle(until)
  events.sort((a, b) => a.at - b.at)
  const end = week.won ?? week.out; if (end !== null) week.events = events.filter(e => e.at <= end)
  if (week.noticed !== null && end !== null && week.noticed > end) week.noticed = null
  return week
}
/** The way that is likely to be the quickest from everything the intruder already has. */
function choose(r: Realm, mine: Set<string>, locked: Set<string>, failed: Set<string>, wait: (e: Edge) => number): Edge[] | null {
  const best = new Map<string, number>(), by = new Map<string, Edge>(), open = new Set<string>(), done = new Set<string>()
  for (const id of mine) if (r.things.has(id)) { best.set(id, 0); open.add(id) }
  while (open.size) {
    let id = '', n = Infinity; for (const x of open) if (best.get(x)! < n) { n = best.get(x)!; id = x }
    open.delete(id); done.add(id); if (id === DOMAIN) break
    for (const e of r.out.get(id) ?? []) {
      if (done.has(e.to) || locked.has(e.to) || failed.has(`${e.from}>${e.to}>${e.step}`)) continue
      const p = PACE[e.step].time, w = n + (p[0] + p[1]) / 2 + wait(e) + .01
      if (w < (best.get(e.to) ?? Infinity)) { best.set(e.to, w); by.set(e.to, e); open.add(e.to) }
    }
  }
  if (!by.has(DOMAIN)) return mine.has(DOMAIN) ? [] : null
  const way: Edge[] = []; for (let x = DOMAIN; by.has(x); x = by.get(x)!.from) way.unshift(by.get(x)!)
  return way
}
export interface Odds { runs: number; /** Share of weeks in which the domain falls. */ falls: number; /** Share in which the intruder is thrown out. */ caught: number; /** Minutes from the first sign to the fall, in the middle one of those weeks. */ middle: number | null }
export function odds(d: Directory, o: Omit<Asked, 'seed' | 'realms'> = {}, runs = 300): Odds {
  const realms = new Map<string, Realm>(), took: number[] = []; let caught = 0
  for (let seed = 1; seed <= runs; seed++) { const w = live(d, { ...o, seed, realms }); if (w.won !== null) took.push(w.won - w.events[0]!.at); if (w.out !== null && w.won === null) caught++ }
  took.sort((a, b) => a - b)
  return { runs, falls: took.length / runs, caught: caught / runs, middle: took.length ? took[Math.floor(took.length / 2)]! : null }
}
export function clock(t: number) { const m = Math.floor(t); return `${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][Math.floor(m / DAY) % 7]} ${String(Math.floor(m % DAY / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` }
