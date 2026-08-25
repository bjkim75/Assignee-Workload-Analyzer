import { UNASSIGNED_LABEL } from '../utils/constants';

/** 문자열 trim 후 빈값이면 defaultValue 반환 */
export function trimOrDefault(value: unknown, defaultValue: string = UNASSIGNED_LABEL): string {
  if (value === null || value === undefined) {
    return defaultValue;
  }
  const trimmed = String(value).trim();
  return trimmed === '' ? defaultValue : trimmed;
}

/** Y/N 정규화: trim + toLowerCase → 'Y' 여부 판단 */
export function normalizeYN(value: unknown): boolean {
  if (value === null || value === undefined) {
    return false;
  }
  return String(value).trim().toLowerCase() === 'y';
}

/**
 * 날짜 정규화: 다양한 형식 → YYYY-MM-DD 또는 null
 *
 * 지원 형식:
 * - Excel 시리얼 넘버 (1899-12-30 기준, leap year bug 보정)
 * - 문자열: YYYY-MM-DD, YYYY/MM/DD, YYYY.MM.DD
 * - Date 객체 (SheetJS에서 전달될 수 있음)
 */
export function normalizeDate(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null;
  }

  // Handle Date objects (SheetJS may pass these)
  if (value instanceof Date) {
    return formatDateToYYYYMMDD(value);
  }

  // Handle number (Excel serial date)
  if (typeof value === 'number') {
    return excelSerialToDateString(value);
  }

  // Handle string
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '') {
      return null;
    }

    // Try parsing as number (Excel serial that came as string)
    const asNumber = Number(trimmed);
    if (!isNaN(asNumber) && isFinite(asNumber) && asNumber > 0) {
      return excelSerialToDateString(asNumber);
    }

    // Try common date formats: YYYY-MM-DD, YYYY/MM/DD, YYYY.MM.DD
    const dateMatch = trimmed.match(/^(\d{4})[-/.](0[1-9]|1[0-2])[-/.]([0-2]\d|3[01])$/);
    if (dateMatch) {
      const [, year, month, day] = dateMatch;
      // Validate the date is actually valid
      const date = new Date(Number(year), Number(month) - 1, Number(day));
      if (
        date.getFullYear() === Number(year) &&
        date.getMonth() === Number(month) - 1 &&
        date.getDate() === Number(day)
      ) {
        return `${year}-${month}-${day}`;
      }
    }

    return null;
  }

  return null;
}

/**
 * Excel 시리얼 넘버 → YYYY-MM-DD 문자열 변환
 *
 * Excel 날짜 시스템: serial 1 = 1900-01-01.
 * SheetJS가 1900-02-29 leap year bug를 이미 보정하여 전달하므로,
 * 추가적인 offset 보정 없이 serial 값을 그대로 사용한다.
 */
function excelSerialToDateString(serial: number): string | null {
  if (serial < 1 || !isFinite(serial)) {
    return null;
  }

  // Excel serial 1 = 1900-01-01
  // Excel has a bug: serial 60 = 1900-02-29 (which doesn't exist)
  // For serial > 60, we need to subtract 1 day to compensate
  // Use UTC to avoid timezone issues in calculation
  const utcEpoch = Date.UTC(1899, 11, 30); // Dec 30, 1899 = serial 0
  const dayOffset = serial;

  const ms = utcEpoch + dayOffset * 86400000;
  const date = new Date(ms);

  // Format using UTC values to avoid timezone shift
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

/** Date 객체 → YYYY-MM-DD 문자열 (로컬 타임존 기준) */
function formatDateToYYYYMMDD(date: Date): string | null {
  if (isNaN(date.getTime())) {
    return null;
  }

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

/** 행 전체 정규화: Record<string, unknown> → 정규화된 필드들 */
export interface NormalizedRow {
  jiraKey: string;
  summary: string;
  isTarget: boolean;
  originalStatus: string;
  planStartDate: string | null;
  planEndDate: string | null;
  inspectionDate: string | null;
  wbsAssignee: string;
  sktbAssignee: string;
  sbfDomain: string;
  sbfTaskId: string;
  track: string;
  wbsLevel7: string;
}

export function normalizeRow(row: Record<string, unknown>): NormalizedRow {
  return {
    jiraKey: trimOrDefault(row['키'], ''),
    summary: trimOrDefault(row['요약'], ''),
    isTarget: normalizeYN(row['[N]진척집계대상']),
    originalStatus: trimOrDefault(row['상태'], ''),
    planStartDate: normalizeDate(row['[N]계획시작일']),
    planEndDate: normalizeDate(row['[N]계획종료일']),
    inspectionDate: normalizeDate(row['[N]SKT/B점검일']),
    wbsAssignee: trimOrDefault(row['[N]WBS 담당자']),
    sktbAssignee: trimOrDefault(row['[N]SKT/B 담당자']),
    sbfDomain: trimOrDefault(row['[N]SBF_도메인'], ''),
    sbfTaskId: trimOrDefault(row['[N]SBF_업무ID/명'], ''),
    track: trimOrDefault(row['[N]WBS Level6']),
    wbsLevel7: trimOrDefault(row['[N]WBS Level7'], ''),
  };
}






