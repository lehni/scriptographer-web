// Scripts travel in links, compressed into the URL's hash, so that people
// share them without a server: '#script=' and the name and source as
// base64url of deflated JSON.

export async function createShareHash(name: string, source: string) {
  const bytes = await transform(
    new TextEncoder().encode(JSON.stringify({ name, source })),
    new CompressionStream('deflate-raw')
  )
  return `#script=${
    bytes.toBase64({ alphabet: 'base64url', omitPadding: true })
  }`
}

// The script that `hash` carries, or null:
export async function readShareHash(
  hash: string
): Promise<{ name: string; source: string } | null> {
  const [, data] = hash.match(/^#script=([\w-]+)$/) ?? []
  if (data) {
    try {
      const bytes = await transform(
        Uint8Array.fromBase64(data, { alphabet: 'base64url' }),
        new DecompressionStream('deflate-raw')
      )
      const { name, source } = JSON.parse(new TextDecoder().decode(bytes))
      // A plain file name, which stays one in a URL:
      if (
        typeof name === 'string' &&
        /^[^./\\?#%\s][^/\\?#%\n]*$/.test(name) &&
        typeof source === 'string'
      ) {
        return { name, source }
      }
    } catch {
      // A link that broke on its way:
    }
  }
  return null
}

async function transform(
  bytes: Uint8Array<ArrayBuffer>,
  stream: TransformStream
) {
  const response = new Response(new Blob([bytes]).stream().pipeThrough(stream))
  return new Uint8Array(await response.arrayBuffer())
}
