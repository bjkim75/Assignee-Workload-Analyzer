import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { useAnalysisContext } from '../../context/AnalysisContext';
import { useFilterContext } from '../../context/FilterContext';
import type { FilterState } from '../../core/types';

interface MultiSelectProps {
  label: string;
  options: string[];
  selected: string[];
  onChange: (values: string[]) => void;
}

function MultiSelect({ label, options, selected, onChange }: MultiSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const handleToggle = useCallback(
    (value: string) => {
      if (selected.includes(value)) {
        onChange(selected.filter((v) => v !== value));
      } else {
        onChange([...selected, value]);
      }
    },
    [selected, onChange]
  );

  const handleClear = useCallback(() => {
    onChange([]);
  }, [onChange]);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex w-full items-center justify-between rounded-md border border-gray-300 bg-white px-3 py-2 text-left text-sm hover:border-gray-400 transition-colors"
      >
        <span className="text-gray-700 truncate">
          {selected.length > 0
            ? `${label} (${selected.length})`
            : label}
        </span>
        <span className="ml-2 text-gray-400 text-xs">
          {isOpen ? '▲' : '▼'}
        </span>
      </button>

      {isOpen && (
        <div className="absolute z-10 mt-1 w-full rounded-md border border-gray-200 bg-white shadow-lg max-h-48 overflow-y-auto">
          {selected.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              className="w-full px-3 py-1.5 text-left text-xs text-blue-600 hover:bg-blue-50 border-b border-gray-100"
            >
              선택 해제
            </button>
          )}
          {options.length === 0 ? (
            <div className="px-3 py-2 text-xs text-gray-400">항목 없음</div>
          ) : (
            options.map((option) => (
              <label
                key={option}
                className="flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm hover:bg-gray-50"
              >
                <input
                  type="checkbox"
                  checked={selected.includes(option)}
                  onChange={() => handleToggle(option)}
                  className="h-3.5 w-3.5 rounded border-gray-300 text-blue-600"
                />
                <span className="text-gray-700 truncate">{option}</span>
              </label>
            ))
          )}
        </div>
      )}
    </div>
  );
}

interface FilterPanelProps {
  activeTab: string;
}

export function FilterPanel({ activeTab }: FilterPanelProps) {
  const { analysisResult } = useAnalysisContext();
  const { filters, updateFilter, resetFilters } = useFilterContext();
  const [isCollapsed, setIsCollapsed] = useState(false);

  // 필터 옵션 계산 (분석 결과에서 고유값 추출)
  const filterOptions = useMemo(() => {
    if (!analysisResult) {
      return {
        years: [] as number[],
        taskTypes: [] as string[],
        detailSubTypes: [] as string[],
        originalStatuses: [] as string[],
        analysisStatuses: [] as string[],
        wbsAssignees: [] as string[],
        sktbAssignees: [] as string[],
        sbfDomains: [] as string[],
        sbfTaskIds: [] as string[],
        tracks: [] as string[],
        wbsLevel7s: [] as string[],
      };
    }

    const tickets = analysisResult.tickets;
    const yearsSet = new Set<number>();
    const taskTypesSet = new Set<string>();
    const detailSubTypesSet = new Set<string>();
    const originalStatusesSet = new Set<string>();
    const analysisStatusesSet = new Set<string>();
    const wbsAssigneesSet = new Set<string>();
    const sktbAssigneesSet = new Set<string>();
    const sbfDomainsSet = new Set<string>();
    const sbfTaskIdsSet = new Set<string>();
    const tracksSet = new Set<string>();
    const wbsLevel7sSet = new Set<string>();

    for (const ticket of tickets) {
      if (ticket.planStartDate) {
        yearsSet.add(parseInt(ticket.planStartDate.substring(0, 4), 10));
      }
      if (ticket.planEndDate) {
        yearsSet.add(parseInt(ticket.planEndDate.substring(0, 4), 10));
      }
      if (ticket.taskType) taskTypesSet.add(ticket.taskType);
      if (ticket.detailSubType) detailSubTypesSet.add(ticket.detailSubType);
      originalStatusesSet.add(ticket.originalStatus);
      analysisStatusesSet.add(ticket.analysisStatus);
      wbsAssigneesSet.add(ticket.wbsAssignee);
      sktbAssigneesSet.add(ticket.sktbAssignee);
      if (ticket.sbfDomain) sbfDomainsSet.add(ticket.sbfDomain);
      if (ticket.sbfTaskId) sbfTaskIdsSet.add(ticket.sbfTaskId);
      tracksSet.add(ticket.track);
      if (ticket.wbsLevel7) wbsLevel7sSet.add(ticket.wbsLevel7);
    }

    return {
      years: Array.from(yearsSet).sort(),
      taskTypes: ['상위기획', '상세설계'].filter(t => taskTypesSet.has(t)),
      detailSubTypes: ['업무 Flow', 'SB 작업', '기타 상세설계'].filter(t => detailSubTypesSet.has(t)),
      originalStatuses: Array.from(originalStatusesSet).sort(),
      analysisStatuses: Array.from(analysisStatusesSet).sort(),
      wbsAssignees: Array.from(wbsAssigneesSet).sort(),
      sktbAssignees: Array.from(sktbAssigneesSet).sort(),
      sbfDomains: Array.from(sbfDomainsSet).sort(),
      sbfTaskIds: Array.from(sbfTaskIdsSet).sort(),
      tracks: Array.from(tracksSet).sort(),
      wbsLevel7s: Array.from(wbsLevel7sSet).sort(),
    };
  }, [analysisResult]);

  // 세부분류 필터 활성 여부: 업무대분류가 미선택이거나 "상세설계"를 포함할 때만 활성
  const isDetailSubTypeEnabled = useMemo(() => {
    if (filters.taskTypes.length === 0) return true; // 미선택 = 전체
    return filters.taskTypes.includes('상세설계');
  }, [filters.taskTypes]);

  const hasActiveFilters = useMemo(() => {
    return (
      filters.year !== null ||
      filters.months.length > 0 ||
      filters.taskTypes.length > 0 ||
      filters.detailSubTypes.length > 0 ||
      filters.originalStatuses.length > 0 ||
      filters.analysisStatuses.length > 0 ||
      filters.wbsAssignees.length > 0 ||
      filters.sktbAssignees.length > 0 ||
      filters.sbfDomains.length > 0 ||
      filters.sbfTaskIds.length > 0 ||
      filters.tracks.length > 0 ||
      filters.wbsLevel7s.length > 0
    );
  }, [filters]);

  const handleYearChange = useCallback(
    (values: string[]) => {
      // 연도 필터는 단일 선택
      const year = values.length > 0 ? parseInt(values[values.length - 1], 10) : null;
      updateFilter('year', year);
    },
    [updateFilter]
  );

  return (
    <div className="rounded-lg border border-gray-200 bg-white">
      {/* 필터 헤더 */}
      <button
        type="button"
        onClick={() => setIsCollapsed(!isCollapsed)}
        className="flex w-full items-center justify-between px-4 py-3 text-left"
      >
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-gray-700">필터</span>
          {hasActiveFilters && (
            <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs text-blue-700">
              적용중
            </span>
          )}
        </div>
        <span className="text-gray-400 text-xs">{isCollapsed ? '▼' : '▲'}</span>
      </button>

      {/* 필터 본문 */}
      {!isCollapsed && (activeTab === 'sbf-task-id' || activeTab === 'domain-kanban') && (
        <div className="border-t border-gray-100 px-4 py-3">
          <p className="text-sm text-gray-500">
            {activeTab === 'sbf-task-id' 
              ? 'SBF 업무 ID 분석은 전체 데이터를 대상으로 분석합니다. (필터 비활성)'
              : '도메인 칸반보드는 자체 필터를 사용합니다. (필터 비활성)'}
          </p>
        </div>
      )}
      {!isCollapsed && activeTab !== 'sbf-task-id' && activeTab !== 'domain-kanban' && (
        <div className="border-t border-gray-100 px-4 py-3 space-y-3">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            <MultiSelect
              label="분석 연도"
              options={filterOptions.years.map(String)}
              selected={filters.year !== null ? [String(filters.year)] : []}
              onChange={handleYearChange}
            />
            {activeTab === 'track' ? (
              <MultiSelect
                label="업무 대분류"
                options={['상세설계']}
                selected={['상세설계']}
                onChange={() => {}}
              />
            ) : activeTab === 'sbf-task-id' ? (
              <div className="relative">
                <button
                  type="button"
                  disabled
                  className="flex w-full items-center justify-between rounded-md border border-gray-200 bg-gray-100 px-3 py-2 text-left text-sm cursor-not-allowed opacity-60"
                >
                  <span className="text-gray-500 truncate">업무 대분류 (전체)</span>
                </button>
              </div>
            ) : (
              <MultiSelect
                label="업무 대분류"
                options={filterOptions.taskTypes}
                selected={filters.taskTypes}
                onChange={(v) => {
                  updateFilter('taskTypes', v as FilterState['taskTypes']);
                  if (v.length > 0 && !v.includes('상세설계')) {
                    updateFilter('detailSubTypes', []);
                  }
                }}
              />
            )}
            {activeTab === 'track' ? (
              <div className="relative">
                <button
                  type="button"
                  disabled
                  className="flex w-full items-center justify-between rounded-md border border-gray-200 bg-gray-100 px-3 py-2 text-left text-sm cursor-not-allowed opacity-60"
                >
                  <span className="text-gray-500 truncate">세부분류 (전체 선택)</span>
                </button>
              </div>
            ) : (
              <MultiSelect
                label="세부분류"
                options={isDetailSubTypeEnabled ? filterOptions.detailSubTypes : []}
                selected={filters.detailSubTypes}
                onChange={(v) => updateFilter('detailSubTypes', v as FilterState['detailSubTypes'])}
              />
            )}
            {activeTab === 'track' || activeTab === 'sbf-task-id' ? (
              <div className="relative">
                <button
                  type="button"
                  disabled
                  className="flex w-full items-center justify-between rounded-md border border-gray-200 bg-gray-100 px-3 py-2 text-left text-sm cursor-not-allowed opacity-60"
                >
                  <span className="text-gray-500 truncate">상태 (비활성)</span>
                </button>
              </div>
            ) : (
              <MultiSelect
                label="상태"
                options={filterOptions.originalStatuses}
                selected={filters.originalStatuses}
                onChange={(v) => updateFilter('originalStatuses', v)}
              />
            )}
            {activeTab !== 'sktb-assignee' && (
              <MultiSelect
                label="WBS 담당자"
                options={filterOptions.wbsAssignees}
                selected={filters.wbsAssignees}
                onChange={(v) => updateFilter('wbsAssignees', v)}
              />
            )}
            {activeTab !== 'wbs-assignee' && (
              <MultiSelect
                label="SKT/B 담당자"
                options={filterOptions.sktbAssignees}
                selected={filters.sktbAssignees}
                onChange={(v) => updateFilter('sktbAssignees', v)}
              />
            )}
            <MultiSelect
              label="SBF_업무ID/명"
              options={filterOptions.sbfTaskIds}
              selected={filters.sbfTaskIds}
              onChange={(v) => updateFilter('sbfTaskIds', v)}
            />
          </div>

          {/* 초기화 버튼 */}
          {hasActiveFilters && (
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={resetFilters}
                className="rounded-md px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-100 transition-colors"
              >
                필터 초기화
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
















