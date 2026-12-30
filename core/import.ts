/**
 * Reads what BloodHound's collector (SharpHound, format 5 and 6) wrote about a domain and makes a directory out of it.
 * It only reads files. What it had to leave out or assume is listed in `notes`.
 */
import { ADMIN_TEMPLATE, BUILT_IN, checkDirectory, DOMAIN, Mistake, PROTECTED, type Directory, type Right } from './design.ts'

interface Ref { ObjectIdentifier?: string; ObjectType?: string }
interface Ace { PrincipalSID?: string; RightName?: string; IsInherited?: boolean }
interface Row { ObjectIdentifier?: string; IsDeleted?: boolean; Properties?: Record<string, unknown>; Aces?: Ace[] | null; ContainedBy?: Ref | null; Members?: Ref[]; PrimaryGroupSID?: string; AllowedToDelegate?: (Ref | string)[]; Sessions?: Got; PrivilegedSessions?: Got; RegistrySessions?: Got; LocalGroups?: { ObjectIdentifier?: string; Name?: string; Results?: Ref[] }[]; LocalAdmins?: { Results?: Ref[] }; IsDC?: boolean; Links?: { IsEnforced?: boolean; GUID?: string }[] }
interface Got { Results?: { UserSID?: string }[] }

/** Well-known numbers at the end of an identifier. */
const KNOWN: [RegExp, string][] = [[/-512$/, 'domain-admins'], [/-519$/, 'enterprise-admins'], [/S-1-5-32-544$/, 'administrators'], [/S-1-5-32-548$/, 'account-operators'], [/S-1-5-32-551$/, 'backup-operators'], [/S-1-5-32-549$/, 'server-operators'], [/S-1-5-32-550$/, 'print-operators'], [/-518$/, 'schema-admins'], [/-513$/, 'domain-users'], [/-515$/, 'domain-computers'], [/-525$/, 'protected-users'],
  [/S-1-1-0$/, 'domain-users'], [/S-1-5-11$/, 'domain-users'], [/S-1-5-32-545$/, 'domain-users']]
const SAME: Partial<Record<string, Right>> = Object.fromEntries((['GenericAll', 'GenericWrite', 'WriteDacl', 'WriteOwner', 'Owns', 'ForceChangePassword', 'AddMember', 'AddSelf', 'AddKeyCredentialLink', 'WriteSPN', 'ReadLAPSPassword', 'AddAllowedToAct', 'WriteGPLink', 'GetChanges', 'GetChangesAll'] as Right[]).map(r => [r, r]))
const SMALL = new Set(['GetChangesInFilteredSet', 'Enroll', 'ReadGMSAPassword', 'WriteAccountRestrictions'])

export interface Read { directory: Directory; notes: string[] }
export function importHound(files: { name: string; text: string }[]): Read {
  const all: Record<string, Row[]> = {}, notes: string[] = []
  for (const f of files) {
    let j: { data?: Row[]; meta?: { type?: string; version?: number } }
    try { j = JSON.parse(f.text.replace(/^\uFEFF/, '')) } catch { throw new Mistake(f.name, 'is not a JSON file.') }
    const type = j?.meta?.type?.toLowerCase(); if (!type || !Array.isArray(j.data)) throw new Mistake(f.name, 'was not written by SharpHound. It must have data and meta.')
    if ((j.meta?.version ?? 0) < 5) throw new Mistake(f.name, `has format ${j.meta?.version ?? 'unknown'}. Format 5 or newer is needed.`)
    all[type] = [...(all[type] ?? []), ...j.data.filter(r => !r.IsDeleted && r.ObjectIdentifier)]
  }
  const rows = (t: string) => all[t] ?? [], prop = (r: Row, k: string) => r.Properties?.[k], str = (r: Row, k: string) => { const v = prop(r, k); return typeof v === 'string' ? v : '' }
  if (!rows('users').length) throw new Mistake('files', 'have no users. Choose the zip file, or at least the files for users, groups and domains.')
  const domains = rows('domains').filter(d => rows('users').some(u => u.ObjectIdentifier!.startsWith(d.ObjectIdentifier! + '-'))), home = domains.sort((a, b) => count(b) - count(a))[0]
  function count(d: Row) { return rows('users').filter(u => u.ObjectIdentifier!.startsWith(d.ObjectIdentifier! + '-')).length }
  if (domains.length > 1) notes.push(`There are ${domains.length} domains. Only ${str(home!, 'name')} was read.`)
  const sid = home?.ObjectIdentifier ?? rows('users')[0]!.ObjectIdentifier!.replace(/-\d+$/, ''), domain = (home ? str(home, 'name') : str(rows('users')[0]!, 'domain')).toLowerCase() || 'imported'
  const ours = (r: Row) => !home || domains.length < 2 || r.ObjectIdentifier!.includes(sid) || str(r, 'domain').toLowerCase() === domain

  const ids = new Map<string, string>(), used = new Set<string>([DOMAIN, ADMIN_TEMPLATE, ...BUILT_IN.map(b => b.id)]), key = (s: string) => s.toUpperCase()
  const plain = (r: Row) => str(r, 'name').replace(/@[^@]*$/, '') || r.ObjectIdentifier!
  const nice = (s: string) => /[a-z]/.test(s) ? s : s.toLowerCase().replace(/(^|[ ._-])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase())
  const short = (s: string) => s.replace(/\b[A-Z][a-z]\b/g, x => x.toUpperCase())
  const give = (r: Row, name: string) => { const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'thing'; let id = base, n = 2; while (used.has(id)) id = `${base}-${n++}`; used.add(id); ids.set(key(r.ObjectIdentifier!), id); return id }
  const wellKnown = (s: string) => KNOWN.find(([x]) => x.test(s))?.[1]
  if (home) ids.set(key(home.ObjectIdentifier!), DOMAIN)

  // folders: the distinguished name says where everything is
  const path = (r: Row) => { const dn = str(r, 'distinguishedname'); return dn.split(/(?<!\\),/).filter(x => /^OU=/i.test(x)).map(x => short(nice(x.slice(3).replace(/\\/g, ''))).replace(/\//g, '-')).reverse() }
  const units = new Map<string, { path: string; blocksPolicies?: boolean }>(), addUnit = (p: string[]) => { for (let i = 1; i <= p.length; i++) { const u = p.slice(0, i).join('/'); if (!units.has(u)) units.set(u, { path: u }) } return p.join('/') || undefined }
  for (const o of rows('ous').filter(ours)) { const p = path(o), u = addUnit(p); if (u) { ids.set(key(o.ObjectIdentifier!), u); if (prop(o, 'blocksinheritance')) units.get(u)!.blocksPolicies = true } }
  const inUnit = (r: Row) => { const p = path(r), dn = str(r, 'distinguishedname').split(/(?<!\\),/).slice(1); return p.length && /^OU=/i.test(dn[0] ?? '') ? addUnit(p) : undefined }

  const raw: Record<'people' | 'groups' | 'computers' | 'policies' | 'templates', Record<string, unknown>[]> = { people: [], groups: [], computers: [], policies: [], templates: [] }, at = new Map<string, Record<string, unknown>>(), made: [Row, string][] = []
  const put = (l: keyof typeof raw, r: Row, name: string, more: object = {}) => { const id = give(r, name), o = { id, name, ...more }; raw[l].push(o); at.set(id, o); made.push([r, id]); return o }
  for (const g of rows('groups').filter(ours)) { const w = wellKnown(g.ObjectIdentifier!); if (w) { ids.set(key(g.ObjectIdentifier!), w); made.push([g, w]) } else put('groups', g, short(nice(plain(g))), { unit: inUnit(g), groups: [] }) }
  let spn = 0
  for (const u of rows('users').filter(ours)) {
    const service = !!prop(u, 'hasspn') || !!prop(u, 'gmsa'), managed = !!prop(u, 'gmsa') || /\$$/.test(plain(u)); if (service && !managed) spn++
    if (/-502$/.test(u.ObjectIdentifier!)) continue
    put('people', u, nice(plain(u)), { unit: inUnit(u), groups: [], ...(prop(u, 'enabled') === false && { disabled: true }), ...(service && { service: true, password: managed ? 'managed' : 'strong', ...(managed ? { readers: [] } : {}) }) })
  }
  for (const c of rows('computers').filter(ours)) { const dc = c.IsDC || /-516$/.test(c.PrimaryGroupSID ?? '') || prop(c, 'isdc') === true; put('computers', c, plain(c).split('.')[0]!.toUpperCase(), { unit: inUnit(c), groups: [], admins: [], signedIn: [], actsFor: [], role: dc ? 'controller' : /server/i.test(str(c, 'operatingsystem')) ? 'server' : 'workstation', ...(prop(c, 'haslaps') ? { laps: true } : {}) }) }
  for (const p of rows('gpos').filter(ours)) put('policies', p, nice(plain(p)), { links: [] })
  for (const t of rows('certtemplates').filter(ours)) put('templates', t, nice(plain(t)), { enroll: [], anyName: !!prop(t, 'enrolleesuppliessubject'), signIn: !!prop(t, 'authenticationenabled'), approval: !!prop(t, 'requiresmanagerapproval') })

  let lost = 0
  const find = (s?: string) => { if (!s) return undefined; const id = ids.get(key(s)) ?? wellKnown(s); if (!id) lost++; return id }, list = (id: string, k: string) => at.get(id)?.[k] as string[] | undefined
  const join = (l: string[] | undefined, x?: string) => { if (l && x && !l.includes(x)) l.push(x) }, doer = (id?: string) => id && id !== DOMAIN && (at.has(id) || BUILT_IN.some(b => b.id === id)) ? id : undefined
  for (const g of rows('groups').filter(ours)) { const to = find(g.ObjectIdentifier); for (const m of g.Members ?? []) { const who = doer(find(m.ObjectIdentifier)); if (!who || !to || who === to) continue; if (to === 'domain-users' || to === 'domain-computers') continue
    if (BUILT_IN.some(b => b.id === who)) { let o = raw.groups.find(x => x.id === who); if (!o) { raw.groups.push(o = { ...BUILT_IN.find(b => b.id === who)!, groups: [] }); at.set(who, o) } join(o.groups as string[], to) } else join(list(who, 'groups'), to) } }
  for (const r of [...rows('users'), ...rows('computers')].filter(ours)) { const id = ids.get(key(r.ObjectIdentifier!)), g = r.PrimaryGroupSID && !/-(513|515|516|521)$/.test(r.PrimaryGroupSID) ? find(r.PrimaryGroupSID) : undefined; if (id && g) join(list(id, 'groups'), g) }
  for (const c of rows('computers').filter(ours)) {
    const id = ids.get(key(c.ObjectIdentifier!))!
    for (const l of [...(c.LocalGroups ?? []).filter(g => /-544$/.test(g.ObjectIdentifier ?? '') || /^ADMINISTRATORS@/i.test(g.Name ?? '')), ...(c.LocalAdmins ? [c.LocalAdmins] : [])]) for (const x of l.Results ?? []) { const who = doer(find(x.ObjectIdentifier)); if (who !== id) join(list(id, 'admins'), who) }
    for (const s of [c.Sessions, c.PrivilegedSessions, c.RegistrySessions]) for (const x of s?.Results ?? []) { const who = find(x.UserSID); if (who && raw.people.some(p => p.id === who)) join(list(id, 'signedIn'), who) }
    for (const x of c.AllowedToDelegate ?? []) { const to = find(typeof x === 'string' ? x : x.ObjectIdentifier); if (to && to !== id && raw.computers.some(p => p.id === to)) join(list(id, 'actsFor'), to) }
  }
  for (const r of [...rows('ous'), ...(home ? [home] : [])].filter(ours)) for (const l of r.Links ?? []) { const p = l.GUID && ids.get(key(l.GUID)), to = ids.get(key(r.ObjectIdentifier!)); if (p && to && at.has(p)) { join(list(p, 'links'), to); if (l.IsEnforced) at.get(p)!.enforced = true } }

  // permissions: a right that a whole folder passes down is written once, on the folder
  const up = new Map<string, Set<string>>(), above = (id: string) => { let s = up.get(id); if (!s) { up.set(id, s = new Set([id])); for (const x of s) for (const g of (at.get(x)?.groups as string[] | undefined) ?? []) s.add(g) } return s }
  const guarded = (id: string) => PROTECTED.includes(id) || [...above(id)].some(g => PROTECTED.includes(g)) || at.get(id)?.role === 'controller'
  type Only = 'people' | 'groups' | 'computers'
  interface P { who: string; right: Right; on: string; here?: boolean; only?: Only }
  const perms: P[] = [], sorted = (r: Row, id: string) => { const out: (P & { passed: boolean })[] = []; const kind = raw.computers.some(c => c.id === id) ? 'computer' : raw.templates.some(t => t.id === id) ? 'template' : id === DOMAIN ? 'domain' : 'other'
    for (const a of r.Aces ?? []) {
      const who = doer(find(a.PrincipalSID)); if (!who || who === id || PROTECTED.slice(0, 3).includes(who)) continue
      const add = (right: Right) => { if (!out.some(o => o.who === who && o.right === right)) out.push({ who, right, on: id, passed: !!a.IsInherited }) }, same = SAME[a.RightName ?? '']
      if (same === 'GetChanges' || same === 'GetChangesAll') { if (kind === 'domain') add(same) }
      else if (same) add(same)
      else if (a.RightName === 'AllExtendedRights') { if (kind === 'domain') { add('GetChanges'); add('GetChangesAll') } else if (kind === 'computer') add('ReadLAPSPassword'); else if (kind === 'template') join(list(id, 'enroll'), who); else add('ForceChangePassword') }
      else if (a.RightName === 'Enroll' && kind === 'template') join(list(id, 'enroll'), who)
      else if (a.RightName === 'ReadGMSAPassword') join(list(id, 'readers'), who)
      else if (a.RightName === 'WriteAccountRestrictions' && kind === 'computer') add('AddAllowedToAct')
      else if (a.RightName && !SMALL.has(a.RightName)) skipped.set(a.RightName, (skipped.get(a.RightName) ?? 0) + 1)
    } return out }
  const skipped = new Map<string, number>(), mine = new Map<string, (P & { passed: boolean })[]>()
  for (const [r, id] of [...rows('ous').filter(ours).map(o => [o, ids.get(key(o.ObjectIdentifier!))!] as [Row, string]), ...(home ? [[home, DOMAIN] as [Row, string]] : []), ...made]) if (id) mine.set(id, [...(mine.get(id) ?? []), ...sorted(r, id)])
  const parent = (id: string) => units.has(id) ? id.includes('/') ? id.slice(0, id.lastIndexOf('/')) : DOMAIN : at.has(id) && !raw.policies.some(p => p.id === id) && !raw.templates.some(p => p.id === id) ? (at.get(id)!.unit as string | undefined) ?? DOMAIN : undefined
  const children = new Map<string, string[]>(); for (const id of [...units.keys(), ...raw.people.map(x => x.id as string), ...raw.groups.map(x => x.id as string), ...raw.computers.map(x => x.id as string)]) { const p = parent(id); if (p && !guarded(id)) children.set(p, [...(children.get(p) ?? []), id]) }
  const has = new Map<string, Set<string>>(); for (const [id, l] of mine) has.set(id, new Set(l.map(p => `${p.who} ${p.right}`)))
  const kindOf = (id: string): Only | undefined => raw.people.some(x => x.id === id) ? 'people' : raw.groups.some(x => x.id === id) ? 'groups' : raw.computers.some(x => x.id === id) ? 'computers' : undefined
  const kinds = new Map([...at.keys()].map(id => [id, kindOf(id)]))
  /** Only when really everything below has it, too, may the folder pass it down. With `only`, everything of one kind. */
  const memo = new Map<string, boolean>(), all1 = (id: string, k: string, only?: Only): boolean => { const m = `${id}|${k}|${only}`; let v = memo.get(m); if (v === undefined) { v = (children.get(id) ?? []).every(c => units.has(c) ? all1(c, k, only) : (only && kinds.get(c) !== only) || has.get(c)?.has(k)); memo.set(m, v) } return v }
  const some = (id: string, k: string, only: Only): boolean => (children.get(id) ?? []).some(c => units.has(c) ? some(c, k, only) : kinds.get(c) === only)
  const ways = new Map<string, 'all' | Only[]>(), passes = (id: string, k: string) => { const m = `${id}|${k}`; let v = ways.get(m); if (!v) ways.set(m, v = all1(id, k) ? 'all' : (['people', 'groups', 'computers'] as const).filter(o => some(id, k, o) && all1(id, k, o))); return v }
  const covered = (id: string, k: string) => { for (let p = parent(id); p; p = p === DOMAIN ? undefined : parent(p)) if (has.get(p)?.has(k)) { const w = passes(p, k); if (w === 'all' || (!units.has(id) && w.includes(kinds.get(id)!))) return true } return false }
  const template = new Set<string>()
  for (const [id, l] of mine) for (const p of l) {
    const k = `${p.who} ${p.right}`, holder = units.has(id) || id === DOMAIN, one = { who: p.who, right: p.right, on: id }
    if (p.right === 'GetChanges' || p.right === 'GetChangesAll') { perms.push(one); continue }
    if (guarded(id) && !holder) { if (!template.has(k) && p.right !== 'Owns') { template.add(k); perms.push({ ...one, on: ADMIN_TEMPLATE }) } continue }
    if (p.right !== 'Owns' && covered(id, k)) continue
    const w = holder && p.right !== 'Owns' ? passes(id, k) : 'all'
    if (w === 'all') perms.push(one); else if (!w.length) perms.push({ ...one, here: true }); else for (const only of w) perms.push({ ...one, only })
  }
  if (template.size) notes.push('Rights over protected administrators were read as rights in their common permission template.')
  if (spn) notes.push(`${spn} ${spn === 1 ? 'account is' : 'accounts are'} used by programs. The files do not say whether a password is weak, so all are read as strong. Set 'password: weak' where you doubt it.`)
  if (lost) notes.push(`${lost} references to things outside these files were left out.`)
  for (const [k, n] of skipped) notes.push(`The right ${k} is not known here. ${n} left out.`)
  if (!raw.computers.some(c => (c.signedIn as string[]).length)) notes.push('No open sign-ins were collected, so ways through them are missing.')
  for (const l of Object.values(raw)) for (const o of l) for (const [k, v] of Object.entries(o)) if (v === undefined || v === false || (Array.isArray(v) && !v.length && k !== 'links' && k !== 'enroll')) delete o[k]
  return { directory: checkDirectory({ name: domain, domain, units: [...units.values()], ...raw, permissions: perms }), notes }
}
