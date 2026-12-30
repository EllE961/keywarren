/** What a directory holds, and the check that a file makes sense. */
export type Kind = 'person' | 'service' | 'group' | 'computer' | 'unit' | 'policy' | 'template' | 'domain' | 'adminTemplate'
export type Role = 'workstation' | 'server' | 'controller'

export interface Person { id: string; name: string; unit?: string; groups?: string[]; note?: string
  /** An account that a program uses. */
  service?: boolean
  /** Of a service: a weak password can be guessed offline by anybody in the company. A managed one is changed by the domain. */
  password?: 'weak' | 'strong' | 'managed'
  /** Of a managed service: who may read its password. */
  readers?: string[]
  disabled?: boolean }
export interface Group { id: string; name: string; unit?: string; groups?: string[]; note?: string }
export interface Computer { id: string; name: string; unit?: string; role?: Role; groups?: string[]; note?: string
  /** Who is administrator on it. */
  admins?: string[]
  /** Whose sign-in is still open on it. */
  signedIn?: string[]
  /** Its own administrator password is kept in the directory. */
  laps?: boolean
  /** Computers it may speak to in the name of anybody. */
  actsFor?: string[] }
export interface Unit { path: string; note?: string
  /** Policies from above stop here. */
  blocksPolicies?: boolean }
export interface Policy { id: string; name: string; links: string[]; enforced?: boolean; note?: string }
export interface Template { id: string; name: string; enroll: string[]; note?: string
  /** Whoever asks may write any name on the certificate. */
  anyName?: boolean
  /** The certificate is good for signing in. */
  signIn?: boolean
  /** A person must approve each request. */
  approval?: boolean }
export interface Permission { who: string; right: Right; on: string; deny?: boolean; note?: string
  /** Only for the unit itself, not for what is inside. */
  here?: boolean
  /** Inherited by one kind only. */
  only?: 'people' | 'groups' | 'computers' }
export interface Need { who: string; right: Right; on: string; why?: string }
export interface Directory {
  name: string; domain: string; about?: string
  units: Unit[]; people: Person[]; groups: Group[]; computers: Computer[]; policies: Policy[]; templates: Template[]
  permissions: Permission[]
  /** Work that must still be possible after every repair. */
  needs: Need[]
  /** Where the story begins. */
  start?: string
  watch?: Watch
}
/** What the defenders look at, and how fast they answer. */
export const SIGNALS = ['password reset', 'new member', 'changed object', 'directory copy', 'certificate', 'administrator sign-in', 'service ticket', 'password read'] as const
export type Signal = typeof SIGNALS[number]
export interface Watch { signals: Signal[]; /** Minutes until the account is locked. */ answer: number }

export const RIGHTS = ['GenericAll', 'GenericWrite', 'WriteDacl', 'WriteOwner', 'Owns', 'ForceChangePassword', 'AddMember', 'AddSelf',
  'AddKeyCredentialLink', 'WriteSPN', 'ReadLAPSPassword', 'AddAllowedToAct', 'WriteGPLink', 'GetChanges', 'GetChangesAll'] as const
export type Right = typeof RIGHTS[number]

/** Groups every domain has. Whoever is in the first three owns the domain. */
export const OWNERS = ['domain-admins', 'enterprise-admins', 'administrators']
export const BUILT_IN: Group[] = [
  { id: 'domain-admins', name: 'Domain Admins' }, { id: 'enterprise-admins', name: 'Enterprise Admins' }, { id: 'administrators', name: 'Administrators' },
  { id: 'account-operators', name: 'Account Operators' }, { id: 'backup-operators', name: 'Backup Operators' }, { id: 'server-operators', name: 'Server Operators' },
  { id: 'print-operators', name: 'Print Operators' }, { id: 'schema-admins', name: 'Schema Admins' },
  { id: 'domain-users', name: 'Domain Users' }, { id: 'domain-computers', name: 'Domain Computers' }, { id: 'protected-users', name: 'Protected Users' }]
/** Members of these get their permissions from the admin template, not from the unit they are in. */
export const PROTECTED = ['domain-admins', 'enterprise-admins', 'administrators', 'account-operators', 'backup-operators', 'server-operators', 'print-operators', 'schema-admins']
export const DOMAIN = 'domain', ADMIN_TEMPLATE = 'admin-template'

export class Mistake extends Error { place: string; constructor(place: string, text: string) { super(`${place}: ${text}`); this.place = place } }

const near = (x: string, all: Iterable<string>) => {
  const far = (a: string, b: string) => { const r = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { let old = r[0]!; r[0] = i; for (let j = 1; j <= b.length; j++) { const t = r[j]!; r[j] = Math.min(r[j]! + 1, r[j - 1]! + 1, old + (a[i - 1] === b[j - 1] ? 0 : 1)); old = t } } return r[b.length]! }
  let best = '', n = 1e9; for (const y of all) { const d = far(x.toLowerCase(), y.toLowerCase()); if (d < n) { n = d; best = y } }
  return n <= Math.max(2, x.length / 3) ? ` Did you mean ${best}?` : ''
}
const LISTS = { units: ['path', 'note', 'blocksPolicies'], people: ['id', 'name', 'unit', 'groups', 'note', 'service', 'password', 'readers', 'disabled'], groups: ['id', 'name', 'unit', 'groups', 'note'],
  computers: ['id', 'name', 'unit', 'role', 'groups', 'note', 'admins', 'signedIn', 'laps', 'actsFor'], policies: ['id', 'name', 'links', 'enforced', 'note'],
  templates: ['id', 'name', 'enroll', 'note', 'anyName', 'signIn', 'approval'], permissions: ['who', 'right', 'on', 'deny', 'note', 'here', 'only'], needs: ['who', 'right', 'on', 'why'] } as const

/** Turns what was read from a file into a directory, or says exactly what is wrong and where. */
export function checkDirectory(raw: unknown): Directory {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Mistake('file', 'must hold a directory, with a name and people.')
  const r = raw as Record<string, unknown>, top = ['name', 'domain', 'about', 'start', 'watch', ...Object.keys(LISTS)]
  for (const k of Object.keys(r)) if (!top.includes(k)) throw new Mistake(k, `is not known.${near(k, top)}`)
  const d: Directory = { name: String(r.name ?? 'Untitled'), domain: String(r.domain ?? 'company.local'), units: [], people: [], groups: [], computers: [], policies: [], templates: [], permissions: [], needs: [] }
  if (r.about) d.about = String(r.about)
  if (r.start) d.start = String(r.start)
  for (const [list, fields] of Object.entries(LISTS)) {
    const v = r[list] ?? []
    if (!Array.isArray(v)) throw new Mistake(list, 'must be a list.')
    ;(d as unknown as Record<string, unknown[]>)[list] = v.map((x, i) => {
      if (list === 'units' && typeof x === 'string') return { path: x }
      if (!x || typeof x !== 'object') throw new Mistake(`${list}[${i}]`, 'must have fields.')
      const o = { ...x } as Record<string, unknown>, at = `${list}[${i}]${o.id ? ` (${o.id})` : ''}`
      for (const k of Object.keys(o)) if (!(fields as readonly string[]).includes(k)) { if (o[k] === null && /\s/.test(k)) throw new Mistake(at, `a text with a comma needs quotes around it, near "${k}".`); throw new Mistake(`${at}.${k}`, `is not known.${near(k, fields)}`) }
      if (fields[0] === 'id') { if (!o.id) throw new Mistake(at, 'needs an id.'); o.id = String(o.id); o.name = String(o.name ?? o.id) }
      if (list === 'units' && !o.path) throw new Mistake(at, 'needs a path.')
      for (const k of ['groups', 'admins', 'signedIn', 'actsFor', 'readers', 'links', 'enroll']) if (o[k] !== undefined && !Array.isArray(o[k])) throw new Mistake(`${at}.${k}`, 'must be a list.')
      if (list === 'policies') o.links ??= []
      if (list === 'templates') o.enroll ??= []
      return o
    })
  }
  const ids = new Map<string, string>()
  for (const g of BUILT_IN) ids.set(g.id, 'groups')
  ids.set(DOMAIN, 'domain'); ids.set(ADMIN_TEMPLATE, 'adminTemplate')
  for (const list of ['people', 'groups', 'computers', 'policies', 'templates'] as const) for (const x of d[list]) {
    if (ids.has(x.id) && !(list === 'groups' && BUILT_IN.some(b => b.id === x.id))) throw new Mistake(`${list} (${x.id})`, 'this id is used twice.')
    ids.set(x.id, list)
  }
  for (const u of d.units) { if (ids.has(u.path)) throw new Mistake(`units (${u.path})`, 'this path is used twice, or is also an id.'); ids.set(u.path, 'units') }
  for (const u of [...d.units]) { const p = u.path.split('/'); while (p.pop() && p.length) { const up = p.join('/'); if (!ids.has(up)) { ids.set(up, 'units'); d.units.push({ path: up }) } } }
  const has = (at: string, x: unknown, ...lists: string[]) => {
    const k = ids.get(String(x)); if (k && lists.includes(k)) return
    const fit = [...ids].filter(([, l]) => lists.includes(l)).map(([i]) => i)
    throw new Mistake(at, k ? `${x} cannot stand here.` : `there is no ${x}.${near(String(x), fit)}`)
  }
  const doers = ['people', 'groups', 'computers']
  for (const list of ['people', 'groups', 'computers'] as const) for (const x of d[list]) {
    if (x.unit) has(`${list} (${x.id}).unit`, x.unit, 'units')
    for (const g of x.groups ?? []) has(`${list} (${x.id}).groups`, g, 'groups')
  }
  for (const p of d.people) { for (const x of p.readers ?? []) has(`people (${p.id}).readers`, x, ...doers); if (p.password && !['weak', 'strong', 'managed'].includes(p.password)) throw new Mistake(`people (${p.id}).password`, 'must be weak, strong or managed.') }
  for (const c of d.computers) {
    if (c.role && !['workstation', 'server', 'controller'].includes(c.role)) throw new Mistake(`computers (${c.id}).role`, 'must be workstation, server or controller.')
    for (const x of c.admins ?? []) has(`computers (${c.id}).admins`, x, ...doers)
    for (const x of c.signedIn ?? []) has(`computers (${c.id}).signedIn`, x, 'people')
    for (const x of c.actsFor ?? []) has(`computers (${c.id}).actsFor`, x, 'computers')
  }
  for (const p of d.policies) for (const x of p.links) has(`policies (${p.id}).links`, x, 'units', 'domain')
  for (const t of d.templates) for (const x of t.enroll) has(`templates (${t.id}).enroll`, x, ...doers)
  const right = (at: string, x: unknown) => { if (!RIGHTS.includes(x as Right)) throw new Mistake(at, `there is no right ${x}.${near(String(x), RIGHTS)}`) }
  d.permissions.forEach((p, i) => { const at = `permissions[${i}]`; has(`${at}.who`, p.who, ...doers); right(`${at}.right`, p.right); has(`${at}.on`, p.on, ...doers, 'units', 'policies', 'templates', 'domain', 'adminTemplate'); if (p.only && !['people', 'groups', 'computers'].includes(p.only)) throw new Mistake(`${at}.only`, 'must be people, groups or computers.') })
  d.needs.forEach((p, i) => { const at = `needs[${i}]`; has(`${at}.who`, p.who, ...doers); right(`${at}.right`, p.right); has(`${at}.on`, p.on, ...doers, 'units', 'policies', 'templates', 'domain') })
  if (r.watch !== undefined) {
    const w = r.watch as { signals?: unknown; answer?: unknown }
    if (!w || typeof w !== 'object') throw new Mistake('watch', 'must have signals and an answer.')
    for (const k of Object.keys(w)) if (k !== 'signals' && k !== 'answer') throw new Mistake(`watch.${k}`, `is not known.${near(k, ['signals', 'answer'])}`)
    const signals = w.signals ?? [], answer = w.answer ?? 60
    if (!Array.isArray(signals)) throw new Mistake('watch.signals', 'must be a list.')
    for (const x of signals) if (!SIGNALS.includes(x)) throw new Mistake('watch.signals', `there is no signal ${x}.${near(String(x), SIGNALS)}`)
    if (typeof answer !== 'number' || !(answer >= 0)) throw new Mistake('watch.answer', 'must be a number of minutes.')
    d.watch = { signals, answer }
  }
  if (d.start) has('start', d.start, 'people', 'computers')
  return d
}
