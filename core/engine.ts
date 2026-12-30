/** Works out who can take over what. It knows nothing about the screen. */
import { ADMIN_TEMPLATE, BUILT_IN, DOMAIN, OWNERS, PROTECTED, type Computer, type Directory, type Kind, type Need, type Permission, type Person, type Right } from './design.ts'
import { WORDS, type Step } from './words.ts'

/** The one thing in the file that makes a step possible, so that it can be taken away. */
export type Cause =
  | { type: 'permission'; at: number } | { type: 'member'; who: string; group: string } | { type: 'admin'; who: string; on: string } | { type: 'signedIn'; who: string; on: string }
  | { type: 'actsFor'; who: string; on: string } | { type: 'reader'; who: string; on: string } | { type: 'weak'; who: string } | { type: 'template'; on: string }
export interface Edge { from: string; to: string; step: Step; cause?: Cause; also?: Cause }
export interface Thing { id: string; name: string; kind: Kind; unit?: string; note?: string; guarded: boolean; built: boolean; person?: Person; computer?: Computer }

const ATOMS = ['WriteDacl', 'WriteOwner', 'ForceChangePassword', 'AddMember', 'AddSelf', 'AddKeyCredentialLink', 'WriteSPN', 'ReadLAPSPassword', 'AddAllowedToAct', 'WriteGPLink', 'GetChanges', 'GetChangesAll', 'Edit'] as const
type Atom = typeof ATOMS[number]
const GIVES: Record<Right, readonly Atom[]> = {
  GenericAll: ATOMS, GenericWrite: ['AddMember', 'AddSelf', 'AddKeyCredentialLink', 'WriteSPN', 'AddAllowedToAct', 'WriteGPLink', 'Edit'],
  WriteDacl: ['WriteDacl'], WriteOwner: ['WriteOwner'], Owns: ['WriteDacl'], ForceChangePassword: ['ForceChangePassword'], AddMember: ['AddMember', 'AddSelf'], AddSelf: ['AddSelf'],
  AddKeyCredentialLink: ['AddKeyCredentialLink'], WriteSPN: ['WriteSPN'], ReadLAPSPassword: ['ReadLAPSPassword'], AddAllowedToAct: ['AddAllowedToAct'], WriteGPLink: ['WriteGPLink'], GetChanges: ['GetChanges'], GetChangesAll: ['GetChangesAll'],
}
/** Which of those take over a thing of this kind. */
const USE: Record<Kind, readonly Atom[]> = {
  person: ['ForceChangePassword', 'AddKeyCredentialLink', 'WriteSPN', 'WriteDacl', 'WriteOwner'], service: ['ForceChangePassword', 'AddKeyCredentialLink', 'WriteSPN', 'WriteDacl', 'WriteOwner'],
  group: ['AddMember', 'AddSelf', 'WriteDacl', 'WriteOwner'], computer: ['AddKeyCredentialLink', 'AddAllowedToAct', 'ReadLAPSPassword', 'WriteDacl', 'WriteOwner'],
  unit: ['WriteDacl', 'WriteOwner', 'WriteGPLink'], policy: ['Edit', 'WriteDacl', 'WriteOwner'], template: ['Edit', 'WriteDacl', 'WriteOwner'],
  domain: ['WriteDacl', 'WriteOwner', 'WriteGPLink'], adminTemplate: ['WriteDacl', 'WriteOwner'],
}
const fits = (p: Permission, k: Kind) => !p.only || (p.only === 'people' ? k === 'person' || k === 'service' : p.only === 'groups' ? k === 'group' : k === 'computer')
interface Entry { p: Permission; at: number; far: number }

export class Realm {
  things = new Map<string, Thing>(); edges: Edge[] = []
  out = new Map<string, Edge[]>(); into = new Map<string, Edge[]>()
  /** Every group a thing is in, also through other groups, and the thing itself. */
  token = new Map<string, Set<string>>()
  d: Directory
  private on = new Map<string, { p: Permission; at: number }[]>()
  constructor(d: Directory) {
    this.d = d; d.permissions.forEach((p, at) => push(this.on, p.on, { p, at }))
    const add = (t: Omit<Thing, 'guarded' | 'built'> & { built?: boolean }) => this.things.set(t.id, { guarded: false, built: false, ...t })
    add({ id: DOMAIN, name: d.domain, kind: 'domain', built: true })
    add({ id: ADMIN_TEMPLATE, name: 'AdminSDHolder', kind: 'adminTemplate', built: true })
    for (const g of BUILT_IN) add({ ...pick(g), kind: 'group', built: true })
    for (const u of d.units) add({ id: u.path, name: u.path.split('/').pop()!, kind: 'unit', unit: u.path.includes('/') ? u.path.slice(0, u.path.lastIndexOf('/')) : undefined, note: u.note })
    for (const g of d.groups) add({ ...pick(g), kind: 'group', built: BUILT_IN.some(b => b.id === g.id) })
    for (const p of d.people) add({ ...pick(p), kind: p.service ? 'service' : 'person', person: p })
    for (const c of d.computers) add({ ...pick(c), kind: 'computer', computer: c })
    for (const p of d.policies) add({ id: p.id, name: p.name, kind: 'policy', note: p.note })
    for (const t of d.templates) add({ id: t.id, name: t.name, kind: 'template', note: t.note })
    this.members(); this.permissions(); this.rest()
    for (const e of this.edges) { push(this.out, e.from, e); push(this.into, e.to, e) }
  }
  get(id: string) { return this.things.get(id)! }
  name(id: string) { return this.things.get(id)?.name ?? id }
  private edge(from: string, to: string, step: Step, cause?: Cause, also?: Cause) { if (from !== to) this.edges.push({ from, to, step, ...(cause && { cause }), ...(also && { also }) }) }

  private up = new Map<string, string[]>()
  private members() {
    const { d } = this
    for (const x of [...d.people, ...d.groups, ...d.computers]) for (const g of x.groups ?? []) { push(this.up, x.id, g); if (!('disabled' in x && x.disabled)) this.edge(x.id, g, 'MemberOf', { type: 'member', who: x.id, group: g }) }
    for (const p of d.people) push(this.up, p.id, 'domain-users')
    for (const c of d.computers) push(this.up, c.id, 'domain-computers')
    for (const id of this.things.keys()) { const s = new Set([id]); for (const x of s) for (const g of this.up.get(x) ?? []) s.add(g); this.token.set(id, s) }
    for (const t of this.things.values()) t.guarded = (t.kind === 'person' || t.kind === 'service' || t.kind === 'group' || t.kind === 'computer') && ([...this.token.get(t.id)!].some(g => PROTECTED.includes(g)) || t.computer?.role === 'controller')
    // everybody is in Domain Users, so its steps are drawn only when it can do something
    this.common = () => {
      const used = new Set(this.edges.map(e => e.from))
      const far = (g: string) => used.has(g) || (this.up.get(g) ?? []).length > 0
      if (far('domain-users')) for (const p of d.people) if (!p.disabled) this.edge(p.id, 'domain-users', 'MemberOf')
      if (far('domain-computers')) for (const c of d.computers) this.edge(c.id, 'domain-computers', 'MemberOf')
    }
  }
  private common = () => {}

  /** The permission list of a thing, nearest first, as the directory reads it. Guarded things take theirs from the admin template. */
  entries(id: string): Entry[] {
    const t = this.get(id), out: Entry[] = [], on = (x: string) => this.on.get(x) ?? []
    if (t.guarded) for (const x of on(ADMIN_TEMPLATE)) out.push({ ...x, far: 0 })
    else {
      for (const x of on(id)) out.push({ ...x, far: 0 })
      if (id !== DOMAIN && t.kind !== 'policy' && t.kind !== 'template' && t.kind !== 'adminTemplate' && !t.built) {
        let u = t.unit, far = 1
        for (;;) { for (const x of on(u ?? DOMAIN)) if (!x.p.here && x.p.right !== 'Owns' && fits(x.p, t.kind)) out.push({ ...x, far }); if (!u) break; u = this.get(u).unit; far++ }
      }
    }
    return out.sort((a, b) => a.far - b.far || Number(b.p.deny ?? false) - Number(a.p.deny ?? false))
  }
  /** Which parts of a right somebody really has, after everything that is denied. */
  private left(who: string, right: Right, at: Entry, all: Entry[]): Atom[] {
    const me = this.token.get(who)!
    return GIVES[right].filter(a => { for (const e of all) { if (e === at) return true; if (e.p.deny && me.has(e.p.who) && GIVES[e.p.right].includes(a)) return false } return true })
  }
  /** Is this right really there, also through groups and folders? */
  holds(n: Need): boolean {
    const t = this.get(n.on), on = t.kind === 'unit' ? [...this.things.values()].filter(x => (x.kind === 'person' || x.kind === 'service') && !x.guarded && this.inside(x, n.on)).map(x => x.id) : [n.on]
    const want = GIVES[n.right], me = this.token.get(n.who)!
    return on.every(id => { const all = this.entries(id); return want.every(a => all.some(e => !e.p.deny && me.has(e.p.who) && this.left(n.who, e.p.right, e, all).includes(a))) })
  }
  inside(t: Thing, unit: string) { let u = t.unit; while (u) { if (u === unit) return true; u = this.get(u).unit } return false }

  private permissions() {
    const doers = [...this.things.values()].filter(t => t.kind === 'person' || t.kind === 'service' || t.kind === 'computer')
    const under = (g: string) => doers.filter(t => this.token.get(t.id)!.has(g))
    for (const t of this.things.values()) {
      const all = this.entries(t.id), denied = all.some(e => e.p.deny)
      for (const e of all) {
        if (e.p.deny) continue
        const use = USE[t.kind].filter(a => a !== 'ReadLAPSPassword' || t.computer?.laps)
        const works = (who: string) => this.left(who, e.p.right, e, all).some(a => use.includes(a))
        const step: Step = e.p.right as Step, cause: Cause = { type: 'permission', at: e.at }
        if (e.p.right === 'GetChanges' || e.p.right === 'GetChangesAll') continue
        if (!denied) { if (works(e.p.who)) this.edge(e.p.who, t.id, step, cause); continue }
        const group = this.get(e.p.who).kind === 'group', who = group ? under(e.p.who) : []
        if (works(e.p.who) && who.every(x => works(x.id))) this.edge(e.p.who, t.id, step, cause)
        else for (const x of who) if (works(x.id)) this.edge(x.id, t.id, step, cause)
      }
    }
    // copying the directory needs two rights together, and they may come from two different groups
    const all = this.entries(DOMAIN), one = all.filter(e => !e.p.deny && e.p.right === 'GetChanges'), two = all.filter(e => !e.p.deny && e.p.right === 'GetChangesAll')
    if (one.length && two.length) {
      const pair = (id: string) => { const me = this.token.get(id)!, ok = (l: Entry[], a: Right & Atom) => l.find(e => me.has(e.p.who) && this.left(id, a, e, all).includes(a)); const x = ok(one, 'GetChanges'), y = ok(two, 'GetChangesAll'); return x && y ? [x, y] as const : null }
      for (const t of this.things.values()) {
        if (!this.token.has(t.id) || !['person', 'service', 'computer', 'group'].includes(t.kind)) continue
        const p = pair(t.id); if (!p || [...this.token.get(t.id)!].some(g => g !== t.id && pair(g))) continue
        this.edge(t.id, DOMAIN, 'DCSync', { type: 'permission', at: p[1].at }, { type: 'permission', at: p[0].at })
      }
    }
  }

  private rest() {
    const { d } = this, on = (id: string) => !this.get(id).person?.disabled
    for (const g of OWNERS) this.edge(g, DOMAIN, 'Owner')
    for (const c of d.computers) {
      for (const a of c.admins ?? []) this.edge(a, c.id, 'AdminTo', { type: 'admin', who: a, on: c.id })
      for (const p of c.signedIn ?? []) if (on(p)) this.edge(c.id, p, 'HasSession', { type: 'signedIn', who: p, on: c.id })
      for (const x of c.actsFor ?? []) this.edge(c.id, x, 'AllowedToDelegate', { type: 'actsFor', who: c.id, on: x })
      if (c.role === 'controller') this.edge(c.id, DOMAIN, 'Controller')
    }
    for (const p of d.people) if (p.service && on(p.id)) {
      if (p.password === 'weak') this.edge('domain-users', p.id, 'WeakService', { type: 'weak', who: p.id })
      if (p.password === 'managed') for (const r of p.readers ?? []) this.edge(r, p.id, 'ReadGMSAPassword', { type: 'reader', who: r, on: p.id })
    }
    for (const t of this.things.values()) if ((t.kind === 'person' || t.kind === 'service' || t.kind === 'group' || t.kind === 'computer' || t.kind === 'unit') && t.unit && !t.guarded) this.edge(t.unit, t.id, 'Contains')
    for (const t of this.things.values()) if (t.guarded && !t.built) this.edge(ADMIN_TEMPLATE, t.id, 'Contains')
    for (const g of PROTECTED) this.edge(ADMIN_TEMPLATE, g, 'Contains')
    const blocks = new Set(d.units.filter(u => u.blocksPolicies).map(u => u.path))
    for (const p of d.policies) for (const l of p.links) for (const c of d.computers) {
      let u = c.unit, hit = l === DOMAIN, stop = false
      while (u && !(u === l)) { if (blocks.has(u)) stop = true; u = this.get(u).unit }
      if (u === l) hit = true
      if (hit && (!stop || p.enforced)) this.edge(p.id, c.id, 'GPLink')
    }
    for (const t of d.templates) {
      if (t.anyName && t.signIn && !t.approval) for (const e of t.enroll) this.edge(e, DOMAIN, 'Certificate', { type: 'template', on: t.id })
      this.edge(t.id, DOMAIN, 'TemplateControl')
    }
    this.common()
  }

  /** Steps from everything to one goal. Being in a group is no step of its own. */
  distances(goal = DOMAIN, luck = true): Map<string, number> { return spread(goal, id => (this.into.get(id) ?? []).filter(e => luck || !WORDS[e.step].chance).map(e => [e.from, WORDS[e.step].free ? 0 : 1])) }
  /** Everything that one start can take over, and after how many steps. */
  reach(from: string, luck = true): Map<string, number> { return spread(from, id => (this.out.get(id) ?? []).filter(e => luck || !WORDS[e.step].chance).map(e => [e.to, WORDS[e.step].free ? 0 : 1])) }
  /** The shortest way. Between equal ways it takes the one that needs no luck and passes fewer things. */
  path(from: string, to = DOMAIN, luck = true): Edge[] | null {
    const best = new Map<string, number>([[from, 0]]), by = new Map<string, Edge>(), open = new Set([from]), done = new Set<string>()
    while (open.size) {
      let id = '', n = Infinity
      for (const x of open) if (best.get(x)! < n) { n = best.get(x)!; id = x }
      open.delete(id); done.add(id)
      if (id === to) break
      for (const e of this.out.get(id) ?? []) {
        if (done.has(e.to) || (!luck && WORDS[e.step].chance)) continue
        const w = n + (WORDS[e.step].free ? 0 : 1000) + (WORDS[e.step].chance ? 10 : 0) + 1
        if (w < (best.get(e.to) ?? Infinity)) { best.set(e.to, w); by.set(e.to, e); open.add(e.to) }
      }
    }
    if (!by.has(to)) return from === to ? [] : null
    const way: Edge[] = []; for (let x = to; x !== from; x = by.get(x)!.from) way.unshift(by.get(x)!)
    return way
  }
}
const pick = (x: { id: string; name: string; unit?: string; note?: string }) => ({ id: x.id, name: x.name, unit: x.unit, note: x.note })
function push<K, V>(m: Map<K, V[]>, k: K, v: V) { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]) }
function spread(from: string, next: (id: string) => [string, number][]) {
  const far = new Map([[from, 0]]), line = [from]
  while (line.length) { const id = line.shift()!, n = far.get(id)!; for (const [x, w] of next(id)) if (n + w < (far.get(x) ?? Infinity)) { far.set(x, n + w); if (w) line.push(x); else line.unshift(x) } }
  return far
}
export const steps = (way: Edge[]) => way.filter(e => !WORDS[e.step].free).length
