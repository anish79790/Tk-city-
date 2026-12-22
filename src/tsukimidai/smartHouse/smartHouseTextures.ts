import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  return [c, ctx];
}

function finalizeTex(canvas: HTMLCanvasElement, rx = 1, ry = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.needsUpdate = true;
  return tex;
}

export interface SmartHouseTextureBundle {
  whitePlaster: THREE.CanvasTexture | null;
  navyRoof: THREE.CanvasTexture | null;
  lightOakFloor: THREE.CanvasTexture | null;
  labTileFloor: THREE.CanvasTexture | null;
  basementConcrete: THREE.CanvasTexture | null;
  kitchenTile: THREE.CanvasTexture | null;
  starChart: THREE.CanvasTexture | null;
  timetable: THREE.CanvasTexture | null;
  certificatesWall: THREE.CanvasTexture | null;
  smartPanelScreen: THREE.CanvasTexture | null;
  intercomScreen: THREE.CanvasTexture | null;
  examMath: THREE.CanvasTexture | null;
  examScience: THREE.CanvasTexture | null;
  examHistory: THREE.CanvasTexture | null;
  dispose: () => void;
}

export function createSmartHouseTextures(): SmartHouseTextureBundle {
  const created: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture | null): THREE.CanvasTexture | null => {
    if (t) created.push(t);
    return t;
  };

  // 1. Crisp modern architectural white stucco/panel siding
  const whitePlaster = track((() => {
    const pair = makeCanvas(256, 256);
    if (!pair) return null;
    const [c, ctx] = pair;
    ctx.fillStyle = '#f5f7fa';
    ctx.fillRect(0, 0, 256, 256);
    // Subtle architectural panel joints
    ctx.strokeStyle = 'rgba(170, 184, 204, 0.35)';
    ctx.lineWidth = 2;
    for (let y = 64; y < 256; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(180, 194, 212, 0.2)';
    for (let x = 128; x < 256; x += 128) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 256);
      ctx.stroke();
    }
    // Fine matte plaster grain
    for (let i = 0; i < 400; i++) {
      const px = (i * 53) % 256;
      const py = (i * 97) % 256;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(215,222,232,0.22)' : 'rgba(255,255,255,0.4)';
      ctx.fillRect(px, py, 2, 2);
    }
    return finalizeTex(c, 3, 2);
  })());

  // 2. Dark navy standing-seam modern roof
  const navyRoof = track((() => {
    const pair = makeCanvas(256, 256);
    if (!pair) return null;
    const [c, ctx] = pair;
    ctx.fillStyle = '#1f3252';
    ctx.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 32) {
      ctx.fillStyle = '#15243d';
      ctx.fillRect(x, 0, 4, 256);
      ctx.fillStyle = '#2d4670';
      ctx.fillRect(x + 4, 0, 3, 256);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    for (let y = 0; y < 256; y += 64) {
      ctx.fillRect(0, y, 256, 2);
    }
    return finalizeTex(c, 4, 3);
  })());

  // 3. Light modern Japanese oak wood flooring
  const lightOakFloor = track((() => {
    const pair = makeCanvas(256, 256);
    if (!pair) return null;
    const [c, ctx] = pair;
    ctx.fillStyle = '#dfd0b8';
    ctx.fillRect(0, 0, 256, 256);
    const plankH = 32;
    const tones = ['#e4d5be', '#d9c7ab', '#e1d1b8', '#d5c1a3'];
    for (let row = 0; row < 8; row++) {
      ctx.fillStyle = tones[row % tones.length];
      ctx.fillRect(0, row * plankH, 256, plankH - 1);
      ctx.fillStyle = '#baa586';
      ctx.fillRect(0, row * plankH + plankH - 1, 256, 1);
      const joint = ((row * 91) % 190) + 28;
      ctx.fillRect(joint, row * plankH, 1, plankH);
    }
    return finalizeTex(c, 4, 4);
  })());

  // 4. Clean clinical Home Lab epoxy tile
  const labTileFloor = track((() => {
    const pair = makeCanvas(256, 256);
    if (!pair) return null;
    const [c, ctx] = pair;
    ctx.fillStyle = '#e7eef4';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#c5d2de';
    ctx.lineWidth = 2;
    for (let p = 0; p < 256; p += 64) {
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(256, p);
      ctx.stroke();
    }
    return finalizeTex(c, 3, 3);
  })());

  // 5. Basement brushed concrete
  const basementConcrete = track((() => {
    const pair = makeCanvas(256, 256);
    if (!pair) return null;
    const [c, ctx] = pair;
    ctx.fillStyle = '#8b929a';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 650; i++) {
      const px = (i * 73) % 256;
      const py = (i * 41) % 256;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(65,70,76,0.22)' : 'rgba(175,182,190,0.2)';
      ctx.fillRect(px, py, 3, 2);
    }
    ctx.strokeStyle = 'rgba(60,65,72,0.35)';
    ctx.strokeRect(1, 1, 126, 126);
    ctx.strokeRect(128, 128, 126, 126);
    return finalizeTex(c, 3, 3);
  })());

  // 6. Kitchen & wet-room matte porcelain tile
  const kitchenTile = track((() => {
    const pair = makeCanvas(256, 256);
    if (!pair) return null;
    const [c, ctx] = pair;
    ctx.fillStyle = '#eef1f4';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#cfd7df';
    ctx.lineWidth = 2;
    for (let p = 0; p < 256; p += 64) {
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(256, p);
      ctx.stroke();
    }
    return finalizeTex(c, 3, 3);
  })());

  // 7. Library Star Chart (shows Vega-5 · Az 135° / El 42° clearly!)
  const starChart = track((() => {
    const pair = makeCanvas(512, 384);
    if (!pair) return null;
    const [c, ctx] = pair;
    ctx.fillStyle = '#0d1a33';
    ctx.fillRect(0, 0, 512, 384);
    ctx.strokeStyle = 'rgba(120, 180, 255, 0.25)';
    ctx.lineWidth = 1.5;
    for (let r = 45; r <= 165; r += 40) {
      ctx.beginPath();
      ctx.arc(256, 175, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Constellation lines
    const pts = [
      [140, 130],
      [205, 110],
      [275, 148],
      [335, 118],
      [310, 205],
      [230, 225],
    ];
    ctx.strokeStyle = '#6ec4ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
    pts.forEach(([x, y]) => {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
    });
    // Target Star: Vega-5
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(335, 118, 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(335, 118, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('NIGHT SKY CHART · TSUKIMIDAI', 24, 38);
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 26px monospace';
    ctx.fillText('TARGET: VEGA-5', 24, 324);
    ctx.fillStyle = '#7dd3fc';
    ctx.font = 'bold 28px monospace';
    ctx.fillText('AZIMUTH 135°  /  ELEVATION 42°', 24, 360);
    return finalizeTex(c, 1, 1);
  })());

  // 8. Dekisugi's Daily Timetable (Wall poster)
  const timetable = track((() => {
    const pair = makeCanvas(512, 384);
    if (!pair) return null;
    const [c, ctx] = pair;
    ctx.fillStyle = '#fbfdff';
    ctx.fillRect(0, 0, 512, 384);
    ctx.fillStyle = '#1e3a5f';
    ctx.fillRect(0, 0, 512, 58);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('DAILY SCHEDULE · 0.0% ERROR', 24, 38);
    const rows = [
      '06:00  Wake & Posture Check',
      '06:30  Calculus & Science Drills',
      '08:00  School (100% Attendance)',
      '16:00  Home Lab & Robot Calibration',
      '18:00  Library Reading & Star Log',
      '20:00  Routine Patrol & Lights Out',
    ];
    ctx.font = '18px monospace';
    rows.forEach((line, idx) => {
      const y = 98 + idx * 44;
      ctx.fillStyle = idx % 2 === 0 ? '#eef4fb' : '#ffffff';
      ctx.fillRect(16, y - 24, 480, 38);
      ctx.fillStyle = '#1e293b';
      ctx.fillText(line, 28, y);
    });
    return finalizeTex(c, 1, 1);
  })());

  // 9. Certificates Wall (Hall & Study)
  const certificatesWall = track((() => {
    const pair = makeCanvas(512, 256);
    if (!pair) return null;
    const [c, ctx] = pair;
    ctx.fillStyle = '#f4f6f8';
    ctx.fillRect(0, 0, 512, 256);
    const titles = ['1ST PLACE MATH', 'SCIENCE HONOR', 'PERFECT SCORE'];
    for (let i = 0; i < 3; i++) {
      const x = 18 + i * 164;
      ctx.fillStyle = '#334155';
      ctx.fillRect(x, 22, 146, 210);
      ctx.fillStyle = '#fffef8';
      ctx.fillRect(x + 10, 32, 126, 190);
      ctx.strokeStyle = '#d4af37';
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 16, 38, 114, 178);
      ctx.fillStyle = '#1e293b';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(titles[i], x + 24, 78);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(x + 28, 102, 90, 5);
      ctx.fillRect(x + 28, 116, 78, 5);
      ctx.fillRect(x + 28, 130, 84, 5);
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(x + 105, 182, 14, 0, Math.PI * 2);
      ctx.fill();
    }
    return finalizeTex(c, 1, 1);
  })());

  // 10. Wall Smart Panel Screen
  const smartPanelScreen = track((() => {
    const pair = makeCanvas(256, 192);
    if (!pair) return null;
    const [c, ctx] = pair;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 256, 192);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 18px monospace';
    ctx.fillText('SMART HOME OS 4.2', 20, 34);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(16, 48, 104, 56);
    ctx.fillRect(134, 48, 104, 56);
    ctx.fillRect(16, 116, 222, 58);
    ctx.fillStyle = '#4ade80';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('LOCKS: AUTO', 24, 80);
    ctx.fillStyle = '#facc15';
    ctx.fillText('LIGHTS: PIR', 142, 80);
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('ENTER 4-DIGIT PIN', 44, 150);
    return finalizeTex(c, 1, 1);
  })());

  // 11. Genkan Intercom Screen
  const intercomScreen = track((() => {
    const pair = makeCanvas(256, 192);
    if (!pair) return null;
    const [c, ctx] = pair;
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, 256, 192);
    ctx.fillStyle = '#1e3a5f';
    ctx.fillRect(16, 16, 160, 120);
    ctx.fillStyle = '#93c5fd';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('GATE CAM · LIVE', 26, 40);
    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.arc(212, 46, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('INTERCOM READY', 20, 168);
    return finalizeTex(c, 1, 1);
  })());

  // 12. 3 Readable Exam Papers (Math 98, Science 100, History 96 -> Sum 294)
  const makeExam = (subject: string, score: number) =>
    track((() => {
      const pair = makeCanvas(256, 320);
      if (!pair) return null;
      const [c, ctx] = pair;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 256, 320);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 4;
      ctx.strokeRect(8, 8, 240, 304);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText('EXAM RESULT', 24, 48);
      ctx.font = 'bold 20px monospace';
      ctx.fillStyle = '#334155';
      ctx.fillText(subject, 24, 88);
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(178, 148, 48, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#dc2626';
      ctx.font = 'bold 42px sans-serif';
      ctx.fillText(String(score), score >= 100 ? 140 : 154, 162);
      ctx.fillStyle = '#94a3b8';
      for (let y = 216; y <= 280; y += 18) {
        ctx.fillRect(24, y, 200, 5);
      }
      return finalizeTex(c, 1, 1);
    })());

  const examMath = makeExam('MATHEMATICS', 98);
  const examScience = makeExam('SCIENCE', 100);
  const examHistory = makeExam('HISTORY', 96);

  return {
    whitePlaster,
    navyRoof,
    lightOakFloor,
    labTileFloor,
    basementConcrete,
    kitchenTile,
    starChart,
    timetable,
    certificatesWall,
    smartPanelScreen,
    intercomScreen,
    examMath,
    examScience,
    examHistory,
    dispose: () => {
      for (const tex of created) tex.dispose();
    },
  };
}
