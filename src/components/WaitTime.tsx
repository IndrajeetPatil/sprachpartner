import { useEffect, useState } from "react";

/** Show elapsed time for slow operations without announcing every tick. */
function WaitTime() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const start = performance.now();
    const timer = window.setInterval(() => {
      setSeconds(Math.floor((performance.now() - start) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, []);
  return seconds < 5 ? null : (
    <span
      aria-hidden="true"
      className="ml-2 text-sm font-normal text-muted tabular-nums"
    >
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
    </span>
  );
}

export { WaitTime };
