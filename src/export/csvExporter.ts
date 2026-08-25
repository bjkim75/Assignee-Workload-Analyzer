import { saveAs } from 'file-saver';
import type { ParsedTicket } from '../core/types';

/**
 * 필터된 상세 데이터를 단일 CSV 파일로 내보낸다.
 * CSV는 단일 시트만 지원하므로 상세 데이터 테이블을 대상으로 한다.
 */
export function exportToCSV(tickets: ParsedTicket[]): void {
  const headers = [
    'ID',
    '요약',
    '업무 대분류',
    '세부분류',
    '원본 상태',
    '분석 상태',
    '계획시작일',
    '계획종료일',
    'SKT/B점검일',
    'WBS 담당자',
    'SKT/B 담당자',
    'SBF_도메인',
    'SBF_업무ID/명',
    'Track',
    'WBS Level7',
  ];

  const rows = tickets.map((ticket) => [
    ticket.id,
    ticket.summary,
    ticket.taskType ?? '분류 불가',
    ticket.detailSubType ?? '-',
    ticket.originalStatus,
    ticket.analysisStatus,
    ticket.planStartDate ?? '',
    ticket.planEndDate ?? '',
    ticket.inspectionDate ?? '',
    ticket.wbsAssignee,
    ticket.sktbAssignee,
    ticket.sbfDomain,
    ticket.sbfTaskId,
    ticket.track,
    ticket.wbsLevel7,
  ]);

  const csvContent = [headers, ...rows]
    .map((row) => row.map(escapeCsvField).join(','))
    .join('\n');

  // BOM을 추가하여 Excel에서 한국어가 올바르게 표시되도록 한다
  const BOM = '\uFEFF';
  const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8' });
  const timestamp = new Date().toISOString().slice(0, 10);
  saveAs(blob, `workload_detail_${timestamp}.csv`);
}

/**
 * CSV 필드 이스케이프: 쉼표, 따옴표, 줄바꿈을 포함하면 따옴표로 감싼다.
 */
function escapeCsvField(value: string): string {
  if (value.includes(',') || value.includes('"') || value.includes('\n') || value.includes('\r')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}
