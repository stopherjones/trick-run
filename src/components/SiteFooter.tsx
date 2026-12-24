import { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

const FOOTER_KEY = 'call-five:footer:v1';

export function SiteFooter() {
  const [open, setOpen] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(FOOTER_KEY) !== 'collapsed';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(FOOTER_KEY, open ? 'open' : 'collapsed');
    } catch {
      // Storage unavailable: the footer just resets to open next time.
    }
  }, [open]);

  return (
    <footer className="max-w-3xl mx-auto px-4 pb-3 pt-1 text-center text-xs text-[#c7b8a6] leading-relaxed shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={open ? 'Hide footer' : 'Show footer'}
        className="mx-auto mb-0.5 flex items-center justify-center w-7 h-7 rounded-full hover:bg-[#f5f1e8]/10 text-[#c7b8a6] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        {open ? (
          <ChevronDown className="w-4 h-4" />
        ) : (
          <ChevronUp className="w-4 h-4" />
        )}
      </button>

      {open && (
        <p>
          <a
            href="rules.html"
            className="underline underline-offset-2 hover:text-[#f5f1e8] transition-colors"
          >
            Rules
          </a>
          {' · '}
          <a
            href="privacy.html"
            className="underline underline-offset-2 hover:text-[#f5f1e8] transition-colors"
          >
            Privacy
          </a>
        </p>
      )}
    </footer>
  );
}
