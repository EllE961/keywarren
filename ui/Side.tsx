import { useRef, useState } from 'react'
import { DOMAIN, Mistake, RIGHTS, SIGNALS, type Kind, type Right } from '../core/design.ts'
import type { Edge } from '../core/engine.ts'
import { write } from '../core/file.ts'
import { WORDS } from '../core/words.ts'
import { act, EXAMPLES, realmNow, say, state, useState_ } from './store.ts'

const P: Record<string, string> = { down: 'M5 7l4 4 4-4', up: 'M5 11l4-4 4 4', undo: 'M6 4L3 7l3 3M3 7h7a4 4 0 0 1 0 8H7', redo: 'M12 4l3 3-3 3M15 7H8a4 4 0 0 0 0 8h3', fit: 'M3 7V3h4M11 3h4v4M15 11v4h-4M7 15H3v-4', plus: 'M9 3v12M3 9h12', file: 'M5 2h5l4 4v10H5zM10 2v4h4', help: 'M9 2.500a6.500 6.500 0 1 0 0 13a6.500 6.500 0 1 0 0-13M7 7.200c.2-2.600 4.200-2.300 4 .1-.1 1.300-2 1.500-2 2.900M9 12.600v.1', window: 'M2 3h14v12H2zM2 6.500h14M6.500 6.500V15', shield: 'M9 2l6 2v5c0 4-3 6-6 7-3-1-6-3-6-7V4z', play: 'M6 4l8 5-8 5z', pause: 'M6 4v10M12 4v10', cross: 'M4 4l10 10M14 4L4 14', tick: 'M3 10l4 4 8-9', again: 'M14 9a5 5 0 1 1-1.500-3.600M14 3v3h-3', eye: 'M2 9s3-5 7-5 7 5 7 5-3 5-7 5-7-5-7-5zM9 7a2 2 0 1 1 0 4 2 2 0 0 1 0-4z' }
export const Icon = ({ n }: { n: string }) => <svg className="i" viewBox="0 0 18 18" aria-hidden><path d={P[n]} /></svg>
const KIND: Record<Kind, string> = { person: 'Person', service: 'Service account', group: 'Group', computer: 'Computer', unit: 'Folder', policy: 'Policy', template: 'Certificate template', domain: 'The domain', adminTemplate: 'Permission template of protected administrators' }

export function Examples() {
  const s = useState_()
  return <aside className="menu" aria-label="Examples">{EXAMPLES.map(e => <button key={e.id} aria-current={e.d.name === s.d.name} onClick={() => act.open(e.id)}><b>{e.d.name}</b><span>{e.d.about}</span></button>)}</aside>
}
function List({ title, edges, side, none }: { title: string; edges: Edge[]; side: 'to' | 'from'; none: string }) {
  const r = realmNow(), [all, setAll] = useState(false), rows: { e: Edge; more: Edge[] }[] = [], by = new Map<string, { e: Edge; more: Edge[] }>()
  for (const e of edges) { const k = e.cause?.type === 'permission' ? `${e.step}/${e.from}/${JSON.stringify(e.cause)}` : ''; const o = k && side === 'to' ? by.get(k) : undefined; if (o) o.more.push(e); else { const x = { e, more: [] }; rows.push(x); if (k) by.set(k, x) } }
  const shown = all ? rows : rows.slice(0, 7), names = (m: Edge[]) => m.map(x => r.name(x.to)).join(', ')
  return <section><h3>{title}</h3>{!edges.length && <p className="hint">{none}</p>}<ul className="edges">{shown.map(({ e, more }, i) => <li key={i} title={more.length ? names([e, ...more]) : WORDS[e.step].does}><button onClick={() => e[side] !== DOMAIN && act.choose(e[side])}>{side === 'to' ? <>{WORDS[e.step].plain} <b>{r.name(e.to)}</b>{more.length > 0 && <> and <b>{more.length} more</b></>}</> : <><b>{r.name(e.from)}</b> {WORDS[e.step].plain} {r.name(e.to)}</>}</button>{e.cause && <button className="icon" title={WORDS[e.step].close} aria-label={`Take away: ${WORDS[e.step].plain} ${r.name(e.to)}${more.length ? ` and ${more.length} more` : ''}`} onClick={() => act.drop(e.cause!)}><Icon n="cross" /></button>}</li>)}</ul>{rows.length > 7 && <button className="link" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${rows.length}`}</button>}</section>
}
export function ThingPanel({ id, look }: { id: string; look: () => void }) {
  const s = useState_(), r = realmNow(s), t = r.things.get(id); if (!t) return null
  const far = r.distances().get(id), who = t.kind === 'person' || t.kind === 'service', out = (r.out.get(id) ?? []).filter(e => e.step !== 'Contains'), into = (r.into.get(id) ?? []).filter(e => e.step !== 'Contains')
  return <aside className="side" aria-label={t.name}>
    <div className="title"><div><h2>{t.name}</h2><p>{KIND[t.kind]}{t.unit && `, in ${t.unit}`}</p></div><button className="icon" title="Look closer" onClick={look}><Icon n="eye" /></button><button className="icon" title="Close (Esc)" onClick={() => act.choose(null)}><Icon n="cross" /></button></div>
    {id !== DOMAIN && <p className={`far ${far === undefined ? 'good' : 'bad'}`}>{far === undefined ? 'Outside the wall: no way to the top.' : far === 0 ? 'At the top: runs the domain.' : `${far} ${far === 1 ? 'step' : 'steps'} from taking over the company.`}</p>}
    {t.note && <p className="note">{t.note}</p>}
    {t.guarded && !t.built && <p className="hint">Protected: its permissions come from the administrators' template, not from its folder.</p>}
    {who && id !== s.start && !s.week && <button className="wide" onClick={() => { act.begin(id); act.choose(null) }}>Start from {t.name}</button>}
    <List key={id + 'o'} title="What it can do" edges={out} side="to" none="Nothing that takes over anything." /><List key={id + 'i'} title="Who can take it over" edges={into} side="from" none="Nobody has a direct way." />
    {!s.week && <Give on={id} />}
  </aside>
}
function Give({ on }: { on: string }) {
  const s = useState_(), [open, setOpen] = useState(false), [who, setWho] = useState(s.start), [right, setRight] = useState<Right>('GenericAll'), can = [...s.realm.things.values()].filter(t => ['person', 'service', 'group', 'computer'].includes(t.kind) && t.id !== on).sort((a, b) => a.name.localeCompare(b.name))
  if (!open) return <button className="link" onClick={() => setOpen(true)}>Give somebody a right over it</button>
  return <form className="give" onSubmit={e => { e.preventDefault(); act.give({ who, right, on }); setOpen(false) }}><label>Who<select value={who} onChange={e => setWho(e.target.value)}>{can.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label><label>Right<select value={right} onChange={e => setRight(e.target.value as Right)}>{RIGHTS.map(x => <option key={x} value={x}>{WORDS[x as keyof typeof WORDS]?.plain ?? (x === 'GetChanges' ? 'can copy the directory of' : 'can copy the passwords of')} ({x})</option>)}</select></label><button className="wide">Give it</button></form>
}
export function AddPanel() {
  const s = useState_(), [kind, setKind] = useState<'people' | 'groups' | 'computers'>('people'), [name, setName] = useState(''), [unit, setUnit] = useState(''), [group, setGroup] = useState(''), field = useRef<HTMLInputElement>(null)
  const add = () => { const base = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || kind; let id = base, n = 2; while (s.realm.things.has(id)) id = `${base}-${n++}`; act.change({ ...s.d, [kind]: [...s.d[kind], { id, name: name.trim(), ...(unit && { unit }), ...(group && { groups: [group] }) }] }, `${name.trim()} is there.`); setName(''); act.choose(id) }
  return <aside className="side" aria-label="Add"><h2>Add</h2><div className="tabs">{([['people', 'Person'], ['groups', 'Group'], ['computers', 'Computer']] as const).map(([k, n]) => <button key={k} aria-pressed={kind === k} onClick={() => { setKind(k); field.current?.focus() }}>{n}</button>)}</div>
    <form className="give" onSubmit={e => { e.preventDefault(); if (name.trim()) add() }}><label>Name<input ref={field} autoFocus value={name} onChange={e => setName(e.target.value)} /></label><label>Folder<select value={unit} onChange={e => setUnit(e.target.value)}><option value="">None</option>{s.d.units.map(u => <option key={u.path}>{u.path}</option>)}</select></label><label>Member of<select value={group} onChange={e => setGroup(e.target.value)}><option value="">No group</option>{[...s.realm.things.values()].filter(t => t.kind === 'group').map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label><button className="wide" disabled={!name.trim()}>Add</button></form>
    <p className="hint">Rights are given on the thing itself: choose it, then give somebody a right over it.</p></aside>
}
export function FilePanel() {
  const s = useState_(), [text, setText] = useState(() => write(s.d)), [wrong, setWrong] = useState(''), [own, setOwn] = useState(false), pick = useRef<HTMLInputElement>(null), [over, setOver] = useState(false)
  const take = async (l: FileList | null) => { if (!l?.length) return; try { await act.files([...l]); setText(write(state.d)); setWrong('') } catch (e) { setWrong((e as Error).message) } }
  return <aside className="side wider" aria-label="File"><h2>File</h2>
    <button className={`drop ${over ? 'over' : ''}`} onClick={() => pick.current?.click()} onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); void take(e.dataTransfer.files) }}><b>Open a file</b><span>A Keywarren file (.yaml), or what BloodHound's collector wrote about a domain (.zip or .json). It is read here in your browser and sent nowhere.</span></button>
    <input ref={pick} type="file" multiple hidden accept=".yaml,.yml,.json,.zip" onChange={e => { void take(e.target.files); e.target.value = '' }} />
    {wrong && <p className="bad wrong" role="alert">{wrong}</p>}
    {s.real && <><p className="note">{s.d.name}: {s.d.people.length} accounts, {s.d.groups.length} groups, {s.d.computers.length} computers. This browser forgets them when you close the page.</p>{s.notes.length > 0 && <ul className="notes">{s.notes.map(n => <li key={n}>{n}</li>)}</ul>}</>}
    <div className="row"><button className="wide soft" onClick={() => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([write(state.d)], { type: 'text/yaml' })); a.download = `${state.d.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.yaml`; a.click(); URL.revokeObjectURL(a.href) }}>Save as file</button><button className="wide soft" aria-expanded={own} onClick={() => { setText(write(state.d)); setOwn(!own) }}>Edit as text</button></div>
    {own && <><textarea spellCheck={false} value={text} onChange={e => { setText(e.target.value); setWrong('') }} aria-label="Directory as text" /><button className="wide" onClick={() => { try { act.load(text); say('Read.') } catch (e) { setWrong(e instanceof Mistake ? e.message : String(e)) } }}>Use this text</button></>}
  </aside>
}
const ANSWERS: [number, string][] = [[15, '15 minutes'], [45, '45 minutes'], [60, 'an hour'], [240, '4 hours'], [1440, 'a day']]
const SIGN: Record<string, string> = { 'password reset': 'Password resets', 'new member': 'New members in groups', 'changed object': 'Changed permissions and objects', 'directory copy': 'Copies of the directory', certificate: 'Certificates given out', 'administrator sign-in': 'Administrator sign-ins on computers', 'service ticket': 'Unusual service tickets', 'password read': 'Local passwords that are read' }
export function Watching() {
  const s = useState_(), w = s.d.watch ?? { signals: [], answer: 60 }, put = (x: typeof w) => act.change({ ...s.d, watch: x })
  return <><h3>What the defenders watch</h3><p className="hint">An alarm locks the account that caused it, once somebody has answered.</p>
    <ul className="watch">{SIGNALS.map(x => <li key={x}><label><input type="checkbox" checked={w.signals.includes(x)} onChange={e => put({ ...w, signals: e.target.checked ? [...w.signals, x] : w.signals.filter(y => y !== x) })} />{SIGN[x]}</label></li>)}</ul>
    <label className="answer-in">They answer within <select value={w.answer} onChange={e => put({ ...w, answer: Number(e.target.value) })}>{!ANSWERS.some(a => a[0] === w.answer) && <option value={w.answer}>{w.answer} minutes</option>}{ANSWERS.map(([n, t]) => <option key={n} value={n}>{t}</option>)}</select></label>
    {s.now && <div className="odds" aria-busy={s.thinking}><ul className="ends">{([['the company falls', s.now.falls, 'lost'], ['the intruder is thrown out', s.now.caught, 'safe'], ['the intruder stays inside, but gets no further', Math.max(0, 1 - Math.round(s.now.falls * 100) / 100 - Math.round(s.now.caught * 100) / 100), 'held']] as const).map(([t, x, c]) => <li key={t}><b>{Math.round(x * 100)}</b><span className="rail"><i className={c} style={{ width: `${x * 100}%` }} /></span><small>{t}</small></li>)}</ul><p className="hint">Out of 100 weeks, starting from {s.realm.name(s.start)}.</p></div>}</>
}
