import { useMemo } from 'react';
import { useAnalysisContext } from '../context/AnalysisContext';
import { useFilterContext } from '../context/FilterContext';
import { computeKPI } from '../core/aggregator';
import type { KPISummary } from '../core/types';

/**
 * 필터 적용된 Ticket 데이터를 기반으로 KPI 수치를 계산하는 훅.
 * 필터 변경 시 자동으로 재계산된다.
 */
export function useAggregation(): {
  kpi: KPISummary | null;
  isReady: boolean;
} {
  const { analysisResult } = useAnalysisContext();
  const { filteredTickets } = useFilterContext();

  const kpi = useMemo(() => {
    if (!analysisResult) return null;
    return computeKPI(filteredTickets, analysisResult.metadata);
  }, [filteredTickets, analysisResult]);

  return {
    kpi,
    isReady: analysisResult !== null,
  };
}
