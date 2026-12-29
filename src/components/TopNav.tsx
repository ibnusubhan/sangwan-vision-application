import type { AppView } from '../types';

interface TopNavProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
}

const NAV_ITEMS: { id: AppView; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'teaching', label: 'Teaching Master' },
  { id: 'camera', label: 'Camera App' },
  { id: 'history', label: 'Result History' },
];

export function TopNav({ currentView, onNavigate }: TopNavProps) {
  return (
    <header className="sticky top-0 z-30 bg-[#0b1d40] text-white border-b border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="text-base sm:text-lg font-bold tracking-tight text-white hover:text-sky-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 rounded"
        >
          Sangwan Vision
        </button>

        <nav
          aria-label="Primary navigation"
          className="flex items-center gap-1 sm:gap-6 overflow-x-auto no-scrollbar"
        >
          {NAV_ITEMS.map((item) => {
            const active = currentView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative px-2.5 sm:px-1 py-2 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 rounded ${
                  active ? 'text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-2 sm:left-0 right-2 sm:right-0 bottom-0 h-0.5 bg-[#e6bd37] rounded-full"
                  />
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
