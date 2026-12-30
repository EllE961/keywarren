/** Finds what to take away, so that fewer people can take over the domain while everybody can still do their work. */
import { DOMAIN, OWNERS, type Directory, type Right } from './design.ts'
import { Realm, type Cause, type Edge } from './engine.ts'
import { RIGHT_WORDS } from './say.ts'

export interface Fix { cause: Cause; /** Give this smaller right instead of taking everything away. */ instead?: Right }
export const key = (c: Cause) => JSON.stringify(c)

export function apply(d: Directory, fixes: Fix[]): Directory {
  const n = structuredClone(d), gone = new Set<number>(), drop = (l: string[] | undefined, x: string) => l?.filter(y => y !== x)
  for (const { cause: c, instead } of fixes) {
    if (c.type === 'permission') { if (instead) n.permissions[c.at]!.right = instead; else gone.add(c.at) }
    if (c.type === 'member') for (const x of [...n.people, ...n.groups, ...n.computers]) if (x.id === c.who) x.groups = drop(x.groups, c.group)
    if (c.type === 'admin') for (const x of n.computers) if (x.id === c.on) x.admins = drop(x.admins, c.who)
    if (c.type === 'signedIn') for (const x of n.computers) if (x.id === c.on) x.signedIn = drop(x.signedIn, c.who)
    if (c.type === 'actsFor') for (const x of n.computers) if (x.id === c.who) x.actsFor = drop(x.actsFor, c.on)
    if (c.type === 'reader') for (const x of n.people) if (x.id === c.on) x.readers = drop(x.readers, c.who)
    if (c.type === 'weak') for (const x of n.people) if (x.id === c.who) x.password = 'managed'
    if (c.type === 'template') for (const x of n.templates) if (x.id === c.on) x.approval = true
  }
  n.permissions = n.permissions.filter((_, i) => !gone.has(i))
  return n
}
/** People who can take over the domain, although nobody made them its administrator. */
export function exposed(r: Realm): string[] {
  const far = r.distances()
  return r.d.people.filter(p => !p.disabled && far.has(p.id) && !OWNERS.some(g => r.token.get(p.id)!.has(g))).map(p => p.id)
}
export const broken = (r: Realm) => r.d.needs.filter(n => !r.holds(n))
/** Something that is worth a try: every cause on some shortest way to the domain. */
function causes(r: Realm, who: string[]): Map<string, { cause: Cause; used: number }> {
  const m = new Map<string, { cause: Cause; used: number }>()
  for (const id of who) for (const e of r.path(id) ?? []) if (e.cause && !(e.cause.type === 'member' && OWNERS.includes(e.cause.group) && r.get(e.cause.who).kind === 'person')) { const k = key(e.cause), x = m.get(k); if (x) x.used++; else m.set(k, { cause: e.cause, used: 1 }) }
  return m
}
/** Leaving a group takes more away than the dangerous right, so it comes second when both help the same. */
const heavy = (f: Fix) => Number(f.cause.type === 'member' || f.cause.type === 'admin')
export interface Choice extends Fix { /** Still exposed afterwards. */ left: number; saved: number; breaks: number }
const sum = (r: Realm) => { const far = r.distances(); let n = 0; for (const p of r.d.people) n += far.has(p.id) ? 1 / (1 + far.get(p.id)!) : 0; return n }

export function choices(d: Directory): Choice[] {
  const r = new Realm(d), now = exposed(r), was = broken(r).length, out: (Choice & { sum: number })[] = []
  for (const { cause } of causes(r, now).values()) {
    const tries: Fix[] = [{ cause }]
    if (cause.type === 'permission') { const p = d.permissions[cause.at]!; for (const n of d.needs) if (n.right !== p.right && !tries.some(t => t.instead === n.right)) tries.push({ cause, instead: n.right }) }
    let best: (Choice & { sum: number }) | null = null
    for (const f of tries) {
      const x = new Realm(apply(d, [f])), left = exposed(x).length, c = { ...f, left, saved: now.length - left, breaks: Math.max(0, broken(x).length - was), sum: sum(x) }
      if (!best || c.breaks < best.breaks || (c.breaks === best.breaks && (c.left < best.left))) best = c
    }
    out.push(best!)
  }
  return out.sort((a, b) => a.breaks - b.breaks || a.left - b.left || Math.round((a.sum - b.sum) * 1e6) || heavy(a) - heavy(b))
}
export interface Plan { fixes: Fix[]; after: Directory[]; left: string[] }
/** One repair after another, each time the one that helps most and breaks nothing. */
export function plan(d: Directory, most = 40): Plan {
  const fixes: Fix[] = [], after: Directory[] = []; let now = d
  while (fixes.length < most) {
    const c = choices(now).find(x => x.breaks === 0); if (!c || !exposed(new Realm(now)).length) break
    now = apply(now, [c]); fixes.push(c.instead ? { cause: c.cause, instead: c.instead } : { cause: c.cause }); after.push(now)
  }
  return { fixes, after, left: exposed(new Realm(now)) }
}
/** A repair in one sentence. `d` is the directory just before it. */
export function sayFix(d: Directory, { cause: c, instead }: Fix): string {
  const r = new Realm(d), n = (id: string) => r.name(id), words = (x: Right, on: string) => x === 'ForceChangePassword' && r.get(on).kind !== 'unit' ? 'reset the password of' : RIGHT_WORDS[x]
  switch (c.type) {
    case 'permission': { const p = d.permissions[c.at]!; return instead ? `Let ${n(p.who)} only ${words(instead, p.on)} ${n(p.on)}, instead of ${RIGHT_WORDS[p.right].replace(/^have/, 'having')}` + (RIGHT_WORDS[p.right].startsWith('have') ? '.' : ' it.') : `Take from ${n(p.who)} the right to ${words(p.right, p.on)} ${n(p.on)}.` }
    case 'member': return `Take ${n(c.who)} out of ${n(c.group)}.`
    case 'admin': return `Take ${n(c.who)} out of the administrators of ${n(c.on)}.`
    case 'signedIn': return `Sign ${n(c.who)} out of ${n(c.on)}, and do not let that account sign in there again.`
    case 'actsFor': return `Do not let ${n(c.who)} act in the name of others on ${n(c.on)}.`
    case 'reader': return `Do not let ${n(c.who)} read the password of ${n(c.on)}.`
    case 'weak': return `Make ${n(c.who)} a managed service account, so that its password cannot be guessed.`
    case 'template': return `Ask for approval before ${n(c.on)} gives out a certificate.`
  }
}
export const same = (a: Edge, b: Edge) => a.from === b.from && a.to === b.to && a.step === b.step
export { DOMAIN }
