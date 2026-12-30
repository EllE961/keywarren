/** The hill. The domain is at the top, and every terrace further down is one more step away from it. */
import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { DOMAIN } from '../core/design.ts'
import { WORDS } from '../core/words.ts'
import type { Edge } from '../core/engine.ts'
import { heightOf, layout, RINGS, shown, STEP, terraces, TOP, WALL, type Layout } from './layout.ts'
import { act, moment, realmNow, state, subscribe, tick, type Moment, type State } from './store.ts'

const C = { sky: '#BFD0D8', plain: '#D3DDE0', clay: ['#F2C9A8', '#E9B38F', '#E09E79', '#D68A66', '#CB7756', '#BE6648', '#B0573C', '#A14A32'], wall: '#F4EDE4', brass: '#E8AE3C', ink: '#3C1A78', inkLit: '#6B35D6', person: '#FBF7F1', service: '#F3C64B', group: '#2E6F73', computer: '#33434D', policy: '#8A5A9E', template: '#D9563F', unit: '#5E7F52', locked: '#8E979B', way: '#3C1A78', alarm: '#FFC400' }
const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), smooth = (x: number) => x * x * (3 - 2 * x)

interface Piece { id: string; kind: string; now: T.Vector3; from: T.Vector3; to: T.Vector3; t: number; mix: number; size: number }
function terrace(inner: number, outer: number, h: number) {
  const s = new T.Shape(); s.absarc(0, 0, outer - .09, 0, Math.PI * 2); if (inner > 0) { const p = new T.Path(); p.absarc(0, 0, inner, 0, Math.PI * 2, true); s.holes.push(p) }
  const g = new T.ExtrudeGeometry(s, { depth: h - .09, bevelEnabled: true, bevelSize: .09, bevelThickness: .09, bevelSegments: 3, curveSegments: 128 }); g.rotateX(-Math.PI / 2); return g
}
/** The shapes are plain pieces of a board game, told apart by outline first and colour second. */
function shapes(): Record<string, T.BufferGeometry[]> {
  const at = (g: T.BufferGeometry, y: number, x = 0, z = 0) => g.translate(x, y, z), cone = (a: number, b: number, h: number) => new T.CylinderGeometry(a, b, h, 28)
  const lathe = (p: [number, number][]) => new T.LatheGeometry(new T.SplineCurve(p.map(([x, y]) => new T.Vector2(x, y))).getPoints(14), 22)
  return {
    person: [lathe([[0, 0], [.36, 0], [.38, .06], [.3, .16], [.2, .42], [.17, .5], [.0, .5]]), at(new T.SphereGeometry(.23, 20, 14), .68)],
    service: [at(cone(.36, .36, .16), .08), at(cone(.24, .24, .34), .33), at(cone(.33, .33, .1), .55), at(new T.TorusGeometry(.2, .05, 10, 24).rotateX(Math.PI / 2), .62)],
    group: [at(cone(.5, .5, .13), .065), at(cone(.5, .5, .13), .25), at(cone(.5, .5, .13), .435)],
    computer: [at(new RoundedBoxGeometry(.56, .08, .4, 2, .03), .04), at(new RoundedBoxGeometry(.1, .2, .08, 2, .02), .16), at(new RoundedBoxGeometry(.78, .5, .09, 3, .04), .5)],
    server: [at(new RoundedBoxGeometry(.62, 1.1, .56, 3, .06), .55)],
    controller: [at(new RoundedBoxGeometry(.72, 1.3, .64, 3, .06), .65)],
    policy: [at(new RoundedBoxGeometry(.62, .82, .1, 3, .04).rotateX(-.22), .46), at(new RoundedBoxGeometry(.5, .07, .34, 2, .03), .035)],
    template: [at(new RoundedBoxGeometry(.86, .58, .08, 3, .03).rotateX(-.3), .4), at(cone(.13, .13, .06).rotateX(Math.PI / 2 - .3), .3, .22, .12)],
    unit: [at(new RoundedBoxGeometry(.78, .5, .16, 3, .05), .28), at(new RoundedBoxGeometry(.32, .16, .16, 3, .05), .56, -.2)],
    adminTemplate: [at(new T.OctahedronGeometry(.42), .5)],
  }
}
export class Scene {
  private r: T.WebGLRenderer; private s = new T.Scene(); private cam = new T.PerspectiveCamera(30, 1, 1, 520); private orbit: OrbitControls
  private kinds = new Map<string, { meshes: T.InstancedMesh[]; ids: string[] }>(); private pieces = new Map<string, Piece>(); private geo = shapes()
  private lay!: Layout; private web = new T.Group(); private ways = new T.Group(); private marks = new T.Group(); private keep = new T.Group(); private names: HTMLDivElement; private tags = new Map<string, HTMLElement>()
  private beads: { curve: T.Curve<T.Vector3>; mesh: T.Mesh; off: number }[] = []; private drop: T.Mesh; private ping: T.Mesh; private rays: T.Mesh; private last = performance.now(); private old: State | null = null; private oldRealm: unknown; private busy = 0
  private fly: { t: number; a: T.Vector3; b: T.Vector3; c: T.Vector3; d: T.Vector3 } | null = null; private glow = 0; private m: Moment | null = null; private still = matchMedia('(prefers-reduced-motion: reduce)').matches; private lamp!: T.PointLight
  private wall = new T.Group(); private sun!: T.DirectionalLight; private air!: T.HemisphereLight; private night = 0; private sig = ''
  constructor(private box: HTMLElement) {
    this.r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: location.search.includes('film') }); this.r.setPixelRatio(Math.min(devicePixelRatio, 2)); this.r.shadowMap.enabled = true; this.r.shadowMap.type = T.PCFShadowMap; this.r.toneMapping = T.NeutralToneMapping; this.r.toneMappingExposure = 1.02
    box.append(this.r.domElement); this.names = document.createElement('div'); this.names.className = 'names'; box.append(this.names)
    const { s, cam } = this; s.background = new T.Color(C.sky); s.fog = new T.Fog(C.sky, 90, 190)
    s.environment = new T.PMREMGenerator(this.r).fromScene(new RoomEnvironment(), .04).texture; s.environmentIntensity = .42
    const sun = this.sun = new T.DirectionalLight('#FFF0DC', 2.5); sun.position.set(-34, 42, 20); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); Object.assign(sun.shadow.camera, { left: -42, right: 42, top: 42, bottom: -42, near: 5, far: 130 }); sun.shadow.radius = 4; sun.shadow.normalBias = .04; this.air = new T.HemisphereLight('#DCEBF3', '#C98A68', .75); s.add(sun, this.air)
    this.hill(); s.add(this.web, this.ways, this.marks)
    this.drop = new T.Mesh(new T.SphereGeometry(.3, 24, 18), new T.MeshStandardMaterial({ color: C.inkLit, emissive: C.inkLit, emissiveIntensity: .9, roughness: .25 })); this.drop.visible = false; this.drop.castShadow = true
    this.ping = new T.Mesh(new T.RingGeometry(.9, 1, 48).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: C.alarm, transparent: true, depthWrite: false })); this.ping.visible = false
    this.rays = new T.Mesh(new T.RingGeometry(.62, .74, 40).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#17212B' })); this.rays.visible = false; s.add(this.drop, this.ping, this.rays)
    cam.position.set(0, 46, 62); this.orbit = new OrbitControls(cam, this.r.domElement); Object.assign(this.orbit, { enableDamping: true, dampingFactor: .08, maxPolarAngle: 1.36, minDistance: 9, maxDistance: 260 }); this.orbit.target.set(0, 2.4, 1.5)
    this.orbit.addEventListener('start', () => { this.fly = null })
    new ResizeObserver(() => this.size()).observe(box); this.size(true); this.hands()
    subscribe(() => this.read()); this.read(); this.r.setAnimationLoop(() => this.frame())
  }
  private hill() {
    const ground = new T.Mesh(new T.CircleGeometry(150, 96).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: C.plain, roughness: .95 })); ground.receiveShadow = true; this.s.add(ground); this.s.add(this.wall)
    this.castle()
  }
  private land() {
    empty(this.wall)
    for (let i = 0; i <= RINGS; i++) { const outer = TOP + i * STEP, h = heightOf(i), m = new T.Mesh(terrace(0, outer, h), new T.MeshStandardMaterial({ color: C.clay[Math.round((RINGS - i) / RINGS * 7)], roughness: .82 })); m.castShadow = m.receiveShadow = true; this.wall.add(m) }
    // the wall between those who can and those who cannot
    const stone = new T.MeshStandardMaterial({ color: C.wall, roughness: .7 }), n = Math.round(WALL * 2.45) * 2, w = new T.InstancedMesh(new RoundedBoxGeometry(Math.PI * 2 * WALL / n * .93, .8, .5, 2, .07), stone, n), q = new T.Quaternion()
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; q.setFromAxisAngle(v(0, 1, 0), Math.PI / 2 - a); w.setMatrixAt(i, new T.Matrix4().compose(v(Math.cos(a) * WALL, i % 2 ? .4 : .52, Math.sin(a) * WALL), q, v(1, 1, 1))) }
    w.castShadow = w.receiveShadow = true; this.wall.add(w)
    this.keep.position.y = heightOf(0); this.lamp.position.y = heightOf(0) + 4
  }
  private castle() {
    const brass = new T.MeshStandardMaterial({ color: C.brass, metalness: .85, roughness: .28, emissive: C.brass, emissiveIntensity: .06 }), k = this.keep, add = (g: T.BufferGeometry, y: number, x = 0, z = 0) => { const m = new T.Mesh(g, brass); m.position.set(x, y, z); m.castShadow = true; m.userData.id = DOMAIN; k.add(m) }
    add(new T.CylinderGeometry(1.15, 1.3, .3, 48), .15); add(new T.CylinderGeometry(.82, .92, 1.7, 48), 1.1); add(new T.CylinderGeometry(1.06, .86, .32, 48), 2.05); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; add(new T.BoxGeometry(.3, .34, .3).rotateY(-a), 2.36, Math.cos(a) * .88, Math.sin(a) * .88) }
    const hole = new T.MeshBasicMaterial({ color: '#4A2A08' }), h1 = new T.Mesh(new T.CircleGeometry(.17, 24), hole), h2 = new T.Mesh(new T.PlaneGeometry(.15, .42), hole); h1.position.set(0, 1.34, .9); h2.position.set(0, 1.08, .91); k.add(h1, h2)
    this.s.add(k); this.lamp = new T.PointLight(C.inkLit, 0, 30, 1.6); this.s.add(this.lamp)
  }
  private home() { const wide = this.box.clientWidth / this.box.clientHeight, e = this.lay?.edge ?? 32, far = Math.max(1, 1.62 / wide) * e * 2.86; return v(0, far * .62, far * .86) }
  private size(first = false) { const w = this.box.clientWidth, h = this.box.clientHeight; if (!w || !h) return; this.r.setSize(w, h); this.cam.aspect = w / h; const aside = w > 900 ? Math.min(180, w * .105) : 0; this.cam.setViewOffset(w, h, -aside, w > 900 ? 40 : state.panel || state.week ? h * .2 : -h * .12, w, h); if (first) this.cam.position.copy(this.home()) }
  /** Where a piece is on the screen. */
  pixel(id: string): [number, number] { const p = (id === DOMAIN ? v(0, heightOf(0) + 1.2, 0) : this.pieces.get(id)!.now.clone().add(v(0, .5, 0))).project(this.cam); return [(p.x + 1) / 2 * this.box.clientWidth, (1 - p.y) / 2 * this.box.clientHeight] }
  view(id?: string) {
    const p = id ? this.pieces.get(id)?.to : null, target = p ? p.clone().add(v(0, .6, 0)) : v(0, 2.4, 1.5), from = p ? target.clone().add(this.cam.position.clone().sub(this.orbit.target).setLength(26)) : this.home()
    if (this.still) { this.cam.position.copy(from); this.orbit.target.copy(target); return }
    this.fly = { t: 0, a: this.cam.position.clone(), b: from, c: this.orbit.target.clone(), d: target }
  }
  private hands() {
    const el = this.r.domElement, ray = new T.Raycaster(), p = new T.Vector2(); let down = [0, 0]
    const hit = (e: PointerEvent) => { const b = el.getBoundingClientRect(); p.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2); ray.setFromCamera(p, this.cam); const list: T.Object3D[] = [...this.keep.children]; for (const k of this.kinds.values()) list.push(...k.meshes); const h = ray.intersectObjects(list, false)[0]; return h ? h.object.userData.id ?? this.kinds.get(h.object.userData.kind)?.ids[h.instanceId!] ?? null : null }
    el.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY] }); el.addEventListener('pointermove', e => { if (e.buttons) return; const id = hit(e); act.hover(id); el.style.cursor = id ? 'pointer' : '' }); el.addEventListener('pointerleave', () => act.hover(null))
    el.addEventListener('pointerup', e => { if (Math.hypot(e.clientX - down[0]!, e.clientY - down[1]!) < 5) act.choose(hit(e)) })
  }
  /** Something changed: put everything in its new place, and let it walk there. */
  private read() {
    const s = state, o = this.old, realm = realmNow(s); this.m = moment(s)
    if (realm !== this.oldRealm) {
      const fresh = !o || o.d.name !== s.d.name, far = realm.distances(), need = realm.d.people.reduce((n, p) => Math.max(n, far.get(p.id) ?? 0), 0); if (fresh || need > RINGS) { terraces(fresh ? need : Math.max(need, RINGS)); this.land() } this.lay = layout(realm); this.oldRealm = realm; const alive = new Set<string>()
      for (const t of shown(realm)) { const p = this.lay.spots.get(t.id); if (!p) continue; const to = v(p.x, p.y, p.z), old = this.pieces.get(t.id), kind = t.computer?.role === 'controller' ? 'controller' : t.computer?.role === 'server' ? 'server' : t.kind; alive.add(t.id); if (!old || fresh) this.pieces.set(t.id, { id: t.id, kind, now: to.clone(), from: to.clone(), to, t: 1, mix: 0, size: 0 }); else { old.kind = kind; if (old.to.distanceTo(to) > .01) { old.from.copy(old.now); old.to.copy(to); old.t = this.still ? 1 : 0 } } }
      for (const id of [...this.pieces.keys()]) if (!alive.has(id)) this.pieces.delete(id)
      this.build(); this.threads(); this.sectors(); this.busy = 1.6; if (fresh) this.view(); this.sig = ''
    }
    const sig = [s.chosen, s.hover, s.step, s.start, s.week ? [...this.m!.mine, '|', ...this.m!.locked, this.m!.doing?.edge.from, this.m!.waits?.to].join() : '', s.way?.length].join('/')
    if (sig !== this.sig) { this.sig = sig; this.arcs(); this.labels() }
    if (o && (!!o.panel || !!o.week) !== (!!s.panel || !!s.week)) this.size()
    this.old = s
  }
  private build() {
    for (const k of this.kinds.values()) for (const m of k.meshes) { this.s.remove(m); m.dispose(); (m.material as T.Material).dispose() }
    this.kinds.clear(); const by = new Map<string, string[]>(); for (const p of this.pieces.values()) by.set(p.kind, [...(by.get(p.kind) ?? []), p.id])
    for (const [kind, ids] of by) this.kinds.set(kind, { ids, meshes: this.geo[kind]!.map(g => { const m = new T.InstancedMesh(g, new T.MeshStandardMaterial({ roughness: .42, metalness: kind === 'service' ? .3 : 0 }), ids.length); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.userData.kind = kind; this.s.add(m); return m }) })
  }
  /** The next step of everybody who has a way, very quiet. Together they show how the hill is climbed. */
  private threads() {
    empty(this.web); const r = this.oldRealm as ReturnType<typeof realmNow>, seen = new Set<string>(), pts: number[] = []
    for (const id of this.pieces.keys()) { const e = r.path(id)?.[0]; if (!e || seen.has(e.from + e.to)) continue; seen.add(e.from + e.to); const c = this.curve(e, .35); if (!c) continue; const l = c.getPoints(18); for (let i = 1; i < l.length; i++) pts.push(...l[i - 1]!.toArray(), ...l[i]!.toArray()) }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pts, 3)); this.web.add(new T.LineSegments(g, new T.LineBasicMaterial({ color: '#5A2A18', transparent: true, opacity: .26, depthWrite: false })))
  }
  private curve(e: Edge, high = 1) {
    const P = (id: string) => id === DOMAIN ? v(0, heightOf(0) + 1.5, 0) : this.pieces.get(id)?.to.clone().add(v(0, .5, 0)), a = P(e.from), b = P(e.to); if (!a || !b) return null
    const d = a.distanceTo(b), mid = a.clone().add(b).multiplyScalar(.5); mid.y = Math.max(a.y, b.y) + (.8 + d * .2) * high; const r = Math.hypot(mid.x, mid.z), want = (Math.hypot(a.x, a.z) + Math.hypot(b.x, b.z)) / 2 * .8; if (r > .01 && want > r) { mid.x *= want / r; mid.z *= want / r }
    return new T.QuadraticBezierCurve3(a, mid, b)
  }
  private arcs() {
    empty(this.ways); this.beads = []; const s = state, r = realmNow(s), m = this.m
    const tube = (e: Edge, colour: string, w: number, bead = false, alpha = 1) => {
      const c = this.curve(e); if (!c) return; const mat = new T.MeshStandardMaterial({ color: colour, emissive: colour, emissiveIntensity: .25, roughness: .4, transparent: alpha < 1, opacity: alpha })
      const o = new T.Mesh(new T.TubeGeometry(c, 40, w, 10), mat); o.castShadow = alpha === 1; this.ways.add(o)
      const tip = new T.Mesh(new T.ConeGeometry(w * 3.1, w * 7, 18), mat), dir = c.getTangent(.93); tip.position.copy(c.getPoint(.9)); tip.quaternion.setFromUnitVectors(v(0, 1, 0), dir); this.ways.add(tip)
      if (bead) { const b = new T.Mesh(new T.SphereGeometry(w * 2.1, 14, 10), new T.MeshBasicMaterial({ color: '#FFE3A8' })); this.ways.add(b); this.beads.push({ curve: c, mesh: b, off: this.beads.length * .33 }) }
    }
    if (m) { for (const e of m.taken) tube(e, C.ink, .085); const now = m.doing?.edge ?? m.waits; if (now) tube(now, m.waits ? '#6F7C86' : C.inkLit, .06, false, .5); if (m.mine.has(DOMAIN)) for (const e of s.realm.path(m.taken.at(-1)?.to ?? s.start) ?? []) tube(e, C.ink, .085) }
    else if (s.way && !s.chosen) s.way.forEach((e, i) => tube(e, s.step === null || s.step === i ? C.way : '#9A7FC4', s.step === i ? .15 : .1, true))
    const id = s.chosen ?? (s.hover && !m ? s.hover : null)
    if (id) { const many = (r.out.get(id) ?? []).length + (r.into.get(id) ?? []).length > 16 ? .45 : 1; for (const e of (r.out.get(id) ?? []).slice(0, 60)) tube(e, C.way, (s.chosen ? .07 : .045) * many, false, s.chosen ? 1 : .7); for (const e of (r.into.get(id) ?? []).filter(e => e.step !== 'Contains').slice(0, 60)) tube(e, '#B8433A', (s.chosen ? .06 : .04) * many, false, s.chosen ? 1 : .7) }
  }
  private sectors() {
    empty(this.marks); const mat = new T.LineBasicMaterial({ color: '#8FA2A9', transparent: true, opacity: .55 }), e = this.lay.edge
    for (const s of this.lay.sectors) { const g = new T.BufferGeometry().setFromPoints([v(Math.cos(s.from - .03) * (WALL + .8), .02, Math.sin(s.from - .03) * (WALL + .8)), v(Math.cos(s.from - .03) * (e + 1.2), .02, Math.sin(s.from - .03) * (e + 1.2))]); this.marks.add(new T.Line(g, mat)) }
    for (const x of [...this.names.querySelectorAll('.sector')]) x.remove()
    for (const s of this.lay.sectors) { const l = document.createElement('div'); l.className = 'sector'; l.textContent = s.name; l.dataset.a = String(s.angle); this.names.append(l) }
  }
  private labels() {
    const s = state, r = realmNow(s), m = this.m, want = new Map<string, string>(), add = (id: string | null | undefined, c = '') => { if (id && r.things.has(id) && !want.has(id)) want.set(id, c) }
    add(DOMAIN, 'top'); if (m) { for (const x of m.locked) add(x, 'locked'); for (const e of m.taken) { add(e.from, 'mine'); add(e.to, 'mine') } add(m.doing?.edge.to, 'next'); add(m.waits?.to, 'next'); add(s.start, 'mine') } else if (s.way && !s.chosen) for (const e of s.way) { add(e.from, 'mine'); add(e.to, 'mine') }
    add(s.start, 'mine'); if (s.chosen) { add(s.chosen, 'chosen'); for (const e of [...(r.out.get(s.chosen) ?? []), ...(r.into.get(s.chosen) ?? [])].slice(0, 26)) { add(e.to); add(e.from) } }
    if (s.hover) { want.delete(s.hover); want.set(s.hover, 'chosen') }
    for (const [id, el] of this.tags) if (!want.has(id)) { el.remove(); this.tags.delete(id) }
    for (const [id, c] of want) { let el = this.tags.get(id); if (!el) { el = document.createElement('div'); this.names.append(el); this.tags.set(id, el) } el.className = `tag ${c}`; el.textContent = r.name(id) }
  }
  private frame() {
    const t = performance.now(), dt = Math.min(.05, (t - this.last) / 1000); this.last = t; this.advance(dt, t / 1000)
  }
  /** One picture. Also called from outside while filming, with a clock that stands still in between. */
  advance(dt: number, t: number) {
    tick(dt); const s = state, m = this.m, mat = new T.Matrix4(), q = new T.Quaternion(), col = new T.Color(), up = v(0, 1, 0), way = new Set(!m && s.way && !s.chosen ? s.way.flatMap(e => [e.from, e.to]) : [])
    if (this.fly) { const f = this.fly; f.t = Math.min(1, f.t + dt / 1.3); const k = smooth(f.t); this.cam.position.lerpVectors(f.a, f.b, k); this.orbit.target.lerpVectors(f.c, f.d, k); if (f.t === 1) this.fly = null }
    this.orbit.update(); const off = this.cam.position.distanceTo(this.orbit.target), fog = this.s.fog as T.Fog; fog.near = off + 30; fog.far = off + 130; if (this.busy > 0) { this.busy -= dt; if (this.busy <= 0) { this.arcs(); this.threads() } } this.web.visible = this.busy <= 0; this.ways.visible = this.busy <= .2 || !!m
    for (const p of this.pieces.values()) {
      if (p.t < 1) { p.t = Math.min(1, p.t + dt / 1.4); const k = smooth(p.t); p.now.lerpVectors(p.from, p.to, k); p.now.y += Math.sin(k * Math.PI) * (1 + p.from.distanceTo(p.to) * .12) }
      const want = m ? m.mine.has(p.id) ? 1 : 0 : p.id === s.start || (way.has(p.id)) ? 1 : 0; p.mix += (want - p.mix) * Math.min(1, dt * 5); const size = p.id === s.hover || p.id === s.chosen ? 1.22 : 1; p.size += (size - p.size) * Math.min(1, dt * 12)
    }
    for (const [kind, k] of this.kinds) k.ids.forEach((id, i) => {
      const p = this.pieces.get(id); if (!p) return; const base = kind === 'server' ? '#4A5B66' : kind === 'controller' ? '#6E5320' : (C as unknown as Record<string, string>)[kind] ?? '#D8D8D8'
      q.setFromAxisAngle(up, kind === 'person' || kind === 'service' || kind === 'group' ? 0 : Math.atan2(this.cam.position.x - p.now.x, this.cam.position.z - p.now.z)); mat.compose(p.now, q, v(p.size, p.size, p.size).multiplyScalar(1.34)); col.set(m?.locked.has(id) ? C.locked : base).lerp(new T.Color(C.inkLit), p.mix)
      for (const o of k.meshes) { o.setMatrixAt(i, mat); o.setColorAt(i, col) } })
    for (const k of this.kinds.values()) for (const o of k.meshes) { o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true; o.boundingSphere = null }
    for (const b of this.beads) b.mesh.position.copy(b.curve.getPoint((t * .45 + b.off) % 1))
    this.drop.visible = !!m?.doing; if (m?.doing) { const e = m.doing.edge, c = this.curve(e); const now = state.week!.events.filter(x => x.what === 'tries' && x.at <= state.at).at(-1); if (c && now?.what === 'tries') this.drop.position.copy(c.getPoint(smooth(Math.min(1, (state.at - now.at) / (now.until - now.at))))) }
    const a = m?.alarm, ap = a && s.at - a.at < 60 ? this.pieces.get(a.id) : null; this.ping.visible = !!ap; if (ap) { const k = t * 1.1 % 1; this.ping.position.copy(ap.now).add(v(0, .1, 0)); this.ping.scale.setScalar(.7 + k * 2.6); (this.ping.material as T.MeshBasicMaterial).opacity = 1 - k }
    const h = s.chosen ? this.pieces.get(s.chosen) : null; this.rays.visible = !!h; if (h) this.rays.position.copy(h.now).add(v(0, .04, 0))
    const lost = m?.mine.has(DOMAIN) ? 1 : 0; this.glow += (lost - this.glow) * Math.min(1, dt * 2.5); this.lamp.intensity = this.glow * 260; for (const o of this.keep.children) { const x = (o as T.Mesh).material; if (x instanceof T.MeshStandardMaterial) { x.color.set(C.brass).lerp(new T.Color(C.ink), this.glow); x.emissive.set(C.brass).lerp(new T.Color(C.inkLit), this.glow); x.emissiveIntensity = .06 + this.glow * .5 } }
    // the light of the hour, while a week is played
    const hour = state.week ? state.at % 1440 / 60 : 11, dark = state.week ? 1 - T.MathUtils.smoothstep(hour, 5.5, 8) + T.MathUtils.smoothstep(hour, 17.5, 20.5) : 0; this.night += (dark - this.night) * Math.min(1, dt * 3)
    const n = this.night; this.sun.intensity = 2.5 - n * 1.75; this.sun.color.set('#FFF0DC').lerp(new T.Color('#9DB8E8'), n); this.air.intensity = .75 - n * .2; this.s.environmentIntensity = .42 - n * .2; const sky = new T.Color(C.sky).lerp(new T.Color('#7F97A8'), n); (this.s.background as T.Color).copy(sky); this.s.fog!.color.copy(sky)
    if (state.week) { const a = (Math.min(20, Math.max(6, hour)) - 13) / 7; this.sun.position.set(a * 40, 42 - Math.abs(a) * 16, 22) } else this.sun.position.set(-34, 42, 20)
    this.r.render(this.s, this.cam); this.write()
  }
  private write() {
    const w = this.box.clientWidth, h = this.box.clientHeight, p = v(), used: [number, number, number, number][] = []
    const see = (el: HTMLElement, at: T.Vector3, lift: number, must: boolean) => { p.copy(at).project(this.cam); const wide = el.offsetWidth / 2 + 8, raw = (p.x + 1) / 2 * w, x = must || lift > 0 || raw < -20 || raw > w + 20 ? raw : Math.min(w - wide, Math.max(wide, raw)), y = (1 - p.y) / 2 * h - lift, W = el.offsetWidth / 2 + 3, H = 13, clash = used.some(u => Math.abs(u[0] - x) < u[2] + W && Math.abs(u[1] - y) < u[3] + H); if (p.z > 1 || (clash && !must)) { el.style.opacity = '0'; return } used.push([x, y, W, H]); el.style.opacity = '1'; el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)` }
    const rank = (e: HTMLElement) => e.classList.contains('chosen') ? 0 : e.classList.contains('top') ? 1 : e.className === 'tag ' ? 3 : 2
    for (const [id, el] of [...this.tags].sort((a, b) => rank(a[1]) - rank(b[1]))) { const at = id === DOMAIN ? v(0, heightOf(0) + 2.7, 0) : this.pieces.get(id)?.now.clone().add(v(0, this.pieces.get(id)!.kind === 'controller' ? 1.8 : this.pieces.get(id)!.kind === 'server' ? 1.5 : 1.25, 0)); if (at) see(el, at, 6, rank(el) < 2) }
    const e = this.lay.edge + 1.2; for (const el of this.names.querySelectorAll<HTMLElement>('.sector')) { const a = Number(el.dataset.a); see(el, v(Math.cos(a) * e, 0, Math.sin(a) * e), -8, false) }
  }
}
function empty(g: T.Group) { for (const o of [...g.children]) { g.remove(o); const m = o as T.Mesh; m.geometry?.dispose(); (m.material as T.Material)?.dispose?.() } }
export const plainOf = (e: Edge) => WORDS[e.step].plain
