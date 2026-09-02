import { describe, it, expect } from 'vitest';
import { validateSchema } from './validator';
import type { ParseExcelResult } from './parser';
import { REQUIRED_COLUMNS, REQUIRED_SHEET_NAME } from '../utils/constants';

/** 모든 필수 컬럼을 포함한 헤더 목록 생성 */
function makeFullHeaders(): string[] {
  return [...REQUIRED_COLUMNS];
}

/** ParseExcelResult 헬퍼 생성 */
function makeParsed(
  options: Partial<{
    targetSheet: { headers: string[]; rows: Record<string, unknown>[] } | null;
    sheetNames: string[];
  }> = {}
): ParseExcelResult {
  return {
    sheetNames: options.sheetNames ?? [REQUIRED_SHEET_NAME],
    targetSheet: options.targetSheet !== undefined ? options.targetSheet : {
      headers: makeFullHeaders(),
      rows: [{ '요약': '[1.1.1] test', '[N]진척집계대상': 'Y' }],
    },
  };
}

describe('validateSchema', () => {
  it('모든 필수 컬럼이 존재하면 ValidationSuccess를 반환한다', () => {
    const parsed = makeParsed();
    const result = validateSchema(parsed);

    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.headers).toEqual(makeFullHeaders());
      expect(result.rows).toHaveLength(1);
    }
  });

  it('대상 시트가 없으면 missing_sheet 오류를 반환한다', () => {
    const parsed = makeParsed({ targetSheet: null, sheetNames: ['다른시트'] });
    const result = validateSchema(parsed);

    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.error.type).toBe('missing_sheet');
      expect(result.error.message).toContain(REQUIRED_SHEET_NAME);
    }
  });

  it('일부 컬럼이 누락되면 missing_columns 오류와 누락 목록을 반환한다', () => {
    const partialHeaders = ['요약', '상태', '[N]계획시작일']; // 10개 누락
    const parsed = makeParsed({
      targetSheet: { headers: partialHeaders, rows: [] },
    });
    const result = validateSchema(parsed);

    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.error.type).toBe('missing_columns');
      expect(result.error.details).toBeDefined();
      expect(result.error.details!.length).toBe(10);
      // 누락된 컬럼에 '키'가 포함되어야 함
      expect(result.error.details).toContain('키');
      expect(result.error.details).toContain('[N]진척집계대상');
      expect(result.error.details).toContain('[N]계획종료일');
      expect(result.error.details).toContain('[N]SKT/B점검일');
      expect(result.error.details).toContain('[N]WBS 담당자');
      expect(result.error.details).toContain('[N]SKT/B 담당자');
      expect(result.error.details).toContain('[N]모듈명');
      expect(result.error.details).toContain('[N]SBF_업무ID/명');
      expect(result.error.details).toContain('[N]WBS Level6');
      expect(result.error.details).toContain('[N]WBS Level7');
      // 메시지에 누락 컬럼 나열
      expect(result.error.message).toContain('[N]진척집계대상');
    }
  });

  it('모든 컬럼이 다른 순서로 존재해도 성공한다', () => {
    const shuffledHeaders = [...REQUIRED_COLUMNS].reverse();
    const parsed = makeParsed({
      targetSheet: { headers: shuffledHeaders, rows: [{ '요약': 'test' }] },
    });
    const result = validateSchema(parsed);

    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.headers).toEqual(shuffledHeaders);
    }
  });

  it('헤더에 앞뒤 공백이 있어도 trim 후 매칭에 성공한다', () => {
    // parser.ts에서 이미 trim 처리하지만, validator도 방어적으로 trim
    const headersWithWhitespace = REQUIRED_COLUMNS.map((col) => `  ${col}  `);
    const parsed = makeParsed({
      targetSheet: { headers: [...headersWithWhitespace], rows: [] },
    });
    const result = validateSchema(parsed);

    expect(result.valid).toBe(true);
  });

  it('데이터 행이 비어도 Critical Error가 아닌 성공을 반환한다', () => {
    const parsed = makeParsed({
      targetSheet: { headers: makeFullHeaders(), rows: [] },
    });
    const result = validateSchema(parsed);

    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.rows).toHaveLength(0);
    }
  });

  it('하나의 컬럼만 누락되어도 오류를 반환한다', () => {
    // '[N]WBS Level7'만 제외
    const headers = REQUIRED_COLUMNS.filter((col) => col !== '[N]WBS Level7');
    const parsed = makeParsed({
      targetSheet: { headers: [...headers], rows: [] },
    });
    const result = validateSchema(parsed);

    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.error.type).toBe('missing_columns');
      expect(result.error.details).toEqual(['[N]WBS Level7']);
    }
  });

  it('유사하지만 정확히 일치하지 않는 컬럼명은 매칭하지 않는다', () => {
    // '[N]WBS 담당자' 대신 '[N]WBS담당자' (공백 없음) - fuzzy match 금지
    const headers = REQUIRED_COLUMNS.map((col) =>
      col === '[N]WBS 담당자' ? '[N]WBS담당자' : col
    );
    const parsed = makeParsed({
      targetSheet: { headers: [...headers], rows: [] },
    });
    const result = validateSchema(parsed);

    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.error.type).toBe('missing_columns');
      expect(result.error.details).toContain('[N]WBS 담당자');
    }
  });

  it('[N]모듈명 컬럼이 누락되면 missing_columns 오류와 [N]모듈명을 반환한다', () => {
    // '[N]모듈명'만 제외
    const headers = REQUIRED_COLUMNS.filter((col) => col !== '[N]모듈명');
    const parsed = makeParsed({
      targetSheet: { headers: [...headers], rows: [] },
    });
    const result = validateSchema(parsed);

    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.error.type).toBe('missing_columns');
      expect(result.error.details).toEqual(['[N]모듈명']);
      expect(result.error.message).toContain('[N]모듈명');
    }
  });

  it('[N]SBF_도메인은 더 이상 필수가 아니므로 없어도 검증에 성공한다', () => {
    // 필수 컬럼은 모두 존재하고, deprecated된 '[N]SBF_도메인'은 포함하지 않음
    const headers = makeFullHeaders();
    expect(headers).not.toContain('[N]SBF_도메인');

    const parsed = makeParsed({
      targetSheet: { headers, rows: [{ '요약': 'test' }] },
    });
    const result = validateSchema(parsed);

    expect(result.valid).toBe(true);
  });
});
