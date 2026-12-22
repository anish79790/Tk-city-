import React, { useEffect, useState } from 'react';
import { CheckCircle2, Compass, RotateCcw, Sparkles, X } from 'lucide-react';
import { GAME_CONFIG } from '../config/gameConfig';
import { audioEngine } from '../systems/audioEngine';

export interface TelescopeModalProps {
  alreadyAligned: boolean;
  onAligned: () => void;
  onClose: () => void;
}

const STARS = [
  { id: 's1', name: 'Polaris', az: 10, el: 36, r: 2.2 },
  { id: 's2', name: 'Deneb', az: 72, el: 58, r: 2.0 },
  { id: 's3', name: 'Altair', az: 185, el: 28, r: 2.1 },
  { id: 's4', name: 'Sirius', az: 245, el: 22, r: 2.6 },
  { id: 's5', name: 'Capella', az: 310, el: 64, r: 2.0 },
  { id: 's6', name: 'Rigel', az: 215, el: 50, r: 1.8 },
  { id: 's7', name: 'Arcturus', az: 112, el: 68, r: 1.9 },
  { id: 's8', name: 'Aldebaran', az: 162, el: 18, r: 1.8 },
];

export const TelescopeModal: React.FC<TelescopeModalProps> = ({
  alreadyAligned,
  onAligned,
  onClose,
}) => {
  const target = GAME_CONFIG.smartHome.telescopeTarget;
  const [az, setAz] = useState(alreadyAligned ? target.azimuthDeg : 90);
  const [el, setEl] = useState(alreadyAligned ? target.elevationDeg : 24);
  const [lockedIn, setLockedIn] = useState(alreadyAligned);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        setAz((v) => (v - 3 + 360) % 360);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        setAz((v) => (v + 3) % 360);
      } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        setEl((v) => Math.min(85, v + 2));
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        setEl((v) => Math.max(5, v - 2));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const azDiff = Math.min(
    Math.abs(az - target.azimuthDeg),
    360 - Math.abs(az - target.azimuthDeg)
  );
  const elDiff = Math.abs(el - target.elevationDeg);
  const isAlignedNow = azDiff <= target.toleranceDeg && elDiff <= target.toleranceDeg;

  useEffect(() => {
    if (isAlignedNow && !lockedIn) {
      setLockedIn(true);
      audioEngine.playSfx('telescope_click', undefined, 0.9);
      onAligned();
    }
  }, [isAlignedNow, lockedIn, onAligned]);

  // Project star relative to current telescope center
  const projectStar = (starAz: number, starEl: number) => {
    let dAz = starAz - az;
    if (dAz > 180) dAz -= 360;
    if (dAz < -180) dAz += 360;
    const dEl = starEl - el;
    const x = 140 + dAz * 2.4;
    const y = 140 - dEl * 2.6;
    return { x, y, visible: Math.hypot(x - 140, y - 140) < 126 };
  };

  const targetProj = projectStar(target.azimuthDeg, target.elevationDeg);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/88 p-4">
      <div className="w-full max-w-lg overflow-hidden rounded-xl border border-amber-400/35 bg-slate-900 text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950 px-4 py-3">
          <div className="flex items-center gap-2">
            <Compass className="h-4 w-4 text-amber-300" />
            <div>
              <h2 className="text-sm font-semibold tracking-wide text-amber-200 uppercase">
                Balcony Refractor Telescope
              </h2>
              <p className="text-[11px] text-slate-400">
                Align reticle with the star marker from the 2F Library Star Chart
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
          >
            <X className="h-4 w-4" />
            Close
          </button>
        </div>

        <div className="flex flex-col items-center gap-4 p-5">
          {/* Circular eyepiece viewport */}
          <div className="relative h-[280px] w-[280px] overflow-hidden rounded-full border-4 border-slate-700 bg-slate-950 shadow-inner">
            <svg viewBox="0 0 280 280" className="h-full w-full">
              <defs>
                <radialGradient id="skyGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#1e293b" />
                  <stop offset="70%" stopColor="#0f172a" />
                  <stop offset="100%" stopColor="#020617" />
                </radialGradient>
              </defs>
              <circle cx="140" cy="140" r="138" fill="url(#skyGlow)" />

              {/* Reticle crosshairs */}
              <line x1="140" y1="12" x2="140" y2="268" stroke="#38bdf8" strokeOpacity="0.28" strokeWidth="1" />
              <line x1="12" y1="140" x2="268" y2="140" stroke="#38bdf8" strokeOpacity="0.28" strokeWidth="1" />
              <circle
                cx="140"
                cy="140"
                r="22"
                fill="none"
                stroke={lockedIn ? '#22c55e' : '#f59e0b'}
                strokeOpacity="0.75"
                strokeWidth="1.5"
                strokeDasharray="4 3"
              />

              {/* Background stars */}
              {STARS.map((s) => {
                const p = projectStar(s.az, s.el);
                if (!p.visible) return null;
                return (
                  <g key={s.id}>
                    <circle cx={p.x} cy={p.y} r={s.r} fill="#cbd5e1" fillOpacity="0.85" />
                    <text x={p.x + 5} y={p.y - 4} fill="#94a3b8" fontSize="8">
                      {s.name}
                    </text>
                  </g>
                );
              })}

              {/* Target Star Marker: Vega-5 */}
              {targetProj.visible && (
                <g>
                  <circle
                    cx={targetProj.x}
                    cy={targetProj.y}
                    r={lockedIn ? 7 : 5}
                    fill={lockedIn ? '#4ade80' : '#facc15'}
                  />
                  <circle
                    cx={targetProj.x}
                    cy={targetProj.y}
                    r="13"
                    fill="none"
                    stroke={lockedIn ? '#4ade80' : '#facc15'}
                    strokeOpacity="0.6"
                    strokeWidth="1.2"
                  />
                  <text
                    x={targetProj.x + 10}
                    y={targetProj.y - 8}
                    fill={lockedIn ? '#86efac' : '#fde047'}
                    fontSize="10"
                    fontWeight="bold"
                  >
                    {target.starName}
                  </text>
                </g>
              )}
            </svg>
          </div>

          {/* Readouts & Status */}
          <div className="flex w-full items-center justify-between rounded-lg border border-slate-800 bg-slate-950/80 px-4 py-2 text-xs">
            <span className="font-mono text-sky-300">Azimuth: {az}°</span>
            <span className="font-mono text-amber-300">Elevation: {el}°</span>
            {lockedIn ? (
              <span className="flex items-center gap-1 font-semibold text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" /> Locked!
              </span>
            ) : (
              <span className="flex items-center gap-1 text-slate-400">
                <Sparkles className="h-3.5 w-3.5 text-amber-300" /> Searching…
              </span>
            )}
          </div>

          {lockedIn && (
            <div className="w-full rounded-lg border border-emerald-500/50 bg-emerald-950/60 px-3 py-2 text-center text-xs font-medium text-emerald-200">
              Click! {target.starName} aligned — the eyepiece counterweight compartment opened on the telescope tube!
            </div>
          )}

          {/* Sliders & Fine Nudge Buttons */}
          <div className="w-full space-y-3">
            <div>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="text-slate-300">Rotate Azimuth (0°–359°)</span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAz((v) => (v - 5 + 360) % 360)}
                    className="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-[11px] hover:bg-slate-700"
                  >
                    -5°
                  </button>
                  <button
                    type="button"
                    onClick={() => setAz((v) => (v + 5) % 360)}
                    className="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-[11px] hover:bg-slate-700"
                  >
                    +5°
                  </button>
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={359}
                value={az}
                onChange={(e) => setAz(Number(e.target.value))}
                className="w-full accent-sky-400"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="text-slate-300">Tilt Elevation (5°–85°)</span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEl((v) => Math.max(5, v - 3))}
                    className="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-[11px] hover:bg-slate-700"
                  >
                    -3°
                  </button>
                  <button
                    type="button"
                    onClick={() => setEl((v) => Math.min(85, v + 3))}
                    className="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-[11px] hover:bg-slate-700"
                  >
                    +3°
                  </button>
                </div>
              </div>
              <input
                type="range"
                min={5}
                max={85}
                value={el}
                onChange={(e) => setEl(Number(e.target.value))}
                className="w-full accent-amber-400"
              />
            </div>
          </div>

          <div className="flex w-full items-center justify-between pt-1">
            <button
              type="button"
              onClick={() => {
                setAz(90);
                setEl(24);
              }}
              className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-700"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset Dial
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-md bg-amber-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-amber-500"
            >
              {lockedIn ? 'Collect Part From Tube' : 'Done'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
