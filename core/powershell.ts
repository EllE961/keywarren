/** What was clicked, written as the command that does the same on a real server. Also the names the directory itself uses. */
import { ADMIN_TEMPLATE, BUILT_IN, DOMAIN, type Directory, type Permission, type Right } from './design.ts'
import { Realm, type Thing } from './engine.ts'

const LOCAL = ['administrators', 'account-operators', 'backup-operators', 'server-operators', 'print-operators'], WIDE = ['enterprise-admins', 'schema-admins']
export const inBuiltin = (id: string) => LOCAL.includes(id)
export const scopeOf = (id: string) => LOCAL.includes(id) ? 'Domain Local' : WIDE.includes(id) ? 'Universal' : 'Global'
const netbios = (d: Directory) => d.domain.split('.')[0]!.toUpperCase(), q = (x: string) => `"${x.replace(/[`"$]/g, '`$&')}"`
/** The distinguished name: where something is, read from the inside out. */
export function dn(d: Directory, r: Realm, id: string): string {
  const root = d.domain.split('.').map(x => `DC=${x}`).join(','), clean = (x: string) => x.replace(/([,+"\\<>;=])/g, '\\$1')
  if (id === DOMAIN) return root; if (id === ADMIN_TEMPLATE) return `CN=AdminSDHolder,CN=System,${root}`
  if (d.units.some(u => u.path === id)) return path(d, id)
  const t = r.get(id), box = t.unit ? path(d, t.unit) : inBuiltin(id) ? `CN=Builtin,${root}` : t.computer?.role === 'controller' ? `OU=Domain Controllers,${root}` : `CN=${t.kind === 'computer' ? 'Computers' : 'Users'},${root}`
  return `CN=${clean(t.name)},${box}`
}
const path = (d: Directory, unit: string) => [...unit.split('/').reverse().map(x => `OU=${x}`), ...d.domain.split('.').map(x => `DC=${x}`)].join(',')
const login = (t: Thing) => t.kind === 'person' || t.kind === 'service' ? t.id : t.kind === 'computer' ? `${t.name}$` : t.name

/** What the Attribute Editor shows. */
export function attributes(d: Directory, r: Realm, id: string): [string, string][] {
  const t = r.get(id), out: [string, string][] = [['cn', t.name], ['distinguishedName', dn(d, r, id)], ['name', t.name]], groups = [...d.people, ...d.groups, ...d.computers].find(x => x.id === id)?.groups ?? []
  if (t.kind === 'unit') { out[0] = ['ou', id.split('/').pop()!]; out[2] = ['name', id.split('/').pop()!] }
  if (t.note) out.push(['description', t.note]); if (t.guarded) out.push(['adminCount', '1']); if (groups.length) out.push(['memberOf', groups.map(g => dn(d, r, g)).join('; ')])
  if (t.kind === 'person' || t.kind === 'service') out.push(['objectClass', t.person?.password === 'managed' ? 'top; person; organizationalPerson; user; computer; msDS-GroupManagedServiceAccount' : 'top; person; organizationalPerson; user'], ['sAMAccountName', t.person?.password === 'managed' ? `${id}$` : id], ...(t.person?.password === 'managed' ? [] : [['userPrincipalName', `${id}@${d.domain}`], ['primaryGroupID', '513 = ( GROUP_RID_USERS )'], ['userAccountControl', t.person?.disabled ? '0x202 = ( ACCOUNTDISABLE | NORMAL_ACCOUNT )' : '0x200 = ( NORMAL_ACCOUNT )']] as [string, string][]))
  if (t.kind === 'group') { const m = [...d.people, ...d.groups, ...d.computers].filter(x => x.groups?.includes(id)); out.push(['objectClass', 'top; group'], ['sAMAccountName', t.name]); if (m.length) out.push(['member', m.map(x => dn(d, r, x.id)).join('; ')]) }
  if (t.kind === 'computer') out.push(['objectClass', 'top; person; organizationalPerson; user; computer'], ['sAMAccountName', `${t.name}$`], ['userAccountControl', t.computer?.role === 'controller' ? '0x82000 = ( SERVER_TRUST_ACCOUNT | TRUSTED_FOR_DELEGATION )' : '0x1000 = ( WORKSTATION_TRUST_ACCOUNT )'])
  if (t.kind === 'unit') out.push(['objectClass', 'top; organizationalUnit'])
  return out.sort((a, b) => a[0].localeCompare(b[0], 'en', { sensitivity: 'base' }))
}

/** The part of a dsacls line that names a right, for the rights that have a short one. */
const SHORT: Partial<Record<Right, string>> = { GenericAll: 'GA', GenericWrite: 'GW', WriteDacl: 'WD', WriteOwner: 'WO', ForceChangePassword: 'CA;Reset Password', AddMember: 'WP;member', GetChanges: 'CA;Replicating Directory Changes', GetChangesAll: 'CA;Replicating Directory Changes All', WriteGPLink: 'WP;gPLink' }
const KIND = { people: 'user', groups: 'group', computers: 'computer' } as const
const key = (p: Permission) => [p.who, p.right, p.on, p.deny, p.here, p.only].join('|')
export const resetLine = (id: string, must: boolean) => [`Set-ADAccountPassword -Identity ${id} -Reset -NewPassword (Read-Host -AsSecureString)`, ...(must ? [`Set-ADUser -Identity ${id} -ChangePasswordAtLogon $true`] : [])]

/** Everything that is different between two directories, as commands. A line that begins with # has no simple command. */
export function commands(a: Directory, b: Directory): string[] {
  const out: string[] = [], ra = new Realm(a), rb = new Realm(b), n = netbios(b), who = (r: Realm, id: string) => `${n}\\${login(r.get(id))}`, box = (u?: string, list = 'Users') => u ? path(b, u) : `CN=${list},${path(b, 'x').replace('OU=x,', '')}`
  for (const u of b.units) if (!a.units.some(x => x.path === u.path)) { const l = u.path.split('/'), name = l.pop()!; out.push(`New-ADOrganizationalUnit -Name ${q(name)} -Path ${q(l.length ? path(b, l.join('/')) : dn(b, rb, DOMAIN))}`) }
  const lists = [['people', 'User'], ['groups', 'Group'], ['computers', 'Computer']] as const, gone = new Set<string>()
  for (const [l, word] of lists) for (const x of a[l]) if (!b[l].some(y => y.id === x.id)) { gone.add(x.id); if (!BUILT_IN.some(g => g.id === x.id)) out.push(`Remove-AD${word} -Identity ${q(login(ra.get(x.id)))}`) }
  for (const [l, word] of lists) for (const y of b[l]) {
    const x = a[l].find(z => z.id === y.id), me = login(rb.get(y.id)), built = BUILT_IN.some(g => g.id === y.id)
    if (!x && !built) out.push(l === 'people' ? `New-ADUser -Name ${q(y.name)} -SamAccountName ${y.id} -UserPrincipalName ${y.id}@${b.domain} -Path ${q(box(y.unit))} -AccountPassword (Read-Host -AsSecureString) -Enabled $true` : l === 'groups' ? `New-ADGroup -Name ${q(y.name)} -GroupScope Global -GroupCategory Security -Path ${q(box(y.unit))}` : `New-ADComputer -Name ${q(y.name)} -Path ${q(box(y.unit, 'Computers'))}`)
    if (x) {
      if (x.unit !== y.unit) out.push(`Move-ADObject -Identity ${q(dn(a, ra, y.id))} -TargetPath ${q(box(y.unit, l === 'computers' ? 'Computers' : 'Users'))}`)
      if (x.name !== y.name) out.push(`Rename-ADObject -Identity ${q(dn({ ...b }, ra, y.id))} -NewName ${q(y.name)}`)
      if ((x.note ?? '') !== (y.note ?? '')) out.push(`Set-AD${word} -Identity ${q(me)} -Description ${y.note ? q(y.note) : '$null'}`)
    }
    for (const g of y.groups ?? []) if (!x?.groups?.includes(g)) out.push(`Add-ADGroupMember -Identity ${q(rb.name(g))} -Members ${q(me)}`)
    for (const g of x?.groups ?? []) if (!y.groups?.includes(g) && !gone.has(g)) out.push(`Remove-ADGroupMember -Identity ${q(rb.name(g))} -Members ${q(me)}`)
  }
  for (const y of b.people) { const x = a.people.find(z => z.id === y.id); if (!!x?.disabled !== !!y.disabled) out.push(`${y.disabled ? 'Disable' : 'Enable'}-ADAccount -Identity ${y.id}`) }
  for (const y of b.computers) {
    const x = a.computers.find(z => z.id === y.id), there = (cmd: string) => `Invoke-Command -ComputerName ${q(y.name)} { ${cmd} }`
    for (const m of y.admins ?? []) if (!x?.admins?.includes(m)) out.push(there(`Add-LocalGroupMember -Group "Administrators" -Member ${q(who(rb, m))}`))
    if (!x) continue
    for (const m of x.admins ?? []) if (!y.admins?.includes(m) && !gone.has(m)) out.push(there(`Remove-LocalGroupMember -Group "Administrators" -Member ${q(who(rb, m))}`))
    for (const m of x.signedIn ?? []) if (!y.signedIn?.includes(m) && !gone.has(m)) out.push(`quser /server:${q(y.name)}   # shows the session ID of ${login(ra.get(m))}`, `logoff <session ID> /server:${q(y.name)}`)
    if (!!x.laps !== !!y.laps) out.push(`# LAPS for ${y.name} is ${y.laps ? 'switched on' : 'switched off'} with a Group Policy`)
    if ((x.actsFor ?? []).join() !== (y.actsFor ?? []).join()) out.push(`Set-ADComputer -Identity ${q(login(rb.get(y.id)))} ${y.actsFor?.length ? `-Replace @{'msDS-AllowedToDelegateTo'=${y.actsFor.map(c => `'cifs/${rb.name(c)}'`).join(',')}}` : `-Clear 'msDS-AllowedToDelegateTo'`}`)
  }
  for (const p of a.policies) if (!b.policies.some(x => x.id === p.id)) { gone.add(p.id); out.push(`Remove-GPO -Name ${q(p.name)}`) }
  for (const p of b.policies) {
    const x = a.policies.find(z => z.id === p.id), to = (l: string) => q(dn(b, rb, l)); if (!x) out.push(`New-GPO -Name ${q(p.name)}`)
    for (const l of p.links) if (!x?.links.includes(l)) out.push(`New-GPLink -Name ${q(p.name)} -Target ${to(l)}`)
    for (const l of x?.links ?? []) if (!p.links.includes(l) && (l === DOMAIN || b.units.some(u => u.path === l))) out.push(`Remove-GPLink -Name ${q(p.name)} -Target ${to(l)}`)
    if (x && !!x.enforced !== !!p.enforced) for (const l of p.links) out.push(`Set-GPLink -Name ${q(p.name)} -Target ${to(l)} -Enforced ${p.enforced ? 'Yes' : 'No'}`)
  }
  for (const u of b.units) { const x = a.units.find(z => z.path === u.path); if (!!x?.blocksPolicies !== !!u.blocksPolicies) out.push(`Set-GPInheritance -Target ${q(path(b, u.path))} -IsBlocked ${u.blocksPolicies ? 'Yes' : 'No'}`); if (x && (x.note ?? '') !== (u.note ?? '')) out.push(`Set-ADOrganizationalUnit -Identity ${q(path(b, u.path))} -Description ${u.note ? q(u.note) : '$null'}`) }
  for (const u of a.units) if (!b.units.some(x => x.path === u.path)) out.push(`Remove-ADOrganizationalUnit -Identity ${q(path(a, u.path))}   # first take off "Protect object from accidental deletion"`)
  const old = new Set(a.permissions.map(key)), now = new Set(b.permissions.map(key)), left = (p: Permission) => gone.has(p.who) || gone.has(p.on) || !rb.things.has(p.on) || !rb.things.has(p.who)
  for (const p of a.permissions) if (!now.has(key(p)) && !left(p)) {
    if (b.policies.some(x => x.id === p.on)) out.push(`Set-GPPermission -Name ${q(rb.name(p.on))} -TargetName ${q(login(rb.get(p.who)))} -TargetType ${rb.get(p.who).kind === 'group' ? 'Group' : 'User'} -PermissionLevel None -Replace`)
    else if (b.templates.some(x => x.id === p.on) || b.permissions.some(x => x.who === p.who && x.on === p.on) || p.right === 'Owns') { if (p.right !== 'Owns') out.push(`# One permission of ${rb.name(p.who)} on ${p.on === DOMAIN ? b.domain : rb.name(p.on)} was removed. dsacls /R would remove all of them`) }
    else out.push(`dsacls ${q(dn(b, rb, p.on))} /R ${q(who(rb, p.who))}`)
  }
  for (const p of b.permissions) if (!old.has(key(p)) && !gone.has(p.who)) {
    const s = SHORT[p.right], wide = p.on === DOMAIN || b.units.some(u => u.path === p.on)
    if (b.policies.some(x => x.id === p.on)) out.push(`Set-GPPermission -Name ${q(rb.name(p.on))} -TargetName ${q(login(rb.get(p.who)))} -TargetType ${rb.get(p.who).kind === 'group' ? 'Group' : 'User'} -PermissionLevel ${p.right === 'GenericAll' ? 'GpoEditDeleteModifySecurity' : 'GpoEdit'}`)
    else if (p.right === 'Owns') out.push(`# ${rb.name(p.who)} is now the owner of ${p.on === DOMAIN ? b.domain : rb.name(p.on)}. This is changed in Advanced Security Settings`)
    else if (!s || b.templates.some(x => x.id === p.on)) out.push(`# ${rb.name(p.who)} got a permission on ${rb.name(p.on)} in the Security tab`)
    else out.push(`dsacls ${q(dn(b, rb, p.on))} ${wide && !p.here ? `/I:${p.only ? 'S' : 'T'} ` : ''}/${p.deny ? 'D' : 'G'} ${q(`${who(rb, p.who)}:${s}${p.only ? `${s.includes(';') ? '' : ';'};${KIND[p.only]}` : ''}`)}`)
  }
  for (const t of b.templates) { const x = a.templates.find(z => z.id === t.id); if (x && JSON.stringify(x) !== JSON.stringify(t)) out.push(`# The template ${t.name} is changed in the console, certtmpl.msc`) }
  return [...new Set(out)]
}
