/** The parts every console is made of: windows, menus, lists, icons, and the box that finds a name. */
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { DOMAIN, type Directory, type Kind } from '../core/design.ts'
import { Realm, type Thing } from '../core/engine.ts'
import { scopeOf } from '../core/powershell.ts'

export const TYPE: Record<Kind, string> = { person: 'User', service: 'User', group: 'Security Group - Global', computer: 'Computer', unit: 'Organizational Unit', policy: 'Group Policy Object', template: 'Certificate Template', domain: 'domainDNS', adminTemplate: 'container' }
export const typeOf = (t: Thing) => t.kind === 'group' ? `Security Group - ${scopeOf(t.id)}` : TYPE[t.kind]
export const short = (d: Directory) => d.domain.split('.')[0]!.toUpperCase()

const PIC: Record<string, ReactNode> = {
  person: <><circle cx="8" cy="5" r="2.800" fill="#D9A27A" /><path d="M2.500 14.500c0-4 2.400-5.700 5.500-5.700s5.500 1.700 5.500 5.700z" fill="#3A7BBF" /></>,
  service: <><circle cx="8" cy="5" r="2.800" fill="#D9A27A" /><path d="M2.500 14.500c0-4 2.400-5.700 5.500-5.700s5.500 1.700 5.500 5.700z" fill="#7A6A9E" /><circle cx="12.500" cy="12" r="2.600" fill="#F2C14B" stroke="#6E5510" strokeWidth=".8" /></>,
  group: <><circle cx="5.500" cy="5.500" r="2.300" fill="#D9A27A" /><path d="M1 13.500c0-3.300 1.900-4.700 4.500-4.700S10 10.200 10 13.500z" fill="#3A7BBF" /><circle cx="11" cy="4.800" r="2.100" fill="#C98F66" /><path d="M10.200 8.200c3-.5 5 .9 5 4.600h-4c-.1-1.900-.4-3.400-1-4.600z" fill="#2E9E78" /></>,
  computer: <><rect x="1.500" y="2.500" width="13" height="8.500" rx="1" fill="#5C6B78" /><rect x="2.700" y="3.700" width="10.600" height="6.100" fill="#A9D3EE" /><path d="M6 11h4l.8 2.500H5.200z" fill="#8A97A1" /></>,
  unit: <><path d="M1.500 4h5l1.300 1.600h6.700v8h-13z" fill="#EBC25E" stroke="#B48A24" strokeWidth=".7" /><rect x="7" y="8" width="6" height="4.300" fill="#fff" stroke="#8B7A45" strokeWidth=".7" /></>,
  container: <path d="M1.500 4h5l1.300 1.600h6.700v8h-13z" fill="#EBC25E" stroke="#B48A24" strokeWidth=".7" />,
  domain: <><rect x="5.500" y="1.500" width="5" height="4.200" fill="#5C6B78" /><rect x="1" y="10" width="5" height="4.200" fill="#5C6B78" /><rect x="10" y="10" width="5" height="4.200" fill="#5C6B78" /><path d="M8 5.700V8M3.500 10V8h9v2" stroke="#5C6B78" fill="none" /></>,
  policy: <><path d="M3 1.500h8l2 2v11H3z" fill="#F8F4E6" stroke="#8B7A45" strokeWidth=".8" /><path d="M5 5h6M5 7.500h6M5 10h4" stroke="#8B7A45" strokeWidth=".9" /></>,
  template: <><rect x="1.500" y="2.500" width="13" height="8.500" fill="#F8F4E6" stroke="#8B7A45" strokeWidth=".8" /><path d="M3.500 5h7M3.500 7.200h5" stroke="#8B7A45" strokeWidth=".9" /><circle cx="11.500" cy="10.500" r="2.300" fill="#C0533F" /></>,
  adminTemplate: <><path d="M1.500 4h5l1.300 1.600h6.700v8h-13z" fill="#D8D4C8" stroke="#8B867A" strokeWidth=".7" /><path d="M8 7l2.500 1v1.500c0 1.500-1 2.500-2.500 3-1.500-.5-2.500-1.500-2.500-3V8z" fill="#7A6A9E" /></>,
  log: <><rect x="2" y="1.500" width="12" height="13" fill="#fff" stroke="#5C6B78" strokeWidth=".9" /><path d="M4.500 5h7M4.500 8h7M4.500 11h5" stroke="#3A7BBF" /></>,
  find: <><circle cx="6.500" cy="6.500" r="4" fill="none" stroke="#44525C" strokeWidth="1.500" /><path d="M9.700 9.700L14 14" stroke="#44525C" strokeWidth="2" /></>,
  up: <><path d="M1.500 4h5l1.300 1.600h6.700v8h-13z" fill="#EBC25E" stroke="#B48A24" strokeWidth=".7" /><path d="M8 12V8M6 9.500L8 7.500l2 2" stroke="#1D6B52" strokeWidth="1.400" fill="none" /></>,
  props: <><rect x="2.500" y="1.500" width="11" height="13" fill="#fff" stroke="#5C6B78" strokeWidth=".9" /><path d="M4.500 5l1 1 1.500-2M4.500 10l1 1 1.500-2M8.500 5.500h3M8.500 10.500h3" stroke="#1D6B52" fill="none" /></>,
  server: <><rect x="4" y="1.500" width="8" height="13" rx="1" fill="#5C6B78" /><path d="M5.500 4.500h5M5.500 7h5" stroke="#C9D6DE" /><circle cx="8" cy="11.500" r="1" fill="#7DE0A8" /></>,
  manager: <><rect x="1.500" y="2" width="13" height="12" rx="1.200" fill="#2B4A66" /><rect x="3" y="5" width="4.500" height="3.500" fill="#8FC7EE" /><rect x="8.500" y="5" width="4.500" height="3.500" fill="#E9F2F8" /><rect x="3" y="9.500" width="4.500" height="3" fill="#E9F2F8" /><rect x="8.500" y="9.500" width="4.500" height="3" fill="#8FC7EE" /></>,
  shell: <><rect x="1" y="2.500" width="14" height="11" rx="1.200" fill="#123A63" /><path d="M4 5.500L7 8l-3 2.500M8.500 11H12" stroke="#fff" strokeWidth="1.400" fill="none" /></>,
  back: <path d="M9.500 3L4.500 8l5 5M4.500 8H13" stroke="#2D6DA8" strokeWidth="1.700" fill="none" />, next: <path d="M6.500 3l5 5-5 5M11.500 8H3" stroke="#2D6DA8" strokeWidth="1.700" fill="none" />,
  tree: <><rect x="1.500" y="2.500" width="13" height="11" fill="#fff" stroke="#5C6B78" strokeWidth=".9" /><path d="M6.500 2.500v11M3 5h2M3 7.500h2M3 10h2" stroke="#5C6B78" /></>,
  fresh: <><path d="M12.800 6.500A5 5 0 1 0 13 9" stroke="#1D6B52" strokeWidth="1.600" fill="none" /><path d="M13.500 2.500v4.200H9.300z" fill="#1D6B52" /></>, help: <><circle cx="8" cy="8" r="6.500" fill="#2D6DA8" /><path d="M6 6.300c.2-2.600 4.200-2.300 4 .1-.1 1.400-2 1.500-2 3M8 11v1.200" stroke="#fff" strokeWidth="1.400" fill="none" /></>,
  bad: <><circle cx="8" cy="8" r="6.500" fill="#C42B1C" /><path d="M5.500 5.500l5 5M10.500 5.500l-5 5" stroke="#fff" strokeWidth="1.500" /></>, warn: <><path d="M8 1.500l7 12.500H1z" fill="#F2B705" /><path d="M8 6v4M8 11.500v1.200" stroke="#3A2C00" strokeWidth="1.500" /></>,
  delete: <path d="M3.500 3.500l9 9M12.500 3.500l-9 9" stroke="#A93226" strokeWidth="2.200" />,
}
export const Pic = ({ n, off }: { n: string; off?: boolean }) => <svg className={`pic ${off ? 'off' : ''}`} viewBox="0 0 16 16" aria-hidden>{PIC[n]}{off && <><circle cx="12" cy="12" r="3.500" fill="#44525C" /><path d="M12 10v3.500M10.700 12.300L12 13.700l1.300-1.400" stroke="#fff" fill="none" /></>}</svg>

export interface Item { text: string; run?: () => void; off?: boolean; line?: boolean; tick?: boolean; bold?: boolean; sub?: Item[] }
/** Where a menu is open, for the whole console. */
export const Menus = createContext<(at: { x: number; y: number }, items: Item[]) => void>(() => {})
export function Menu({ at, items, close }: { at: { x: number; y: number }; items: Item[]; close: () => void }) {
  const box = useRef<HTMLDivElement>(null), [p, setP] = useState(at)
  useLayoutEffect(() => { const r = box.current!.getBoundingClientRect(); setP({ x: Math.max(4, Math.min(at.x, innerWidth - r.width - 190)), y: Math.max(4, Math.min(at.y, innerHeight - r.height - 6)) }); const back = document.activeElement as HTMLElement | null; box.current!.querySelector<HTMLElement>('button:enabled')?.focus(); return () => { if (back?.isConnected) back.focus() } }, [])
  useEffect(() => { const out = (e: PointerEvent) => { if (!box.current?.contains(e.target as Element)) close() }; addEventListener('pointerdown', out, true); return () => removeEventListener('pointerdown', out, true) }, [])
  const key = (e: KeyboardEvent) => {
    e.stopPropagation(); if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); close(); return }
    const all = [...box.current!.querySelectorAll<HTMLElement>('button:enabled')], i = all.indexOf(document.activeElement as HTMLElement)
    if (e.key === 'ArrowDown') { e.preventDefault(); all[(i + 1) % all.length]?.focus() } if (e.key === 'ArrowUp') { e.preventDefault(); all.at(i - 1)?.focus() }
  }
  const list = (l: Item[]) => l.map((x, i) => x.line ? <hr key={i} /> : <div key={i} className="mi"><button role="menuitem" disabled={x.off} className={x.bold ? 'strong' : ''} aria-haspopup={!!x.sub} onClick={() => { if (x.sub) return; close(); x.run?.() }}><i>{x.tick ? '✓' : ''}</i>{x.text}{x.sub && <em>▸</em>}</button>{x.sub && <div className="cmenu sub" role="menu">{list(x.sub)}</div>}</div>)
  return <div ref={box} className="cmenu" role="menu" style={{ left: p.x, top: p.y }} onKeyDown={key} onContextMenu={e => e.preventDefault()}>{list(items)}</div>
}

/** A window that keeps the focus until it is closed. It can be moved by its title. */
export function Dialog({ title, close, children, wide, foot, icon }: { title: string; close: () => void; children: ReactNode; wide?: boolean | 'more'; foot: ReactNode; icon?: string }) {
  const box = useRef<HTMLDivElement>(null), [by, setBy] = useState([0, 0]), from = useRef<[number, number, number, number] | null>(null)
  useEffect(() => { const back = document.activeElement as HTMLElement | null, b = box.current!; if (!b.contains(back)) (b.querySelector<HTMLElement>('[data-first]') ?? b.querySelector<HTMLElement>('.dbody input:not([type=checkbox]):enabled, .dbody button:enabled, .dfoot button:enabled') ?? b).focus(); return () => { if (back?.isConnected) back.focus() } }, [])
  const key = (e: KeyboardEvent) => {
    e.stopPropagation(); if (e.key === 'Escape') { close(); return } if (e.key !== 'Tab') return
    const all = [...box.current!.querySelectorAll<HTMLElement>('button:enabled, input:enabled, select:enabled, [tabindex="0"]')].filter(x => x.offsetParent), a = document.activeElement
    if (e.shiftKey && a === all[0]) { e.preventDefault(); all.at(-1)?.focus() } else if (!e.shiftKey && a === all.at(-1)) { e.preventDefault(); all[0]?.focus() }
  }
  return createPortal(<div className="dback" onContextMenu={e => e.preventDefault()}><div ref={box} className={`dialog ${wide === 'more' ? 'widest' : wide ? 'wide-d' : ''}`} role="dialog" aria-modal aria-label={title} tabIndex={-1} style={{ transform: `translate(${by[0]}px,${by[1]}px)` }} onKeyDown={key}>
    <div className="dtitle" onPointerDown={e => { if ((e.target as HTMLElement).closest('button')) return; e.currentTarget.setPointerCapture(e.pointerId); from.current = [e.clientX, e.clientY, by[0]!, by[1]!] }} onPointerMove={e => { const f = from.current; if (f) setBy([f[2] + e.clientX - f[0], Math.max(-60, f[3] + e.clientY - f[1])]) }} onPointerUp={() => { from.current = null }}>{icon && <Pic n={icon} />}<span>{title}</span><button aria-label="Close window" className="wx" onClick={close}>✕</button></div>
    <div className="dbody">{children}</div><div className="dfoot">{foot}</div></div></div>, document.body)
}
export function Message({ title, text, close, yes }: { title: string; text: string; close: () => void; yes?: () => void }) {
  return <Dialog title={title} close={close} foot={yes ? <><button className="wb def" data-first onClick={() => { close(); yes() }}>Yes</button><button className="wb" onClick={close}>No</button></> : <button className="wb def" data-first onClick={close}>OK</button>}><p className="msg">{text}</p></Dialog>
}
export const Tabs = ({ all, now, go }: { all: string[]; now: string; go: (t: string) => void }) => <div className="ptabs" role="tablist">{all.map(t => <button key={t} role="tab" aria-selected={t === now} onClick={() => go(t)}>{t}</button>)}</div>

export interface Row { id: string; cells: ReactNode[]; icon?: string; off?: boolean; faint?: boolean }
/** A list with columns. One click chooses, two clicks open, the right button shows what can be done. */
export function List({ cols, rows, chosen, choose, open, menu, del, none, label, drag }: { drag?: boolean; cols: string[]; rows: Row[]; chosen: string | null; choose: (id: string) => void; open?: (id: string) => void; menu?: (id: string) => Item[]; del?: (id: string) => void; none?: string; label: string }) {
  const show = useContext(Menus), body = useRef<HTMLTableSectionElement>(null), [by, setBy] = useState<{ c: number; down: boolean } | null>(null)
  if (by) { const text = (r: Row) => { const x = r.cells[by.c]; return typeof x === 'number' ? x : String(x ?? '') }; rows = [...rows].sort((a, b) => { const x = text(a), y = text(b); return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'en', { numeric: true })) * (by.down ? -1 : 1) }) }
  const key = (e: KeyboardEvent, i: number) => {
    const to = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? rows.length - 1 : -1
    if (rows[to]) { e.preventDefault(); choose(rows[to]!.id); (body.current!.children[to] as HTMLElement).focus() }
    if (e.key === 'Enter') { e.preventDefault(); open?.(rows[i]!.id) } if (e.key === 'Delete') del?.(rows[i]!.id)
  }
  return <div className="lv"><table aria-label={label}><thead><tr>{cols.map((c, i) => <th key={c} aria-sort={by?.c === i ? by.down ? 'descending' : 'ascending' : undefined}><button tabIndex={-1} onClick={() => setBy(by?.c === i ? by.down ? null : { c: i, down: true } : { c: i, down: false })}>{c}<i>{by?.c === i ? by.down ? '⌄' : '⌃' : ''}</i></button></th>)}</tr></thead><tbody ref={body}>{rows.map((r, i) => <tr key={r.id} data-id={r.id} aria-selected={r.id === chosen} className={r.faint ? 'faint' : ''} tabIndex={r.id === chosen || (i === 0 && !rows.some(x => x.id === chosen)) ? 0 : -1} draggable={drag} onDragStart={e => { choose(r.id); e.dataTransfer.setData('text/keywarren', r.id); e.dataTransfer.effectAllowed = 'move' }} onClick={() => choose(r.id)} onDoubleClick={() => open?.(r.id)} onKeyDown={e => key(e, i)} onContextMenu={e => { e.preventDefault(); e.stopPropagation(); choose(r.id); if (menu) { const b = e.currentTarget.getBoundingClientRect(); show(e.clientX ? { x: e.clientX, y: e.clientY } : { x: b.x + 40, y: b.bottom }, menu(r.id)) } }}>{r.cells.map((c, j) => <td key={j}>{j === 0 && r.icon && <Pic n={r.icon} off={r.off} />}{c}</td>)}</tr>)}</tbody></table>{!rows.length && <p className="none">{none ?? 'There are no items to show in this view.'}</p>}</div>
}

export interface Node { id: string; name: string; icon: string; kids?: Node[] }
export function Tree({ nodes, chosen, choose, menu, drop }: { drop?: (what: string, into: string) => void; nodes: Node[]; chosen: string; choose: (id: string) => void; menu?: (id: string) => Item[] }) {
  const [shut, setShut] = useState<Set<string>>(new Set()), show = useContext(Menus), box = useRef<HTMLUListElement>(null)
  const turn = (id: string, close: boolean) => setShut(s => { const n = new Set(s); if (close) n.add(id); else n.delete(id); return n })
  const key = (e: KeyboardEvent) => {
    const all = [...box.current!.querySelectorAll<HTMLElement>('[data-node]')], i = all.indexOf(document.activeElement as HTMLElement), id = all[i]?.dataset.node; if (!id) return
    const to = e.key === 'ArrowDown' ? all[i + 1] : e.key === 'ArrowUp' ? all[i - 1] : undefined; if (to) { e.preventDefault(); to.focus(); choose(to.dataset.node!) }
    if (e.key === 'ArrowLeft') turn(id, true); if (e.key === 'ArrowRight') turn(id, false)
  }
  const draw = (l: Node[], deep: number): ReactNode => l.map(n => <li key={n.id} role="none"><div className="node" style={{ paddingLeft: deep * 16 }}>{n.kids?.length ? <button className="twist" tabIndex={-1} aria-label={`${shut.has(n.id) ? 'Open' : 'Close'} ${n.name}`} onClick={() => turn(n.id, !shut.has(n.id))}>{shut.has(n.id) ? '▸' : '▾'}</button> : <span className="twist" />}<button role="treeitem" data-node={n.id} aria-selected={chosen === n.id} aria-expanded={n.kids?.length ? !shut.has(n.id) : undefined} tabIndex={chosen === n.id ? 0 : -1} onClick={() => choose(n.id)} onDragOver={e => { if (drop && e.dataTransfer.types.includes('text/keywarren')) { e.preventDefault(); e.currentTarget.classList.add('over') } }} onDragLeave={e => e.currentTarget.classList.remove('over')} onDrop={e => { e.preventDefault(); e.currentTarget.classList.remove('over'); const x = e.dataTransfer.getData('text/keywarren'); if (x) drop?.(x, n.id) }} onDoubleClick={() => turn(n.id, !shut.has(n.id))} onContextMenu={e => { e.preventDefault(); e.stopPropagation(); choose(n.id); const b = e.currentTarget.getBoundingClientRect(), m = menu?.(n.id); if (m?.length) show(e.clientX ? { x: e.clientX, y: e.clientY } : { x: b.x + 30, y: b.bottom }, m) }}><Pic n={n.icon} />{n.name}</button></div>{n.kids && !shut.has(n.id) && <ul role="group">{draw(n.kids, deep + 1)}</ul>}</li>)
  return <ul className="tree" role="tree" ref={box} onKeyDown={key}>{draw(nodes, 0)}</ul>
}

/** Finds a thing by its name, the way the real box does: type a part of it, check, and choose when there are several. */
export function Picker({ d, kinds, title, close, done }: { d: Directory; kinds: Kind[]; title: string; close: () => void; done: (id: string) => void }) {
  const [text, setText] = useState(''), [hit, setHit] = useState<Thing | null>(null), [many, setMany] = useState<Thing[] | null>(null), [bad, setBad] = useState('')
  const check = (): Thing | null => {
    if (hit) return hit; const t = text.trim().toLowerCase(); if (!t) return null
    const all = [...new Realm(d).things.values()].filter(x => kinds.includes(x.kind)), exact = all.filter(x => x.name.toLowerCase() === t || x.id === t), l = exact.length === 1 ? exact : all.filter(x => x.name.toLowerCase().startsWith(t) || x.id.startsWith(t))
    if (l.length === 1) { setHit(l[0]!); setText(l[0]!.name); setBad(''); return l[0]! }
    if (l.length) setMany(l); else setBad(`An object named "${text.trim()}" cannot be found. Check the spelling and try again.`); return null
  }
  const what = kinds.includes('policy') ? 'Group Policy Objects' : [kinds.includes('person') && 'Users', kinds.includes('computer') && 'Computers', kinds.includes('group') && 'Groups'].filter(Boolean).join(', ')
  return <Dialog title={title} close={close} foot={<><button className="wb def" disabled={!text.trim()} onClick={() => { const x = check(); if (x) { close(); done(x.id) } }}>OK</button><button className="wb" onClick={close}>Cancel</button></>}>
    <div className="field"><span>Select this object type:</span><output>{what}</output></div><div className="field"><span>From this location:</span><output>{d.domain}</output></div>
    <form onSubmit={e => { e.preventDefault(); check() }}><label className="field"><span>Enter the object name to select:</span><input data-first value={text} className={hit ? 'hit' : ''} onChange={e => { setText(e.target.value); setHit(null); setBad(''); setMany(null) }} /></label><button className="wb" disabled={!text.trim()}>Check Names</button></form>
    {bad && <p className="err" role="alert">{bad}</p>}
    {many && <Dialog title="Multiple Names Found" close={() => setMany(null)} foot={<button className="wb" onClick={() => setMany(null)}>Cancel</button>}><p className="msg">More than one object matches the name. Choose one.</p><div className="pickl">{many.map(m => <button key={m.id} onClick={() => { setHit(m); setText(m.name); setMany(null) }}><Pic n={m.kind} />{m.name}<small>{m.unit ?? (m.id === DOMAIN ? '' : 'Users')}</small></button>)}</div></Dialog>}
  </Dialog>
}
