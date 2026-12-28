import { BrandMark } from './BrandMark';
import type { RouteId } from './Header';

interface FooterProps {
  onNavigate: (route: RouteId) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  return (
    <footer className="no-print mt-auto w-full min-w-0 border-t border-rule bg-stone-warm/65">
      <div className="mx-auto flex w-full max-w-6xl min-w-0 flex-col gap-5 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="flex items-start gap-3 min-w-0">
          <BrandMark className="mt-0.5 h-7 w-7 shrink-0" />
          <div className="min-w-0 space-y-1 text-sm text-ink-muted">
            <p className="font-medium text-ink">
              NoticeDiff · Made by Tamanash Chakraborty
            </p>
            <p className="text-xs leading-relaxed text-ink-soft">
              Every comparison runs locally in your browser — no backend, accounts, external assets, or uploaded files.
            </p>
          </div>
        </div>

        <nav aria-label="Footer links" className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-ink-muted shrink-0">
          <a
            href="#home"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('home');
            }}
            className="hover:text-ink transition-colors whitespace-nowrap"
          >
            Home
          </a>
          <a
            href="#compare"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('compare');
            }}
            className="hover:text-ink transition-colors whitespace-nowrap"
          >
            Compare
          </a>
          <a
            href="#how-it-works"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('how-it-works');
            }}
            className="hover:text-ink transition-colors whitespace-nowrap"
          >
            How it works
          </a>
        </nav>
      </div>
    </footer>
  );
}
