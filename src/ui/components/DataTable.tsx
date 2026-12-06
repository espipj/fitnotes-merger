import { useState, type ReactNode } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { useTable } from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Search } from 'lucide-react';

import { tableFeaturesSet, type AppFeatures } from '../lib/table.js';

interface DataTableProps<T extends object> {
  data: T[];
  columns: ColumnDef<AppFeatures, T, any>[];
  searchPlaceholder?: string;
  pageSize?: number;
  empty?: ReactNode;
  initialFilter?: string;
  rowClassName?: (row: T) => string;
}

/**
 * A small, opinionated shell around TanStack Table v9: global search, clickable
 * sort headers and numbered pagination. Table markup stays semantic; the
 * headless core owns sorting/filtering/pagination.
 */
export function DataTable<T extends object>({
  data,
  columns,
  searchPlaceholder = 'Search…',
  pageSize = 15,
  empty = 'Nothing here yet.',
  initialFilter = '',
  rowClassName,
}: DataTableProps<T>) {
  const [query, setQuery] = useState(initialFilter);
  const table = useTable({
    features: tableFeaturesSet,
    columns,
    data,
    initialState: { pagination: { pageIndex: 0, pageSize } },
  });

  const filteredCount = table.getPrePaginatedRowModel().rows.length;
  const pageCount = table.getPageCount();
  const pageIndex = table.state.pagination.pageIndex;

  return (
    <div className="table-wrap">
      <div className="table-toolbar">
        <label className="table-search">
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            value={query}
            placeholder={searchPlaceholder}
            onChange={(event) => {
              setQuery(event.target.value);
              table.setGlobalFilter(event.target.value);
            }}
            aria-label={searchPlaceholder}
          />
        </label>
        <span className="chip">
          {filteredCount} {filteredCount === 1 ? 'row' : 'rows'}
        </span>
      </div>

      <div className="table-scroll">
        <table className="data-table">
          <thead>
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((header) => {
                  const sorted = header.column.getIsSorted();
                  return (
                    <th key={header.id} className={`align-${header.column.id === 'actions' ? 'right' : 'left'}`} scope="col">
                      {header.isPlaceholder ? null : header.column.getCanSort() ? (
                        <button type="button" className="th-sort" onClick={header.column.getToggleSortingHandler()}>
                          <span><table.FlexRender header={header} /></span>
                          {sorted === 'asc' ? <ArrowUp size={13} /> : sorted === 'desc' ? <ArrowDown size={13} /> : <ArrowUpDown size={13} className="th-idle" />}
                        </button>
                      ) : (
                        <table.FlexRender header={header} />
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="table-empty">{empty}</td>
              </tr>
            ) : (
              table.getRowModel().rows.map((row) => (
                <tr key={row.id} className={rowClassName?.(row.original)}>
                  {row.getAllCells().map((cell) => (
                    <td key={cell.id} className={`align-${cell.column.id === 'actions' ? 'right' : 'left'}`}>
                      <table.FlexRender cell={cell} />
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {pageCount > 1 ? (
        <div className="table-pager">
          <span className="muted">
            Page {pageIndex + 1} of {pageCount}
          </span>
          <div className="pager-buttons">
            <button type="button" className="ghost" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()}>
              <ChevronLeft size={15} /> Previous
            </button>
            <button type="button" className="ghost" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()}>
              Next <ChevronRight size={15} />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
