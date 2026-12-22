// In-memory brute-force protection for POST /api/auth/login.
// - 5 failed attempts for the same IP + username -> temporary lock (5 min, doubles on repeat up to 30 min).
// - 30 failed attempts from the same IP across any usernames -> temporary IP lock (15 min, doubles up to 60 min).
// A successful login clears the IP+username failure record.

const WINDOW_MS = 15 * 60 * 1000
const STRIKE_RESET_MS = 60 * 60 * 1000
const ACCOUNT_MAX_FAILURES = 5
const ACCOUNT_BASE_LOCK_MS = 5 * 60 * 1000
const ACCOUNT_MAX_LOCK_MS = 30 * 60 * 1000
const IP_MAX_FAILURES = 30
const IP_BASE_LOCK_MS = 15 * 60 * 1000
const IP_MAX_LOCK_MS = 60 * 60 * 1000
const MAX_ENTRIES = 5000

const accountEntries = new Map()
const ipEntries = new Map()

function normalizeKey(value) {
  return String(value || '').trim().toLowerCase()
}

function keysFor({ ip, username }) {
  const ipKey = normalizeKey(ip) || 'unknown'
  const userKey = normalizeKey(username)
  return {
    accountKey: `${ipKey}|${userKey}`,
    ipKey,
  }
}

function isExpired(entry, now) {
  return entry.lockedUntil <= now && now - entry.lastFailureAt > 2 * WINDOW_MS
}

function pruneMap(map, now) {
  for (const [key, entry] of map) {
    if (isExpired(entry, now)) map.delete(key)
  }
}

function bump(map, key, config, now) {
  if (map.size >= MAX_ENTRIES) {
    pruneMap(map, now)
    while (map.size >= MAX_ENTRIES) {
      const oldest = map.keys().next().value
      if (oldest === undefined) break
      map.delete(oldest)
    }
  }

  let entry = map.get(key)
  if (!entry) {
    entry = {
      failures: 0,
      windowStart: now,
      lockedUntil: 0,
      strikes: 0,
      lastFailureAt: now,
    }
    map.set(key, entry)
  }

  // Already locked: do not extend the lock on rejected requests.
  if (entry.lockedUntil > now) return entry

  if (now - entry.lastFailureAt > STRIKE_RESET_MS) {
    entry.strikes = 0
    entry.failures = 0
  }
  if (now - entry.windowStart > WINDOW_MS) {
    entry.failures = 0
    entry.windowStart = now
  }

  entry.failures += 1
  entry.lastFailureAt = now

  if (entry.failures >= config.maxFailures) {
    entry.strikes += 1
    const duration = Math.min(
      config.baseLockMs * 2 ** (entry.strikes - 1),
      config.maxLockMs,
    )
    entry.lockedUntil = now + duration
    entry.failures = 0
    entry.windowStart = now
  }

  return entry
}

function retryAfterSeconds(entry, now) {
  if (!entry || entry.lockedUntil <= now) return 0
  return Math.max(1, Math.ceil((entry.lockedUntil - now) / 1000))
}

export function checkLoginAllowed({ ip, username }) {
  const now = Date.now()
  const { accountKey, ipKey } = keysFor({ ip, username })

  const account = accountEntries.get(accountKey)
  const ipEntry = ipEntries.get(ipKey)
  const accountWait = retryAfterSeconds(account, now)
  const ipWait = retryAfterSeconds(ipEntry, now)
  const wait = Math.max(accountWait, ipWait)

  if (wait > 0) {
    return { limited: true, retryAfterSeconds: wait }
  }
  return { limited: false, retryAfterSeconds: 0 }
}

export function recordLoginFailure({ ip, username }) {
  const now = Date.now()
  const { accountKey, ipKey } = keysFor({ ip, username })

  bump(
    accountEntries,
    accountKey,
    {
      maxFailures: ACCOUNT_MAX_FAILURES,
      baseLockMs: ACCOUNT_BASE_LOCK_MS,
      maxLockMs: ACCOUNT_MAX_LOCK_MS,
    },
    now,
  )
  bump(
    ipEntries,
    ipKey,
    {
      maxFailures: IP_MAX_FAILURES,
      baseLockMs: IP_BASE_LOCK_MS,
      maxLockMs: IP_MAX_LOCK_MS,
    },
    now,
  )
}

export function clearLoginFailures({ ip, username }) {
  const { accountKey } = keysFor({ ip, username })
  accountEntries.delete(accountKey)
}

// Keep memory bounded even when nobody logs in.
const cleanupTimer = setInterval(() => {
  const now = Date.now()
  pruneMap(accountEntries, now)
  pruneMap(ipEntries, now)
}, 5 * 60 * 1000)
cleanupTimer.unref?.()
