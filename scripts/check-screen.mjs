// Uses the built app in real Chrome the way a person would, and stops at the first thing that is not right. Needs `pnpm build`.
// `check-screen.mjs hill` and `check-screen.mjs consoles` do one half each. Without a name both run, side by side.
import { execFileSync, spawn } from 'node:child_process'
import { mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { openApp, root } from './chrome.mjs'

const part = process.argv[2]
if (!part) {
  const run = p => new Promise(ok => spawn(process.execPath, [import.meta.filename, p], { stdio: 'inherit' }).on('exit', ok))
  process.exit((await Promise.all(['hill', 'consoles'].map(run))).some(c => c !== 0) ? 1 : 0)
}
const out = join(root, 'target/screen', part), { js, send, size, picture, errors, quit, ready } = await openApp(out)
setTimeout(() => { console.error('Took longer than four minutes.'); quit(1) }, 240000)
const text = `document.querySelector('.app').innerText`, S = 'keywarren.state', calm = `await wait(()=>!${S}.thinking)`
const is = async (what, name) => { if (!await js(`return !!(${what})`)) throw new Error(`Not right: ${name}`); console.log(`  ${name}`) }
try {
  await js(calm); await is(`/33 of 46/.test(${text}) && /in 6 steps/.test(${text})`, `opens in ${ready} ms with the freight company`)
  if (part === 'hill') {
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
  } else {
  // the consoles, used only with what a person can click
  await js(`window.rest=ms=>new Promise(r=>setTimeout(r,ms)); window.right=async e=>{ const r=e.getBoundingClientRect(); e.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:r.x+40,clientY:r.y+8})); await rest(60) }
    window.node=id=>document.querySelector('[data-node="'+id+'"]'); window.row=t=>{ const x=[...document.querySelectorAll('.lv tbody tr')].filter(x=>x.textContent.includes(t)).at(-1); if(!x) throw new Error('No row '+t); return x }; window.top_=()=>[...document.querySelectorAll('.dialog')].at(-1)
    window.pick2=0; window.press=async(t,at=document)=>{ b(t,at).click(); await rest(70) }; window.menu=t=>press(t,document.querySelector('.cmenu')); window.write=async(i,v)=>{ Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,v); i.dispatchEvent(new Event('input',{bubbles:true})); await rest(50) }
    window.find_=async t=>{ await write(top_().querySelector('.dbody input'),t); await press('OK',top_()) }; window.begin=async id=>{ keywarren.act.exercise(id); await rest(150) }; window.solved=()=>!!document.querySelector('.coach .won')`)
  await js(`await press('Admin tools'); await begin('new-user'); await right(node('Sales')); await menu('User'); await write(top_().querySelector('.dbody input'),'Karim'); await press('Next',top_()); for(const i of [...top_().querySelectorAll('[type=password]')]) await write(i,'practice only 1'); await press('Finish',top_()); if(!keywarren.state.shell.at(-1).startsWith('New-ADUser')) throw new Error('No command.'); row('Karim').dispatchEvent(new MouseEvent('dblclick',{bubbles:true})); await rest(80); await press('Member Of'); await press('Add...',top_()); await find_('Sales t'); await press('OK',top_()); await rest(100)`); await is(`solved()`, 'consoles: a new colleague')
  await js(`await begin('delegate'); await right(node('HR')); await menu('Delegate Control'); await press('Add...',top_()); await find_('Help'); await press('Next',top_()); top_().querySelectorAll('[type=checkbox]')[1].click(); await rest(50); await press('Next',top_()); await press('Finish',top_()); await press('View'); await menu('Advanced Features'); await right(node('HR')); await menu('Properties'); await press('Security'); [...document.querySelectorAll('.whol button')].find(x=>x.textContent.startsWith('Help')).click(); await rest(50)`); await picture('security')
  await js(`await press('Advanced',top_())`); await picture('advanced'); await js(`[...top_().querySelectorAll('tbody tr')].find(x=>/Help/.test(x.textContent)&&/Full/.test(x.textContent)).click(); await rest(50); await press('Remove',top_()); await press('OK',top_()); await press('OK',top_()); await rest(100)`); await is(`solved()`, 'consoles: only what the work needs')
  await js(`await begin('signed-in'); await right(row('Hana')); await menu('Sign off'); await press('Yes',top_()); await rest(100)`); await is(`solved()`, 'consoles: a forgotten sign-in')
  await js(`await begin('holder'); node('@system').click(); await rest(60); row('AdminSDHolder').dispatchEvent(new MouseEvent('dblclick',{bubbles:true})); await rest(80); await press('Security'); [...document.querySelectorAll('.whol button')].find(x=>x.textContent.startsWith('Old')).click(); await rest(50); await press('Remove',top_()); await press('OK',top_()); await rest(100)`); await is(`solved()`, 'consoles: the right that comes back')
  await js(`await begin('template'); row('Web').dispatchEvent(new MouseEvent('dblclick',{bubbles:true})); await rest(80); await press('Issuance'); top_().querySelector('[type=checkbox]').click(); await rest(50); await press('Cancel',top_())`); await is(`!solved()`, 'consoles: Cancel changes nothing')
  await js(`await begin('policy'); node('Servers').click(); await rest(60); await right(row('Software')); await menu('Delete'); await press('Yes',top_()); await rest(100)`); await is(`solved()`, 'consoles: a policy that reaches too far')
  await js(`await begin('detective'); pick2=(q,v)=>{const s=document.querySelector(q); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(s,v); s.dispatchEvent(new Event('change',{bubbles:true}))}; pick2('.coach select','felix'); await rest(50); await press('Check'); if(solved()) throw new Error('A wrong answer counted.'); pick2('.coach select','bilal'); await rest(50); await press('Check')`); await is(`solved()`, 'consoles: who let them in'); await picture('events')
  await js(`await press('All exercises'); await press('Start'); await write(document.querySelector('.run'),'dsa.msc'); await press('Active Directory Users',document.querySelector('.startmenu')); await rest(900)`); await picture('exercises')
  await js(`await press('PowerShell history'); keywarren.act.open('halden-freight'); await rest(200); node('Warehouse').click(); await rest(60); const from=document.querySelector('[data-id=bilal]'), to=node('Sales'), data=new DataTransfer(); from.dispatchEvent(new DragEvent('dragstart',{bubbles:true,dataTransfer:data})); to.dispatchEvent(new DragEvent('dragover',{bubbles:true,cancelable:true,dataTransfer:data})); to.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:data})); await rest(80); await press('Yes',top_()); await rest(100)`); await is(`keywarren.state.d.people.find(p=>p.id==='bilal').unit==='Sales'&&document.querySelector('.lines').textContent.includes('Move-ADObject')`, 'consoles: moves by dragging, and writes the command'); await picture('shell')
  await js(`node('Sales').click(); await rest(60); document.querySelector('[data-id=bilal]').dispatchEvent(new MouseEvent('dblclick',{bubbles:true})); await rest(80); await press('Attribute Editor',top_())`); await picture('attributes'); await js(`await press('Cancel',top_()); await press('Server Manager'); await rest(200)`); await is(`!!document.querySelector('.tile.red')`, 'consoles: the server manager shows what is wrong'); await picture('manager'); await js(`await press('Close console'); await rest(100)`); await is(`!document.querySelector('.mmc')`, 'consoles: closes to the desktop'); await picture('desktop')
  await js(`await press('Back to the hill'); await rest(200)`)
  }
  await size(390, 844, true); await js(`keywarren.act.open('halden-freight'); ${calm}; await new Promise(r=>setTimeout(r,400))`); await is(`document.documentElement.scrollWidth<=390 && [...document.querySelectorAll('nav button, .foot, .ask')].every(e=>{const r=e.getBoundingClientRect(); return r.right<=390})`, 'fits on a phone')
  await picture('phone'); if (errors.length) throw new Error(errors.join('\n')); console.log('All right.'); quit(0)
} catch (e) { await picture('wrong'); console.error(e.message, errors.join('\n')); quit(1) }
