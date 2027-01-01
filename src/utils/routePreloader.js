/**
 * Stable hook for navigation controls. Routes load on demand in App.jsx;
 * automatic idle preloading stays disabled so mobile visitors do not download
 * catalogue/search data for pages they have not opened.
 */
export function preloadRoute(path) {
  // Intentionally no background request.
}

export function setupIdlePreload() {
  return () => {};
}

