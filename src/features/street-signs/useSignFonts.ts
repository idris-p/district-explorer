import { useEffect, useState } from 'react';

// Signs measure immediately using fallback fonts, then measure again once the artwork fonts are ready.
export function useSignFonts(primary: string, secondary?: string, tertiary?: string) {
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let active = true;
    const requests = [document.fonts.load(primary)];
    if (secondary) requests.push(document.fonts.load(secondary));
    if (tertiary) requests.push(document.fonts.load(tertiary));
    const ready = requests.length === 1 ? requests[0] : Promise.all(requests);
    ready
      .then(() => {
        if (active) setLoaded(true);
      })
      .catch(() => {
        /* Keep the fallback measurements. */
      });
    return () => {
      active = false;
    };
  }, [primary, secondary, tertiary]);
  return loaded;
}
