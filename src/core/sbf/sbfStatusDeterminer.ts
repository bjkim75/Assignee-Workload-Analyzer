import type { ParsedTicket } from '../types';
import type { SbfAnalysisStatus, TaskIdWarning } from './types';

export interface SbfStatusResult {
  sbfAnalysisStatus: SbfAnalysisStatus;
  isValidCompletion: boolean;
  delayDays: number | null;
  warnings: TaskIdWarning[];
}

/**
 * 개별 Ticket에 대해 SBF 분석 상태를 판정한다.
 *
 * 규칙:
 * 1. 원본 상태가 '제외'이고 점검일이 있으면 → '제외' + 경고
 * 2. 점검일이 있고 시작일보다 앞서면 → '날짜검증필요' (정상 완료에서 제외)
 * 3. 유효한 점검일이 있으면 → '최종완료'
 * 4. 계획시작일/종료일 모두 없으면 → '일정미지정'
 * 5. 원본 상태가 '제외'이면 → '제외'
 * 6. 계획시작일이 미래이면 → '향후계획' (오늘 기준)
 * 7. 원본 상태를 기반으로: '진행중', '대기' 등
 */
export function determineSbfStatus(ticket: ParsedTicket): SbfStatusResult {
  const warnings: TaskIdWarning[] = [];
  let sbfAnalysisStatus: SbfAnalysisStatus;
  let isValidCompletion = false;
  let delayDays: number | null = null;

  const { originalStatus, inspectionDate, planStartDate, planEndDate, sktbAssignee } = ticket;

  // 원본 상태가 '제외'
  if (originalStatus === '제외') {
    if (inspectionDate) {
      warnings.push({
        type: 'excluded_with_inspection',
        severity: 'warning',
        message: '원본 상태가 제외인데 SKT/B점검일이 존재합니다.',
        jiraKey: ticket.jiraKey,
      });
    }
    return { sbfAnalysisStatus: '제외', isValidCompletion: false, delayDays: null, warnings };
  }

  // 점검일 존재
  if (inspectionDate) {
    // 점검 담당자 미지정 경고
    if (sktbAssignee === '미지정') {
      warnings.push({
        type: 'completion_no_assignee',
        severity: 'warning',
        message: 'SKT/B점검일이 존재하나 SKT/B 담당자가 미지정입니다.',
        jiraKey: ticket.jiraKey,
      });
    }

    // 점검일 < 시작일: 날짜 검증 필요
    if (planStartDate && inspectionDate < planStartDate) {
      warnings.push({
        type: 'date_validation_needed',
        severity: 'warning',
        message: `점검일(${inspectionDate})이 계획시작일(${planStartDate})보다 앞섭니다.`,
        jiraKey: ticket.jiraKey,
      });
      return { sbfAnalysisStatus: '날짜검증필요', isValidCompletion: false, delayDays: null, warnings };
    }

    // 정상 완료
    isValidCompletion = true;
    sbfAnalysisStatus = '최종완료';

    // 지연 계산: 점검일 > 종료일
    if (planEndDate && inspectionDate > planEndDate) {
      const inspDate = new Date(inspectionDate);
      const endDate = new Date(planEndDate);
      delayDays = Math.ceil((inspDate.getTime() - endDate.getTime()) / (1000 * 60 * 60 * 24));
      warnings.push({
        type: 'inspection_after_end',
        severity: 'warning',
        message: `점검일이 계획종료일보다 ${delayDays}일 지연되었습니다.`,
        jiraKey: ticket.jiraKey,
      });
    }

    return { sbfAnalysisStatus, isValidCompletion, delayDays, warnings };
  }

  // 일정 미지정
  if (!planStartDate && !planEndDate) {
    return { sbfAnalysisStatus: '일정미지정', isValidCompletion: false, delayDays: null, warnings };
  }

  // 원본 상태를 기반으로 판정
  if (originalStatus === '진행중') {
    sbfAnalysisStatus = '진행중';
  } else if (originalStatus === '대기') {
    sbfAnalysisStatus = '대기';
  } else if (originalStatus === '최종완료' || originalStatus === '검수완료') {
    // 점검일 없이 최종완료/검수완료 상태 → 진행중으로 취급 (점검일이 없으므로)
    sbfAnalysisStatus = '진행중';
  } else {
    sbfAnalysisStatus = '대기';
  }

  return { sbfAnalysisStatus, isValidCompletion, delayDays, warnings };
}
