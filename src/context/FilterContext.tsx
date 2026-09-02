import { createContext, useContext, useState, useMemo, useCallback, type ReactNode } from 'react';
import type {
  FilterState,
  ParsedTicket,
  MonthlyAllocation,
  CompletionRecord,
} from '../core/types';
import { useAnalysisContext } from './AnalysisContext';
import { applyFilters } from '../core/aggregator';

export const DEFAULT_FILTERS: FilterState = {
  year: null,
  months: [],
  taskTypes: [],
  detailSubTypes: [],
  originalStatuses: ['대기', '진행중'],
  analysisStatuses: [],
  wbsAssignees: [],
  sktbAssignees: [],
  sbfModules: [],
  sbfTaskIds: [],
  tracks: [],
  wbsLevel7s: [],
};

interface FilterContextValue {
  filters: FilterState;
  setFilters: (filters: FilterState) => void;
  updateFilter: <K extends keyof FilterState>(key: K, value: FilterState[K]) => void;
  resetFilters: () => void;
  filteredTickets: ParsedTicket[];
  filteredAllocations: MonthlyAllocation[];
  filteredCompletions: CompletionRecord[];
}

const FilterContext = createContext<FilterContextValue | undefined>(undefined);

export function FilterProvider({ children }: { children: ReactNode }) {
  const { analysisResult } = useAnalysisContext();
  const [filters, setFiltersState] = useState<FilterState>(DEFAULT_FILTERS);

  const setFilters = useCallback((newFilters: FilterState) => {
    setFiltersState(newFilters);
  }, []);

  const updateFilter = useCallback(<K extends keyof FilterState>(key: K, value: FilterState[K]) => {
    setFiltersState((prev) => ({ ...prev, [key]: value }));
  }, []);

  const resetFilters = useCallback(() => {
    setFiltersState(DEFAULT_FILTERS);
  }, []);

  // 필터 적용된 파생 데이터를 useMemo로 계산 (성능 최적화)
  const { filteredTickets, filteredAllocations, filteredCompletions } = useMemo(() => {
    if (!analysisResult) {
      return {
        filteredTickets: [] as ParsedTicket[],
        filteredAllocations: [] as MonthlyAllocation[],
        filteredCompletions: [] as CompletionRecord[],
      };
    }

    const result = applyFilters(
      analysisResult.tickets,
      analysisResult.monthlyAllocations,
      analysisResult.completionRecords,
      filters
    );

    return {
      filteredTickets: result.tickets,
      filteredAllocations: result.allocations,
      filteredCompletions: result.completions,
    };
  }, [analysisResult, filters]);

  const value: FilterContextValue = {
    filters,
    setFilters,
    updateFilter,
    resetFilters,
    filteredTickets,
    filteredAllocations,
    filteredCompletions,
  };

  return (
    <FilterContext.Provider value={value}>
      {children}
    </FilterContext.Provider>
  );
}

export function useFilterContext(): FilterContextValue {
  const context = useContext(FilterContext);
  if (!context) {
    throw new Error('useFilterContext must be used within a FilterProvider');
  }
  return context;
}


