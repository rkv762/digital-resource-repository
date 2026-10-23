'use client';

import { useEffect, useRef, useState } from 'react';

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: { sitekey: string; callback: (token: string) => void },
      ) => string;
    };
  }
}

const TURNSTILE_SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js';

interface TurnstileWidgetProps {
  onVerify: (token: string) => void;
}

/**
 * FR-1.2: renders Cloudflare Turnstile's CAPTCHA widget when
 * NEXT_PUBLIC_CAPTCHA_SITE_KEY is configured (production); renders nothing
 * — and onVerify is simply never called — when it isn't, matching
 * lib/captcha.ts's server-side dev no-op (CAPTCHA_SECRET_KEY unset) so
 * local dev needs no CAPTCHA setup at all.
 */
export function TurnstileWidget({ onVerify }: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scriptLoaded, setScriptLoaded] = useState(false);
  const siteKey = process.env.NEXT_PUBLIC_CAPTCHA_SITE_KEY;

  useEffect(() => {
    if (!siteKey) return;
    if (window.turnstile) {
      setScriptLoaded(true);
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${TURNSTILE_SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', () => setScriptLoaded(true));
      return;
    }
    const script = document.createElement('script');
    script.src = TURNSTILE_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.addEventListener('load', () => setScriptLoaded(true));
    document.head.appendChild(script);
  }, [siteKey]);

  useEffect(() => {
    if (!siteKey || !scriptLoaded || !containerRef.current || !window.turnstile) return;
    window.turnstile.render(containerRef.current, { sitekey: siteKey, callback: onVerify });
  }, [siteKey, scriptLoaded, onVerify]);

  if (!siteKey) return null;

  return <div ref={containerRef} className="my-2" />;
}
