import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { useAnalysisContext } from './AnalysisContext';
import type { ParsedTicket } from '../core/types';
import type { TaskIdGroup } from '../core/sbf/types';
import { aggregateByTaskId, detectAssigneeOverlaps } from '../core/sbf/taskIdAggregator';

interface SbfAnalysisContextValue {
  taskIdGroups: TaskIdGroup[];
  selectedTaskId: string | null;
  setSelectedTaskId: (id: string | null) => void;
  selectedGroup: TaskIdGroup | null;
  isReady: boolean;
}

const SbfAnalysisContext = createContext<SbfAnalysisContextValue | null>(null);

export function SbfAnalysisProvider({ children }: { children: ReactNode }) {
  const { analysisResult } = useAnalysisContext();
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  const taskIdGroups = useMemo(() => {
    if (!analysisResult) return [];

    // SBF 분석: 상세설계 + Track 할당된 전체 ticket 대상 (필터 미적용)
    const tickets: ParsedTicket[] = analysisResult.tickets.filter(
      t => t.taskType === '상세설계' && t.track !== '미지정' && t.track !== ''
    );

    const groups = aggregateByTaskId(tickets);
    detectAssigneeOverlaps(groups);
    return groups;
  }, [analysisResult]);

  const selectedGroup = useMemo(() => {
    if (!selectedTaskId) return null;
    return taskIdGroups.find(g => g.taskId === selectedTaskId) ?? null;
  }, [taskIdGroups, selectedTaskId]);

  const value: SbfAnalysisContextValue = {
    taskIdGroups,
    selectedTaskId,
    setSelectedTaskId,
    selectedGroup,
    isReady: analysisResult !== null,
  };

  return (
    <SbfAnalysisContext.Provider value={value}>
      {children}
    </SbfAnalysisContext.Provider>
  );
}

export function useSbfAnalysis(): SbfAnalysisContextValue {
  const context = useContext(SbfAnalysisContext);
  if (!context) {
    throw new Error('useSbfAnalysis must be used within SbfAnalysisProvider');
  }
  return context;
}


