/** Consoles that look and work like the ones in Windows Server, so that what is learned here is found again there. */
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import * as A from '../core/admin.ts'
import { ADMIN_TEMPLATE, BUILT_IN, DOMAIN, type Directory, type Kind } from '../core/design.ts'
import { Realm, type Thing } from '../core/engine.ts'
import { live, clock } from '../core/live.ts'
import { exposed } from '../core/repair.ts'
import { EXERCISES, type Tool } from '../core/tasks.ts'
import { inBuiltin, resetLine } from '../core/powershell.ts'
import { Desktop, Drop, PROGRAMS, ServerManager, TitleBar } from './Desktop.tsx'
import { Properties } from './Properties.tsx'
import { Dialog, List, Menu, Menus, Message, Pic, Picker, short, Tree, TYPE, typeOf, type Item, type Node, type Row } from './Windows.tsx'
import { Icon } from './Side.tsx'
import { act, state, useState_ } from './store.ts'

export type Win = { k: 'props'; id: string; tab?: string } | { k: 'new'; list: 'people' | 'groups' | 'computers' | 'units' | 'policies'; unit?: string } | { k: 'delegate'; unit: string } | { k: 'move'; id: string } | { k: 'reset'; id: string } | { k: 'join'; id: string } | { k: 'find' }
  | { k: 'about'; tool: Tool } | { k: 'say'; title: string; text: string; yes?: () => void } | { k: 'pick'; title: string; kinds: Kind[]; done: (id: string) => void }
const About = createContext<() => void>(() => {})
export const WHO: Kind[] = ['person', 'service', 'group', 'computer']
const change = (d: Directory, said?: string) => act.change(d, said)

export function Console() {
  const s = useState_(), [menu, setMenu] = useState<{ at: { x: number; y: number }; items: Item[] } | null>(null), [win, setWin] = useState<Win | null>(null), [comp, setComp] = useState('')
  useEffect(() => { if (s.chosen) { setWin({ k: 'props', id: s.chosen }); act.choose(null) } }, [s.chosen])
  useEffect(() => { setWin(null); setMenu(null) }, [s.task, s.tool])
  const manage = (id: string) => { setComp(id); act.tool('computer') }, about = () => { const p = PROGRAMS.find(x => x.tool === state.tool)!; setWin({ k: 'about', tool: p.tool }) }
  return <Menus.Provider value={(at, items) => setMenu({ at, items })}><About.Provider value={about}><Desktop>
    {s.tool === 'server' && <ServerManager manage={manage} about={about} />}
    {s.tool === 'users' && <Users key={s.d.domain} open={setWin} manage={manage} />}
    {s.tool === 'computer' && <Manage key={s.d.domain} start={comp} open={setWin} />}
    {s.tool === 'policy' && <Policies key={s.d.domain} open={setWin} />}
    {s.tool === 'templates' && <Templates open={setWin} />}
    {s.tool === 'events' && <Events key={`${s.d.domain}${s.seed}`} />}
  </Desktop></About.Provider>
    {win && <Window win={win} close={() => setWin(null)} go={setWin} />}
    {menu && <Menu {...menu} close={() => setMenu(null)} />}
  </Menus.Provider>
}
/** Title, menus and buttons, a tree on the left, a list on the right. */
function Frame({ title, icon, action, view, bar, nav, tree, children, foot }: { nav?: ReactNode; title: string; icon: string; action: Item[]; view?: Item[]; bar?: ReactNode; tree: ReactNode; children: ReactNode; foot: string }) {
  const about = useContext(About), [side, setSide] = useState(true), [wide, setWide] = useState(250), from = useRef<[number, number] | null>(null)
  return <><TitleBar icon={icon} title={title} />
    <div className="mbar"><Drop name="File" items={[{ text: 'Exit', run: () => act.tool('desktop') }]} /><Drop name="Action" items={action} /><Drop name="View" items={[...(view ?? []), { text: 'Console Tree', tick: side, run: () => setSide(!side) }]} /><Drop name="Help" items={[{ text: 'About this console', run: about }]} /></div>
    <div className="mbar two">{nav}<Btn n="tree" t="Show or hide the console tree" on={() => setSide(!side)} />{bar}<Btn n="help" t="About this console" on={about} /></div>
    <div className="panes">{side && <><div className="left" style={{ width: wide }}>{tree}</div><div className="split" onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); from.current = [e.clientX, wide] }} onPointerMove={e => { if (from.current) setWide(Math.min(480, Math.max(130, from.current[1] + e.clientX - from.current[0]))) }} onPointerUp={() => { from.current = null }} /></>}<div className="right">{children}</div></div><div className="mfoot">{foot}</div></>
}
const Btn = ({ n, t, on, off }: { n: string; t: string; on: () => void; off?: boolean }) => <button className="mi-b" title={t} aria-label={t} disabled={off} onClick={on}><Pic n={n} /></button>

const inside = (d: Directory, r: Realm, node: string): Thing[] => {
  const all = [...r.things.values()], built = (id: string) => BUILT_IN.some(b => b.id === id), unit = (t: Thing) => t.unit
  if (node === '@builtin') return all.filter(t => inBuiltin(t.id))
  if (node === '@dcs') return all.filter(t => t.computer?.role === 'controller' && !unit(t))
  if (node === '@computers') return all.filter(t => t.kind === 'computer' && t.computer?.role !== 'controller' && !unit(t))
  if (node === '@users') return all.filter(t => (t.kind === 'person' || t.kind === 'service' || t.kind === 'group') && !unit(t) && !(built(t.id) && inBuiltin(t.id)))
  if (node === '@system') return [r.get(ADMIN_TEMPLATE)]
  return all.filter(t => t.unit === node)
}
const units = (d: Directory, at?: string): Node[] => d.units.filter(u => (u.path.includes('/') ? u.path.slice(0, u.path.lastIndexOf('/')) : undefined) === at).map(u => ({ id: u.path, name: u.path.split('/').pop()!, icon: 'unit', kids: units(d, u.path) })).sort((a, b) => a.name.localeCompare(b.name))
const iconOf = (t: Thing) => t.kind

function Users({ open, manage }: { open: (w: Win) => void; manage: (id: string) => void }) {
  const s = useState_(), { d, realm: r } = s, [adv, setAdv] = useState(advanced), [at, setAt] = useState<string>(() => d.units[0]?.path ?? '@users'), [row, setRow] = useState<string | null>(null), [been, setBeen] = useState<{ l: string[]; i: number }>(() => ({ l: [d.units[0]?.path ?? '@users'], i: 0 }))
  const boxes: Node[] = [{ id: '@builtin', name: 'Builtin', icon: 'container' }, { id: '@computers', name: 'Computers', icon: 'container' }, { id: '@dcs', name: 'Domain Controllers', icon: 'unit' }, ...(adv ? [{ id: '@system', name: 'System', icon: 'container' }] : []), { id: '@users', name: 'Users', icon: 'container' }]
  const ROOT = '@root', top: Node = { id: DOMAIN, name: d.domain, icon: 'domain', kids: [...boxes, ...units(d)].sort((a, b) => a.name.localeCompare(b.name)) }, here = at === DOMAIN || at === ROOT || at.startsWith('@') || r.things.has(at) ? at : DOMAIN, unit = here !== DOMAIN && !here.startsWith('@') ? here : undefined
  const list = here === DOMAIN || here === ROOT ? [] : inside(d, r, here).sort((a, b) => a.name.localeCompare(b.name)), chosen = row && (r.things.has(row) || row.startsWith('@')) ? row : null
  const go = (id: string) => { setAt(id); setRow(null); if (id !== at) setBeen(b => ({ l: [...b.l.slice(0, b.i + 1), id].slice(-40), i: Math.min(b.i + 1, 39) })) }, step = (n: number) => { const id = been.l[been.i + n]; if (id) { setAt(id); setRow(null); setBeen({ ...been, i: been.i + n }) } }, props = (id: string) => open({ k: 'props', id })
  const make = (u?: string): Item[] => [{ text: 'Computer', run: () => open({ k: 'new', list: 'computers', unit: u }) }, { text: 'Group', run: () => open({ k: 'new', list: 'groups', unit: u }) }, { text: 'Organizational Unit', run: () => open({ k: 'new', list: 'units', unit: u }) }, { text: 'User', run: () => open({ k: 'new', list: 'people', unit: u }) }]
  const del = (id: string) => { const t = r.things.get(id); if (!t) return
    if (t.built || t.kind === 'computer' && t.computer?.role === 'controller') return open({ k: 'say', title: 'Active Directory Domain Services', text: `${t.name} is part of the domain itself and cannot be deleted.` })
    if (t.kind === 'unit' && !A.empty(d, id)) return open({ k: 'say', title: 'Active Directory Domain Services', text: `${t.name} still contains objects. Move or delete them first.` })
    open({ k: 'say', title: 'Active Directory Domain Services', text: `Are you sure you want to delete the ${t.kind === 'unit' ? 'organizational unit' : TYPE[t.kind].split(' - ')[0]!.toLowerCase()} named '${t.name}'?`, yes: () => change(A.remove(d, id)) }) }
  const menuOf = (id: string): Item[] => {
    if (id === ROOT) return [{ text: 'Find...', run: () => open({ k: 'find' }) }]
    if (id === DOMAIN) return [{ text: 'Find...', run: () => open({ k: 'find' }) }, { line: true, text: '' }, { text: 'New', sub: make() }, { line: true, text: '' }, { text: 'Properties', run: () => props(id) }]
    if (id.startsWith('@')) return id === '@users' || id === '@computers' ? [{ text: 'New', sub: make().filter(x => x.text !== 'Organizational Unit') }, { text: 'Find...', run: () => open({ k: 'find' }) }] : [{ text: 'Find...', run: () => open({ k: 'find' }) }]
    const t = r.things.get(id); if (!t) return []; const end: Item[] = [{ line: true, text: '' }, { text: 'Properties', bold: t.kind !== 'unit', run: () => props(id) }], cut: Item[] = [{ text: 'Move...', off: t.built, run: () => open({ k: 'move', id }) }, { text: 'Delete', run: () => del(id) }]
    if (t.kind === 'unit') return [{ text: 'Delegate Control...', run: () => open({ k: 'delegate', unit: id }) }, { text: 'Find...', run: () => open({ k: 'find' }) }, { line: true, text: '' }, { text: 'New', sub: make(id) }, { line: true, text: '' }, { text: 'Delete', run: () => del(id) }, ...end]
    if (t.kind === 'person' || t.kind === 'service') return [{ text: 'Add to a group...', run: () => open({ k: 'join', id }) }, t.person?.disabled ? { text: 'Enable Account', run: () => { change(A.change(d, id, { disabled: false })); open({ k: 'say', title: 'Active Directory Domain Services', text: `Object ${t.name} has been enabled.` }) } } : { text: 'Disable Account', run: () => { change(A.change(d, id, { disabled: true })); open({ k: 'say', title: 'Active Directory Domain Services', text: `Object ${t.name} has been disabled.` }) } }, { text: 'Reset Password...', off: t.person?.password === 'managed', run: () => open({ k: 'reset', id }) }, { line: true, text: '' }, ...cut, ...end]
    if (t.kind === 'computer') return [{ text: 'Add to a group...', run: () => open({ k: 'join', id }) }, { text: 'Manage', run: () => manage(id) }, { line: true, text: '' }, ...cut, ...end]
    if (t.kind === 'group') return [{ text: 'Add to a group...', run: () => open({ k: 'join', id }) }, { line: true, text: '' }, ...cut, ...end]
    return end.slice(1)
  }
  const drop = (what: string, into: string) => { const t = r.things.get(what), std = t?.kind === 'computer' ? '@computers' : '@users'; if (!t || !['person', 'service', 'group', 'computer'].includes(t.kind)) return
    if (t.built || t.computer?.role === 'controller' || !(into === std || d.units.some(u => u.path === into))) return open({ k: 'say', title: 'Active Directory Domain Services', text: `${t.name} cannot be moved there.` }); const to = into === std ? undefined : into; if (to === t.unit) return
    open({ k: 'say', title: 'Active Directory Domain Services', text: `Move ${t.name} to ${to ?? into.slice(1)}? In its new place it gets other policies, and other people may change it.`, yes: () => change(A.move(d, what, to)) }) }
  const deep = (id: string) => { const t = r.things.get(id); if (id.startsWith('@') || id === DOMAIN || t?.kind === 'unit') go(id); else props(id) }
  const rows: Row[] = here === ROOT ? [{ id: DOMAIN, icon: 'domain', cells: [d.domain, 'Domain', ''] }] : here === DOMAIN ? top.kids!.map(k => ({ id: k.id, icon: k.icon, cells: [k.name, k.icon === 'unit' ? 'Organizational Unit' : k.id === '@builtin' ? 'builtinDomain' : 'Container', k.id === '@users' ? 'Default container for upgraded user accounts' : k.id === '@computers' ? 'Default container for upgraded computer accounts' : k.id === '@dcs' ? 'Default container for domain controllers' : r.things.get(k.id)?.note ?? ''] }))
    : list.map(t => ({ id: t.id, icon: iconOf(t), off: t.person?.disabled, cells: [t.name, typeOf(t), t.note ?? ''] }))
  const target = chosen ?? here
  return <Frame title="Active Directory Users and Computers" icon="domain" nav={<><Btn n="back" t="Back" off={!been.i} on={() => step(-1)} /><Btn n="next" t="Forward" off={been.i >= been.l.length - 1} on={() => step(1)} /></>} foot={here === ROOT ? '1 domain' : here === DOMAIN ? `${rows.length} containers` : `${rows.length} ${rows.length === 1 ? 'object' : 'objects'}`}
    action={menuOf(target)} view={[{ text: 'Advanced Features', tick: adv, run: () => { advanced = !adv; setAdv(!adv); if (at === '@system') go(DOMAIN) } }]}
    bar={<><Btn n="up" t="Up one level" off={here === ROOT} on={() => go(here === DOMAIN ? ROOT : unit?.includes('/') ? unit.slice(0, unit.lastIndexOf('/')) : DOMAIN)} /><Btn n="props" t="Properties" off={target.startsWith('@')} on={() => props(target)} /><Btn n="delete" t="Delete" off={target === DOMAIN || target.startsWith('@')} on={() => del(target)} /><i /><Btn n="person" t="Create a new user" on={() => open({ k: 'new', list: 'people', unit })} /><Btn n="group" t="Create a new group" on={() => open({ k: 'new', list: 'groups', unit })} /><Btn n="unit" t="Create a new organizational unit" on={() => open({ k: 'new', list: 'units', unit })} /><i /><Btn n="find" t="Find objects" on={() => open({ k: 'find' })} /></>}
    tree={<Tree nodes={[{ id: ROOT, name: `Active Directory Users and Computers [${d.computers.find(c => c.role === 'controller')?.name ?? d.domain}]`, icon: 'props', kids: [top] }]} chosen={here} choose={go} menu={menuOf} drop={drop} />}><List key={here} drag label="Objects" cols={['Name', 'Type', 'Description']} rows={rows} chosen={chosen} choose={id => { setRow(id); if (r.things.has(id)) act.hover(id) }} open={deep} menu={menuOf} del={del} /></Frame>
}
/** As in the real console: off at first, and it decides whether the Security tab is there. */
let advanced = false
export const isAdvanced = () => advanced

function Manage({ start, open }: { start: string; open: (w: Win) => void }) {
  const s = useState_(), { d, realm: r } = s, first = d.computers.find(c => c.role === 'server')?.id ?? d.computers[0]?.id ?? '', [pick, setPick] = useState(start || first), [node, setNode] = useState('users'), [row, setRow] = useState<string | null>(null)
  const c = d.computers.find(x => x.id === pick) ?? d.computers.find(x => x.id === first); if (!c) return <Frame title="Computer Management" icon="computer" action={[]} tree={null} foot=""><p className="none">This domain has no computers.</p></Frame>
  const dc = c.role === 'controller', admins = [{ id: 'domain-admins', fixed: true }, ...(c.admins ?? []).filter(x => x !== 'domain-admins').map(id => ({ id, fixed: false }))], n = `${short(d)}\\`
  const add = () => open({ k: 'pick', title: 'Select Users, Computers, or Groups', kinds: WHO, done: x => change(A.put(d, c.id, 'admins', x)) })
  const menu = (id: string): Item[] => node === 'admins' ? [{ text: 'Add...', run: add }, { text: 'Remove', off: id === 'domain-admins', run: () => change(A.take(d, c.id, 'admins', id)) }, { line: true, text: '' }, { text: 'Properties', run: () => open({ k: 'props', id }) }] : [{ text: 'Sign off', bold: true, run: () => open({ k: 'say', title: 'Computer Management', text: `Sign ${r.name(id)} off from ${c.name}? Work that was not saved is lost.`, yes: () => change(A.take(d, c.id, 'signedIn', id), `${r.name(id)} is signed off from ${c.name}.`) }) }]
  const list: Row[] = node === 'admins' ? admins.map(a => ({ id: a.id, icon: r.get(a.id).kind, faint: a.fixed, cells: [n + r.name(a.id), a.fixed ? 'Always there on a computer of the domain' : typeOf(r.get(a.id))] })) : (c.signedIn ?? []).map(id => ({ id, icon: r.get(id).kind, cells: [n + r.name(id), r.token.get(id)?.has('domain-admins') ? 'Administrator of the domain' : 'User'] }))
  return <Frame title={`Computer Management (${c.name})`} icon="computer" foot={`${list.length} ${list.length === 1 ? 'entry' : 'entries'}`} action={[...(node === 'admins' && !dc ? [{ text: 'Add to Group...', run: add }] : []), ...(row && list.some(x => x.id === row) ? menu(row).filter(x => x.text !== 'Add...') : []), ...(node === 'users' && !row ? [{ text: 'Choose a user first', off: true }] : [])]}
    bar={<label className="conn">Connected to <select value={c.id} onChange={e => { setPick(e.target.value); setRow(null) }}>{[...d.computers].sort((a, b) => a.name.localeCompare(b.name)).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>}
    tree={<Tree chosen={node} choose={x => { if (x === 'users' || x === 'admins') { setNode(x); setRow(null) } }} nodes={[{ id: 'top', name: `Computer Management (${c.name})`, icon: 'computer', kids: [{ id: 'users', name: 'Signed-in users', icon: 'person' }, { id: 'local', name: 'Local Users and Groups', icon: 'container', kids: [{ id: 'admins', name: 'Administrators', icon: 'group' }] }] }]} />}>
    {node === 'admins' && dc ? <p className="none">{c.name} is a domain controller, so it has no local users and groups. Its administrators are the ones of the domain: use Active Directory Users and Computers.</p>
      : <><List label={node === 'admins' ? 'Members of Administrators' : 'Signed-in users'} cols={['Name', node === 'admins' ? 'Type' : 'Kind of account']} rows={list} chosen={row} choose={setRow} menu={menu} open={id => node === 'admins' ? open({ k: 'props', id }) : menu(id)[0]!.run!()} none="Nobody is signed in on this computer." />
        <p className="where">{node === 'admins' ? 'On a real computer: Computer Management, Local Users and Groups, Groups, Administrators.' : 'On a real computer this list is in Task Manager, on the Users tab, or in the command quser.'}</p></>}
  </Frame>
}

function Policies({ open }: { open: (w: Win) => void }) {
  const s = useState_(), { d } = s, [at, setAt] = useState<string>(DOMAIN), [row, setRow] = useState<string | null>(null), of = (p: string) => p.split('>').pop()!
  const links = (to: string) => d.policies.filter(p => p.links.includes(to)), linkNodes = (to: string): Node[] => links(to).map(p => ({ id: `${to}>${p.id}`, name: p.name, icon: 'policy' }))
  const tree = (l: Node[]): Node[] => l.map(n => ({ ...n, kids: [...linkNodes(n.id), ...tree(n.kids ?? [])] }))
  const nodes: Node[] = [{ id: DOMAIN, name: d.domain, icon: 'domain', kids: [...linkNodes(DOMAIN), ...tree(units(d)), { id: '@gpo', name: 'Group Policy Objects', icon: 'container', kids: d.policies.map(p => ({ id: `@gpo>${p.id}`, name: p.name, icon: 'policy' })) }] }]
  const isLink = at.includes('>') && !at.startsWith('@'), gone = at.includes('>') && !d.policies.some(p => p.id === of(at) && (at.startsWith('@') || p.links.includes(at.split('>')[0]!))), here = gone ? at.split('>')[0]! : at, box = here === DOMAIN || d.units.some(u => u.path === here), u = d.units.find(x => x.path === here), one = here.includes('>') ? d.policies.find(p => p.id === of(here)) : undefined
  const unlink = (to: string, id: string) => open({ k: 'say', title: 'Group Policy Management', text: 'Do you want to delete this link? This will not delete the GPO itself.', yes: () => change(A.link(d, id, to, false)) })
  const menu = (id: string): Item[] => {
    if (id === '@gpo') return [{ text: 'New', run: () => open({ k: 'new', list: 'policies' }) }]
    if (id.includes('>')) { const p = d.policies.find(x => x.id === of(id)); if (!p) return []; const to = id.split('>')[0]!
      return to === '@gpo' ? [{ text: 'Delete', run: () => open({ k: 'say', title: 'Group Policy Management', text: `Do you want to delete ${p.name} and all links to it in this domain?`, yes: () => change(A.remove(d, p.id)) }) }] : [{ text: 'Enforced', tick: p.enforced, run: () => change(A.policy(d, p.id, !p.enforced)) }, { line: true, text: '' }, { text: 'Delete', run: () => unlink(to, p.id) }] }
    const unit = d.units.find(x => x.path === id); return [{ text: 'Link an Existing GPO...', off: !d.policies.length, run: () => open({ k: 'pick', title: 'Select GPO', kinds: ['policy'], done: p => change(A.link(d, p, id, true)) }) }, ...(unit ? [{ line: true, text: '' }, { text: 'Block Inheritance', tick: unit.blocksPolicies, run: () => change(A.blocks(d, id, !unit.blocksPolicies)) }] : [])]
  }
  return <Frame title="Group Policy Management" icon="policy" foot={u?.blocksPolicies ? 'Inheritance is blocked here. Only enforced policies from above still apply.' : ''} action={menu(row && box ? `${here}>${row}` : here)} tree={<Tree nodes={nodes} chosen={here} choose={x => { setAt(x); setRow(null) }} menu={menu} />}>
    {box ? <><h4>{here === DOMAIN ? d.domain : u!.path.split('/').pop()}</h4><div className="ptabs flat"><button aria-selected>Linked Group Policy Objects</button></div><List label="Linked Group Policy Objects" cols={['Link Order', 'GPO', 'Enforced', 'Link Enabled']} rows={links(here).map((p, i) => ({ id: p.id, icon: 'policy', cells: [i + 1, p.name, p.enforced ? 'Yes' : 'No', 'Yes'] }))} chosen={row} choose={setRow} menu={id => menu(`${here}>${id}`)} del={id => unlink(here, id)} open={id => setAt(`@gpo>${id}`)} none="No policy is linked here." /></>
      : one ? <Policy id={one.id} open={open} link={isLink} /> : <List label="Group Policy Objects" cols={['Name', 'Linked to']} rows={d.policies.map(p => ({ id: p.id, icon: 'policy', cells: [p.name, p.links.map(l => l === DOMAIN ? d.domain : l).join(', ')] }))} chosen={row} choose={setRow} menu={id => menu(`@gpo>${id}`)} open={id => setAt(`@gpo>${id}`)} none="There are no policies yet." />}
  </Frame>
}
function Policy({ id, open, link }: { id: string; open: (w: Win) => void; link: boolean }) {
  const { d, realm: r } = useState_(), p = d.policies.find(x => x.id === id)!, [tab, setTab] = useState('Scope'), [row, setRow] = useState<string | null>(null), rights = d.permissions.map((x, at) => ({ x, at })).filter(y => y.x.on === id), full = (x: string) => x === 'GenericAll' ? 'Edit settings, delete, modify security' : x === 'GenericWrite' ? 'Edit settings' : A.ACCESS[x as 'GenericAll'], reach = (r.out.get(id) ?? []).filter(e => e.step === 'GPLink').map(e => r.name(e.to))
  return <><h4>{p.name}</h4>{link && <p className="where">You have selected a link to this policy. Changes here also count everywhere else it is linked.</p>}<div className="ptabs flat">{['Scope', 'Delegation'].map(t => <button key={t} aria-selected={t === tab} onClick={() => { setTab(t); setRow(null) }}>{t}</button>)}</div>
    {tab === 'Scope' ? <><p className="cap">The following sites, domains, and OUs are linked to this GPO:</p><List label="Links" cols={['Location', 'Enforced', 'Link Enabled']} rows={p.links.map(l => ({ id: l, icon: l === DOMAIN ? 'domain' : 'unit', cells: [l === DOMAIN ? d.domain : l, p.enforced ? 'Yes' : 'No', 'Yes'] }))} chosen={row} choose={setRow} none="It is linked nowhere, so it does nothing." /><p className="where">{reach.length ? `It reaches ${reach.length} ${reach.length === 1 ? 'computer' : 'computers'}: ${reach.slice(0, 8).join(', ')}${reach.length > 8 ? ` and ${reach.length - 8} more` : ''}.` : 'It reaches no computer.'}</p></>
      : <><p className="cap">These groups and users have the specified permission for this GPO:</p><List label="Permissions" cols={['Name', 'Allowed Permissions']} rows={[{ id: 'domain-admins', icon: 'group', faint: true, cells: ['Domain Admins', 'Edit settings, delete, modify security'] }, ...rights.map(y => ({ id: String(y.at), icon: r.get(y.x.who).kind, cells: [r.name(y.x.who), full(y.x.right)] }))]} chosen={row} choose={setRow} /><div className="under"><button className="wb" onClick={() => open({ k: 'pick', title: 'Select User, Computer, or Group', kinds: WHO, done: who => change(A.grant(d, { who, right: 'GenericWrite', on: id })) })}>Add...</button><button className="wb" disabled={!row || row === 'domain-admins'} onClick={() => { change(A.revoke(d, Number(row))); setRow(null) }}>Remove</button></div></>}
  </>
}

function Templates({ open }: { open: (w: Win) => void }) {
  const { d } = useState_(), [row, setRow] = useState<string | null>(null), props = (id: string) => open({ k: 'props', id }), menu = (id: string): Item[] => [{ text: 'Properties', bold: true, run: () => props(id) }]
  return <Frame title="Certificate Templates" icon="template" foot={`${d.templates.length} certificate templates`} action={row ? menu(row) : [{ text: 'Choose a template first', off: true }]} tree={<Tree nodes={[{ id: 'top', name: 'Certificate Templates', icon: 'template' }]} chosen="top" choose={() => {}} />}>
    <List label="Certificate templates" cols={['Template Display Name', 'Intended Purposes', 'Description']} rows={d.templates.map(t => ({ id: t.id, icon: 'template', cells: [t.name, t.signIn ? 'Client Authentication' : 'Secure Email', t.note ?? ''] }))} chosen={row} choose={setRow} open={props} menu={menu} none="This company has no certificate templates. Halden Freight and The web certificate have some." /></Frame>
}

const KEYS: Record<number, string> = { 4672: 'Privileges', 4728: 'Group', 4724: 'Target account', 4725: 'Target account', 5136: 'Object', 4662: 'Object', 4769: 'Service', 4887: 'Requested for' }
function Events() {
  const s = useState_(), { d, realm: r } = s, log = useMemo(() => A.securityLog(r, live(d, { seed: s.seed, start: s.start }), s.seed), [d, r, s.seed, s.start]), [id, setId] = useState(''), [who, setWho] = useState(''), [on, setOn] = useState(''), [row, setRow] = useState<string | null>(null)
  const shown = log.map((e, i) => ({ e, i })).filter(({ e }) => (!id || e.id === Number(id)) && (!who || e.who === who) && (!on || e.on === on)).reverse(), one = row !== null ? log[Number(row)] : undefined, n = short(d), detective = EXERCISES.find(e => e.id === s.task)?.answer, names = (l: string[]) => [...new Set(l)].sort((a, b) => r.name(a).localeCompare(r.name(b)))
  return <Frame title="Event Viewer" icon="log" foot={`${log.length} events, ${shown.length} shown`} action={[{ text: 'Clear filter', off: !id && !who && !on, run: () => { setId(''); setWho(''); setOn('') } }, ...(!detective ? [{ text: 'Read another week', run: () => act.reseed() }] : [])]}
    bar={<span className="filter"><label>Event ID <select value={id} onChange={e => setId(e.target.value)}><option value="">All</option>{[...new Set(log.map(e => e.id))].sort().map(x => <option key={x}>{x}</option>)}</select></label><label>Account <select value={who} onChange={e => setWho(e.target.value)}><option value="">All</option>{names(log.map(e => e.who)).map(x => <option key={x} value={x}>{r.name(x)}</option>)}</select></label><label>Computer <select value={on} onChange={e => setOn(e.target.value)}><option value="">All</option>{names(log.map(e => e.on)).map(x => <option key={x} value={x}>{r.name(x)}</option>)}</select></label></span>}
    tree={<Tree chosen="sec" choose={() => {}} nodes={[{ id: 'top', name: 'Event Viewer', icon: 'log', kids: [{ id: 'win', name: 'Windows Logs', icon: 'container', kids: [{ id: 'sec', name: 'Security', icon: 'log' }] }] }]} />}>
    <div className="events"><List label="Security events" cols={['Date and Time', 'Event ID', 'Task Category', 'Account', 'Computer']} rows={shown.map(({ e, i }) => ({ id: String(i), cells: [clock(e.at), e.id, A.EVENTS[e.id]!.task, r.name(e.who), r.name(e.on)] }))} chosen={row} choose={setRow} none="No event fits this filter." />
      <div className="event" aria-live="polite">{one ? <><h4>Event {one.id}, Microsoft Windows security auditing</h4><p>{A.EVENTS[one.id]!.title}</p><dl><dt>{one.id === 4624 || one.id === 4672 || one.id === 4634 ? 'Account Name' : 'Subject, Account Name'}</dt><dd>{n}\{r.name(one.who)}</dd>{one.target && <><dt>{KEYS[one.id] ?? 'Object'}</dt><dd>{one.target === DOMAIN ? d.domain : `${n}\\${r.name(one.target)}`}</dd></>}{one.id === 4728 && one.note && <><dt>Member</dt><dd>{n}\{r.name(one.note)}</dd></>}<dt>Logged</dt><dd>{clock(one.at)}</dd><dt>Computer</dt><dd>{r.name(one.on)}</dd></dl></> : <p className="where">Choose an event to read it. The log of all computers is shown in one list, as a collector server would show it.</p>}</div></div>
  </Frame>
}

function Window({ win: w, close, go }: { win: Win; close: () => void; go: (w: Win | null) => void }) {
  const { d, realm: r } = useState_()
  if (w.k === 'say') return <Message title={w.title} text={w.text} yes={w.yes} close={close} />
  if (w.k === 'about') { const p = PROGRAMS.find(x => x.tool === w.tool)!; return <Dialog title={`About ${p.name}`} icon={p.icon} close={close} foot={<button className="wb def" data-first onClick={close}>OK</button>}><p className="msg">{p.does}</p><div className="field"><span>To open the real one:</span><output>Press Windows + R, then type <kbd>{p.run}</kbd></output></div><p className="where">This is a model for practice, drawn for Keywarren. It is not Microsoft's software and reaches no real server.</p></Dialog> }
  if (w.k === 'new' && w.list === 'people') return <NewUser unit={w.unit} close={close} />
  if (w.k === 'pick') return <Picker d={d} kinds={w.kinds} title={w.title} close={close} done={w.done} />
  if (w.k === 'find') return <Find close={close} open={id => go({ k: 'props', id })} />
  if (w.k === 'new') return <New {...w} close={close} />
  if (w.k === 'delegate') return <Delegate unit={w.unit} close={close} />
  if (!r.things.has(w.id)) return null
  if (w.k === 'props') return <Properties key={w.id} id={w.id} close={close} go={id => go({ k: 'props', id })} />
  if (w.k === 'move') return <Move id={w.id} close={close} />
  if (w.k === 'reset') return <Reset id={w.id} close={close} go={go} />
  return <Picker d={d} kinds={['group']} title="Select Groups" close={close} done={g => go(A.loops(r, w.id, g) ? { k: 'say', title: 'Active Directory Domain Services', text: `${r.name(w.id)} cannot be added: ${r.name(g)} is already inside it.` } : (change(A.join(d, w.id, g)), { k: 'say', title: 'Active Directory Domain Services', text: 'The Add to Group operation was successfully completed.' }))} />
}
/** Two pages, as in the real one: who it is, then the first password. */
function NewUser({ unit, close }: { unit?: string; close: () => void }) {
  const { d } = useState_(), [page, setPage] = useState(0), [first, setFirst] = useState(''), [last, setLast] = useState(''), [full, setFull] = useState<string | null>(null), [a, setA] = useState(''), [b, setB] = useState(''), [must, setMust] = useState(true), [off, setOff] = useState(false), [bad, setBad] = useState('')
  const name = (full ?? `${first} ${last}`).trim(), id = A.newId(d, name), next = () => { if (!page) { if (name) setPage(1); return } if (a !== b) return setBad('The passwords do not match. Type them again.'); if (a.length < 12) return setBad('The password does not meet the password policy: at least 12 characters.'); close(); let n = A.create(d, 'people', { id, name, unit }); if (off) n = A.change(n, id, { disabled: true }); change(n, `${name} was created.`) }
  return <Dialog title="New Object - User" icon="person" close={close} foot={<><button className="wb" disabled={!page} onClick={() => setPage(0)}>&lt; Back</button><button className="wb def" disabled={!name} onClick={next}>{page ? 'Finish' : 'Next >'}</button><button className="wb" onClick={close}>Cancel</button></>}><form key={page} onSubmit={e => { e.preventDefault(); next() }}><p className="cap"><Pic n="person" /> Create in: {d.domain}/{unit ?? 'Users'}</p>
    {!page ? <><label className="field"><span>First name:</span><input data-first autoFocus value={first} onChange={e => setFirst(e.target.value)} /></label><label className="field"><span>Last name:</span><input value={last} onChange={e => setLast(e.target.value)} /></label><label className="field"><span>Full name:</span><input value={full ?? `${first} ${last}`.trim()} onChange={e => setFull(e.target.value)} /></label><div className="field"><span>User logon name:</span><output>{name ? `${id}@${d.domain}` : ''}</output></div></>
      : <><label className="field"><span>Password:</span><input data-first autoFocus type="password" autoComplete="off" value={a} onChange={e => { setA(e.target.value); setBad('') }} /></label><label className="field"><span>Confirm password:</span><input type="password" autoComplete="off" value={b} onChange={e => { setB(e.target.value); setBad('') }} /></label><label className="chk"><input type="checkbox" checked={must} onChange={e => setMust(e.target.checked)} />User must change password at next logon</label><label className="chk"><input type="checkbox" checked={off} onChange={e => setOff(e.target.checked)} />Account is disabled</label>{bad && <p className="err" role="alert">{bad}</p>}<p className="where">Practice only: type anything with 12 characters. It is not kept, so never use a real password.</p></>}<button hidden /></form></Dialog>
}
function New({ list, unit, close }: { list: 'people' | 'groups' | 'computers' | 'units' | 'policies'; unit?: string; close: () => void }) {
  const { d } = useState_(), [name, setName] = useState(''), [role, setRole] = useState<'workstation' | 'server'>('workstation'), label = { people: 'User', groups: 'Group', computers: 'Computer', units: 'Organizational Unit', policies: 'GPO' }[list], id = A.newId(d, name), taken = list === 'units' && d.units.some(u => u.path.toLowerCase() === (unit ? `${unit}/${name.trim()}` : name.trim()).toLowerCase()), slash = list === 'units' && name.includes('/')
  const make = () => { const n = name.trim(); if (!n || taken || slash) return; close(); change(list === 'units' ? A.createUnit(d, n, unit) : list === 'policies' ? A.createPolicy(d, n) : A.create(d, list, { id, name: n, unit, ...(list === 'computers' && role === 'server' && { role }) }), `${n} was created.`) }
  return <Dialog title={list === 'policies' ? 'New GPO' : `New Object - ${label}`} close={close} foot={<><button className="wb def" disabled={!name.trim() || taken || slash} onClick={make}>OK</button><button className="wb" onClick={close}>Cancel</button></>}><form onSubmit={e => { e.preventDefault(); make() }}>
    {list !== 'policies' && <p className="cap"><Pic n={{ people: 'person', groups: 'group', computers: 'computer', units: 'unit' }[list]} /> Create in: {d.domain}/{unit ?? (list === 'computers' ? 'Computers' : list === 'units' ? '' : 'Users')}</p>}
    <label className="field"><span>{list === 'people' ? 'Full name:' : list === 'groups' ? 'Group name:' : list === 'computers' ? 'Computer name:' : 'Name:'}</span><input data-first value={name} onChange={e => setName(e.target.value)} /></label>
    {list === 'groups' && <div className="halves"><fieldset><legend>Group scope</legend>{['Domain local', 'Global', 'Universal'].map(x => <label key={x} className="chk"><input type="radio" readOnly checked={x === 'Global'} disabled={x !== 'Global'} />{x}</label>)}</fieldset><fieldset><legend>Group type</legend>{['Security', 'Distribution'].map(x => <label key={x} className="chk"><input type="radio" readOnly checked={x === 'Security'} disabled={x !== 'Security'} />{x}</label>)}</fieldset></div>}
    {list === 'computers' && <label className="field"><span>Used as:</span><select value={role} onChange={e => setRole(e.target.value as 'server')}><option value="workstation">Workstation</option><option value="server">Server</option></select></label>}
    {(taken || slash) && <p className="err" role="alert">{taken ? 'That name is already in use here.' : 'A name cannot hold a slash.'}</p>}</form></Dialog>
}
function Move({ id, close }: { id: string; close: () => void }) {
  const { d, realm: r } = useState_(), t = r.get(id), std = t.kind === 'computer' ? '@computers' : '@users', [to, setTo] = useState(t.unit ?? std)
  return <Dialog title="Move" close={close} foot={<><button className="wb def" disabled={to === (t.unit ?? std) || to === DOMAIN} onClick={() => { close(); change(A.move(d, id, to === std ? undefined : to)) }}>OK</button><button className="wb" onClick={close}>Cancel</button></>}><p className="cap">Move object into container:</p><div className="movebox"><Tree nodes={[{ id: DOMAIN, name: d.domain, icon: 'domain', kids: [...units(d), { id: std, name: std === '@users' ? 'Users' : 'Computers', icon: 'container' }] }]} chosen={to} choose={setTo} /></div></Dialog>
}
function Reset({ id, close, go }: { id: string; close: () => void; go: (w: Win) => void }) {
  const { d, realm: r } = useState_(), [a, setA] = useState(''), [b, setB] = useState(''), [must, setMust] = useState(true), [bad, setBad] = useState(''), t = r.get(id)
  const ok = () => { if (a !== b) return setBad('The passwords do not match. Type them again.'); if (a.length < 12) return setBad('The password does not meet the password policy: at least 12 characters.'); if (t.person?.password === 'weak') change(A.change(d, id, { password: 'strong' })); act.ran(...resetLine(id, must)); go({ k: 'say', title: 'Active Directory Domain Services', text: `The password for ${t.name} has been changed.` }) }
  return <Dialog title="Reset Password" close={close} foot={<><button className="wb def" onClick={ok}>OK</button><button className="wb" onClick={close}>Cancel</button></>}><form onSubmit={e => { e.preventDefault(); ok() }}><label className="field"><span>New password:</span><input data-first type="password" autoComplete="off" value={a} onChange={e => { setA(e.target.value); setBad('') }} /></label><label className="field"><span>Confirm password:</span><input type="password" autoComplete="off" value={b} onChange={e => { setB(e.target.value); setBad('') }} /></label><label className="chk"><input type="checkbox" checked={must} onChange={e => setMust(e.target.checked)} />User must change password at next logon</label><button hidden /></form>{bad && <p className="err" role="alert">{bad}</p>}<p className="where">Practice only: type anything. It is not kept, so never use a real password.</p></Dialog>
}
function Find({ close, open }: { close: () => void; open: (id: string) => void }) {
  const { d, realm: r } = useState_(), [q, setQ] = useState(''), [row, setRow] = useState<string | null>(null), t = q.trim().toLowerCase(), l = t ? [...r.things.values()].filter(x => ['person', 'service', 'group', 'computer', 'unit'].includes(x.kind) && x.name.toLowerCase().includes(t)) : []
  return <Dialog title="Find Users, Contacts, and Groups" wide close={close} foot={<button className="wb" onClick={close}>Close</button>}><label className="field"><span>Name:</span><input data-first value={q} onChange={e => setQ(e.target.value)} /></label><div className="findl"><List label="Search results" cols={['Name', 'Type', 'Folder']} rows={l.map(x => ({ id: x.id, icon: x.kind, off: x.person?.disabled, cells: [x.name, TYPE[x.kind], x.unit ?? d.domain] }))} chosen={row} choose={setRow} open={open} none={t ? 'No items match the current search.' : 'Type a part of a name.'} /></div></Dialog>
}
function Delegate({ unit, close }: { unit: string; close: () => void }) {
  const { d, realm: r } = useState_(), [page, setPage] = useState(0), [who, setWho] = useState<string[]>([]), [row, setRow] = useState<string | null>(null), [on, setOn] = useState<number[]>([]), [pick, setPick] = useState(false), ready = page === 0 ? who.length > 0 : page === 1 ? on.length > 0 : true
  const finish = () => { close(); change(A.grant(d, ...who.flatMap(w => on.flatMap(i => A.TASKS[i]!.give.map(g => ({ ...g, who: w, on: unit })))))) }
  return <Dialog title="Delegation of Control Wizard" wide close={close} foot={<><button className="wb" disabled={!page} onClick={() => setPage(page - 1)}>&lt; Back</button><button className="wb def" disabled={!ready} onClick={() => page < 2 ? setPage(page + 1) : finish()}>{page < 2 ? 'Next >' : 'Finish'}</button><button className="wb" onClick={close}>Cancel</button></>}>
    <div className="wiz"><b>{['Users or Groups', 'Tasks to Delegate', 'Completing the Delegation of Control Wizard'][page]}</b><span>{['Select one or more users or groups to whom you want to delegate control.', 'You can select common tasks. The real list is longer: the tasks here are the ones that change who can take over what.', `You are about to delegate control of ${d.domain}/${unit}.`][page]}</span></div>
    {page === 0 && <><p className="cap">Selected users and groups:</p><div className="pickl">{who.map(x => <button key={x} aria-pressed={row === x} onClick={() => setRow(x)}><Pic n={r.get(x).kind} />{r.name(x)}</button>)}</div><div className="under"><button className="wb" data-first onClick={() => setPick(true)}>Add...</button><button className="wb" disabled={!row} onClick={() => { setWho(who.filter(x => x !== row)); setRow(null) }}>Remove</button></div></>}
    {page === 1 && <><p className="cap">Delegate the following common tasks:</p><div className="pickl">{A.TASKS.map((t, i) => <label key={t.text} className="chk"><input type="checkbox" checked={on.includes(i)} onChange={e => setOn(e.target.checked ? [...on, i] : on.filter(x => x !== i))} />{t.text}</label>)}</div></>}
    {page === 2 && <div className="sum"><p>The groups, users, or computers to which you have given control are:</p><ul>{who.map(x => <li key={x}>{r.name(x)}</li>)}</ul><p>You chose to delegate the following tasks:</p><ul>{on.map(i => <li key={i}>{A.TASKS[i]!.text}</li>)}</ul></div>}
    {pick && <Picker d={d} kinds={WHO} title="Select Users, Computers, or Groups" close={() => setPick(false)} done={x => setWho([...new Set([...who, x])])} />}
  </Dialog>
}

/** The exercise beside the console, and what the company looks like now. */
export function Coach() {
  const s = useState_(), e = EXERCISES.find(x => x.id === s.task), n = exposed(s.realm).filter(id => !s.d.people.find(p => p.id === id)?.service).length, all = s.d.people.filter(p => !p.disabled && !p.service).length, [said, setSaid] = useState(''), [wrong, setWrong] = useState(false), top = useRef<HTMLElement>(null)
  useEffect(() => { setSaid(''); setWrong(false); top.current?.scrollTo(0, 0) }, [s.task])
  const next = e && EXERCISES[EXERCISES.indexOf(e) + 1], done = !!e && s.done.includes(e.id) && (e.answer ? said === e.answer.is && !wrong : e.parts.every(p => p.ok(s.d, s.realm)))
  return <aside className={`coach ${e ? '' : 'all'}`} ref={top} aria-label="Exercises">
    {!e ? <><h2>Exercises</h2><p className="hint">{s.done.length ? `${s.done.length} of ${EXERCISES.length} solved.` : 'Each one is a request, as an administrator gets it. Or look around freely: nothing here can break.'}</p><ol className="exs">{EXERCISES.map((x, i) => <li key={x.id}><button onClick={() => act.exercise(x.id)}><span className={s.done.includes(x.id) ? 'ok' : ''}>{s.done.includes(x.id) ? <Icon n="tick" /> : i + 1}</span>{x.title}</button></li>)}</ol></>
      : <><button className="back" onClick={() => act.exercise(null)}>All exercises</button><h2>{e.title}</h2><p className="ask-it">{e.ask}</p>
        {e.parts.length > 0 && <ul className="needs" aria-live="polite">{e.parts.map(p => { const ok = p.ok(s.d, s.realm); return <li key={p.text} className={ok ? 'yes' : 'open'}>{ok ? <Icon n="tick" /> : <i className="ring" />}<span>{p.text}</span></li> })}</ul>}
        {e.answer && !done && <form className="give" onSubmit={x => { x.preventDefault(); if (said === e.answer!.is) act.finish(e.id); else setWrong(true) }}><label>{e.answer.ask}<select value={said} onChange={x => { setSaid(x.target.value); setWrong(false) }}><option value="">Choose an account</option>{[...s.d.people].sort((a, b) => a.name.localeCompare(b.name)).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label><button className="wide" disabled={!said}>Check</button>{wrong && <p className="bad" role="alert">Not the first one. Look further back.</p>}</form>}
        {done ? <div className="won" role="status"><b>Solved</b><p>{e.why}</p>{next && <button className="wide" onClick={() => act.exercise(next.id)}>Next: {next.title}</button>}</div>
          : <>{e.hints.slice(0, s.hints).map((h, i) => <p key={i} className="tip">{h}</p>)}{s.hints < e.hints.length && <button className="link" onClick={() => act.hint()}>{s.hints ? 'One more hint' : 'Show a hint'}</button>}</>}</>}
    <p className={`now-is ${n ? 'bad' : 'good'}`}><b>{n} of {all}</b> people could take over the company</p>
  </aside>
}
