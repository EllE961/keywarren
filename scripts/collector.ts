// Writes an example the way BloodHound's collector does, for the tests and the recordings. All of it is made up.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { BUILT_IN, DOMAIN, type Directory } from '../core/design.ts'
import { Realm } from '../core/engine.ts'
import { read } from '../core/file.ts'

const D = 'S-1-5-21-1-2-3', RID: Record<string, string> = { 'domain-admins': '512', 'enterprise-admins': '519', 'schema-admins': '518', 'domain-users': '513', 'domain-computers': '515', 'protected-users': '525' }, ALIAS: Record<string, string> = { administrators: '544', 'account-operators': '548', 'backup-operators': '551', 'server-operators': '549', 'print-operators': '550' }
/** Writes a directory the way the collector does: every object with its own finished list of rights. */
export function collect(d: Directory) {
  const r = new Realm(d), sid = new Map<string, string>([[DOMAIN, D]]); let n = 1100
  for (const b of BUILT_IN) sid.set(b.id, RID[b.id] ? `${D}-${RID[b.id]}` : `HALDEN.LOCAL-S-1-5-32-${ALIAS[b.id]}`)
  for (const id of r.things.keys()) if (!sid.has(id)) sid.set(id, r.get(id).kind === 'unit' || r.get(id).kind === 'policy' || r.get(id).kind === 'template' ? `GUID-${n++}` : `${D}-${n++}`)
  const S = (id: string) => sid.get(id)!, dn = (id: string, unit?: string) => [`CN=${id}`, ...(unit ? unit.split('/').reverse().map(x => `OU=${x}`) : ['CN=Users']), 'DC=x'].join(','), refs = (l?: string[]) => (l ?? []).map(x => ({ ObjectIdentifier: S(x), ObjectType: 'Base' }))
  const aces = (id: string) => r.entries(id).filter(e => !e.p.deny).map(e => ({ PrincipalSID: S(e.p.who), PrincipalType: 'Group', RightName: e.p.right, IsInherited: e.far > 0 })), base = (id: string, props: object) => ({ ObjectIdentifier: S(id), Properties: { name: id === DOMAIN ? d.domain.toUpperCase() : d.computers.some(c => c.id === id) ? `${id}.${d.domain}`.toUpperCase() : `${id}@${d.domain}`.toUpperCase(), ...props }, Aces: aces(id) }), all = [...d.people, ...d.groups, ...d.computers]
  const file = (type: string, data: unknown[]) => ({ name: `${type}.json`, text: '\uFEFF' + JSON.stringify({ data, meta: { type, version: 6, count: data.length } }) })
  return [
    file('users', d.people.map(p => ({ ...base(p.id, { distinguishedname: dn(p.id, p.unit), enabled: !p.disabled, hasspn: !!p.service, gmsa: p.password === 'managed' }), PrimaryGroupSID: S('domain-users'), Aces: [...aces(p.id), ...(p.readers ?? []).map(x => ({ PrincipalSID: S(x), RightName: 'ReadGMSAPassword', IsInherited: false }))] }))),
    file('groups', [...BUILT_IN.filter(b => !d.groups.some(g => g.id === b.id)), ...d.groups].map(g => ({ ...base(g.id, { distinguishedname: dn(g.id, g.unit) }), Members: refs(all.filter(x => x.groups?.includes(g.id)).map(x => x.id)) }))),
    file('computers', d.computers.map(c => ({ ...base(c.id, { distinguishedname: dn(c.id, c.unit), haslaps: !!c.laps, operatingsystem: c.role === 'server' ? 'Windows Server 2022' : 'Windows 11' }), IsDC: c.role === 'controller', LocalGroups: [{ ObjectIdentifier: `${S(c.id)}-544`, Name: 'ADMINISTRATORS@X', Results: refs(c.admins) }], Sessions: { Results: (c.signedIn ?? []).map(x => ({ UserSID: S(x) })) }, AllowedToDelegate: refs(c.actsFor) }))),
    file('ous', d.units.map(u => ({ ...base(u.path, { distinguishedname: [...u.path.split('/').reverse().map(x => `OU=${x}`), 'DC=x'].join(','), blocksinheritance: !!u.blocksPolicies }), Links: d.policies.filter(p => p.links.includes(u.path)).map(p => ({ GUID: S(p.id), IsEnforced: !!p.enforced })) }))),
    file('domains', [{ ...base(DOMAIN, {}), Links: d.policies.filter(p => p.links.includes(DOMAIN)).map(p => ({ GUID: S(p.id), IsEnforced: false })) }]), file('gpos', d.policies.map(p => base(p.id, {}))),
    file('certtemplates', d.templates.map(t => ({ ...base(t.id, { enrolleesuppliessubject: !!t.anyName, authenticationenabled: !!t.signIn, requiresmanagerapproval: !!t.approval }), Aces: [...aces(t.id), ...t.enroll.map(x => ({ PrincipalSID: S(x), RightName: 'Enroll', IsInherited: false }))] }))),
  ]
}
if (process.argv[1]?.endsWith('collector.ts')) { const [, , from, to] = process.argv; for (const f of collect(read(readFileSync(from!, 'utf8')))) writeFileSync(join(to!, f.name), f.text) }
