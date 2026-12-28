import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { PWAInstallButton } from './PWAInstallButton';

export type RouteId = 'home' | 'compare' | 'how-it-works';

interface HeaderProps {
  currentRoute: RouteId;
  onNavigate: (route: RouteId) => void;
  isOnline: boolean;
}

const NAV_ITEMS: Array<{ id: RouteId; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'compare', label: 'Compare' },
  { id: 'how-it-works', label: 'How it works' },
];

export function Header({ currentRoute, onNavigate, isOnline }: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNav = (route: RouteId) => {
    setMobileMenuOpen(false);
    onNavigate(route);
  };

  return (
    <header className="no-print sticky top-0 z-40 w-full max-w-full border-b border-rule bg-ivory/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 w-full max-w-6xl min-w-0 items-center justify-between gap-3 px-4 sm:px-6 md:gap-4 lg:gap-8 lg:px-8">
        {/* Zone 1: Original brand emblem + crisp serif wordmark */}
        <a
          href="#home"
          onClick={(e) => {
            e.preventDefault();
            handleNav('home');
          }}
          className="inline-flex min-w-0 items-center gap-2.5 text-lg font-semibold tracking-tight text-ink whitespace-nowrap shrink-0"
          style={{ fontFamily: 'var(--font-serif)' }}
        >
          <BrandMark className="h-7 w-7 shrink-0" />
          <span>NoticeDiff</span>
        </a>

        {/* Zone 2: Primary navigation links (desktop & tablet >= 768px) */}
        <nav aria-label="Main navigation" className="hidden md:flex items-center gap-5 lg:gap-7">
          {NAV_ITEMS.map((item) => {
            const active = currentRoute === item.id;
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  handleNav(item.id);
                }}
                aria-current={active ? 'page' : undefined}
                className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'text-ink underline decoration-indigo-accent decoration-2 underline-offset-[10px]'
                    : 'text-ink-muted hover:text-ink hover:underline hover:decoration-rule-strong hover:underline-offset-[10px]'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: Install + primary action (desktop) / compact app bar (mobile) */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden lg:flex">
            <PWAInstallButton variant="header" />
          </div>

          <button
            type="button"
            onClick={() => handleNav('compare')}
            className="hidden md:inline-flex min-h-[38px] items-center justify-center rounded-md bg-ink px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-indigo-accent lg:px-4 lg:text-sm whitespace-nowrap shrink-0 cursor-pointer"
          >
            Compare notices
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex md:hidden min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-rule-strong bg-paper text-ink transition-colors hover:bg-stone-warm cursor-pointer"
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Offline status notice (only rendered when browser genuinely reports offline) */}
      {!isOnline && (
        <div
          role="status"
          className="border-t border-ochre-border bg-ochre-tint px-4 py-2 text-center text-xs font-medium text-ochre"
        >
          Offline mode — pasted text comparison works locally from the cached app shell.
        </div>
      )}

      {/* Mobile navigation drawer */}
      {mobileMenuOpen && (
        <nav
          id="mobile-nav-drawer"
          aria-label="Mobile navigation"
          className="nd-reveal md:hidden border-t border-rule bg-paper px-4 py-3.5 shadow-sm"
        >
          <div className="flex flex-col gap-1.5">
            {NAV_ITEMS.map((item) => {
              const active = currentRoute === item.id;
              return (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    handleNav(item.id);
                  }}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-[44px] items-center rounded-md px-3 text-base font-medium transition-colors ${
                    active
                      ? 'bg-indigo-tint text-indigo-accent'
                      : 'text-ink hover:bg-stone-warm'
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
            <div className="my-1 border-t border-rule" />
            <PWAInstallButton
              variant="mobile-menu"
              onActionComplete={() => setMobileMenuOpen(false)}
            />
            <button
              type="button"
              onClick={() => handleNav('compare')}
              className="mt-1 flex min-h-[44px] w-full items-center justify-center rounded-md bg-ink px-4 text-sm font-medium text-white hover:bg-indigo-accent transition-colors cursor-pointer"
            >
              Compare notices
            </button>
          </div>
        </nav>
      )}
    </header>
  );
}
