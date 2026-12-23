import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { busRouteGroup } from '../transport/buses';
import type { SearchObject } from './ObjectSearch';
const alphabeticalStations = new Set<SearchObject['type']>([
  'National Rail station',
  'Underground station',
  'Overground station',
]);
export function objectSubgroups(objects: SearchObject[]) {
  const regions = new Map<string, SearchObject[]>();
  for (const object of objects) {
    const group = alphabeticalStations.has(object.type)
      ? object.name.trim().charAt(0).toUpperCase()
      : object.type === 'Bus route'
        ? busRouteGroup(object.name)
        : object.area;
    if (!group) continue;
    const rows = regions.get(group);
    if (rows) rows.push(object);
    else regions.set(group, [object]);
  }
  return [...regions.entries()].sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }));
}
export default function ObjectGroup({
  title,
  objects,
  subgroups,
  selected,
  forced,
  onToggle,
  onSelectGroup,
  onFocus,
  loading,
  error,
  onRetry,
  single = false,
  renderIcon,
}: {
  renderIcon?: (o: SearchObject) => React.ReactNode;
  title: string;
  objects: SearchObject[];
  subgroups: ReturnType<typeof objectSubgroups>;
  selected: string[];
  forced: Map<string, string>;
  onToggle: (id: string) => void;
  onSelectGroup: SelectGroup;
  onFocus: (id: string) => void;
  loading: boolean;
  error: string;
  onRetry: () => void;
  single?: boolean;
}) {
  const selectedSet = new Set(selected);
  const renderRow = (o: SearchObject) => (
    <div
      key={o.id}
      title={forced.get(o.id)}
      className={'borough' + (selectedSet.has(o.id) ? ' selected' : '')}
      style={{ '--borough-colour': o.colour } as CSSProperties}
    >
      {renderIcon ? renderIcon(o) : <span className="borough-swatch" />}
      <input
        type="checkbox"
        disabled={forced.has(o.id)}
        aria-description={forced.get(o.id)}
        aria-label={`Show ${o.name}`}
        checked={selectedSet.has(o.id)}
        onChange={() => onToggle(o.id)}
      />
      <button
        className="name"
        disabled={forced.has(o.id)}
        aria-description={forced.get(o.id)}
        aria-pressed={selectedSet.has(o.id)}
        onClick={() => onToggle(o.id)}
      >
        {o.name}
      </button>
      <button
        className="focus"
        aria-label={`Zoom to ${o.name}`}
        title={`Zoom to ${o.name}`}
        onClick={() => onFocus(o.id)}
      >
        <LocationIcon />
      </button>
    </div>
  );
  return (
    <section className="object-group" aria-label={title}>
      <div className="group-content">
        {error ? (
          <p role="alert">
            {error} <button onClick={onRetry}>Retry</button>
          </p>
        ) : loading ? (
          <p role="status">Loading…</p>
        ) : (
          <>
            {!single && (
              <SelectAll
                label={title}
                objects={objects}
                selected={selectedSet}
                onChange={onSelectGroup}
              />
            )}
            <div className="boroughs">
              {subgroups.length
                ? subgroups.map(([area, members]) => (
                    <Region key={area} area={area}>
                      {() => (
                        <>
                          {!alphabeticalStations.has(members[0].type) &&
                            title !== 'Bus stops' &&
                            (title !== 'Bus routes' || /^[A-Z]+$/.test(area)) && (
                              <SelectAll
                                label={area + ' ' + title.toLowerCase()}
                                objects={members}
                                selected={selectedSet}
                                onChange={onSelectGroup}
                              />
                            )}
                          {members.map(renderRow)}
                        </>
                      )}
                    </Region>
                  ))
                : objects.map(renderRow)}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
type SelectGroup = (ids: string[], checked: boolean) => void;
export function SelectAll({
  label,
  objects,
  selected,
  onChange,
}: {
  label: string;
  objects: SearchObject[];
  selected: Set<string>;
  onChange: SelectGroup;
}) {
  const checkbox = useRef<HTMLInputElement>(null);
  const count = objects.filter((object) => selected.has(object.id)).length;
  const partial = count > 0 && count < objects.length;
  useEffect(() => {
    if (checkbox.current) checkbox.current.indeterminate = partial;
  }, [partial]);
  return (
    <div className="selection">
      <label>
        <input
          ref={checkbox}
          type="checkbox"
          aria-label={'Select all ' + label}
          checked={objects.length > 0 && count === objects.length}
          onChange={(event) =>
            onChange(
              objects.map((object) => object.id),
              event.target.checked,
            )
          }
        />
        Select all
      </label>
    </div>
  );
}
export function Region({ area, children }: { area: string; children: () => React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="postcode-region">
      <h3>
        <button className="group-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
          {area}
          <span aria-hidden="true">{open ? '−' : '+'}</span>
        </button>
      </h3>
      {open && <div className="region-rows">{children()}</div>}
    </section>
  );
}
export function LocationIcon() {
  return (
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <circle cx="12" cy="12" r="7" />
      <circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" />
      <path d="M12 2v3m0 14v3M2 12h3m14 0h3" />
    </svg>
  );
}
