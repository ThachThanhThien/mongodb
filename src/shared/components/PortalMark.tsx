/**
 * The Learning Portal's mark: the same four-colour 2x2 mosaic as the portal
 * header, so the link back to the portal is recognisably the portal's. The
 * colours are the portal's and stay the same in light and dark mode.
 */
export function PortalMark({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false" className={className}>
      <rect x="0" y="0" width="7" height="7" rx="1.75" fill="#e5484d" />
      <rect x="9" y="0" width="7" height="7" rx="1.75" fill="#f5a524" />
      <rect x="0" y="9" width="7" height="7" rx="1.75" fill="#3e63dd" />
      <rect x="9" y="9" width="7" height="7" rx="1.75" fill="#30a46c" />
    </svg>
  );
}

/** The Learning Portal landing page, where every course is listed. */
export const PORTAL_URL = 'https://learn-with-will.github.io/';
