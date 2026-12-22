import React from 'react';
import { Award, Clock, EyeOff, FileText, Film, Moon, ShieldAlert, Sparkles, Volume2 } from 'lucide-react';
import type { EndingStatsReport } from '../systems/gameLoopManager';

interface EndingStatsModalProps {
  report: EndingStatsReport | null;
  onWatchCredits: () => void;
}

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const EndingStatsModal: React.FC<EndingStatsModalProps> = ({
  report,
  onWatchCredits,
}) => {
  if (!report) return null;

  const rankColors: Record<'S' | 'A' | 'B', string> = {
    S: 'bg-[#f2c844] text-[#1c1917] border-[#fff3c4]',
    A: 'bg-[#7aa8e8] text-[#0f172a] border-[#dbeafe]',
    B: 'bg-[#cbd5e1] text-[#0f172a] border-[#f1f5f9]',
  };

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#080c18]/90 p-4 pointer-events-auto"
    >
      <div className="w-full max-w-[540px] max-h-[92dvh] flex flex-col rounded-2xl bg-[#11182c] border-2 border-[#d4af68]/70 shadow-[0_24px_64px_rgba(0,0,0,0.75)] text-[#f5efe0] overflow-hidden">
        {/* Top Banner */}
        <div className="px-5 py-4 bg-gradient-to-r from-[#1a2444] via-[#24325c] to-[#1a2444] border-b border-[#d4af68]/40 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-[10px] font-black uppercase tracking-[0.25em] text-[#e9c87a]">
              {report.endingTag}
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-[#fff8e7] leading-tight truncate">
              {report.endingTitle}
            </h2>
          </div>
          <div
            className={`w-14 h-14 rounded-xl border-2 flex flex-col items-center justify-center shrink-0 shadow-lg ${rankColors[report.rank]}`}
          >
            <span className="text-[9px] font-black uppercase tracking-widest leading-none opacity-75">
              Rank
            </span>
            <span className="text-2xl font-black leading-none mt-0.5">{report.rank}</span>
          </div>
        </div>

        {/* Stats Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="p-3 rounded-xl bg-[#18223d] border border-[#334155]">
              <div className="flex items-center gap-1.5 text-[#94a3b8] text-[10px] uppercase font-black">
                <Clock className="w-3.5 h-3.5 text-[#f2c844]" />
                <span>Time Played</span>
              </div>
              <div className="text-base font-mono font-black text-[#fff8e7] mt-1">
                {formatDuration(report.stats.timePlayedSec)}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#18223d] border border-[#334155]">
              <div className="flex items-center gap-1.5 text-[#94a3b8] text-[10px] uppercase font-black">
                <Moon className="w-3.5 h-3.5 text-[#9ec4fa]" />
                <span>Nights Survived</span>
              </div>
              <div className="text-base font-mono font-black text-[#fff8e7] mt-1">
                {report.stats.nightsSurvived}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#18223d] border border-[#334155]">
              <div className="flex items-center gap-1.5 text-[#94a3b8] text-[10px] uppercase font-black">
                <ShieldAlert className="w-3.5 h-3.5 text-[#f87171]" />
                <span>Times Caught</span>
              </div>
              <div className="text-base font-mono font-black text-[#fff8e7] mt-1">
                {report.stats.timesCaught}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#18223d] border border-[#334155]">
              <div className="flex items-center gap-1.5 text-[#94a3b8] text-[10px] uppercase font-black">
                <FileText className="w-3.5 h-3.5 text-[#e9c87a]" />
                <span>Notes Found</span>
              </div>
              <div className="text-base font-mono font-black text-[#fff8e7] mt-1">
                {report.notesFound}/{report.notesTotal}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#18223d] border border-[#334155]">
              <div className="flex items-center gap-1.5 text-[#94a3b8] text-[10px] uppercase font-black">
                <EyeOff className="w-3.5 h-3.5 text-[#86efac]" />
                <span>Hiding Spots</span>
              </div>
              <div className="text-base font-mono font-black text-[#fff8e7] mt-1">
                {report.stats.hidingSpotsUsed}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#18223d] border border-[#334155]">
              <div className="flex items-center gap-1.5 text-[#94a3b8] text-[10px] uppercase font-black">
                <Volume2 className="w-3.5 h-3.5 text-[#fbbf24]" />
                <span>Distractions</span>
              </div>
              <div className="text-base font-mono font-black text-[#fff8e7] mt-1">
                {report.stats.distractionsUsed}
              </div>
            </div>
          </div>

          {/* Collection Progress */}
          <div className="p-3.5 rounded-xl bg-[#0e1528] border border-[#d4af68]/35 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-black">
              <span className="flex items-center gap-1.5 uppercase tracking-wider text-[#e9c87a]">
                <Award className="w-4 h-4" />
                <span>Collection Progress</span>
              </span>
              <span className="font-mono text-[#f2c844]">{report.collectionPercent}%</span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-[#1e293b] overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#d4af68] to-[#f2c844] transition-all"
                style={{ width: `${Math.min(100, Math.max(0, report.collectionPercent))}%` }}
              />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-[11px] font-bold text-[#cbd5e1]">
              <div>Notes: {report.notesFound}/{report.notesTotal}</div>
              <div>Creatures: {report.creaturesFound}/{report.creaturesTotal}</div>
              <div>Endings: {report.endingsFound}/{report.endingsTotal}</div>
              <div>Cutscenes: {report.cutscenesFound}/{report.cutscenesTotal}</div>
            </div>
            <div className="text-[10px] text-[#94a3b8]">
              Security alarms triggered: {report.stats.alarmsTriggered}
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={onWatchCredits}
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#f2c844] hover:bg-[#f7d560] text-[#1c1917] font-black text-sm uppercase tracking-wider shadow-lg cursor-pointer"
            >
              <Film className="w-4 h-4" />
              <span>Watch Credits</span>
              <Sparkles className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
