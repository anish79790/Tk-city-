import React, { useEffect, useRef, useState } from 'react';
import creditsData from '../config/credits.json';
import { formatStoryText } from '../config/names';

interface CreditsOverlayProps {
  open: boolean;
  onFinish: () => void;
}

const SCROLL_DURATION_SEC = 38;
const HOLD_TO_SKIP_SEC = 1.2;

export const CreditsOverlay: React.FC<CreditsOverlayProps> = ({ open, onFinish }) => {
  const [progress01, setProgress01] = useState(0);
  const [finishedScroll, setFinishedScroll] = useState(false);
  const [skipHold01, setSkipHold01] = useState(0);
  const holdingRef = useRef(false);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    if (!open) {
      setProgress01(0);
      setFinishedScroll(false);
      setSkipHold01(0);
      holdingRef.current = false;
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();
    let elapsed = 0;
    let holdElapsed = 0;
    let done = false;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') {
        holdingRef.current = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') {
        holdingRef.current = false;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const tick = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;

      elapsed += dt;
      const p = Math.min(1, elapsed / SCROLL_DURATION_SEC);
      setProgress01(p);
      if (p >= 1) {
        setFinishedScroll(true);
      }

      if (holdingRef.current) {
        holdElapsed += dt;
        const hp = Math.min(1, holdElapsed / HOLD_TO_SKIP_SEC);
        setSkipHold01(hp);
        if (hp >= 1 && !done) {
          done = true;
          onFinishRef.current();
          return;
        }
      } else if (holdElapsed > 0) {
        holdElapsed = Math.max(0, holdElapsed - dt * 2.5);
        setSkipHold01(holdElapsed / HOLD_TO_SKIP_SEC);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [open]);

  if (!open) return null;

  // Scroll from 68% viewport height down to resting nicely on the End card
  const translatePercent = 66 - progress01 * 124;

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed inset-0 z-50 pointer-events-auto overflow-hidden select-none"
      style={{
        background:
          'linear-gradient(180deg, rgba(6,10,24,0.82) 0%, rgba(10,16,36,0.42) 38%, rgba(10,16,36,0.52) 72%, rgba(6,10,24,0.9) 100%)',
      }}
    >
      {/* Scrolling Credits Roll over Live 3D Summit View */}
      <div className="absolute inset-0 flex justify-center px-6 overflow-hidden pointer-events-none">
        <div
          className="w-full max-w-[520px] text-center text-[#f8f3e6] space-y-12 py-12"
          style={{
            transform: `translateY(${translatePercent}vh)`,
          }}
        >
          {/* Title Crest */}
          <div className="space-y-2 pb-4">
            <div className="text-[11px] font-black uppercase tracking-[0.35em] text-[#e9c87a]">
              {creditsData.subtitle}
            </div>
            <h1
              className="text-3xl sm:text-5xl font-black tracking-tight text-[#fff9eb]"
              style={{ textShadow: '0 4px 18px rgba(0,0,0,0.85)' }}
            >
              {creditsData.gameTitle}
            </h1>
          </div>

          {/* Credit Sections */}
          {creditsData.sections.map((section) => (
            <div key={section.heading} className="space-y-3.5">
              <h2 className="text-xs font-black uppercase tracking-[0.28em] text-[#f2c844] border-b border-[#f2c844]/30 pb-1.5 inline-block px-4">
                {section.heading}
              </h2>
              <div className="space-y-2.5">
                {section.entries.map((entry) => (
                  <div key={`${section.heading}_${entry.role}`} className="space-y-0.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#cbd5e1]/85">
                      {formatStoryText(entry.role)}
                    </div>
                    <div
                      className="text-base sm:text-lg font-black text-[#fff8e7]"
                      style={{ textShadow: '0 2px 10px rgba(0,0,0,0.8)' }}
                    >
                      {formatStoryText(entry.name)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}

          {/* Thanks & End Card */}
          <div className="pt-12 pb-16 space-y-5">
            <p className="text-sm sm:text-base font-bold text-[#e2e8f0] leading-relaxed">
              {formatStoryText(creditsData.thanksLine)}
            </p>
            <div
              className="text-3xl sm:text-4xl font-black tracking-[0.3em] uppercase text-[#f2c844]"
              style={{ textShadow: '0 4px 20px rgba(0,0,0,0.85)' }}
            >
              {creditsData.endCard}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Action Bar: Return to Title (after scroll) + Hold to Skip */}
      <div
        className="absolute inset-x-0 bottom-0 flex items-center justify-between px-5 py-4 pointer-events-auto"
        style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}
      >
        <div className="text-[11px] font-bold tracking-wider uppercase text-[#cbd5e1]/80">
          Urayama Summit · Credits
        </div>

        <div className="flex items-center gap-3">
          {finishedScroll && (
            <button
              type="button"
              onClick={onFinish}
              className="px-5 py-2.5 rounded-xl bg-[#f2c844] hover:bg-[#f7d560] text-[#1c1917] text-xs font-black uppercase tracking-wider shadow-lg cursor-pointer"
            >
              Return to Title
            </button>
          )}

          <button
            type="button"
            onPointerDown={() => {
              holdingRef.current = true;
            }}
            onPointerUp={() => {
              holdingRef.current = false;
            }}
            onPointerLeave={() => {
              holdingRef.current = false;
            }}
            onPointerCancel={() => {
              holdingRef.current = false;
            }}
            className="relative overflow-hidden px-4 py-2 rounded-xl bg-[#11182c]/90 border border-[#d4af68]/60 text-[#fff8e7] text-xs font-black uppercase tracking-wider cursor-pointer"
          >
            <span
              className="absolute inset-y-0 left-0 bg-[#f2c844]/40 transition-none"
              style={{ width: `${Math.round(skipHold01 * 100)}%` }}
            />
            <span className="relative z-10">Hold to Skip</span>
          </button>
        </div>
      </div>
    </div>
  );
};
