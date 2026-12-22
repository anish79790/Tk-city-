/**
 * READ-ONLY Audit Center Dev Modal UI.
 * Features:
 * - "Run all" and per-section "Run" (S0–S14)
 * - Live progress bar & streaming audit log
 * - Copy & Download (.md and .json) per section + master AUDIT_REPORT.md
 * - Photo Booth Gallery tab with thumbnails, filenames, "Download all" (400 ms gap), and manual long-press fallback
 */
import React, { useEffect, useState } from 'react';
import {
  AUDIT_SECTION_META,
  AuditEngineBridge,
  AuditSectionId,
  countSeverities,
} from './auditTypes';
import { AuditRunnerSnapshot, sharedAuditRunner } from './auditRunner';

interface AuditCenterModalProps {
  bridge: AuditEngineBridge | null;
  onClose: () => void;
}

function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadDataUrl(filename: string, dataUrl: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export const AuditCenterModal: React.FC<AuditCenterModalProps> = ({ bridge, onClose }) => {
  const [snap, setSnap] = useState<AuditRunnerSnapshot>(() => sharedAuditRunner.getSnapshot());
  const [tab, setTab] = useState<'sections' | 'findings' | 'photobooth' | 'logs'>('sections');
  const [selectedSection, setSelectedSection] = useState<AuditSectionId>('S0');
  const [toast, setToast] = useState<string | null>(null);
  const [downloadingBatch, setDownloadingBatch] = useState(false);

  useEffect(() => {
    return sharedAuditRunner.subscribe(setSnap);
  }, []);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2400);
  };

  const handleRunAll = () => {
    if (snap.running) return;
    void sharedAuditRunner.runAll(bridge);
  };

  const handleRunSection = (id: AuditSectionId) => {
    if (snap.running) return;
    setSelectedSection(id);
    void sharedAuditRunner.runSection(id, bridge);
  };

  const handleDownloadAllPhotos = async () => {
    const captured = snap.photoShots.filter((s) => s.dataUrl);
    if (captured.length === 0 || downloadingBatch) {
      flash('No captured PNGs yet — run S14 first.');
      return;
    }
    setDownloadingBatch(true);
    try {
      for (let i = 0; i < captured.length; i++) {
        downloadDataUrl(captured[i].filename, captured[i].dataUrl!);
        flash(`Downloading ${i + 1}/${captured.length}: ${captured[i].filename}`);
        await new Promise((r) => setTimeout(r, 400));
      }
      flash(`Downloaded ${captured.length} Photo Booth PNGs.`);
    } finally {
      setDownloadingBatch(false);
    }
  };

  const allFindings = Object.values(snap.results).flatMap((r) => r?.findings ?? []);
  const totalSev = countSeverities(allFindings);
  const activeResult = snap.results[selectedSection];

  return (
    <div className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 select-text">
      <div className="w-full max-w-5xl h-[92dvh] bg-[#0f172a] border border-slate-700 rounded-2xl shadow-2xl text-slate-100 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-[#1e293b] border-b border-slate-700">
          <div>
            <h2 className="text-sm sm:text-base font-black tracking-wide text-amber-300">
              AUDIT CENTER (READ-ONLY)
            </h2>
            <p className="text-[11px] text-slate-400">
              Zero gameplay/save/visual mutations · S1:{totalSev.S1} · S2:{totalSev.S2} · S3:{totalSev.S3} · S4:{totalSev.S4}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={snap.running}
              onClick={handleRunAll}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-black text-white cursor-pointer"
            >
              {snap.running ? `Running ${snap.activeSection ?? ''}...` : 'Run All (S0–S14)'}
            </button>
            <button
              type="button"
              onClick={async () => {
                const md = sharedAuditRunner.buildMasterReportMarkdown();
                const ok = await copyText(md);
                flash(ok ? 'Copied AUDIT_REPORT.md' : 'Clipboard denied — use Download');
              }}
              className="px-2.5 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-600 text-xs font-bold text-white cursor-pointer"
            >
              Copy AUDIT_REPORT.md
            </button>
            <button
              type="button"
              onClick={() => {
                downloadTextFile('AUDIT_REPORT.md', sharedAuditRunner.buildMasterReportMarkdown(), 'text/markdown;charset=utf-8');
                flash('Downloaded AUDIT_REPORT.md');
              }}
              className="px-2.5 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-600 text-xs font-bold text-white cursor-pointer"
            >
              Download Summary (.md)
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  const text =
                    Object.keys(snap.results).length > 0
                      ? sharedAuditRunner.buildCompleteSingleFileMarkdown()
                      : await fetch('/FULL_AUDIT_REPORT_COMPLETE.md').then((r) => {
                          if (!r.ok) throw new Error(`HTTP ${r.status}`);
                          return r.text();
                        });
                  downloadTextFile('TSUKIMIDAI_FULL_AUDIT_REPORT.md', text, 'application/octet-stream');
                  flash('Downloaded TSUKIMIDAI_FULL_AUDIT_REPORT.md');
                } catch {
                  flash('Download failed — try Copy Full Report.');
                }
              }}
              className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-xs font-black text-white cursor-pointer"
            >
              Download Full Report (.md)
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  const text =
                    Object.keys(snap.results).length > 0
                      ? sharedAuditRunner.buildCompleteSingleFileMarkdown()
                      : await fetch('/FULL_AUDIT_REPORT_COMPLETE.md').then((r) => {
                          if (!r.ok) throw new Error(`HTTP ${r.status}`);
                          return r.text();
                        });
                  const ok = await copyText(text);
                  flash(ok ? 'Copied Full Report (Summary + S0–S14) to clipboard' : 'Clipboard blocked — use Download');
                } catch {
                  flash('Could not load report text.');
                }
              }}
              className="px-2.5 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-600 text-xs font-bold text-white cursor-pointer"
            >
              Copy Full Report
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-2.5 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-xs font-bold text-slate-200 cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="px-4 py-2 bg-[#131c31] border-b border-slate-800 flex items-center gap-3">
          <div className="flex-1 h-2 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-amber-400 transition-all duration-150"
              style={{ width: `${Math.round(snap.progress01 * 100)}%` }}
            />
          </div>
          <span className="text-[11px] font-mono text-amber-200 truncate max-w-[55%]">
            {Math.round(snap.progress01 * 100)}% · {snap.progressLabel}
          </span>
        </div>

        {toast && (
          <div className="px-4 py-1.5 bg-amber-900/60 border-b border-amber-500/40 text-amber-100 text-xs font-semibold">
            {toast}
          </div>
        )}

        {/* Tabs */}
        <div className="flex items-center gap-1 px-4 pt-2 border-b border-slate-800 bg-[#0f172a]">
          {(
            [
              ['sections', `Sections (${AUDIT_SECTION_META.length})`],
              ['findings', `Findings (${allFindings.length})`],
              ['photobooth', `Photo Booth (${snap.photoShots.filter((s) => s.dataUrl).length}/${snap.photoShots.length})`],
              ['logs', `Live Log (${snap.logs.length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3 py-1.5 text-xs font-bold rounded-t-lg cursor-pointer ${
                tab === id
                  ? 'bg-[#1e293b] text-amber-300 border-t border-x border-slate-700'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-hidden flex flex-col">
          {tab === 'sections' && (
            <div className="flex-1 grid grid-cols-1 md:grid-cols-12 overflow-hidden">
              {/* Left section list */}
              <div className="md:col-span-5 overflow-y-auto border-r border-slate-800 p-2 space-y-1.5">
                {AUDIT_SECTION_META.map((m) => {
                  const prog = snap.progressState.sections[m.id];
                  const res = snap.results[m.id];
                  const isSel = selectedSection === m.id;
                  const badgeColor =
                    prog.status === 'done'
                      ? 'bg-emerald-900/70 text-emerald-300'
                      : prog.status === 'partial'
                        ? 'bg-amber-900/70 text-amber-300'
                        : 'bg-slate-800 text-slate-400';

                  return (
                    <div
                      key={m.id}
                      onClick={() => setSelectedSection(m.id)}
                      className={`p-2 rounded-lg border cursor-pointer transition ${
                        isSel
                          ? 'bg-slate-800/90 border-amber-400/70'
                          : 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-mono text-xs font-black text-amber-300 mr-1.5">{m.id}</span>
                          <span className="text-xs font-semibold text-slate-100 truncate">{m.title}</span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${badgeColor}`}>
                            {prog.status}
                          </span>
                          <button
                            type="button"
                            disabled={snap.running}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRunSection(m.id);
                            }}
                            className="px-2 py-0.5 rounded bg-sky-700 hover:bg-sky-600 disabled:opacity-40 text-[10px] font-bold text-white cursor-pointer"
                          >
                            Run
                          </button>
                        </div>
                      </div>
                      {res && (
                        <div className="mt-1 flex items-center justify-between text-[10px] font-mono text-slate-400">
                          <span>
                            {res.checks.filter((c) => c.status === 'PASS').length}P /{' '}
                            {res.checks.filter((c) => c.status === 'FAIL').length}F /{' '}
                            {res.checks.filter((c) => c.status === 'WARN').length}W /{' '}
                            {res.checks.filter((c) => c.status === 'UNTESTED').length}U
                          </span>
                          <span>
                            S1:{prog.findings.S1} S2:{prog.findings.S2} S3:{prog.findings.S3} S4:{prog.findings.S4}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Right section preview & exports */}
              <div className="md:col-span-7 flex flex-col overflow-hidden p-3">
                {activeResult ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-800">
                      <div className="text-xs font-bold text-amber-200">
                        {activeResult.id} — {activeResult.title} ({activeResult.durationMs} ms)
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await copyText(activeResult.markdown);
                            flash(ok ? `Copied ${activeResult.slug}.md` : 'Copy failed');
                          }}
                          className="px-2 py-1 rounded bg-slate-700 hover:bg-slate-600 text-[11px] font-bold cursor-pointer"
                        >
                          Copy .md
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadTextFile(`${activeResult.slug}.md`, activeResult.markdown, 'text/markdown;charset=utf-8')}
                          className="px-2 py-1 rounded bg-slate-700 hover:bg-slate-600 text-[11px] font-bold cursor-pointer"
                        >
                          DL .md
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await copyText(JSON.stringify(activeResult, null, 2));
                            flash(ok ? `Copied ${activeResult.slug}.json` : 'Copy failed');
                          }}
                          className="px-2 py-1 rounded bg-slate-700 hover:bg-slate-600 text-[11px] font-bold cursor-pointer"
                        >
                          Copy .json
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadTextFile(`${activeResult.slug}.json`, JSON.stringify(activeResult, null, 2), 'application/json')}
                          className="px-2 py-1 rounded bg-slate-700 hover:bg-slate-600 text-[11px] font-bold cursor-pointer"
                        >
                          DL .json
                        </button>
                      </div>
                    </div>
                    <pre className="flex-1 overflow-auto bg-[#090f1d] border border-slate-800 rounded-lg p-3 text-[11px] font-mono text-slate-200 whitespace-pre-wrap">
                      {activeResult.markdown}
                    </pre>
                  </>
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center text-slate-400 text-xs gap-2">
                    <p>Section {selectedSection} has not been executed in this browser session yet.</p>
                    <button
                      type="button"
                      disabled={snap.running}
                      onClick={() => handleRunSection(selectedSection)}
                      className="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-600 text-white font-bold cursor-pointer"
                    >
                      Run {selectedSection} Now
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'findings' && (
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {allFindings.length === 0 ? (
                <p className="text-xs text-slate-400">No findings recorded yet. Run sections to collect findings.</p>
              ) : (
                allFindings.map((f) => (
                  <div key={f.id} className="p-3 rounded-lg bg-slate-900 border border-slate-800 text-xs space-y-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-black ${
                          f.severity === 'S1'
                            ? 'bg-red-700 text-white'
                            : f.severity === 'S2'
                              ? 'bg-orange-700 text-white'
                              : f.severity === 'S3'
                                ? 'bg-amber-700 text-white'
                                : 'bg-slate-700 text-slate-200'
                        }`}
                      >
                        {f.severity}
                      </span>
                      <span className="font-mono text-amber-300">{f.id}</span>
                      <span className="font-bold text-slate-100">{f.title}</span>
                    </div>
                    <div className="text-slate-300"><strong>Where:</strong> {f.where}</div>
                    <div className="text-slate-400"><strong>Expected:</strong> {f.expected}</div>
                    <div className="text-rose-300"><strong>Actual:</strong> {f.actual}</div>
                    <div className="text-sky-300"><strong>Fix idea (not implemented):</strong> {f.fixIdea}</div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'photobooth' && (
            <div className="flex-1 flex flex-col overflow-hidden p-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-800">
                <div className="text-xs text-slate-300">
                  Max 1280 px wide · Tap any image or long-press thumbnail to save manually if browser blocks multi-download.
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={snap.running}
                    onClick={() => handleRunSection('S14')}
                    className="px-2.5 py-1 rounded bg-sky-700 hover:bg-sky-600 text-xs font-bold text-white cursor-pointer"
                  >
                    Capture S14 Photo Booth
                  </button>
                  <button
                    type="button"
                    disabled={downloadingBatch}
                    onClick={handleDownloadAllPhotos}
                    className="px-2.5 py-1 rounded bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-xs font-bold text-white cursor-pointer"
                  >
                    {downloadingBatch ? 'Downloading (400 ms gap)...' : 'Download All (400 ms gap)'}
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                {snap.photoShots.map((shot) => (
                  <div
                    key={shot.filename}
                    className="p-2 rounded-lg bg-slate-900 border border-slate-800 flex flex-col gap-1"
                  >
                    {shot.dataUrl ? (
                      <a href={shot.dataUrl} download={shot.filename} className="block">
                        <img
                          src={shot.dataUrl}
                          alt={shot.filename}
                          className="w-full aspect-video object-cover rounded border border-slate-700"
                        />
                      </a>
                    ) : (
                      <div className="w-full aspect-video rounded bg-slate-950 border border-slate-800 flex items-center justify-center text-[10px] text-slate-500 text-center p-1">
                        {shot.status}
                      </div>
                    )}
                    <div className="font-mono text-[10px] text-amber-200 truncate" title={shot.filename}>
                      {shot.filename}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'logs' && (
            <div className="flex-1 overflow-y-auto p-3 font-mono text-[11px] bg-[#090f1d] space-y-1">
              {snap.logs.length === 0 ? (
                <div className="text-slate-500">No log entries yet.</div>
              ) : (
                snap.logs.map((l, idx) => (
                  <div
                    key={idx}
                    className={
                      l.level === 'error'
                        ? 'text-rose-400'
                        : l.level === 'warn'
                          ? 'text-amber-300'
                          : 'text-slate-300'
                    }
                  >
                    <span className="text-slate-500">[{l.ts.slice(11, 19)}]</span>{' '}
                    <span className="text-sky-400">[{l.section}]</span> {l.message}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
