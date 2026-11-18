import type { AnchorHTMLAttributes, MouseEvent } from 'react';

import { shouldHandleLinkClick } from '../publicRouting';

export function SiteLink({
  href,
  navigate,
  onClick,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; navigate: Navigate }) {
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    const anchor = event.currentTarget;
    if (
      !shouldHandleLinkClick(
        event,
        anchor.href,
        window.location.origin,
        anchor.target,
        anchor.hasAttribute('download'),
      )
    )
      return;
    event.preventDefault();
    const url = new URL(anchor.href);
    navigate(`${url.pathname}${url.search}${url.hash}`);
  };

  return <a {...props} href={href} onClick={handleClick} />;
}

export type Navigate = (
  path: string,
  options?: { replace?: boolean; state?: Record<string, unknown> },
) => void;
