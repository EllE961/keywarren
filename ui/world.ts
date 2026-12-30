/** The island: sea, meadow, wall, terraces and castle. Colour has a meaning here: green is safe, and the redder the rock, the closer to the top. */
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { DOMAIN } from '../core/design.ts'
import { heightOf, RINGS, RISE, STEP, TOP, WALL, type Sector } from './layout.ts'

/** From the outermost terrace to the top. */
export const ROCK = ['#F1DDB4', '#EDC68E', '#E8AB6C', '#DF8B52', '#D06C40', '#BB4F35', '#9F392E', '#812B2C']
const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), up = v(0, 1, 0)
export const luck = (seed: number) => { let a = seed * 7919 + 17; return () => { a = (a * 1103515245 + 12345) & 0x7fffffff; return a / 0x7fffffff } }
const shore = (a: number, r: number) => r * (1 + .022 * Math.sin(3 * a + 1) + .015 * Math.sin(5 * a + 2) + .008 * Math.sin(11 * a))
const HASH = 'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }'

/** Paving on the flat, courses of stone on the side, and the shade that a higher terrace leaves at its foot. */
function rock(colour: string, inner: number, outer: number, y: number) {
  const m = new T.MeshStandardMaterial({ color: colour, roughness: .86 })
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uIn: { value: inner }, uOut: { value: outer }, uY: { value: y } })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying float vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.)).xyz; vUp = normal.y;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt; varying float vUp; uniform float uIn, uOut, uY; ${HASH}`).replace('#include <color_fragment>', `#include <color_fragment>
      float r = length(vAt.xz), a = atan(vAt.z, vAt.x) / 6.2831853 + .5; vec3 c = diffuseColor.rgb;
      if (vUp > .6) {
        float row = floor((r - uIn) / .775), wide = floor(6.2831853 * (uIn + (row + .5) * .775) / 1.7), x = a * wide + mod(row, 2.) * .5, one = 6.2831853 * r / wide;
        float near = min(min(fract(x), 1. - fract(x)) * one, min(fract((r - uIn) / .775), 1. - fract((r - uIn) / .775)) * .775), soft = length(fwidth(vAt.xz));
        c *= .955 + .075 * hash(vec2(mod(floor(x), wide), row + uOut)); c *= 1. - .13 * (1. - smoothstep(.015, .035 + soft, near)) * (1. - smoothstep(.05, .22, soft));
        c *= mix(.66, 1., smoothstep(-.1, 1.05, r - uIn)); c = mix(c, c * 1.1 + .035, smoothstep(uOut - .36, uOut - .32, r));
      } else {
        float row = floor((uY - vAt.y) / .45), wide = floor(6.2831853 * uOut / 1.3), x = a * wide + mod(row, 2.) * .5, soft = length(fwidth(vAt));
        float near = min(min(fract(x), 1. - fract(x)) * 1.3, min(fract((uY - vAt.y) / .45), 1. - fract((uY - vAt.y) / .45)) * .45);
        c *= .8 * (.94 + .1 * hash(vec2(mod(floor(x), wide), row))); c *= 1. - .16 * (1. - smoothstep(.012, .03 + soft, near)) * (1. - smoothstep(.05, .22, soft)); c *= mix(.7, 1., smoothstep(uY - ${RISE.toFixed(2)}, uY - ${(RISE * .45).toFixed(2)}, vAt.y));
      }
      diffuseColor.rgb = c;`)
  }
  return m
}
function terrace(outer: number, h: number) {
  const s = new T.Shape(); s.absarc(0, 0, outer - .09, 0, Math.PI * 2)
  const g = new T.ExtrudeGeometry(s, { depth: h - .09, bevelEnabled: true, bevelSize: .09, bevelThickness: .09, bevelSegments: 3, curveSegments: 160 }); g.rotateX(-Math.PI / 2); return g
}
/** How far it is to the top, cut into the stone of every terrace. */
function cut(text: string, dark: boolean) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96; const x = c.getContext('2d')!; x.font = '800 84px "Hanken Grotesk Variable", system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'
  x.fillStyle = dark ? 'rgba(255,250,235,.7)' : 'rgba(50,14,8,.6)'; x.fillText(text, 256, dark ? 53 : 47); x.fillStyle = dark ? '#6B4424' : '#FFF3DC'; x.fillText(text, 256, 51); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t
}
export function hill(into: T.Group) {
  for (let i = 0; i <= RINGS; i++) {
    const outer = TOP + i * STEP, h = heightOf(i), m = new T.Mesh(terrace(outer, h), rock(ROCK[Math.round((RINGS - i) / RINGS * 7)]!, i ? outer - STEP : 0, outer, h)); m.castShadow = m.receiveShadow = true; into.add(m)
    if (!i) continue
    const map = cut(i === 1 ? '1 step' : `${i} steps`, (RINGS - i) / RINGS < .5), wide = 5.6 / outer, mat = new T.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: .9 })
    for (let k = 0; k < 6; k++) { const s = new T.Mesh(new T.CylinderGeometry(outer + .015, outer + .015, 5.6 * 96 / 512, 24, 1, true, k * Math.PI / 3 - wide / 2, wide), mat); s.position.y = h - RISE / 2 - .04; s.receiveShadow = true; into.add(s) }
  }
}
/** The wall between those who have a way up and those who have none. */
export function wall(into: T.Group, sectors: Sector[]) {
  const stone = new T.MeshStandardMaterial({ color: '#F1E8D8', roughness: .8 }), n = Math.round(WALL * 2.1) * 2, one = Math.PI * 2 * WALL / n, q = new T.Quaternion(), put = (g: T.BufferGeometry, list: T.Matrix4[], m: T.Material) => { const w = new T.InstancedMesh(g, m, list.length); list.forEach((x, i) => w.setMatrixAt(i, x)); w.castShadow = w.receiveShadow = true; into.add(w) }
  const low: T.Matrix4[] = [], high: T.Matrix4[] = [], spot = (a: number, y: number) => { q.setFromAxisAngle(up, Math.PI / 2 - a); return new T.Matrix4().compose(v(Math.cos(a) * WALL, y, Math.sin(a) * WALL), q, v(1, 1, 1)) }
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; low.push(spot(a, .42)); if (i % 2) high.push(spot(a, .98)) }
  put(new RoundedBoxGeometry(one * .985, .86, .62, 2, .05), low, stone); put(new RoundedBoxGeometry(one * .9, .34, .62, 2, .05), high, stone)
  if (sectors.length < 2) return
  const at = sectors.map(s => spot(s.from - .03, 0)), roof = new T.MeshStandardMaterial({ color: '#3F6E7C', roughness: .6 })
  put(new T.CylinderGeometry(.62, .7, 1.75, 20).translate(0, .87, 0), at, stone); put(new T.CylinderGeometry(.78, .62, .26, 20).translate(0, 1.8, 0), at, stone); put(new T.ConeGeometry(.8, .95, 20).translate(0, 2.4, 0), at, roof)
}

const GREEN = ['#8FBC78', '#7CAE6E', '#9FC586', '#73A673']
/** Everything outside the wall: a field for each department, trees, and the beach. */
export function isle(into: T.Group, sectors: Sector[], edge: number) {
  const R = edge + 3.6, land = (r: number, depth: number, y: number, colour: string) => { const s = new T.Shape(); for (let i = 0; i <= 200; i++) { const a = i / 200 * Math.PI * 2, d = shore(a, r); if (i) s.lineTo(Math.cos(a) * d, -Math.sin(a) * d); else s.moveTo(Math.cos(a) * d, -Math.sin(a) * d) } const g = new T.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: .25, bevelThickness: .18, bevelSegments: 3 }); g.rotateX(-Math.PI / 2); const m = new T.Mesh(g, new T.MeshStandardMaterial({ color: colour, roughness: .95 })); m.position.y = y; m.receiveShadow = true; into.add(m) }
  land(R + 1.5, .5, -1.1, '#F0DFB6'); land(R, .5, -.69, '#CFD6A6')
  sectors.forEach((s, i) => {
    const from = s.from + .012, to = s.to - .012, colour = GREEN[i === sectors.length - 1 && i % 3 === 0 ? 3 : i % 3]!, seg = Math.max(6, Math.round((to - from) * 40)), p: number[] = [], ix: number[] = []
    for (let k = 0; k <= seg; k++) { const a = from + (to - from) * k / seg, far = shore(-a, R) - .75, c = Math.cos(a), z = Math.sin(a); p.push(c * (WALL + .85), .012, z * (WALL + .85), c * far, .012, z * far); if (k < seg) { const o = k * 2; ix.push(o, o + 2, o + 1, o + 1, o + 2, o + 3) } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); const m = new T.Mesh(g, new T.MeshStandardMaterial({ color: colour, roughness: .95, side: T.DoubleSide })); m.receiveShadow = true; into.add(m)
  })
  // trees stand only where no piece and no name does
  const roll = luck(Math.round(edge * 10)), pine: T.Matrix4[] = [], round: T.Matrix4[] = [], stones: T.Matrix4[] = [], q = new T.Quaternion()
  for (let i = 0; i < 260; i++) {
    const a = roll() * Math.PI * 2, d = edge - .2 + roll() * 2.9, size = .75 + roll() * .6, kind = roll(), thick = Math.sin(a * 7) + Math.sin(a * 4 + 2); if (thick < .1 || sectors.some(s => Math.abs(Math.atan2(Math.sin(a - s.angle), Math.cos(a - s.angle))) < 3.4 / edge) || d > shore(-a, R) - .8) continue
    q.setFromAxisAngle(up, roll() * 6); const m = new T.Matrix4().compose(v(Math.cos(a) * d, 0, Math.sin(a) * d), q, v(size, size, size)); if (kind < .55) pine.push(m); else if (kind < .9) round.push(m); else stones.push(m)
  }
  const put = (g: T.BufferGeometry, list: T.Matrix4[], colour: string) => { if (!list.length) return; const m = new T.InstancedMesh(g, new T.MeshStandardMaterial({ color: colour, roughness: .9, flatShading: true }), list.length); list.forEach((x, i) => m.setMatrixAt(i, x)); m.castShadow = m.receiveShadow = true; into.add(m) }
  put(new T.CylinderGeometry(.09, .13, .5, 7).translate(0, .25, 0), [...pine, ...round], '#8A6242'); put(mergeGeometries([new T.ConeGeometry(.62, .95, 8).translate(0, .9, 0), new T.ConeGeometry(.47, .8, 8).translate(0, 1.4, 0), new T.ConeGeometry(.3, .62, 8).translate(0, 1.85, 0)]), pine, '#3F8463'); put(new T.IcosahedronGeometry(.62, 1).translate(0, 1.02, 0), round, '#5C9A55'); put(new T.DodecahedronGeometry(.32).translate(0, .1, 0), stones, '#C9C6B8')
}
export const landEnd = (edge: number) => edge + 5.1

/** Shallow at the beach, with foam that comes and goes. */
export function sea() {
  const u = { t: { value: 0 }, R: { value: 40 }, sky: { value: new T.Color() }, dark: { value: 0 } }
  const m = new T.Mesh(new T.PlaneGeometry(700, 700).rotateX(-Math.PI / 2), new T.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec3 p; void main(){ p = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }',
    fragmentShader: `varying vec3 p; uniform float t, R, dark; uniform vec3 sky;
      float n(vec2 x){ return sin(x.x * .55 + t * .35) * sin(x.y * .62 - t * .28) + .5 * sin(x.x * 1.3 - x.y * .9 + t * .5); }
      void main(){ float a = atan(-p.z, p.x), s = R * (1. + .022 * sin(3. * a + 1.) + .015 * sin(5. * a + 2.) + .008 * sin(11. * a)), d = length(p.xz) - s, w = n(p.xz);
        vec3 c = mix(vec3(.40, .78, .76), vec3(.16, .52, .63), smoothstep(0., 17., d + w * .7)); c += .03 * smoothstep(.75, 1.3, w) * smoothstep(3., 9., d);
        float beat = 2.4 + .5 * sin(t * .6), one = 1. - smoothstep(.10, .20, abs(d - .55 - .22 * w)), two = (1. - smoothstep(.05, .13, abs(d - beat - .35 * w))) * .5; c = mix(c, vec3(.93, .98, .96), clamp(one * .85 + two, 0., 1.));
        c *= mix(vec3(1.), vec3(.42, .52, .72), dark); c = mix(c, sky, smoothstep(30., 150., d)); gl_FragColor = vec4(c, 1.); }` })); m.position.y = -.62
  // the colours above are meant as they are seen
  const mat = m.material as T.ShaderMaterial; mat.toneMapped = false; return { mesh: m, u }
}
export function boat() {
  const g = new T.Group(), wood = new T.MeshStandardMaterial({ color: '#9A5B3A', roughness: .7 }), deck = new T.MeshStandardMaterial({ color: '#E2B87C', roughness: .8 }), cloth = new T.MeshStandardMaterial({ color: '#FFF8EA', side: T.DoubleSide, roughness: .8 })
  const hull = new T.Mesh(new T.SphereGeometry(1, 28, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1.3, .55, .55).translate(0, .3, 0), wood), top = new T.Mesh(new T.CircleGeometry(1, 28).rotateX(-Math.PI / 2).scale(1.24, 1, .49).translate(0, .3, 0), deck), mast = new T.Mesh(new T.CylinderGeometry(.04, .05, 2.3, 8).translate(0, 1.4, 0), wood)
  // sails stand turned to the wind, so that they are seen from every side
  const cut = (w: number, h: number) => { const x = new T.Shape(); x.moveTo(0, 0); x.lineTo(0, h); x.quadraticCurveTo(w * .8, h * .5, w, .05); x.closePath(); return new T.ShapeGeometry(x) }
  const main = new T.Mesh(cut(1.15, 1.85), cloth), jib = new T.Mesh(cut(.8, 1.35), cloth); main.position.set(0, .6, 0); main.rotation.y = .75; jib.position.set(0, .6, 0); jib.rotation.y = Math.PI + .45
  for (const m of [hull, main, jib]) m.castShadow = true; g.add(hull, top, mast, main, jib); return g
}

export interface Castle { group: T.Group; paint: (lost: number, night: number) => void; wave: (t: number) => void; height: number }
export function castle(): Castle {
  const g = new T.Group(), stone = new T.MeshStandardMaterial({ color: '#F6E7C8', roughness: .62 }), gold = new T.MeshStandardMaterial({ color: '#EFB02E', metalness: .75, roughness: .3, emissive: '#EFB02E', emissiveIntensity: .12 }), glass = new T.MeshStandardMaterial({ color: '#4A2A12', emissive: '#FFC861', emissiveIntensity: .1 }), cloth = new T.MeshStandardMaterial({ color: '#D8402F', side: T.DoubleSide, roughness: .7 })
  const add = (x: T.BufferGeometry, m: T.Material, at: [number, number, number] = [0, 0, 0]) => { const o = new T.Mesh(x, m); o.position.set(...at); o.castShadow = o.receiveShadow = true; o.userData.id = DOMAIN; g.add(o); return o }
  const crown = (r: number, y: number, n: number, x = 0, z = 0, s = .24) => { for (let i = 0; i < n; i++) { const a = (i + .5) / n * Math.PI * 2; add(new T.BoxGeometry(s, s * 1.1, s).rotateY(-a), stone, [x + Math.cos(a) * r, y, z + Math.sin(a) * r]) } }
  add(new T.CylinderGeometry(1.62, 1.75, .3, 40), stone, [0, .15, 0]); add(new T.CylinderGeometry(.95, 1.08, 2.5, 40), stone, [0, 1.5, 0]); add(new T.CylinderGeometry(1.16, .95, .3, 40), stone, [0, 2.85, 0]); crown(1.02, 3.12, 10)
  add(new T.CylinderGeometry(.56, .6, 1.15, 32), stone, [0, 3.5, 0]); add(new T.CylinderGeometry(.7, .56, .16, 32), stone, [0, 4.1, 0]); add(new T.ConeGeometry(.78, 1.25, 32), gold, [0, 4.78, 0])
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2, x = Math.cos(a) * 1.24, z = Math.sin(a) * 1.24; add(new T.CylinderGeometry(.33, .38, 1.9, 22), stone, [x, 1.2, z]); add(new T.CylinderGeometry(.43, .33, .16, 22), stone, [x, 2.2, z]); add(new T.ConeGeometry(.47, .8, 22), gold, [x, 2.66, z]) }
  // the gate has a keyhole, because the whole game is about keys
  add(new T.CircleGeometry(.2, 24), glass, [0, 1.42, 1.055]); add(new T.PlaneGeometry(.17, .5), glass, [0, 1.12, 1.065]); for (const x of [-.24, .24]) add(new T.PlaneGeometry(.13, .3), glass, [x, 3.55, .535])
  add(new T.CylinderGeometry(.03, .03, 1.15, 8), gold, [0, 5.75, 0]); const flag = add(new T.PlaneGeometry(1.05, .56, 10, 1).translate(.54, 0, 0), cloth, [0, 6.02, 0]), pos = flag.geometry.attributes.position as T.BufferAttribute
  const mix = (m: T.MeshStandardMaterial, a: string, b: string, k: number) => m.color.set(a).lerp(new T.Color(b), k)
  return { group: g, height: 6.4, wave: t => { for (let i = 0; i < pos.count; i++) { const x = pos.getX(i); pos.setZ(i, Math.sin(x * 5 - t * 5) * .11 * x) } pos.needsUpdate = true },
    paint: (lost, night) => { mix(stone, '#F6E7C8', '#6B5590', lost); mix(gold, '#EFB02E', '#5A25C4', lost); gold.emissive.copy(gold.color); gold.emissiveIntensity = .12 + lost * .5; mix(cloth, '#D8402F', '#6B35D6', lost); glass.emissive.set('#FFC861').lerp(new T.Color('#C79BFF'), lost); glass.emissiveIntensity = .1 + night * 1.8 + lost * 1.8 } }
}

/** Dust, embers and confetti. All of them are the same few hundred small tiles. */
export class Sparks {
  mesh: T.InstancedMesh; private all: { p: T.Vector3; v: T.Vector3; life: number; long: number; size: number; heavy: number; spin: number }[] = []; private next = 0; private m = new T.Matrix4(); private q = new T.Quaternion(); private zero = new T.Matrix4().makeScale(0, 0, 0)
  constructor(private n = 420) { this.mesh = new T.InstancedMesh(new T.BoxGeometry(.2, .2, .05), new T.MeshStandardMaterial({ roughness: .6 }), n); this.mesh.frustumCulled = false; for (let i = 0; i < n; i++) { this.all.push({ p: v(), v: v(), life: 0, long: 1, size: 1, heavy: 1, spin: 0 }); this.mesh.setMatrixAt(i, this.zero); this.mesh.setColorAt(i, new T.Color('#fff')) } }
  burst(at: T.Vector3, colours: string[], n: number, power: number, size = 1, heavy = 1) {
    for (let i = 0; i < n; i++) { const k = this.next; this.next = (this.next + 1) % this.n; const x = this.all[k]!, a = Math.random() * Math.PI * 2, out = Math.random() * power * .6; x.p.copy(at); x.v.set(Math.cos(a) * out, power * (.5 + Math.random() * .7), Math.sin(a) * out); x.long = x.life = .7 + Math.random() * .9 + (heavy < .6 ? 1.2 : 0); x.size = size * (.6 + Math.random() * .8); x.heavy = heavy; x.spin = Math.random() * 9; this.mesh.setColorAt(k, new T.Color(colours[i % colours.length]!)) }
    this.mesh.instanceColor!.needsUpdate = true
  }
  step(dt: number) {
    let any = false; this.all.forEach((x, i) => { if (x.life <= 0) return; any = true; x.life -= dt; x.v.y -= 9 * x.heavy * dt; x.v.multiplyScalar(1 - dt * 1.3); x.p.addScaledVector(x.v, dt); if (x.life <= 0) { this.mesh.setMatrixAt(i, this.zero); return } this.q.setFromEuler(new T.Euler(x.spin + x.life * 5, x.spin * 2 + x.life * 4, 0)); const s = x.size * Math.min(1, x.life / x.long * 2.5); this.mesh.setMatrixAt(i, this.m.compose(x.p, this.q, v(s, s, s))) }); if (any) this.mesh.instanceMatrix.needsUpdate = true
  }
}

/** One part of a playing piece. Without a colour of its own it takes the colour of its kind. */
export interface Part { g: T.BufferGeometry; c?: string }
/** The pieces. Each can be told from its outline alone. */
export function pieces(): Record<string, Part[]> {
  const at = (g: T.BufferGeometry, y: number, x = 0, z = 0) => g.translate(x, y, z), tube = (a: number, b: number, h: number, n = 28) => new T.CylinderGeometry(a, b, h, n), box = (x: number, y: number, z: number, r = .04) => new RoundedBoxGeometry(x, y, z, 2, r)
  const pawn = () => mergeGeometries([new T.LatheGeometry(new T.SplineCurve(([[0, 0], [.36, 0], [.39, .07], [.3, .17], [.19, .4], [.155, .54], [0, .54]] as const).map(([x, y]) => new T.Vector2(x, y))).getPoints(16), 24), at(tube(.24, .2, .07, 24), .55), at(new T.SphereGeometry(.24, 22, 16), .77)])
  const small = (x: number, z: number, s: number) => pawn().scale(s, s, s).translate(x, .16, z)
  const gear = () => { const s = new T.Shape(), n = 8; for (let i = 0; i < n * 4; i++) { const a = (i - .5) / (n * 4) * Math.PI * 2, r = i % 4 < 2 ? .46 : .35, x = Math.cos(a) * r, y = Math.sin(a) * r; if (i) s.lineTo(x, y); else s.moveTo(x, y) } s.closePath(); const h = new T.Path(); h.absarc(0, 0, .15, 0, Math.PI * 2, true); s.holes.push(h); return new T.ExtrudeGeometry(s, { depth: .14, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 2 }).translate(0, 0, -.07) }
  const rack = (w: number, h: number) => [{ g: at(box(w, h, .58, .06), h / 2) }, ...[.22, .42, .62].map(k => ({ g: at(box(w * .78, .1, .03, .012), h * k + .1, 0, .295), c: '#1E2A33' })), ...[.22, .42, .62].map(k => ({ g: at(new T.SphereGeometry(.035, 8, 6), h * k + .1, w * .28, .315), c: '#7DF0B0' }))]
  return {
    person: [{ g: pawn() }], service: [{ g: at(tube(.36, .4, .12), .06), c: '#4B5964' }, { g: at(gear(), .62) }],
    group: [{ g: at(tube(.62, .66, .16, 36), .08) }, { g: mergeGeometries([small(0, -.24, .78), small(-.29, .17, .72), small(.29, .17, .72)]), c: '#E9F5F1' }],
    computer: [{ g: at(box(.54, .07, .36, .03), .035) }, { g: at(box(.1, .2, .08, .02), .15) }, { g: at(box(.86, .58, .1), .52) }, { g: at(box(.74, .45, .03, .012), .53, 0, .05), c: '#8FD0EE' }],
    server: rack(.68, 1.15), controller: [...rack(.78, 1.35), { g: at(box(.86, .12, .66), 1.4), c: '#EFB02E' }, { g: mergeGeometries([-.28, 0, .28].map(x => at(new T.ConeGeometry(.12, .26, 12), 1.56, x))), c: '#EFB02E' }],
    policy: [{ g: at(box(.56, .08, .36, .03), .04), c: '#5E3E70' }, { g: at(box(.68, .88, .09), .5) }, { g: mergeGeometries([.66, .5, .34].map((y, i) => at(new T.BoxGeometry(i === 2 ? .3 : .46, .06, .03), y, i === 2 ? -.08 : 0, .05))), c: '#F7EFFA' }],
    template: [{ g: at(box(.5, .08, .36, .03), .04), c: '#7C5A3A' }, { g: at(box(.96, .66, .08), .44), c: '#FFF6E2' }, { g: mergeGeometries([.58, .46].map(y => at(new T.BoxGeometry(.5, .05, .03), y, -.12, .045))), c: '#B9A27A' }, { g: at(tube(.14, .14, .06, 20).rotateX(Math.PI / 2), .32, .28, .06) }],
    unit: [{ g: at(box(.86, .58, .16, .05), .3) }, { g: at(box(.36, .16, .16, .05), .61, -.22) }, { g: at(box(.74, .42, .03, .012), .3, 0, .085), c: '#FFF3D0' }],
    adminTemplate: [{ g: at(tube(.34, .4, .12), .06), c: '#4B5964' }, { g: at(new T.OctahedronGeometry(.42), .62) }],
  }
}
