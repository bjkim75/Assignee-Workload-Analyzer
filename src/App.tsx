import { useState, useCallback, lazy, Suspense } from 'react';
import { AnalysisProvider, useAnalysisContext } from './context/AnalysisContext';
import { FilterProvider } from './context/FilterContext';
import { SbfAnalysisProvider } from './context/SbfAnalysisContext';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { FileUploader } from './components/upload/FileUploader';
import { TabNavigation } from './components/layout/TabNavigation';
import { FilterPanel } from './components/layout/FilterPanel';
import { LoadingSpinner } from './components/common/LoadingSpinner';
import { ExportButton } from './components/common/ExportButton';
import { useAnalysis } from './hooks/useAnalysis';

// Lazy-loaded view components (placeholder implementations for now)
const SummaryView = lazy(() => import('./components/views/SummaryView'));
const WBSAssigneeView = lazy(() => import('./components/views/WBSAssigneeView'));
const SKTBAssigneeView = lazy(() => import('./components/views/SKTBAssigneeView'));
const TrackView = lazy(() => import('./components/views/TrackView'));
const SBFTaskIdView = lazy(() => import('./components/views/SBFTaskIdView'));
const MilestoneTimelineView = lazy(() => import('./components/views/MilestoneTimelineView'));
const DomainKanbanView = lazy(() => import('./components/views/DomainKanbanView'));

function AppContent() {
  const { analysisResult, error: contextError, fileName, reset } = useAnalysisContext();
  const { processFile, isLoading, progress } = useAnalysis();
  const [activeTab, setActiveTab] = useState('summary');
  const [showFilter, setShowFilter] = useState(true);

  const handleFileSelect = useCallback(
    (file: File) => {
      processFile(file);
    },
    [processFile]
  );

  const handleReset = useCallback(() => {
    reset();
  }, [reset]);

  // 데이터 로드 전: 파일 업로더 표시
  if (!analysisResult && !isLoading && !contextError) {
    return (
      <div className="min-h-screen bg-gray-50">
        <header className="border-b border-gray-200 bg-white px-6 py-4">
          <h1 className="text-xl font-bold text-gray-900">
            Assignee Workload Analyzer
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            WBS Excel 파일을 업로드하여 담당자별 업무 배분 현황을 분석합니다.
          </p>
        </header>
        <main className="flex items-center justify-center px-4 py-16">
          <FileUploader
            onFileSelect={handleFileSelect}
            isLoading={isLoading}
            progress={progress}
            error={contextError}
            onReset={handleReset}
          />
        </main>
      </div>
    );
  }

  // 로딩 중 또는 에러 상태에서 파일 업로더 표시
  if (!analysisResult) {
    return (
      <div className="min-h-screen bg-gray-50">
        <header className="border-b border-gray-200 bg-white px-6 py-4">
          <h1 className="text-xl font-bold text-gray-900">
            Assignee Workload Analyzer
          </h1>
        </header>
        <main className="flex items-center justify-center px-4 py-16">
          <FileUploader
            onFileSelect={handleFileSelect}
            isLoading={isLoading}
            progress={progress}
            error={contextError}
            onReset={handleReset}
          />
        </main>
      </div>
    );
  }

  // 데이터 로드 후: 탭 네비게이션 + 뷰 표시
  return (
    <div className="min-h-screen bg-gray-50">
      {/* 헤더 바 */}
      <header className="border-b border-gray-200 bg-white px-6 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <h1 className="text-lg font-bold text-gray-900">
              Assignee Workload Analyzer
            </h1>
            {fileName && (
              <span className="rounded-md bg-gray-100 px-2 py-1 text-xs text-gray-600">
                📄 {fileName}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <ExportButton />
            <button
              type="button"
              onClick={() => setShowFilter(!showFilter)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                showFilter
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-gray-600 hover:bg-gray-100'
              }`}
            >
              필터 {showFilter ? '숨기기' : '보기'}
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="rounded-md px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-100 transition-colors"
            >
              다른 파일 분석
            </button>
          </div>
        </div>
      </header>

      {/* 탭 네비게이션 */}
      <div className="bg-white px-6">
        <TabNavigation activeTab={activeTab} onTabChange={setActiveTab} />
      </div>

      {/* 필터 패널 (milestone-timeline은 자체 필터를 사용하므로 전역 필터 숨김) */}
      {showFilter && activeTab !== 'milestone-timeline' && (
        <div className="px-6 pt-4">
          <FilterPanel activeTab={activeTab} />
        </div>
      )}

      {/* 뷰 컨텐츠 */}
      <main className="px-6 py-4">
        <Suspense fallback={<LoadingSpinner message="뷰를 불러오는 중..." />}>
          {activeTab === 'summary' && <SummaryView />}
          {activeTab === 'sbf-task-id' && <SBFTaskIdView />}
          {activeTab === 'milestone-timeline' && <MilestoneTimelineView />}
          {activeTab === 'domain-kanban' && <DomainKanbanView />}
          {activeTab === 'wbs-assignee' && <WBSAssigneeView />}
          {activeTab === 'sktb-assignee' && <SKTBAssigneeView />}
          {activeTab === 'track' && <TrackView />}
        </Suspense>
      </main>
    </div>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <AnalysisProvider>
        <FilterProvider>
          <SbfAnalysisProvider>
            <AppContent />
          </SbfAnalysisProvider>
        </FilterProvider>
      </AnalysisProvider>
    </ErrorBoundary>
  );
}

export default App;




