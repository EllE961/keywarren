/** Where everything stands. Around the hill by department, up the hill by the number of steps that are left. */
import { DOMAIN, OWNERS } from '../core/design.ts'
import type { Realm, Thing } from '../core/engine.ts'

export const TOP = 3.4, STEP = 3.1, RISE = 1.05
/** How many terraces the hill has. A company gets as many as somebody needs steps, and keeps them while it is repaired. */
export let RINGS = 7, WALL = 0, PLAIN = 0
export function terraces(n: number) { RINGS = Math.min(7, Math.max(3, n)); WALL = TOP + RINGS * STEP + 1.6; PLAIN = WALL + 2.2 }
terraces(7)
export const heightOf = (ring: number) => (RINGS + 1 - ring) * RISE
/** More pieces than this cannot be told apart. The nearest to the top are drawn. */
export const MOST = 480
export interface Spot { x: number; y: number; z: number; ring: number; angle: number }
export interface Sector { unit: string; name: string; angle: number; from: number; to: number }
export interface Layout { spots: Map<string, Spot>; sectors: Sector[]; edge: number }

/** Things that matter to nobody here stay away. */
export function shown(r: Realm): Thing[] { return [...r.things.values()].filter(t => t.id !== DOMAIN && (t.kind === 'unit' || t.kind === 'adminTemplate' || t.built ? (r.into.get(t.id) ?? []).some(e => e.step !== 'Contains' && !(t.kind === 'group' && e.step === 'MemberOf' && t.id === 'domain-users')) || (t.id === 'domain-users' && (r.out.get(t.id) ?? []).length > 0) : true)) }

export function layout(r: Realm): Layout {
  const every = shown(r), far = r.distances(), all = every.length <= MOST ? every : every.map((t, i) => [t, (far.get(t.id) ?? 90) + (t.kind === 'computer' ? .5 : 0) + i / 1e6] as const).sort((a, b) => a[1] - b[1]).slice(0, MOST).map(x => x[0]), top = (t: Thing) => t.unit?.split('/')[0] ?? (t.kind === 'policy' || t.kind === 'template' ? 'Rules' : 'Domain')
  const units = new Map<string, Thing[]>()
  for (const u of r.d.units) if (!u.path.includes('/')) units.set(u.path, [])
  for (const t of all) { const u = t.kind === 'unit' ? t.id.split('/')[0]! : top(t); units.set(u, [...(units.get(u) ?? []), t]) }
  for (const [u, l] of units) if (!l.length) units.delete(u)
  const total = [...units.values()].reduce((n, l) => n + l.length + 2.5, 0), sectors: Sector[] = [], home = new Map<string, number>(); let a = -Math.PI / 2
  for (const [unit, list] of units) {
    const wide = (list.length + 2.5) / total * Math.PI * 2, from = a + .03, to = a + wide - .03
    sectors.push({ unit, name: unit, angle: a + wide / 2, from, to })
    list.forEach((t, i) => home.set(t.id, from + (to - from) * (i + .5) / list.length)); a += wide
  }
  const rings = new Map<number, Thing[]>(), spots = new Map<string, Spot>()
  for (const t of all) { const f = far.get(t.id), ring = f === undefined ? RINGS + 1 : OWNERS.some(g => r.token.get(t.id)?.has(g)) ? 0 : Math.min(RINGS, Math.max(1, f)); rings.set(ring, [...(rings.get(ring) ?? []), t]) }
  let edge = PLAIN
  for (const [ring, list] of rings) {
    list.sort((a, b) => home.get(a.id)! - home.get(b.id)!)
    const need = 1.5, base = ring > RINGS ? PLAIN + .9 : ring === 0 ? TOP - .9 : TOP + (ring - .5) * STEP
    const rows = Math.max(1, Math.ceil(list.length * need / (Math.PI * 2 * base * .92))), gap = ring > RINGS ? 1.75 : Math.min(1.45, 2.2 / Math.max(1, rows - 1))
    for (let row = 0; row < rows; row++) {
      const mine = list.filter((_, i) => i % rows === row), radius = base + (row - (ring > RINGS ? 0 : (rows - 1) / 2)) * gap, min = Math.min(need / radius, Math.PI * 1.98 / Math.max(1, mine.length)), at = mine.map(t => home.get(t.id)!)
      for (let k = 0; k < 160; k++) for (let i = 0; i < at.length && at.length > 1; i++) { const j = (i + 1) % at.length, d = (at[j]! + (j === 0 ? Math.PI * 2 : 0)) - at[i]!; if (d < min) { const m = (min - d) / 2; at[i]! -= m; at[j]! += m } }
      mine.forEach((t, i) => spots.set(t.id, { x: Math.cos(at[i]!) * radius, z: Math.sin(at[i]!) * radius, y: ring > RINGS ? 0 : heightOf(ring), ring, angle: at[i]! }))
      edge = Math.max(edge, radius)
    }
  }
  spots.set(DOMAIN, { x: 0, y: heightOf(0), z: 0, ring: 0, angle: 0 })
  return { spots, sectors, edge: edge + 2.6 }
}
