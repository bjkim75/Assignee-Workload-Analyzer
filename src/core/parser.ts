import * as XLSX from 'xlsx';
import { REQUIRED_SHEET_NAME } from '../utils/constants';

/** parseExcelBuffer 반환 타입 */
export interface ParseExcelResult {
  sheetNames: string[];
  targetSheet: {
    headers: string[];
    rows: Record<string, unknown>[];
  } | null;
}

/**
 * Excel ArrayBuffer를 파싱하여 시트 이름 목록과 대상 시트의 헤더/행 데이터를 반환한다.
 *
 * - SheetJS를 사용하여 바이너리 → 워크북 변환
 * - REQUIRED_SHEET_NAME에 해당하는 시트를 찾아 JSON 형태로 추출
 * - 헤더 행의 공백을 trim 처리
 * - 대상 시트가 없으면 targetSheet를 null로 반환
 */
export function parseExcelBuffer(buffer: ArrayBuffer): ParseExcelResult {
  const workbook = XLSX.read(buffer, { type: 'array' });

  const sheetNames = workbook.SheetNames;

  const targetSheetName = sheetNames.find(
    (name) => name === REQUIRED_SHEET_NAME
  );

  if (!targetSheetName) {
    return { sheetNames, targetSheet: null };
  }

  const sheet = workbook.Sheets[targetSheetName];

  // header: 1 옵션으로 2D 배열(행 배열)을 얻는다
  const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1 });

  if (rawRows.length === 0) {
    return {
      sheetNames,
      targetSheet: { headers: [], rows: [] },
    };
  }

  // 첫 행을 헤더로 사용하고 trim 처리
  const rawHeaders = rawRows[0] as unknown[];
  const headers: string[] = rawHeaders.map((h) =>
    h != null ? String(h).trim() : ''
  );

  // 나머지 행을 Record<string, unknown> 형태로 변환
  const rows: Record<string, unknown>[] = [];

  for (let i = 1; i < rawRows.length; i++) {
    const rawRow = rawRows[i] as unknown[];

    // 완전히 빈 행은 건너뛴다
    if (!rawRow || rawRow.length === 0) {
      continue;
    }

    const row: Record<string, unknown> = {};
    for (let j = 0; j < headers.length; j++) {
      const header = headers[j];
      if (header) {
        row[header] = j < rawRow.length ? rawRow[j] : undefined;
      }
    }
    rows.push(row);
  }

  return {
    sheetNames,
    targetSheet: { headers, rows },
  };
}




