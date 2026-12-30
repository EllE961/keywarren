/** Exercises for the consoles. Each one is checked against the directory itself, so every way that works counts. */
import type { Directory } from './design.ts'
import type { Realm } from './engine.ts'
import { broken, exposed } from './repair.ts'

export type Tool = 'desktop' | 'server' | 'users' | 'computer' | 'policy' | 'templates' | 'events'
export interface Exercise {
  id: string; title: string; /** The file it begins with. */ file: string; tool: Tool
  /** The request, as somebody would send it to an administrator. */ ask: string
  /** Shown one after another, only when wanted. */ hints: string[]
  /** What it was good for. */ why: string
  /** Parts that must all be true. */ parts: { text: string; ok: (d: Directory, r: Realm) => boolean }[]
  /** A question instead of a change. */ answer?: { ask: string; seed: number; is: string }
}
const person = (d: Directory, id: string) => d.people.find(p => p.id === id)
const group = (d: Directory, who: string, g: string) => !![...d.people, ...d.groups, ...d.computers].find(x => x.id === who)?.groups?.includes(g)
const work = { text: 'Everybody can still do their work', ok: (_: Directory, r: Realm) => !broken(r).length }

export const EXERCISES: Exercise[] = [
  { id: 'new-user', title: 'A new colleague', file: 'halden-freight', tool: 'users', ask: 'Karim starts in Sales on Monday. Create the account and put it into the Sales team.',
    hints: ['In the tree, right-click Sales and choose New, then User.', 'Open the new user, go to Member Of and choose Add.', 'Type Sales team, choose Check Names, then OK.'],
    why: 'People get rights through groups, never one by one. When Karim moves on, one membership changes and everything follows.',
    parts: [{ text: 'A user named Karim is in Sales', ok: d => d.people.some(p => /^karim/i.test(p.name) && p.unit === 'Sales') }, { text: 'Karim is a member of Sales team', ok: d => d.people.some(p => /^karim/i.test(p.name) && !!p.groups?.includes('sales-team')) }] },
  { id: 'leaver', title: 'Somebody leaves', file: 'halden-freight', tool: 'users', ask: 'Rafa left the company today. The account must stop working, but it must not be deleted.',
    hints: ['Rafa is in Sales.', 'Right-click the user. The command is Disable Account.'],
    why: 'A disabled account keeps its history and can be switched on again. An account that nobody disabled is an open door that nobody watches.',
    parts: [{ text: 'Rafa still exists', ok: d => !!person(d, 'rafa') }, { text: 'The account is disabled', ok: d => !!person(d, 'rafa')?.disabled }] },
  { id: 'mover', title: 'A change of department', file: 'halden-freight', tool: 'users', ask: 'Grace moves from Finance to HR. Move the account, and make the groups fit the new job.',
    hints: ['Right-click Grace and choose Move.', 'Moving does not change groups. Open Properties and look at Member Of.', 'Take out Finance team, add HR team.'],
    why: 'Rights that stay behind after a move are how people collect more and more of them. Finance team can do something to the payroll account that HR should not.',
    parts: [{ text: 'Grace is in HR', ok: d => person(d, 'grace')?.unit === 'HR' }, { text: 'Grace is in HR team', ok: d => group(d, 'grace', 'hr-team') }, { text: 'Grace is no longer in Finance team', ok: d => !group(d, 'grace', 'finance-team') }] },
  { id: 'nested', title: 'A group in the wrong group', file: 'halden-freight', tool: 'users', ask: 'Everybody in the warehouse is administrator of the Scan station, because of a group inside a group. Only the scanner service should be.',
    hints: ['Search for Warehouse devices, or look in Warehouse.', 'Open its Members tab. One member is a whole team.', 'Remove Warehouse team.'],
    why: 'A group inside a group passes on everything. The list on the Scan station shows one harmless name, and nine people stand behind it.',
    parts: [{ text: 'Warehouse team is not in Warehouse devices', ok: d => !group(d, 'warehouse-team', 'warehouse-devices') }, { text: 'The scanner service still is', ok: d => group(d, 'svc-scan', 'warehouse-devices') }, work] },
  { id: 'signed-in', title: 'A forgotten sign-in', file: 'halden-freight', tool: 'computer', ask: 'An administrator of the domain never signed out of the File server. End that session.',
    hints: ['In Users and Computers, the File server is in Servers. Right-click it and choose Manage.', 'Choose Signed-in users in the tree, then right-click the name that ends in (admin) and choose Sign off.'],
    why: 'Whoever runs that server could use the open session. This one click takes away the way of 24 people.',
    parts: [{ text: 'No administrator of the domain is signed in on the File server', ok: (d, r) => !(d.computers.find(c => c.id === 'files')?.signedIn ?? []).some(p => r.token.get(p)?.has('domain-admins')) }] },
  { id: 'delegate', title: 'Only what the work needs', file: 'small-office', tool: 'users', ask: 'The Help desk has full control of HR, but only needs to reset passwords there. Give it exactly that.',
    hints: ['Right-click HR and choose Delegate Control. Add Help desk, and choose the task about resetting passwords.', 'The old right is still there. Switch on View, Advanced Features.', 'Open the Properties of HR, Security, Advanced. Remove the entry with Full control.'],
    why: 'Full control also means changing the permissions themselves. A right that is as small as the work cannot be used for anything else.',
    parts: [{ text: 'Help desk can reset passwords in HR', ok: (_, r) => r.holds({ who: 'help-desk', right: 'ForceChangePassword', on: 'HR' }) }, { text: 'Help desk no longer has full control', ok: d => !d.permissions.some(p => p.who === 'help-desk' && p.on === 'HR' && !p.deny && ['GenericAll', 'GenericWrite', 'WriteDacl', 'WriteOwner'].includes(p.right)) }] },
  { id: 'replication', title: 'The right to copy everything', file: 'halden-freight', tool: 'users', ask: 'The Backup service may copy the whole directory, passwords included. The new backup program does not need that. Take it away.',
    hints: ['Switch on View, Advanced Features, so that the Security tab appears.', 'Open the Properties of the domain itself, at the top of the tree.', 'On Security, choose Backup service and remove it.'],
    why: 'Only domain controllers should hold Replicating Directory Changes All. Whoever has it can ask for every password at once.',
    parts: [{ text: 'Backup service cannot copy the passwords', ok: (_, r) => !(r.out.get('svc-backup') ?? []).some(e => e.step === 'DCSync') }] },
  { id: 'template', title: 'A certificate in any name', file: 'halden-freight', tool: 'templates', ask: 'The Web certificate lets whoever asks write any name on it. The web servers need that, so somebody must approve each request.',
    hints: ['Open the Properties of Web certificate.', 'The Subject Name tab shows the problem. The answer is on Issuance Requirements.', 'Switch on CA certificate manager approval.'],
    why: 'A certificate in the name of an administrator signs in as that administrator. Approval puts a person between the request and the certificate.',
    parts: [{ text: 'A request needs approval', ok: d => !!d.templates.find(t => t.id === 'tpl-web')?.approval }, { text: 'The name may still be given in the request', ok: d => !!d.templates.find(t => t.id === 'tpl-web')?.anyName }] },
  { id: 'policy', title: 'A policy that reaches too far', file: 'halden-freight', tool: 'policy', ask: 'The Software rollout policy is for Engineering. It is also linked to Servers, so the rollout team can change every server. Take that link away.',
    hints: ['Open Servers in the tree. Its links are listed on the right.', 'Right-click the link below Servers and choose Delete. That removes the link, not the policy.'],
    why: 'Whoever edits a policy decides what runs on every computer it reaches. The policy stays, it only reaches less.',
    parts: [{ text: 'The policy still exists', ok: d => d.policies.some(p => p.id === 'pol-rollout') }, { text: 'It is linked to Engineering', ok: d => !!d.policies.find(p => p.id === 'pol-rollout')?.links.includes('Engineering') }, { text: 'It is not linked to Servers', ok: d => !d.policies.find(p => p.id === 'pol-rollout')?.links.includes('Servers') }] },
  { id: 'holder', title: 'The right that comes back', file: 'admin-template', tool: 'users', ask: 'Old support may reset the password of every administrator. It was removed from each of them, and an hour later it was back. Remove it for good.',
    hints: ['Switch on View, Advanced Features. New containers appear in the tree.', 'Open System. AdminSDHolder is the template that is copied to every protected account, every 60 minutes by default.', 'Open its Properties, Security, and remove Old support.'],
    why: 'Protected accounts do not take permissions from their folder. They get them from AdminSDHolder, so that is the only place where a repair lasts.',
    parts: [{ text: 'Old support has no right on AdminSDHolder', ok: d => !d.permissions.some(p => p.who === 'old-support' && p.on === 'admin-template') }, { text: 'Nobody can take over the domain', ok: (_, r) => !exposed(r).length }] },
  { id: 'detective', title: 'Who let them in?', file: 'halden-freight', tool: 'events', ask: 'The company was taken over this week. Read the Security log of all computers, and find the account the intruder used first.',
    hints: ['Begin at the end, and go backwards. The last events belong to Hana (admin) or to the certificate.', 'Filter for 4728, a new member in a group. Ask yourself whether that person usually does that.', 'Filter for 4672, special privileges. Somebody became administrator of the Scan station who only packs boxes.'],
    why: 'One event proves little: the help desk resets passwords every day. The story is in the order, and in who does something they never did before.',
    parts: [], answer: { ask: 'Which account did the intruder use first?', seed: 6, is: 'bilal' } },
  { id: 'final', title: 'Everybody outside the wall', file: 'halden-freight', tool: 'users', ask: '33 of 46 people can take over Halden Freight. Use every console, and bring that to zero while all needed work goes on.',
    hints: ['Three things are enough. You have practised each of them.', 'A sign-in on the File server, a certificate template, and a right on the domain.'],
    why: 'You did what the plan under Repair proposes, with the tools a real administrator uses.',
    parts: [{ text: 'Nobody can take over the domain', ok: (_, r) => !exposed(r).length }, work, { text: 'No account was deleted or disabled for it', ok: d => d.people.length >= 50 && !d.people.some(p => p.disabled) }] },
]
export const solved = (e: Exercise, d: Directory, r: Realm) => e.parts.length > 0 && e.parts.every(p => p.ok(d, r))
