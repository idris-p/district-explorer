import { useQueryDropdown } from './useQueryDropdown';
import { Fragment, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  targetCategories,
  referenceFilter,
  memberships,
  relations,
  referenceGroups,
  type Operator,
  type Entry,
  type Query,
  type Result,
} from './query';
import type { QuerySession } from './querySession';
import { CategoryIcon } from '../search/PanelMenu';
import QueryCategory from './QueryCategory';
import ObjectGroup, { SelectAll } from '../search/ObjectGroup';

function ReferencePicker({
  options,
  reference,
  filter,
  label,
  disabled,
  onChange,
}: {
  options: Entry[];
  reference: string;
  filter: string;
  label: string;
  disabled: boolean;
  onChange: (id: string, text: string) => void;
}) {
  const [open, setExpanded] = useState(false);
  const listId = useId();
  const search = filter.trim().toLowerCase();
  const expanded = open && search.length > 0;
  const menu = useQueryDropdown(expanded);
  const filtered = useMemo(
    () => (expanded ? options.filter((o) => o.name.toLowerCase().includes(search)) : []),
    [expanded, options, search],
  );
  return (
    <div
      className="query-reference-picker"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setExpanded(false);
      }}
    >
      <input
        aria-label={label}
        role="combobox"
        aria-controls={listId}
        aria-expanded={expanded}
        autoComplete="off"
        disabled={disabled}
        placeholder="Search by name"
        value={filter}
        onFocus={() => setExpanded(true)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setExpanded(false);
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setExpanded(true);
            document.getElementById(listId)?.querySelector<HTMLButtonElement>('button')?.focus();
          }
        }}
        onChange={(e) => {
          onChange('', e.target.value);
          setExpanded(true);
        }}
      />
      {expanded && (
        <div
          ref={menu}
          role="listbox"
          id={listId}
          aria-label="Reference objects"
          onKeyDown={(e) => {
            const item = e.target as HTMLButtonElement;
            const next =
              e.key === 'ArrowDown'
                ? item.nextElementSibling
                : e.key === 'ArrowUp'
                  ? item.previousElementSibling
                  : null;
            if (next instanceof HTMLButtonElement) {
              e.preventDefault();
              next.focus();
            }
          }}
        >
          {filtered.map((o) => (
            <button
              key={o.id}
              type="button"
              role="option"
              aria-selected={o.id === reference}
              data-id={o.id}
              onClick={() => {
                onChange(o.id, o.name);
                setExpanded(false);
              }}
            >
              {o.name}
              <small>{o.type}</small>
            </button>
          ))}
          {!filtered.length && <p>No compatible objects match.</p>}
        </div>
      )}
    </div>
  );
}

export function Builder({
  entries,
  session,
  datasetError,
  initial,
  onClose,
  onDone,
}: {
  entries: Map<string, Entry>;
  session: QuerySession;
  datasetError: string;
  initial?: Query;
  onClose: () => void;
  onDone: (r: Result) => void;
}) {
  const [category, setCategory] = useState(initial?.category ?? ''),
    [relation, setRelation] = useState(initial?.relation ?? ''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const [fields, setFields] = useState(() =>
    [
      { operator: 'AND' as Operator, reference: initial?.reference ?? '' },
      ...(initial?.conditions ?? []),
    ].map((field, key) => ({ ...field, key, filter: entries.get(field.reference)?.name ?? '' })),
  );
  const nextKey = useRef(fields.length);
  function resetFields() {
    setFields([{ key: nextKey.current++, operator: 'AND', reference: '', filter: '' }]);
  }
  function update(
    key: number,
    change: Partial<Pick<(typeof fields)[number], 'operator' | 'reference' | 'filter'>>,
  ) {
    setFields((rows) => rows.map((row) => (row.key === key ? { ...row, ...change } : row)));
  }
  useEffect(() => {
    setBusy(false);
    return () => session.cancel();
  }, [session]);
  const all = useMemo(() => [...entries.values()], [entries]);
  const categories = useMemo(() => new Set(all.flatMap(targetCategories)), [all]);
  const index = useMemo(() => memberships(entries), [entries]);
  const targets = useMemo(
    () => all.filter((e) => targetCategories(e).includes(category)),
    [all, category],
  );
  const refs = useMemo(() => {
    return relations
      .map((rule) => ({ rule, options: all.filter(referenceFilter(targets, rule[0], index, category)) }))
      .filter((r) => r.options.length);
  }, [all, targets, index, category]);
  const options = refs.find((r) => r.rule[0] === relation)?.options ?? [];
  const valid = fields.every((field) => options.some((o) => o.id === field.reference));
  function run() {
    if (!valid || busy) return;
    setError('');
    setBusy(true);
    const conditions = fields.slice(1).map(({ operator, reference }) => ({ operator, reference }));
    session.run(
      {
        category,
        relation,
        reference: fields[0].reference,
        ...(conditions.length ? { conditions } : {}),
      },
      onDone,
      (message) => {
        setError(message);
        setBusy(false);
      },
    );
  }
  return (
    <section className="query-builder">
      <header>
        <strong>Custom Query</strong>
        <button onClick={onClose}>Close</button>
      </header>
      {datasetError && <p role="status">{datasetError} Affected objects are unavailable.</p>}
      <fieldset disabled={busy}>
        <QueryCategory
          available={categories}
          value={category}
          onChange={(value) => {
            setCategory(value);
            setRelation('');
            resetFields();
          }}
        />
        <div className="query-field">
          <span className="query-field-label" id="query-relation-label">
            that
          </span>
          <span className="query-relationship">
            <select
              aria-labelledby="query-relation-label"
              value={relation}
              onChange={(e) => {
                setRelation(e.target.value);
                resetFields();
              }}
            >
              <option value="">Choose relationship</option>
              {refs.map(({ rule }) => (
                <option key={rule[0]} value={rule[0]}>
                  {rule[1]}
                </option>
              ))}
            </select>
            <span aria-hidden="true">▾</span>
          </span>
        </div>
        {fields.map((field, i) => (
          <Fragment key={field.key}>
            {i > 0 && (
              <div className="query-condition-controls">
                <select
                  aria-label={'Operator before object ' + (i + 1)}
                  value={field.operator}
                  onChange={(e) => update(field.key, { operator: e.target.value as Operator })}
                >
                  <option>AND</option>
                  <option>OR</option>
                </select>
                <button
                  type="button"
                  aria-label={'Remove object ' + (i + 1)}
                  onClick={() => setFields(fields.filter((row) => row.key !== field.key))}
                  title="Remove object"
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7" />
                  </svg>
                </button>
              </div>
            )}
            <ReferencePicker
              options={options}
              label={i ? 'Reference object ' + (i + 1) : 'Reference object'}
              disabled={!relation}
              reference={field.reference}
              filter={field.filter}
              onChange={(reference, filter) => update(field.key, { reference, filter })}
            />
          </Fragment>
        ))}
        <div className="query-add-conditions">
          {(['AND', 'OR'] as const).map((operator) => (
            <button
              type="button"
              key={operator}
              disabled={!relation}
              onClick={() =>
                setFields([...fields, { key: nextKey.current++, operator, reference: '', filter: '' }])
              }
            >
              + {operator}
            </button>
          ))}
        </div>
        {category && targets[0]?.kind !== 'polygon' && !refs.some((r) => r.rule[4] === 'membership') && (
          <small>Verified service membership is unavailable for this category.</small>
        )}
        {relation === 'shareTrack' && (
          <small>Based on mapped alignment. Shared railway track is unverified.</small>
        )}
        {relation === 'endpoints' && (
          <small>
            Matches if any journey starts or ends in the selected region, including branch services.
          </small>
        )}
        <button disabled={!valid} onClick={run}>
          {busy ? 'Running...' : 'Run query'}
        </button>
      </fieldset>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

export function Results({
  result,
  entries,
  selected,
  toggle,
  group,
  focus,
  close,
  fit,
}: {
  result: Result;
  entries: Map<string, Entry>;
  selected: string[];
  toggle: (id: string) => void;
  group: (ids: string[], checked: boolean) => void;
  focus: (id: string) => void;
  close: () => void;
  fit: () => void;
}) {
  const [limit, setLimit] = useState(100);
  const showBrackets = (result.query.conditions?.length ?? 0) > 1;
  const groups = referenceGroups(result.query),
    matches = result.ids.map((id) => entries.get(id)!);
  return (
    <>
      <header>
        <h2>Query Results</h2>
        <button onClick={close}>Close</button>
      </header>
      <p>
        <strong>{result.query.category}</strong> that{' '}
        {relations.find((r) => r[0] === result.query.relation)?.[1]}{' '}
        {groups.map((group, i) => (
          <Fragment key={i}>
            {i > 0 && ' OR '}
            {showBrackets && group.length > 1 && '('}
            {group.map((id, j) => (
              <Fragment key={j}>
                {j > 0 && ' AND '}
                <button className="query-reference-name" onClick={() => focus(id)}>
                  {entries.get(id)!.name}
                </button>
              </Fragment>
            ))}
            {showBrackets && group.length > 1 && ')'}
          </Fragment>
        ))}
        .
      </p>
      <p>{matches.length} matching objects</p>
      <button onClick={fit}>Fit all results</button>
      {matches.length > 0 && (
        <SelectAll
          label="matching objects"
          objects={matches}
          selected={new Set(selected)}
          onChange={group}
        />
      )}
      {matches.length ? (
        <ObjectGroup
          single
          renderIcon={(object) => (
            <CategoryIcon group={entries.get(object.id)!.category} id={object.id} />
          )}
          title="Matching objects"
          objects={matches.slice(0, limit)}
          subgroups={[]}
          selected={selected}
          forced={new Map()}
          onToggle={toggle}
          onSelectGroup={group}
          onFocus={focus}
          loading={false}
          error=""
          onRetry={() => {}}
        />
      ) : (
        <p>No matching objects found.</p>
      )}
      {matches.length > limit && (
        <button onClick={() => setLimit(limit + 100)}>Show more results</button>
      )}
    </>
  );
}
