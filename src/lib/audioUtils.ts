export function formatAppName(raw: string): string {
  const clean = raw.replace(/\.exe$/i, '').trim()
  if (!clean || clean.toLowerCase() === 'system sounds') {
    return 'Sistema'
  }
  const known: Record<string, string> = {
    msedge: 'Edge',
    firefox: 'Firefox',
    chrome: 'Chrome',
    spotify: 'Spotify',
    discord: 'Discord',
  }
  const lower = clean.toLowerCase()
  if (known[lower]) {
    return known[lower]
  }
  return clean.charAt(0).toUpperCase() + clean.slice(1)
}
