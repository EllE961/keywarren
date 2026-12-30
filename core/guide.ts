/** What a file can hold, made from the same tables that check it. */
import { BUILT_IN, OWNERS, PROTECTED, RIGHTS, SIGNALS } from './design.ts'
import { PACE } from './live.ts'
import { WORDS, type Step } from './words.ts'
export function guide(): string {
  return `A KEYWARREN FILE

One YAML file describes a company's Active Directory. Only 'people' is needed. Every id must be used once.

name: Small office
domain: office.local
about: One sentence on what is special here.
start: omar                     # whose account is stolen first
units: [IT, IT/Admins]          # folders; or {path: IT, blocksPolicies: true}
people:
  - {id: omar, name: Omar, unit: IT, groups: [help-desk]}
  - {id: backup, service: true, password: weak}      # a program's account: weak, strong or managed
  - {id: web, service: true, password: managed, readers: [web1]}   # who may read the managed password
groups:
  - {id: help-desk, name: Help desk, groups: [other-group]}        # a group may be in groups
computers:
  - {id: files, role: server, admins: [help-desk], signedIn: [omar], laps: true, actsFor: [dc1]}
      # role: workstation, server or controller. signedIn: whose sign-in is still open there.
      # laps: its administrator password is kept in the directory. actsFor: delegation.
policies:
  - {id: rollout, links: [IT, domain], enforced: true}
templates:
  - {id: web-cert, enroll: [help-desk], anyName: true, signIn: true, approval: false}
permissions:
  - {who: help-desk, right: ForceChangePassword, on: IT}
      # on: any id, a folder, domain, or admin-template (AdminSDHolder)
      # deny: true forbids. here: true is for the folder only. only: people, groups or computers.
needs:                          # work that must still be possible after a repair
  - {who: help-desk, right: ForceChangePassword, on: IT, why: They reset forgotten passwords.}
watch: {signals: [new member, directory copy], answer: 60}         # minutes until an account is locked

People, groups, computers, folders, policies and templates may have a 'note'. People may be 'disabled: true'.

RIGHTS
${RIGHTS.map(r => `  ${r.padEnd(22)}${WORDS[r as Step]?.plain ?? 'half of DCSync: both GetChanges and GetChangesAll are needed'}`).join('\n')}

GROUPS THAT ARE ALWAYS THERE
  ${BUILT_IN.map(b => b.id).join(', ')}
  Everybody is in domain-users, every computer in domain-computers.
  ${OWNERS.join(', ')} run the domain.
  Members of ${PROTECTED.join(', ')} are protected: they ignore rights
  on themselves and on their folder, and take them from admin-template.

HOW RIGHTS ARE READ
  Rights on a folder pass to everything inside. Nearer wins over farther. In one place, deny wins over allow.
  A right on a thing itself therefore wins over a deny that comes from its folder.

STEPS AN INTRUDER CAN TAKE
${(Object.keys(WORDS) as Step[]).map(s => `  ${s.padEnd(22)}${WORDS[s].plain}${WORDS[s].free ? ' (costs no step)' : ''}`).join('\n')}

A PLAYED WEEK
  Five days, Monday to Friday. People sign in in the morning and leave in the evening, and visits to other computers are
  short, but a sign-in is sometimes left open overnight. The intruder starts on Monday, sees all rights, and takes the
  way that is likely to be quickest. An alarm locks the account that caused it, and what that account took, after
  'answer' minutes. The same seed gives the same week.
  Signals: ${SIGNALS.join(', ')}.
  Minutes for one step are assumed, not measured. Use them to compare two versions, never as a forecast:
${(Object.keys(PACE) as Step[]).filter(s => !WORDS[s].free).map(s => `  ${s.padEnd(22)}${PACE[s].time.join(' to ').padEnd(14)}${PACE[s].signal ?? ''}`).join('\n')}

NOT IN HERE
  Trusts between domains, share and file permissions, cloud directories, software holes, and stolen passwords that are
  used somewhere else. Protected Users does not change delegation here. Being safe in Keywarren is not being safe.`
}
