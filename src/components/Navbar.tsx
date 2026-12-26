interface NavbarProps {
  currentView: 'home' | 'chat' | 'admin';
  onNavigate: (view: 'home' | 'admin') => void;
  onStartChatting: () => void;
  onScrollTo: (sectionId: string) => void;
}

export function Navbar({
  currentView,
  onNavigate,
  onStartChatting,
  onScrollTo,
}: NavbarProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/70 bg-[#070B16]/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-5 sm:px-6">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="cursor-pointer whitespace-nowrap shrink-0 font-display text-lg font-bold tracking-tight text-white transition-opacity hover:opacity-85"
        >
          StrangerConnect
        </button>

        {/* Zone 2: 4 clean single-line text nav links */}
        <nav className="hidden items-center gap-7 text-sm font-medium text-slate-300 md:flex">
          <button
            type="button"
            onClick={() => onScrollTo('modes')}
            className="cursor-pointer whitespace-nowrap shrink-0 transition-colors hover:text-white hover:underline hover:underline-offset-8"
          >
            Chat Modes
          </button>
          <button
            type="button"
            onClick={() => onScrollTo('how-it-works')}
            className="cursor-pointer whitespace-nowrap shrink-0 transition-colors hover:text-white hover:underline hover:underline-offset-8"
          >
            How It Works
          </button>
          <button
            type="button"
            onClick={() => onScrollTo('safety')}
            className="cursor-pointer whitespace-nowrap shrink-0 transition-colors hover:text-white hover:underline hover:underline-offset-8"
          >
            Safety
          </button>
          <button
            type="button"
            onClick={() => onNavigate('admin')}
            className={`cursor-pointer whitespace-nowrap shrink-0 transition-colors hover:text-white hover:underline hover:underline-offset-8 ${
              currentView === 'admin' ? 'text-violet-300 underline underline-offset-8' : ''
            }`}
          >
            Admin
          </button>
        </nav>

        {/* Zone 3: 1 primary CTA */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onStartChatting}
            className="cursor-pointer whitespace-nowrap shrink-0 rounded-lg bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-2 text-sm font-semibold text-white transition-all duration-150 hover:from-violet-500 hover:to-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400"
          >
            Start Chatting
          </button>
        </div>
      </div>
    </header>
  );
}
