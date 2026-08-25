import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import type {
  ParsedTicket,
  MonthlyAllocation,
  CompletionRecord,
  DataQualityWarning,
  KPISummary,
  AnalysisMetadata,
} from '../core/types';
import {
  computeCrosstab,
  computeCompletionByMonth,
  computeTrackDistribution,
  computeDetailSubTypeSummary,
  type CrosstabData,
  type CompletionByMonth,
} from '../core/aggregator';

export interface ExcelExportData {
  tickets: ParsedTicket[];
  allocations: MonthlyAllocation[];
  completions: CompletionRecord[];
  warnings: DataQualityWarning[];
  kpiSummary: KPISummary;
  metadata: AnalysisMetadata;
}

/**
 * 분석 결과를 다중 시트 Excel 파일로 내보낸다.
 * 시트 목록:
 * 1. 요약 (KPI)
 * 2. WBS 담당자 월별 배분
 * 3. SKT/B 담당자 월별 배분
 * 4. SKT/B 완료 월별 현황
 * 5. Track 분석
 * 6. 상세 데이터
 * 7. 제외/오류 데이터
 */
export async function exportToExcel(data: ExcelExportData): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Assignee Workload Analyzer';
  workbook.created = new Date();

  addSummarySheet(workbook, data.kpiSummary, data.metadata);
  addWBSCrosstabSheet(workbook, data.allocations, data.tickets);
  addSKTBCrosstabSheet(workbook, data.allocations, data.tickets);
  addCompletionSheet(workbook, data.completions);
  addTrackSheet(workbook, data.tickets);
  addDetailSheet(workbook, data.tickets);
  addWarningsSheet(workbook, data.warnings, data.tickets);

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const timestamp = new Date().toISOString().slice(0, 10);
  saveAs(blob, `workload_analysis_${timestamp}.xlsx`);
}

function styleHeaderRow(sheet: ExcelJS.Worksheet): void {
  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFE8EAF6' },
  };
  headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
}

function addSummarySheet(
  workbook: ExcelJS.Workbook,
  kpi: KPISummary,
  metadata: AnalysisMetadata
): void {
  const sheet = workbook.addWorksheet('요약');

  sheet.columns = [
    { header: '항목', key: 'label', width: 25 },
    { header: '값', key: 'value', width: 15 },
  ];

  const rows = [
    { label: '파일명', value: metadata.fileName },
    { label: '분석 기간', value: `${metadata.monthRange.start} ~ ${metadata.monthRange.end}` },
    { label: '전체 로드 행수', value: kpi.totalLoadedRows },
    { label: '진척집계대상 Y 행수', value: kpi.targetYRows },
    { label: '분석 대상 Ticket수', value: kpi.analyzedTickets },
    { label: '상위기획 건수', value: kpi.upperPlanCount },
    { label: '상세설계 건수', value: kpi.detailDesignCount },
    { label: '업무 Flow 건수', value: kpi.workflowCount },
    { label: 'SB 작업 건수', value: kpi.sbWorkCount },
    { label: '기타 상세설계 건수', value: kpi.otherDetailCount },
    { label: '최종완료 건수', value: kpi.completedCount },
    { label: '제외/오류 건수', value: kpi.excludedErrorCount },
  ];

  rows.forEach((row) => sheet.addRow(row));
  styleHeaderRow(sheet);
}

function addCrosstabSheet(
  workbook: ExcelJS.Workbook,
  sheetName: string,
  crosstabData: CrosstabData,
  detailSummary: { assignee: string; workflow: number; sbWork: number; otherDetail: number; total: number }[]
): void {
  const sheet = workbook.addWorksheet(sheetName);

  // 컬럼: 담당자 + 월별 + 합계 + 세부분류
  const columns: Partial<ExcelJS.Column>[] = [
    { header: '담당자', key: 'assignee', width: 15 },
  ];

  for (const month of crosstabData.months) {
    columns.push({ header: month, key: month, width: 10 });
  }

  columns.push({ header: '합계', key: 'total', width: 10 });
  columns.push({ header: '업무 Flow', key: 'workflow', width: 12 });
  columns.push({ header: 'SB 작업', key: 'sbWork', width: 10 });
  columns.push({ header: '기타 상세설계', key: 'otherDetail', width: 14 });

  sheet.columns = columns;

  // 세부분류 맵 생성
  const detailMap = new Map(detailSummary.map((d) => [d.assignee, d]));

  for (const row of crosstabData.rows) {
    const rowData: Record<string, string | number> = {
      assignee: row.assignee,
      total: row.total,
    };

    for (const month of crosstabData.months) {
      rowData[month] = row.monthlyData[month] || 0;
    }

    const detail = detailMap.get(row.assignee);
    rowData['workflow'] = detail?.workflow ?? 0;
    rowData['sbWork'] = detail?.sbWork ?? 0;
    rowData['otherDetail'] = detail?.otherDetail ?? 0;

    sheet.addRow(rowData);
  }

  // 합계 행
  const totalRow: Record<string, string | number> = { assignee: '합계', total: crosstabData.grandTotal };
  for (const month of crosstabData.months) {
    totalRow[month] = crosstabData.rows.reduce((sum, r) => sum + (r.monthlyData[month] || 0), 0);
  }
  totalRow['workflow'] = detailSummary.reduce((s, d) => s + d.workflow, 0);
  totalRow['sbWork'] = detailSummary.reduce((s, d) => s + d.sbWork, 0);
  totalRow['otherDetail'] = detailSummary.reduce((s, d) => s + d.otherDetail, 0);
  sheet.addRow(totalRow);

  styleHeaderRow(sheet);
}

function addWBSCrosstabSheet(
  workbook: ExcelJS.Workbook,
  allocations: MonthlyAllocation[],
  tickets: ParsedTicket[]
): void {
  const crosstab = computeCrosstab(allocations, 'wbs');
  const detailSummary = computeDetailSubTypeSummary(tickets, 'wbsAssignee');
  addCrosstabSheet(workbook, 'WBS 담당자 월별 배분', crosstab, detailSummary);
}

function addSKTBCrosstabSheet(
  workbook: ExcelJS.Workbook,
  allocations: MonthlyAllocation[],
  tickets: ParsedTicket[]
): void {
  const crosstab = computeCrosstab(allocations, 'sktb');
  const detailSummary = computeDetailSubTypeSummary(tickets, 'sktbAssignee');
  addCrosstabSheet(workbook, 'SKT-B 담당자 월별 배분', crosstab, detailSummary);
}

function addCompletionSheet(
  workbook: ExcelJS.Workbook,
  completions: CompletionRecord[]
): void {
  const completionData: CompletionByMonth = computeCompletionByMonth(completions);
  const sheet = workbook.addWorksheet('SKT-B 완료 월별 현황');

  const columns: Partial<ExcelJS.Column>[] = [
    { header: '담당자', key: 'assignee', width: 15 },
  ];

  for (const month of completionData.months) {
    columns.push({ header: month, key: month, width: 10 });
  }
  columns.push({ header: '합계', key: 'total', width: 10 });

  sheet.columns = columns;

  for (const row of completionData.rows) {
    const rowData: Record<string, string | number> = {
      assignee: row.assignee,
      total: row.total,
    };
    for (const month of completionData.months) {
      rowData[month] = row.monthlyData[month] || 0;
    }
    sheet.addRow(rowData);
  }

  // 합계 행
  const totalRow: Record<string, string | number> = { assignee: '합계', total: completionData.grandTotal };
  for (const month of completionData.months) {
    totalRow[month] = completionData.rows.reduce((sum, r) => sum + (r.monthlyData[month] || 0), 0);
  }
  sheet.addRow(totalRow);

  styleHeaderRow(sheet);
}

function addTrackSheet(
  workbook: ExcelJS.Workbook,
  tickets: ParsedTicket[]
): void {
  const sheet = workbook.addWorksheet('Track 분석');
  const trackDist = computeTrackDistribution(tickets);

  sheet.columns = [
    { header: 'Track', key: 'track', width: 20 },
    { header: '전체 건수', key: 'count', width: 12 },
    { header: '비율(%)', key: 'ratio', width: 10 },
    { header: '상위기획', key: 'upperPlan', width: 10 },
    { header: '상세설계', key: 'detailDesign', width: 10 },
    { header: '업무 Flow', key: 'workflow', width: 12 },
    { header: 'SB 작업', key: 'sbWork', width: 10 },
    { header: '기타 상세설계', key: 'otherDetail', width: 14 },
  ];

  // Track별 세부 분류 집계
  const trackDetails = new Map<string, { upperPlan: number; detailDesign: number; workflow: number; sbWork: number; otherDetail: number }>();

  for (const ticket of tickets) {
    const track = ticket.track;
    if (!trackDetails.has(track)) {
      trackDetails.set(track, { upperPlan: 0, detailDesign: 0, workflow: 0, sbWork: 0, otherDetail: 0 });
    }
    const detail = trackDetails.get(track)!;
    if (ticket.taskType === '상위기획') {
      detail.upperPlan++;
    } else if (ticket.taskType === '상세설계') {
      detail.detailDesign++;
      if (ticket.detailSubType === '업무 Flow') detail.workflow++;
      else if (ticket.detailSubType === 'SB 작업') detail.sbWork++;
      else if (ticket.detailSubType === '기타 상세설계') detail.otherDetail++;
    }
  }

  for (const item of trackDist.items) {
    const detail = trackDetails.get(item.track);
    sheet.addRow({
      track: item.track,
      count: item.count,
      ratio: Math.round(item.ratio * 1000) / 10,
      upperPlan: detail?.upperPlan ?? 0,
      detailDesign: detail?.detailDesign ?? 0,
      workflow: detail?.workflow ?? 0,
      sbWork: detail?.sbWork ?? 0,
      otherDetail: detail?.otherDetail ?? 0,
    });
  }

  styleHeaderRow(sheet);
}

function addDetailSheet(
  workbook: ExcelJS.Workbook,
  tickets: ParsedTicket[]
): void {
  const sheet = workbook.addWorksheet('상세 데이터');

  sheet.columns = [
    { header: 'ID', key: 'id', width: 12 },
    { header: '요약', key: 'summary', width: 40 },
    { header: '업무 대분류', key: 'taskType', width: 12 },
    { header: '세부분류', key: 'detailSubType', width: 14 },
    { header: '원본 상태', key: 'originalStatus', width: 12 },
    { header: '분석 상태', key: 'analysisStatus', width: 12 },
    { header: '계획시작일', key: 'planStartDate', width: 12 },
    { header: '계획종료일', key: 'planEndDate', width: 12 },
    { header: 'SKT/B점검일', key: 'inspectionDate', width: 12 },
    { header: 'WBS 담당자', key: 'wbsAssignee', width: 12 },
    { header: 'SKT/B 담당자', key: 'sktbAssignee', width: 12 },
    { header: 'SBF_도메인', key: 'sbfDomain', width: 14 },
    { header: 'SBF_업무ID/명', key: 'sbfTaskId', width: 18 },
    { header: 'Track', key: 'track', width: 15 },
    { header: 'WBS Level7', key: 'wbsLevel7', width: 15 },
  ];

  for (const ticket of tickets) {
    sheet.addRow({
      id: ticket.id,
      summary: ticket.summary,
      taskType: ticket.taskType ?? '분류 불가',
      detailSubType: ticket.detailSubType ?? '-',
      originalStatus: ticket.originalStatus,
      analysisStatus: ticket.analysisStatus,
      planStartDate: ticket.planStartDate ?? '',
      planEndDate: ticket.planEndDate ?? '',
      inspectionDate: ticket.inspectionDate ?? '',
      wbsAssignee: ticket.wbsAssignee,
      sktbAssignee: ticket.sktbAssignee,
      sbfDomain: ticket.sbfDomain,
      sbfTaskId: ticket.sbfTaskId,
      track: ticket.track,
      wbsLevel7: ticket.wbsLevel7,
    });
  }

  styleHeaderRow(sheet);
}

function addWarningsSheet(
  workbook: ExcelJS.Workbook,
  warnings: DataQualityWarning[],
  tickets: ParsedTicket[]
): void {
  const sheet = workbook.addWorksheet('제외-오류 데이터');

  sheet.columns = [
    { header: 'Ticket ID', key: 'ticketId', width: 12 },
    { header: '행 번호', key: 'rowNumber', width: 10 },
    { header: '경고 유형', key: 'type', width: 18 },
    { header: '메시지', key: 'message', width: 50 },
    { header: '관련 필드', key: 'field', width: 14 },
  ];

  for (const warning of warnings) {
    sheet.addRow({
      ticketId: warning.ticketId,
      rowNumber: warning.rowNumber,
      type: translateWarningType(warning.type),
      message: warning.message,
      field: warning.field ?? '',
    });
  }

  // 제외된 Ticket (taskType === null) 추가
  const excludedTickets = tickets.filter((t) => t.taskType === null);
  for (const ticket of excludedTickets) {
    sheet.addRow({
      ticketId: ticket.id,
      rowNumber: ticket.originalRowNumber,
      type: '분류 불가',
      message: `요약: ${ticket.summary.substring(0, 60)}${ticket.summary.length > 60 ? '...' : ''}`,
      field: '요약',
    });
  }

  styleHeaderRow(sheet);
}

function translateWarningType(type: DataQualityWarning['type']): string {
  const map: Record<DataQualityWarning['type'], string> = {
    missing_date: '날짜 누락',
    invalid_date_range: '날짜 범위 오류',
    missing_assignee: '담당자 미기입',
    missing_track: 'Track 미기입',
    unclassified_row: '분류 불가',
    completion_no_assignee: '점검일有+담당자無',
    duplicate_suspect: '중복 의심',
  };
  return map[type] ?? type;
}
