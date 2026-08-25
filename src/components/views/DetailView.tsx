import { useState, useMemo } from 'react';
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  flexRender,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table';
import { useFilterContext } from '../../context/FilterContext';
import { useAnalysisContext } from '../../context/AnalysisContext';
import type { ParsedTicket } from '../../core/types';

/** 집계값과 원본 Ticket 건수 차이를 설명하는 Tooltip 컴포넌트 */
function CountInfoTooltip({ totalTickets, filteredCount }: { totalTickets: number; filteredCount: number }) {
  const [visible, setVisible] = useState(false);

  return (
    <span className="relative inline-block ml-2">
      <button
        type="button"
        className="inline-flex items-center justify-center w-5 h-5 text-xs font-bold text-gray-500 bg-gray-100 rounded-full hover:bg-gray-200 cursor-help"
        onMouseEnter={() => setVisible(true)}
        onMouseLeave={() => setVisible(false)}
        onFocus={() => setVisible(true)}
        onBlur={() => setVisible(false)}
        aria-label="건수 차이 설명"
      >
        ?
      </button>
      {visible && (
        <span className="absolute z-10 bottom-full left-1/2 -translate-x-1/2 mb-2 w-64 p-2 text-xs text-white bg-gray-800 rounded shadow-lg">
          원본 Ticket 건수({totalTickets}건)는 고유 Ticket 수이며,
          월별 배분 건수는 계획 기간에 따라 하나의 Ticket이 여러 월에 중복 집계될 수 있어
          합산 건수가 원본보다 클 수 있습니다.
          {filteredCount !== totalTickets && (
            <> 현재 필터 적용 시 {filteredCount}건이 표시됩니다.</>
          )}
        </span>
      )}
    </span>
  );
}

const PAGE_SIZE_OPTIONS = [20, 50, 100];

export default function DetailView() {
  const { filteredTickets } = useFilterContext();
  const { analysisResult } = useAnalysisContext();
  const [sorting, setSorting] = useState<SortingState>([]);
  const [globalFilter, setGlobalFilter] = useState('');

  const totalTickets = analysisResult?.tickets.length ?? 0;

  const columns = useMemo<ColumnDef<ParsedTicket, unknown>[]>(
    () => [
      {
        accessorKey: 'id',
        header: 'ID',
        cell: (info) => {
          const ticket = info.row.original;
          return (
            <span title={`원본 행 번호: ${ticket.originalRowNumber}`}>
              {ticket.id}
            </span>
          );
        },
        size: 100,
      },
      {
        accessorKey: 'summary',
        header: '요약',
        size: 250,
        cell: (info) => (
          <span className="line-clamp-2" title={info.getValue() as string}>
            {info.getValue() as string}
          </span>
        ),
      },
      {
        accessorKey: 'taskType',
        header: '업무 대분류',
        size: 100,
        cell: (info) => (info.getValue() as string) ?? '-',
      },
      {
        accessorKey: 'detailSubType',
        header: '세부분류',
        size: 120,
        cell: (info) => (info.getValue() as string) ?? '-',
      },
      {
        accessorKey: 'originalStatus',
        header: '원본 상태',
        size: 100,
      },
      {
        accessorKey: 'analysisStatus',
        header: '분석 상태',
        size: 100,
        cell: (info) => {
          const value = info.getValue() as string;
          return (
            <span className={value === '최종완료' ? 'text-green-600 font-medium' : ''}>
              {value}
            </span>
          );
        },
      },
      {
        accessorKey: 'planStartDate',
        header: '계획시작일',
        size: 110,
        cell: (info) => (info.getValue() as string) ?? '-',
      },
      {
        accessorKey: 'planEndDate',
        header: '계획종료일',
        size: 110,
        cell: (info) => (info.getValue() as string) ?? '-',
      },
      {
        accessorKey: 'inspectionDate',
        header: 'SKT/B점검일',
        size: 110,
        cell: (info) => (info.getValue() as string) ?? '-',
      },
      {
        accessorKey: 'wbsAssignee',
        header: 'WBS 담당자',
        size: 110,
        cell: (info) => {
          const value = info.getValue() as string;
          return (
            <span className={value === '미지정' ? 'text-orange-500 italic' : ''}>
              {value}
            </span>
          );
        },
      },
      {
        accessorKey: 'sktbAssignee',
        header: 'SKT/B 담당자',
        size: 110,
        cell: (info) => {
          const value = info.getValue() as string;
          return (
            <span className={value === '미지정' ? 'text-orange-500 italic' : ''}>
              {value}
            </span>
          );
        },
      },
      {
        accessorKey: 'sbfDomain',
        header: 'SBF_도메인',
        size: 120,
        cell: (info) => (info.getValue() as string) || '-',
      },
      {
        accessorKey: 'sbfTaskId',
        header: 'SBF_업무ID/명',
        size: 140,
        cell: (info) => (info.getValue() as string) || '-',
      },
      {
        accessorKey: 'track',
        header: 'Track',
        size: 120,
        cell: (info) => {
          const value = info.getValue() as string;
          return (
            <span className={value === '미지정' ? 'text-orange-500 italic' : ''}>
              {value}
            </span>
          );
        },
      },
      {
        accessorKey: 'wbsLevel7',
        header: 'WBS Level7',
        size: 120,
        cell: (info) => (info.getValue() as string) || '-',
      },
    ],
    []
  );

  const table = useReactTable({
    data: filteredTickets,
    columns,
    state: {
      sorting,
      globalFilter,
    },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: {
      pagination: {
        pageSize: 20,
      },
    },
  });

  const { pageIndex, pageSize } = table.getState().pagination;
  const totalRows = table.getFilteredRowModel().rows.length;
  const pageCount = table.getPageCount();

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6">
      {/* 헤더 */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <div className="flex items-center">
          <h2 className="text-lg font-semibold text-gray-900">상세 데이터</h2>
          <CountInfoTooltip totalTickets={totalTickets} filteredCount={filteredTickets.length} />
        </div>

        {/* 글로벌 검색 */}
        <div className="relative">
          <input
            type="text"
            value={globalFilter}
            onChange={(e) => setGlobalFilter(e.target.value)}
            placeholder="검색..."
            className="w-64 pl-9 pr-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            aria-label="테이블 검색"
          />
          <svg
            className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
        </div>
      </div>

      {/* 결과 요약 */}
      <div className="mb-3 text-sm text-gray-600">
        총 <span className="font-medium">{totalRows}</span>건
        {globalFilter && ` (검색 결과)`}
        {totalRows !== filteredTickets.length && !globalFilter && ` (필터 적용)`}
      </div>

      {/* 테이블 */}
      <div className="overflow-x-auto border border-gray-200 rounded-md">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-200">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <th
                    key={header.id}
                    className="px-3 py-2.5 text-left font-medium text-gray-700 whitespace-nowrap select-none"
                    style={{ width: header.getSize() }}
                  >
                    {header.isPlaceholder ? null : (
                      <button
                        type="button"
                        className={`flex items-center gap-1 ${
                          header.column.getCanSort() ? 'cursor-pointer hover:text-gray-900' : ''
                        }`}
                        onClick={header.column.getToggleSortingHandler()}
                      >
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        {{
                          asc: <SortAscIcon />,
                          desc: <SortDescIcon />,
                        }[header.column.getIsSorted() as string] ?? (
                          header.column.getCanSort() ? <SortNeutralIcon /> : null
                        )}
                      </button>
                    )}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-gray-100">
            {table.getRowModel().rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-3 py-8 text-center text-gray-500">
                  {filteredTickets.length === 0
                    ? '표시할 데이터가 없습니다.'
                    : '검색 결과가 없습니다.'}
                </td>
              </tr>
            ) : (
              table.getRowModel().rows.map((row) => (
                <tr key={row.id} className="hover:bg-gray-50 transition-colors">
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="px-3 py-2 text-gray-700">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* 페이지네이션 */}
      <div className="flex flex-wrap items-center justify-between gap-4 mt-4">
        {/* 페이지 크기 선택 */}
        <div className="flex items-center gap-2 text-sm text-gray-600">
          <label htmlFor="page-size-select">페이지당 행 수:</label>
          <select
            id="page-size-select"
            value={pageSize}
            onChange={(e) => table.setPageSize(Number(e.target.value))}
            className="border border-gray-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {PAGE_SIZE_OPTIONS.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </div>

        {/* 페이지 네비게이션 */}
        <div className="flex items-center gap-2">
          <span className="text-sm text-gray-600">
            {pageIndex * pageSize + 1}–{Math.min((pageIndex + 1) * pageSize, totalRows)} / {totalRows}건
          </span>
          <nav className="flex items-center gap-1" aria-label="페이지 네비게이션">
            <PaginationButton
              onClick={() => table.setPageIndex(0)}
              disabled={!table.getCanPreviousPage()}
              aria-label="첫 페이지"
            >
              &laquo;
            </PaginationButton>
            <PaginationButton
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
              aria-label="이전 페이지"
            >
              &lsaquo;
            </PaginationButton>
            <span className="px-2 text-sm text-gray-700">
              {pageIndex + 1} / {pageCount || 1}
            </span>
            <PaginationButton
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
              aria-label="다음 페이지"
            >
              &rsaquo;
            </PaginationButton>
            <PaginationButton
              onClick={() => table.setPageIndex(pageCount - 1)}
              disabled={!table.getCanNextPage()}
              aria-label="마지막 페이지"
            >
              &raquo;
            </PaginationButton>
          </nav>
        </div>
      </div>
    </div>
  );
}

// ===== 유틸 컴포넌트 =====

function PaginationButton({
  children,
  disabled,
  onClick,
  'aria-label': ariaLabel,
}: {
  children: React.ReactNode;
  disabled: boolean;
  onClick: () => void;
  'aria-label': string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      className={`px-2 py-1 text-sm rounded border ${
        disabled
          ? 'border-gray-200 text-gray-300 cursor-not-allowed'
          : 'border-gray-300 text-gray-700 hover:bg-gray-100 cursor-pointer'
      }`}
    >
      {children}
    </button>
  );
}

function SortAscIcon() {
  return (
    <svg className="w-3 h-3 text-blue-600" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
      <path d="M6 2l4 5H2z" />
    </svg>
  );
}

function SortDescIcon() {
  return (
    <svg className="w-3 h-3 text-blue-600" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
      <path d="M6 10l4-5H2z" />
    </svg>
  );
}

function SortNeutralIcon() {
  return (
    <svg className="w-3 h-3 text-gray-300" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
      <path d="M6 2l3 4H3zM6 10l3-4H3z" />
    </svg>
  );
}
