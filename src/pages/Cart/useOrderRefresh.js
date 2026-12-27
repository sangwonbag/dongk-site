import { useEffect, useState } from "react";

// Returning from a banking app, another tab or the browser back/forward cache
// must revalidate the account-scoped order before offering a transfer again.
export function useOrderRefresh() {
  const [revision, update] = useState(0);
  useEffect(() => {
    function refresh() {
      if (document.visibilityState !== "hidden") update(n => n + 1);
    }
    function restore(event) { if (event.persisted) refresh(); }
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", restore);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", restore);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return [revision, () => update(n => n + 1)];
}
