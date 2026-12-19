// Filter/search and anchor changes within a page should not interrupt reading.
export function shouldResetMobileScroll(previous, current, navigationType) {
  return !previous || previous.pathname !== current.pathname ||
    (navigationType === "PUSH" &&
      previous.key !== current.key &&
      previous.search === current.search &&
      previous.hash === current.hash);
}

export function scrollToPageTop() {
  try {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  } catch {
    // Some older mobile Safari versions only support positional arguments.
    window.scrollTo(0, 0);
  }
}

// Desktop preserves browser history restoration and in-page filters/anchors.
// Only a true product-list return with an existing offset skips the reset.
export function shouldResetRouteScroll(
  previous, current, navigationType,
  { isMobile = false, hasSavedMaterialsScroll = false } = {},
) {
  if (isMobile) return shouldResetMobileScroll(previous, current, navigationType);
  if (!previous || !["PUSH", "REPLACE"].includes(navigationType) ||
    previous.pathname === current.pathname) return false;
  const returningToMaterials = /^\/materials\/[^/]+\/?$/.test(previous.pathname) &&
    current.pathname === "/materials" && hasSavedMaterialsScroll;
  return !returningToMaterials;
}
