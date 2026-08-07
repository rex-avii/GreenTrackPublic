import { useEffect, useRef, useState } from "react";

// Re-runs `fn` every `ms` while the tab is visible, and immediately on refocus.
export const useLivePolling = (fn, ms = 10000) => {
  const [lastUpdated, setLastUpdated] = useState(null);
  const ref = useRef(fn);
  ref.current = fn;

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (document.hidden) return;
      await ref.current();
      if (!cancelled) setLastUpdated(new Date());
    };
    run();
    const id = setInterval(run, ms);
    document.addEventListener("visibilitychange", run);
    return () => {
      cancelled = true;
      clearInterval(id);
      document.removeEventListener("visibilitychange", run);
    };
  }, [ms]);

  return lastUpdated;
};
