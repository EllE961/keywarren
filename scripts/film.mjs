// Films the app one picture at a time. The clock of the page stands still between two pictures, so no moment is ever missed.
import { execFileSync } from 'node:child_process'
import { statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const STEP = 40
export const ffmpeg = (cwd, ...a) => execFileSync('ffmpeg', ['-y', '-v', 'error', '-threads', '4', ...a], { cwd, stdio: 'inherit' })

export async function film({ send, js }, out) {
  await js(`let now=performance.now(), id=0, due=[], later=[]; performance.now=()=>now
    // Long waits of the app follow the clock of the film. Short ones stay real.
    const real=window.setTimeout.bind(window), stop=window.clearTimeout.bind(window); window.setTimeout=(f,ms,...a)=>{ if(!(ms>=100)) return real(f,ms,...a); later.push([1e6+ ++id,now+ms,()=>f(...a)]); return 1e6+id }; window.clearTimeout=i=>{ later=later.filter(l=>l[0]!==i); stop(i) }
    window.requestAnimationFrame=f=>{ due.push([++id,f]); return id }; window.cancelAnimationFrame=i=>{ due=due.filter(d=>d[0]!==i) }
    window.step=ms=>{ now+=ms; const ripe=later.filter(l=>l[1]<=now); later=later.filter(l=>l[1]>now); for(const l of ripe) l[2](); const all=due; due=[]; for(const [,f] of all) f(now)
      for(const a of document.getAnimations()){ const end=a.effect.getComputedTiming().endTime, t=(a.currentTime??0)+ms; if(t>=end) a.finish(); else { a.pause(); a.currentTime=t } } }
    await new Promise(r=>real(r,200))`)
  let n = 0
  const step = () => js(`step(${STEP}); await new Promise(r=>setTimeout(r,8))`)
  const rest = async ms => {
    for (let i = Math.max(1, Math.round(ms / STEP)); i; i--) { await step(); writeFileSync(join(out, `${String(n++).padStart(5, '0')}.png`), Buffer.from((await send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true })).result.data, 'base64')) }
  }
  return {
    rest,
    /** Seconds filmed so far. */
    at: () => n * STEP / 1000,
    /** Goes on until something is true. With `cut`, the wait is left out of the film. */
    async until(what, cut = false) {
      for (let i = 0; i < 1500; i++) { if (await js(`return !!(${what})`)) return; if (cut) { await step(); await new Promise(r => setTimeout(r, 20)) } else await rest(STEP) }
      throw new Error(`Waited too long for ${what}`)
    },
    /** `cuts` keeps only these parts, each [from, seconds]. */
    gif(file, width, colours, cuts = [[0, n * STEP / 1000]]) {
      const parts = cuts.map(([s, d], i) => `[0:v]trim=${s}:${s + d},setpts=PTS-STARTPTS[c${i}]`).join(';')
      ffmpeg(out, '-framerate', String(1000 / STEP), '-i', '%05d.png', '-filter_complex', `${parts};${cuts.map((_, i) => `[c${i}]`).join('')}concat=n=${cuts.length},scale=${width}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=${colours}:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle`, file)
      return `${cuts.reduce((s, c) => s + c[1], 0).toFixed(0)} s, ${1000 / STEP} pictures a second, ${(statSync(file).size / 1e6).toFixed(1)} MB`
    },
  }
}
