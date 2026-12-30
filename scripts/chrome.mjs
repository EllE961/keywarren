// Opens the built app from `dist` in real headless Chrome. Set CHROME if Chrome is in an unusual place.
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'

export const root = resolve(import.meta.dirname, '..')
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' }
const PLACES = ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']

export async function openApp(out, width = 1440, height = 900) {
  mkdirSync(out, { recursive: true })
  const server = createServer((q, r) => {
    const p = join(root, 'dist', q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0])
    try { const b = readFileSync(p); r.setHeader('content-type', TYPES[extname(p)] ?? 'application/octet-stream').end(b) } catch { r.writeHead(404).end() }
  })
  await new Promise(ok => server.listen(0, '127.0.0.1', ok))
  const path = process.env.CHROME ?? PLACES.find(existsSync)
  if (!path) throw new Error('Chrome was not found. Set CHROME to its path.')
  const chrome = spawn(path, ['--headless=new', ...(process.env.CI ? ['--disable-gpu', '--enable-unsafe-swiftshader'] : ['--enable-gpu', '--ignore-gpu-blocklist']), '--remote-debugging-port=0', `--window-size=${width},${height}`, '--hide-scrollbars', `--user-data-dir=${join(out, 'profile')}`, ...(process.env.CI ? ['--no-sandbox'] : []), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] })
  const quit = code => { chrome.kill(); server.close(); process.exit(code) }
  const port = await new Promise(ok => { let s = ''; chrome.stderr.on('data', d => { s += d; const m = /ws:\/\/127\.0\.0\.1:(\d+)/.exec(s); if (m) ok(m[1]) }) })
  const tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page')
  const ws = new WebSocket(tab.webSocketDebuggerUrl), waiting = new Map(), errors = [], hear = new Map()
  await new Promise(ok => { ws.onopen = ok })
  let id = 0
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) waiting.get(d.id)(d); else hear.get(d.method)?.(d.params) }
  hear.set('Runtime.exceptionThrown', p => errors.push(p.exceptionDetails.exception?.description ?? p.exceptionDetails.text))
  hear.set('Runtime.consoleAPICalled', p => { if (p.type === 'error') errors.push(p.args.map(a => a.value).join(' ')) })
  const send = (method, params = {}) => new Promise(ok => { waiting.set(++id, ok); ws.send(JSON.stringify({ id, method, params })) })
  const js = async text => { const r = await send('Runtime.evaluate', { expression: `(async()=>{${text}})()`, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception.description); return r.result.result.value }
  const picture = async name => writeFileSync(join(out, `${name}.png`), Buffer.from((await send('Page.captureScreenshot')).result.data, 'base64'))
  const size = (width, height, mobile = false) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile })
  await send('Runtime.enable'); await send('Page.enable'); await size(width, height)
  const t0 = Date.now()
  await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/?film#check` })
  await js(`const t=Date.now(); while(!window.scene){ if(Date.now()-t>30000) throw new Error('The app did not open.'); await new Promise(r=>setTimeout(r,20)) }`).catch(e => { console.error(e.message); quit(1) })
  const ready = Date.now() - t0
  await js(`window.b=(t,at=document)=>{const x=[...at.querySelectorAll('button')].find(x=>(x.getAttribute('aria-label')??x.textContent).trim().startsWith(t)); if(!x) throw new Error('No button '+t); return x}
    window.wait=async(f,ms=15000)=>{ms*=${process.env.CI ? 4 : 1}; const t=performance.now(); while(!f()){ if(performance.now()-t>ms) throw new Error('Waited too long for '+f); await new Promise(r=>setTimeout(r,20))} return Math.round(performance.now()-t)}
    window.side=()=>document.querySelector('aside')?.innerText ?? ''; window.pick=(l,v)=>{const s=[...document.querySelectorAll('select')].find(s=>s.getAttribute('aria-label')===l); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(s,v); s.dispatchEvent(new Event('change',{bubbles:true}))}`)
  return { send, js, picture, size, hear, errors, quit, ready }
}
