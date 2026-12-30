/** The Properties window. Changes are made on a copy, and count only after OK or Apply, as in the real one. */
import { useMemo, useState } from 'react'
import * as A from '../core/admin.ts'
import { ADMIN_TEMPLATE, DOMAIN, type Directory, type Permission, type Right } from '../core/design.ts'
import { Realm } from '../core/engine.ts'
import { isAdvanced, WHO } from './Console.tsx'
import { act, useState_ } from './store.ts'
import { Dialog, List, Message, Pic, Picker, short, Tabs, type Row } from './Windows.tsx'

type Draft = { d: Directory; r: Realm; id: string; put: (d: Directory) => void }
export function Properties({ id, close, go }: { id: string; close: () => void; go: (id: string) => void }) {
  const { d: now } = useState_(), [d, put] = useState(now), r = useMemo(() => new Realm(d), [d]), t = r.get(id), adv = isAdvanced() || t.kind === 'template', dirty = d !== now
  const tabs = ['General', ...(t.kind === 'person' || t.kind === 'service' ? ['Account', 'Member Of'] : t.kind === 'group' ? ['Members', 'Member Of'] : t.kind === 'computer' ? ['Member Of', 'Delegation', 'LAPS'] : t.kind === 'template' ? ['Extensions', 'Subject Name', 'Issuance Requirements'] : []), ...(adv ? ['Security'] : [])], [tab, setTab] = useState(tabs[0]!)
  const save = () => { if (dirty) act.change(d) }, x: Draft = { d, r, id, put }, first = t.kind === 'domain' ? d.domain : t.name
  return <Dialog title={`${first} Properties`} icon={t.kind} close={close} foot={<><button className="wb def" onClick={() => { save(); close() }}>OK</button><button className="wb" onClick={close}>Cancel</button><button className="wb" disabled={!dirty} onClick={() => { save(); put(act.current()) }}>Apply</button></>}>
    <Tabs all={tabs} now={tab} go={setTab} /><div className="page" role="tabpanel">
      {tab === 'General' && <General {...x} adv={adv} />}{tab === 'Account' && <Account {...x} />}{tab === 'Member Of' && <MemberOf {...x} go={go} />}{tab === 'Members' && <Members {...x} go={go} />}
      {tab === 'Delegation' && <Delegation {...x} />}{tab === 'LAPS' && <Laps {...x} />}{tab === 'Subject Name' && <Subject {...x} />}{tab === 'Issuance Requirements' && <Issuance {...x} />}{tab === 'Extensions' && <Extensions {...x} />}{tab === 'Security' && <Security {...x} />}
    </div></Dialog>
}
function General({ d, r, id, put, adv }: Draft & { adv: boolean }) {
  const t = r.get(id), plain = ['person', 'service', 'group', 'computer'].includes(t.kind), note = (v: string) => plain ? put(A.change(d, id, { note: v })) : t.kind === 'unit' ? put({ ...d, units: d.units.map(u => u.path === id ? { ...u, note: v || undefined } : u) }) : undefined
  return <><div className="head"><Pic n={t.kind} /><b>{t.name}</b></div>
    {!t.built && plain && <label className="field"><span>{t.kind === 'group' ? 'Group name:' : t.kind === 'computer' ? 'Computer name:' : 'Display name:'}</span><input value={t.name} onChange={e => put(A.change(d, id, { name: e.target.value || t.id }))} /></label>}
    {(plain || t.kind === 'unit') && <label className="field"><span>Description:</span><input value={t.note ?? ''} onChange={e => note(e.target.value)} /></label>}
    {t.kind === 'group' && <><div className="field"><span>Group scope:</span><output>Global</output></div><div className="field"><span>Group type:</span><output>Security</output></div></>}
    {t.kind === 'computer' && <div className="field"><span>Role:</span><output>{{ workstation: 'Workstation', server: 'Member server', controller: 'Domain controller' }[t.computer?.role ?? 'workstation']}</output></div>}
    {t.kind === 'domain' && <div className="field"><span>Domain name (pre-Windows 2000):</span><output>{short(d)}</output></div>}
    {id === ADMIN_TEMPLATE && <p className="cap">Its permissions are copied to every protected account and group, every 60 minutes by default. Look at the Security tab.</p>}
    {t.kind === 'template' && t.note && <p className="cap">{t.note}</p>}
    {t.guarded && <p className="cap">This object is protected: it is a member of an administrative group, so its permissions come from AdminSDHolder.</p>}
    {!adv && <p className="where">Who may change this object is on the Security tab. It appears when View, Advanced Features is on.</p>}</>
}
function Account({ d, r, id, put }: Draft) {
  const p = r.get(id).person!, pw = p.service ? { weak: 'Short and old. It can be guessed.', strong: 'Long and random.', managed: 'Managed by the domain, and changed by itself.' }[p.password ?? 'strong'] : null
  return <><div className="field"><span>User logon name:</span><output>{id}@{d.domain}</output></div><div className="field"><span>User logon name (pre-Windows 2000):</span><output>{short(d)}\{id}</output></div><fieldset><legend>Account options</legend><label className="chk"><input type="checkbox" checked={!!p.disabled} onChange={e => put(A.change(d, id, { disabled: e.target.checked }))} />Account is disabled</label></fieldset>{pw && <div className="field"><span>Password of this service:</span><output>{pw}</output></div>}</>
}
const Row_ = (r: Realm, x: string, d: Directory): Row => ({ id: x, icon: r.get(x).kind, off: r.get(x).person?.disabled, cells: [r.name(x), `${d.domain}/${r.get(x).unit ?? (r.get(x).kind === 'computer' ? 'Computers' : 'Users')}`] })
function MemberOf({ d, r, id, put, go }: Draft & { go: (id: string) => void }) {
  const [row, setRow] = useState<string | null>(null), [pick, setPick] = useState(false), [bad, setBad] = useState(''), all = [...d.people, ...d.groups, ...d.computers].find(x => x.id === id)?.groups ?? [], t = r.get(id), std = t.kind === 'computer' ? 'domain-computers' : t.kind === 'group' ? null : 'domain-users'
  return <><p className="cap">Member of:</p><List label="Member of" cols={['Name', 'Active Directory Domain Services Folder']} rows={[...(std ? [{ ...Row_(r, std, d), faint: true }] : []), ...all.filter(g => g !== std).map(g => Row_(r, g, d))]} chosen={row} choose={setRow} open={go} none="No group." />
    <div className="under"><button className="wb" onClick={() => setPick(true)}>Add...</button><button className="wb" disabled={!row || row === std} onClick={() => { put(A.leave(d, id, row!)); setRow(null) }}>Remove</button></div>{std && <p className="where">Primary group: {r.name(std)}. Everybody stays in it.</p>}
    {pick && <Picker d={d} kinds={['group']} title="Select Groups" close={() => setPick(false)} done={g => A.loops(r, id, g) ? setBad(`${r.name(g)} is already inside ${t.name}.`) : put(A.join(d, id, g))} />}{bad && <Message title="Active Directory Domain Services" text={bad} close={() => setBad('')} />}</>
}
function Members({ d, r, id, put, go }: Draft & { go: (id: string) => void }) {
  const [row, setRow] = useState<string | null>(null), [pick, setPick] = useState(false), [bad, setBad] = useState(''), all = [...d.people, ...d.groups, ...d.computers].filter(x => x.groups?.includes(id)).map(x => x.id), every = id === 'domain-users' || id === 'domain-computers'
  if (every) return <p className="cap">Every {id === 'domain-users' ? 'user' : 'computer'} of the domain is a member of this group.</p>
  return <><p className="cap">Members:</p><List label="Members" cols={['Name', 'Active Directory Domain Services Folder']} rows={all.map(x => Row_(r, x, d))} chosen={row} choose={setRow} open={go} none="This group has no members." /><div className="under"><button className="wb" onClick={() => setPick(true)}>Add...</button><button className="wb" disabled={!row} onClick={() => { put(A.leave(d, row!, id)); setRow(null) }}>Remove</button></div>
    {pick && <Picker d={d} kinds={WHO} title="Select Users, Contacts, Computers, Service Accounts, or Groups" close={() => setPick(false)} done={x => A.loops(r, x, id) ? setBad(`${r.name(x)} cannot be added: ${r.name(id)} is already inside it.`) : put(A.join(d, x, id))} />}{bad && <Message title="Active Directory Domain Services" text={bad} close={() => setBad('')} />}</>
}
function Delegation({ d, r, id, put }: Draft) {
  const l = r.get(id).computer!.actsFor ?? [], [row, setRow] = useState<string | null>(null), [pick, setPick] = useState(false)
  return <><p className="cap">Delegation is a security-sensitive operation. It allows services to act on behalf of another user.</p><label className="chk"><input type="radio" readOnly checked={!l.length} onChange={() => { let n = d; for (const x of l) n = A.take(n, id, 'actsFor', x); put(n) }} />Do not trust this computer for delegation</label><label className="chk"><input type="radio" readOnly checked={l.length > 0} onChange={() => setPick(true)} />Trust this computer for delegation to specified services only</label>
    <List label="Services" cols={['Computer', 'Service Type']} rows={l.map(x => ({ id: x, icon: 'computer', cells: [r.name(x), 'cifs'] }))} chosen={row} choose={setRow} none="None." /><div className="under"><button className="wb" onClick={() => setPick(true)}>Add...</button><button className="wb" disabled={!row} onClick={() => { put(A.take(d, id, 'actsFor', row!)); setRow(null) }}>Remove</button></div>{pick && <Picker d={d} kinds={['computer']} title="Select Computers" close={() => setPick(false)} done={x => x !== id && put(A.put(d, id, 'actsFor', x))} />}</>
}
function Laps({ d, r, id, put }: Draft) {
  const on = !!r.get(id).computer!.laps
  return <><p className="cap">LAPS gives the local administrator of each computer a password of its own, keeps it in the directory, and changes it regularly.</p><label className="chk"><input type="checkbox" checked={on} onChange={e => put(A.change(d, id, { laps: e.target.checked }))} />The password of this computer is kept in the directory</label><p className="where">{on ? 'Whoever may read it is on the Security tab, as Read msLAPS-Password. ' : ''}On a real server a policy switches this on for whole folders, not a box in this window.</p></>
}
function Subject({ d, id, put }: Draft) {
  const t = d.templates.find(x => x.id === id)!
  return <><label className="chk"><input type="radio" checked={!!t.anyName} onChange={() => put(A.template(d, id, { anyName: true }))} />Supply in the request</label>{t.anyName && t.signIn && !t.approval && <p className="warnbox">Whoever may enroll can ask for a certificate in any name, and sign in with it. Nobody has to approve it.</p>}<label className="chk"><input type="radio" checked={!t.anyName} onChange={() => put(A.template(d, id, { anyName: false }))} />Build from this Active Directory information</label><p className="where">Then the name on the certificate is always the name of the one who asks.</p></>
}
function Issuance({ d, id, put }: Draft) { const t = d.templates.find(x => x.id === id)!; return <fieldset><legend>Require the following for enrollment</legend><label className="chk"><input type="checkbox" checked={!!t.approval} onChange={e => put(A.template(d, id, { approval: e.target.checked }))} />CA certificate manager approval</label></fieldset> }
function Extensions({ d, id, put }: Draft) { const t = d.templates.find(x => x.id === id)!; return <><p className="cap">Application Policies say what the certificate may be used for.</p><label className="chk"><input type="checkbox" checked={!!t.signIn} onChange={e => put(A.template(d, id, { signIn: e.target.checked }))} />Client Authentication</label><p className="where">With it, the certificate can be used to sign in.</p></> }

/** Who may do what to this object. */
function Security({ d, r, id, put }: Draft) {
  const t = r.get(id), tpl = d.templates.find(x => x.id === id), all = r.entries(id), [extra, setExtra] = useState<string[]>([]), names = [...new Set([...all.map(e => e.p.who), ...tpl?.enroll ?? [], ...extra])], [who, setWho] = useState('domain-admins'), [pick, setPick] = useState(false), [adv, setAdv] = useState(false), [bad, setBad] = useState(''), wide = t.kind === 'unit' || t.kind === 'domain'
  const mine = all.filter(e => e.p.who === who && e.p.right !== 'Owns'), plain = (e: typeof mine[number]) => e.far > 0 || !wide || !e.p.only, rights = A.accessOf(t.kind), fixed = who === 'domain-admins'
  const state = (x: Right, deny: boolean) => { const l = mine.filter(e => !!e.p.deny === deny && plain(e) && (e.p.right === x || e.p.right === 'GenericAll')); return { on: l.length > 0, from: l.length > 0 && l.every(e => e.far > 0) } }
  const turn = (x: Right, deny: boolean, on: boolean) => {
    const p = (right: Right): Permission => ({ who, right, on: id, ...(deny && { deny: true }) }), direct = mine.filter(e => !e.far && !!e.p.deny === deny && plain(e))
    if (on) return put(A.grant(d, p(x)))
    const whole = direct.find(e => e.p.right === 'GenericAll'); let n = A.revoke(d, ...direct.filter(e => x === 'GenericAll' || e.p.right === x || e === whole).map(e => e.at))
    if (whole && x !== 'GenericAll') n = A.grant(n, ...rights.filter(y => y !== x && y !== 'GenericAll').map(p)); put(n)
  }
  const drop = () => { if (mine.some(e => e.far > 0)) return setBad(`You can't remove ${r.name(who)} because this object is inheriting permissions from its parent. Remove them on ${from(r, mine.find(e => e.far > 0)!.p.on, d)}.`); let n = A.revokeAll(d, who, id); if (tpl) n = A.template(n, id, { enroll: tpl.enroll.filter(x => x !== who) }); put(n); setExtra(extra.filter(x => x !== who)); setWho('domain-admins') }
  if (t.guarded) return <><p className="warnbox">{t.name} is protected. Its permissions are copied from AdminSDHolder every 60 minutes by default, so a change made here would not last.</p><p className="cap">Change them once for all protected objects: System, AdminSDHolder, Properties, Security.</p><Entries {...{ d, r, id, put }} fixed /></>
  return <><p className="cap">Group or user names:</p><div className="pickl whol" role="listbox" aria-label="Group or user names">{['domain-admins', ...names.filter(x => x !== 'domain-admins')].map(x => <button key={x} role="option" aria-selected={who === x} onClick={() => setWho(x)}><Pic n={r.get(x).kind} />{r.name(x)} <small>({short(d)}\{r.name(x)})</small></button>)}</div>
    <div className="under end"><button className="wb" onClick={() => setPick(true)}>Add...</button><button className="wb" disabled={fixed} onClick={drop}>Remove</button></div>
    <table className="perm" aria-label={`Permissions for ${r.name(who)}`}><thead><tr><th>Permissions for {r.name(who)}</th><th>Allow</th><th>Deny</th></tr></thead><tbody>
      {rights.map(x => { const yes = state(x, false), no = state(x, true); return <tr key={x}><td>{A.ACCESS[x]}</td><td><input type="checkbox" aria-label={`Allow ${A.ACCESS[x]}`} checked={fixed || yes.on} disabled={fixed || yes.from} onChange={e => turn(x, false, e.target.checked)} /></td><td><input type="checkbox" aria-label={`Deny ${A.ACCESS[x]}`} checked={no.on} disabled={fixed || no.from} onChange={e => turn(x, true, e.target.checked)} /></td></tr> })}
      {tpl && <tr><td>Enroll</td><td><input type="checkbox" aria-label="Allow Enroll" checked={fixed || tpl.enroll.includes(who)} disabled={fixed} onChange={e => put(A.template(d, id, { enroll: e.target.checked ? [...tpl.enroll, who] : tpl.enroll.filter(x => x !== who) }))} /></td><td /></tr>}
      {wide && <tr><td>Special permissions</td><td><input type="checkbox" aria-label="Allow Special permissions" checked={mine.some(e => !plain(e) && !e.p.deny)} disabled readOnly /></td><td><input type="checkbox" aria-label="Deny Special permissions" checked={mine.some(e => !plain(e) && !!e.p.deny)} disabled readOnly /></td></tr>}
    </tbody></table><div className="adv"><span>For special permissions or advanced settings, click Advanced.</span><button className="wb" onClick={() => setAdv(true)}>Advanced</button></div>
    {pick && <Picker d={d} kinds={WHO} title="Select Users, Computers, Service Accounts, or Groups" close={() => setPick(false)} done={x => { setExtra([...extra, x]); setWho(x) }} />}{bad && <Message title="Windows Security" text={bad} close={() => setBad('')} />}{adv && <Advanced {...{ d, r, id, put }} close={() => setAdv(false)} />}</>
}
const from = (r: Realm, on: string, d: Directory) => on === DOMAIN ? d.domain : r.name(on)
function Entries({ d, r, id, put, fixed }: Draft & { fixed?: boolean }) {
  const t = r.get(id), [row, setRow] = useState<string | null>(null), [add, setAdd] = useState(false), all = r.entries(id).filter(e => e.p.right !== 'Owns'), one = all.find(e => String(e.at) === row)
  return <><p className="cap">Permission entries:</p><List label="Permission entries" cols={['Type', 'Principal', 'Access', 'Inherited from', 'Applies to']} rows={[{ id: 'da', faint: true, icon: 'group', cells: ['Allow', 'Domain Admins', 'Full control', 'None', 'This object only'] }, ...all.map(e => ({ id: String(e.at), icon: r.get(e.p.who).kind, cells: [e.p.deny ? 'Deny' : 'Allow', r.name(e.p.who), A.ACCESS[e.p.right], fixed ? 'AdminSDHolder' : e.far ? from(r, e.p.on, d) : 'None', A.applies(e.p, r.get(e.p.on).kind)] }))]} chosen={row} choose={setRow} />
    {!fixed && <div className="under"><button className="wb" onClick={() => setAdd(true)}>Add</button><button className="wb" disabled={!one || one.far > 0} onClick={() => { put(A.revoke(d, one!.at)); setRow(null) }}>Remove</button>{one && one.far > 0 && <span className="where">Inherited. Remove it on {from(r, one.p.on, d)}.</span>}</div>}{add && <Entry {...{ d, r, id, put }} close={() => setAdd(false)} kindWide={t.kind === 'unit' || t.kind === 'domain'} />}</>
}
function Entry({ d, r, id, put, close, kindWide }: Draft & { close: () => void; kindWide: boolean }) {
  const [who, setWho] = useState(''), [pick, setPick] = useState(false), [deny, setDeny] = useState(false), [to, setTo] = useState(''), [on, setOn] = useState<Right[]>([]), t = r.get(id)
  return <Dialog title={`Permission Entry for ${from(r, id, d)}`} wide close={close} foot={<><button className="wb def" disabled={!who || !on.length} onClick={() => { put(A.grant(d, ...on.map(right => ({ who, right, on: id, ...(deny && { deny: true }), ...(to === 'here' ? { here: true } : to ? { only: to as 'people' } : {}) })))); close() }}>OK</button><button className="wb" onClick={close}>Cancel</button></>}>
    <div className="field"><span>Principal:</span><output>{who && r.name(who)}</output><button className="wl" data-first onClick={() => setPick(true)}>Select a principal</button></div><label className="field"><span>Type:</span><select value={deny ? 'd' : 'a'} onChange={e => setDeny(e.target.value === 'd')}><option value="a">Allow</option><option value="d">Deny</option></select></label>
    {kindWide && <label className="field"><span>Applies to:</span><select value={to} onChange={e => setTo(e.target.value)}><option value="">This object and all descendant objects</option><option value="here">This object only</option><option value="people">Descendant User objects</option><option value="groups">Descendant Group objects</option><option value="computers">Descendant Computer objects</option></select></label>}
    <p className="cap">Permissions:</p><div className="grid2">{A.accessOf(t.kind).map(x => <label key={x} className="chk"><input type="checkbox" checked={on.includes(x)} onChange={e => setOn(e.target.checked ? [...on, x] : on.filter(y => y !== x))} />{A.ACCESS[x]}</label>)}</div>{pick && <Picker d={d} kinds={WHO} title="Select User, Computer, Service Account, or Group" close={() => setPick(false)} done={setWho} />}</Dialog>
}
function Advanced({ d, r, id, put, close }: Draft & { close: () => void }) {
  const [tab, setTab] = useState('Permissions'), [own, setOwn] = useState(false), [pick, setPick] = useState(false), [who, setWho] = useState(''), t = r.get(id), owner = d.permissions.find(p => p.on === id && p.right === 'Owns')?.who ?? 'domain-admins', wide = t.kind === 'unit' || t.kind === 'domain'
  return <Dialog title={`Advanced Security Settings for ${from(r, id, d)}`} wide="more" close={close} foot={<button className="wb def" onClick={close}>OK</button>}><div className="field"><span>Owner:</span><output>{r.name(owner)} ({short(d)}\{r.name(owner)})</output><button className="wl" onClick={() => setOwn(true)}>Change</button></div>
    <Tabs all={['Permissions', 'Effective Access']} now={tab} go={setTab} /><div className="page">{tab === 'Permissions' ? <Entries {...{ d, r, id, put }} /> : <><p className="cap">Effective Access shows what somebody really may do here, through all groups, and after everything that is denied.</p><div className="field"><span>User/Group:</span><output>{who && r.name(who)}</output><button className="wl" onClick={() => setPick(true)}>Select a user</button></div>
      {who && wide && <p className="where">For a folder, this looks at the accounts inside it.</p>}{who && <ul className="eff">{A.accessOf(t.kind).filter(x => !wide || ['GenericAll', 'WriteDacl', 'WriteOwner', 'ForceChangePassword'].includes(x) || t.kind === 'domain').map(x => { const ok = r.token.get(who)!.has('domain-admins') || r.holds({ who, right: x, on: id }); return <li key={x} className={ok ? 'yes' : 'no'}><i>{ok ? '✓' : '✕'}</i>{A.ACCESS[x]}</li> })}</ul>}</>}</div>
    {own && <Picker d={d} kinds={WHO} title="Select User, Computer, Service Account, or Group" close={() => setOwn(false)} done={x => put(A.own(d, x, id))} />}{pick && <Picker d={d} kinds={WHO} title="Select User, Computer, Service Account, or Group" close={() => setPick(false)} done={setWho} />}</Dialog>
}
