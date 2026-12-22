import React, { useState } from 'react';
import { GAME_CONFIG } from '../config/gameConfig';
import { audioEngine } from '../systems/audioEngine';

interface LibraryBooksModalProps {
  open: boolean;
  solved: boolean;
  onSolved: () => void;
  onClose: () => void;
}

const BOOK_META: Record<string, { title: string; color: string }> = {
  moon_atlas: { title: 'Moon Atlas', color: 'bg-indigo-700 border-indigo-400/50' },
  bell_ledger: { title: 'Bell Ledger', color: 'bg-rose-800 border-rose-400/50' },
  wish_fables: { title: 'Wish Fables', color: 'bg-emerald-800 border-emerald-400/50' },
};

export const LibraryBooksModal: React.FC<LibraryBooksModalProps> = ({
  open,
  solved,
  onSolved,
  onClose,
}) => {
  const [order, setOrder] = useState<string[]>(['wish_fables', 'moon_atlas', 'bell_ledger']);
  const [feedback, setFeedback] = useState<string>('Check the Reading-Room Poster for the shelving order.');

  if (!open) return null;

  const swap = (idxA: number, idxB: number) => {
    if (solved) return;
    const next = [...order];
    [next[idxA], next[idxB]] = [next[idxB], next[idxA]];
    setOrder(next);
    audioEngine.playSfx('book_slide');
    const target = GAME_CONFIG.school.libraryBookOrder;
    const matches = next.every((id, idx) => id === target[idx]);
    if (matches) {
      setFeedback('Click! The secret compartment slid open behind the shelf!');
      onSolved();
    } else {
      setFeedback('Slid book into slot...');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-md rounded-2xl border border-amber-300/30 bg-[#1a1512] p-5 text-slate-100 shadow-2xl">
        <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-widest text-amber-300">
              2F School Library
            </div>
            <h2 className="text-lg font-bold">Archive Shelf Compartment</h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-sm font-semibold hover:bg-white/20"
          >
            Close
          </button>
        </div>

        <p className="mb-4 text-xs text-amber-100/80">{feedback}</p>

        <div className="space-y-2.5">
          {order.map((bookId, idx) => {
            const meta = BOOK_META[bookId];
            return (
              <div
                key={bookId}
                className={`flex items-center justify-between rounded-xl border px-4 py-3 ${meta.color}`}
              >
                <div>
                  <span className="mr-2 font-mono text-xs opacity-75">SLOT {idx + 1}</span>
                  <span className="font-bold">{meta.title}</span>
                </div>
                <div className="flex gap-1.5">
                  <button
                    disabled={solved || idx === 0}
                    onClick={() => swap(idx, idx - 1)}
                    className="rounded-lg border border-white/20 bg-black/30 px-2.5 py-1 text-xs font-bold disabled:opacity-30"
                  >
                    Up
                  </button>
                  <button
                    disabled={solved || idx === order.length - 1}
                    onClick={() => swap(idx, idx + 1)}
                    className="rounded-lg border border-white/20 bg-black/30 px-2.5 py-1 text-xs font-bold disabled:opacity-30"
                  >
                    Down
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
