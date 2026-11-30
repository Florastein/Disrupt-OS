import type { PasswordCredential } from './types'

const ITERATIONS = 600_000
const KEY_LENGTH = 256

function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

function fromBase64(value: string): Uint8Array {
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0))
}

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Secure password hashing is unavailable in this browser. You can continue as Guest.')
  }
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, key, KEY_LENGTH)
  return new Uint8Array(bits)
}

export async function createPasswordCredential(password: string): Promise<PasswordCredential> {
  if (!globalThis.crypto?.getRandomValues) {
    throw new Error('Secure password hashing is unavailable in this browser. You can continue as Guest.')
  }
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const hash = await derive(password, salt, ITERATIONS)
  return {
    algorithm: 'PBKDF2-SHA-256',
    iterations: ITERATIONS,
    salt: toBase64(salt),
    hash: toBase64(hash),
  }
}

export async function verifyPassword(password: string, credential: PasswordCredential): Promise<boolean> {
  const salt = fromBase64(credential.salt)
  const expected = fromBase64(credential.hash)
  const actual = await derive(password, salt, credential.iterations)
  if (actual.length !== expected.length) return false
  let difference = 0
  for (let index = 0; index < actual.length; index++) difference |= actual[index] ^ expected[index]
  return difference === 0
}

export function isPasswordCredential(value: unknown): value is PasswordCredential {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Partial<PasswordCredential>
  return (
    candidate.algorithm === 'PBKDF2-SHA-256' &&
    typeof candidate.iterations === 'number' && candidate.iterations >= 100_000 && candidate.iterations <= 1_000_000 &&
    typeof candidate.salt === 'string' && typeof candidate.hash === 'string'
  )
}
