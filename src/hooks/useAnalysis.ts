import { useCallback, useEffect, useRef } from 'react';
import { useAnalysisContext } from '../context/AnalysisContext';
import { useFileUpload } from './useFileUpload';
import { validateSchema } from '../core/validator';
import { normalizeRow } from '../core/normalizer';
import { classifyTaskType } from '../core/classifier';
import { determineStatus } from '../core/statusDeterminer';
import { allocateTicket } from '../core/monthlyAllocator';
import type {
  ParsedTicket,
  MonthlyAllocation,
  CompletionRecord,
  DataQualityWarning,
  AnalysisResult,
} from '../core/types';
import type { ParseExcelResult } from '../core/parser';

export interface UseAnalysisReturn {
  processFile: (file: File) => void;
  isLoading: boolean;
  progress: { stage: string; percent: number } | null;
}

/**
 * 파일 업로드 → 파싱 → 검증 → 분석 파이프라인을 실행하고
 * 결과를 AnalysisContext에 저장하는 훅.
 */
export function useAnalysis(): UseAnalysisReturn {
  const { setAnalysisResult, setError, setLoading, isLoading } = useAnalysisContext();
  const { parseFile, result, error, progress } = useFileUpload();

  // 파일명을 추적하기 위한 ref
  const fileNameRef = useRef<string | null>(null);

  const processFile = useCallback(
    (file: File) => {
      fileNameRef.current = file.name;
      setLoading(true);
      parseFile(file);
    },
    [parseFile, setLoading]
  );

  // Worker 파싱 에러 처리
  useEffect(() => {
    if (error) {
      setError(error);
    }
  }, [error, setError]);

  // Worker 파싱 결과를 받으면 분석 파이프라인 실행
  useEffect(() => {
    if (!result) return;

    try {
      const analysisResult = runPipeline(result, fileNameRef.current ?? 'unknown');
      setAnalysisResult(analysisResult);
    } catch (e) {
      setError({
        type: 'read_failure',
        message: e instanceof Error ? e.message : '분석 파이프라인 실행 중 오류가 발생했습니다.',
      });
    }
  }, [result, setAnalysisResult, setError]);

  return { processFile, isLoading, progress };
}

/**
 * 파싱 결과에 대해 검증 → 정규화 → 분류 → 상태 판정 → 월별 배분 파이프라인을 실행한다.
 */
function runPipeline(parsed: ParseExcelResult, fileName: string): AnalysisResult {
  // 1. 스키마 검증
  const validation = validateSchema(parsed);
  if (!validation.valid) {
    throw new Error(validation.error.message);
  }

  const { rows } = validation;
  const totalRows = rows.length;

  // 2. 정규화 + 진척집계대상 필터링
  const normalizedRows = rows.map((row) => normalizeRow(row));
  const targetRows = normalizedRows.filter((row) => row.isTarget);
  const targetRowCount = targetRows.length;

  // 3. 분류 + 상태 판정 + ParsedTicket 생성
  const tickets: ParsedTicket[] = [];
  const allWarnings: DataQualityWarning[] = [];
  let excludedRows = 0;

  for (let i = 0; i < targetRows.length; i++) {
    const normalized = targetRows[i];
    const rowNumber = i + 1; // 1-indexed

    // 분류
    const classification = classifyTaskType(normalized.summary);

    if (classification.excluded) {
      excludedRows++;
      allWarnings.push({
        ticketId: `ROW-${rowNumber}`,
        rowNumber,
        type: 'unclassified_row',
        message: classification.excludeReason ?? '분류 불가',
      });
      continue;
    }

    // 상태 판정
    const status = determineStatus(normalized.originalStatus, normalized.inspectionDate);

    // Jira Key 판정 (요약에서 대문자+숫자 패턴 확인)
    const jiraKeyMatch = normalized.summary.match(/\b[A-Z]+-\d+\b/);
    const hasJiraKey = jiraKeyMatch !== null;
    const id = hasJiraKey ? jiraKeyMatch[0] : `ROW-${rowNumber}`;

    const ticket: ParsedTicket = {
      id,
      hasJiraKey,
      jiraKey: normalized.jiraKey,
      summary: normalized.summary,
      taskType: classification.taskType,
      detailSubType: classification.detailSubType,
      originalStatus: normalized.originalStatus,
      analysisStatus: status.analysisStatus,
      isCompleted: status.isCompleted,
      planStartDate: normalized.planStartDate,
      planEndDate: normalized.planEndDate,
      inspectionDate: normalized.inspectionDate,
      wbsAssignee: normalized.wbsAssignee,
      sktbAssignee: normalized.sktbAssignee,
      sbfDomain: normalized.sbfDomain,
      sbfTaskId: normalized.sbfTaskId,
      track: classification.taskType === '상위기획' ? '미지정' : normalized.track,
      taskDescription: classification.taskType === '상위기획' ? normalized.track : '',
      wbsLevel7: normalized.wbsLevel7,
      originalRowNumber: rowNumber,
    };

    tickets.push(ticket);
  }

  // 4. 월별 배분 계산
  const allAllocations: MonthlyAllocation[] = [];
  const allCompletions: CompletionRecord[] = [];

  for (const ticket of tickets) {
    const allocationResult = allocateTicket(ticket);
    allAllocations.push(...allocationResult.allocations);
    allCompletions.push(...allocationResult.completionRecords);
    allWarnings.push(...allocationResult.warnings);
  }

  // 5. 월 범위 계산
  const allMonths = new Set<string>();
  for (const allocation of allAllocations) {
    allMonths.add(allocation.month);
  }
  for (const completion of allCompletions) {
    allMonths.add(completion.completionMonth);
  }

  const sortedMonths = Array.from(allMonths).sort();
  const monthRange = {
    start: sortedMonths[0] ?? '',
    end: sortedMonths[sortedMonths.length - 1] ?? '',
  };

  // 6. AnalysisResult 조립
  const analysisResult: AnalysisResult = {
    tickets,
    monthlyAllocations: allAllocations,
    completionRecords: allCompletions,
    warnings: allWarnings,
    metadata: {
      totalRows,
      targetRows: targetRowCount,
      analyzedTickets: tickets.length,
      excludedRows,
      monthRange,
      fileName,
    },
  };

  return analysisResult;
}

