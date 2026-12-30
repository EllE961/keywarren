/** What an administrator does in the Windows consoles, as changes to a directory. Every change returns a new one and leaves the old one alone. */
import { ADMIN_TEMPLATE, BUILT_IN, DOMAIN, OWNERS, type Computer, type Directory, type Kind, type Permission, type Person, type Right, type Role } from './design.ts'
import type { Realm } from './engine.ts'
import { chance, DAY, visit, type Week } from './live.ts'
import type { Step } from './words.ts'

/** The names the permission windows use. */
export const ACCESS: Record<Right, string> = {
  GenericAll: 'Full control', GenericWrite: 'Write all properties', WriteDacl: 'Modify permissions', WriteOwner: 'Modify owner', Owns: 'Owner', ForceChangePassword: 'Reset password',
  AddMember: 'Write Members', AddSelf: 'Add/remove self as member', AddKeyCredentialLink: 'Write msDS-KeyCredentialLink', WriteSPN: 'Write servicePrincipalName', ReadLAPSPassword: 'Read msLAPS-Password',
  AddAllowedToAct: 'Write msDS-AllowedToActOnBehalfOfOtherIdentity', WriteGPLink: 'Write gPLink', GetChanges: 'Replicating Directory Changes', GetChangesAll: 'Replicating Directory Changes All',
}
/** The rights that make sense on a thing of this kind, in the order the list shows them. */
export function accessOf(kind: Kind): Right[] {
  const base: Right[] = ['GenericAll', 'GenericWrite', 'WriteDacl', 'WriteOwner']
  if (kind === 'person' || kind === 'service') return [...base, 'ForceChangePassword', 'AddKeyCredentialLink', 'WriteSPN']
  if (kind === 'group') return [...base, 'AddMember', 'AddSelf']
  if (kind === 'computer') return [...base, 'ReadLAPSPassword', 'AddKeyCredentialLink', 'AddAllowedToAct']
  if (kind === 'domain') return [...base, 'ForceChangePassword', 'AddMember', 'ReadLAPSPassword', 'WriteGPLink', 'GetChanges', 'GetChangesAll']
  if (kind === 'unit') return [...base, 'ForceChangePassword', 'AddMember', 'ReadLAPSPassword', 'WriteGPLink']
  if (kind === 'adminTemplate') return [...base, 'ForceChangePassword', 'AddMember']
  return base
}
export const applies = (p: Permission, kind: Kind) => p.here || !(kind === 'unit' || kind === 'domain') ? 'This object only' : p.only === 'people' ? 'Descendant User objects' : p.only === 'groups' ? 'Descendant Group objects' : p.only === 'computers' ? 'Descendant Computer objects' : 'This object and all descendant objects'

const LISTS = ['people', 'groups', 'computers'] as const
type List = typeof LISTS[number]
const edit = (d: Directory, f: (n: Directory) => void) => { const n = structuredClone(d); f(n); return n }
type Any = { id: string; name: string; unit?: string; groups?: string[]; note?: string }
function find(n: Directory, id: string): Any | undefined { for (const l of LISTS) { const x = n[l].find(y => y.id === id); if (x) return x } return undefined }
/** Built-in groups are not written in the file until something about them changes. */
function need(n: Directory, id: string): Any { const x = find(n, id); if (x) return x; const b = BUILT_IN.find(g => g.id === id); if (!b) throw new Error(`There is no ${id}.`); const g = { ...b }; n.groups.push(g); return g }

export function newId(d: Directory, name: string) {
  const used = new Set([DOMAIN, ADMIN_TEMPLATE, ...BUILT_IN.map(g => g.id), ...d.units.map(u => u.path), ...[...d.people, ...d.groups, ...d.computers, ...d.policies, ...d.templates].map(x => x.id)])
  const base = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'object'; let id = base, n = 2; while (used.has(id)) id = `${base}-${n++}`; return id
}
export function create(d: Directory, list: List, x: { id: string; name: string; unit?: string; role?: Role }) { return edit(d, n => { (n[list] as Any[]).push({ id: x.id, name: x.name, ...(x.unit && { unit: x.unit }), ...(x.role && { role: x.role }) }) }) }
export function createUnit(d: Directory, name: string, parent?: string) { return edit(d, n => { n.units.push({ path: parent ? `${parent}/${name}` : name }) }) }
export function change(d: Directory, id: string, x: Partial<Person & Computer>) { return edit(d, n => { const o = need(n, id) as unknown as Record<string, unknown>; for (const [k, v] of Object.entries(x)) if (v === undefined || v === '' || v === false) delete o[k]; else o[k] = v }) }
export const move = (d: Directory, id: string, unit?: string) => change(d, id, { unit })
export const join = (d: Directory, who: string, group: string) => edit(d, n => { need(n, group); const x = need(n, who); if (!x.groups?.includes(group)) x.groups = [...x.groups ?? [], group] })
export const leave = (d: Directory, who: string, group: string) => edit(d, n => { const x = need(n, who); x.groups = x.groups?.filter(g => g !== group) })
/** Would this put a group inside itself? */
export const loops = (r: Realm, who: string, group: string) => who === group || !!r.token.get(group)?.has(who)
export function remove(d: Directory, id: string) {
  return edit(d, n => {
    const not = (l?: string[]) => l?.filter(x => x !== id)
    n.units = n.units.filter(u => u.path !== id)
    for (const l of [...LISTS, 'policies', 'templates'] as const) (n[l] as Any[]) = (n[l] as Any[]).filter(x => x.id !== id)
    for (const x of [...n.people, ...n.groups, ...n.computers]) if (x.groups) x.groups = not(x.groups)
    for (const x of n.people) if (x.readers) x.readers = not(x.readers)
    for (const x of n.computers) { if (x.admins) x.admins = not(x.admins); if (x.signedIn) x.signedIn = not(x.signedIn); if (x.actsFor) x.actsFor = not(x.actsFor) }
    for (const x of n.policies) x.links = not(x.links)!
    for (const x of n.templates) x.enroll = not(x.enroll)!
    n.permissions = n.permissions.filter(p => p.who !== id && p.on !== id); n.needs = n.needs.filter(p => p.who !== id && p.on !== id)
    if (n.start === id) delete n.start
  })
}
export const empty = (d: Directory, unit: string) => ![...d.people, ...d.groups, ...d.computers].some(x => x.unit === unit) && !d.units.some(u => u.path.startsWith(`${unit}/`))
const same = (a: Permission, b: Permission) => a.who === b.who && a.right === b.right && a.on === b.on && !!a.deny === !!b.deny && a.only === b.only && !!a.here === !!b.here
export const grant = (d: Directory, ...ps: Permission[]) => edit(d, n => { for (const p of ps) if (!n.permissions.some(x => same(x, p))) n.permissions.push(p) })
export const revoke = (d: Directory, ...at: number[]) => edit(d, n => { n.permissions = n.permissions.filter((_, i) => !at.includes(i)) })
export const revokeAll = (d: Directory, who: string, on: string) => edit(d, n => { n.permissions = n.permissions.filter(p => p.who !== who || p.on !== on || p.right === 'Owns') })
/** An owner is one. A new one replaces the old one. */
export const own = (d: Directory, who: string, on: string) => edit(d, n => { n.permissions = n.permissions.filter(p => !(p.on === on && p.right === 'Owns')); if (!OWNERS.includes(who)) n.permissions.push({ who, right: 'Owns', on }) })
/** A list on a computer: its administrators, the open sign-ins, or the computers it speaks to. */
export const put = (d: Directory, on: string, list: 'admins' | 'signedIn' | 'actsFor', x: string) => edit(d, n => { const c = n.computers.find(y => y.id === on)!; if (!c[list]?.includes(x)) c[list] = [...c[list] ?? [], x] })
export const take = (d: Directory, on: string, list: 'admins' | 'signedIn' | 'actsFor', x: string) => edit(d, n => { const c = n.computers.find(y => y.id === on)!; c[list] = c[list]?.filter(y => y !== x) })
export const link = (d: Directory, policy: string, to: string, on: boolean) => edit(d, n => { const p = n.policies.find(x => x.id === policy)!; p.links = p.links.filter(l => l !== to); if (on) p.links.push(to) })
export const policy = (d: Directory, id: string, enforced: boolean) => edit(d, n => { const p = n.policies.find(x => x.id === id)!; if (enforced) p.enforced = true; else delete p.enforced })
export const createPolicy = (d: Directory, name: string) => edit(d, n => { n.policies.push({ id: newId(d, name), name, links: [] }) })
export const blocks = (d: Directory, unit: string, on: boolean) => edit(d, n => { const u = n.units.find(x => x.path === unit)!; if (on) u.blocksPolicies = true; else delete u.blocksPolicies })
export const template = (d: Directory, id: string, x: { anyName?: boolean; signIn?: boolean; approval?: boolean; enroll?: string[] }) => edit(d, n => { Object.assign(n.templates.find(t => t.id === id)!, x) })

/** What the wizard offers for a folder: the tasks from Microsoft's list that change who can take over what. */
export interface Task { text: string; give: Omit<Permission, 'who' | 'on'>[] }
export const TASKS: Task[] = [
  { text: 'Create, delete, and manage user accounts', give: [{ right: 'GenericAll', only: 'people' }] },
  { text: 'Reset user passwords and force password change at next logon', give: [{ right: 'ForceChangePassword', only: 'people' }] },
  { text: 'Modify the membership of a group', give: [{ right: 'AddMember', only: 'groups' }] },
  { text: 'Manage Group Policy links', give: [{ right: 'WriteGPLink' }] },
]

/** The Security log of a played week. */
export interface Entry { at: number; id: number; on: string; who: string; target?: string; note?: string; /** Made by the intruder. */ theirs: boolean }
export const EVENTS: Record<number, { title: string; task: string }> = {
  4624: { title: 'An account was successfully logged on.', task: 'Logon' }, 4634: { title: 'An account was logged off.', task: 'Logoff' }, 4672: { title: 'Special privileges assigned to new logon.', task: 'Special Logon' },
  4724: { title: "An attempt was made to reset an account's password.", task: 'User Account Management' }, 4725: { title: 'A user account was disabled.', task: 'User Account Management' },
  4728: { title: 'A member was added to a security-enabled global group.', task: 'Security Group Management' }, 4662: { title: 'An operation was performed on an object.', task: 'Directory Service Access' },
  4769: { title: 'A Kerberos service ticket was requested.', task: 'Kerberos Service Ticket Operations' }, 5136: { title: 'A directory service object was modified.', task: 'Directory Service Changes' },
  4887: { title: 'Certificate Services approved a certificate request and issued a certificate.', task: 'Certification Services' },
}
const LEAVES: Partial<Record<Step, number>> = {
  AdminTo: 4672, HasSession: 4624, GenericAll: 5136, GenericWrite: 5136, WriteDacl: 5136, WriteOwner: 5136, Owns: 5136, ForceChangePassword: 4724, AddMember: 4728, AddSelf: 4728, AddKeyCredentialLink: 5136,
  WriteSPN: 4769, WeakService: 4769, AllowedToDelegate: 4769, AddAllowedToAct: 5136, ReadLAPSPassword: 4662, ReadGMSAPassword: 4662, WriteGPLink: 5136, GPLink: 5136, Contains: 5136, DCSync: 4662, Certificate: 4887, TemplateControl: 5136, Controller: 4672,
}
/** Ordinary days and the intruder in one list, oldest first, up to the end of the week or the fall. */
export function securityLog(r: Realm, week: Week, seed: number): Entry[] {
  const { d } = r, out: Entry[] = [], dc = d.computers.find(c => c.role === 'controller')?.id ?? DOMAIN, end = week.won ?? week.out ?? 5 * DAY
  const strong = (id: string) => OWNERS.some(g => r.token.get(id)?.has(g))
  for (const c of d.computers) for (const who of c.signedIn ?? []) { if (r.get(who).person?.disabled) continue
    for (let day = 0; day < 5; day++) { const [a, b] = visit(d, seed, who, c.id, day); out.push({ at: a, id: 4624, on: c.id, who, theirs: false }, { at: b, id: 4634, on: c.id, who, theirs: false })
      if (strong(who) || c.admins?.some(g => r.token.get(who)?.has(g))) out.push({ at: a + .01, id: 4672, on: c.id, who, theirs: false }) } }
  // the work that is written down leaves the same marks as the intruder does
  d.needs.forEach((n, i) => {
    const doers = d.people.filter(p => !p.disabled && !p.service && r.token.get(p.id)!.has(n.who)); if (!doers.length || !['ForceChangePassword', 'AddMember'].includes(n.right)) return
    for (let day = 0; day < 5; day++) {
      if (chance(seed, 'work', i, day) < .35) continue
      const who = doers[Math.floor(chance(seed, 'doer', i, day) * doers.length)]!.id, at = day * DAY + 540 + chance(seed, 'hour', i, day) * 400, inside = d.people.filter(p => p.unit === n.on && p.id !== who)
      if (n.right === 'AddMember') { const p = d.people[Math.floor(chance(seed, 'new', i, day) * d.people.length)]!; out.push({ at, id: 4728, on: dc, who, target: n.on, note: p.id, theirs: false }) }
      else if (inside.length) out.push({ at, id: 4724, on: dc, who, target: inside[Math.floor(chance(seed, 'whose', i, day) * inside.length)]!.id, theirs: false })
    }
  })
  for (const e of week.events) {
    if (e.what === 'begins') out.push({ at: e.at, id: 4624, on: d.computers.find(c => c.signedIn?.[0] === e.id && c.role !== 'server')?.id ?? dc, who: e.id, theirs: true })
    if (e.what === 'locked') for (const x of e.ids) out.push({ at: e.at, id: 4725, on: dc, who: d.people.find(p => strong(p.id))?.id ?? DOMAIN, target: x, theirs: false })
    if (e.what !== 'takes') continue
    const id = LEAVES[e.edge.step]; if (!id) continue
    if (id === 4624) out.push({ at: e.at, id, on: e.edge.from, who: e.id, theirs: true })
    else if (id === 4672) out.push({ at: e.at, id, on: e.id === DOMAIN ? dc : e.id, who: e.by, theirs: true })
    else out.push({ at: e.at, id, on: id === 4887 ? d.computers.find(c => /certificate/i.test(c.name))?.id ?? dc : dc, who: e.by, target: e.id, ...(id === 4728 && { note: e.by }), theirs: true })
  }
  return out.filter(e => e.at <= end + 1).sort((a, b) => a.at - b.at)
}
