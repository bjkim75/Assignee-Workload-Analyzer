interface Tab {
  id: string;
  label: string;
}

const TABS: Tab[] = [
  { id: 'summary', label: '요약' },
  { id: 'sbf-task-id', label: 'SBF 업무 ID 분석' },
  { id: 'milestone-timeline', label: 'Milestone Timeline' },
  { id: 'domain-kanban', label: '도메인 칸반보드' },
  { id: 'track', label: 'Track 분석' },
  { id: 'wbs-assignee', label: 'WBS 담당자' },
  { id: 'sktb-assignee', label: 'SKT/B 담당자' },
];

interface TabNavigationProps {
  activeTab: string;
  onTabChange: (tabId: string) => void;
}

export function TabNavigation({ activeTab, onTabChange }: TabNavigationProps) {
  return (
    <nav className="border-b border-gray-200" aria-label="분석 뷰 탭">
      <div className="flex overflow-x-auto scrollbar-hide -mb-px">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => onTabChange(tab.id)}
            className={`whitespace-nowrap px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
              activeTab === tab.id
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
            aria-current={activeTab === tab.id ? 'page' : undefined}
          >
            {tab.label}
          </button>
        ))}
      </div>
    </nav>
  );
}

export { TABS };
export type { Tab };



