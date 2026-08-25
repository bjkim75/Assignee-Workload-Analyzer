import { useState, useCallback } from 'react';
import { useAnalysisContext } from '../../context/AnalysisContext';
import { useFilterContext } from '../../context/FilterContext';
import { exportToExcel, type ExcelExportData } from '../../export/excelExporter';
import { exportToCSV } from '../../export/csvExporter';
import { computeKPI } from '../../core/aggregator';

export function ExportButton() {
  const { analysisResult } = useAnalysisContext();
  const { filteredTickets, filteredAllocations, filteredCompletions } = useFilterContext();
  const [isExporting, setIsExporting] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);

  const handleExcelExport = useCallback(async () => {
    if (!analysisResult) return;

    setIsExporting(true);
    setShowDropdown(false);

    try {
      const kpiSummary = computeKPI(filteredTickets, analysisResult.metadata);
      const exportData: ExcelExportData = {
        tickets: filteredTickets,
        allocations: filteredAllocations,
        completions: filteredCompletions,
        warnings: analysisResult.warnings,
        kpiSummary,
        metadata: analysisResult.metadata,
      };

      await exportToExcel(exportData);
    } catch (error) {
      console.error('Excel export failed:', error);
    } finally {
      setIsExporting(false);
    }
  }, [analysisResult, filteredTickets, filteredAllocations, filteredCompletions]);

  const handleCSVExport = useCallback(() => {
    setShowDropdown(false);

    try {
      exportToCSV(filteredTickets);
    } catch (error) {
      console.error('CSV export failed:', error);
    }
  }, [filteredTickets]);

  if (!analysisResult) return null;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setShowDropdown(!showDropdown)}
        disabled={isExporting}
        className="inline-flex items-center gap-1.5 rounded-md bg-green-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-green-700 disabled:opacity-50 transition-colors"
      >
        {isExporting ? (
          <>
            <svg className="h-3.5 w-3.5 animate-spin" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            내보내는 중...
          </>
        ) : (
          <>
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            내보내기
          </>
        )}
      </button>

      {showDropdown && (
        <>
          {/* 배경 클릭 시 드롭다운 닫기 */}
          <div
            className="fixed inset-0 z-10"
            onClick={() => setShowDropdown(false)}
          />
          <div className="absolute right-0 z-20 mt-1 w-48 rounded-md bg-white shadow-lg ring-1 ring-black/5">
            <div className="py-1">
              <button
                type="button"
                onClick={handleExcelExport}
                className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100"
              >
                <svg className="h-4 w-4 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                Excel (다중 시트)
              </button>
              <button
                type="button"
                onClick={handleCSVExport}
                className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100"
              >
                <svg className="h-4 w-4 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                </svg>
                CSV (상세 데이터)
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
