export function createPinVerifier(secret: string) {
  const encoder = new TextEncoder()
  let key: Promise<CryptoKey> | undefined
  return async (pin: string) => {
    if (encoder.encode(secret).byteLength < 32) throw new Error('Staff PIN key is not configured')
    key ??= crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
    const bytes = new Uint8Array(await crypto.subtle.sign('HMAC', await key, encoder.encode('preptrack:staff-pin:' + pin)))
    return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
  }
}
