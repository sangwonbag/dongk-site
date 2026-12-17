import { useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";
import { shouldResetMobileScroll, scrollToPageTop } from "../../utils/mobileRouteScroll";

const MOBILE_QUERY = "(max-width: 767.98px)";


/**
 * BrowserRouter keeps the same document across page changes.
 * Mobile pages should open at the top, not at the previous page's footer.
 */
export default function MobileRouteScroll() {
  const location = useLocation();
  const navigationType = useNavigationType();
  const previousLocation = useRef(null);

  useLayoutEffect(() => {
    const media = window.matchMedia(MOBILE_QUERY);
    const history = window.history;
    if (!("scrollRestoration" in history)) return;
    const original = history.scrollRestoration;
    const sync = () => {
      history.scrollRestoration = media.matches ? "manual" : original;
    };
    sync();
    if (media.addEventListener) media.addEventListener("change", sync);
    else media.addListener(sync);
    return () => {
      if (media.removeEventListener) media.removeEventListener("change", sync);
      else media.removeListener(sync);
      history.scrollRestoration = original;
    };
  }, []);

  useLayoutEffect(() => {
    const previous = previousLocation.current;
    previousLocation.current = location;
    if (!window.matchMedia(MOBILE_QUERY).matches) return;

    if (!shouldResetMobileScroll(previous, location, navigationType)) return;

    scrollToPageTop();
    // Reassert once after outgoing modal effects release body scroll locks
    // and the browser completes the current history navigation.
    const frame = window.requestAnimationFrame(scrollToPageTop);
    return () => window.cancelAnimationFrame(frame);
  }, [location, navigationType]);

  return null;
}
