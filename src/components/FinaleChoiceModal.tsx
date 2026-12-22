import React, { useState } from 'react';
import { AlertTriangle, Check, Compass, Lock, Mic, RotateCcw, Sparkles, Train } from 'lucide-react';
import { GAME_CONFIG } from '../config/gameConfig';
import { formatStoryText, NAMES } from '../config/names';

interface FinaleChoiceModalProps {
  open: boolean;
  notesCount: number;
  totalNotes: number;
  wishUnlocked: boolean;
  hasCassetteRecorder: boolean;
  onSelectE1: () => void;
  onSelectE2: () => void;
  onSolveE3: () => void;
  onWrongPhraseOrder: () => void;
  onGoFreeRoam: () => void;
}

export const FinaleChoiceModal: React.FC<FinaleChoiceModalProps> = ({
  open,
  notesCount,
  totalNotes,
  wishUnlocked,
  hasCassetteRecorder,
  onSelectE1,
  onSelectE2,
  onSolveE3,
  onWrongPhraseOrder,
  onGoFreeRoam,
}) => {
  const [mode, setMode] = useState<'choice' | 'missing' | 'composer'>('choice');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  if (!open) return null;

  const eligible = notesCount >= totalNotes && wishUnlocked && hasCassetteRecorder;
  const phraseBank = GAME_CONFIG.finale.hiddenEnding.phraseBank;
  const canonicalAnswer = GAME_CONFIG.finale.hiddenEnding.sayItOutLoudAnswer;

  const togglePhrase = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= 3) return prev;
      return [...prev, id];
    });
  };

  const handleSpeakAloud = () => {
    if (selectedIds.length !== 3) return;
    const isExactMatch =
      selectedIds[0] === canonicalAnswer[0] &&
      selectedIds[1] === canonicalAnswer[1] &&
      selectedIds[2] === canonicalAnswer[2];

    setSelectedIds([]);
    setMode('choice');
    if (isExactMatch) {
      onSolveE3();
    } else {
      onWrongPhraseOrder();
    }
  };

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#090d1a]/88 p-4 pointer-events-auto"
    >
      <div className="w-full max-w-[560px] max-h-[92dvh] flex flex-col rounded-2xl bg-[#11182c] border-2 border-[#d4af68]/70 shadow-[0_24px_64px_rgba(0,0,0,0.75)] text-[#f5efe0] overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-[#192342] via-[#212d52] to-[#192342] border-b border-[#d4af68]/35">
          <div className="text-[10px] font-black uppercase tracking-[0.26em] text-[#e9c87a]">
            Urayama Summit Altar
          </div>
          <h2 className="text-lg sm:text-xl font-black tracking-tight text-[#fff8e7] mt-0.5">
            {mode === 'composer'
              ? 'Say It Out Loud'
              : mode === 'missing'
                ? NAMES.finale.missingVoicesTitle
                : NAMES.finale.choiceTitle}
          </h2>
          <p className="text-xs text-[#cbd5e1] mt-1 leading-relaxed">
            {mode === 'composer'
              ? 'Assemble the three remembered lines in order from the town notes and speak them aloud at the altar.'
              : formatStoryText(NAMES.finale.choiceSubtitle)}
          </p>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-3">
          {mode === 'choice' && (
            <>
              {/* Option 1: E1 Start the machine */}
              <button
                type="button"
                onClick={() => {
                  setMode('choice');
                  onSelectE1();
                }}
                className="w-full text-left p-4 rounded-xl bg-[#1b2745] hover:bg-[#24345c] border-2 border-[#7aa8e8]/55 hover:border-[#9ec4fa] transition-colors cursor-pointer group"
              >
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-[#273c6b] text-[#9ec4fa] shrink-0">
                    <Train className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm sm:text-base font-black text-[#fff8e7]">
                      {NAMES.finale.optionStartMachine}
                    </div>
                    <div className="text-xs text-[#c7d6ec] mt-0.5 leading-relaxed">
                      {NAMES.finale.optionStartMachineSub}
                    </div>
                  </div>
                </div>
              </button>

              {/* Option 2: E2 Make the wish stay */}
              <button
                type="button"
                onClick={() => {
                  setMode('choice');
                  onSelectE2();
                }}
                className="w-full text-left p-4 rounded-xl bg-[#271e30] hover:bg-[#352642] border-2 border-[#d49268]/50 hover:border-[#ebaa80] transition-colors cursor-pointer group"
              >
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-[#422a3c] text-[#f2b386] shrink-0">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm sm:text-base font-black text-[#fff8e7]">
                      {NAMES.finale.optionKeepWish}
                    </div>
                    <div className="text-xs text-[#dec5cf] mt-0.5 leading-relaxed">
                      {NAMES.finale.optionKeepWishSub}
                    </div>
                  </div>
                </div>
              </button>

              {/* Option 3: E3 Hidden Ending — Say it out loud */}
              <button
                type="button"
                title={NAMES.finale.optionSayItOutLoudTooltip}
                onClick={() => {
                  if (eligible) {
                    setSelectedIds([]);
                    setMode('composer');
                  } else {
                    setMode('missing');
                  }
                }}
                className={`w-full text-left p-4 rounded-xl border-2 transition-colors cursor-pointer ${
                  eligible
                    ? 'bg-[#2a2717] hover:bg-[#3a351e] border-[#f2c844] text-[#fff8e7]'
                    : 'bg-[#151b2b] hover:bg-[#1a2236] border-[#64748b]/40 opacity-60 text-[#cbd5e1]'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`p-2 rounded-lg shrink-0 ${
                      eligible
                        ? 'bg-[#f2c844]/20 text-[#f2c844]'
                        : 'bg-[#1e293b] text-[#94a3b8]'
                    }`}
                  >
                    {eligible ? <Mic className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm sm:text-base font-black">
                        {NAMES.finale.optionSayItOutLoud}
                      </span>
                      <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-black/35 text-[#e9c87a]">
                        Notes {notesCount}/{totalNotes}
                      </span>
                    </div>
                    <div className="text-xs opacity-80 mt-0.5 leading-relaxed">
                      {NAMES.finale.optionSayItOutLoudTooltip}
                    </div>
                  </div>
                </div>
              </button>
            </>
          )}

          {mode === 'missing' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[#1a2238] border border-[#e9c87a]/40 space-y-2.5">
                <div className="flex items-center gap-2 text-[#f2c844] font-black text-sm">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{NAMES.finale.missingVoicesTitle}</span>
                </div>
                <p className="text-xs text-[#d6e0f0] leading-relaxed">
                  {formatStoryText(NAMES.finale.missingVoicesBody)}
                </p>
                <div className="grid grid-cols-3 gap-2 pt-1 text-[11px] font-bold">
                  <div
                    className={`px-2.5 py-2 rounded-lg border ${
                      notesCount >= totalNotes
                        ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-200'
                        : 'bg-slate-900/80 border-slate-700 text-slate-300'
                    }`}
                  >
                    Notes: {notesCount}/{totalNotes}
                  </div>
                  <div
                    className={`px-2.5 py-2 rounded-lg border ${
                      wishUnlocked
                        ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-200'
                        : 'bg-slate-900/80 border-slate-700 text-slate-300'
                    }`}
                  >
                    The Wish: {wishUnlocked ? 'Unlocked' : 'Locked'}
                  </div>
                  <div
                    className={`px-2.5 py-2 rounded-lg border ${
                      hasCassetteRecorder
                        ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-200'
                        : 'bg-slate-900/80 border-slate-700 text-slate-300'
                    }`}
                  >
                    Cassette: {hasCassetteRecorder ? 'Carried' : 'Missing'}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setMode('choice')}
                  className="px-4 py-2 rounded-lg bg-[#243254] hover:bg-[#2f416c] border border-[#94a3b8]/40 text-xs font-black uppercase tracking-wider cursor-pointer"
                >
                  Choose E1 or E2
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('choice');
                    onGoFreeRoam();
                  }}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#f2c844] hover:bg-[#f7d560] text-[#1c1917] text-xs font-black uppercase tracking-wider cursor-pointer"
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>Return Later in Free Roam</span>
                </button>
              </div>
            </div>
          )}

          {mode === 'composer' && (
            <div className="space-y-3">
              {/* 3 Ordered Slots */}
              <div className="p-3 rounded-xl bg-[#0d1324] border border-[#f2c844]/45 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-[0.2em] text-[#f2c844]">
                    Spoken Sequence ({selectedIds.length}/3)
                  </span>
                  {selectedIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedIds([])}
                      className="flex items-center gap-1 text-[11px] font-bold text-[#cbd5e1] hover:text-white cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Clear</span>
                    </button>
                  )}
                </div>

                {[0, 1, 2].map((slotIdx) => {
                  const chosenId = selectedIds[slotIdx];
                  const phrase = phraseBank.find((p) => p.id === chosenId);
                  return (
                    <div
                      key={slotIdx}
                      onClick={() => chosenId && togglePhrase(chosenId)}
                      className={`px-3 py-2 rounded-lg border text-xs flex items-center gap-2.5 ${
                        phrase
                          ? 'bg-[#2a2717] border-[#f2c844]/70 text-[#fff8e7] cursor-pointer hover:bg-[#38331e]'
                          : 'bg-[#141c33] border-dashed border-[#475569] text-[#64748b]'
                      }`}
                    >
                      <span className="w-5 h-5 rounded bg-[#f2c844]/20 text-[#f2c844] font-black text-[11px] flex items-center justify-center shrink-0">
                        {slotIdx + 1}
                      </span>
                      <span className="truncate font-semibold">
                        {phrase ? `"${formatStoryText(phrase.text)}"` : 'Select a remembered line below...'}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Phrase Bank */}
              <div className="grid grid-cols-1 gap-1.5 max-h-[240px] overflow-y-auto pr-1">
                {phraseBank.map((item) => {
                  const idx = selectedIds.indexOf(item.id);
                  const isPicked = idx >= 0;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => togglePhrase(item.id)}
                      className={`w-full text-left px-3 py-2 rounded-lg border text-xs transition-colors cursor-pointer ${
                        isPicked
                          ? 'bg-[#363018] border-[#f2c844] text-[#fff8e7]'
                          : 'bg-[#18223c] hover:bg-[#223052] border-[#334155] text-[#e2e8f0]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold leading-snug">
                          &ldquo;{formatStoryText(item.text)}&rdquo;
                        </span>
                        {isPicked && (
                          <span className="px-1.5 py-0.5 rounded bg-[#f2c844] text-[#1c1917] text-[10px] font-black shrink-0">
                            #{idx + 1}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-[#94a3b8] mt-0.5">
                        Source: {formatStoryText(item.sourceLabel)}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#334155]">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedIds([]);
                    setMode('choice');
                  }}
                  className="px-3.5 py-2 rounded-lg bg-[#1e293b] hover:bg-[#29374f] text-xs font-black uppercase tracking-wider cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={selectedIds.length !== 3}
                  onClick={handleSpeakAloud}
                  className={`flex items-center gap-1.5 px-5 py-2 rounded-lg text-xs font-black uppercase tracking-wider transition-colors ${
                    selectedIds.length === 3
                      ? 'bg-[#f2c844] hover:bg-[#f7d560] text-[#1c1917] cursor-pointer'
                      : 'bg-[#334155] text-[#64748b] cursor-not-allowed'
                  }`}
                >
                  <Check className="w-4 h-4" />
                  <span>Speak Aloud</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
