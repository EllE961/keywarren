import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import * as a from './admin.ts'
import { checkDirectory, type Directory } from './design.ts'
import { Realm } from './engine.ts'
import { read } from './file.ts'
import { live } from './live.ts'
import { EXERCISES, solved } from './tasks.ts'

const load = (id: string) => read(readFileSync(`examples/${id}.yaml`, 'utf8')), at = (d: Directory, who: string, on: string) => d.permissions.flatMap((p, i) => p.who === who && p.on === on ? [i] : [])
/** One way through each exercise, only with what the consoles can do. */
const WAYS: Record<string, (d: Directory) => Directory> = {
  'new-user': d => a.join(a.create(d, 'people', { id: 'karim', name: 'Karim', unit: 'Sales' }), 'karim', 'sales-team'),
  leaver: d => a.change(d, 'rafa', { disabled: true }),
  mover: d => a.join(a.leave(a.move(d, 'grace', 'HR'), 'grace', 'finance-team'), 'grace', 'hr-team'),
  nested: d => a.leave(d, 'warehouse-team', 'warehouse-devices'),
  'signed-in': d => a.take(d, 'files', 'signedIn', 'admin-hana'),
  delegate: d => a.grant(a.revoke(d, ...at(d, 'help-desk', 'HR')), ...a.TASKS[1]!.give.map(g => ({ ...g, who: 'help-desk', on: 'HR' }))),
  replication: d => a.revokeAll(d, 'svc-backup', 'domain'),
  template: d => a.template(d, 'tpl-web', { approval: true }),
  policy: d => a.link(d, 'pol-rollout', 'Servers', false),
  holder: d => a.revokeAll(d, 'old-support', 'admin-template'),
  final: d => a.revokeAll(a.template(a.take(d, 'files', 'signedIn', 'admin-hana'), 'tpl-web', { approval: true }), 'svc-backup', 'domain'),
}
describe('exercises', () => {
  for (const e of EXERCISES.filter(e => e.parts.length)) it(`${e.id} is open at first, and can be solved`, () => {
    const d = load(e.file), before = structuredClone(d); expect(solved(e, d, new Realm(d))).toBe(false)
    const n = checkDirectory(WAYS[e.id]!(d)); for (const p of e.parts) expect([p.text, p.ok(n, new Realm(n))]).toEqual([p.text, true]); expect(d).toEqual(before)
  })
})
describe('the consoles', () => {
  it('deletes a thing and everything that points at it', () => {
    let d = load('halden-freight'); for (const id of ['admin-hana', 'help-desk', 'files', 'pol-rollout', 'tpl-web', 'bilal']) d = checkDirectory(a.remove(d, id))
    expect(JSON.stringify(d)).not.toMatch(/"(admin-hana|help-desk|files|pol-rollout|tpl-web|bilal)"/)
  })
  it('puts somebody into a built-in group that the file does not name', () => { const d = checkDirectory(a.join(load('small-office'), 'omar', 'backup-operators')); expect(new Realm(d).get('omar').guarded).toBe(true) })
  it('sees that a group would end up inside itself', () => { const r = new Realm(load('groups-in-groups')); expect(a.loops(r, 'device-team', 'interns')).toBe(true); expect(a.loops(r, 'interns', 'device-team')).toBe(false) })
  it('gives nothing twice, and has one owner', () => { let d = load('small-office'); const p = { who: 'omar', right: 'GenericAll', on: 'HR' } as const, n = d.permissions.length; d = a.grant(a.grant(d, p), p); expect(d.permissions.length).toBe(n + 1); d = a.own(a.own(d, 'omar', 'hr-team'), 'noor', 'hr-team'); expect(d.permissions.filter(x => x.right === 'Owns').map(x => x.who)).toEqual(['noor']) })
  it('lets the detective find the answer', () => { const e = EXERCISES.find(x => x.answer)!, d = load(e.file), w = live(d, { seed: e.answer!.seed }); expect(w.won).not.toBeNull(); expect(a.securityLog(new Realm(d), w, e.answer!.seed).find(x => x.theirs)!.who).toBe(e.answer!.is) })
  it('writes a log in order, with the intruder among ordinary work', () => {
    const d = load('halden-freight'), r = new Realm(d), w = live(d, { seed: 0 }), log = a.securityLog(r, w, 0)
    expect(w.won).not.toBeNull(); expect(log.every((e, i) => !i || log[i - 1]!.at <= e.at)).toBe(true); expect(log.find(e => e.theirs)!.who).toBe('bilal')
    expect(log.filter(e => !e.theirs).length).toBeGreaterThan(log.filter(e => e.theirs).length); for (const e of log) { expect(a.EVENTS[e.id]).toBeDefined(); expect(r.things.has(e.on) && r.things.has(e.who)).toBe(true) }
  })
})
