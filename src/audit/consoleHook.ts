/**
 * READ-ONLY Early Session Console & Error Capture Hook (Section S0).
 * Captures window.onerror, unhandledrejection, console.error, and console.warn
 * verbatim from application boot without altering or swallowing native behavior.
 */

export interface CapturedLogEntry {
  kind: 'window.onerror' | 'unhandledrejection' | 'console.error' | 'console.warn';
  message: string;
  source?: string;
  line?: number;
  col?: number;
  stack?: string;
  count: number;
  firstSeen: string;
  lastSeen: string;
}

class AuditConsoleCapture {
  private installed = false;
  private readonly sessionStartPerf = typeof performance !== 'undefined' ? performance.now() : Date.now();
  private readonly entries = new Map<string, CapturedLogEntry>();
  private readonly rawOrder: string[] = [];
  private origError: ((...args: unknown[]) => void) | null = null;
  private origWarn: ((...args: unknown[]) => void) | null = null;

  public install(): void {
    if (this.installed) return;
    this.installed = true;

    const formatArgs = (args: unknown[]): string =>
      args
        .map((a) => {
          if (typeof a === 'string') return a;
          if (a instanceof Error) return `${a.name}: ${a.message}${a.stack ? `\n${a.stack}` : ''}`;
          try {
            return JSON.stringify(a);
          } catch {
            return String(a);
          }
        })
        .join(' ');

    if (typeof console !== 'undefined') {
      this.origError = console.error.bind(console);
      this.origWarn = console.warn.bind(console);

      console.error = (...args: unknown[]) => {
        this.record('console.error', formatArgs(args));
        this.origError?.(...args);
      };

      console.warn = (...args: unknown[]) => {
        this.record('console.warn', formatArgs(args));
        this.origWarn?.(...args);
      };
    }

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('error', (ev: ErrorEvent) => {
        this.record(
          'window.onerror',
          ev.message || (ev.error ? String(ev.error) : 'Unknown window error'),
          ev.filename,
          ev.lineno,
          ev.colno,
          ev.error instanceof Error ? ev.error.stack : undefined
        );
      });

      window.addEventListener('unhandledrejection', (ev: PromiseRejectionEvent) => {
        const reason = ev.reason;
        const msg =
          reason instanceof Error
            ? `${reason.name}: ${reason.message}`
            : typeof reason === 'string'
              ? reason
              : (() => {
                  try {
                    return JSON.stringify(reason);
                  } catch {
                    return String(reason);
                  }
                })();
        this.record(
          'unhandledrejection',
          msg,
          undefined,
          undefined,
          undefined,
          reason instanceof Error ? reason.stack : undefined
        );
      });
    }
  }

  public record(
    kind: CapturedLogEntry['kind'],
    message: string,
    source?: string,
    line?: number,
    col?: number,
    stack?: string
  ): void {
    const key = `${kind}::${message}::${source ?? ''}:${line ?? ''}`;
    const now = new Date().toISOString();
    const existing = this.entries.get(key);
    if (existing) {
      existing.count += 1;
      existing.lastSeen = now;
    } else {
      this.entries.set(key, {
        kind,
        message,
        source,
        line,
        col,
        stack,
        count: 1,
        firstSeen: now,
        lastSeen: now,
      });
      this.rawOrder.push(key);
    }
  }

  public getEntries(): CapturedLogEntry[] {
    return this.rawOrder
      .map((k) => this.entries.get(k))
      .filter((e): e is CapturedLogEntry => Boolean(e));
  }

  public getCountsByKind(): Record<CapturedLogEntry['kind'], number> {
    const out: Record<CapturedLogEntry['kind'], number> = {
      'window.onerror': 0,
      unhandledrejection: 0,
      'console.error': 0,
      'console.warn': 0,
    };
    for (const e of this.entries.values()) {
      out[e.kind] += e.count;
    }
    return out;
  }

  public getSessionUptimeMs(): number {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    return Math.max(0, Math.round(now - this.sessionStartPerf));
  }
}

export const auditConsoleCapture = new AuditConsoleCapture();
