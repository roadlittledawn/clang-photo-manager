/**
 * clang-auth tests: token verification, grant → access, return-path
 * validation, and the proxy's CSRF origin check.
 *
 * Hermetic: signs tokens with a throwaway ES256 key and injects its public half
 * with setJwksForTesting, so no auth service, network or database is needed.
 * Cookie and browser behavior are checked manually (docs/clang-auth-migration.md, V1).
 *
 *   npm run test:auth
 */

import assert from 'node:assert/strict'
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWK } from 'jose'
import {
  displayName,
  grantFor,
  isSameOrigin,
  loginUrl,
  resolveToken,
  safeReturnPath,
  setJwksForTesting,
  type AuthSettings,
} from '../../src/lib/auth/clang-auth'

let failed = 0
let passed = 0

async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn()
    passed++
    console.log(`  ✓ ${name}`)
  } catch (err) {
    failed++
    console.log(`  ✗ ${name}`)
    console.log(`    ${err instanceof Error ? err.message : String(err)}`)
  }
}

const settings: AuthSettings = { authBaseUrl: 'https://auth.test', appSlug: 'photos' }

interface SignOptions {
  apps?: Record<string, string[]>
  issuer?: string
  expiresIn?: string | number
  kid?: string
  key?: CryptoKey
  sub?: string | null
}

async function main() {
  const { publicKey, privateKey } = await generateKeyPair('ES256')
  const other = await generateKeyPair('ES256')
  const jwk: JWK = { ...(await exportJWK(publicKey)), kid: 'test-key', alg: 'ES256', use: 'sig' }
  setJwksForTesting(createLocalJWKSet({ keys: [jwk] }))

  function sign(opts: SignOptions = {}): Promise<string> {
    const jwt = new SignJWT({
      email: 'Me@Example.com',
      name: 'Me',
      apps: opts.apps ?? { photos: ['admin'] },
    })
      .setProtectedHeader({ alg: 'ES256', kid: opts.kid ?? 'test-key' })
      .setIssuer(opts.issuer ?? settings.authBaseUrl)
      .setIssuedAt()
      .setJti(crypto.randomUUID())
      .setExpirationTime(opts.expiresIn ?? '15m')
    if (opts.sub !== null) jwt.setSubject(opts.sub ?? 'user-1')
    return jwt.sign(opts.key ?? privateKey)
  }

  console.log('token verification')

  await test('valid token → ok, roles, lowercased email', async () => {
    const state = await resolveToken(await sign(), settings)
    assert.equal(state.status, 'ok')
    if (state.status !== 'ok') return
    assert.equal(state.identity.sub, 'user-1')
    assert.equal(state.identity.email, 'me@example.com')
    assert.equal(state.identity.name, 'Me')
    assert.deepEqual(state.identity.roles, ['admin'])
  })

  await test('grant with no roles → ok (any grant means access)', async () => {
    const state = await resolveToken(await sign({ apps: { photos: [] } }), settings)
    assert.equal(state.status, 'ok')
    if (state.status === 'ok') assert.deepEqual(state.identity.roles, [])
  })

  await test('grant for another app only → forbidden', async () => {
    const state = await resolveToken(await sign({ apps: { cooking: ['admin'] } }), settings)
    assert.deepEqual(state, { status: 'forbidden', email: 'Me@Example.com' })
  })

  await test('missing token → anonymous', async () => {
    assert.deepEqual(await resolveToken(undefined, settings), { status: 'anonymous' })
  })

  await test('garbage token → anonymous', async () => {
    assert.deepEqual(await resolveToken('not.a.jwt', settings), { status: 'anonymous' })
  })

  await test('expired token (beyond clock tolerance) → anonymous', async () => {
    const token = await sign({ expiresIn: Math.floor(Date.now() / 1000) - 120 })
    assert.deepEqual(await resolveToken(token, settings), { status: 'anonymous' })
  })

  await test('wrong issuer → anonymous', async () => {
    const token = await sign({ issuer: 'https://evil.test' })
    assert.deepEqual(await resolveToken(token, settings), { status: 'anonymous' })
  })

  await test('signed by an unknown key (same kid) → anonymous', async () => {
    const token = await sign({ key: other.privateKey })
    assert.deepEqual(await resolveToken(token, settings), { status: 'anonymous' })
  })

  await test('unknown kid → anonymous', async () => {
    const token = await sign({ kid: 'other-key' })
    assert.deepEqual(await resolveToken(token, settings), { status: 'anonymous' })
  })

  await test('HS256 token → anonymous', async () => {
    const secret = new TextEncoder().encode('a-shared-secret-that-is-long-enough!')
    const token = await new SignJWT({ email: 'me@example.com', apps: { photos: ['admin'] } })
      .setProtectedHeader({ alg: 'HS256', kid: 'test-key' })
      .setSubject('user-1')
      .setIssuer(settings.authBaseUrl)
      .setExpirationTime('15m')
      .sign(secret)
    assert.deepEqual(await resolveToken(token, settings), { status: 'anonymous' })
  })

  await test('missing sub → anonymous', async () => {
    const token = await sign({ sub: null })
    assert.deepEqual(await resolveToken(token, settings), { status: 'anonymous' })
  })

  console.log('helpers')

  await test('grantFor', () => {
    assert.deepEqual(grantFor({ apps: { photos: ['admin'] } }, 'photos'), ['admin'])
    assert.deepEqual(grantFor({ apps: { photos: [] } }, 'photos'), [])
    assert.equal(grantFor({ apps: { cooking: ['admin'] } }, 'photos'), null)
    assert.equal(grantFor({ apps: {} }, 'photos'), null)
  })

  await test("displayName falls back to the email's local part", () => {
    assert.equal(displayName({ name: 'Kim', email: 'k@x.com' }), 'Kim')
    assert.equal(displayName({ name: null, email: 'kim@x.com' }), 'kim')
    assert.equal(displayName({ name: '  ', email: 'kim@x.com' }), 'kim')
  })

  await test('safeReturnPath keeps local paths and rejects everything else', () => {
    assert.equal(safeReturnPath('/albums'), '/albums')
    assert.equal(safeReturnPath('/search?q=beach'), '/search?q=beach')
    assert.equal(safeReturnPath(null), '/')
    assert.equal(safeReturnPath(''), '/')
    assert.equal(safeReturnPath('https://evil.test/'), '/')
    assert.equal(safeReturnPath('//evil.test/'), '/')
    assert.equal(safeReturnPath('/\\evil.test/'), '/')
    assert.equal(safeReturnPath('javascript:alert(1)'), '/')
  })

  await test('loginUrl encodes the return URL', () => {
    assert.equal(
      loginUrl('https://photos.test/albums?x=1', 'https://auth.test'),
      'https://auth.test/login?redirect_uri=https%3A%2F%2Fphotos.test%2Falbums%3Fx%3D1',
    )
  })

  console.log('CSRF origin check')

  const app = 'https://photos.clintonlangosch.com'

  await test('same Origin → allowed', () => {
    assert.equal(isSameOrigin(app, null, app), true)
  })

  await test('no Origin, same-origin Referer → allowed', () => {
    assert.equal(isSameOrigin(null, `${app}/albums/1`, app), true)
  })

  await test('sibling subdomain Origin → refused', () => {
    assert.equal(isSameOrigin('https://cooking.clintonlangosch.com', null, app), false)
  })

  await test('foreign Origin wins over a same-origin Referer → refused', () => {
    assert.equal(isSameOrigin('https://evil.test', `${app}/`, app), false)
  })

  await test('neither header, or "null" Origin → refused', () => {
    assert.equal(isSameOrigin(null, null, app), false)
    assert.equal(isSameOrigin('null', null, app), false)
  })

  await test('http vs https → refused', () => {
    assert.equal(isSameOrigin('http://photos.clintonlangosch.com', null, app), false)
  })

  console.log(`\n${passed} passed, ${failed} failed`)
  if (failed > 0) process.exit(1)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
