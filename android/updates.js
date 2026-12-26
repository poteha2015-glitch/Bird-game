const repository = 'poteha2015-glitch/Bird-game'
const versionPattern = /^(0|[1-9]\d{0,3})\.(0|[1-9]\d?)\.(0|[1-9]\d?)$/

export function versionCode(version) {
  const match = versionPattern.exec(version)
  if (!match) return 0
  return Number(match[1]) * 10000 + Number(match[2]) * 100 + Number(match[3])
}

// Only offer a newer stable release with the expected APK in this project's repository.
export function updateFor(current, release) {
  const tag = release?.tag_name
  if (typeof tag !== 'string' || !tag.startsWith('v') || release.draft || release.prerelease) return null
  const next = tag.slice(1)
  if (!versionCode(current) || versionCode(next) <= versionCode(current)) return null
  const url = `https://github.com/${repository}/releases/download/${tag}/Bird-Game.apk`
  if (
    !release.assets?.some(
      (a) =>
        a.name === 'Bird-Game.apk' &&
        a.browser_download_url === url &&
        a.state === 'uploaded' &&
        a.size > 0,
    )
  )
    return null
  return { version: next, url }
}

export async function checkRelease(version) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 6000)
  try {
    const response = await fetch(`https://api.github.com/repos/${repository}/releases/latest`, {
      credentials: 'omit',
      cache: 'no-store',
      signal: controller.signal,
      referrerPolicy: 'no-referrer',
    })
    if (response.status === 404) return null
    if (!response.ok) throw Error('Release check failed')
    return updateFor(version, await response.json())
  } finally {
    clearTimeout(timer)
  }
}
