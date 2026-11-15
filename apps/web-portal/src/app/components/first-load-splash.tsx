'use client';

// Purpose: High-fidelity cinematic first-load opening animation splash screen.
// Why it exists: Welcomes users on their first visit with a 100% exact, pin-sharp, 4K Retina brand reveal of the GramDrishti
// eye emblem, 5 radiant crown rays, agricultural seedling, AI constellation, and brand signature from the official design board.
// Architecture fit: Mounted in page layout, non-blocking, gated by sessionStorage.

import React, { useEffect, useState } from 'react';

export function FirstLoadSplash({
  force = false,
  onComplete,
}: {
  force?: boolean;
  onComplete?: () => void;
}) {
  const [visible, setVisible] = useState(false);
  const [fadingOut, setFadingOut] = useState(false);

  useEffect(() => {
    // Check if already viewed in this browser session
    const hasSeen = sessionStorage.getItem('gramdristi_splash_viewed') || sessionStorage.getItem('gramdrishti_splash_viewed');
    const urlParams = new URLSearchParams(window.location.search);
    const forceParam = urlParams.get('splash') === '1' || force;

    const isLanding = window.location.pathname === '/' || window.location.pathname === '';
    if ((!hasSeen && isLanding) || forceParam) {
      setVisible(true);

      // Total animation sequence duration before graceful fade-out
      const fadeTimer = setTimeout(() => {
        setFadingOut(true);
      }, 2600);

      const finishTimer = setTimeout(() => {
        setVisible(false);
        sessionStorage.setItem('gramdristi_splash_viewed', 'true');
        onComplete?.();
      }, 3100);

      return () => {
        clearTimeout(fadeTimer);
        clearTimeout(finishTimer);
      };
    }
  }, [force, onComplete]);

  const handleSkip = () => {
    setFadingOut(true);
    setTimeout(() => {
      setVisible(false);
      sessionStorage.setItem('gramdristi_splash_viewed', 'true');
      onComplete?.();
    }, 250);
  };

  if (!visible) return null;

  return (
    <div
      onClick={handleSkip}
      role="dialog"
      aria-label="GramDristi Opening Animation"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 99999,
        background: 'radial-gradient(circle at 50% 45%, #184236 0%, #0F2A22 55%, #081713 100%)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        opacity: fadingOut ? 0 : 1,
        transform: fadingOut ? 'scale(1.02)' : 'scale(1)',
        transition: 'opacity 0.45s cubic-bezier(0.16, 1, 0.3, 1), transform 0.45s cubic-bezier(0.16, 1, 0.3, 1)',
        cursor: 'pointer',
        overflow: 'hidden',
        userSelect: 'none',
      }}
    >
      <style>{`
        @keyframes eyeApertureOpen {
          0% {
            clip-path: polygon(0% 48%, 100% 48%, 100% 52%, 0% 52%);
            transform: scale(0.94);
            opacity: 0;
          }
          15% {
            opacity: 1;
          }
          70% {
            clip-path: polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%);
            transform: scale(1.015);
            opacity: 1;
          }
          100% {
            clip-path: polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%);
            transform: scale(1);
            opacity: 1;
          }
        }

        @keyframes horizonLaserBeam {
          0% {
            width: 0px;
            opacity: 0;
          }
          25% {
            width: 260px;
            opacity: 1;
          }
          70% {
            width: 440px;
            opacity: 0.6;
          }
          100% {
            width: 460px;
            opacity: 0;
          }
        }

        @keyframes ambientHaloPulse {
          0% {
            opacity: 0;
            transform: scale(0.8);
          }
          50% {
            opacity: 0.45;
            transform: scale(1.06);
          }
          100% {
            opacity: 0.3;
            transform: scale(1);
          }
        }

        @keyframes wordmarkSlideUp {
          0% {
            opacity: 0;
            transform: translateY(16px) scale(0.97);
          }
          100% {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
      `}</style>

      {/* Ambient Radial Golden Backlight (Behind Emblem, Never Blurring the Foreground) */}
      <div
        style={{
          position: 'absolute',
          width: 460,
          height: 460,
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(183, 161, 106, 0.22) 0%, rgba(24, 66, 54, 0.08) 55%, transparent 72%)',
          animation: 'ambientHaloPulse 2.8s ease-out forwards',
          pointerEvents: 'none',
        }}
      />

      {/* Center Golden Horizon Ray */}
      <div
        style={{
          position: 'absolute',
          height: 2,
          background: 'linear-gradient(90deg, transparent 0%, #B7A16A 25%, #FFFFFF 50%, #B7A16A 75%, transparent 100%)',
          boxShadow: '0 0 10px #B7A16A, 0 0 16px #FFFFFF',
          animation: 'horizonLaserBeam 1.0s cubic-bezier(0.16, 1, 0.3, 1) 0.1s both',
          pointerEvents: 'none',
        }}
      />

      {/* Core Brand Lockup Container (Pin-Sharp, Zero Blurring Filters) */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          maxWidth: '92vw',
          position: 'relative',
        }}
      >
        {/* 4K Retina Eye Emblem with Silky Aperture Open */}
        <div
          style={{
            width: 380,
            maxWidth: '85vw',
            animation: 'eyeApertureOpen 1.15s cubic-bezier(0.16, 1, 0.3, 1) 0.22s both',
            position: 'relative',
          }}
        >
          <img
            src="/brand/authentic_emblem_dark_4x.png"
            alt="GramDristi Eye Emblem"
            style={{
              width: '100%',
              height: 'auto',
              display: 'block',
              objectFit: 'contain',
              imageRendering: '-webkit-optimize-contrast',
            }}
          />
        </div>

        {/* 4K Retina Wordmark ("GRAMDRISTI — Insight Beyond the Obvious. —") */}
        <div
          style={{
            width: 440,
            maxWidth: '88vw',
            marginTop: 20,
            animation: 'wordmarkSlideUp 0.75s cubic-bezier(0.16, 1, 0.3, 1) 0.75s both',
          }}
        >
          <img
            src="/brand/authentic_text_dark_4x.png"
            alt="GramDristi Wordmark"
            style={{
              width: '100%',
              height: 'auto',
              display: 'block',
              objectFit: 'contain',
              imageRendering: '-webkit-optimize-contrast',
            }}
          />
        </div>
      </div>

      {/* Skip Hint */}
      <div
        style={{
          position: 'absolute',
          bottom: 28,
          fontSize: 11,
          letterSpacing: 2,
          color: 'rgba(232, 229, 217, 0.38)',
          textTransform: 'uppercase',
          fontFamily: "'Manrope', 'Poppins', -apple-system, sans-serif",
        }}
      >
        Click anywhere to continue
      </div>
    </div>
  );
}
