import { PortalMark, PORTAL_URL } from './PortalMark';
import { MongoDBLogo } from './MongoDBLogo';

export function Footer() {
  return (
    <footer className="mt-16 border-t border-ink-200 dark:border-ink-800">
      <div className="mx-auto flex max-w-7xl flex-col items-center gap-3 px-4 py-10 text-center sm:px-6">
        <MongoDBLogo className="h-8 w-8 text-brand-500" />
        <p className="font-bold text-ink-800 dark:text-ink-100">
          Mongo<span className="gradient-text">DB</span>
        </p>
        <p className="prose-muted max-w-md text-sm">
          A frontend-only, file-driven course. Drop in a Markdown file and a manifest entry to add a
          lesson — no backend required.
        </p>
        <a
          href={PORTAL_URL}
          className="focusable group/portal flex items-center gap-1.5 rounded text-sm text-ink-500 transition hover:text-ink-900 dark:text-ink-400 dark:hover:text-white"
        >
          Part of
          <PortalMark className="h-3.5 w-3.5 transition duration-300 group-hover/portal:-rotate-12" />
          <span className="font-semibold text-ink-700 group-hover/portal:text-ink-900 dark:text-ink-200 dark:group-hover/portal:text-white">
            Learning Portal
          </span>
        </a>
        <div className="gradient-rule mt-2 max-w-24 opacity-60" />
      </div>
    </footer>
  );
}
