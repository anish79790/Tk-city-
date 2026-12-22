import React from 'react';
import { Award, Film, Lock, Mountain, Play, X } from 'lucide-react';
import type { EndingId } from '../config/gameConfig';
import { formatStoryText, NAMES } from '../config/names';

interface EndingGalleryModalProps {
  open: boolean;
  endingsSeen: Partial<Record<EndingId, boolean>>;
  canReplayFinale: boolean;
  onReplayEnding: (id: EndingId) => void;
  onReplayFinale: () => void;
  onClose: () => void;
}

const ENDING_ORDER: EndingId[] = ['E1', 'E2', 'E3'];

const UNLOCK_HINTS: Record<EndingId, string> = {
  E1: 'Reach the summit altar and start the machine.',
  E2: 'Reach the summit altar and let the wish remain.',
  E3: 'Collect all 32 notes, unlock "The Wish", carry the cassette recorder, and speak the three lines aloud.',
};

export const EndingGalleryModal: React.FC<EndingGalleryModalProps> = ({
  open,
  endingsSeen,
  canReplayFinale,
  onReplayEnding,
  onReplayFinale,
  onClose,
}) => {
  if (!open) return null;

  const unlockedCount = ENDING_ORDER.filter((id) => Boolean(endingsSeen[id])).length;

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 pointer-events-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[460px] max-h-[90dvh] flex flex-col rounded-2xl bg-[#faf6ec] border-[3px] border-[#2b2622] shadow-[5px_5px_0_#2b2622] text-[#2b2622] overflow-hidden"
      >
        <div className="flex items-center justify-between px-4 py-3 bg-[#f2c844] border-b-2 border-[#2b2622] shrink-0">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4" />
            <h2 className="text-sm font-black tracking-wide uppercase">
              Ending Gallery ({unlockedCount}/3)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg bg-[#faf6ec] hover:bg-[#efe8d8] border-2 border-[#2b2622] cursor-pointer"
            aria-label="Close Ending Gallery"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 overflow-y-auto">
          {ENDING_ORDER.map((id) => {
            const seen = Boolean(endingsSeen[id]);
            const def = NAMES.finale.endings[id];
            return (
              <div
                key={id}
                className={`p-3.5 rounded-xl border-2 transition-colors ${
                  seen
                    ? 'bg-[#fffdf7] border-[#2b2622] shadow-[3px_3px_0_#2b2622]'
                    : 'bg-[#efe8d8] border-[#2b2622]/35 opacity-80'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[10px] font-black uppercase tracking-wider text-[#4a6fa5]">
                      {seen ? def.tag : `Ending ${id.slice(1)} · Locked`}
                    </div>
                    <div className="text-sm font-black text-[#2b2622] mt-0.5">
                      {seen ? def.title : '???'}
                    </div>
                  </div>
                  {seen ? (
                    <button
                      type="button"
                      onClick={() => onReplayEnding(id)}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#f2c844] hover:bg-[#f7d560] border-2 border-[#2b2622] text-[11px] font-black uppercase shrink-0 cursor-pointer"
                    >
                      <Play className="w-3 h-3 fill-[#2b2622]" />
                      <span>Replay</span>
                    </button>
                  ) : (
                    <div className="p-1.5 rounded-lg bg-[#e2d8c3] text-[#6e5c47] shrink-0">
                      <Lock className="w-4 h-4" />
                    </div>
                  )}
                </div>
                <p className="text-xs font-semibold text-[#54493c] mt-2 leading-relaxed">
                  {seen ? formatStoryText(def.summary) : UNLOCK_HINTS[id]}
                </p>
              </div>
            );
          })}

          {canReplayFinale && (
            <button
              type="button"
              onClick={onReplayFinale}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#2b2622] hover:bg-[#3f3833] text-[#f2c844] border-2 border-[#2b2622] text-xs font-black uppercase tracking-wider cursor-pointer"
            >
              <Mountain className="w-4 h-4" />
              <span>Replay Finale Climb</span>
              <Film className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
