/**
 * Tiny in-memory cache shared by the data hooks. A screen that mounts (or
 * re-mounts after a tab switch) starts from the last data any screen
 * loaded, instead of an empty "loading" state, then refreshes quietly in
 * the background. Lives for the life of the page.
 */
const store = new Map()

export function hasCached(key) {
  return store.has(key)
}

export function getCached(key, fallback) {
  return store.has(key) ? store.get(key) : fallback
}

export function setCached(key, value) {
  store.set(key, value)
}
