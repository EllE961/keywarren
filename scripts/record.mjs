// Records the pictures in the README: the real app, played with real mouse input. Needs `pnpm build` and ffmpeg.
// `pnpm record` makes all of them, `pnpm record repair` makes one.
import { execFileSync, spawn } from 'node:child_process'
import { mkdirSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { openApp, root } from './chrome.mjs'
import { film } from './film.mjs'

const W = 1200, H = 780, BAR = 56
const button = (t, where = 'document') => `[...${where}.querySelectorAll('button')].find(b=>b.textContent.trim().startsWith(${JSON.stringify(t)}))`
const nav = t => button(t, "document.querySelector('nav')"), line = n => `document.querySelectorAll('.way li > button')[${n}]`, fix = `document.querySelector('.fixes .do')`
/** A piece on the hill. */
const piece = id => `({getBoundingClientRect:()=>{const p=scene.pixel(${JSON.stringify(id)}); return {x:p[0],y:p[1],width:0,height:0}}})`
const start = (id, more = '') => v => v.js(`keywarren.act.open(${JSON.stringify(id)}); await wait(()=>!keywarren.state.thinking&&!scene.fly&&scene.busy<=0); ${more}`)
const calm = `!keywarren.state.thinking&&!scene.fly&&scene.busy<=0`, over = `!keywarren.state.playing`
/** One example: what it looks like, why, and what closes it. */
const story = (id, first, why, step, end) => ({ before: start(id), async play(v) {
  await v.say(first); await v.rest(1300); await v.click(line(step)); await v.say(why); await v.rest(2600)
  await v.click(`document.querySelector('.way .do')`); await v.until(calm); await v.say(end); await v.rest(2200)
} })

const FILMS = {
  'week': { before: start('halden-freight', 'keywarren.set({seed:0,speed:1.5})'), async play(v) {
    await v.say('Bilal packs boxes. Somebody has stolen the password.'); await v.rest(900); await v.click(button('Play a week')); await v.say('The company goes on with its day. So does the intruder.')
    await v.until(`keywarren.state.week.events.some(e=>e.what==='alarm'&&e.at<=keywarren.state.at)`); await v.say('An alarm. Somebody will look at it within the hour.')
    await v.until(over); await v.say('Too late. The company is lost.'); await v.rest(2600)
  } },
  'repair': { before: start('halden-freight'), async play(v) {
    await v.say('33 of 46 people could take over this company.'); await v.rest(700); await v.click(nav('Repair')); await v.say('Every repair was tried. Three are enough.'); await v.rest(1300)
    for (const t of ['One forgotten sign-in is closed.', 'One certificate needs approval.', 'One old right is taken away.']) { await v.click(fix); await v.say(t); await v.until(calm); await v.rest(500) }
    await v.click(nav('Repair')); await v.say('Everybody stands outside the wall, and can still do their work.'); await v.rest(2600)
  } },
  'watch': { before: start('halden-freight'), async play(v) {
    await v.click(nav('Repair')); await v.click(button('Watch them')); await v.say('Or leave the way open, and watch it.'); await v.rest(1300)
    await v.click(`[...document.querySelectorAll('.watch label')].find(l=>l.textContent.startsWith('Administrator')).firstChild`); await v.until(calm, true); await v.say('One more thing to watch changes most weeks.'); await v.rest(2200)
    await v.js(`pick2('.answer-in select','1440')`); await v.until(calm, true); await v.say('But not when it takes a day until somebody looks.'); await v.rest(2600)
  } },
  'in-time': { before: start('halden-freight', 'keywarren.set({seed:0,speed:1.5})'), async play(v) {
    await v.say('The same week again.'); await v.click(button('Play a week')); await v.until(`keywarren.state.week.events.some(e=>e.what==='takes'&&e.id==='hr-team'&&e.at<=keywarren.state.at)`)
    await v.click(`document.querySelector('.round')`); await v.say('Stop. This time somebody acts now.'); await v.click(nav('Repair')); await v.rest(900); await v.click(fix); await v.rest(700); await v.click(nav('Repair'))
    await v.click(`document.querySelector('.round')`); await v.until(over); await v.say('The same intruder, the same hour. It ends differently.'); await v.rest(2600)
  } },
  'forgotten-sign-in': story('forgotten-sign-in', 'No right is wrong here. And yet, two steps.', 'An administrator forgot to sign out of an ordinary server.', 1, 'Signed out. The way is gone.'),
  'groups-in-groups': story('groups-in-groups', 'Interns may use the printers. Nothing else, everybody thought.', 'But a group is in a group, which is in a group.', 0, 'The last group no longer runs that server.'),
  'web-certificate': story('web-certificate', 'The web team may ask for certificates.', 'And write any name on them. Also the name of the administrator.', 0, 'Now a person has to approve each one.'),
  'admin-template': story('admin-template', 'Nils was removed from every administrator, one by one.', 'An hour later the right was back. It stands in the hidden template.', 0, 'Taken out of the template, it stays away.'),
  'build': { before: start('small-office', 'const d=keywarren.state.plan.after.at(-1); keywarren.act.change(d); await wait(()=>!keywarren.state.thinking&&scene.busy<=0)'), async play(v) {
    await v.say('A small office where nobody can climb the hill.'); await v.rest(600); await v.click(nav('Add')); await v.type('Dana'); await v.click(`document.querySelector('.side .wide')`); await v.until(calm); await v.say('Dana is new, and stands outside.'); await v.rest(700)
    await v.click(piece('priya')); await v.until(calm); await v.click(piece('domain')); await v.rest(500); await v.click(button('Give somebody')); await v.js(`pick2('.give select','dana')`); await v.rest(500); await v.click(button('Give it'))
    await v.until(calm); await v.say('One right too many, and Dana walks straight to the top.'); await v.rest(2600)
  } },
  'consoles': { before: v => v.js(`keywarren.act.exercise('delegate'); await wait(()=>!keywarren.state.thinking&&!scene.fly); await new Promise(r=>setTimeout(r,1500))`), async play(v) {
    const top = "[...document.querySelectorAll('.dialog')].at(-1)", menu = t => button(t, "document.querySelector('.cmenu')"), node = `document.querySelector('[data-node=HR]')`
    await v.say('The help desk needs one right in HR. It has all of them.'); await v.rest(900); await v.right(node); await v.click(menu('Delegate Control')); await v.click(button('Add...', top)); await v.type('Help desk'); await v.click(button('Check Names', top)); await v.click(button('OK', top)); await v.click(button('Next', top))
    await v.say('First the right that the work needs.'); await v.click(`${top}.querySelectorAll('[type=checkbox]')[1]`); await v.click(button('Next', top)); await v.rest(700); await v.click(button('Finish', top))
    await v.say('Then the old one goes.'); await v.click(button('View')); await v.click(menu('Advanced Features')); await v.right(node); await v.click(menu('Properties')); await v.click(button('Security', top)); await v.click(`[...document.querySelectorAll('.whol button')].find(x=>x.textContent.startsWith('Help'))`); await v.rest(600); await v.click(button('Advanced', `${top}.querySelector('.adv')`))
    await v.click(`[...${top}.querySelectorAll('tbody tr')].find(x=>/Help/.test(x.textContent)&&/Full/.test(x.textContent))`); await v.rest(400); await v.click(button('Remove', top)); await v.click(button('OK', top)); await v.click(button('OK', top)); await v.say('Solved. And this is the command for it.'); await v.click(button('PowerShell history')); await v.rest(2400)
  } },
  'detective': { before: v => v.js(`keywarren.act.exercise('detective'); await wait(()=>!keywarren.state.thinking&&!scene.fly); await new Promise(r=>setTimeout(r,1500))`), async play(v) {
    const row = t => `[...document.querySelectorAll('.events tbody tr')].find(x=>${t}.test(x.textContent))`
    await v.say('The company fell on Tuesday. Which account came first?'); await v.rest(900); await v.click(row('/Hana/')); await v.rest(900); await v.say('Felix put somebody into a group. Is that usual?'); await v.click(row('/4728/')); await v.rest(1300)
    await v.js(`pick2('.filter select','4672')`); await v.say('And who became administrator of the Scan station?'); await v.click(row('/Bilal/')); await v.rest(1500); await v.js(`pick2('.coach select','bilal')`); await v.rest(500); await v.click(button('Check', "document.querySelector('.coach')")); await v.say('Bilal packs boxes. That is where it began.'); await v.rest(2400)
  } },
  'real': { before: async v => { await start('small-office')(v); const dir = join(root, 'target/collected'); mkdirSync(dir, { recursive: true }); execFileSync(process.execPath, ['--no-warnings', '--experimental-transform-types', join(root, 'scripts/collector.ts'), join(root, 'examples/halden-freight.yaml'), dir]); v.files = readdirSync(dir).map(f => join(dir, f)) }, async play(v) {
    await v.say('A real domain? Open what the BloodHound collector wrote.'); await v.click(nav('File')); await v.rest(1300); await v.give('input[type=file]', v.files)
    await v.until('keywarren.state.real'); await v.until(calm); await v.say('It is read in this browser, sent nowhere, and forgotten afterwards.'); await v.rest(1800); await v.click(nav('File')); await v.rest(1600)
  } },
}

const name = process.argv[2]
if (!name) {
  // Two at a time, so that the computer stays usable.
  const todo = Object.keys(FILMS); let bad = 0
  await Promise.all([0, 1].map(async () => { for (let n; (n = todo.shift());) bad += await new Promise(ok => spawn(process.execPath, [import.meta.filename, n], { stdio: 'inherit' }).on('exit', c => ok(c ? 1 : 0))) }))
  process.exit(bad)
}
const out = join(root, 'target/film', name), assets = join(root, 'docs/assets')
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true }); mkdirSync(assets, { recursive: true })
const { send, js, quit, errors } = await openApp(out, W, H)
setTimeout(() => { console.error('Took longer than 200 seconds.'); quit(1) }, 200000)
try {
  await js(`const s=document.createElement('style'); s.textContent='.app{height:calc(100dvh - ${BAR}px)!important} #say{position:fixed;inset:auto 0 0 0;height:${BAR}px;display:grid;place-content:center;font:500 22px var(--sans);color:var(--ink);background:var(--panel);border-top:1px solid var(--hair);z-index:50} #dot{position:fixed;left:0;top:0;z-index:60;pointer-events:none;width:22px;height:22px;filter:drop-shadow(0 1px 2px #000)} #dot.down{scale:.8}'; document.head.append(s);
    const c=document.createElement('div'); c.id='say'; c.innerHTML='<span></span>'; document.body.append(c);
    const d=document.createElement('div'); d.id='dot'; d.innerHTML='<svg viewBox="0 0 22 22"><path d="M3 2l15 9-7 1.5L7.5 19z" fill="#fff" stroke="#111" stroke-width="1.4"/></svg>'; document.body.append(d);
    addEventListener('pointermove',e=>{d.style.transform='translate('+(e.clientX-3)+'px,'+(e.clientY-2)+'px)'},true); addEventListener('pointerdown',()=>d.classList.add('down'),true); addEventListener('pointerup',()=>d.classList.remove('down'),true); await new Promise(r=>setTimeout(r,200))`)
  let at = [W / 2, H / 2], held = false, on = null
  const rest = ms => on.rest(ms)
  const point = (type, [x, y]) => send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !held ? 'none' : 'left', buttons: held ? 1 : 0, clickCount: 1 })
  const middle = what => js(`const e=${what}; if(!e) throw new Error('Not found: '+${JSON.stringify(what)}); e.scrollIntoView?.({block:'nearest'}); const r=e.getBoundingClientRect(); return [r.x+r.width/2,r.y+r.height/2]`)
  const go = async to => {
    const from = at, far = Math.hypot(to[0] - from[0], to[1] - from[1]), n = Math.max(5, Math.min(18, Math.round(far / 40)))
    for (let i = 1; i <= n; i++) { const p = i / n, e = p * p * (3 - 2 * p); await point('mouseMoved', at = [from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e]); await rest(40) }
  }
  const press = async () => { held = true; await point('mousePressed', at); await rest(90) }, release = async () => { held = false; await point('mouseReleased', at) }
  const v = {
    js, rest,
    say: async t => { await js(`document.querySelector('#say span').textContent=${JSON.stringify(t)}`); await rest(Math.min(1500, 500 + t.length * 14)) },
    until: (what, cut) => on.until(what, cut),
    click: async what => { await go(await middle(what)); await go(await middle(what)); await rest(80); await press(); await release(); await rest(120) },
    /** `thumb`: takes a slider by its handle, wherever that is now. */
    drag: async (a, b, thumb) => { await go(thumb ? await js(`const e=${a}, r=e.getBoundingClientRect(), p=(e.value-e.min)/(e.max-e.min); return [r.x+8+p*(r.width-16), r.y+r.height/2]`) : await middle(a)); await press(); await go(await middle(b)); await rest(250); await release(); await rest(150) },
    right: async what => { await go(await middle(what)); await go(await middle(what)); await rest(80); const [x, y] = at; await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'right', buttons: 2, clickCount: 1 }); await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'right', buttons: 0, clickCount: 1 }); await rest(350) },
    /** Puts files into a file field, as the open dialog would. */
    give: async (what, files) => { const doc = (await send('DOM.getDocument')).result.root.nodeId, { nodeId } = (await send('DOM.querySelector', { nodeId: doc, selector: what })).result; await send('DOM.setFileInputFiles', { nodeId, files }) },
    type: async t => { for (const c of t) { await send('Input.insertText', { text: c }); await rest(80) } },
  }
  await js(`window.pick2=(q,v)=>{const s=document.querySelector(q); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(s,v); s.dispatchEvent(new Event('change',{bubbles:true}))}`)
  await FILMS[name].before(v)
  await point('mouseMoved', at)

  on = await film({ send, js }, out)
  await rest(300)
  await FILMS[name].play(v)
  if (errors.length) throw new Error(errors.join('\n'))
  console.log(`${name}: ${on.gif(join(assets, `${name}.gif`), 1000, 200)}`)
  quit(0)
} catch (e) { console.error(name, e.message); quit(1) }
