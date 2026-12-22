import React, { useState } from 'react';
import { GAME_CONFIG } from '../config/gameConfig';
import { audioEngine } from '../systems/audioEngine';

interface ChemistryMixModalProps {
  open: boolean;
  solved: boolean;
  onSolved: () => void;
  onClose: () => void;
}

const REAGENTS = [
  { id: 'cobalt', label: 'Cobalt Blue (Cu)', color: 'bg-blue-600 border-blue-300/60' },
  { id: 'amber', label: 'Amber Gold (S)', color: 'bg-amber-600 border-amber-300/60' },
  { id: 'emerald', label: 'Emerald Green (Ni)', color: 'bg-emerald-600 border-emerald-300/60' },
  { id: 'crimson', label: 'Crimson Acid (Fe)', color: 'bg-rose-700 border-rose-300/60' },
];

export const ChemistryMixModal: React.FC<ChemistryMixModalProps> = ({
  open,
  solved,
  onSolved,
  onClose,
}) => {
  const [flask, setFlask] = useState<string[]>([]);
  const [msg, setMsg] = useState<string>('Pour 3 reagents in the order shown on the Science Lab chart.');

  if (!open) return null;

  const recipe = GAME_CONFIG.school.chemMixRecipe;

  const pour = (id: string) => {
    if (solved) return;
    audioEngine.playSfx('chem_bubble');
    const next = [...flask, id];
    setFlask(next);

    if (next.length >= recipe.length) {
      const ok = recipe.every((r, i) => next[i] === r);
      if (ok) {
        setMsg('HISS-CLICK! Catalyst stabilized — Chemistry Cabinet unlocked!');
        onSolved();
      } else {
        audioEngine.playSfx('chem_vent');
        setMsg('Fume vent hissed! Wrong mix — flask flushed. Check the wall chart.');
        setFlask([]);
      }
    } else {
      setMsg(`Added ${id.toUpperCase()} (${next.length}/${recipe.length})`);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-md rounded-2xl border border-emerald-300/30 bg-[#121c22] p-5 text-slate-100 shadow-2xl">
        <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-widest text-emerald-300">
              3F Science Lab · Fume Vent (Noise 6)
            </div>
            <h2 className="text-lg font-bold">Catalyst Reagent Mixer</h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-sm font-semibold hover:bg-white/20"
          >
            Close
          </button>
        </div>

        <p className="mb-3 text-xs text-emerald-100/85">{msg}</p>

        <div className="mb-4 flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-black/35 py-3">
          {[0, 1, 2].map((slot) => (
            <div
              key={slot}
              className="flex h-10 w-24 items-center justify-center rounded-lg border border-white/15 bg-white/5 font-mono text-xs uppercase"
            >
              {flask[slot] ?? `Drop ${slot + 1}`}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {REAGENTS.map((r) => (
            <button
              key={r.id}
              disabled={solved}
              onClick={() => pour(r.id)}
              className={`rounded-xl border px-3 py-3 text-sm font-bold text-white shadow transition active:scale-[0.98] disabled:opacity-45 ${r.color}`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
