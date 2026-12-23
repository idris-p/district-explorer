import { useLayoutEffect, useRef } from 'react';

export function useQueryDropdown(open: boolean) {
  const menu = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const list = menu.current;
    const field = list?.previousElementSibling;
    const panel = list?.closest('.query-builder');
    if (!open || !list || !field || !panel) return;
    const viewport = window.visualViewport;
    const place = () => {
      const rect = field.getBoundingClientRect();
      const bounds = panel.getBoundingClientRect();
      const top = viewport?.offsetTop ?? 0;
      const bottom = top + (viewport?.height ?? window.innerHeight);
      const above = rect.top - top - 8,
        below = bottom - rect.bottom - 8;
      const up = below < 180 && above > below;
      Object.assign(list.style, {
        left: rect.left + 'px',
        width: rect.width + 'px',
        top: up ? 'auto' : rect.bottom + 'px',
        bottom: up ? window.innerHeight - rect.top + 'px' : 'auto',
        visibility: rect.bottom < bounds.top || rect.top > bounds.bottom ? 'hidden' : 'visible',
      });
      list.style.setProperty('--dropdown-space', Math.max(0, up ? above : below) + 'px');
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(panel);
    observer.observe(field);
    panel.addEventListener('scroll', place);
    window.addEventListener('resize', place);
    viewport?.addEventListener('resize', place);
    viewport?.addEventListener('scroll', place);
    return () => {
      observer.disconnect();
      panel.removeEventListener('scroll', place);
      window.removeEventListener('resize', place);
      viewport?.removeEventListener('resize', place);
      viewport?.removeEventListener('scroll', place);
    };
  }, [open]);
  return menu;
}
