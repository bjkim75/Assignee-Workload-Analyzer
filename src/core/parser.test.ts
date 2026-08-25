import { describe, it, expect } from 'vitest';
import * as XLSX from 'xlsx';
import { parseExcelBuffer } from './parser';
import { REQUIRED_SHEET_NAME } from '../utils/constants';

/**
 * 테스트용 Excel 바이너리를 생성하는 헬퍼
 */
function createTestExcel(
  sheets: { name: string; data: unknown[][] }[]
): ArrayBuffer {
  const wb = XLSX.utils.book_new();
  for (const sheet of sheets) {
    const ws = XLSX.utils.aoa_to_sheet(sheet.data);
    XLSX.utils.book_append_sheet(wb, ws, sheet.name);
  }
  const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  return buf;
}

describe('parseExcelBuffer', () => {
  it('대상 시트가 존재하면 헤더와 행을 올바르게 추출한다', () => {
    const data = [
      ['요약', '상태', '[N]WBS 담당자'],
      ['[1.1.1] 기획A', '진행중', '홍길동'],
      ['[1.1.3] 설계B', '완료', '김철수'],
    ];
    const buffer = createTestExcel([
      { name: REQUIRED_SHEET_NAME, data },
    ]);

    const result = parseExcelBuffer(buffer);

    expect(result.sheetNames).toContain(REQUIRED_SHEET_NAME);
    expect(result.targetSheet).not.toBeNull();
    expect(result.targetSheet!.headers).toEqual(['요약', '상태', '[N]WBS 담당자']);
    expect(result.targetSheet!.rows).toHaveLength(2);
    expect(result.targetSheet!.rows[0]).toEqual({
      '요약': '[1.1.1] 기획A',
      '상태': '진행중',
      '[N]WBS 담당자': '홍길동',
    });
  });

  it('대상 시트가 없으면 targetSheet를 null로 반환한다', () => {
    const buffer = createTestExcel([
      { name: '다른시트', data: [['col1'], ['val1']] },
    ]);

    const result = parseExcelBuffer(buffer);

    expect(result.sheetNames).toContain('다른시트');
    expect(result.targetSheet).toBeNull();
  });

  it('모든 시트 이름을 반환한다', () => {
    const buffer = createTestExcel([
      { name: '시트1', data: [['a']] },
      { name: REQUIRED_SHEET_NAME, data: [['요약'], ['test']] },
      { name: '시트3', data: [['b']] },
    ]);

    const result = parseExcelBuffer(buffer);

    expect(result.sheetNames).toEqual(['시트1', REQUIRED_SHEET_NAME, '시트3']);
  });

  it('헤더에 공백이 있으면 trim 처리한다', () => {
    const data = [
      ['  요약  ', ' 상태', '[N]WBS 담당자  '],
      ['value1', 'value2', 'value3'],
    ];
    const buffer = createTestExcel([
      { name: REQUIRED_SHEET_NAME, data },
    ]);

    const result = parseExcelBuffer(buffer);

    expect(result.targetSheet!.headers).toEqual(['요약', '상태', '[N]WBS 담당자']);
    expect(result.targetSheet!.rows[0]['요약']).toBe('value1');
  });

  it('데이터 행이 없으면 빈 rows 배열을 반환한다', () => {
    const data = [['요약', '상태']];
    const buffer = createTestExcel([
      { name: REQUIRED_SHEET_NAME, data },
    ]);

    const result = parseExcelBuffer(buffer);

    expect(result.targetSheet!.headers).toEqual(['요약', '상태']);
    expect(result.targetSheet!.rows).toHaveLength(0);
  });

  it('빈 시트도 올바르게 처리한다', () => {
    const buffer = createTestExcel([
      { name: REQUIRED_SHEET_NAME, data: [] },
    ]);

    const result = parseExcelBuffer(buffer);

    expect(result.targetSheet).not.toBeNull();
    expect(result.targetSheet!.headers).toEqual([]);
    expect(result.targetSheet!.rows).toEqual([]);
  });

  it('헤더보다 짧은 행은 누락 셀을 undefined로 처리한다', () => {
    const data = [
      ['col1', 'col2', 'col3'],
      ['a', 'b'], // col3이 누락
    ];
    const buffer = createTestExcel([
      { name: REQUIRED_SHEET_NAME, data },
    ]);

    const result = parseExcelBuffer(buffer);

    expect(result.targetSheet!.rows[0]).toEqual({
      col1: 'a',
      col2: 'b',
      col3: undefined,
    });
  });

  // ─── 추가 단위 테스트: 유효한 Excel 바이너리 파싱 검증 ───

  it('숫자, 불리언, null 등 다양한 셀 타입을 올바르게 추출한다', () => {
    const data = [
      ['이름', '나이', '활성', '비고'],
      ['홍길동', 30, true, null],
      ['김철수', 25, false, '메모'],
    ];
    const buffer = createTestExcel([
      { name: REQUIRED_SHEET_NAME, data },
    ]);

    const result = parseExcelBuffer(buffer);

    expect(result.targetSheet!.rows).toHaveLength(2);
    expect(result.targetSheet!.rows[0]['이름']).toBe('홍길동');
    expect(result.targetSheet!.rows[0]['나이']).toBe(30);
    expect(result.targetSheet!.rows[0]['활성']).toBe(true);
    expect(result.targetSheet!.rows[1]['나이']).toBe(25);
    expect(result.targetSheet!.rows[1]['비고']).toBe('메모');
  });

  it('필수 컬럼 13개가 포함된 WBS 형식 데이터를 정상 파싱한다', () => {
    const data = [
      ['키', '요약', '[N]진척집계대상', '상태', '[N]계획시작일', '[N]계획종료일', '[N]SKT/B점검일',
       '[N]WBS 담당자', '[N]SKT/B 담당자', '[N]SBF_도메인', '[N]SBF_업무ID/명', '[N]WBS Level6', '[N]WBS Level7'],
      ['BSS-101', '[1.1.1] 기획업무', 'Y', '진행중', '2026-01-01', '2026-03-31', '',
       '홍길동', '김영희', '결제', 'PAY-001', 'Track A', 'Sub1'],
      ['AUTH-202', '[1.1.3.1] 업무Flow', 'Y', '완료', '2026-02-01', '2026-04-30', '2026-04-15',
       '이순신', '박지민', '인증', 'AUTH-002', 'Track B', 'Sub2'],
    ];
    const buffer = createTestExcel([
      { name: REQUIRED_SHEET_NAME, data },
    ]);

    const result = parseExcelBuffer(buffer);

    expect(result.targetSheet!.headers).toHaveLength(13);
    expect(result.targetSheet!.rows).toHaveLength(2);
    expect(result.targetSheet!.rows[0]['키']).toBe('BSS-101');
    expect(result.targetSheet!.rows[0]['요약']).toBe('[1.1.1] 기획업무');
    expect(result.targetSheet!.rows[0]['[N]진척집계대상']).toBe('Y');
    expect(result.targetSheet!.rows[1]['[N]SKT/B점검일']).toBe('2026-04-15');
    expect(result.targetSheet!.rows[1]['[N]WBS Level6']).toBe('Track B');
  });

  it('대용량 데이터(100행 이상)도 정상 파싱한다', () => {
    const headers = ['col1', 'col2', 'col3'];
    const data: unknown[][] = [headers];
    for (let i = 0; i < 200; i++) {
      data.push([`val_${i}_1`, `val_${i}_2`, `val_${i}_3`]);
    }
    const buffer = createTestExcel([
      { name: REQUIRED_SHEET_NAME, data },
    ]);

    const result = parseExcelBuffer(buffer);

    expect(result.targetSheet!.rows).toHaveLength(200);
    expect(result.targetSheet!.rows[0]['col1']).toBe('val_0_1');
    expect(result.targetSheet!.rows[199]['col3']).toBe('val_199_3');
  });

  // ─── 추가 단위 테스트: 시트명 기반 데이터 추출 검증 ───

  it('여러 시트 중 대상 시트만 정확히 추출한다', () => {
    const otherData = [
      ['다른컬럼1', '다른컬럼2'],
      ['다른값1', '다른값2'],
    ];
    const targetData = [
      ['요약', '상태'],
      ['[1.1.1] 타겟 데이터', '진행중'],
    ];
    const buffer = createTestExcel([
      { name: '요약 시트', data: otherData },
      { name: REQUIRED_SHEET_NAME, data: targetData },
      { name: '참고 시트', data: [['x'], ['y']] },
    ]);

    const result = parseExcelBuffer(buffer);

    expect(result.sheetNames).toHaveLength(3);
    expect(result.targetSheet!.headers).toEqual(['요약', '상태']);
    expect(result.targetSheet!.rows[0]['요약']).toBe('[1.1.1] 타겟 데이터');
  });

  it('시트명이 유사하지만 정확히 일치하지 않으면 대상 시트로 인식하지 않는다', () => {
    const buffer = createTestExcel([
      { name: 'N NOVA T기획 WBS Structure ', data: [['col1'], ['val1']] }, // 뒤에 공백
      { name: ' N NOVA T기획 WBS Structure', data: [['col2'], ['val2']] }, // 앞에 공백
      { name: 'N NOVA T기획 WBS structure', data: [['col3'], ['val3']] }, // 대소문자 다름
    ]);

    const result = parseExcelBuffer(buffer);

    expect(result.targetSheet).toBeNull();
    expect(result.sheetNames).toHaveLength(3);
  });

  it('대상 시트에 빈 행(중간)이 있으면 건너뛴다', () => {
    const data = [
      ['col1', 'col2'],
      ['row1_1', 'row1_2'],
      [],  // 빈 행
      ['row3_1', 'row3_2'],
    ];
    const buffer = createTestExcel([
      { name: REQUIRED_SHEET_NAME, data },
    ]);

    const result = parseExcelBuffer(buffer);

    // 빈 행은 건너뛰므로 2행만 추출
    expect(result.targetSheet!.rows).toHaveLength(2);
    expect(result.targetSheet!.rows[0]['col1']).toBe('row1_1');
    expect(result.targetSheet!.rows[1]['col1']).toBe('row3_1');
  });

  // ─── 추가 단위 테스트: 헤더 행 감지 및 추출 ───

  it('첫 번째 행을 항상 헤더로 사용한다', () => {
    const data = [
      ['Header_A', 'Header_B'],
      ['Data_A', 'Data_B'],
    ];
    const buffer = createTestExcel([
      { name: REQUIRED_SHEET_NAME, data },
    ]);

    const result = parseExcelBuffer(buffer);

    expect(result.targetSheet!.headers).toEqual(['Header_A', 'Header_B']);
    expect(result.targetSheet!.rows[0]).toEqual({
      Header_A: 'Data_A',
      Header_B: 'Data_B',
    });
  });

  it('헤더에 특수문자와 슬래시가 포함된 경우 그대로 유지한다', () => {
    const data = [
      ['[N]SKT/B점검일', '[N]SBF_업무ID/명', '[N]WBS Level6'],
      ['2026-01-15', 'PAY-001', 'Track A'],
    ];
    const buffer = createTestExcel([
      { name: REQUIRED_SHEET_NAME, data },
    ]);

    const result = parseExcelBuffer(buffer);

    expect(result.targetSheet!.headers).toEqual(['[N]SKT/B점검일', '[N]SBF_업무ID/명', '[N]WBS Level6']);
    expect(result.targetSheet!.rows[0]['[N]SKT/B점검일']).toBe('2026-01-15');
    expect(result.targetSheet!.rows[0]['[N]SBF_업무ID/명']).toBe('PAY-001');
  });

  // ─── 추가 단위 테스트: 오류 처리 ───
  // SheetJS는 유효하지 않은 바이너리를 빈 워크북으로 처리하므로,
  // 대상 시트가 없어 targetSheet: null이 반환되는 것을 검증한다.
  // (실제 파일 형식 오류는 상위 validator 계층에서 처리)

  it('유효하지 않은 ArrayBuffer를 전달하면 대상 시트가 없으므로 targetSheet null을 반환한다', () => {
    const invalidBuffer = new ArrayBuffer(10);

    const result = parseExcelBuffer(invalidBuffer);

    expect(result.targetSheet).toBeNull();
    expect(result.sheetNames).toBeDefined();
  });

  it('빈 ArrayBuffer(0바이트)를 전달하면 대상 시트가 없으므로 targetSheet null을 반환한다', () => {
    const emptyBuffer = new ArrayBuffer(0);

    const result = parseExcelBuffer(emptyBuffer);

    expect(result.targetSheet).toBeNull();
    expect(result.sheetNames).toBeDefined();
  });

  it('손상된 데이터(텍스트를 바이너리로)를 전달하면 대상 시트가 없으므로 targetSheet null을 반환한다', () => {
    const encoder = new TextEncoder();
    const corrupted = encoder.encode('이것은 엑셀 파일이 아닙니다').buffer;

    const result = parseExcelBuffer(corrupted as ArrayBuffer);

    expect(result.targetSheet).toBeNull();
    expect(result.sheetNames).toBeDefined();
  });

  // ─── 추가 단위 테스트: 원본 데이터 무결성 ───

  it('원본 buffer를 변경하지 않고 읽기 전용으로 처리한다', () => {
    const data = [
      ['요약', '상태'],
      ['[1.1.1] 테스트', '진행중'],
    ];
    const buffer = createTestExcel([
      { name: REQUIRED_SHEET_NAME, data },
    ]);

    // buffer의 바이트를 복사해두고 파싱 후 비교
    const originalBytes = new Uint8Array(buffer).slice();
    parseExcelBuffer(buffer);
    const afterBytes = new Uint8Array(buffer);

    expect(afterBytes).toEqual(originalBytes);
  });
});
