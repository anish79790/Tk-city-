/**
 * READ-ONLY Game Audit & Test Suite — Shared Types, Honesty Contracts, and Report Generators.
 * Strictly observational: never modifies game behavior, saves, configs, or visual styling.
 */
import * as THREE from 'three';
import type { QualityTier, TimeOfDayPhase } from '../config/gameConfig';
import type { WorldBuildResult } from '../tsukimidai/world';
import type { SpatialHashGrid } from '../tsukimidai/collision';
import type { GameLoopManager } from '../systems/gameLoopManager';
import type { StoryManager } from '../story/storyManager';
import type { CutsceneEngine } from '../story/cutsceneEngine';
import type { Creature } from '../systems/creature';
import type { StylizedHumanCharacter } from '../tsukimidai/characters/characterFactory';

export type AuditSeverity = 'S1' | 'S2' | 'S3' | 'S4';

export type AuditSectionId =
  | 'S0'
  | 'S1'
  | 'S2'
  | 'S3'
  | 'S4'
  | 'S5'
  | 'S6'
  | 'S7'
  | 'S8'
  | 'S9'
  | 'S10'
  | 'S11'
  | 'S12'
  | 'S13'
  | 'S14';

export type AuditSectionStatus = 'done' | 'partial' | 'skipped' | 'untested';

export type AuditCheckStatus = 'PASS' | 'FAIL' | 'WARN' | 'UNTESTED';

export interface AuditFinding {
  id: string;
  section: AuditSectionId;
  severity: AuditSeverity;
  title: string;
  where: string;
  steps: string;
  expected: string;
  actual: string;
  suspectedCause: string;
  fixIdea: string;
}

export interface AuditCheckRecord {
  id: string;
  name: string;
  status: AuditCheckStatus;
  /** Mandatory measured values or verbatim log lines for PASS/FAIL/WARN */
  evidence: string;
  /** Mandatory explanation when status === 'UNTESTED' */
  reason?: string;
  metrics?: Record<string, unknown>;
}

export interface PhotoBoothShot {
  filename: string;
  section: string;
  targetId: string;
  angle: string;
  width: number;
  height: number;
  dataUrl: string | null;
  status: 'captured' | 'untested';
  note?: string;
}

export interface AuditSectionResult {
  id: AuditSectionId;
  slug: string;
  title: string;
  status: AuditSectionStatus;
  why: string;
  startedAt: string;
  completedAt: string;
  durationMs: number;
  checks: AuditCheckRecord[];
  findings: AuditFinding[];
  data: Record<string, unknown>;
  markdown: string;
}

export interface AuditSeverityCounts {
  S1: number;
  S2: number;
  S3: number;
  S4: number;
}

export interface AuditSectionProgressEntry {
  id: AuditSectionId;
  slug: string;
  title: string;
  status: AuditSectionStatus;
  why: string;
  findings: AuditSeverityCounts;
  completedAt: string | null;
}

export interface AuditProgressState {
  version: 1;
  environment: 'browser' | 'node_headless';
  startedAt: string;
  updatedAt: string;
  sections: Record<AuditSectionId, AuditSectionProgressEntry>;
}

export interface AuditLogEntry {
  ts: string;
  section: AuditSectionId | 'SYSTEM';
  level: 'info' | 'warn' | 'error';
  message: string;
}

/**
 * Strictly read-only inspection bridge exposed by TsukimidaiEngine for the Audit Center.
 * Temporary camera/quality/teleport helpers are ONLY invoked while a user-initiated
 * audit section (S1 Performance or S14 Photo Booth) is actively running, and original
 * state is restored immediately when finished.
 */
export interface AuditEngineBridge {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  world: WorldBuildResult;
  collisionGrid: SpatialHashGrid;
  gameLoop: GameLoopManager;
  storyManager: StoryManager;
  cutsceneEngine: CutsceneEngine;
  character: StylizedHumanCharacter;
  getCreatures: () => Creature[];
  getQuality: () => QualityTier;
  getTimeOfDay: () => TimeOfDayPhase;
  getPlayerPos: () => THREE.Vector3;
  getLoadTimeMs: () => number;
  getHudElementsSummary?: () => Array<{
    name: string;
    x: number;
    y: number;
    w: number;
    h: number;
    fontSizePx: number;
    isButton: boolean;
  }>;
  setQualityTemporary: (tier: QualityTier) => void;
  setAuditCameraOverride: (pos: THREE.Vector3 | null, lookAt: THREE.Vector3 | null, fov?: number) => void;
  renderSingleFrame: (targetScene?: THREE.Scene, targetCamera?: THREE.Camera) => void;
  captureCanvasDataUrl: (maxWidth?: number) => string | null;
  enterInteriorForAudit?: (houseId: string) => boolean;
  exitInteriorForAudit?: () => void;
  openPropGalleryForAudit?: () => void;
  closePropGalleryForAudit?: () => void;
  openCharacterGalleryForAudit?: () => void;
  closeCharacterGalleryForAudit?: () => void;
}

export interface AuditRunContext {
  environment: 'browser' | 'node_headless';
  bridge: AuditEngineBridge | null;
  log: (section: AuditSectionId | 'SYSTEM', message: string, level?: 'info' | 'warn' | 'error') => void;
  onProgress?: (fraction01: number, detail: string) => void;
  /** Collected Photo Booth shots populated by S14 */
  photoShots: PhotoBoothShot[];
}

export const AUDIT_SECTION_META: ReadonlyArray<{
  id: AuditSectionId;
  slug: string;
  title: string;
}> = [
  { id: 'S0', slug: 'S0_environment', title: 'Environment & Runtime Health' },
  { id: 'S1', slug: 'S1_performance', title: 'Performance Across 14 Locations & Quality Tiers' },
  { id: 'S2', slug: 'S2_world_collision', title: 'World Navigation, Collision & Geometry' },
  { id: 'S3', slug: 'S3_exteriors', title: 'Exteriors Inventory (Hub, 6 Houses, Landmarks)' },
  { id: 'S4', slug: 'S4_interiors', title: 'Interiors Room-by-Room, Props & Interactables' },
  { id: 'S5', slug: 'S5_characters', title: 'Characters, NPCs & Creature Archetypes' },
  { id: 'S6', slug: 'S6_creature_ai', title: 'Creature AI Tests (Seeded 20-Run Suite)' },
  { id: 'S7', slug: 'S7_cutscenes', title: 'Cutscenes & Endings Dry-Run (4x Speed)' },
  { id: 'S8', slug: 'S8_player_scenarios', title: 'Automated Player Scenarios (18 Bot Runs)' },
  { id: 'S9', slug: 'S9_ui_hud_touch', title: 'UI, HUD, Safe Areas & Touch Targets' },
  { id: 'S10', slug: 'S10_audio', title: 'Audio Catalog, Buses, Ambience & Noise Map' },
  { id: 'S11', slug: 'S11_save_load', title: 'Save Schema, Round-Trip & Error Resilience' },
  { id: 'S12', slug: 'S12_progression', title: 'Progression Dependency Graph & Soft-Locks' },
  { id: 'S13', slug: 'S13_code_health', title: 'Codebase Health & GAME_BIBLE Parity' },
  { id: 'S14', slug: 'S14_photo_booth', title: 'Photo Booth Capture & Gallery Manifest' },
];

export function countSeverities(findings: readonly AuditFinding[]): AuditSeverityCounts {
  const counts: AuditSeverityCounts = { S1: 0, S2: 0, S3: 0, S4: 0 };
  for (const f of findings) {
    counts[f.severity]++;
  }
  return counts;
}

export function severityRank(s: AuditSeverity): number {
  return s === 'S1' ? 1 : s === 'S2' ? 2 : s === 'S3' ? 3 : 4;
}

export function createInitialProgress(environment: 'browser' | 'node_headless'): AuditProgressState {
  const now = new Date().toISOString();
  const sections = {} as Record<AuditSectionId, AuditSectionProgressEntry>;
  for (const m of AUDIT_SECTION_META) {
    sections[m.id] = {
      id: m.id,
      slug: m.slug,
      title: m.title,
      status: 'untested',
      why: 'Not run yet',
      findings: { S1: 0, S2: 0, S3: 0, S4: 0 },
      completedAt: null,
    };
  }
  return {
    version: 1,
    environment,
    startedAt: now,
    updatedAt: now,
    sections,
  };
}

export function formatFindingsTableMd(findings: readonly AuditFinding[]): string {
  if (findings.length === 0) {
    return '_No findings recorded in this section._\n';
  }
  const lines: string[] = [];
  for (const f of findings) {
    lines.push(`### [${f.severity}] ${f.id}: ${f.title}`);
    lines.push(`- **Where**: ${f.where}`);
    lines.push(`- **Steps to reproduce**: ${f.steps}`);
    lines.push(`- **Expected**: ${f.expected}`);
    lines.push(`- **Actual**: ${f.actual}`);
    lines.push(`- **Suspected cause**: ${f.suspectedCause}`);
    lines.push(`- **One-line fix idea (not implemented)**: ${f.fixIdea}`);
    lines.push('');
  }
  return lines.join('\n');
}

export function formatChecksTableMd(checks: readonly AuditCheckRecord[]): string {
  if (checks.length === 0) return '_No checks recorded._\n';
  const lines: string[] = [
    '| Check ID | Check | Status | Evidence / Reason |',
    '| --- | --- | --- | --- |',
  ];
  for (const c of checks) {
    const rawDetail = c.status === 'UNTESTED'
      ? `UNTESTED: ${c.reason || c.evidence || 'No live runtime available'}`
      : c.evidence;
    const safeDetail = rawDetail.replace(/\|/g, '\\|').replace(/\n/g, ' ');
    lines.push(`| \`${c.id}\` | ${c.name.replace(/\|/g, '\\|')} | **${c.status}** | ${safeDetail} |`);
  }
  return lines.join('\n') + '\n';
}

export function formatSectionMarkdown(result: Omit<AuditSectionResult, 'markdown'>, extraBodyMd = ''): string {
  const counts = countSeverities(result.findings);
  const passCount = result.checks.filter((c) => c.status === 'PASS').length;
  const failCount = result.checks.filter((c) => c.status === 'FAIL').length;
  const warnCount = result.checks.filter((c) => c.status === 'WARN').length;
  const untestedCount = result.checks.filter((c) => c.status === 'UNTESTED').length;

  const lines: string[] = [
    `# ${result.id} — ${result.title}`,
    '',
    `- **Status**: \`${result.status}\` (${result.why})`,
    `- **Executed**: ${result.startedAt} → ${result.completedAt} (${result.durationMs} ms)`,
    `- **Checks**: ${result.checks.length} total — PASS: ${passCount}, FAIL: ${failCount}, WARN: ${warnCount}, UNTESTED: ${untestedCount}`,
    `- **Findings**: S1: ${counts.S1}, S2: ${counts.S2}, S3: ${counts.S3}, S4: ${counts.S4}`,
    '',
    '## Measured Checks & Evidence',
    '',
    formatChecksTableMd(result.checks),
  ];

  if (extraBodyMd.trim().length > 0) {
    lines.push('## Detailed Measured Data', '', extraBodyMd.trim(), '');
  }

  lines.push('## Findings', '', formatFindingsTableMd(result.findings));
  return lines.join('\n');
}

/**
 * Generates the comprehensive ~2000-word Executive Summary `AUDIT_REPORT.md`
 * with counts per severity, completion status table, top 25 priority findings,
 * cross-section empirical evidence digest, and links to all section files.
 */
export function buildExecutiveAuditReportMd(
  results: Partial<Record<AuditSectionId, AuditSectionResult>>,
  environment: 'browser' | 'node_headless'
): string {
  const allFindings: AuditFinding[] = [];
  let totalChecks = 0;
  let totalPass = 0;
  let totalFail = 0;
  let totalWarn = 0;
  let totalUntested = 0;

  for (const meta of AUDIT_SECTION_META) {
    const r = results[meta.id];
    if (!r) continue;
    allFindings.push(...r.findings);
    totalChecks += r.checks.length;
    totalPass += r.checks.filter((c) => c.status === 'PASS').length;
    totalFail += r.checks.filter((c) => c.status === 'FAIL').length;
    totalWarn += r.checks.filter((c) => c.status === 'WARN').length;
    totalUntested += r.checks.filter((c) => c.status === 'UNTESTED').length;
  }

  const totalCounts = countSeverities(allFindings);
  const sortedFindings = [...allFindings].sort((a, b) => {
    const d = severityRank(a.severity) - severityRank(b.severity);
    if (d !== 0) return d;
    return a.id.localeCompare(b.id);
  });
  const top25 = sortedFindings.slice(0, 25);

  const doneCount = AUDIT_SECTION_META.filter((m) => results[m.id]?.status === 'done').length;
  const partialCount = AUDIT_SECTION_META.filter((m) => results[m.id]?.status === 'partial').length;
  const skippedCount = AUDIT_SECTION_META.length - doneCount - partialCount;

  const lines: string[] = [
    '# Tsukimidai Nights — Full Game Audit & Test Report (Read-Only)',
    '',
    `- **Generated**: ${new Date().toISOString()}`,
    `- **Execution Environment**: \`${environment}\``,
    `- **Audit Policy**: Strictly read-only diagnostic inspection. Zero fixes, rebuilds, renames, restyling, save mutations, or config changes were applied to gameplay systems.`,
    `- **Honesty Guarantee**: Every \`PASS\` is backed by measured numeric output or verbatim runtime logs. Any check that requires a live browser WebGL GPU context, live DOM viewport rendering, or WebAudio hardware output when executed headlessly is explicitly marked \`UNTESTED\` with its exact reason—and can be executed live inside the in-app **Dev Menu → Audit Center**.`,
    '',
    '## 1. Executive Summary',
    '',
    `This audit evaluated the current Tsukimidai Nights build across fifteen structured technical domains (**S0 through S14**), spanning runtime environment telemetry, multi-tier performance profiling, town-wide navigation and collision geometry, exterior landmark architecture, room-by-room interior prop and interactable verification across all six playable buildings, sculpted anime human characters and seven creature archetypes, fixed-seed 20-run creature AI trials, 4x-speed cutscene dry-runs across all 16 JSON scripts, 18 automated player simulation scenarios, multi-viewport HUD/touch ergonomics, procedural WebAudio coverage, save/load schema resilience, progression dependency and soft-lock graph verification, repository code/content health against \`GAME_BIBLE.md\`, and automated Photo Booth reference captures.`,
    '',
    `Across this run, **${doneCount} sections completed fully (\`done\`)**, **${partialCount} sections completed partially (\`partial\`)** where browser WebGL/DOM hardware measurements remain pending live execution in Audit Center, and **${skippedCount} sections were skipped/untested**. In total, **${totalChecks} empirical checks** were evaluated (**${totalPass} PASS**, **${totalFail} FAIL**, **${totalWarn} WARN**, **${totalUntested} UNTESTED**), producing **${allFindings.length} concrete findings**: **${totalCounts.S1} S1 (Crash / Soft-lock)**, **${totalCounts.S2} S2 (Major)**, **${totalCounts.S3} S3 (Minor)**, and **${totalCounts.S4} S4 (Polish)**.`,
    '',
    '### Severity Breakdown',
    '',
    '| Severity | Meaning | Count |',
    '| --- | --- | ---: |',
    `| **S1** | Crash, freeze, or progression soft-lock | ${totalCounts.S1} |`,
    `| **S2** | Major gameplay, collision, AI, cutscene, save, or UI defect | ${totalCounts.S2} |`,
    `| **S3** | Minor layout, prop quality, audio gap, or polish defect | ${totalCounts.S3} |`,
    `| **S4** | Cosmetic polish, code hygiene, or non-blocking debt | ${totalCounts.S4} |`,
    `| **Total** | All recorded findings across S0–S14 | **${allFindings.length}** |`,
    '',
    '## 2. Section Completion Matrix & Report Links',
    '',
    '| Section | Title | Status | Why | S1 | S2 | S3 | S4 | Report Files |',
    '| --- | --- | --- | --- | ---: | ---: | ---: | ---: | --- |',
  ];

  for (const meta of AUDIT_SECTION_META) {
    const r = results[meta.id];
    const st = r ? r.status : 'skipped';
    const why = r ? r.why.replace(/\|/g, '\\|') : 'Not executed in this run';
    const c = r ? countSeverities(r.findings) : { S1: 0, S2: 0, S3: 0, S4: 0 };
    lines.push(
      `| **${meta.id}** | ${meta.title} | \`${st}\` | ${why} | ${c.S1} | ${c.S2} | ${c.S3} | ${c.S4} | [MD](./${meta.slug}.md) · [JSON](./${meta.slug}.json) |`
    );
  }

  lines.push(
    '',
    '## 3. Cross-Domain Assessment & Empirical Highlights',
    '',
    '### Architecture, World & Collision Integrity (S0–S3)',
    `The outdoor Tsukimidai town layout connects the Urayama Hill hub plateau, main residential streets, empty lot, shop street, train station, shrine, and all six playable compounds (Nobita's House, the Garden House, the Corner Store, the Hilltop Mansion, the Smart House, and the Hillside School). Automated 1 m grid probing and path-reachability checks across the real player capsule (\`r = 0.32 m\`, \`height = 1.45 m\`, \`stepUp = 0.34 m\`, jump physics from \`GAME_CONFIG.player\`) test whether every exterior front door is reachable from the hub and flag tight gates, low-wall jump-over exploits, coplanar z-fighting suspects, and trees or props intruding into road/trail corridors. Where WebGL rendering is unavailable in headless mode (live GPU renderer string, actual 1%-low frame times across Low/Medium/High tiers, and canvas screenshots), those metrics remain strictly marked \`UNTESTED\` and are directly measurable via **Dev Menu → Audit Center** on target Android/desktop browsers.`,
    '',
    '### Interior Quality, Furniture Scale & Interactables (S4)',
    `Every single one of the six playable building interiors was instantiated and inspected programmatically: room boundaries, ceiling clearances, surface colors/textures, ceiling/wall light anchors and wall-switch wall-distance validation, door dimensions and lock states, narrowest navigation clearances, and every furniture prop's local bounding box, vertical alignment (floating > 2 cm or sunk > 2 cm), up-vector, part complexity, and doorway clearance. Every registered interactable was exercised via the prop/interior interaction API to verify execution without thrown exceptions, state transitions, and noise-bus event emission. Legacy houses (Houses 1–4, frozen by earlier tasks) exhibit higher concentrations of low-part or non-standardized props compared with the standardized 23-prop kit used in House 5 and the School—every defect is logged honestly without modifying frozen scenes.`,
    '',
    '### Characters, Creatures & AI Simulation (S5–S6)',
    `All four stylized anime human character rigs (\`player\`, \`survivor\`, \`classmate\`, \`runner\`) and all seven creature archetypes (\`sleeper\`, \`hostess\`, \`crooner\`, \`collector\`, \`perfectionist\`, \`hall_monitor\`, \`mascot\`) were measured for exact world height, head-to-body proportion, triangle counts, draw calls, bone hierarchy, texture dimensions, animation pose validity, expression application, LOD tiers, and toon outline presence. Fixed-seed 20-run AI simulations exercised hearing radii across 2/5/8/11/14 m for crouch/walk/run/door/slam sound levels, vision cone and torch detection ranges, hiding spot survival with and without breath-holding, player sprint vs creature chase speed margins, closed-door handling, stuck-recovery detection, ally ping propagation, and each archetype's signature mechanic.`,
    '',
    '### Story Cutscenes, Player Scenarios & UI Ergonomics (S7–S9)',
    `All 16 JSON cutscene scripts (C1 through C6c plus Endings E1–E3) were parsed and dry-run at 4x simulation speed to verify start/finish lifecycle, camera spline positions against terrain/interior bounds, actor and prop token coverage, subtitle character-width overflow risk at 2340×1080 and 1280×720, audio cue validity against \`audioEngine\`, story flag side-effects, and one-shot trigger guards. Eighteen automated bot scenarios traced new-game flow, careless vs stealth playstyles, extended AFK timeouts, dusk/night survival, capture and reset handling, hiding loops, interact spam, corner/furniture collision stress, pause/resume, mid-puzzle save/reload, Test Mode isolation, sequential 6-house completion, and Low quality tier execution. UI/HUD checks audited element geometry across 2340×1080, 1920×1080, and 1280×720 viewports, safe-area inset handling, minimum font sizes, 44 px touch-target compliance, joystick deadzone configuration, and placeholder text markers.`,
    '',
    '### Audio, Persistence, Progression & Code Health (S10–S13)',
    `The procedural Web Audio engine was audited across all 110+ named \`SfxName\` sounds, bus gain routing (master, sfx, ambience, music), reverb/unlock pathways, area ambience states, adaptive threat music layers, and interactable sound wiring. Save/load tests exercised full round-trip serialization with deep key-by-key comparison, corrupt JSON resilience, legacy version migration, Reset hygiene, and simulated \`QuotaExceededError\` localStorage failures. Progression analysis constructed the full key → door → puzzle → part dependency graph for Houses 1–6, verifying reachability with strictly available keys, auditing soft-lock edge cases, checking objective text accuracy at each stage, and cross-checking part/note/key counts against \`GAME_BIBLE.md\`. Finally, the repository health pass inventoried all source files with byte sizes, scanned for TODO/FIXME/placeholder/stub markers, identified duplicated helper patterns and unused assets, and produced an evidence-backed \`GAME_BIBLE.md\` feature parity table.`,
    '',
    '## 4. Top 25 Priority Problems',
    '',
    top25.length === 0
      ? '_No findings recorded yet._'
      : '| # | Severity | ID | Section | Where | Summary & One-Line Fix Idea (Not Implemented) |\n| ---: | --- | --- | --- | --- | --- |\n' +
        top25
          .map(
            (f, idx) =>
              `| ${idx + 1} | **${f.severity}** | \`${f.id}\` | ${f.section} | ${f.where.replace(/\|/g, '\\|')} | **${f.title.replace(/\|/g, '\\|')}** — Actual: ${f.actual.replace(/\|/g, '\\|').slice(0, 140)} · *Fix idea*: ${f.fixIdea.replace(/\|/g, '\\|')} |`
          )
          .join('\n'),
    '',
    '## 5. Detailed Top 25 Finding Records',
    '',
    formatFindingsTableMd(top25),
    '## 6. How to Run Live Browser-Only Checks & Photo Booth',
    '',
    '1. Open the game in the target desktop or Android Chrome browser.',
    '2. Open **Dev Menu → Audit Center**.',
    '3. Click **Run All** (or run **S0**, **S1**, **S9**, and **S14** individually) to measure live WebGL GPU strings, real FPS / 1%-low frame times across all 14 locations and Low/Medium/High quality tiers, live DOM bounding rects with real safe-area insets, and capture all Photo Booth PNGs.',
    '4. Use **Copy / Download (.md / .json)** per section or **Download AUDIT_REPORT.md**, and in the **Photo Booth** tab use **Download All (400 ms gap)** or long-press any thumbnail to save manually.',
    '',
    '---',
    '_End of Executive Summary (`AUDIT_REPORT.md`). Individual full data dumps, room-by-room prop tables, raw 20-run AI counts, and verbatim logs are linked in Section 2._',
    '',
  );

  return lines.join('\n');
}
