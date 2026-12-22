import React, { useState } from 'react';
import type { SchoolPaSound, SchoolPaZone } from '../tsukimidai/school/schoolInteriorScene';

interface SchoolPaModalProps {
  open: boolean;
  generatorOn: boolean;
  activeZone: SchoolPaZone | null;
  activeSound: SchoolPaSound | null;
  remainingSec: number;
  onBroadcast: (zone: SchoolPaZone, sound: SchoolPaSound) => void;
  onClose: () => void;
}

const ZONES: Array<{ id: SchoolPaZone; label: string; desc: string }> = [
  { id: '1F', label: '1F Corridor', desc: 'Entrance · Staff · Class 1-A/B' },
  { id: '2F', label: '2F Corridor', desc: 'Library · Music · Class 2-A/B' },
  { id: '3F', label: '3F Corridor', desc: 'Science · Art · Tower Entry' },
  { id: 'yard', label: 'School Yard', desc: 'Playground · Bike Shed' },
  { id: 'gym', label: 'Gymnasium', desc: 'Main Floor · Stage' },
];

const SOUNDS: Array<{ id: SchoolPaSound; label: string; hint: string }> = [
  { id: 'chime', label: 'School Chime', hint: 'Mild pull on both creatures' },
  { id: 'song', label: 'Choir Song', hint: 'Strong pull on The Crooner' },
  { id: 'name_call', label: 'Recorded Name Call', hint: 'Strong pull on The Hostess' },
];

export const SchoolPaModal: React.FC<SchoolPaModalProps> = ({
  open,
  generatorOn,
  activeZone,
  activeSound,
  remainingSec,
  onBroadcast,
  onClose,
}) => {
  const [selectedZone, setSelectedZone] = useState<SchoolPaZone>('2F');
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-amber-300/30 bg-[#141a24] p-5 text-slate-100 shadow-2xl">
        <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-widest text-amber-300">
              Staff Room Intercom
            </div>
            <h2 className="text-lg font-bold">School PA Broadcast Console</h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-sm font-semibold hover:bg-white/20"
          >
            Close
          </button>
        </div>

        {!generatorOn ? (
          <div className="rounded-xl border border-red-400/30 bg-red-950/50 p-4 text-sm text-red-200">
            PA Amplifier Offline — Start the Basement Boiler Room Generator first (needs Fuel Can + 60A School Fuse).
          </div>
        ) : (
          <>
            {activeZone && remainingSec > 0 && (
              <div className="mb-3 rounded-lg border border-emerald-400/30 bg-emerald-950/40 px-3 py-2 text-xs text-emerald-200">
                Active broadcast: <span className="font-bold uppercase">{activeSound}</span> in{' '}
                <span className="font-bold uppercase">{activeZone}</span> ({Math.ceil(remainingSec)}s left)
              </div>
            )}

            <div className="mb-4">
              <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                1. Select Speaker Zone
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {ZONES.map((z) => {
                  const active = selectedZone === z.id;
                  return (
                    <button
                      key={z.id}
                      onClick={() => setSelectedZone(z.id)}
                      className={`rounded-xl border px-3 py-2 text-left transition ${
                        active
                          ? 'border-amber-300 bg-amber-500/20 text-amber-100'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <div className="text-sm font-bold">{z.label}</div>
                      <div className="text-[11px] opacity-75">{z.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                2. Play Broadcast (Attractor · Radius 25m · 20s)
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {SOUNDS.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => onBroadcast(selectedZone, s.id)}
                    className="rounded-xl border border-sky-300/30 bg-sky-500/15 px-3 py-3 text-left transition hover:bg-sky-500/25 active:scale-[0.98]"
                  >
                    <div className="text-sm font-bold text-sky-100">{s.label}</div>
                    <div className="mt-0.5 text-[11px] text-sky-200/80">{s.hint}</div>
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
