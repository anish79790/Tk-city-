/**
 * Headless Node CLI runner for the READ-ONLY Full Game Audit Suite (S0–S14).
 *
 * Installs a minimal Node-only 2D canvas stub so Three.js procedural CanvasTextures
 * build cleanly in headless Node without pretending to be a browser (globalThis.window
 * remains undefined so browser-GPU/DOM-only checks honestly report UNTESTED).
 *
 * Writes each section's .md and .json plus /audit/progress.json immediately upon
 * completion so long runs are resumable, then emits /audit/AUDIT_REPORT.md.
 */
import fs from 'node:fs';
import path from 'node:path';

function installHeadlessCanvasStub(): void {
  if (typeof globalThis.document !== 'undefined') return;

  const makeGradient = () => ({
    addColorStop: () => {},
  });

  const makeCtx2D = (canvas: { width: number; height: number }) => ({
    canvas,
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    miterLimit: 10,
    font: '10px sans-serif',
    textAlign: 'start',
    textBaseline: 'alphabetic',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    shadowColor: 'rgba(0,0,0,0)',
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    imageSmoothingEnabled: true,
    save: () => {},
    restore: () => {},
    scale: () => {},
    rotate: () => {},
    translate: () => {},
    transform: () => {},
    setTransform: () => {},
    resetTransform: () => {},
    clearRect: () => {},
    fillRect: () => {},
    strokeRect: () => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    bezierCurveTo: () => {},
    quadraticCurveTo: () => {},
    arc: () => {},
    arcTo: () => {},
    ellipse: () => {},
    rect: () => {},
    roundRect: () => {},
    fill: () => {},
    stroke: () => {},
    clip: () => {},
    fillText: () => {},
    strokeText: () => {},
    measureText: (text: string) => ({ width: (text?.length ?? 0) * 6 }),
    createLinearGradient: () => makeGradient(),
    createRadialGradient: () => makeGradient(),
    createConicGradient: () => makeGradient(),
    createPattern: () => ({}),
    drawImage: () => {},
    setLineDash: () => {},
    getLineDash: () => [],
    createImageData: (w: number, h: number) => ({
      width: Math.max(1, w | 0),
      height: Math.max(1, h | 0),
      data: new Uint8ClampedArray(Math.max(1, (w | 0) * (h | 0) * 4)),
    }),
    getImageData: (_x: number, _y: number, w: number, h: number) => ({
      width: Math.max(1, w | 0),
      height: Math.max(1, h | 0),
      data: new Uint8ClampedArray(Math.max(1, (w | 0) * (h | 0) * 4)),
    }),
    putImageData: () => {},
  });

  class StubCanvas {
    public width = 256;
    public height = 256;
    public style: Record<string, string> = {};
    public getContext(kind: string) {
      if (kind === '2d') return makeCtx2D(this);
      return null;
    }
    public toDataURL() {
      return 'data:image/png;base64,';
    }
    public addEventListener() {}
    public removeEventListener() {}
  }

  (globalThis as unknown as Record<string, unknown>).HTMLCanvasElement = StubCanvas;
  (globalThis as unknown as Record<string, unknown>).document = {
    createElement(tag: string) {
      if (tag.toLowerCase() === 'canvas') return new StubCanvas();
      return {
        tagName: tag.toUpperCase(),
        style: {},
        setAttribute: () => {},
        appendChild: () => {},
        removeChild: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
      };
    },
    createElementNS(_ns: string, tag: string) {
      if (tag.toLowerCase() === 'canvas') return new StubCanvas();
      return { tagName: tag.toUpperCase(), style: {} };
    },
    body: {
      appendChild: () => {},
      removeChild: () => {},
    },
  };
}

function refreshLiveCodebaseManifest(): void {
  const rootDir = process.cwd();
  const files: Array<{ path: string; bytes: number }> = [];
  const markers: Array<{ file: string; line: number; tag: string; text: string }> = [];
  const fnMap = new Map<string, Set<string>>();
  const srcTexts: string[] = [];

  const walkDir = (dir: string, relBase: string) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === 'dist') continue;
      const full = path.join(dir, entry.name);
      const rel = `${relBase}/${entry.name}`;
      if (entry.isDirectory()) {
        walkDir(full, rel);
      } else if (entry.isFile()) {
        const stat = fs.statSync(full);
        files.push({ path: rel, bytes: stat.size });
        if (rel.startsWith('src/') && /\.(ts|tsx|css|json)$/.test(rel) && rel !== 'src/audit/codebaseManifest.ts') {
          const text = fs.readFileSync(full, 'utf8');
          srcTexts.push(text);
          if (/\.(ts|tsx)$/.test(rel)) {
            if (!rel.startsWith('src/audit/')) {
              const lines = text.split('\n');
              for (let i = 0; i < lines.length; i++) {
                const m = lines[i].match(/\b(TODO|FIXME|HACK|XXX|PLACEHOLDER|STUB)\b/);
                if (m) {
                  markers.push({
                    file: rel,
                    line: i + 1,
                    tag: m[1],
                    text: lines[i].trim().slice(0, 120),
                  });
                }
              }
            }
            const fnMatches = text.matchAll(/^(?:export\s+)?(?:async\s+)?function\s+([a-zA-Z0-9_]+)\s*\(/gm);
            for (const fm of fnMatches) {
              const name = fm[1];
              if (!fnMap.has(name)) fnMap.set(name, new Set());
              fnMap.get(name)!.add(rel);
            }
          }
        }
      }
    }
  };

  walkDir(path.join(rootDir, 'src'), 'src');
  walkDir(path.join(rootDir, 'public'), 'public');
  files.sort((a, b) => b.bytes - a.bytes);

  const combinedSrc = srcTexts.join('\n');
  const assetFiles = files.filter((f) => /\.(png|jpg|jpeg|webp|svg|glb|gltf|mp3|wav|ogg|woff2?)$/i.test(f.path));
  const unusedAssets = assetFiles.filter((a) => !combinedSrc.includes(path.basename(a.path)));

  const duplicateFunctions = [...fnMap.entries()]
    .filter(([, fset]) => fset.size > 1)
    .map(([name, fset]) => ({ name, files: [...fset].sort() }))
    .sort((a, b) => b.files.length - a.files.length || a.name.localeCompare(b.name));

  const totalBytes = files.reduce((acc, f) => acc + f.bytes, 0);
  const manifest = {
    scannedAt: new Date().toISOString(),
    totalFiles: files.length,
    totalBytes,
    files,
    markers,
    duplicateFunctions,
    assetCount: assetFiles.length,
    unusedAssets,
  };

  const manifestPath = path.resolve(rootDir, 'src', 'audit', 'codebaseManifest.ts');
  const content = `/** Auto-generated READ-ONLY repository scan manifest for Audit Section S13. */\nexport const CODEBASE_MANIFEST = ${JSON.stringify(manifest, null, 2)} as const;\n`;
  fs.writeFileSync(manifestPath, content, 'utf8');
}

async function main(): Promise<void> {
  installHeadlessCanvasStub();
  refreshLiveCodebaseManifest();

  const { AuditRunner } = await import('./auditRunner');
  const { AUDIT_SECTION_META, countSeverities } = await import('./auditTypes');

  const outDir = path.resolve(process.cwd(), 'audit');
  fs.mkdirSync(outDir, { recursive: true });

  const runner = new AuditRunner('node_headless');
  const totals = { S1: 0, S2: 0, S3: 0, S4: 0 };

  console.log(`\n=== FULL GAME READ-ONLY AUDIT (Node Headless) ===`);
  console.log(`Output directory: ${outDir}\n`);

  for (const meta of AUDIT_SECTION_META) {
    const t0 = Date.now();
    process.stdout.write(`[${meta.id}] Running ${meta.title}... `);
    try {
      const result = await runner.runSection(meta.id, null);
      const sev = countSeverities(result.findings);
      totals.S1 += sev.S1;
      totals.S2 += sev.S2;
      totals.S3 += sev.S3;
      totals.S4 += sev.S4;

      // Write section .md and .json immediately
      const mdPath = path.join(outDir, `${result.slug}.md`);
      const jsonPath = path.join(outDir, `${result.slug}.json`);
      fs.writeFileSync(mdPath, result.markdown, 'utf8');
      const { markdown: _omitMd, ...jsonPayload } = result;
      fs.writeFileSync(jsonPath, JSON.stringify(jsonPayload, null, 2), 'utf8');

      // Update resumable progress.json immediately after each section
      const snap = runner.getSnapshot();
      fs.writeFileSync(
        path.join(outDir, 'progress.json'),
        JSON.stringify(snap.progressState, null, 2),
        'utf8'
      );

      console.log(
        `${result.status.toUpperCase()} (${Date.now() - t0} ms | S1:${sev.S1} S2:${sev.S2} S3:${sev.S3} S4:${sev.S4})`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.stack || err.message : String(err);
      console.error(`ERROR in ${meta.id}:\n${msg}`);
      throw err;
    }
  }

  // Write master executive summary AUDIT_REPORT.md
  const masterMd = runner.buildMasterReportMarkdown();
  const masterPath = path.join(outDir, 'AUDIT_REPORT.md');
  fs.writeFileSync(masterPath, masterMd, 'utf8');

  // Write single combined complete report (Executive Summary + S0..S14) to audit/ and public/
  const completeMd = runner.buildCompleteSingleFileMarkdown();
  const completeAuditPath = path.join(outDir, 'FULL_AUDIT_REPORT_COMPLETE.md');
  const completePublicPath = path.resolve(process.cwd(), 'public', 'FULL_AUDIT_REPORT_COMPLETE.md');
  fs.writeFileSync(completeAuditPath, completeMd, 'utf8');
  fs.mkdirSync(path.dirname(completePublicPath), { recursive: true });
  fs.writeFileSync(completePublicPath, completeMd, 'utf8');

  const snap = runner.getSnapshot();
  console.log(`\n=== COMPLETION TABLE ===`);
  console.log(`section | status | why | S1 | S2 | S3 | S4`);
  for (const meta of AUDIT_SECTION_META) {
    const p = snap.progressState.sections[meta.id];
    console.log(
      `${meta.id} | ${p.status} | ${p.why} | ${p.findings.S1} | ${p.findings.S2} | ${p.findings.S3} | ${p.findings.S4}`
    );
  }
  console.log(
    `\nTOTAL FINDINGS: S1=${totals.S1}, S2=${totals.S2}, S3=${totals.S3}, S4=${totals.S4} (sum=${totals.S1 + totals.S2 + totals.S3 + totals.S4})`
  );
  console.log(`Master report written to: ${masterPath} (${masterMd.split(/\s+/).length} words)`);
  console.log(`Complete single-file report written to: ${completeAuditPath} & ${completePublicPath} (${Math.round(Buffer.byteLength(completeMd, 'utf8') / 1024)} KB)\n`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
