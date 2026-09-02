import { describe, it, expect } from 'vitest';
import { trimOrDefault, normalizeYN, normalizeDate, normalizeRow } from './normalizer';
import { UNASSIGNED_LABEL } from '../utils/constants';

describe('trimOrDefault', () => {
  it('returns defaultValue for null', () => {
    expect(trimOrDefault(null)).toBe(UNASSIGNED_LABEL);
  });

  it('returns defaultValue for undefined', () => {
    expect(trimOrDefault(undefined)).toBe(UNASSIGNED_LABEL);
  });

  it('returns defaultValue for empty string', () => {
    expect(trimOrDefault('')).toBe(UNASSIGNED_LABEL);
  });

  it('returns defaultValue for whitespace-only string', () => {
    expect(trimOrDefault('   ')).toBe(UNASSIGNED_LABEL);
    expect(trimOrDefault('\t\n')).toBe(UNASSIGNED_LABEL);
  });

  it('returns trimmed value for valid string', () => {
    expect(trimOrDefault('  홍길동  ')).toBe('홍길동');
    expect(trimOrDefault('김철수')).toBe('김철수');
  });

  it('uses custom defaultValue when provided', () => {
    expect(trimOrDefault(null, '')).toBe('');
    expect(trimOrDefault('', 'N/A')).toBe('N/A');
  });

  it('converts non-string values to string', () => {
    expect(trimOrDefault(123)).toBe('123');
    expect(trimOrDefault(0)).toBe('0');
    expect(trimOrDefault(true)).toBe('true');
  });
});

describe('normalizeYN', () => {
  it('returns true for "Y"', () => {
    expect(normalizeYN('Y')).toBe(true);
  });

  it('returns true for "y" (lowercase)', () => {
    expect(normalizeYN('y')).toBe(true);
  });

  it('returns true for " Y " (with whitespace)', () => {
    expect(normalizeYN(' Y ')).toBe(true);
    expect(normalizeYN('\tY\n')).toBe(true);
  });

  it('returns false for "N"', () => {
    expect(normalizeYN('N')).toBe(false);
  });

  it('returns false for empty string', () => {
    expect(normalizeYN('')).toBe(false);
  });

  it('returns false for null', () => {
    expect(normalizeYN(null)).toBe(false);
  });

  it('returns false for undefined', () => {
    expect(normalizeYN(undefined)).toBe(false);
  });

  it('returns false for other values', () => {
    expect(normalizeYN('Yes')).toBe(false);
    expect(normalizeYN('YY')).toBe(false);
    expect(normalizeYN('1')).toBe(false);
  });
});

describe('normalizeDate', () => {
  it('returns null for null', () => {
    expect(normalizeDate(null)).toBeNull();
  });

  it('returns null for undefined', () => {
    expect(normalizeDate(undefined)).toBeNull();
  });

  it('returns null for empty string', () => {
    expect(normalizeDate('')).toBeNull();
    expect(normalizeDate('   ')).toBeNull();
  });

  it('parses YYYY-MM-DD string format', () => {
    expect(normalizeDate('2026-01-20')).toBe('2026-01-20');
    expect(normalizeDate('2025-12-31')).toBe('2025-12-31');
  });

  it('parses YYYY/MM/DD string format', () => {
    expect(normalizeDate('2026/01/20')).toBe('2026-01-20');
  });

  it('parses YYYY.MM.DD string format', () => {
    expect(normalizeDate('2026.01.20')).toBe('2026-01-20');
  });

  it('converts Excel serial number to date', () => {
    // 46042 = 2026-01-20
    expect(normalizeDate(46042)).toBe('2026-01-20');
  });

  it('converts Excel serial number 44927 to 2023-01-01', () => {
    // 44927 = 2023-01-01
    expect(normalizeDate(44927)).toBe('2023-01-01');
  });

  it('handles Excel serial number as string', () => {
    expect(normalizeDate('46042')).toBe('2026-01-20');
  });

  it('handles Date object', () => {
    const date = new Date(2026, 0, 20); // January 20, 2026
    expect(normalizeDate(date)).toBe('2026-01-20');
  });

  it('returns null for invalid date string', () => {
    expect(normalizeDate('not-a-date')).toBeNull();
    expect(normalizeDate('2026-13-01')).toBeNull(); // invalid month
    expect(normalizeDate('2026-02-30')).toBeNull(); // invalid day
  });

  it('returns null for Excel serial 0 or negative', () => {
    expect(normalizeDate(0)).toBeNull();
    expect(normalizeDate(-1)).toBeNull();
  });

  it('handles Date object with invalid date', () => {
    expect(normalizeDate(new Date('invalid'))).toBeNull();
  });

  it('idempotent: normalizing already-normalized date returns same result', () => {
    const normalized = normalizeDate('2026-03-15');
    expect(normalizeDate(normalized)).toBe(normalized);
  });
});

describe('normalizeRow', () => {
  it('normalizes a complete row correctly', () => {
    const row: Record<string, unknown> = {
      '키': 'BSS-123',
      '요약': '[1.1.3.1] 업무 Flow 설계',
      '[N]진척집계대상': 'Y',
      '상태': '진행중',
      '[N]계획시작일': '2026-01-20',
      '[N]계획종료일': '2026-03-10',
      '[N]SKT/B점검일': '2026-03-15',
      '[N]WBS 담당자': '  홍길동  ',
      '[N]SKT/B 담당자': '김철수',
      '[N]모듈명': 'BSS',
      '[N]SBF_업무ID/명': 'SBF-001',
      '[N]WBS Level6': 'Track A',
      '[N]WBS Level7': 'Sub-track 1',
    };

    const result = normalizeRow(row);

    expect(result.jiraKey).toBe('BSS-123');
    expect(result.summary).toBe('[1.1.3.1] 업무 Flow 설계');
    expect(result.isTarget).toBe(true);
    expect(result.originalStatus).toBe('진행중');
    expect(result.planStartDate).toBe('2026-01-20');
    expect(result.planEndDate).toBe('2026-03-10');
    expect(result.inspectionDate).toBe('2026-03-15');
    expect(result.wbsAssignee).toBe('홍길동');
    expect(result.sktbAssignee).toBe('김철수');
    expect(result.sbfModule).toBe('BSS');
    expect(result.sbfTaskId).toBe('SBF-001');
    expect(result.track).toBe('Track A');
    expect(result.wbsLevel7).toBe('Sub-track 1');
  });

  it('handles missing assignees with "미지정"', () => {
    const row: Record<string, unknown> = {
      '키': '',
      '요약': '테스트',
      '[N]진척집계대상': 'N',
      '상태': '',
      '[N]계획시작일': null,
      '[N]계획종료일': null,
      '[N]SKT/B점검일': null,
      '[N]WBS 담당자': '',
      '[N]SKT/B 담당자': '   ',
      '[N]모듈명': '',
      '[N]SBF_업무ID/명': '',
      '[N]WBS Level6': '',
      '[N]WBS Level7': '',
    };

    const result = normalizeRow(row);

    expect(result.jiraKey).toBe('');
    expect(result.summary).toBe('테스트');
    expect(result.isTarget).toBe(false);
    expect(result.originalStatus).toBe('');
    expect(result.planStartDate).toBeNull();
    expect(result.planEndDate).toBeNull();
    expect(result.inspectionDate).toBeNull();
    expect(result.wbsAssignee).toBe(UNASSIGNED_LABEL);
    expect(result.sktbAssignee).toBe(UNASSIGNED_LABEL);
    expect(result.sbfModule).toBe('');
    expect(result.sbfTaskId).toBe('');
    expect(result.track).toBe(UNASSIGNED_LABEL);
    expect(result.wbsLevel7).toBe('');
  });

  it('handles row with undefined fields', () => {
    const row: Record<string, unknown> = {};

    const result = normalizeRow(row);

    expect(result.jiraKey).toBe('');
    expect(result.summary).toBe('');
    expect(result.isTarget).toBe(false);
    expect(result.originalStatus).toBe('');
    expect(result.planStartDate).toBeNull();
    expect(result.planEndDate).toBeNull();
    expect(result.inspectionDate).toBeNull();
    expect(result.wbsAssignee).toBe(UNASSIGNED_LABEL);
    expect(result.sktbAssignee).toBe(UNASSIGNED_LABEL);
    expect(result.sbfModule).toBe('');
    expect(result.sbfTaskId).toBe('');
    expect(result.track).toBe(UNASSIGNED_LABEL);
    expect(result.wbsLevel7).toBe('');
  });

  it('handles Excel serial dates in row', () => {
    const row: Record<string, unknown> = {
      '키': 'OSS-456',
      '요약': '테스트 Ticket',
      '[N]진척집계대상': 'y',
      '상태': '완료',
      '[N]계획시작일': 46042, // 2026-01-20
      '[N]계획종료일': 46101, // 2026-03-20
      '[N]SKT/B점검일': 46091, // 2026-03-10
      '[N]WBS 담당자': '이영희',
      '[N]SKT/B 담당자': '박지수',
      '[N]모듈명': 'OSS',
      '[N]SBF_업무ID/명': 'SBF-002',
      '[N]WBS Level6': 'Track B',
      '[N]WBS Level7': '',
    };

    const result = normalizeRow(row);

    expect(result.jiraKey).toBe('OSS-456');
    expect(result.summary).toBe('테스트 Ticket');
    expect(result.isTarget).toBe(true);
    expect(result.originalStatus).toBe('완료');
    expect(result.planStartDate).toBe('2026-01-20');
    expect(result.planEndDate).toBe('2026-03-20');
    expect(result.inspectionDate).toBe('2026-03-10');
    expect(result.wbsAssignee).toBe('이영희');
    expect(result.sktbAssignee).toBe('박지수');
    expect(result.sbfModule).toBe('OSS');
    expect(result.sbfTaskId).toBe('SBF-002');
    expect(result.track).toBe('Track B');
    expect(result.wbsLevel7).toBe('');
  });

  it('reads [N]모듈명 into sbfModule with surrounding whitespace trimmed', () => {
    const row: Record<string, unknown> = {
      '[N]모듈명': '  [T기획]CVM  ',
    };

    const result = normalizeRow(row);

    expect(result.sbfModule).toBe('[T기획]CVM');
  });

  it('normalizes whitespace-only [N]모듈명 to empty string', () => {
    const row: Record<string, unknown> = {
      '[N]모듈명': '   ',
    };

    const result = normalizeRow(row);

    expect(result.sbfModule).toBe('');
  });

  it('ignores [N]SBF_도메인 and yields empty sbfModule when [N]모듈명 is absent', () => {
    const row: Record<string, unknown> = {
      '[N]SBF_도메인': 'BSS',
    };

    const result = normalizeRow(row);

    expect(result.sbfModule).toBe('');
  });
});
