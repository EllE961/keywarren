/** Every question the terminal and an AI agent can ask. */
import { ADMIN_TEMPLATE, checkDirectory, DOMAIN, Mistake, SIGNALS, type Directory, type Signal } from './design.ts'
import { Realm, steps, type Edge } from './engine.ts'
import { read, write } from './file.ts'
import { guide } from './guide.ts'
import { importHound } from './import.ts'
import { clock, live, odds, type Happening } from './live.ts'
import { broken, choices, exposed, plan, sayFix } from './repair.ts'
import { RIGHT_WORDS } from './say.ts'
import { WORDS } from './words.ts'
import { unzip } from './zip.ts'

export interface Context { text(path: string): string; bytes(path: string): Uint8Array; examples: { id: string; text: string }[] }
type Input = Record<string, unknown>
export interface Result { text: string; data: unknown; /** Something is not as it should be. */ bad?: boolean }
export const INPUTS: Record<string, { type: string; help: string; of?: string }> = {
  file: { type: 'string', help: 'The directory, a .yaml file.' }, other: { type: 'string', help: 'A second version of the directory, a .yaml file.' }, name: { type: 'string', help: 'The id of an example.' },
  from: { type: 'string', help: 'Whose account is stolen, by id. Without it, the start in the file.' }, to: { type: 'string', help: 'What the intruder wants, by id. Without it, the domain.' }, thing: { type: 'string', help: 'The id of anything in the file.' },
  seed: { type: 'number', help: 'Which week to play. The same number gives the same week.' }, watch: { type: 'array', of: 'string', help: `What the defenders watch: ${SIGNALS.join(', ')}.` }, answer: { type: 'number', help: 'Minutes until defenders answer an alarm.' },
  files: { type: 'array', of: 'string', help: "What BloodHound's collector wrote: the .zip file, or its .json files." },
}
const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`
const open = (c: Context, i: Input, key = 'file'): Directory => {
  const d = read(c.text(String(i[key]))); if (i.watch === undefined && i.answer === undefined) return d
  return checkDirectory({ ...d, watch: { signals: (i.watch as Signal[] | undefined) ?? d.watch?.signals ?? [], answer: (i.answer as number | undefined) ?? d.watch?.answer ?? 60 } })
}
const known = (r: Realm, id: string, k: string) => { if (!r.things.has(id)) throw new Mistake(k, `there is no ${id}. Known: ${[...r.things.keys()].slice(0, 40).join(', ')}.`); return id }
const from = (r: Realm, i: Input) => { const id = (i.from as string | undefined) ?? r.d.start; if (!id) throw new Mistake('from', INPUTS.from!.help); return known(r, id, 'from') }
const line = (r: Realm, e: Edge) => `${r.name(e.from)} ${WORDS[e.step].plain} ${r.name(e.to)}`
const show = (r: Realm, way: Edge[]) => { let n = 0; return way.map(e => `${WORDS[e.step].free ? '    ' : String(++n).padStart(4)}  ${line(r, e)}${WORDS[e.step].free ? '' : `\n        It means: ${WORDS[e.step].does}${WORDS[e.step].chance ? `\n        By chance: ${WORDS[e.step].chance}` : ''}\n        You would see: ${WORDS[e.step].seen}\n        To close it: ${WORDS[e.step].close}`}`).join('\n') }
const pct = (x: number) => `${Math.round(x * 100)} of 100`
export function tell(r: Realm, e: Happening): string {
  const n = (x: string) => r.name(x)
  switch (e.what) {
    case 'begins': return `The intruder signs in as ${n(e.id)}.`; case 'looks': return 'They look around.'; case 'tries': return `Trying: ${line(r, e.edge)}.`; case 'takes': return `Taken: ${n(e.id)}. ${line(r, e.edge)}.`
    case 'fails': return `Not taken: ${n(e.edge.to)}. ${e.why}`; case 'waits': return `Waiting until ${n(e.edge.to)} signs in on ${n(e.edge.from)}.`; case 'alarm': return e.signal === 'the person' ? `${n(e.id)} notices that the password no longer works.` : `Alarm: ${e.signal}, by ${n(e.id)}.`
    case 'locked': return `Defenders lock ${e.ids.map(n).join(', ')}.`; case 'won': return 'The domain is lost.'; case 'out': return 'The intruder has nothing left.'; case 'stuck': return 'The intruder finds no way on.'
  }
}
export const COMMANDS: { name: string; does: string; needs: string[]; takes: string[]; run(c: Context, i: Input): Result | Promise<Result> }[] = [
  { name: 'guide', does: 'Everything a file can hold, how rights are read, and what is left out. Read this first.', needs: [], takes: [], run: () => { const t = guide(); return { text: t, data: t } } },
  { name: 'example', does: 'Lists the examples, or prints one to start from.', needs: [], takes: ['name'], run: (c, i) => {
    if (!i.name) { const t = c.examples.map(e => `${e.id.padEnd(20)}${read(e.text).about ?? ''}`).join('\n'); return { text: t, data: t } }
    const e = c.examples.find(e => e.id === i.name); if (!e) throw new Mistake('name', `there is no example ${i.name}. Known: ${c.examples.map(e => e.id).join(', ')}.`); return { text: e.text.trimEnd(), data: e.text } } },
  { name: 'check', does: 'Checks a file, counts who can take over the domain, and tells whether the needed work is still possible.', needs: ['file'], takes: [], run: (c, i) => {
    const d = open(c, i), r = new Realm(d), x = exposed(r), far = r.distances(), b = broken(r), rings = new Map<number, string[]>(); for (const id of x) rings.set(far.get(id)!, [...(rings.get(far.get(id)!) ?? []), id])
    const out = [`${d.name}: ${many(d.people.length, 'account')}, ${many(d.groups.length, 'group')}, ${many(d.computers.length, 'computer')}, ${many(d.permissions.length, 'permission')}.`, x.length ? `${many(x.length, 'account')} can take over the domain without being its administrator:` : 'Nobody can take over the domain who is not its administrator.']
    for (const [n, l] of [...rings].sort((a, b) => a[0] - b[0])) out.push(`  in ${many(n, 'step')}: ${l.slice(0, 12).map(id => r.name(id)).join(', ')}${l.length > 12 ? `, and ${l.length - 12} more` : ''}`)
    for (const n of b) out.push(`Work that is not possible: ${r.name(n.who)} should ${RIGHT_WORDS[n.right]} ${r.name(n.on)}.${n.why ? ` ${n.why}` : ''}`)
    if (d.needs.length && !b.length) out.push(`All needed work is possible (${d.needs.length} checked).`); if (!d.needs.length) out.push("No 'needs' are written down, so a repair cannot know what must keep working.")
    return { text: out.join('\n'), data: { exposed: x.map(id => ({ id, steps: far.get(id) })), broken: b }, bad: x.length > 0 || b.length > 0 } } },
  { name: 'path', does: 'The shortest way from a stolen account to the domain: what each step means, what you would see, and how to close it.', needs: ['file'], takes: ['from', 'to'], run: (c, i) => {
    const r = new Realm(open(c, i)), a = from(r, i), b = known(r, (i.to as string | undefined) ?? DOMAIN, 'to'), way = r.path(a, b)
    if (!way) return { text: `${r.name(a)} has no way to ${r.name(b)}.`, data: null }
    return { text: `${r.name(a)} reaches ${r.name(b)} in ${many(steps(way), 'step')}.\n\n${show(r, way)}`, data: way, bad: true } } },
  { name: 'reach', does: 'Everything a stolen account can take over, and after how many steps.', needs: ['file'], takes: ['from'], run: (c, i) => {
    const r = new Realm(open(c, i)), a = from(r, i), l = [...r.reach(a)].filter(([id]) => id !== a && id !== ADMIN_TEMPLATE && r.get(id).kind !== 'unit').sort((x, y) => x[1] - y[1])
    return { text: l.length ? [`From ${r.name(a)}, ${many(l.length, 'thing')} can be taken:`, ...l.slice(0, 60).map(([id, n]) => `${String(n).padStart(4)}  ${r.name(id)} (${id})`), ...(l.length > 60 ? [`      and ${l.length - 60} more`] : [])].join('\n') : `${r.name(a)} can take over nothing.`, data: l.map(([id, n]) => ({ id, steps: n })) } } },
  { name: 'who', does: 'One thing up close: what it can do, and who can take it over directly.', needs: ['file', 'thing'], takes: [], run: (c, i) => {
    const r = new Realm(open(c, i)), id = known(r, String(i.thing), 'thing'), t = r.get(id), far = r.distances().get(id), out = r.out.get(id) ?? [], into = r.into.get(id) ?? [], l = (x: Edge[]) => x.length ? x.slice(0, 40).map(e => `  ${line(r, e)}`).join('\n') + (x.length > 40 ? `\n  and ${x.length - 40} more` : '') : '  nothing'
    return { text: `${t.name}, ${t.kind}${t.unit ? ` in ${t.unit}` : ''}. ${far === undefined ? 'No way to the domain.' : `${many(far, 'step')} from the domain.`}${t.guarded ? '\nProtected: its permissions come from the admin template.' : ''}\n\nWhat it can do\n${l(out)}\n\nWho can take it over\n${l(into)}`, data: { ...t, steps: far ?? null, out, into } } } },
  { name: 'plan', does: 'The fewest repairs it can find that put everybody outside, without stopping needed work. Can save the repaired directory.', needs: ['file'], takes: [], run: (c, i) => {
    const d = open(c, i), p = plan(d); let x = d; const said = p.fixes.map((f, n) => { const s = sayFix(x, f); x = p.after[n]!; return { do: s, left: exposed(new Realm(x)).length } })
    if (!said.length) { const n = exposed(new Realm(d)).length; return { text: n ? `${many(n, 'account')} can take over the domain, but no single repair helps without stopping needed work.` : 'There is nothing to repair.', data: { repairs: [], left: p.left }, bad: n > 0 } }
    return { text: [...said.map((s, n) => `${String(n + 1).padStart(4)}  ${s.do}\n        ${s.left ? `${s.left} still ${s.left === 1 ? 'has' : 'have'} a way.` : 'Nobody has a way any more.'}`), ...(d.needs.length ? [] : ['', "No 'needs' are written down. Check with the people concerned before taking anything away."])].join('\n'), data: { repairs: said, left: p.left, file: write(x) }, bad: true } } },
  { name: 'choices', does: 'Every single repair that is worth a try, with how many it saves and what it would stop.', needs: ['file'], takes: [], run: (c, i) => {
    const d = open(c, i), l = choices(d); return { text: l.length ? l.slice(0, 25).map(x => `${sayFix(d, x)}\n        ${x.saved} safer, ${x.left} left${x.breaks ? `, but stops ${many(x.breaks, 'kind of needed work', 'kinds of needed work')}` : ''}.`).join('\n') : 'There is nothing to repair.', data: l.map(x => ({ do: sayFix(d, x), ...x })) } } },
  { name: 'week', does: 'Plays one week with an intruder inside, minute by minute, while the defenders watch.', needs: ['file'], takes: ['from', 'seed', 'watch', 'answer'], run: (c, i) => {
    const d = open(c, i), r = new Realm(d), w = live(d, { start: from(r, i), seed: (i.seed as number | undefined) ?? 1 })
    return { text: w.events.map(e => `${clock(e.at)}  ${tell(r, e)}`).join('\n'), data: { won: w.won, out: w.out, noticed: w.noticed, events: w.events }, bad: w.won !== null } } },
  { name: 'odds', does: 'Plays 300 weeks and counts in how many the domain falls. For comparing two versions, not for forecasting.', needs: ['file'], takes: ['from', 'watch', 'answer'], run: (c, i) => {
    const d = open(c, i), r = new Realm(d), a = from(r, i), o = odds(d, { start: a }), held = Math.max(0, 1 - o.falls - o.caught)
    return { text: `Starting from ${r.name(a)}, watching ${d.watch?.signals.join(', ') || 'nothing'}, answer in ${d.watch?.answer ?? 60} minutes:\n  the domain falls in ${pct(o.falls)} weeks${o.middle === null ? '' : `, usually after ${o.middle < 120 ? `${Math.round(o.middle)} minutes` : `${Math.round(o.middle / 60)} hours`}`}\n  the intruder is thrown out in ${pct(o.caught)}\n  the intruder stays inside but gets no further in ${pct(held)}\nThe time each step takes is assumed. Compare versions with it, do not forecast.`, data: { ...o, stays: held } } } },
  { name: 'compare', does: 'What a change did: who came closer to the domain, who got away from it, and which work stopped.', needs: ['file', 'other'], takes: [], run: (c, i) => {
    const a = new Realm(open(c, i)), b = new Realm(open(c, i, 'other')), fa = a.distances(), fb = b.distances(), was = broken(a).length, now = broken(b), l: { id: string; before: number | null; after: number | null }[] = []
    for (const p of b.d.people) { if (!a.things.has(p.id) && !fb.has(p.id)) continue; const x = fa.get(p.id) ?? null, y = fb.get(p.id) ?? null; if (x !== y) l.push({ id: p.id, before: x, after: y }) }
    const say = (n: number | null) => n === null ? 'no way' : many(n, 'step'), worse = l.filter(x => (x.after ?? 1e9) < (x.before ?? 1e9))
    return { text: [`Before: ${exposed(a).length} could take over the domain. After: ${exposed(b).length}.`, ...l.slice(0, 60).map(x => `  ${b.name(x.id)}: ${say(x.before)} before, ${say(x.after)} now${worse.includes(x) ? ', closer' : ''}`), ...now.map(n => `Not possible: ${b.name(n.who)} should ${RIGHT_WORDS[n.right]} ${b.name(n.on)}.`)].join('\n'), data: { changed: l, broken: now }, bad: worse.length > 0 || now.length > was } } },
  { name: 'import', does: "Reads what BloodHound's collector wrote about a domain and prints a Keywarren file. It reads files only.", needs: ['files'], takes: [], run: async (c, i) => {
    const l = i.files; if (!Array.isArray(l) || !l.length) throw new Mistake('files', INPUTS.files!.help); const parts: { name: string; text: string }[] = []
    for (const f of l as string[]) if (/\.zip$/i.test(f)) parts.push(...await unzip(c.bytes(f))); else parts.push({ name: f, text: c.text(f) })
    const { directory, notes } = importHound(parts); const t = `${notes.map(n => `# ${n}\n`).join('')}${write(directory)}`; return { text: t.trimEnd(), data: { notes, file: write(directory) } } } },
]
export async function call(c: Context, name: string, input: Input): Promise<Result> {
  const cmd = COMMANDS.find(x => x.name === name)
  if (!cmd) throw new Mistake('command', `there is no command ${name}. Known: ${COMMANDS.map(x => x.name).join(', ')}.`)
  for (const [k, v] of Object.entries(input)) {
    if (![...cmd.needs, ...cmd.takes].includes(k)) throw new Mistake(k, `${name} does not take this.`)
    const t = INPUTS[k]!.type; if (t === 'array' ? !Array.isArray(v) || v.some(x => typeof x !== 'string') : typeof v !== t || Number.isNaN(v)) throw new Mistake(k, `must be ${t === 'array' ? 'a list of words' : `a ${t}`}.`)
  }
  for (const k of cmd.needs) if (input[k] === undefined) throw new Mistake(k, `is missing. ${INPUTS[k]!.help}`)
  return cmd.run(c, input)
}
