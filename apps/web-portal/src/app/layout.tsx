/*
 * Purpose: Defines the minimal web portal document shell.
 * Why it exists: Allows the frontend service to build and run with a health surface before product UI exists.
 * Architecture fit: Anchors the approved user-facing Next.js application boundary.
 */
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { PRODUCT_BRAND } from './components/brand-constants';
import { FirstLoadSplash } from './components/first-load-splash';
import { LanguageProvider } from './i18n/context';
import './globals.css';

export const metadata: Metadata = {
  title: `${PRODUCT_BRAND.name} | ${PRODUCT_BRAND.tagline}`,
  description: PRODUCT_BRAND.description,
  manifest: '/manifest.json',
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/favicon.ico' },
      { url: '/brand/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/brand/logo-mark.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [
      { url: '/brand/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <head>
        <link rel="manifest" href="/manifest.json" />
        <meta name="theme-color" content="#173D32" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Poppins:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <FirstLoadSplash />
        <div
          id="google_translate_element"
          style={{
            position: 'absolute',
            left: '-9999px',
            top: '-9999px',
            width: '1px',
            height: '1px',
            overflow: 'hidden',
            opacity: 0,
            pointerEvents: 'none',
          }}
        />
        <LanguageProvider>{children}</LanguageProvider>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              window.googleTranslateElementInit = function() {
                if (window.google && window.google.translate) {
                  new window.google.translate.TranslateElement({
                    pageLanguage: 'en',
                    includedLanguages: 'en,hi,te,mr',
                    autoDisplay: false
                  }, 'google_translate_element');
                }
              };
              (function() {
                function purgeGoogleBanner() {
                  var nodes = document.querySelectorAll('iframe.goog-te-banner-frame, .goog-te-banner-frame, body > .skiptranslate, body > div.skiptranslate, #goog-gt-tt, .goog-te-balloon-frame');
                  for (var i = 0; i < nodes.length; i++) {
                    nodes[i].remove();
                  }
                  if (document.body && document.body.style.top && document.body.style.top !== '0px') {
                    document.body.style.top = '0px';
                  }
                }
                if (typeof window !== 'undefined') {
                  var observer = new MutationObserver(purgeGoogleBanner);
                  window.addEventListener('DOMContentLoaded', function() {
                    purgeGoogleBanner();
                    if (document.body) {
                      observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] });
                    }
                  });
                  setInterval(purgeGoogleBanner, 250);
                }
              })();
              if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
                window.addEventListener('load', function() {
                  navigator.serviceWorker.register('/sw.js').catch(function(err) {
                    console.warn('SW registration skipped:', err);
                  });
                });
              }
            `,
          }}
        />
        <script
          src="//translate.google.com/translate_a/element.js?cb=googleTranslateElementInit"
          async
        />
      </body>
    </html>
  );
}

