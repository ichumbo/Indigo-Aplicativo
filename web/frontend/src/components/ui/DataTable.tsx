import { useMemo, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';

export interface Column<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  /** Valor usado para ordenar; sem isso a coluna não é ordenável. */
  sortValue?: (row: T) => string | number;
  align?: 'left' | 'right';
  width?: number | string;
}

interface DataTableProps<T> {
  rows: T[];
  columns: Column<T>[];
  rowId: (row: T) => string;
  selected?: Set<string>;
  onSelectedChange?: (next: Set<string>) => void;
  initialSort?: { key: string; dir: 'asc' | 'desc' };
  label: string;
}

export function DataTable<T>({ rows, columns, rowId, selected, onSelectedChange, initialSort, label }: DataTableProps<T>) {
  const [sort, setSort] = useState(initialSort ?? null);

  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.key === sort.key);
    if (!col?.sortValue) return rows;
    const get = col.sortValue;
    const mul = sort.dir === 'asc' ? 1 : -1;
    return rows.toSorted((a, b) => {
      const va = get(a);
      const vb = get(b);
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * mul;
      return String(va).localeCompare(String(vb), 'pt-BR') * mul;
    });
  }, [rows, columns, sort]);

  const selectable = Boolean(selected && onSelectedChange);
  const allSelected = selectable && rows.length > 0 && rows.every((r) => selected!.has(rowId(r)));

  const toggleAll = () => {
    if (!onSelectedChange) return;
    onSelectedChange(allSelected ? new Set() : new Set(rows.map(rowId)));
  };
  const toggleOne = (id: string) => {
    if (!selected || !onSelectedChange) return;
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onSelectedChange(next);
  };

  const cycleSort = (key: string) =>
    setSort((cur) => (cur?.key !== key ? { key, dir: 'asc' } : cur.dir === 'asc' ? { key, dir: 'desc' } : null));

  return (
    <div className="dc-table-wrap">
      <table className="dc-table" aria-label={label}>
        <thead>
          <tr>
            {selectable ? (
              <th className="dc-col-check">
                <input type="checkbox" className="dc-check" checked={allSelected} onChange={toggleAll} aria-label="Selecionar todos" />
              </th>
            ) : null}
            {columns.map((c) => {
              const active = sort?.key === c.key;
              const ariaSort = active ? (sort!.dir === 'asc' ? 'ascending' : 'descending') : undefined;
              return (
                <th key={c.key} style={{ width: c.width, textAlign: c.align }} aria-sort={ariaSort}>
                  {c.sortValue ? (
                    <button type="button" onClick={() => cycleSort(c.key)}>
                      {c.header}
                      {active ? sort!.dir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} /> : <ArrowUpDown size={12} opacity={0.4} />}
                    </button>
                  ) : (
                    c.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => {
            const id = rowId(row);
            const isSel = selected?.has(id) ?? false;
            return (
              <tr key={id} data-selected={isSel}>
                {selectable ? (
                  <td className="dc-col-check">
                    <input type="checkbox" className="dc-check" checked={isSel} onChange={() => toggleOne(id)} aria-label="Selecionar linha" />
                  </td>
                ) : null}
                {columns.map((c) => (
                  <td key={c.key} style={{ textAlign: c.align }}>
                    {c.render(row)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
