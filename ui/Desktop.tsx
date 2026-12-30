/** The desktop of the server: Server Manager, the taskbar, the Start menu, and the commands behind the clicks. */
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { OWNERS } from '../core/design.ts'
import { exposed, sayFix } from '../core/repair.ts'
import type { Tool } from '../core/tasks.ts'
import { List, Menus, Pic, type Item, type Row } from './Windows.tsx'
import { act, useState_ } from './store.ts'

export interface Program { tool: Tool; name: string; short: string; icon: string; run: string; does: string }
/** What each console is for, and the word that starts the real one. */
export const PROGRAMS: Program[] = [
  { tool: 'server', name: 'Server Manager', short: 'Server Manager', icon: 'manager', run: 'servermanager', does: 'The first window on a server. It shows how all servers are, and its Tools menu opens every other console.' },
  { tool: 'users', name: 'Active Directory Users and Computers', short: 'Users and Computers', icon: 'domain', run: 'dsa.msc', does: 'Accounts, groups and folders of the domain, and who may change them. Most of the daily work is done here.' },
  { tool: 'computer', name: 'Computer Management', short: 'Computer Management', icon: 'computer', run: 'compmgmt.msc', does: 'One computer at a time: who is administrator on it, and what runs there.' },
  { tool: 'policy', name: 'Group Policy Management', short: 'Group Policy', icon: 'policy', run: 'gpmc.msc', does: 'Settings that many computers get at once, and the folders each policy is linked to.' },
  { tool: 'templates', name: 'Certificate Templates', short: 'Certificate Templates', icon: 'template', run: 'certtmpl.msc', does: 'Which certificates the company gives out, to whom, and what name may stand on them.' },
  { tool: 'events', name: 'Event Viewer', short: 'Event Viewer', icon: 'log', run: 'eventvwr.msc', does: 'What happened on the computers. The Security log shows who signed in, and who changed what.' },
]
/** The buttons in the corner of a window. */
export const Corner = createContext<{ max: boolean; turn: () => void }>({ max: false, turn: () => {} })
export function TitleBar({ icon, title }: { icon: string; title: string }) {
  const c = useContext(Corner)
  return <div className="mtitle" onDoubleClick={e => { if (!(e.target as HTMLElement).closest('button')) c.turn() }}><Pic n={icon} /><span>{title}</span><button className="wx plain" aria-label="Minimize" onClick={() => act.tool('desktop')}><svg viewBox="0 0 10 10"><path d="M0 5h10" /></svg></button><button className="wx plain" aria-label={c.max ? 'Restore' : 'Maximize'} onClick={c.turn}><svg viewBox="0 0 10 10">{c.max ? <path d="M.5 2.500h7v7h-7zM2.500 2.500v-2h7v7h-2" /> : <path d="M.5.5h9v9h-9z" />}</svg></button><button className="wx" aria-label="Close console" onClick={() => act.tool('desktop')}>✕</button></div>
}

export function Desktop({ children }: { children: ReactNode }) {
  const s = useState_(), [max, setMax] = useState(false), [start, setStart] = useState(false), [shell, setShell] = useState(false), [q, setQ] = useState(''), box = useRef<HTMLDivElement>(null), field = useRef<HTMLInputElement>(null)
  useEffect(() => { if (!start) return; const out = (e: PointerEvent) => { if (!box.current?.contains(e.target as Element)) setStart(false) }; addEventListener('pointerdown', out, true); return () => removeEventListener('pointerdown', out, true) }, [start])
  const open = (t: Tool) => { setStart(false); setQ(''); act.tool(t) }, t = q.trim().toLowerCase(), hits = PROGRAMS.filter(p => !t || p.name.toLowerCase().includes(t) || p.run.startsWith(t))
  const now = new Date(), two = (n: number) => String(n).padStart(2, '0')
  return <section className="desk" aria-label="Server desktop">
    <div className="paper">
      <div className="shortcuts">{PROGRAMS.map(p => <button key={p.tool} onClick={() => open(p.tool)}><Pic n={p.icon} /><span>{p.short}</span></button>)}</div>
      <Corner.Provider value={{ max, turn: () => setMax(!max) }}>{s.tool !== 'desktop' && <div className={`mmc ${max ? 'max' : ''}`} role="region" aria-label={PROGRAMS.find(p => p.tool === s.tool)!.name}>{children}</div>}</Corner.Provider>
    </div>
    {shell && <Shell close={() => setShell(false)} />}
    <div className="taskbar" ref={box}>
      {start && <div className="startmenu" role="dialog" aria-label="Start" onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setStart(false) } }}>
        <b>Windows Administrative Tools</b>{hits.map(p => <button key={p.tool} onClick={() => open(p.tool)}><Pic n={p.icon} /><span>{p.name}<small>{p.run}</small></span></button>)}{!hits.length && <p className="none">No tool has this name.</p>}</div>}
      <button className="tb begin" aria-label="Start" aria-expanded={start} onClick={() => { setStart(!start); setQ('') }}><svg viewBox="0 0 20 20" aria-hidden><circle cx="7" cy="10" r="4.200" /><path d="M11.200 10H18M15 10v3.200M18 10v2.400" /></svg></button>
      <input ref={field} className="run" aria-label="Type the name of a tool" placeholder="Search, or type dsa.msc" value={q} onFocus={() => setStart(true)} onChange={e => { setQ(e.target.value); setStart(true) }} onKeyDown={e => { if (e.key === 'Enter' && hits[0]) { open(hits[0].tool); field.current?.blur() } if (e.key === 'Escape') { setStart(false); field.current?.blur() } }} />
      <div className="pins" role="tablist" aria-label="Tools">{PROGRAMS.map(p => <button key={p.tool} role="tab" className="tb" title={p.name} aria-label={p.short} aria-selected={s.tool === p.tool} onClick={() => act.tool(s.tool === p.tool ? 'desktop' : p.tool)}><Pic n={p.icon} /></button>)}</div>
      <button className="tb ps" aria-pressed={shell} title="The command behind every click" onClick={() => setShell(!shell)}><Pic n="shell" /><span>PowerShell history</span>{s.shell.length > 0 && <i>{s.shell.length}</i>}</button>
      <time><span>{two(now.getHours())}:{two(now.getMinutes())}</span><span>{now.getFullYear()}-{two(now.getMonth() + 1)}-{two(now.getDate())}</span></time>
    </div>
  </section>
}
/** Every change, as the command that would do the same. */
function Shell({ close }: { close: () => void }) {
  const s = useState_(), end = useRef<HTMLDivElement>(null), [done, setDone] = useState(-1)
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [s.shell.length])
  return <div className="shell"><div className="shead"><Pic n="shell" /><span>Windows PowerShell history</span><small>What you click, as a command. Nothing is run.</small>{s.shell.length > 0 && <button onClick={act.clearShell}>Clear</button>}<button aria-label="Close history" onClick={close}>✕</button></div>
    <div className="lines">{s.shell.length ? s.shell.map((l, i) => <div key={i} className={l.startsWith('#') ? 'rem' : ''}><span>{!l.startsWith('#') && <b>PS&gt; </b>}{paint(l)}</span>{!l.startsWith('#') && <button onClick={() => { navigator.clipboard?.writeText(l).then(() => { setDone(i); setTimeout(() => setDone(-1), 1400) }).catch(() => {}) }}>{done === i ? 'Copied' : 'Copy'}</button>}</div>) : <p>Change something in a console, and the command for it appears here.</p>}<div ref={end} /></div></div>
}
const paint = (l: string) => l.split(/("(?:[^"`]|`.)*"|'[^']*'| -[A-Za-z]+| \/[A-Za-z:]+|#.*$)/).map((p, i) => i % 2 ? <i key={i} className={/^["']/.test(p) ? 'str' : p.startsWith('#') ? 'rem' : 'par'}>{p}</i> : i === 0 ? <i key={i} className="cmd">{p}</i> : p)

export function ServerManager({ manage, about }: { manage: (id: string) => void; about: () => void }) {
  const s = useState_(), { d, realm: r } = s, [page, setPage] = useState('Dashboard'), [row, setRow] = useState<string | null>(null), quiet = !!s.task
  const ways = exposed(r).filter(id => !d.people.find(p => p.id === id)?.service).length, servers = d.computers.filter(c => c.role && c.role !== 'workstation'), dcs = d.computers.filter(c => c.role === 'controller'), open = servers.filter(c => c.signedIn?.some(x => OWNERS.some(g => r.token.get(x)?.has(g))) && c.role !== 'controller'), weak = d.templates.filter(t => t.anyName && t.signIn && !t.approval)
  const list: { sev: string; text: string; tool: Tool }[] = quiet ? [] : [
    ...(ways ? [{ sev: 'Error', text: `${ways} people could become administrator of the domain`, tool: 'users' as Tool }] : []), ...open.map(c => ({ sev: 'Warning', text: `An administrator of the domain is signed in on ${c.name}`, tool: 'computer' as Tool })), ...weak.map(t => ({ sev: 'Error', text: `${t.name} gives out certificates in any name, without approval`, tool: 'templates' as Tool })),
    ...d.people.filter(p => p.service && p.password === 'weak').map(p => ({ sev: 'Warning', text: `The service account ${p.name} has a password that can be guessed`, tool: 'users' as Tool }))]
  const tools: Item[] = PROGRAMS.slice(1).map(p => ({ text: p.name, run: () => act.tool(p.tool) })), n = (t: Tool) => list.filter(x => x.tool === t).length
  const table = (l: typeof servers) => <List label="Servers" cols={['Server Name', 'Role', 'Signed in', 'Manageability']} rows={l.map(c => ({ id: c.id, icon: 'server', cells: [c.name, c.role === 'controller' ? 'Domain controller' : 'Member server', c.signedIn?.length ?? 0, 'Online'] }))} chosen={row} choose={setRow} open={manage} menu={id => [{ text: 'Computer Management', bold: true, run: () => manage(id) }]} none="There are no servers." />
  const tile = (name: string, icon: string, count: number, bad: number, tool: Tool) => <button className={`tile ${bad ? 'red' : ''}`} onClick={() => act.tool(tool)}><span><Pic n={icon} /><b>{name}</b><em>{count}</em></span>{[['Manageability', 0], ['Findings', bad]].map(([t, x]) => <span key={t} className={x ? 'hot' : ''}>{x ? <i>{x}</i> : <i className="ok">✓</i>}{t}</span>)}</button>
  const finds = quiet ? <p className="none">Findings are not shown during an exercise.</p> : <List label="Findings" cols={['Severity', 'Title', 'Where']} rows={list.map((x, i): Row => ({ id: String(i), icon: x.sev === 'Error' ? 'bad' : 'warn', cells: [x.sev, x.text, PROGRAMS.find(p => p.tool === x.tool)!.short] }))} chosen={row} choose={setRow} open={i => act.tool(list[Number(i)]!.tool)} none="Nothing was found. Nobody can become administrator of the domain." />
  return <><TitleBar icon="manager" title="Server Manager" />
    <div className="smhead"><h3>Server Manager <span>›</span> {page}</h3><span className="smtools"><Flag n={list.length} go={() => setPage('AD DS')} /><Drop name="Manage" items={[{ text: 'Signed-in users and administrators', run: () => act.tool('computer') }]} /><Drop name="Tools" items={tools} /><Drop name="Help" items={[{ text: 'About this console', run: about }]} /></span></div>
    <div className="smbody"><div className="smnav">{[['Dashboard', 'manager'], ['All Servers', 'server'], ['AD DS', 'domain']].map(([p, i]) => <button key={p} aria-current={page === p} onClick={() => { setPage(p!); setRow(null) }}><Pic n={i!} />{p}</button>)}</div><div className="smpage">
      {page === 'Dashboard' ? <><div className="welcome"><div><h4>{d.name}</h4><p>{d.about}</p></div><ol><li>{d.people.filter(p => !p.service).length} accounts of people, {d.groups.length} groups, {d.computers.length} computers</li><li>Domain {d.domain}, {dcs.length} {dcs.length === 1 ? 'domain controller' : 'domain controllers'}</li><li>Every other console is in the Tools menu, at the top right</li></ol></div>
        <h5>Roles and server groups</h5><div className="tiles">{tile('AD DS', 'domain', dcs.length, n('users'), 'users')}{tile('All Servers', 'server', servers.length, n('computer'), 'computer')}{tile('Group Policy', 'policy', d.policies.length, 0, 'policy')}{tile('AD CS', 'template', d.templates.length, n('templates'), 'templates')}</div></>
        : page === 'All Servers' ? <><h5>Servers</h5><div className="box">{table(servers)}</div><p className="where">Two clicks on a server open Computer Management.</p></>
        : <><h5>Servers</h5><div className="box">{table(dcs)}</div><h5>Findings</h5><div className="box">{finds}</div>{!quiet && s.plan && s.plan.fixes.length > 0 && <p className="where">First repair to think about: {sayFix(d, s.plan.fixes[0]!)}</p>}</>}
    </div></div></>
}
function Flag({ n, go }: { n: number; go: () => void }) { return <button className="flag" title="Notifications" aria-label={`Notifications: ${n}`} onClick={go}><svg viewBox="0 0 16 16"><path d="M3.500 14.500v-13M3.500 2.500c3-1.500 5 1.500 9 0v6c-4 1.500-6-1.500-9 0" /></svg>{n > 0 && <i>{n}</i>}</button> }
export function Drop({ name, items }: { name: string; items: Item[] }) { return <Menus.Consumer>{show => <button className="mb" aria-haspopup="menu" onClick={e => { const r = e.currentTarget.getBoundingClientRect(); show({ x: r.x, y: r.bottom + 1 }, items) }}>{name}</button>}</Menus.Consumer> }
