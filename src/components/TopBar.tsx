import { AppSection } from '../types';

interface Props {
  activeSection: AppSection;
  onNavigate: (section: AppSection) => void;
  onOpenSettings: () => void;
}

const PRIMARY_NAV: Array<{ id: AppSection; label: string }> = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'pronunciation', label: 'Pronunciation' },
  { id: 'grammar', label: 'Grammar' },
  { id: 'conversation', label: 'Conversation' },
  { id: 'course', label: 'My Course' },
];

export function TopBar({ activeSection, onNavigate, onOpenSettings }: Props) {
  return (
    <header className="sticky top-0 z-30 bg-[#F5F4EF]/95 backdrop-blur-sm border-b border-[#17243A]/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          onClick={() => onNavigate('dashboard')}
          className="font-display text-xl font-semibold tracking-tight text-[#17243A] whitespace-nowrap shrink-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#17243A] rounded"
        >
          DeutschQuest
        </button>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
          {PRIMARY_NAV.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onNavigate(item.id)}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                  active
                    ? 'text-[#17243A] border-[#D94B45] font-semibold'
                    : 'text-[#435066] border-transparent hover:text-[#17243A]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="shrink-0">
          <button
            onClick={onOpenSettings}
            className="px-4 py-2 text-xs font-medium text-white bg-[#17243A] rounded-lg hover:bg-[#17243A]/90 transition-colors whitespace-nowrap shrink-0"
          >
            Study Profile
          </button>
        </div>
      </div>
    </header>
  );
}
