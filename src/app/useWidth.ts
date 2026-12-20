import { useCallback, useState } from 'react';

/** An element's width in px, kept up to date; 0 while it is not shown. */
function useWidth(): [(element: HTMLElement | null) => (() => void) | undefined, number] {
  const [width, setWidth] = useState(0);
  const ref = useCallback((element: HTMLElement | null) => {
    if (!element) return undefined;
    const read = () => setWidth(element.clientWidth);
    read();
    const observer = new ResizeObserver(read);
    observer.observe(element);
    return () => {
      observer.disconnect();
      setWidth(0);
    };
  }, []);
  return [ref, width];
}

export { useWidth };
