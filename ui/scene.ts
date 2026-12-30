/** The hill. The domain is at the top, and every terrace further down is one more step away from it. */
import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { DOMAIN } from '../core/design.ts'
import { WORDS } from '../core/words.ts'
import type { Edge } from '../core/engine.ts'
import { heightOf, layout, RINGS, shown, terraces, type Layout } from './layout.ts'
import { boat, castle, hill, isle, landEnd, pieces, sea, Sparks, wall, type Part } from './world.ts'
import { act, moment, realmNow, state, subscribe, tick, type Moment, type State } from './store.ts'

const C = { sky: '#CBE7EA', night: '#6F8CA6', ink: '#4C1F9E', inkLit: '#7A3FF0', person: '#FFFDF8', service: '#FFD24A', group: '#1F7F80', computer: '#33434D', policy: '#8A5A9E', template: '#D0432F', unit: '#E0AC45', adminTemplate: '#C9B6F2', server: '#51677A', controller: '#3D3A5C', locked: '#9AA4A8', way: '#5A22C8', alarm: '#FFC400' } as Record<string, string>
const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), smooth = (x: number) => x * x * (3 - 2 * x)

interface Piece { id: string; kind: string; now: T.Vector3; from: T.Vector3; to: T.Vector3; t: number; mix: number; size: number; won?: boolean }
export class Scene {
  private r: T.WebGLRenderer; private s = new T.Scene(); private cam = new T.PerspectiveCamera(30, 1, 1, 520); private orbit: OrbitControls
  private kinds = new Map<string, { meshes: T.InstancedMesh[]; parts: Part[]; ids: string[] }>(); private pieces = new Map<string, Piece>(); private geo = pieces()
  private lay!: Layout; private web = new T.Group(); private ways = new T.Group(); private marks = new T.Group(); private fort = castle(); private keep = this.fort.group; private isle = new T.Group(); private isleSig = ''; private water = sea(); private boats = [boat(), boat()]; private sparks = new Sparks(); private halo: T.InstancedMesh | null = null; private point!: T.Mesh; private cages = new T.Group(); private flow = arrows(); private nums: { el: HTMLElement; at: T.Vector3[] }[] = []; private joy = 0; /** A moving sea makes a recording ten times larger. */ private filmed = location.search.includes('film'); private names: HTMLDivElement; private tags = new Map<string, HTMLElement>()
  private belts: T.Texture[] = []; private drop: T.Mesh; private ping: T.Mesh; private rays: T.Mesh; private last = performance.now(); private old: State | null = null; private oldRealm: unknown; private busy = 0
  private fly: { t: number; a: T.Vector3; b: T.Vector3; c: T.Vector3; d: T.Vector3 } | null = null; private glow = 0; private m: Moment | null = null; private still = matchMedia('(prefers-reduced-motion: reduce)').matches; private lamp!: T.PointLight
  private wall = new T.Group(); private sun!: T.DirectionalLight; private air!: T.HemisphereLight; private night = 0; private sig = ''
  constructor(private box: HTMLElement) {
    this.r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: location.search.includes('film') }); this.r.setPixelRatio(Math.min(devicePixelRatio, 2)); this.r.shadowMap.enabled = true; this.r.shadowMap.type = T.PCFShadowMap; this.r.toneMapping = T.NeutralToneMapping; this.r.toneMappingExposure = 1.02
    box.append(this.r.domElement); this.names = document.createElement('div'); this.names.className = 'names'; box.append(this.names)
    const { s, cam } = this; s.background = new T.Color(C.sky); s.fog = new T.Fog(C.sky!, 90, 190)
    s.environment = new T.PMREMGenerator(this.r).fromScene(new RoomEnvironment(), .04).texture; s.environmentIntensity = .42
    const sun = this.sun = new T.DirectionalLight('#FFF0DC', 2.5); sun.position.set(-34, 42, 20); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); Object.assign(sun.shadow.camera, { left: -42, right: 42, top: 42, bottom: -42, near: 5, far: 130 }); sun.shadow.radius = 4; sun.shadow.normalBias = .04; this.air = new T.HemisphereLight('#E6F3F7', '#C9A27C', .95); s.add(sun, this.air)
    s.add(this.water.mesh, this.wall, this.isle, this.keep, this.web, this.ways, this.marks, this.cages, this.sparks.mesh, ...this.boats); this.lamp = new T.PointLight(C.inkLit, 0, 34, 1.5); s.add(this.lamp)
    this.drop = new T.Mesh(this.geo.person![0]!.g, new T.MeshStandardMaterial({ color: C.inkLit, emissive: C.inkLit, emissiveIntensity: .45, roughness: .3 })); this.drop.scale.setScalar(1.2);
    this.point = new T.Mesh(new T.ConeGeometry(.42, .72, 4).rotateX(Math.PI), new T.MeshStandardMaterial({ color: C.inkLit, emissive: C.inkLit, emissiveIntensity: .5, roughness: .3, flatShading: true })); this.point.castShadow = true; s.add(this.point); this.drop.visible = false; this.drop.castShadow = true
    this.ping = new T.Mesh(new T.RingGeometry(.9, 1, 48).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: C.alarm, transparent: true, depthWrite: false })); this.ping.visible = false
    this.rays = new T.Mesh(new T.RingGeometry(.86, 1.04, 48).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#17212B' })); this.rays.visible = false; s.add(this.drop, this.ping, this.rays)
    cam.position.set(0, 46, 62); this.orbit = new OrbitControls(cam, this.r.domElement); Object.assign(this.orbit, { enableDamping: true, dampingFactor: .08, maxPolarAngle: 1.36, minDistance: 9, maxDistance: 260 }); this.orbit.target.set(0, 2.4, 1.5)
    this.orbit.addEventListener('start', () => { this.fly = null })
    new ResizeObserver(() => this.size()).observe(box); this.size(true); this.hands()
    subscribe(() => this.read()); this.read(); this.r.setAnimationLoop(() => this.frame())
  }
  private land() { empty(this.wall); hill(this.wall); this.keep.position.y = heightOf(0); this.lamp.position.y = heightOf(0) + 4 }
  /** The land outside the wall grows and shrinks with the company. */
  private meadow() {
    const l = this.lay, sig = `${RINGS} ${Math.round(l.edge)} ${l.sectors.map(s => `${s.unit}${s.from.toFixed(2)}`).join()}`; if (sig === this.isleSig) return
    this.isleSig = sig; empty(this.isle); isle(this.isle, l.sectors, l.edge); wall(this.isle, l.sectors); this.water.u.R.value = landEnd(l.edge)
  }
  private home() { const wide = this.box.clientWidth / this.box.clientHeight, e = this.lay?.edge ?? 32, far = Math.max(1, 1.62 / wide) * e * 2.86; return v(0, far * .66, far * .8) }
  private size(first = false) { const w = this.box.clientWidth, h = this.box.clientHeight; if (!w || !h) return; this.r.setSize(w, h); this.cam.aspect = w / h; const aside = w > 900 ? Math.min(180, w * .105) : 0; this.cam.setViewOffset(w, h, -aside, w > 900 ? 40 : state.panel || state.week ? h * .2 : -h * .12, w, h); if (first) this.cam.position.copy(this.home()) }
  /** Where a piece is on the screen. */
  pixel(id: string): [number, number] { const p = (id === DOMAIN ? v(0, heightOf(0) + 2, 0) : this.pieces.get(id)!.now.clone().add(v(0, .5, 0))).project(this.cam); return [(p.x + 1) / 2 * this.box.clientWidth, (1 - p.y) / 2 * this.box.clientHeight] }
  view(id?: string) {
    const p = id ? this.pieces.get(id)?.to : null, target = p ? p.clone().add(v(0, .6, 0)) : v(0, 2.6, 1.5), from = p ? target.clone().add(this.cam.position.clone().sub(this.orbit.target).setLength(31)) : this.home()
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
      this.build(); this.threads(); this.meadow(); this.sectors(); if (!fresh && o!.exposed.length && !s.exposed.length && !this.still) this.joy = 1.5; this.busy = 1.6; if (fresh) this.view(); this.sig = ''
    }
    const sig = [s.chosen, s.hover, s.step, s.start, s.week ? [...this.m!.mine, '|', ...this.m!.locked, this.m!.doing?.edge.from, this.m!.waits?.to].join() : '', s.way?.length].join('/')
    if (sig !== this.sig) { this.sig = sig; this.arcs(); this.labels() }
    if (o && (!!o.panel || !!o.week) !== (!!s.panel || !!s.week)) this.size()
    this.old = s
  }
  private build() {
    for (const k of this.kinds.values()) for (const m of k.meshes) { this.s.remove(m); m.dispose(); (m.material as T.Material).dispose() }
    this.kinds.clear(); const by = new Map<string, string[]>(); for (const p of this.pieces.values()) by.set(p.kind, [...(by.get(p.kind) ?? []), p.id])
    for (const [kind, ids] of by) this.kinds.set(kind, { ids, parts: this.geo[kind]!, meshes: this.geo[kind]!.map(p => { const m = new T.InstancedMesh(p.g, new T.MeshStandardMaterial({ roughness: .38 }), ids.length); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.userData.kind = kind; this.s.add(m); return m }) })
    if (this.halo) { this.s.remove(this.halo); this.halo.geometry.dispose(); (this.halo.material as T.Material).dispose(); this.halo.dispose() }
    this.halo = new T.InstancedMesh(new T.RingGeometry(.58, .8, 40).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#FFF6DF' }), this.pieces.size); this.halo.frustumCulled = false; this.s.add(this.halo)
  }
  /** The next step of everybody who has a way, very quiet. Together they show how the hill is climbed. */
  private threads() {
    empty(this.web); const r = this.oldRealm as ReturnType<typeof realmNow>, seen = new Set<string>(), pts: number[] = []
    for (const id of this.pieces.keys()) { const e = r.path(id)?.[0]; if (!e || seen.has(e.from + e.to)) continue; seen.add(e.from + e.to); const c = this.curve(e, .35); if (!c) continue; const l = c.getPoints(18); for (let i = 1; i < l.length; i++) pts.push(...l[i - 1]!.toArray(), ...l[i]!.toArray()) }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pts, 3)); this.web.add(new T.LineSegments(g, new T.LineBasicMaterial({ color: '#5A2A18', transparent: true, opacity: .3, depthWrite: false })))
  }
  private curve(e: Edge, high = 1) {
    const P = (id: string) => id === DOMAIN ? v(0, heightOf(0) + 1.7, 0) : this.pieces.get(id)?.to.clone().add(v(0, .5, 0)), a = P(e.from), b = P(e.to); if (!a || !b) return null
    const d = a.distanceTo(b), mid = a.clone().add(b).multiplyScalar(.5); mid.y = Math.max(a.y, b.y) + (.8 + d * .2) * high; const r = Math.hypot(mid.x, mid.z), want = (Math.hypot(a.x, a.z) + Math.hypot(b.x, b.z)) / 2 * .8; if (r > .01 && want > r) { mid.x *= want / r; mid.z *= want / r }
    return new T.QuadraticBezierCurve3(a, mid, b)
  }
  private arcs() {
    empty(this.ways); const s = state, r = realmNow(s), m = this.m
    for (const n of this.nums) n.el.remove(); this.nums = []; this.belts = []; empty(this.cages)
    const tube = (e: Edge, colour: string, w: number, alpha = 1, n = 0, on = false) => {
      const c = this.curve(e); if (!c) return; const g = new T.TubeGeometry(c, 48, w, 10), belt = alpha === 1 && w > .08 ? this.flow.clone() : null; if (belt) { belt.repeat.set(Math.max(1, Math.round(c.getLength() / 1.25)), 1); this.belts.push(belt) }
      const mat = new T.MeshStandardMaterial({ color: colour, emissive: colour, emissiveIntensity: .3, roughness: .4, transparent: alpha < 1, opacity: alpha, map: null }); if (belt) { mat.color.set('#fff'); mat.map = belt; mat.emissive.set('#fff'); mat.emissiveMap = belt; mat.emissiveIntensity = .25; mat.addEventListener('dispose', () => belt.dispose()) }
      const o = new T.Mesh(g, mat); o.castShadow = alpha === 1; this.ways.add(o)
      const plain = new T.MeshStandardMaterial({ color: colour, emissive: colour, emissiveIntensity: .3, roughness: .4, transparent: alpha < 1, opacity: alpha }), tip = new T.Mesh(new T.ConeGeometry(w * 2.9, w * 6.4, 20), plain), dir = c.getTangent(.93); tip.position.copy(c.getPoint(.91)); tip.quaternion.setFromUnitVectors(v(0, 1, 0), dir); tip.castShadow = alpha === 1; this.ways.add(tip)
      // a light edge keeps the way readable on every colour of the hill
      if (alpha === 1 && w > .08) { const edge = new T.MeshBasicMaterial({ color: on ? '#FFD24A' : '#FFF6DF', side: T.BackSide }), t2 = new T.Mesh(tip.geometry.clone().scale(1.22, 1.14, 1.22), edge.clone()); t2.position.copy(tip.position); t2.quaternion.copy(tip.quaternion); this.ways.add(new T.Mesh(new T.TubeGeometry(c, 48, w + (on ? .09 : .055), 10), edge), t2) }
      if (n) { const el = document.createElement('div'); el.className = `stepno ${on ? 'on' : ''}`; el.textContent = String(n); this.names.append(el); this.nums.push({ el, at: [.5, .36, .64, .25, .75].map(k => c.getPoint(k)) }) }
    }
    if (m) for (const id of m.locked) { const p = this.pieces.get(id); if (p) this.cages.add(cage(p.to)) }
    let count = 0; const num = (e: Edge) => WORDS[e.step].free ? 0 : ++count
    if (m) { for (const e of m.taken) tube(e, C.way!, .11, 1, num(e)); const now = m.doing?.edge ?? m.waits; if (now) tube(now, m.waits ? '#6F7C86' : C.inkLit!, .07, .5); if (m.mine.has(DOMAIN)) for (const e of s.realm.path(m.taken.at(-1)?.to ?? s.start) ?? []) tube(e, C.way!, .11, 1, num(e)) }
    else if (s.way && !s.chosen) s.way.forEach((e, i) => tube(e, C.way!, s.step === i ? .16 : .12, 1, num(e), s.step === i))
    const id = s.chosen ?? (s.hover && !m ? s.hover : null)
    if (id) { const many = (r.out.get(id) ?? []).length + (r.into.get(id) ?? []).length > 16 ? .45 : 1; for (const e of (r.out.get(id) ?? []).slice(0, 60)) tube(e, C.way!, (s.chosen ? .075 : .045) * many, s.chosen ? 1 : .75); for (const e of (r.into.get(id) ?? []).filter(e => e.step !== 'Contains').slice(0, 60)) tube(e, '#C2352A', (s.chosen ? .065 : .04) * many, s.chosen ? 1 : .75) }
  }
  private sectors() {
    for (const x of [...this.names.querySelectorAll('.sector')]) x.remove()
    for (const s of this.lay.sectors) { const l = document.createElement('div'); l.className = 'sector'; l.textContent = s.name; l.dataset.a = String(s.angle); this.names.append(l) }
  }
  private labels() {
    const s = state, r = realmNow(s), m = this.m, want = new Map<string, string>(), add = (id: string | null | undefined, c = '') => { if (id && r.things.has(id) && !want.has(id)) want.set(id, c) }
    add(DOMAIN, 'top'); if (m) { for (const x of m.locked) add(x, 'locked'); for (const e of m.taken) { add(e.from, 'mine'); add(e.to, 'mine') } add(m.doing?.edge.to, 'next'); add(m.waits?.to, 'next'); add(s.start, 'mine') } else if (s.way && !s.chosen) for (const e of s.way) { add(e.from, 'mine'); add(e.to, 'mine') }
    if (!s.chosen) add(s.start, 'mine'); if (s.chosen) { add(s.chosen, 'chosen'); for (const e of [...(r.out.get(s.chosen) ?? []), ...(r.into.get(s.chosen) ?? [])].slice(0, 26)) { add(e.to); add(e.from) } }
    if (s.hover) { want.delete(s.hover); want.set(s.hover, 'chosen') }
    for (const [id, el] of this.tags) if (!want.has(id)) { el.remove(); this.tags.delete(id) }
    for (const [id, c] of want) { let el = this.tags.get(id); if (!el) { el = document.createElement('div'); this.names.append(el); this.tags.set(id, el) } el.className = `tag ${c} ${id === s.start ? 'first' : ''}`; el.textContent = r.name(id) }
  }
  private frame() {
    const t = performance.now(), gap = t - this.last; this.turn++
    // a machine that cannot keep up also gets a rest between two pictures, so that buttons answer
    if (this.ease === 3 && this.turn % 2) return
    this.last = t; this.pace(gap); if (this.ease > 1) this.r.shadowMap.needsUpdate = this.turn % 12 < 2; this.advance(Math.min(.05, gap / 1000), t / 1000)
  }
  /** 0 is everything. Each step down costs some sharpness, and is taken when twelve pictures in a row came too slowly. */
  ease = 0; private turn = 0; private slow = 0; private late = 0; private quick = 0; private ups = 0
  private pace(gap: number) {
    if (document.hidden) return
    if (gap < 50) {
      // a window in the background is slowed down too: when the speed is back, so is the sharpness
      this.slow = this.late = 0; if (this.ease && this.ups < 4 && gap < 40 && ++this.quick > 45) { this.ups++; this.look(0) } return
    }
    this.quick = 0; this.late += gap; if (this.ease === 3 || ++this.slow < 12) return; this.look(this.late / this.slow > 200 ? 3 : this.ease + 1)
  }
  private look(ease: number) {
    this.ease = ease; this.slow = this.late = this.quick = 0; this.r.setPixelRatio(Math.min(devicePixelRatio, [2, 1, .75, .5][ease]!)); const l = this.sun.shadow; l.mapSize.setScalar([4096, 2048, 1024, 1024][ease]!); l.map?.dispose(); l.map = null; this.r.shadowMap.autoUpdate = ease < 2; this.r.shadowMap.needsUpdate = true; this.size()
  }
  /** One picture. Also called from outside while filming, with a clock that stands still in between. */
  advance(dt: number, t: number) {
    tick(dt); const s = state, m = this.m, mat = new T.Matrix4(), q = new T.Quaternion(), col = new T.Color(), lit = new T.Color(), up = v(0, 1, 0), way = new Set(!m && s.way && !s.chosen ? s.way.flatMap(e => [e.from, e.to]) : [])
    if (this.fly) { const f = this.fly; f.t = Math.min(1, f.t + dt / 1.3); const k = smooth(f.t); this.cam.position.lerpVectors(f.a, f.b, k); this.orbit.target.lerpVectors(f.c, f.d, k); if (f.t === 1) this.fly = null }
    this.orbit.update(); const off = this.cam.position.distanceTo(this.orbit.target), fog = this.s.fog as T.Fog; fog.near = off + 30; fog.far = off + 130; if (this.busy > 0) { this.busy -= dt; if (this.busy <= 0) { this.arcs(); this.threads() } } this.web.visible = this.busy <= 0 && !m && !s.way && !s.chosen; this.ways.visible = this.busy <= .2 || !!m
    for (const p of this.pieces.values()) {
      if (p.t < 1) { p.t = Math.min(1, p.t + dt / 1.4); const k = smooth(p.t); p.now.lerpVectors(p.from, p.to, k); p.now.y += Math.sin(k * Math.PI) * (1 + p.from.distanceTo(p.to) * .12); if (p.t === 1 && !this.still) this.sparks.burst(p.to, ['#E9DDBE', '#CFE3A8'], 4, 2.2, .7) }
      const want = m ? m.mine.has(p.id) ? 1 : 0 : p.id === s.start || (way.has(p.id)) ? 1 : 0; p.mix += (want - p.mix) * Math.min(1, dt * 5); if (m && want && !p.won) { p.won = true; if (p.mix < .5 && s.playing && !this.still) this.sparks.burst(p.now.clone().add(v(0, .8, 0)), ['#7A3FF0', '#B48CFF', '#FFF6DF'], 14, 4.4, .9) } else if (!want) p.won = false; const size = p.id === s.hover || p.id === s.chosen ? 1.24 : 1 + p.mix * .12; p.size += (size - p.size) * Math.min(1, dt * 12)
    }
    for (const [kind, k] of this.kinds) k.ids.forEach((id, i) => {
      const p = this.pieces.get(id); if (!p) return
      q.setFromAxisAngle(up, kind === 'person' ? 0 : Math.atan2(this.cam.position.x - p.now.x, this.cam.position.z - p.now.z)); mat.compose(p.now, q, v(p.size, p.size, p.size).multiplyScalar(1.34))
      k.meshes.forEach((o, j) => { const own = k.parts[j]!.c; o.setMatrixAt(i, mat); o.setColorAt(i, col.set(m?.locked.has(id) ? C.locked! : own ?? C[kind] ?? '#D8D8D8').lerp(lit.set(own ? '#CDB4FF' : C.inkLit!), p.mix * (own ? .8 : 1))) }) })
    let h0 = 0; if (this.halo) { for (const p of this.pieces.values()) { const z = p.mix * p.size * 1.34; mat.compose(v(p.now.x, p.now.y + .03, p.now.z), q.identity(), v(z, z, z)); this.halo.setMatrixAt(h0++, mat) } this.halo.instanceMatrix.needsUpdate = true }
    for (const k of this.kinds.values()) for (const o of k.meshes) { o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true; o.boundingSphere = null }
    for (const b of this.belts) b.offset.x = this.still ? 0 : -t * .9 % 1
    this.sparks.step(dt); if (this.joy > 0) { this.joy -= dt; if (this.joy <= 0) for (const y of [2, 4, 6]) this.sparks.burst(v(0, heightOf(0) + y, 0), ['#FFD24A', '#7FD69A', '#FFFFFF', '#FF8A5C', '#6EC6E0'], 90, 11, 1.7, .5) }
    const w = this.still ? 0 : t; if (!this.filmed) this.water.u.t.value = w; this.fort.wave(w); this.boats.forEach((b, i) => { const a = w * .018 * (i ? -1 : 1) + 2.3 + i * 2.6, d = landEnd(this.lay.edge) + 6 + i * 5; b.position.set(Math.cos(a) * d, -.35 + Math.sin(w * 1.1 + i) * .1, Math.sin(a) * d); b.rotation.set(Math.sin(w * .8 + i) * .05, -a + (i ? Math.PI / 2 : -Math.PI / 2), Math.sin(w * .9 + i) * .05); b.scale.setScalar(1.25) })
    const lead = m ? m.doing ? null : m.taken.at(-1)?.to ?? s.start : s.chosen ? null : s.start, lp = lead && lead !== DOMAIN ? this.pieces.get(lead) : null; this.point.visible = !!lp && !m?.locked.has(lead!); if (lp) { this.point.position.copy(lp.now).add(v(0, 2.35 * (lp.kind === 'controller' || lp.kind === 'server' ? 1.25 : 1) + Math.sin(w * 3.4) * .16, 0)); this.point.rotation.y = w * 1.2 }
    this.drop.visible = !!m?.doing; if (m?.doing) { const e = m.doing.edge, c = this.curve(e); const now = state.week!.events.filter(x => x.what === 'tries' && x.at <= state.at).at(-1); if (c && now?.what === 'tries') { const k = Math.min(1, (state.at - now.at) / (now.until - now.at)); this.drop.position.copy(c.getPoint(smooth(k))).add(v(0, Math.abs(Math.sin(k * Math.PI * 5)) * .45 - .3, 0)) } }
    const a = m?.alarm, ap = a && s.at - a.at < 60 ? this.pieces.get(a.id) : null; this.ping.visible = !!ap; if (ap) { const k = t * 1.1 % 1; this.ping.position.copy(ap.now).add(v(0, .1, 0)); this.ping.scale.setScalar(.7 + k * 2.6); (this.ping.material as T.MeshBasicMaterial).opacity = 1 - k }
    const h = s.chosen ? this.pieces.get(s.chosen) : null; this.rays.visible = !!h; if (h) this.rays.position.copy(h.now).add(v(0, .04, 0))
    const lost = m?.mine.has(DOMAIN) ? 1 : 0; this.glow += (lost - this.glow) * Math.min(1, dt * 2.5); this.lamp.intensity = this.glow * 320; this.fort.paint(this.glow, this.night); if (lost && this.glow > .3 && !this.still && s.playing && Math.random() < dt * 22) this.sparks.burst(v((Math.random() - .5) * 2.4, heightOf(0) + 1 + Math.random() * 3, (Math.random() - .5) * 2.4), ['#7A3FF0', '#C79BFF', '#FF9A5C'], 1, 3.4, .8, -.15)
    // the light of the hour, while a week is played
    const hour = state.week ? state.at % 1440 / 60 : 11, dark = state.week ? 1 - T.MathUtils.smoothstep(hour, 5.5, 8) + T.MathUtils.smoothstep(hour, 17.5, 20.5) : 0; this.night += (dark - this.night) * Math.min(1, dt * 3)
    const n = this.night; this.sun.intensity = 2.5 - n * 1.75; this.sun.color.set('#FFF0DC').lerp(new T.Color('#9DB8E8'), n); this.air.intensity = .75 - n * .2; this.s.environmentIntensity = .42 - n * .2; const sky = new T.Color(C.sky).lerp(new T.Color(C.night), n); (this.s.background as T.Color).copy(sky); this.water.u.sky.value.copy(sky); this.water.u.dark.value = n; this.s.fog!.color.copy(sky)
    if (state.week) { const a = (Math.min(20, Math.max(6, hour)) - 13) / 7; this.sun.position.set(a * 40, 42 - Math.abs(a) * 16, 22) } else this.sun.position.set(-34, 42, 20)
    this.r.render(this.s, this.cam); this.write()
  }
  private write() {
    const w = this.box.clientWidth, h = this.box.clientHeight, p = v(), used: [number, number, number, number][] = []
    const see = (el: HTMLElement, at: T.Vector3, lift: number, must: boolean) => { p.copy(at).project(this.cam); const wide = el.offsetWidth / 2 + 8, raw = (p.x + 1) / 2 * w, x = must || lift > 0 || raw < -20 || raw > w + 20 ? raw : Math.min(w - wide, Math.max(wide, raw)), y = (1 - p.y) / 2 * h - lift, W = el.offsetWidth / 2 + 3, H = 13, clash = used.some(u => Math.abs(u[0] - x) < u[2] + W && Math.abs(u[1] - y) < u[3] + H); if (p.z > 1 || (clash && !must)) { el.style.opacity = '0'; return } used.push([x, y, W, H]); el.style.opacity = '1'; el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)` }
    const rank = (e: HTMLElement) => e.classList.contains('chosen') ? 0 : e.classList.contains('top') ? 1 : e.className.trim() === 'tag' ? 3 : 2
    for (const [id, el] of [...this.tags].sort((a, b) => rank(a[1]) - rank(b[1]))) { const at = id === DOMAIN ? v(0, heightOf(0) + this.fort.height + .3, 0) : this.pieces.get(id)?.now.clone().add(v(0, this.pieces.get(id)!.kind === 'controller' ? 2.5 : this.pieces.get(id)!.kind === 'server' ? 1.8 : 1.5, 0)); if (at) see(el, at, 6, rank(el) < 2) }
    // a number moves along its line until it covers no name
    const spot = (at: T.Vector3) => { p.copy(at).project(this.cam); return [(p.x + 1) / 2 * w, (1 - p.y) / 2 * h + 11] as const }
    for (const n of this.nums) { const free = n.at.find(at => { const [x, y] = spot(at); return !used.some(u => Math.abs(u[0] - x) < u[2] + 12 && Math.abs(u[1] - y) < u[3] + 10) }); see(n.el, free ?? n.at[0]!, -11, true) }
    const e = this.lay.edge + .6; for (const el of this.names.querySelectorAll<HTMLElement>('.sector')) { const a = Number(el.dataset.a); see(el, v(Math.cos(a) * e, 0, Math.sin(a) * e), -8, false) }
  }
}
/** Light arrows that run along the way, always towards the top. */
function arrows() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 64; const x = c.getContext('2d')!; x.fillStyle = C.way!; x.fillRect(0, 0, 128, 64); x.strokeStyle = '#D9C6FF'; x.lineWidth = 13; for (const y of [0, 32, 64]) { x.beginPath(); x.moveTo(40, y - 16); x.lineTo(76, y); x.lineTo(40, y + 16); x.stroke() }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t
}
/** Around an account that the defenders have locked. */
function cage(at: T.Vector3) {
  const g = new T.Group(), m = new T.MeshStandardMaterial({ color: '#46545E', metalness: .6, roughness: .35 }); for (const y of [.08, 1.45]) { const r = new T.Mesh(new T.TorusGeometry(.72, .06, 8, 32).rotateX(Math.PI / 2), m); r.position.y = y; g.add(r) }
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2, b = new T.Mesh(new T.CylinderGeometry(.04, .04, 1.4, 6), m); b.position.set(Math.cos(a) * .72, .76, Math.sin(a) * .72); b.castShadow = true; g.add(b) } g.position.copy(at); return g
}
function empty(g: T.Group) { for (const o of [...g.children]) { g.remove(o); if (o instanceof T.Group) { empty(o); continue } const m = o as T.Mesh; if (m instanceof T.InstancedMesh) m.dispose(); m.geometry?.dispose(); (m.material as T.Material)?.dispose?.() } }
export const plainOf = (e: Edge) => WORDS[e.step].plain
