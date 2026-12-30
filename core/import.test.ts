import { readFileSync } from 'node:fs'
import { deflateRawSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { checkDirectory, type Directory } from './design.ts'
import { Realm } from './engine.ts'
import { read } from './file.ts'
import { importHound } from './import.ts'
import { exposed } from './repair.ts'
import { unzip } from './zip.ts'
import { collect } from '../scripts/collector.ts'

const example = (n: string) => read(readFileSync(new URL(`../examples/${n}.yaml`, import.meta.url), 'utf8'))
const far = (d: Directory) => { const f = new Realm(d).distances(); return Object.fromEntries(d.people.map(p => [p.id, f.get(p.id) ?? null])) }
describe('files of the collector', () => {
  for (const n of ['small-office', 'forgotten-sign-in', 'halden-freight']) it(`give back ${n}: everybody is as far from the top as before`, () => { const d = example(n), x = importHound(collect(d)).directory; expect(far(x)).toEqual(far(d)); expect(exposed(new Realm(x)).sort()).toEqual(exposed(new Realm(d)).sort()) })
  it('write a right that a folder passes down only once', () => { const d = example('halden-freight'); expect(importHound(collect(d)).directory.permissions.length).toBeLessThan(d.permissions.length + 6) })
  it('do not give a right to somebody who was denied it', () => {
    const d = checkDirectory({ units: ['X'], people: [{ id: 'a' }, { id: 'b', unit: 'X' }, { id: 'c', unit: 'X' }], permissions: [{ who: 'a', right: 'ForceChangePassword', on: 'X' }, { who: 'a', right: 'ForceChangePassword', on: 'b', deny: true }] }), f = collect(d)
    const u = JSON.parse(f[0]!.text.slice(1)); u.data.find((x: { Properties: { name: string } }) => x.Properties.name.startsWith('B@')).Aces = []; f[0]!.text = JSON.stringify(u)
    const r = new Realm(importHound(f).directory); expect(r.edges.some(e => e.from === 'a' && e.to === 'b')).toBe(false); expect(r.edges.some(e => e.from === 'a' && e.to === 'c')).toBe(true)
  })
  it('say what is wrong with them', () => { expect(() => importHound([{ name: 'x.json', text: '{}' }])).toThrow('x.json: was not written by SharpHound'); expect(() => importHound([{ name: 'u.json', text: '{"data":[],"meta":{"type":"users","version":3}}' }])).toThrow('format 3') })
  it('may be in a zip file', async () => {
    const name = Buffer.from('users.json'), body = deflateRawSync(Buffer.from('{"a":1}')), l = Buffer.alloc(30), c = Buffer.alloc(46), e = Buffer.alloc(22)
    l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(name.length, 26); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(body.length, 20); c.writeUInt16LE(name.length, 28); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(1, 10); e.writeUInt32LE(30 + name.length + body.length, 16)
    expect(await unzip(new Uint8Array(Buffer.concat([l, name, body, c, name, e])))).toEqual([{ name: 'users.json', text: '{"a":1}' }]); await expect(unzip(new Uint8Array(40))).rejects.toThrow('not a zip')
  })
  it('of 5000 accounts are read and worked out in a few seconds', () => {
    const units = Array.from({ length: 60 }, (_, i) => `U${i}`), d = checkDirectory({ units, people: Array.from({ length: 5000 }, (_, i) => ({ id: `p${i}`, unit: `U${i % 60}`, groups: [`g${i % 300}`] })), groups: Array.from({ length: 300 }, (_, i) => ({ id: `g${i}`, ...(i % 7 === 0 && i < 290 && { groups: [`g${i + 1}`] }) })), computers: Array.from({ length: 2000 }, (_, i) => ({ id: `c${i}`, unit: `U${i % 60}`, admins: [`g${i % 300}`], signedIn: [`p${(i * 7) % 5000}`] })), permissions: units.map((u, i) => ({ who: `g${i}`, right: 'GenericAll', on: u })).concat({ who: 'p9', right: 'WriteDacl', on: 'domain' }) })
    const f = collect(d), t = performance.now(), x = importHound(f).directory, r = new Realm(x); expect(exposed(r).length).toBeGreaterThan(100); expect(performance.now() - t).toBeLessThan(6000)
  }, 30000)
})
