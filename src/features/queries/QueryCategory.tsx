import { useQueryDropdown } from './useQueryDropdown';
import { useEffect, useRef, useState } from 'react';

const branches: Record<string, string[]> = {
  root: ['Boundaries', 'Transport'],
  Boundaries: ['Counties', 'Boroughs', 'Postcode districts'],
  Transport: ['National Rail', 'TfL'],
  'National Rail': ['National Rail operators', 'National Rail stations'],
  TfL: [
    'Underground',
    'Overground',
    'Elizabeth line',
    'DLR',
    'Trams',
    'Buses',
    'TfL modes',
    'TfL stations',
  ],
  Underground: ['Underground lines', 'Underground stations'],
  Overground: ['Overground lines', 'Overground stations'],
  'Elizabeth line': ['Elizabeth line stations'],
  DLR: ['DLR stations'],
  Trams: ['Tram stops'],
  Buses: ['Bus routes', 'Bus stops'],
};
export default function QueryCategory({
  available,
  value,
  onChange,
}: {
  available: Set<string>;
  value: string;
  onChange: (category: string) => void;
}) {
  const [branch, setBranch] = useState<string | null>(null);
  const trigger = useRef<HTMLButtonElement>(null),
    menu = useQueryDropdown(!!branch);
  const parent = (item: string) =>
    Object.keys(branches).find((key) => branches[key].includes(item)) ?? 'root';
  const visible = (item: string): boolean =>
    branches[item] ? branches[item].some(visible) : available.has(item);
  function close() {
    setBranch(null);
    trigger.current?.focus();
  }
  useEffect(() => {
    if (branch) {
      const choice =
        menu.current?.querySelector<HTMLButtonElement>('[aria-current="true"]') ??
        menu.current?.querySelector<HTMLButtonElement>('button[data-choice]');
      choice?.focus();
    }
  }, [branch]);
  return (
    <div
      className="query-category"
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setBranch(null);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && branch) {
          e.preventDefault();
          close();
        }
      }}
    >
      <span className="query-field-label" id="query-category-label">
        Find all
      </span>
      <button
        type="button"
        id="find-all-category"
        aria-labelledby="query-category-label find-all-category"
        ref={trigger}
        aria-expanded={!!branch}
        onClick={() => setBranch(branch ? null : parent(value))}
      >
        {value || 'Choose category'} <span aria-hidden="true">▾</span>
      </button>
      {branch && (
        <div
          className="query-category-options"
          ref={menu}
          onKeyDown={(e) => {
            if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
            const buttons = Array.from(e.currentTarget.querySelectorAll('button'));
            const index = buttons.indexOf(e.target as HTMLButtonElement);
            e.preventDefault();
            buttons[
              (index + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
            ].focus();
          }}
        >
          {branch !== 'root' && (
            <button
              type="button"
              className="query-category-back"
              onClick={() => setBranch(parent(branch))}
            >
              <svg
                aria-hidden="true"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M20 12H4m7-7-7 7 7 7" />
              </svg>
              Back
            </button>
          )}
          {branches[branch].filter(visible).map((item) => (
            <button
              type="button"
              key={item}
              data-choice=""
              aria-current={value === item || undefined}
              onClick={() => {
                if (branches[item]) setBranch(item);
                else {
                  if (item !== value) onChange(item);
                  close();
                }
              }}
            >
              {item}
              {branches[item] && <span aria-hidden="true">›</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
