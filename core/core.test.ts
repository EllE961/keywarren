import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { checkDirectory, DOMAIN } from './design.ts'
import { Realm, steps } from './engine.ts'
import { read, write } from './file.ts'
import { live, odds } from './live.ts'
import { apply, broken, choices, exposed, plan } from './repair.ts'

const file = (n: string) => read(readFileSync(new URL(`../examples/${n}.yaml`, import.meta.url), 'utf8'))
const base = { people: [{ id: 'a' }, { id: 'b', unit: 'X/Y' }, { id: 'boss', unit: 'X', groups: ['domain-admins'] }], units: ['X/Y'], groups: [{ id: 'g' }, { id: 'h' }] }
const make = (more: object) => new Realm(checkDirectory({ ...base, ...more }))
const has = (r: Realm, from: string, to: string, step?: string) => r.edges.some(e => e.from === from && e.to === to && (!step || e.step === step))
const falls = (r: Realm, id: string) => r.distances().has(id)

describe('permissions', () => {
  it('pass from a folder to what is inside, also two folders down', () => { const r = make({ permissions: [{ who: 'a', right: 'ForceChangePassword', on: 'X' }] }); expect(has(r, 'a', 'b')).toBe(true) })
  it('do not reach protected administrators through their folder', () => { const r = make({ permissions: [{ who: 'a', right: 'GenericAll', on: 'X' }] }); expect(has(r, 'a', 'boss')).toBe(false); expect(falls(r, 'a')).toBe(false) })
  it('do not reach them even when set on the account itself, because the template writes over it', () => expect(has(make({ permissions: [{ who: 'a', right: 'GenericAll', on: 'boss' }] }), 'a', 'boss')).toBe(false))
  it('reach every protected administrator through the admin template', () => { const r = make({ permissions: [{ who: 'a', right: 'GenericAll', on: 'admin-template' }] }); expect(has(r, 'a', 'boss')).toBe(true); expect(falls(r, 'a')).toBe(true) })
  it('stay where they are when set for the folder only', () => expect(has(make({ permissions: [{ who: 'a', right: 'ForceChangePassword', on: 'X', here: true }] }), 'a', 'b')).toBe(false))
  it('are inherited by one kind only when asked', () => expect(has(make({ permissions: [{ who: 'a', right: 'GenericAll', on: 'X', only: 'computers' }] }), 'a', 'b')).toBe(false))
  it('are held through groups inside groups', () => { const r = make({ people: [{ id: 'a', groups: ['g'] }, base.people[1], base.people[2]], groups: [{ id: 'g', groups: ['h'] }, { id: 'h' }], permissions: [{ who: 'h', right: 'GenericAll', on: 'domain' }] }); expect(steps(r.path('a')!)).toBe(1) })
})
describe('deny', () => {
  const p = (deny: object, allow: object) => make({ permissions: [{ who: 'a', right: 'ForceChangePassword', ...allow }, { who: 'a', right: 'ForceChangePassword', deny: true, ...deny }] })
  it('wins over allow in the same place', () => expect(has(p({ on: 'b' }, { on: 'b' }), 'a', 'b')).toBe(false))
  it('from a folder loses against allow on the object itself', () => expect(has(p({ on: 'X' }, { on: 'b' }), 'a', 'b')).toBe(true))
  it('on the object wins over allow from a folder', () => expect(has(p({ on: 'b' }, { on: 'X' }), 'a', 'b')).toBe(false))
  it('near wins over allow from further up', () => expect(has(p({ on: 'X/Y' }, { on: 'X' }), 'a', 'b')).toBe(false))
  it('of one right leaves the rest of full control', () => expect(has(make({ permissions: [{ who: 'a', right: 'GenericAll', on: 'b' }, { who: 'a', right: 'ForceChangePassword', on: 'b', deny: true }] }), 'a', 'b')).toBe(true))
  it('for one member keeps the way of the others', () => { const r = make({ people: [{ id: 'a', groups: ['g'] }, { id: 'c', groups: ['g'] }, base.people[1]], permissions: [{ who: 'g', right: 'ForceChangePassword', on: 'b' }, { who: 'a', right: 'ForceChangePassword', on: 'b', deny: true }] }); expect(has(r, 'a', 'b')).toBe(false); expect(has(r, 'c', 'b')).toBe(true) })
})
describe('the domain', () => {
  const two = (groups: string[], second = 'h') => make({ people: [{ id: 'a', groups }], units: [], permissions: [{ who: 'g', right: 'GetChanges', on: 'domain' }, { who: second, right: 'GetChangesAll', on: 'domain' }] })
  it('is copied only with both rights', () => { expect(falls(two(['g']), 'a')).toBe(false); expect(falls(two(['g', 'h']), 'a')).toBe(true) })
  it('is copied by the group when the group has both', () => { const r = two(['g'], 'g'); expect(has(r, 'g', DOMAIN, 'DCSync')).toBe(true); expect(has(r, 'a', DOMAIN, 'DCSync')).toBe(false) })
  const cert = (x: object) => make({ templates: [{ id: 't', enroll: ['a'], anyName: true, signIn: true, ...x }] })
  it('falls to a certificate in any name, unless somebody approves', () => { expect(falls(cert({}), 'a')).toBe(true); expect(falls(cert({ approval: true }), 'a')).toBe(false); expect(falls(cert({ anyName: false }), 'a')).toBe(false) })
  const pol = (unit: object, policy: object = {}) => make({ units: [{ path: 'X', ...unit }], people: [{ id: 'a' }], computers: [{ id: 'dc', unit: 'X', role: 'controller' }], policies: [{ id: 'p', links: ['domain'], ...policy }], permissions: [{ who: 'a', right: 'GenericWrite', on: 'p' }] })
  it('falls to a policy, unless the folder blocks it and it is not enforced', () => { expect(falls(pol({}), 'a')).toBe(true); expect(falls(pol({ blocksPolicies: true }), 'a')).toBe(false); expect(falls(pol({ blocksPolicies: true }, { enforced: true }), 'a')).toBe(true) })
  it('can be guessed at by everybody through a weak service', () => { const s = (password: string) => make({ people: [{ id: 'a' }, { id: 's', service: true, password, groups: ['domain-admins'] }], units: [] }); expect(falls(s('weak'), 'a')).toBe(true); expect(s('weak').distances(DOMAIN, false).has('a')).toBe(false); expect(falls(s('managed'), 'a')).toBe(false) })
})
describe('a file', () => {
  it('names the mistake and what would be right', () => { expect(() => read('people: [{id: a, group: [g]}]')).toThrow('people[0] (a).group: is not known. Did you mean groups?'); expect(() => read('people: [{id: anna}]\npermissions: [{who: ana, right: GenericAll, on: domain}]')).toThrow('there is no ana. Did you mean anna?'); expect(() => read('people: [{id: a, note: One, two three}]')).toThrow('people[0] (a): a text with a comma needs quotes around it, near "two three".') })
  for (const f of readdirSync(new URL('../examples', import.meta.url))) it(`${f} is read, written and read the same`, () => { const d = file(f.replace('.yaml', '')); expect(read(write(d))).toEqual(d) })
})
describe('repair', () => {
  const d = file('small-office'), p = plan(d)
  it('closes every way and keeps the work', () => { const r = new Realm(p.after.at(-1)!); expect(exposed(new Realm(d)).length).toBeGreaterThan(0); expect(p.left).toEqual([]); expect(broken(r)).toEqual([]) })
  it('gives a smaller right where the work needs it', () => { const c = choices(d).find(c => c.cause.type === 'permission' && c.cause.at === 0); expect(c?.instead ?? 'not needed').toBe('ForceChangePassword') })
  it('does not touch the directory it was given', () => { const copy = structuredClone(d); apply(d, p.fixes.slice(0, 1)); expect(d).toEqual(copy) })
})
describe('a week', () => {
  const d = file('small-office'), s = file('forgotten-sign-in')
  it('is the same for the same seed', () => expect(live(d, { seed: 7 })).toEqual(live(d, { seed: 7 })))
  it('never ends in a fall when there is no way', () => expect(odds(plan(d).after.at(-1)!, {}, 60).falls).toBe(0))
  it('is in order, and never takes what is locked', () => { for (let seed = 1; seed < 60; seed++) for (const x of [d, s]) { const w = live(x, { seed }), gone = new Set<string>(); let t = 0; for (const e of w.events) { expect(e.at).toBeGreaterThanOrEqual(t); t = e.at; if (e.what === 'locked') e.ids.forEach(i => gone.add(i)); if (e.what === 'takes') expect(gone.has(e.id)).toBe(false) } } })
  it('has the same past when something is repaired later', () => { const a = live(d, { seed: 3 }), at = a.events[2]!.at + .5, b = live(d, { seed: 3, moves: [{ at, fixes: plan(d).fixes }] }); expect(b.events.filter(e => e.at < at)).toEqual(a.events.filter(e => e.at < at)); expect(a.won).not.toBeNull(); expect(b.won).toBeNull() })
  it('leaves nothing of a locked account behind, not even its groups', () => {
    const d = checkDirectory({ people: [{ id: 'a' }, { id: 'admin', groups: ['domain-admins'] }], groups: [{ id: 'g' }], computers: [{ id: 's', role: 'server', admins: ['g'], signedIn: ['admin'] }], permissions: [{ who: 'a', right: 'AddMember', on: 'g' }], start: 'a', watch: { signals: ['new member'], answer: 0 } })
    for (let seed = 1; seed < 80; seed++) { const w = live(d, { seed }), lock = w.events.find(e => e.what === 'locked'); if (lock) expect(w.won === null || w.won <= lock.at).toBe(true) }
    expect(odds(d).caught).toBeGreaterThan(.5)
  })
  it('goes better when defenders watch, and best when they answer fast', () => { const w = (answer: number) => odds({ ...s, watch: { signals: ['administrator sign-in'], answer } }).falls; expect(w(5)).toBeLessThan(w(2000)) })
})
