import React, { useState } from 'react';
import { GAME_CONFIG } from '../config/gameConfig';
import { audioEngine } from '../systems/audioEngine';

interface MusicKeyboardModalProps {
  open: boolean;
  solved: boolean;
  onNotePlayed: (noteIdx: number) => void;
  onSolved: () => void;
  onClose: () => void;
}

const KEYS = [
  { idx: 0, label: 'C4' },
  { idx: 1, label: 'D4' },
  { idx: 2, label: 'E4' },
  { idx: 3, label: 'F4' },
  { idx: 4, label: 'G4' },
  { idx: 5, label: 'A4' },
  { idx: 6, label: 'B4' },
  { idx: 7, label: 'C5' },
];

export const MusicKeyboardModal: React.FC<MusicKeyboardModalProps> = ({
  open,
  solved,
  onNotePlayed,
  onSolved,
  onClose,
}) => {
  const [seq, setSeq] = useState<number[]>([]);
  const [status, setStatus] = useState<string>('Play the 4-note Assembly Hymn from the sheet (Warning: Noise 14!).');

  if (!open) return null;

  const target = GAME_CONFIG.school.musicMelodyNotes;

  const pressKey = (noteIdx: number) => {
    audioEngine.playPianoNote(noteIdx);
    onNotePlayed(noteIdx);
    if (solved) return;

    const next = [...seq, noteIdx].slice(-target.length);
    setSeq(next);
    if (next.length === target.length && next.every((n, i) => n === target[i])) {
      setStatus('CHIME! The instrument cabinet latch popped open!');
      onSolved();
    } else {
      setStatus(`Played: ${next.map((n) => KEYS[n]?.label ?? n).join(' - ')}`);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-amber-300/30 bg-[#141923] p-5 text-slate-100 shadow-2xl">
        <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-widest text-amber-300">
              2F Music Room · Loud (Noise 14)
            </div>
            <h2 className="text-lg font-bold">Assembly Hymn Keyboard</h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-sm font-semibold hover:bg-white/20"
          >
            Close
          </button>
        </div>

        <p className="mb-4 text-xs text-amber-200/85">{status}</p>

        <div className="grid grid-cols-8 gap-1.5">
          {KEYS.map((k) => (
            <button
              key={k.idx}
              onClick={() => pressKey(k.idx)}
              className="flex h-28 flex-col items-center justify-end rounded-b-xl border border-slate-400 bg-slate-100 pb-3 text-xs font-bold text-slate-900 shadow active:translate-y-0.5 active:bg-amber-200"
            >
              {k.label}
            </button>
          ))}
        </div>

        <div className="mt-3 flex justify-between text-[11px] text-slate-400">
          <span>Every keypress echoes to The Crooner!</span>
          <button
            onClick={() => {
              setSeq([]);
              setStatus('Cleared sequence.');
            }}
            className="underline hover:text-white"
          >
            Clear
          </button>
        </div>
      </div>
    </div>
  );
};
