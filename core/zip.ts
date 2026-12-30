/** Unpacks a zip file, in the browser as well as in a terminal. */
const MOST = 1_500_000_000
export async function unzip(bytes: Uint8Array): Promise<{ name: string; text: string }[]> {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), out: { name: string; text: string }[] = []
  let end = bytes.length - 22; while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--
  if (end < 0) throw new Error('This is not a zip file.')
  let at = v.getUint32(end + 16, true), sum = 0
  for (let n = v.getUint16(end + 10, true); n > 0; n--) {
    if (v.getUint32(at, true) !== 0x02014b50) throw new Error('This zip file is damaged.')
    const flags = v.getUint16(at + 8, true), how = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true), a = v.getUint16(at + 28, true), b = v.getUint16(at + 30, true), c = v.getUint16(at + 32, true), start = v.getUint32(at + 42, true)
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + a)); at += 46 + a + b + c
    if (!/\.json$/i.test(name)) continue
    if (flags & 1) throw new Error('This zip file has a password. Unpack it first.')
    if (how !== 0 && how !== 8) throw new Error('This zip file is packed in a way that cannot be read here. Unpack it first.')
    const from = start + 30 + v.getUint16(start + 26, true) + v.getUint16(start + 28, true), part = bytes.slice(from, from + size)
    const data = how === 0 ? part : new Uint8Array(await new Response(new Blob([part]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer())
    if ((sum += data.length) > MOST) throw new Error('This zip file is too large.')
    out.push({ name, text: new TextDecoder().decode(data) })
  }
  return out
}
