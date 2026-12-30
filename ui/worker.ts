/** The slow questions, away from the screen: the odds of many weeks, and the repair plan. */
import type { Directory } from '../core/design.ts'
import { odds, type Move } from '../core/live.ts'
import { plan } from '../core/repair.ts'
onmessage = (e: MessageEvent<{ n: number; d: Directory; start?: string; moves: Move[] }>) => {
  const { n, d, start, moves } = e.data, p = plan(d)
  postMessage({ n, plan: p, now: odds(d, { start, moves }, 200), later: p.fixes.length ? odds(p.after.at(-1)!, { start }, 200) : null })
}
