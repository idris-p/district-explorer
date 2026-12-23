import type { BusStopType } from '../transport/busStops';
import type { StationType } from '../transport/stations';
import type { CSSProperties } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { LocationIcon } from './ObjectGroup';

export interface SearchObject {
  interchange?: string;
  area?: string;
  id: string;
  name: string;
  type:
    | BusStopType
    | StationType
    | 'National Rail operator'
    | 'County'
    | 'Borough'
    | 'Underground line'
    | 'Postcode district'
    | 'TfL mode'
    | 'Overground line'
    | 'Bus route';
  colour: string;
}
function isBusPoint(object: SearchObject) {
  return object.type === 'Bus stop' || object.type === 'Bus stand';
}
interface Props {
  objects: SearchObject[];
  selectedIds: string[];
  forced: Map<string, string>;
  onToggle: (id: string) => void;
  onFocus: (id: string, showDetails?: boolean) => void;
  loading: boolean;
  error: string;
}
export default function ObjectSearch({
  objects,
  selectedIds,
  forced,
  onToggle,
  onFocus,
  loading,
  error,
}: Props) {
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [limit, setLimit] = useState(100);
  const [filterOpen, setFilterOpen] = useState(false);
  const [excluded, setExcluded] = useState<Set<SearchObject['type']>>(() => new Set());
  const filterButton = useRef<HTMLButtonElement>(null);
  const types = useMemo(() => [...new Set(objects.map((o) => o.type))].sort(), [objects]);
  const closeMenus = () => {
    setExpanded(false);
    setFilterOpen(false);
  };
  const selected = useMemo(() => new Set(selectedIds), [selectedIds]);
  const names = useMemo(() => objects.map((o) => o.name.toLowerCase()), [objects]);
  const prefix = query.trim().toLowerCase();
  const results = useMemo(
    () =>
      !expanded || !prefix
        ? []
        : objects.filter(
            (object, index) => !excluded.has(object.type) && names[index].startsWith(prefix),
          ),
    [expanded, prefix, objects, excluded, names],
  );
  const visible = !filterOpen && expanded && query.trim().length > 0;
  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) closeMenus();
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, []);
  return (
    <div
      className="search"
      ref={root}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget as Node))
          closeMenus();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          if (filterOpen) {
            setFilterOpen(false);
            filterButton.current?.focus();
          } else {
            input.current?.focus();
            setExpanded(false);
          }
        }
        if (event.key === 'ArrowDown' && event.target === input.current && query.trim()) {
          event.preventDefault();
          if (!visible) {
            setExpanded(true);
            return;
          }
          root.current?.querySelector<HTMLElement>('.search-result :is(input,button):enabled')?.focus();
        }
      }}
    >
      <div className="search-field">
        <input
          ref={input}
          type="text"
          aria-label="Search map objects"
          aria-controls={visible ? 'object-search-results' : undefined}
          autoComplete="off"
          placeholder="Search..."
          value={query}
          onClick={() => setExpanded(true)}
          onFocus={() => {
            setFilterOpen(false);
            setExpanded(true);
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            setLimit(100);
            setExpanded(true);
          }}
        />
        {query && (
          <button
            aria-label="Clear search"
            onClick={() => {
              setQuery('');
              input.current?.focus();
            }}
          >
            ×
          </button>
        )}
      </div>
      <button
        type="button"
        ref={filterButton}
        className="search-filter-button"
        aria-label={excluded.size ? 'Filter search results (filters active)' : 'Filter search results'}
        title="Filter search results"
        aria-expanded={filterOpen}
        aria-controls={filterOpen ? 'object-type-filters' : undefined}
        onClick={() => {
          setFilterOpen(!filterOpen);
          setExpanded(true);
        }}
      >
        <svg
          aria-hidden="true"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill={excluded.size ? 'currentColor' : 'none'}
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        >
          <path d="M3 4h18l-7 8v7l-4 2v-9z" />
        </svg>
      </button>
      {filterOpen && (
        <fieldset id="object-type-filters" className="search-type-filters">
          <legend>Object types</legend>
          {types.map((type) => (
            <label key={type}>
              <input
                type="checkbox"
                checked={!excluded.has(type)}
                onChange={(event) => {
                  const include = event.target.checked;
                  setExcluded((previous) => {
                    const next = new Set(previous);
                    if (include) next.delete(type);
                    else next.add(type);
                    return next;
                  });
                  setLimit(100);
                }}
              />
              {type}
            </label>
          ))}
        </fieldset>
      )}
      {visible && (
        <div
          id="object-search-results"
          className="search-results"
          role="region"
          aria-label="Matching map objects"
        >
          {error ? (
            <p role="status">Search unavailable: {error}</p>
          ) : loading ? (
            <p role="status">Loading objects…</p>
          ) : results.length === 0 ? (
            <p role="status">No objects match “{query.trim()}”.</p>
          ) : (
            <>
              <p className="search-result-count" role="status">
                {results.length} {results.length === 1 ? 'result' : 'results'}
              </p>
              {results.slice(0, limit).map((object) => (
                <div
                  key={object.id}
                  style={{ '--object-colour': object.colour } as CSSProperties}
                  className={'search-result' + (selected.has(object.id) ? ' is-selected' : '')}
                >
                  <input
                    disabled={forced.has(object.id)}
                    title={forced.get(object.id)}
                    aria-label={`Show ${object.name}`}
                    type="checkbox"
                    style={{ accentColor: object.colour }}
                    checked={selected.has(object.id)}
                    onChange={() => onToggle(object.id)}
                  />
                  <button
                    type="button"
                    className="search-result-text"
                    disabled={!isBusPoint(object) && forced.has(object.id)}
                    title={forced.get(object.id)}
                    aria-pressed={isBusPoint(object) ? undefined : selected.has(object.id)}
                    onClick={() => {
                      if (isBusPoint(object)) {
                        if (!selected.has(object.id)) onToggle(object.id);
                        onFocus(object.id, true);
                        setExpanded(false);
                      } else onToggle(object.id);
                    }}
                  >
                    <span>{object.name}</span>
                    <small>
                      {object.type}
                      {forced.has(object.id) && ' \u2014 ' + forced.get(object.id)}
                    </small>
                  </button>
                  <span
                    aria-hidden="true"
                    className="search-result-swatch"
                    style={{ background: object.colour }}
                  />
                  <button
                    type="button"
                    className="focus"
                    aria-label={`Zoom to ${object.name}`}
                    title={`Zoom to ${object.name}`}
                    onClick={() => {
                      onFocus(object.id);
                      if (window.matchMedia?.('(max-width: 700px)').matches) input.current?.blur();
                      else input.current?.focus();
                      setExpanded(false);
                    }}
                  >
                    <LocationIcon />
                  </button>
                </div>
              ))}
              {results.length > limit && (
                <button type="button" onClick={() => setLimit(limit + 100)}>
                  Show more results
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
