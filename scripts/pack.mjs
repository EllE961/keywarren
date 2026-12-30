// Makes the two files of a release: the app as a folder of web pages, and the command line tool. Run through `pnpm pack:release`.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'

const root = resolve(import.meta.dirname, '..'), out = join(root, 'target/release-files'), { version, dependencies } = JSON.parse(readFileSync(join(root, 'package.json')))
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true })

/** The licence of every package that ends up in the files, with what those packages need themselves. */
const seen = new Map()
const visit = (name, from) => {
  let dir = from
  while (!existsSync(join(dir, 'node_modules', name, 'package.json'))) { const up = resolve(dir, '..'); if (up === dir) return; dir = up }
  const at = realpathSync(join(dir, 'node_modules', name)), p = JSON.parse(readFileSync(join(at, 'package.json')))
  if (seen.has(`${p.name} ${p.version}`)) return
  const file = readdirSync(at).find(f => /^(licen[sc]e|ofl)/i.test(f))
  seen.set(`${p.name} ${p.version}`, `${p.license}\n\n${file ? readFileSync(join(at, file), 'utf8').trim() : 'See the package on npmjs.com.'}`)
  for (const d of Object.keys(p.dependencies ?? {})) visit(d, at)
}
for (const d of Object.keys(dependencies)) visit(d, root)
const licences = [...seen].sort().map(([n, t]) => `## ${n}\n\n${t}`).join('\n\n')

for (const [name, from, readme] of [
  ['keywarren-web', 'dist', 'Keywarren, the app.\n\nBrowsers do not run it from a double click. Serve this folder with any web server, for example:\n\n    npx serve .\n    python -m http.server 8000\n\nThen open the address it prints. Nothing you draw or open is sent anywhere.\n'],
  ['keywarren-cli', 'dist-cli', 'Keywarren in a terminal, and for AI agents. Needs Node 22 or newer and nothing else.\n\n    node keywarren.js guide\n    node keywarren.js path examples/halden-freight.yaml\n    node keywarren.js mcp\n\nAgents: read AGENTS.md first.\n'],
]) {
  const dir = join(out, name)
  cpSync(join(root, from), dir, { recursive: true })
  if (name === 'keywarren-cli') { cpSync(join(root, 'examples'), join(dir, 'examples'), { recursive: true }); cpSync(join(root, 'AGENTS.md'), join(dir, 'AGENTS.md')); writeFileSync(join(dir, 'package.json'), '{ "type": "module" }\n') }
  cpSync(join(root, 'LICENSE'), join(dir, 'LICENSE')); writeFileSync(join(dir, 'README.txt'), readme); writeFileSync(join(dir, 'THIRD-PARTY-LICENSES.md'), `# Licences of the packages inside\n\n${licences}\n`)
  // bsdtar on Windows and macOS writes zip files, on Linux zip does.
  if (process.platform === 'linux') execFileSync('zip', ['-qr', `../${name}-${version}.zip`, '.'], { cwd: dir })
  else execFileSync(process.platform === 'win32' ? 'C:/Windows/System32/tar.exe' : 'tar', ['-a', '-cf', `../${name}-${version}.zip`, ...readdirSync(dir)], { cwd: dir })
}
console.log(`${seen.size} packages. ${readdirSync(out).filter(f => f.endsWith('.zip')).join(', ')}`)
