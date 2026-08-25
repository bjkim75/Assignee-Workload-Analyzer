import { KPICard } from '../common/KPICard';
import { useAggregation } from '../../hooks/useAggregation';

export default function SummaryView() {
  const { kpi, isReady } = useAggregation();

  if (!isReady || !kpi) {
    return (
      <div className="rounded-lg border border-gray-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-gray-900">요약</h2>
        <p className="mt-2 text-sm text-gray-500">
          파일을 업로드하면 분석 결과가 표시됩니다.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h2 className="text-lg font-semibold text-gray-900">요약</h2>

      {/* 전체 현황 */}
      <section>
        <h3 className="mb-3 text-sm font-medium text-gray-600">전체 현황</h3>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          <KPICard
            label="전체 로드 행수"
            value={kpi.totalLoadedRows}
            subtitle="원본 파일 행수"
          />
          <KPICard
            label="진척집계대상 Y"
            value={kpi.targetYRows}
            subtitle="분석 후보"
          />
          <KPICard
            label="분석 대상 Ticket"
            value={kpi.analyzedTickets}
            subtitle="분류 성공"
          />
        </div>
      </section>

      {/* 업무 유형별 현황 */}
      <section>
        <h3 className="mb-3 text-sm font-medium text-gray-600">업무 유형별 현황</h3>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          <KPICard
            label="상위기획"
            value={kpi.upperPlanCount}
            subtitle=""
          />
          <KPICard
            label="상세설계"
            value={kpi.detailDesignCount}
            subtitle={`= 업무 Flow(${kpi.workflowCount}) + SB 작업(${kpi.sbWorkCount}) + 기타(${kpi.otherDetailCount})`}
          />
          <KPICard
            label="업무 Flow"
            value={kpi.workflowCount}
            subtitle="상세설계 세부"
          />
          <KPICard
            label="SB 작업"
            value={kpi.sbWorkCount}
            subtitle="상세설계 세부"
          />
        </div>
      </section>
    </div>
  );
}

