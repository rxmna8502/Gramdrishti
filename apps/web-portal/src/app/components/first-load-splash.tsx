'use client';

// Purpose: High-fidelity cinematic first-load animation splash screen.
// Why it exists: Welcomes users on their first visit with a branded, smooth SVG reveal of the GramDrishti eye emblem,
// agricultural seedling, neural connectivity constellation, and brand signature, matching the official brand identity board.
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
    const hasSeen = sessionStorage.getItem('gramdrishti_splash_viewed');
    const urlParams = new URLSearchParams(window.location.search);
    const forceParam = urlParams.get('splash') === '1' || force;

    if (!hasSeen || forceParam) {
      setVisible(true);

      // Total animation sequence duration before graceful fade-out
      const fadeTimer = setTimeout(() => {
        setFadingOut(true);
      }, 2500);

      const finishTimer = setTimeout(() => {
        setVisible(false);
        sessionStorage.setItem('gramdrishti_splash_viewed', 'true');
        onComplete?.();
      }, 3000);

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
      sessionStorage.setItem('gramdrishti_splash_viewed', 'true');
      onComplete?.();
    }, 300);
  };

  if (!visible) return null;

  return (
    <div
      onClick={handleSkip}
      role="dialog"
      aria-label="GramDrishti Opening Animation"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 99999,
        background: 'radial-gradient(circle at 50% 45%, #184236 0%, #112F26 50%, #0A1C17 100%)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        opacity: fadingOut ? 0 : 1,
        transform: fadingOut ? 'scale(1.02)' : 'scale(1)',
        transition: 'opacity 0.5s cubic-bezier(0.16, 1, 0.3, 1), transform 0.5s cubic-bezier(0.16, 1, 0.3, 1)',
        cursor: 'pointer',
        overflow: 'hidden',
        fontFamily: "'Manrope', 'Poppins', -apple-system, system-ui, sans-serif",
      }}
    >
      <style>{`
        @keyframes strokeDraw {
          0% { stroke-dashoffset: 1200; opacity: 0; }
          15% { opacity: 1; }
          100% { stroke-dashoffset: 0; opacity: 1; }
        }
        @keyframes eyelidFill {
          0%, 35% { fill-opacity: 0; }
          100% { fill-opacity: 1; }
        }
        @keyframes irisExpand {
          0% { transform: scale(0.7) rotate(-8deg); opacity: 0; }
          60% { transform: scale(1.02) rotate(1deg); opacity: 1; }
          100% { transform: scale(1) rotate(0deg); opacity: 1; }
        }
        @keyframes rayBurstCenter {
          0% { transform: scaleY(0); opacity: 0; }
          100% { transform: scaleY(1); opacity: 1; }
        }
        @keyframes seedlingSprout {
          0% { transform: scaleY(0); opacity: 0; }
          60% { transform: scaleY(1.1); opacity: 1; }
          100% { transform: scaleY(1); opacity: 1; }
        }
        @keyframes leafUnfurlLeft {
          0% { transform: scale(0) rotate(-20deg); opacity: 0; }
          70% { transform: scale(1.15) rotate(3deg); opacity: 1; }
          100% { transform: scale(1) rotate(0deg); opacity: 1; }
        }
        @keyframes leafUnfurlRight {
          0% { transform: scale(0) rotate(20deg); opacity: 0; }
          70% { transform: scale(1.15) rotate(-3deg); opacity: 1; }
          100% { transform: scale(1) rotate(0deg); opacity: 1; }
        }
        @keyframes nodeStarPop {
          0% { transform: scale(0); opacity: 0; }
          65% { transform: scale(1.4); opacity: 1; filter: drop-shadow(0 0 6px #ffffff); }
          100% { transform: scale(1); opacity: 1; filter: drop-shadow(0 0 2px rgba(255,255,255,0.8)); }
        }
        @keyframes wordmarkReveal {
          0% { opacity: 0; letter-spacing: 14px; transform: translateY(12px); }
          100% { opacity: 1; letter-spacing: 7px; transform: translateY(0); }
        }
        @keyframes taglineFade {
          0% { opacity: 0; transform: translateY(6px); }
          100% { opacity: 0.9; transform: translateY(0); }
        }
        @keyframes ruleSlideLeft {
          0% { transform: scaleX(0); transform-origin: right; opacity: 0; }
          100% { transform: scaleX(1); transform-origin: right; opacity: 0.8; }
        }
        @keyframes ruleSlideRight {
          0% { transform: scaleX(0); transform-origin: left; opacity: 0; }
          100% { transform: scaleX(1); transform-origin: left; opacity: 0.8; }
        }
        @keyframes subtleHaloPulse {
          0%, 100% { opacity: 0.35; transform: scale(0.96); }
          50% { opacity: 0.6; transform: scale(1.04); }
        }
      `}</style>

      {/* Ambient Radial Halo behind Emblem */}
      <div
        style={{
          position: 'absolute',
          width: 360,
          height: 360,
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(183, 161, 106, 0.22) 0%, rgba(23, 61, 50, 0) 70%)',
          animation: 'subtleHaloPulse 3s infinite ease-in-out',
          pointerEvents: 'none',
        }}
      />

      {/* SVG Canvas for High-Fidelity Animation */}
      <div style={{ width: 440, maxWidth: '92vw', position: 'relative' }}>
        <svg
          viewBox="0 0 430 250"
          width="100%"
          height="auto"
          style={{ overflow: 'visible' }}
        >
          <defs>
            <linearGradient id="splash-gold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#D9C694" />
              <stop offset="50%" stopColor="#B7A16A" />
              <stop offset="100%" stopColor="#8C7745" />
            </linearGradient>
            <clipPath id="splash-iris-clip">
              <circle cx="216.4" cy="142.9" r="78.5" />
            </clipPath>
          </defs>

          {/* 5 Crown Radiant Rays (Pills radiating outward) */}
          <g fill="url(#splash-gold)">
            <rect
              x="-3" y="-11" width="6" height="22" rx="3"
              transform="translate(138, 44) rotate(-42)"
              style={{
                animation: 'rayBurstCenter 0.5s cubic-bezier(0.16, 1, 0.3, 1) 0.55s both',
                transformOrigin: '138px 44px',
              }}
            />
            <rect
              x="-3.25" y="-13" width="6.5" height="26" rx="3.25"
              transform="translate(172, 26) rotate(-22)"
              style={{
                animation: 'rayBurstCenter 0.5s cubic-bezier(0.16, 1, 0.3, 1) 0.62s both',
                transformOrigin: '172px 26px',
              }}
            />
            <rect
              x="-3.5" y="-15" width="7" height="30" rx="3.5"
              transform="translate(216.4, 16)"
              style={{
                animation: 'rayBurstCenter 0.55s cubic-bezier(0.16, 1, 0.3, 1) 0.7s both',
                transformOrigin: '216.4px 31px',
              }}
            />
            <rect
              x="-3.25" y="-13" width="6.5" height="26" rx="3.25"
              transform="translate(260.8, 26) rotate(22)"
              style={{
                animation: 'rayBurstCenter 0.5s cubic-bezier(0.16, 1, 0.3, 1) 0.62s both',
                transformOrigin: '260.8px 26px',
              }}
            />
            <rect
              x="-3" y="-11" width="6" height="22" rx="3"
              transform="translate(294.8, 44) rotate(42)"
              style={{
                animation: 'rayBurstCenter 0.5s cubic-bezier(0.16, 1, 0.3, 1) 0.55s both',
                transformOrigin: '294.8px 44px',
              }}
            />
          </g>

          {/* Upper Eyelid Arch */}
          <path
            d="M 11,146 C 50,90 120,53 216.4,53 C 312.8,53 382.8,90 419,146 C 375,98 310,88 216.4,88 C 122.8,88 57.8,98 11,146 Z"
            fill="#FFFFFF"
            stroke="url(#splash-gold)"
            strokeWidth="2"
            strokeDasharray="900"
            style={{
              animation: 'strokeDraw 0.9s cubic-bezier(0.16, 1, 0.3, 1) 0.1s both, eyelidFill 0.9s cubic-bezier(0.16, 1, 0.3, 1) 0.1s both',
            }}
          />

          {/* Lower Eyelid Arch */}
          <path
            d="M 11,146 C 55,200 125,233 216.4,233 C 307.8,233 377.8,200 419,146 C 375,188 310,198 216.4,198 C 122.8,198 57.8,188 11,146 Z"
            fill="#FFFFFF"
            stroke="url(#splash-gold)"
            strokeWidth="2"
            strokeDasharray="900"
            style={{
              animation: 'strokeDraw 0.9s cubic-bezier(0.16, 1, 0.3, 1) 0.2s both, eyelidFill 0.9s cubic-bezier(0.16, 1, 0.3, 1) 0.2s both',
            }}
          />

          {/* Iris Medallion Outer Gold Ring */}
          <circle
            cx="216.4"
            cy="142.9"
            r="82.5"
            fill="#0D2720"
            stroke="url(#splash-gold)"
            strokeWidth="7.5"
            style={{
              animation: 'irisExpand 0.8s cubic-bezier(0.16, 1, 0.3, 1) 0.35s both',
              transformOrigin: '216.4px 142.9px',
            }}
          />

          {/* Clipped Iris Elements */}
          <g
            clipPath="url(#splash-iris-clip)"
            style={{
              animation: 'irisExpand 0.8s cubic-bezier(0.16, 1, 0.3, 1) 0.35s both',
              transformOrigin: '216.4px 142.9px',
            }}
          >
            <rect x="130" y="55" width="175" height="175" fill="#0D2720" />

            {/* AI Neural Network Concentric Arches */}
            <path
              d="M 154,142.9 A 62.4,62.4 0 0,1 278.8,142.9"
              fill="none"
              stroke="#B7A16A"
              strokeWidth="2.5"
              strokeDasharray="220"
              style={{
                animation: 'strokeDraw 0.8s cubic-bezier(0.16, 1, 0.3, 1) 0.7s both',
              }}
            />
            <path
              d="M 174,142.9 A 42.4,42.4 0 0,1 258.8,142.9"
              fill="none"
              stroke="#B7A16A"
              strokeWidth="2.0"
              strokeDasharray="160"
              style={{
                animation: 'strokeDraw 0.8s cubic-bezier(0.16, 1, 0.3, 1) 0.8s both',
              }}
            />

            {/* Neural Lattice Spokes */}
            <line x1="216.4" y1="80.5" x2="216.4" y2="100.5" stroke="#B7A16A" strokeWidth="2.2" />
            <line x1="172" y1="98" x2="186" y2="114" stroke="#B7A16A" strokeWidth="2.0" />
            <line x1="261" y1="98" x2="247" y2="114" stroke="#B7A16A" strokeWidth="2.0" />
            <line x1="156" y1="126" x2="174" y2="132" stroke="#B7A16A" strokeWidth="2.0" />
            <line x1="277" y1="126" x2="259" y2="132" stroke="#B7A16A" strokeWidth="2.0" />

            {/* White Node Stars (Popping In) */}
            <circle cx="216.4" cy="80.5" r="4.6" fill="#FFFFFF" style={{ animation: 'nodeStarPop 0.4s ease 0.9s both', transformOrigin: '216.4px 80.5px' }} />
            <circle cx="172" cy="98" r="4.2" fill="#FFFFFF" style={{ animation: 'nodeStarPop 0.4s ease 0.98s both', transformOrigin: '172px 98px' }} />
            <circle cx="261" cy="98" r="4.2" fill="#FFFFFF" style={{ animation: 'nodeStarPop 0.4s ease 0.98s both', transformOrigin: '261px 98px' }} />
            <circle cx="156" cy="126" r="3.8" fill="#FFFFFF" style={{ animation: 'nodeStarPop 0.4s ease 1.05s both', transformOrigin: '156px 126px' }} />
            <circle cx="277" cy="126" r="3.8" fill="#FFFFFF" style={{ animation: 'nodeStarPop 0.4s ease 1.05s both', transformOrigin: '277px 126px' }} />
            <circle cx="216.4" cy="100.5" r="3.8" fill="#FFFFFF" style={{ animation: 'nodeStarPop 0.4s ease 1.12s both', transformOrigin: '216.4px 100.5px' }} />
            <circle cx="186" cy="114" r="3.5" fill="#FFFFFF" style={{ animation: 'nodeStarPop 0.4s ease 1.15s both', transformOrigin: '186px 114px' }} />
            <circle cx="247" cy="114" r="3.5" fill="#FFFFFF" style={{ animation: 'nodeStarPop 0.4s ease 1.15s both', transformOrigin: '247px 114px' }} />

            {/* Terraced Agricultural Contours (Bottom) */}
            <path d="M 130,174 C 160,152 220,158 300,190 L 300,230 L 130,230 Z" fill="#B7A16A" />
            <path d="M 130,188 C 168,166 230,172 300,205 L 300,230 L 130,230 Z" fill="#0D2720" />
            <path d="M 130,202 C 176,182 240,188 300,218 L 300,230 L 130,230 Z" fill="#E8E5D9" />

            {/* Seedling (Organic Sprout Emergence) */}
            <path
              d="M 216.4,196 L 216.4,136"
              stroke="#FFFFFF"
              strokeWidth="3.8"
              strokeLinecap="round"
              style={{
                animation: 'seedlingSprout 0.7s cubic-bezier(0.34, 1.56, 0.64, 1) 0.65s both',
                transformOrigin: '216.4px 196px',
              }}
            />
            {/* Left Leaf */}
            <path
              d="M 216.4,158 C 202,150 184,138 188,124 C 198,122 212,138 216.4,150 Z"
              fill="#FFFFFF"
              style={{
                animation: 'leafUnfurlLeft 0.6s cubic-bezier(0.34, 1.56, 0.64, 1) 0.9s both',
                transformOrigin: '216.4px 158px',
              }}
            />
            {/* Right Leaf */}
            <path
              d="M 216.4,158 C 231,150 249,138 245,124 C 235,122 221,138 216.4,150 Z"
              fill="#FFFFFF"
              style={{
                animation: 'leafUnfurlRight 0.6s cubic-bezier(0.34, 1.56, 0.64, 1) 0.9s both',
                transformOrigin: '216.4px 158px',
              }}
            />
          </g>
        </svg>
      </div>

      {/* Wordmark and Tagline */}
      <div style={{ textAlign: 'center', marginTop: 18 }}>
        <h1
          style={{
            margin: 0,
            fontSize: 34,
            fontWeight: 800,
            letterSpacing: 7,
            color: '#FFFFFF',
            animation: 'wordmarkReveal 0.8s cubic-bezier(0.16, 1, 0.3, 1) 1.1s both',
            textTransform: 'uppercase',
          }}
        >
          <span>GR</span>
          <span style={{ color: '#B7A16A' }}>A</span>
          <span>MDRISTI</span>
        </h1>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 14,
            marginTop: 8,
          }}
        >
          <div
            style={{
              width: 32,
              height: 1.5,
              background: '#B7A16A',
              animation: 'ruleSlideLeft 0.6s ease-out 1.5s both',
            }}
          />
          <p
            style={{
              margin: 0,
              fontSize: 14,
              fontWeight: 500,
              letterSpacing: 2,
              color: '#E8E5D9',
              animation: 'taglineFade 0.6s ease-out 1.4s both',
            }}
          >
            Insight Beyond the Obvious.
          </p>
          <div
            style={{
              width: 32,
              height: 1.5,
              background: '#B7A16A',
              animation: 'ruleSlideRight 0.6s ease-out 1.5s both',
            }}
          />
        </div>
      </div>

      {/* Skip Hint */}
      <div
        style={{
          position: 'absolute',
          bottom: 24,
          fontSize: 11,
          letterSpacing: 1.5,
          color: 'rgba(232, 229, 217, 0.45)',
          textTransform: 'uppercase',
        }}
      >
        Click anywhere to continue
      </div>
    </div>
  );
}
