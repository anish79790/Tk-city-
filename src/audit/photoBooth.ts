/**
 * READ-ONLY Section S14 — Photo Booth Capture & Gallery Manifest.
 * Sets fixed cameras and captures WebGL canvas PNGs (max 1280 px wide) named
 * <section>_<id>_<angle>.png:
 * - Each building exterior from 4 angles (front, right, back, left)
 * - Representative rooms from 2 angles (a, b)
 * - Each human character from front/side/back + expression sheet
 * - HUD at 3 viewport tags (2340x1080, 1920x1080, 1280x720)
 * - Prop Gallery overview
 */
import * as THREE from 'three';
import { CHARACTER_ID_LIST } from '../config/characters';
import { LANDMARKS } from '../tsukimidai/config';
import {
  AuditCheckRecord,
  AuditFinding,
  AuditRunContext,
  AuditSectionResult,
  PhotoBoothShot,
  formatSectionMarkdown,
} from './auditTypes';

interface ExteriorCameraTarget {
  id: string;
  center: [number, number, number];
  radius: number;
  height: number;
}

const EXTERIOR_TARGETS: readonly ExteriorCameraTarget[] = [
  { id: 'hub_plateau', center: [LANDMARKS.urayama.shrinePos.x, 16.5, LANDMARKS.urayama.shrinePos.z], radius: 14, height: 5.5 },
  { id: 'house1_nobita', center: [LANDMARKS.nobita.x, 3.2, LANDMARKS.nobita.z], radius: 15, height: 6.2 },
  { id: 'house2_garden', center: [LANDMARKS.shizuka.x, 3.2, LANDMARKS.shizuka.z], radius: 15, height: 6.2 },
  { id: 'house3_store', center: [LANDMARKS.gian.x, 3.2, LANDMARKS.gian.z], radius: 14, height: 6.0 },
  { id: 'house4_mansion', center: [LANDMARKS.suneo.x, 4.0, LANDMARKS.suneo.z], radius: 19, height: 7.5 },
  { id: 'house5_smart', center: [LANDMARKS.dekisugi.x, 3.4, LANDMARKS.dekisugi.z], radius: 15, height: 6.2 },
  { id: 'house6_school', center: [LANDMARKS.school.x, 5.5, LANDMARKS.school.z], radius: 32, height: 11.5 },
  { id: 'train_station', center: [LANDMARKS.railway.stationX, 2.5, LANDMARKS.railway.stationZ], radius: 16, height: 5.5 },
  { id: 'empty_lot', center: [LANDMARKS.emptyLot.x, 1.5, LANDMARKS.emptyLot.z], radius: 14, height: 5.5 },
];

const ANGLES_4: ReadonlyArray<{ name: string; dx: number; dz: number }> = [
  { name: 'front', dx: 0, dz: 1 },
  { name: 'right', dx: 1, dz: 0 },
  { name: 'back', dx: 0, dz: -1 },
  { name: 'left', dx: -1, dz: 0 },
];

const ROOM_SHOT_SPECS: ReadonlyArray<{ houseId: string; roomId: string; camA: [number, number, number]; lookA: [number, number, number]; camB: [number, number, number]; lookB: [number, number, number] }> = [
  { houseId: 'house1', roomId: 'h1_living', camA: [2.2, 1.6, 5.2], lookA: [5.5, 1.1, 2.2], camB: [6.0, 1.6, 2.0], lookB: [2.2, 1.1, 5.0] },
  { houseId: 'house2', roomId: 'h2_parlor', camA: [2.4, 1.6, 5.4], lookA: [6.2, 1.1, 2.4], camB: [6.5, 1.6, 2.4], lookB: [2.4, 1.1, 5.2] },
  { houseId: 'house3', roomId: 'h3_shopfloor', camA: [2.0, 1.6, 2.0], lookA: [6.0, 1.1, 6.0], camB: [8.0, 1.6, 6.2], lookB: [3.0, 1.1, 2.2] },
  { houseId: 'house4', roomId: 'h4_foyer', camA: [4.5, 1.7, 2.2], lookA: [8.5, 1.4, 7.5], camB: [9.5, 1.7, 8.0], lookB: [5.0, 1.3, 2.5] },
  { houseId: 'house5', roomId: 'h5_living', camA: [1.5, 1.6, 4.4], lookA: [4.5, 1.1, 1.5], camB: [4.8, 1.6, 1.4], lookB: [1.6, 1.1, 4.4] },
  { houseId: 'house6', roomId: 'h6_corridor1f', camA: [10.0, 1.7, 3.6], lookA: [26.0, 1.5, 3.6], camB: [32.0, 1.7, 3.6], lookB: [14.0, 1.5, 3.6] },
];

export async function runSectionS14(ctx: AuditRunContext): Promise<AuditSectionResult> {
  const startedAt = new Date().toISOString();
  const t0 = performance.now();
  const checks: AuditCheckRecord[] = [];
  const findings: AuditFinding[] = [];
  const shots: PhotoBoothShot[] = [];

  ctx.log('S14', 'Building Photo Booth capture plan & shooting canvas frames (max 1280 px wide)...');

  const isLive = Boolean(ctx.bridge && ctx.environment === 'browser');

  const captureCurrent = (
    section: string,
    targetId: string,
    angle: string,
    note?: string
  ): PhotoBoothShot => {
    const filename = `${section}_${targetId}_${angle}.png`;
    if (isLive && ctx.bridge) {
      ctx.bridge.renderSingleFrame();
      const dataUrl = ctx.bridge.captureCanvasDataUrl(1280);
      const cw = Math.min(1280, ctx.bridge.renderer.domElement.width || 1280);
      const ch = Math.round(cw * ((ctx.bridge.renderer.domElement.height || 720) / Math.max(1, ctx.bridge.renderer.domElement.width || 1280)));
      return {
        filename,
        section,
        targetId,
        angle,
        width: cw,
        height: ch,
        dataUrl,
        status: dataUrl ? 'captured' : 'untested',
        note: dataUrl ? note : 'Canvas toDataURL returned null',
      };
    }
    return {
      filename,
      section,
      targetId,
      angle,
      width: 1280,
      height: 720,
      dataUrl: null,
      status: 'untested',
      note: 'UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs.',
    };
  };

  try {
    // 1. Building exteriors from 4 angles
    let doneCount = 0;
    const totalPlanned =
      EXTERIOR_TARGETS.length * 4 +
      ROOM_SHOT_SPECS.length * 2 +
      CHARACTER_ID_LIST.length * 3 +
      1 + // expression sheet
      3 + // HUD viewports
      1; // prop gallery

    for (const ext of EXTERIOR_TARGETS) {
      for (const ang of ANGLES_4) {
        doneCount++;
        ctx.onProgress?.(doneCount / totalPlanned, `S14 Exterior ${ext.id} (${ang.name})`);
        if (isLive && ctx.bridge) {
          ctx.bridge.setAuditCameraOverride(
            new THREE.Vector3(
              ext.center[0] + ang.dx * ext.radius,
              ext.center[1] + ext.height,
              ext.center[2] + ang.dz * ext.radius
            ),
            new THREE.Vector3(ext.center[0], ext.center[1], ext.center[2])
          );
          await new Promise((r) => setTimeout(r, 16));
        }
        shots.push(captureCurrent('S3', ext.id, ang.name, `Exterior ${ext.id} (${ang.name})`));
      }
    }

    // 2. Representative interior rooms from 2 angles
    for (const rm of ROOM_SHOT_SPECS) {
      let entered = false;
      if (isLive && ctx.bridge?.enterInteriorForAudit) {
        entered = ctx.bridge.enterInteriorForAudit(rm.houseId);
      }
      for (const [label, camP, lookP] of [
        ['angleA', rm.camA, rm.lookA] as const,
        ['angleB', rm.camB, rm.lookB] as const,
      ]) {
        doneCount++;
        ctx.onProgress?.(doneCount / totalPlanned, `S14 Room ${rm.roomId} (${label})`);
        if (isLive && ctx.bridge && entered) {
          ctx.bridge.setAuditCameraOverride(new THREE.Vector3(...camP), new THREE.Vector3(...lookP));
          await new Promise((r) => setTimeout(r, 16));
        }
        shots.push(captureCurrent('S4', rm.roomId, label, entered ? undefined : 'Interior hook unavailable / headless'));
      }
      if (entered && ctx.bridge?.exitInteriorForAudit) {
        ctx.bridge.exitInteriorForAudit();
      }
    }

    // 3. Human characters front/side/back + expression sheet
    if (isLive && ctx.bridge?.openCharacterGalleryForAudit) {
      ctx.bridge.openCharacterGalleryForAudit();
      await new Promise((r) => setTimeout(r, 32));
    }
    for (const cid of CHARACTER_ID_LIST) {
      for (const ang of ['front', 'side', 'back'] as const) {
        doneCount++;
        ctx.onProgress?.(doneCount / totalPlanned, `S14 Character ${cid} (${ang})`);
        shots.push(captureCurrent('S5', cid, ang, `Character ${cid} ${ang}`));
      }
    }
    doneCount++;
    shots.push(captureCurrent('S5', 'expressions', 'sheet', 'Character expression close-up sheet'));
    if (isLive && ctx.bridge?.closeCharacterGalleryForAudit) {
      ctx.bridge.closeCharacterGalleryForAudit();
    }

    // 4. Prop Gallery overview
    doneCount++;
    if (isLive && ctx.bridge?.openPropGalleryForAudit) {
      ctx.bridge.openPropGalleryForAudit();
      await new Promise((r) => setTimeout(r, 32));
    }
    shots.push(captureCurrent('S4', 'prop_gallery', 'overview', '23-prop standardized FurnitureKit studio'));
    if (isLive && ctx.bridge?.closePropGalleryForAudit) {
      ctx.bridge.closePropGalleryForAudit();
    }

    // 5. HUD viewport reference tags
    for (const vp of ['2340x1080', '1920x1080', '1280x720']) {
      doneCount++;
      shots.push(captureCurrent('S9', 'hud', vp, `HUD snapshot (${vp} reference)`));
    }
  } finally {
    if (isLive && ctx.bridge) {
      ctx.bridge.setAuditCameraOverride(null, null);
    }
  }

  ctx.photoShots.length = 0;
  ctx.photoShots.push(...shots);

  const capturedCount = shots.filter((s) => s.status === 'captured').length;
  checks.push({
    id: 'S14-PHOTOBOOTH',
    name: `Photo Booth capture batch (${shots.length} planned shots, max 1280 px wide)`,
    status: capturedCount === shots.length ? 'PASS' : capturedCount > 0 ? 'WARN' : 'UNTESTED',
    evidence: capturedCount > 0 ? `Captured ${capturedCount}/${shots.length} PNG data URLs ready for Gallery & 400 ms batch download.` : '',
    reason: capturedCount === 0 ? 'Canvas PNG capture requires live browser WebGLRenderer; run S14 in Dev Menu -> Audit Center.' : undefined,
  });

  const mdLines = [
    '| Filename | Section | Target | Angle | Status | Resolution | Note |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...shots.map(
      (s) =>
        `| \`${s.filename}\` | ${s.section} | ${s.targetId} | ${s.angle} | \`${s.status}\` | ${s.width}×${s.height} | ${s.note ?? '—'} |`
    ),
  ];

  const completedAt = new Date().toISOString();
  const base = {
    id: 'S14' as const,
    slug: 'S14_photo_booth',
    title: 'Photo Booth Capture & Gallery Manifest',
    status: (capturedCount === shots.length ? 'done' : 'untested') as 'done' | 'untested',
    why:
      capturedCount === shots.length
        ? `Captured all ${capturedCount} reference screenshots (max 1280 px wide) with 400 ms batch download & manual long-press gallery.`
        : `Manifest generated for all ${shots.length} Photo Booth shots; live PNG rendering requires browser WebGL execution in Audit Center.`,
    startedAt,
    completedAt,
    durationMs: Math.round(performance.now() - t0),
    checks,
    findings,
    data: {
      totalShots: shots.length,
      capturedCount,
      manifest: shots.map(({ dataUrl: _omit, ...rest }) => rest),
    },
  };
  return { ...base, markdown: formatSectionMarkdown(base, mdLines.join('\n')) };
}
