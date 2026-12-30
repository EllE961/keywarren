#!/usr/bin/env node
import { readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { isAbsolute, relative, resolve } from 'node:path'
import { call, COMMANDS, INPUTS, type Context } from '../core/commands.ts'
import { Mistake } from '../core/design.ts'
import { EXAMPLES } from './examples.ts'

const KNOWN = /\.(ya?ml|json|zip)$/i, mistake = (e: unknown) => (e as Error).message
/** Agents may read files inside the folder they were started in, and nothing else. */
export function inside(root: string, path: string): Buffer {
  const full = resolve(root, path); if (!KNOWN.test(full)) throw new Mistake('file', 'must end in .yaml, .yml, .json or .zip.')
  let real: string; try { real = realpathSync(full) } catch { throw new Mistake('file', `there is no file at ${path}.`) }
  const r = relative(realpathSync(root), real); if (r.startsWith('..') || isAbsolute(r)) throw new Mistake('file', 'only files inside the working folder can be opened.')
  if (!KNOWN.test(real)) throw new Mistake('file', 'must end in .yaml, .yml, .json or .zip.')
  return readFileSync(real)
}
const context = (get: (p: string) => Buffer): Context => ({ text: p => get(p).toString('utf8'), bytes: p => new Uint8Array(get(p)), examples: EXAMPLES })

async function mcp() {
  const { Server } = await import('@modelcontextprotocol/sdk/server/index.js'), { StdioServerTransport } = await import('@modelcontextprotocol/sdk/server/stdio.js'), { CallToolRequestSchema, ListToolsRequestSchema } = await import('@modelcontextprotocol/sdk/types.js')
  const server = new Server({ name: 'keywarren', version: '0.1.0' }, { capabilities: { tools: {} }, instructions: 'Works out who can take over an Active Directory that is described in a YAML file, and which repairs prevent it. It is a model: it contacts no network. Start with guide, then take the closest example and change it. Check the file after every edit.' })
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: COMMANDS.map(c => ({ name: c.name, description: c.does, annotations: { readOnlyHint: true, openWorldHint: false },
    inputSchema: { type: 'object' as const, properties: Object.fromEntries([...c.needs, ...c.takes].map(k => { const i = INPUTS[k]!; return [k, { type: i.type, description: i.help, ...(i.of ? { items: { type: i.of } } : {}) }] })), required: c.needs, additionalProperties: false } })) }))
  server.setRequestHandler(CallToolRequestSchema, async r => {
    try { const { data, text } = await call(context(p => inside(process.cwd(), p)), r.params.name, r.params.arguments ?? {}); return { content: [{ type: 'text' as const, text: typeof data === 'string' ? data : `${text}\n\n${JSON.stringify(data)}` }] } }
    catch (e) { return { isError: true, content: [{ type: 'text' as const, text: mistake(e) }] } }
  })
  await server.connect(new StdioServerTransport())
}
const PLACES: Record<string, string[]> = { example: ['name'], path: ['from', 'to'], reach: ['from'] }
const HELP = `keywarren <command> <file> [more] [options]

${COMMANDS.map(c => `  ${[c.name, ...c.needs.map(n => `<${n}>`), ...(PLACES[c.name] ?? []).map(n => `[${n}]`)].join(' ').padEnd(30)}${c.does}`).join('\n')}
  ${'mcp'.padEnd(30)}Serves these commands to an AI agent over standard input and output.

  --from ID      ${INPUTS.from!.help}
  --seed N       ${INPUTS.seed!.help}
  --watch A,B    ${INPUTS.watch!.help} "none" watches nothing.
  --answer N     ${INPUTS.answer!.help}
  --save FILE    With plan or import: writes the new directory there. Never replaces a file.
  --json         Prints everything as JSON.

Ends with 0 when all is well, 2 when somebody has a way or needed work stopped, 1 when there is a mistake.`

export async function main(args: string[], print: (t: string) => void = console.log, complain: (t: string) => void = console.error): Promise<number> {
  const [name, ...rest] = args
  if (!name || name === 'help' || name === '--help') { print(HELP); return 0 }
  const input: Record<string, unknown> = {}, places = [...COMMANDS.find(c => c.name === name)?.needs ?? [], ...PLACES[name] ?? []]; let json = false, save: string | undefined
  try {
    for (let i = 0; i < rest.length; i++) {
      const a = rest[i]!, next = () => { const v = rest[++i]; if (v === undefined) throw new Mistake(a, 'something must follow this.'); return v }
      if (a === '--json') json = true; else if (a === '--save') save = next()
      else if (a === '--from') input.from = next(); else if (a === '--seed' || a === '--answer') input[a.slice(2)] = Number(next())
      else if (a === '--watch') { const v = next(); input.watch = v === 'none' ? [] : v.split(',').map(x => x.trim()) }
      else if (a.startsWith('--')) throw new Mistake(a, 'is not known.')
      else if (places[0] === 'files') ((input.files ??= []) as string[]).push(a)
      else if (places.length) input[places.shift()!] = a
      else throw new Mistake(a, 'is one word too many.')
    }
    if (save !== undefined && name !== 'plan' && name !== 'import') throw new Mistake('--save', 'belongs to plan and import.')
    const { data, text, bad } = await call(context(p => { try { return readFileSync(p) } catch { throw new Mistake('file', `there is no file at ${p}.`) } }), name, input)
    if (save !== undefined) { const f = (data as { file?: string }).file; if (!f) throw new Mistake('--save', 'there is nothing to save.'); try { writeFileSync(save, f, { flag: 'wx' }) } catch { throw new Mistake('--save', `${save} cannot be written, or is already there.`) } }
    print(json ? JSON.stringify(data, null, 2) : save !== undefined && name === 'import' ? text.split('\n').filter(l => l.startsWith('# ')).map(l => l.slice(2)).concat(`Saved as ${save}.`).join('\n') : text)
    return bad ? 2 : 0
  } catch (e) { complain(json ? JSON.stringify({ mistake: mistake(e) }) : mistake(e)); return 1 }
}
if (process.env.VITEST === undefined) { if (process.argv[2] === 'mcp') void mcp(); else void main(process.argv.slice(2)).then(n => { process.exitCode = n }) }
