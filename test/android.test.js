import { test } from 'node:test'
import assert from 'node:assert/strict'
import { updateFor, versionCode } from '../android/updates.js'
import { roomEndpoint } from '../public/network.js'

test('APK version codes increase across patches, minor and major Android releases', () => {
  assert.equal(versionCode('1.0.0'), 10000)
  assert(versionCode('1.3.4') > versionCode('1.3.3'))
  assert(versionCode('1.4.0') > versionCode('1.3.99'))
  assert(versionCode('2.0.0') > versionCode('1.99.99'))
  for (const name of ['1.2', '1.2.3-beta', '2.3.445', '01.1.1']) assert.equal(versionCode(name), 0)
})
test('Update prompt accepts only a newer stable APK on the project release page', () => {
  const url = 'https://github.com/poteha2015-glitch/Bird-game/releases/download/v1.1.0/Bird-Game.apk'
  const apk = { name: 'Bird-Game.apk', size: 1234, state: 'uploaded', browser_download_url: url }
  const release = { tag_name: 'v1.1.0', assets: [apk] }
  assert.deepEqual(updateFor('1.0.0', release), { version: '1.1.0', url })
  for (const change of [
    { draft: true },
    { prerelease: true },
    { assets: [] },
    { tag_name: 'v1.1.0-beta' },
    { assets: [{ ...apk, browser_download_url: 'https://example.org/Bird-Game.apk' }] },
    { assets: [{ ...apk, size: 0 }] },
  ]) {
    assert.equal(updateFor('1.0.0', { ...release, ...change }), null)
  }
  assert.equal(updateFor('1.1.0', release), null)
  assert.equal(updateFor('1.2.0', release), null)
})
test('Packaged clients connect to secure game sockets without forwarding URL secrets', () => {
  assert.equal(roomEndpoint('https://game.example.org:443/'), 'wss://game.example.org/play')
  assert.equal(roomEndpoint('wss://game.example.org:3456/play'), 'wss://game.example.org:3456/play')
  for (const url of [
    '',
    'http://game.example.org',
    'https://user@game.example.org',
    'https://game.example.org/play?code=1',
    'https://game.example.org/other',
  ]) {
    assert.equal(roomEndpoint(url), null)
  }
})
