import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import * as A from './admin.ts'
import { DOMAIN } from './design.ts'
import { Realm } from './engine.ts'
import { read } from './file.ts'
import { attributes, commands, dn } from './powershell.ts'

const d = read(readFileSync(new URL('../examples/halden-freight.yaml', import.meta.url), 'utf8')), r = new Realm(d)
test('names are read from the inside out', () => {
  expect(dn(d, r, DOMAIN)).toBe('DC=halden,DC=local'); expect(dn(d, r, 'administrators')).toBe('CN=Administrators,CN=Builtin,DC=halden,DC=local'); expect(dn(d, r, 'bilal')).toBe('CN=Bilal,OU=Warehouse,DC=halden,DC=local')
})
test('nothing changed, nothing to say', () => expect(commands(d, structuredClone(d))).toEqual([]))
test('a new colleague', () => {
  const n = A.join(A.create(d, 'people', { id: 'karim', name: 'Karim', unit: 'Sales' }), 'karim', 'sales-team')
  expect(commands(d, n)).toEqual(['New-ADUser -Name "Karim" -SamAccountName karim -UserPrincipalName karim@halden.local -Path "OU=Sales,DC=halden,DC=local" -AccountPassword (Read-Host -AsSecureString) -Enabled $true', 'Add-ADGroupMember -Identity "Sales team" -Members "karim"'])
})
test('every other thing the consoles do', () => {
  const box = d.computers.find(c => c.name === 'File server')!, one = (n: typeof d) => commands(d, n).join('\n')
  expect(one(A.change(d, 'bilal', { disabled: true }))).toBe('Disable-ADAccount -Identity bilal')
  expect(one(A.move(d, 'bilal', 'Sales'))).toBe('Move-ADObject -Identity "CN=Bilal,OU=Warehouse,DC=halden,DC=local" -TargetPath "OU=Sales,DC=halden,DC=local"')
  expect(one(A.remove(d, 'bilal'))).toBe('Remove-ADUser -Identity "bilal"')
  expect(one(A.grant(d, { who: 'help-desk', right: 'ForceChangePassword', on: 'Sales', only: 'people' }))).toBe('dsacls "OU=Sales,DC=halden,DC=local" /I:S /G "HALDEN\\Help desk:CA;Reset Password;user"')
  expect(one(A.grant(d, { who: 'help-desk', right: 'GenericAll', on: 'Sales', only: 'people' }))).toBe('dsacls "OU=Sales,DC=halden,DC=local" /I:S /G "HALDEN\\Help desk:GA;;user"')
  const p = d.policies.find(x => x.links.includes('Servers'))!; expect(one(A.link(d, p.id, 'Servers', false))).toBe(`Remove-GPLink -Name "${p.name}" -Target "OU=Servers,DC=halden,DC=local"`)
  expect(one(A.blocks(d, 'Servers', true))).toBe('Set-GPInheritance -Target "OU=Servers,DC=halden,DC=local" -IsBlocked Yes')
  expect(one(A.take(d, box.id, 'signedIn', box.signedIn![0]!))).toContain('logoff <session ID> /server:"File server"')
})
test('attributes tell whether an account is protected or disabled', () => {
  const x = A.change(d, 'bilal', { disabled: true }), a = Object.fromEntries(attributes(x, new Realm(x), 'bilal')); expect(a.userAccountControl).toContain('ACCOUNTDISABLE'); expect(a.adminCount).toBeUndefined()
  expect(Object.fromEntries(attributes(d, r, 'domain-admins')).adminCount).toBe('1')
})
