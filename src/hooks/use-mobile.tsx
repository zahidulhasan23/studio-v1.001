"use client"

import * as React from "react"

const MOBILE_BREAKPOINT = 768

export function useIsMobile() {
  const [isMobile, setIsMobile] = React.useState(false);
  const [hasMounted, setHasMounted] = React.useState(false);

  React.useEffect(() => {
    // This effect runs only on the client, after the initial render.
    setHasMounted(true);

    const checkDevice = () => {
      setIsMobile(window.innerWidth < MOBILE_BREAKPOINT);
    };

    // Set the initial value on the client.
    checkDevice();

    // Listen for window resize events.
    window.addEventListener("resize", checkDevice);

    // Clean up the event listener on unmount.
    return () => {
      window.removeEventListener("resize", checkDevice);
    };
  }, []); // The empty dependency array ensures this runs only once after mount.

  // On the server and during the initial client render, `hasMounted` is false, so we return `false`.
  // After mounting, `hasMounted` becomes true, and we return the actual `isMobile` state.
  return hasMounted ? isMobile : false;
}
