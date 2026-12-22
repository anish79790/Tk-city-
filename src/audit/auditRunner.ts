/**
 * READ-ONLY Audit Suite Orchestrator — runs sections S0..S14 in order or individually,
 * tracks resumable progress state, and exports per-section .md/.json plus master AUDIT_REPORT.md.
 */
import {
  AUDIT_SECTION_META,
  AuditEngineBridge,
  AuditLogEntry,
  AuditProgressState,
  AuditRunContext,
  AuditSectionId,
  AuditSectionResult,
  PhotoBoothShot,
  buildExecutiveAuditReportMd,
  countSeverities,
  createInitialProgress,
} from './auditTypes';
import { runSectionS0, runSectionS1, runSectionS2, runSectionS3 } from './auditSectionsA';
import { runSectionS4, runSectionS5 } from './auditSectionsB';
import { runSectionS6, runSectionS7, runSectionS8 } from './auditSectionsC';
import {
  runSectionS9,
  runSectionS10,
  runSectionS11,
  runSectionS12,
  runSectionS13,
} from './auditSectionsD';
import { runSectionS14 } from './photoBooth';

const AUDIT_PROGRESS_STORAGE_KEY = 'tsukimidai_audit_progress_v1';

export type AuditRunnerListener = (state: AuditRunnerSnapshot) => void;

export interface AuditRunnerSnapshot {
  running: boolean;
  activeSection: AuditSectionId | null;
  progress01: number;
  progressLabel: string;
  progressState: AuditProgressState;
  results: Partial<Record<AuditSectionId, AuditSectionResult>>;
  logs: AuditLogEntry[];
  photoShots: PhotoBoothShot[];
}

const SECTION_HANDLERS: Record<AuditSectionId, (ctx: AuditRunContext) => Promise<AuditSectionResult>> = {
  S0: runSectionS0,
  S1: runSectionS1,
  S2: runSectionS2,
  S3: runSectionS3,
  S4: runSectionS4,
  S5: runSectionS5,
  S6: runSectionS6,
  S7: runSectionS7,
  S8: runSectionS8,
  S9: runSectionS9,
  S10: runSectionS10,
  S11: runSectionS11,
  S12: runSectionS12,
  S13: runSectionS13,
  S14: runSectionS14,
};

export class AuditRunner {
  private readonly environment: 'browser' | 'node_headless';
  private running = false;
  private activeSection: AuditSectionId | null = null;
  private progress01 = 0;
  private progressLabel = 'Idle';
  private progressState: AuditProgressState;
  private readonly results: Partial<Record<AuditSectionId, AuditSectionResult>> = {};
  private readonly logs: AuditLogEntry[] = [];
  private readonly photoShots: PhotoBoothShot[] = [];
  private readonly listeners = new Set<AuditRunnerListener>();

  constructor(environment: 'browser' | 'node_headless' = typeof window !== 'undefined' ? 'browser' : 'node_headless') {
    this.environment = environment;
    this.progressState = this.loadSavedProgress() ?? createInitialProgress(environment);
  }

  private loadSavedProgress(): AuditProgressState | null {
    if (this.environment !== 'browser' || typeof localStorage === 'undefined') return null;
    try {
      const raw = localStorage.getItem(AUDIT_PROGRESS_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as AuditProgressState;
      if (parsed?.version === 1 && parsed.sections) return parsed;
    } catch {
      // ignore corrupted audit progress
    }
    return null;
  }

  private saveProgress(): void {
    this.progressState.updatedAt = new Date().toISOString();
    if (this.environment === 'browser' && typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(AUDIT_PROGRESS_STORAGE_KEY, JSON.stringify(this.progressState));
      } catch {
        // non-fatal
      }
    }
  }

  public subscribe(fn: AuditRunnerListener): () => void {
    this.listeners.add(fn);
    fn(this.getSnapshot());
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const fn of this.listeners) fn(snap);
  }

  public getSnapshot(): AuditRunnerSnapshot {
    return {
      running: this.running,
      activeSection: this.activeSection,
      progress01: this.progress01,
      progressLabel: this.progressLabel,
      progressState: this.progressState,
      results: { ...this.results },
      logs: [...this.logs],
      photoShots: [...this.photoShots],
    };
  }

  private pushLog(section: AuditSectionId | 'SYSTEM', message: string, level: 'info' | 'warn' | 'error' = 'info'): void {
    this.logs.push({ ts: new Date().toISOString(), section, level, message });
    if (this.logs.length > 400) this.logs.shift();
    this.emit();
  }

  public async runSection(id: AuditSectionId, bridge: AuditEngineBridge | null): Promise<AuditSectionResult> {
    this.running = true;
    this.activeSection = id;
    this.progress01 = 0;
    this.progressLabel = `Running ${id}...`;
    this.emit();

    const ctx: AuditRunContext = {
      environment: this.environment,
      bridge,
      photoShots: this.photoShots,
      log: (sec, msg, lvl) => this.pushLog(sec, msg, lvl),
      onProgress: (frac, detail) => {
        this.progress01 = Math.max(0, Math.min(1, frac));
        this.progressLabel = detail;
        this.emit();
      },
    };

    try {
      const result = await SECTION_HANDLERS[id](ctx);
      this.results[id] = result;
      this.progressState.sections[id] = {
        id: result.id,
        slug: result.slug,
        title: result.title,
        status: result.status,
        why: result.why,
        findings: countSeverities(result.findings),
        completedAt: result.completedAt,
      };
      this.saveProgress();
      this.pushLog(id, `Completed ${id} [${result.status}] in ${result.durationMs} ms (${result.findings.length} findings).`);
      return result;
    } finally {
      this.running = false;
      this.activeSection = null;
      this.progress01 = 1;
      this.progressLabel = `Finished ${id}`;
      this.emit();
    }
  }

  public async runAll(bridge: AuditEngineBridge | null): Promise<Partial<Record<AuditSectionId, AuditSectionResult>>> {
    this.running = true;
    const total = AUDIT_SECTION_META.length;
    this.pushLog('SYSTEM', `Starting full READ-ONLY audit run across ${total} sections (${this.environment})...`);

    try {
      for (let i = 0; i < total; i++) {
        const meta = AUDIT_SECTION_META[i];
        this.activeSection = meta.id;
        this.progress01 = i / total;
        this.progressLabel = `[${i + 1}/${total}] ${meta.id} — ${meta.title}`;
        this.emit();

        const ctx: AuditRunContext = {
          environment: this.environment,
          bridge,
          photoShots: this.photoShots,
          log: (sec, msg, lvl) => this.pushLog(sec, msg, lvl),
          onProgress: (frac, detail) => {
            this.progress01 = (i + frac) / total;
            this.progressLabel = `[${i + 1}/${total}] ${detail}`;
            this.emit();
          },
        };

        const res = await SECTION_HANDLERS[meta.id](ctx);
        this.results[meta.id] = res;
        this.progressState.sections[meta.id] = {
          id: res.id,
          slug: res.slug,
          title: res.title,
          status: res.status,
          why: res.why,
          findings: countSeverities(res.findings),
          completedAt: res.completedAt,
        };
        this.saveProgress();
        this.pushLog(meta.id, `Finished ${meta.id} [${res.status}] (${res.findings.length} findings, ${res.durationMs} ms).`);
      }
    } finally {
      this.running = false;
      this.activeSection = null;
      this.progress01 = 1;
      this.progressLabel = 'Full audit run complete';
      this.emit();
    }
    return { ...this.results };
  }

  public buildMasterReportMarkdown(): string {
    return buildExecutiveAuditReportMd(this.results, this.environment);
  }

  public buildCompleteSingleFileMarkdown(): string {
    const parts: string[] = [this.buildMasterReportMarkdown().trim()];
    for (const meta of AUDIT_SECTION_META) {
      const res = this.results[meta.id];
      if (!res) continue;
      parts.push(`\n\n---\n\n${res.markdown.trim()}`);
    }
    return `${parts.join('')}\n`;
  }
}

export const sharedAuditRunner = new AuditRunner();
