import { parse, stringify } from 'yaml'
import { checkDirectory, Mistake, type Directory } from './design.ts'
export function read(text: string): Directory {
  let raw: unknown
  try { raw = parse(text) } catch (e) { const l = (e as { linePos?: { line: number }[] }).linePos?.[0]?.line; throw new Mistake(l ? `line ${l}` : 'file', (e as Error).message.split('\n')[0]!) }
  return checkDirectory(raw)
}
export function write(d: Directory): string {
  const o: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(d)) if (Array.isArray(v) ? v.length : v !== undefined) o[k] = k === 'units' ? (v as Directory['units']).map(u => Object.keys(u).length === 1 ? u.path : u) : v
  return stringify(o, { lineWidth: 110, flowCollectionPadding: false })
}
