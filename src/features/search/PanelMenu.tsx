import { useLayoutEffect, useRef, useState } from 'react';
import ObjectGroup, { objectSubgroups, Region } from './ObjectGroup';
import type { SearchObject } from './ObjectSearch';

interface Menu {
  label: string;
  icon: string;
  disabled?: boolean;
  children?: Menu[];
  group?: string;
  mode?: string;
}
const leaf = (label: string, icon: string, group: string, mode?: string): Menu => ({
  label,
  icon,
  group,
  mode,
});
const transit = (label: string, icon: string, group: string, mode?: string): Menu => ({
  label,
  icon,
  children: [
    leaf(
      'Lines',
      group === 'TfL' ? 'lines' : group.toLowerCase() + '-lines',
      group === 'TfL' ? 'TfL modes' : group + ' lines',
      mode,
    ),
    leaf('Stations', icon, group + ' stations', mode),
  ],
});
const home: Menu = {
  label: 'Map objects',
  icon: '',
  children: [
    {
      label: 'Boundaries',
      icon: 'counties',
      children: [
        leaf('Counties', 'counties', 'Counties'),
        leaf('Boroughs', 'boroughs', 'Boroughs'),
        leaf('Postcodes', 'postcodes', 'Postcode districts'),
      ],
    },
    {
      label: 'Transport',
      icon: 'transport',
      children: [
        {
          label: 'National Rail',
          icon: 'rail',
          children: [
            leaf('Operators', 'rail_operators', 'National Rail operators'),
            leaf('Stations', 'rail', 'National Rail stations'),
          ],
        },
        {
          label: 'TfL',
          icon: 'tfl',
          children: [
            transit('Underground', 'tube', 'Underground'),
            transit('Overground', 'overground', 'Overground'),
            leaf('Elizabeth line', 'elizabeth', 'TfL modes', 'elizabeth'),
            leaf('DLR', 'dlr', 'TfL modes', 'dlr'),
            leaf('Trams', 'tram', 'TfL modes', 'tram'),
            {
              label: 'Buses',
              icon: 'bus',
              children: [leaf('Routes', 'bus_route', 'Bus routes'), leaf('Stops', 'stop', 'Bus stops')],
            },
            leaf('Cable Car', 'cable', 'TfL modes', 'london-cable-car'),
          ],
        },
        { label: 'Bee Network', icon: 'bee', disabled: true },
      ],
    },
  ],
};
function Icon({ icon }: { icon: string }) {
  if (icon === 'bee') return <img alt="" src="/icons/transport/bee_network.png" />;
  if (icon === 'cable') return <img alt="" src="/icons/transport/cable_car.svg" />;
  if (['counties', 'boroughs', 'postcodes', 'underground-lines', 'overground-lines'].includes(icon))
    return <img alt="" src={'/menu/' + icon + '.svg'} />;
  if (
    [
      'transport',
      'tfl',
      'rail',
      'rail_operators',
      'tube',
      'overground',
      'elizabeth',
      'dlr',
      'tram',
      'bus',
      'bus_route',
    ].includes(icon)
  )
    return <img alt="" src={'/icons/transport/' + icon + '.svg'} />;
  if (icon === 'lines')
    return (
      <svg viewBox="0 0 58 48" aria-hidden="true" stroke="currentColor" strokeWidth="3" fill="white">
        <path d="M7 34h15L36 14h15" fill="none" />
        {[
          [7, 34],
          [29, 24],
          [51, 14],
        ].map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="4" />
        ))}
      </svg>
    );
  return icon === 'stop' ? <img alt="" src="/icons/transport/bus_stop.svg" /> : null;
}
type Group = {
  title: string;
  objects: SearchObject[];
  dataset: { data?: unknown; error: string; retry: () => void };
};
const selectedPage: Menu = { label: 'View Selected', icon: '' };
const nameOrder = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
type Props = Pick<
  React.ComponentProps<typeof ObjectGroup>,
  'selected' | 'forced' | 'onToggle' | 'onSelectGroup' | 'onFocus'
> & { groups: Group[]; explicitIds?: string[]; onClear: () => void };
export default function PanelMenu({ groups, onClear, explicitIds, ...selection }: Props) {
  const [path, setPath] = useState<Menu[]>([home]);
  const page = path[path.length - 1],
    timeline = useRef<HTMLElement>(null),
    panel = useRef<HTMLDivElement>(null);
  const target = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (target.current === null) return;
    if (panel.current) panel.current.scrollTop = 0;
    const button = Array.from(
      panel.current?.querySelectorAll<HTMLButtonElement>('[data-menu]') ?? [],
    ).find((b) => b.dataset.menu === target.current);
    (button ?? timeline.current ?? panel.current)?.focus();
    target.current = null;
  }, [path]);
  const renderSelected = () => {
    const ids = new Set(explicitIds ?? selection.selected);
    if (!ids.size) return <p role="status">No objects selected.</p>;
    const items = groups
      .flatMap((group) => group.objects.filter((o) => ids.has(o.id)))
      .sort((a, b) => nameOrder.compare(a.name, b.name) || nameOrder.compare(a.type, b.type));
    return (
      <ul className="selected-objects">
        {items.map((o) => (
          <li key={o.id}>
            <div>
              {o.name}
              <small>{o.type}</small>
            </div>
            <button
              type="button"
              aria-label={'Remove ' + o.name + ' (' + o.type + ')'}
              title={selection.forced.get(o.id) ?? 'Remove from map'}
              onClick={() => selection.onToggle(o.id)}
            >
              <svg
                aria-hidden="true"
                width="19"
                height="19"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7" />
              </svg>
            </button>
          </li>
        ))}
      </ul>
    );
  };
  const renderGroup = (title: string, single = false) => {
    const group = groups.find((g) => g.title === title);
    if (!group) return null;
    const objects = page.mode
      ? group.objects.filter(
          (o) => o.id === 'tfl:' + page.mode || o.id.startsWith('station:' + page.mode + ':'),
        )
      : group.objects;
    return (
      <ObjectGroup
        key={page.label + title}
        title={title}
        objects={objects}
        subgroups={page.mode ? [] : objectSubgroups(objects)}
        {...selection}
        loading={!group.dataset.data && !group.dataset.error}
        error={group.dataset.error}
        onRetry={group.dataset.retry}
        single={single}
      />
    );
  };
  return (
    <>
      <div className="menu-tools">
        {path.length > 1 && (
          <button
            className="menu-back"
            onClick={() => {
              target.current = page.label;
              setPath(path.slice(0, -1));
            }}
          >
            Back
          </button>
        )}
        <button
          className="view-selected"
          disabled={page === selectedPage}
          onClick={() => {
            target.current = '';
            setPath([...path, selectedPage]);
          }}
        >
          View Selected
        </button>
        <button className="clear-all" disabled={!selection.selected.length} onClick={onClear}>
          Clear all
        </button>
      </div>
      <div className="object-groups" ref={panel} tabIndex={-1}>
        {page !== selectedPage && (
          <nav className="menu-path" aria-label="Menu path" tabIndex={-1} ref={timeline}>
            <ol>
              {path.map((item, index) => (
                <li key={item.label}>
                  {index > 0 && (
                    <span className="path-divider" aria-hidden="true">
                      /
                    </span>
                  )}
                  {item === page ? (
                    <span aria-current="page">{item.label}</span>
                  ) : (
                    <button
                      onClick={() => {
                        target.current = path[index + 1].label;
                        setPath(path.slice(0, index + 1));
                      }}
                    >
                      {item.label}
                    </button>
                  )}
                </li>
              ))}
            </ol>
          </nav>
        )}
        {page === selectedPage ? (
          renderSelected()
        ) : page.children ? (
          <div className="menu-grid">
            {page.children.map((item) => (
              <button
                type="button"
                key={item.label}
                data-menu={item.label}
                disabled={item.disabled}
                onClick={() => {
                  target.current = '';
                  setPath([...path, item]);
                }}
              >
                {item.icon && <Icon icon={item.icon} />}
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        ) : page.group === 'TfL modes' && page.icon !== 'cable' ? (
          <div key={page.mode}>
            {renderGroup('TfL modes', true)}
            <Region area={page.mode === 'tram' ? 'Stops' : 'Stations'}>
              {() => renderGroup(page.mode === 'tram' ? 'Tram stops' : page.label + ' stations')}
            </Region>
          </div>
        ) : (
          page.group && renderGroup(page.group, page.icon === 'cable')
        )}
      </div>
    </>
  );
}

const categoryIcons = new Map<string, string>();
function collectIcons(menu: Menu) {
  if (menu.group && !categoryIcons.has(menu.group)) categoryIcons.set(menu.group, menu.icon);
  menu.children?.forEach(collectIcons);
}
collectIcons(home);
export function CategoryIcon({ group, id }: { group: string; id: string }) {
  const mode = id.startsWith('tfl:')
    ? id.slice(4)
    : id.startsWith('station:')
      ? id.split(':')[1]
      : undefined;
  return (
    <Icon icon={mode === 'london-cable-car' ? 'cable' : (mode ?? categoryIcons.get(group) ?? '')} />
  );
}
