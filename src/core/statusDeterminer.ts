import { COMPLETION_STATUS } from '../utils/constants';

export interface StatusResult {
  analysisStatus: string;
  isCompleted: boolean;
}

/**
 * SKT/B점검일 유무에 따라 분석 상태를 판정한다.
 * - 점검일이 유효한 날짜(non-null, non-empty)이면: 분석 상태 = '최종완료', isCompleted = true
 * - 점검일이 없으면: 분석 상태 = 원본 상태, isCompleted = false
 */
export function determineStatus(
  originalStatus: string,
  inspectionDate: string | null
): StatusResult {
  if (inspectionDate !== null && inspectionDate !== '') {
    return { analysisStatus: COMPLETION_STATUS, isCompleted: true };
  }
  return { analysisStatus: originalStatus, isCompleted: false };
}
