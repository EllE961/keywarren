// Uses the built app in real Chrome the way a person would, and stops at the first thing that is not right. Needs `pnpm build`.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { openApp, root } from './chrome.mjs'

const out = join(root, 'target/screen'), { js, send, size, picture, errors, quit, ready } = await openApp(out)
setTimeout(() => { console.error('Took longer than four minutes.'); quit(1) }, 240000)
const text = `document.querySelector('.app').innerText`, S = 'keywarren.state', calm = `await wait(()=>!${S}.thinking)`
const is = async (what, name) => { if (!await js(`return !!(${what})`)) throw new Error(`Not right: ${name}`); console.log(`  ${name}`) }
try {
  await js(calm); await is(`/33 of 46/.test(${text}) && /in 6 steps/.test(${text})`, `opens in ${ready} ms with the freight company`)
  await is(`scene.r.info.render.triangles > 10000`, 'draws the hill')
  await js(`document.querySelectorAll('.way li > button')[1].click(); await wait(()=>document.querySelector('.way .more'))`); await is(`/4624/.test(${text})`, 'explains a step')
  await js(`b('Repair').click(); await wait(()=>document.querySelector('.fixes .do')); b('Do all').click(); ${calm}`); await is(`${S}.exposed.length===0 && /0 of 46/.test(${text})`, 'repairs everything')
  await js(`document.querySelector('[title^=Undo]').click(); ${calm}`); await is(`${S}.exposed.length===36`, 'takes it back')
  await js(`b('Repair').click(); keywarren.set({seed:0,speed:3}); b('Play a week').click(); await wait(()=>!${S}.playing,60000)`); await is(`/The company is lost/.test(${text})`, 'plays a week to its end')
  await js(`document.querySelector('[title^=Leave]').click(); b('Add').click(); await wait(()=>document.querySelector('.give input')); const i=document.querySelector('.give input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'Dana'); i.dispatchEvent(new Event('input',{bubbles:true})); await wait(()=>!b('Add',document.querySelector('.side form')).disabled); b('Add',document.querySelector('.side form')).click(); ${calm}`); await is(`${S}.d.people.some(p=>p.id==='dana') && /Dana/.test(document.querySelector('.side h2').textContent)`, 'adds a person')
  const dir = join(root, 'target/collected'); mkdirSync(dir, { recursive: true }); execFileSync(process.execPath, ['--no-warnings', '--experimental-transform-types', join(root, 'scripts/collector.ts'), join(root, 'examples/halden-freight.yaml'), dir])
  await js(`localStorage.clear(); b('File').click(); await wait(()=>document.querySelector('input[type=file]'))`)
  const doc = (await send('DOM.getDocument')).result.root.nodeId, { nodeId } = (await send('DOM.querySelector', { nodeId: doc, selector: 'input[type=file]' })).result
  await send('DOM.setFileInputFiles', { nodeId, files: readdirSync(dir).filter(f => f.endsWith('.json')).map(f => join(dir, f)) }); await js(`await wait(()=>${S}.real); ${calm}`)
  await is(`${S}.exposed.length===36`, 'reads files of the collector'); await is(`localStorage.length===0`, 'keeps nothing of them in the browser')
  await size(390, 844, true); await js(`keywarren.act.open('halden-freight'); ${calm}; await new Promise(r=>setTimeout(r,400))`); await is(`document.documentElement.scrollWidth<=390 && [...document.querySelectorAll('nav button, .foot, .ask')].every(e=>{const r=e.getBoundingClientRect(); return r.right<=390})`, 'fits on a phone')
  await picture('phone'); if (errors.length) throw new Error(errors.join('\n')); console.log('All right.'); quit(0)
} catch (e) { await picture('wrong'); console.error(e.message, errors.join('\n')); quit(1) }
