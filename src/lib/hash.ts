/**
 * Computes a SHA-256 hash of a File using the SubtleCrypto API.
 * Runs entirely in the browser — no server round-trip needed.
 */
export async function sha256File(file: File): Promise<string> {
  const buffer = await file.arrayBuffer()
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer)
  const hashArray = Array.from(new Uint8Array(hashBuffer))
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('')
}
