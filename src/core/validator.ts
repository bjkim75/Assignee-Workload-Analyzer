import type { CriticalError } from './types';
import type { ParseExcelResult } from './parser';
import { REQUIRED_SHEET_NAME, REQUIRED_COLUMNS } from '../utils/constants';

export interface ValidationSuccess {
  valid: true;
  headers: string[];
  rows: Record<string, unknown>[];
}

export interface ValidationFailure {
  valid: false;
  error: CriticalError;
}

export type ValidationResult = ValidationSuccess | ValidationFailure;

/**
 * 파싱된 Excel 데이터의 스키마를 검증한다.
 *
 * 1. 대상 시트 존재 여부 확인
 * 2. 필수 컬럼 13개 존재 여부 확인 (정확 매칭, trim 적용)
 *
 * 빈 데이터 행은 Critical Error로 처리하지 않는다 (UI에서 별도 안내).
 */
export function validateSchema(parsed: ParseExcelResult): ValidationResult {
  // 1. 대상 시트 존재 여부 확인
  if (parsed.targetSheet === null) {
    return {
      valid: false,
      error: {
        type: 'missing_sheet',
        message: `'${REQUIRED_SHEET_NAME}' 시트가 포함된 WBS 파일을 선택해 주세요.`,
      },
    };
  }

  // 2. 필수 컬럼 존재 여부 확인 (trim 후 정확 매칭)
  const actualHeaders = parsed.targetSheet.headers.map((h) => h.trim());
  const missingColumns: string[] = [];

  for (const required of REQUIRED_COLUMNS) {
    if (!actualHeaders.includes(required)) {
      missingColumns.push(required);
    }
  }

  if (missingColumns.length > 0) {
    return {
      valid: false,
      error: {
        type: 'missing_columns',
        message: `필수 컬럼이 누락되었습니다: ${missingColumns.join(', ')}`,
        details: missingColumns,
      },
    };
  }

  // 모든 검증 통과
  return {
    valid: true,
    headers: parsed.targetSheet.headers,
    rows: parsed.targetSheet.rows,
  };
}
