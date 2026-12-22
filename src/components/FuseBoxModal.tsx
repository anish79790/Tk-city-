import React, { useEffect, useState } from 'react';
import { CheckCircle2, Cpu, X, Zap } from 'lucide-react';
import { GAME_CONFIG } from '../config/gameConfig';
import { NAMES } from '../config/names';

export interface FuseBoxModalProps {
  ownedFuses: string[];
  installed: Record<string, string>;
  restored: boolean;
  onInstallFuse: (slotId: string, fuseId: string) => { ok: boolean; allRestored: boolean };
  onClose: () => void;
}

export const FuseBoxModal: React.FC<FuseBoxModalProps> = ({
  ownedFuses,
  installed,
  restored,
  onInstallFuse,
  onClose,
}) => {
  const [selectedFuse, setSelectedFuse] = useState<string | null>(ownedFuses[0] ?? null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const fuseSlots = GAME_CONFIG.smartHome.fuseSlots;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/88 p-4">
      <div className="w-full max-w-lg overflow-hidden rounded-xl border border-slate-600 bg-slate-900 text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-700 bg-slate-950 px-4 py-3">
          <div className="flex items-center gap-2">
            <Zap className={`h-4 w-4 ${restored ? 'text-emerald-400' : 'text-amber-400'}`} />
            <div>
              <h2 className="text-sm font-semibold tracking-wide text-slate-100 uppercase">
                Basement Main Fuse Box
              </h2>
              <p className="text-[11px] text-slate-400">
                Match each amperage fuse to its labeled circuit to power the 2F Attic Hatch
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

        <div className="space-y-4 p-5">
          {/* Inventory tray of collected fuses */}
          <div>
            <p className="mb-2 text-xs font-semibold text-slate-300">
              Collected Fuses ({ownedFuses.length}/3 — Lab, Garden Bin, Library Drawer)
            </p>
            {ownedFuses.length === 0 ? (
              <div className="rounded-lg border border-slate-700 bg-slate-950/70 p-3 text-xs text-slate-400">
                No replacement fuses carried yet. Search the 1F Home Lab, the Garden Side Utility Bin, and the 2F Library Drawer.
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {ownedFuses.map((fid) => {
                  const active = selectedFuse === fid;
                  return (
                    <button
                      key={fid}
                      type="button"
                      onClick={() => setSelectedFuse(fid)}
                      className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                        active
                          ? 'border-amber-400 bg-amber-900/50 text-amber-100'
                          : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                      }`}
                    >
                      <Cpu className="h-3.5 w-3.5 text-amber-300" />
                      {NAMES.keys[fid] ?? fid}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 3 Circuit Slots */}
          <div className="space-y-2.5">
            {fuseSlots.map((slot) => {
              const currentFuse = installed[slot.slotId];
              const isCorrect = currentFuse === slot.expectedFuseId;
              return (
                <div
                  key={slot.slotId}
                  className={`flex items-center justify-between rounded-lg border px-3.5 py-3 ${
                    isCorrect
                      ? 'border-emerald-500/60 bg-emerald-950/40'
                      : 'border-slate-700 bg-slate-950/70'
                  }`}
                >
                  <div>
                    <p className="text-xs font-semibold text-slate-100">{slot.label}</p>
                    <p className="text-[11px] text-slate-400">
                      Installed:{' '}
                      <span className={isCorrect ? 'font-semibold text-emerald-300' : 'text-amber-300'}>
                        {currentFuse ? NAMES.keys[currentFuse] ?? currentFuse : 'Empty Slot'}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!selectedFuse || restored}
                    onClick={() => {
                      if (!selectedFuse) return;
                      onInstallFuse(slot.slotId, selectedFuse);
                    }}
                    className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition ${
                      isCorrect
                        ? 'border-emerald-500/50 bg-emerald-800/60 text-emerald-100'
                        : selectedFuse && !restored
                          ? 'border-sky-500/60 bg-sky-800/70 text-white hover:bg-sky-700 active:scale-95'
                          : 'cursor-not-allowed border-slate-700 bg-slate-800 text-slate-500'
                    }`}
                  >
                    {isCorrect ? 'Matched' : 'Insert Fuse'}
                  </button>
                </div>
              );
            })}
          </div>

          {restored && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-500/60 bg-emerald-950/60 p-3 text-xs font-medium text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              All 3 circuits restored! The motorized ceiling hatch on the 2F Landing has lowered — climb up to the Attic Crawl Space for Part 7.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
