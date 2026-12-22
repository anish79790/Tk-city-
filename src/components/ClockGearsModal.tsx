import React, { useEffect, useState } from 'react';
import { GAME_CONFIG } from '../config/gameConfig';
import { audioEngine } from '../systems/audioEngine';

interface ClockGearsModalProps {
  open: boolean;
  initialAngles: [number, number, number];
  solved: boolean;
  onAnglesChanged: (angles: [number, number, number], solved: boolean) => void;
  onClose: () => void;
}

export const ClockGearsModal: React.FC<ClockGearsModalProps> = ({
  open,
  initialAngles,
  solved,
  onAnglesChanged,
  onClose,
}) => {
  const [angles, setAngles] = useState<[number, number, number]>([...initialAngles]);

  useEffect(() => {
    if (open) setAngles([...initialAngles]);
  }, [open, initialAngles]);

  if (!open) return null;

  const targets = GAME_CONFIG.school.clockGearTargetsDeg;

  const rotateGear = (idx: number) => {
    if (solved) return;
    const next: [number, number, number] = [...angles] as [number, number, number];
    next[idx] = (next[idx] + 45) % 360;
    setAngles(next);
    const aligned = next.every((a, i) => a === targets[i]);
    audioEngine.playSfx(aligned ? 'gear_click' : 'gear_turn');
    onAnglesChanged(next, aligned);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-md rounded-2xl border border-amber-400/35 bg-[#1b1712] p-5 text-slate-100 shadow-2xl">
        <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-widest text-amber-300">
              Clock Tower Gear Room
            </div>
            <h2 className="text-lg font-bold">Align 3 Drive Gears</h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-sm font-semibold hover:bg-white/20"
          >
            Close
          </button>
        </div>

        <p className="mb-4 text-xs text-amber-100/80">
          Rotate each brass gear until its notch aligns with the target mark ({targets.join('° / ')}°).
        </p>

        <div className="grid grid-cols-3 gap-3">
          {angles.map((deg, idx) => {
            const ok = deg === targets[idx];
            return (
              <button
                key={idx}
                disabled={solved}
                onClick={() => rotateGear(idx)}
                className={`flex flex-col items-center rounded-xl border p-3 transition active:scale-95 ${
                  ok
                    ? 'border-emerald-400 bg-emerald-950/50 text-emerald-200'
                    : 'border-amber-300/30 bg-amber-950/30 text-amber-100 hover:bg-amber-900/40'
                }`}
              >
                <div
                  className="mb-2 flex h-16 w-16 items-center justify-center rounded-full border-4 border-dashed border-amber-300/80 font-mono text-sm font-bold"
                  style={{ transform: `rotate(${deg}deg)` }}
                >
                  ▲
                </div>
                <div className="text-xs font-bold">Gear {idx + 1}</div>
                <div className="font-mono text-[11px] opacity-80">
                  {deg}° / {targets[idx]}°
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
