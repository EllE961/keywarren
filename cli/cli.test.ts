import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { COMMANDS } from '../core/commands.ts'
import { inside, main } from './main.ts'

const run = async (...a: string[]) => { let out = '', bad = ''; const code = await main(a, t => { out += t }, t => { bad += t }); return { code, out, bad } }, E = 'examples/small-office.yaml'
it('ends with a number that says how it went', async () => { expect((await run('check', E)).code).toBe(2); expect(await run('check', 'nowhere.yaml')).toMatchObject({ code: 1, bad: 'file: there is no file at nowhere.yaml.' }); expect((await run('guide')).code).toBe(0) })
it('names every command in its help', async () => { const { out } = await run('help'); for (const c of COMMANDS) expect(out).toContain(`  ${c.name}`) })
it('saves the repaired directory, which is then safe, and never replaces a file', async () => { const f = join(mkdtempSync(join(tmpdir(), 'keywarren-')), 'fixed.yaml'); expect((await run('plan', E, '--save', f)).code).toBe(2); expect((await run('check', f)).code).toBe(0); expect(await run('compare', E, f)).toMatchObject({ code: 0 }); expect((await run('compare', f, E)).code).toBe(2); expect(await run('plan', E, '--save', f)).toMatchObject({ code: 1 }); expect(readFileSync(f, 'utf8')).toMatch(/^name: Small office/) })
it('answers each question about an example', async () => { for (const a of [['path', E], ['path', E, 'noor'], ['reach', E], ['who', E, 'noor'], ['choices', E], ['week', E, '--seed', '3'], ['odds', E, '--watch', 'changed object', '--answer', '5'], ['example', 'old-service']]) { const r = await run(...a); expect(r.bad).toBe(''); expect(r.out.length).toBeGreaterThan(20); expect(r.out).not.toMatch(/undefined|NaN|\[object/) } })
it('says what it does not understand', async () => { expect((await run('path', E, 'nobody')).bad).toContain('there is no nobody'); expect((await run('odds', E, '--watch', 'new membr')).bad).toContain('Did you mean new member?'); expect((await run('week', E, '--seed', 'x')).bad).toContain('must be a number') })
it('lets agents read files in their folder, and nothing else', () => { expect(inside('.', E).toString()).toMatch(/Small office/); expect(() => inside('examples', '../package.json')).toThrow('inside the working folder'); expect(() => inside('.', 'core/engine.ts')).toThrow('must end in') })
