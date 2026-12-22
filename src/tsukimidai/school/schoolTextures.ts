import * as THREE from 'three';

function makeCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return { canvas, ctx };
}

function finalizeTex(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  isLinearData = false
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isLinearData ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

export interface SchoolTextureSet {
  chalkboard: THREE.Texture | null;
  whiteboard: THREE.Texture | null;
  attendanceBoard: THREE.Texture | null;
  staffCalendar: THREE.Texture | null;
  libraryPoster: THREE.Texture | null;
  musicMelodySheet: THREE.Texture | null;
  chemChart: THREE.Texture | null;
  artPinboard: THREE.Texture | null;
  artPaintingA: THREE.Texture | null;
  artPaintingB: THREE.Texture | null;
  mascotSeal: THREE.Texture | null;
  exitSign: THREE.Texture | null;
  clockFace: THREE.Texture | null;
  schoolPlaque: THREE.Texture | null;
  corridorTile: THREE.Texture | null;
  corridorTileBump: THREE.Texture | null;
  classroomWood: THREE.Texture | null;
  classroomWoodBump: THREE.Texture | null;
  gymWood: THREE.Texture | null;
  poolWater: THREE.Texture | null;
  windowPane: THREE.Texture | null;
  windowBackdrop: THREE.Texture | null;
  wallWainscot: THREE.Texture | null;
  wallWainscotBump: THREE.Texture | null;
  ceilingGrid: THREE.Texture | null;
  doorWoodGlass: THREE.Texture | null;
  monitorScreen: THREE.Texture | null;
  lockerVents: THREE.Texture | null;
  bookshelfSpines: THREE.Texture | null;
  periodicTable: THREE.Texture | null;
  chainLinkFence: THREE.Texture | null;
  roofConcrete: THREE.Texture | null;
  bulletinBoard: THREE.Texture | null;
  dispose: () => void;
}

export function createSchoolTextures(): SchoolTextureSet {
  const created: THREE.Texture[] = [];
  const track = (t: THREE.Texture | null): THREE.Texture | null => {
    if (t) created.push(t);
    return t;
  };

  // 1. HD Classroom dark-green chalkboard with warm wooden frame & chalk dust
  const chalkboard = (() => {
    const c = makeCanvas(1024, 512);
    if (!c) return null;
    const { canvas, ctx } = c;
    const bg = ctx.createLinearGradient(0, 0, 1024, 512);
    bg.addColorStop(0, '#1c4d3a');
    bg.addColorStop(0.5, '#225b45');
    bg.addColorStop(1, '#184433');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1024, 512);

    // Subtle chalk eraser smudges
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.018 + (i % 4) * 0.008})`;
      ctx.fillRect(60 + (i * 57) % 820, 48 + (i * 71) % 360, 140, 62);
    }

    // Crisp oak frame
    ctx.strokeStyle = '#9a6e3e';
    ctx.lineWidth = 26;
    ctx.strokeRect(13, 13, 998, 486);
    ctx.strokeStyle = '#6c4926';
    ctx.lineWidth = 4;
    ctx.strokeRect(26, 26, 972, 460);

    // Chalk schedule text (clean & readable)
    ctx.fillStyle = 'rgba(248,252,246,0.92)';
    ctx.font = 'bold 46px sans-serif';
    ctx.fillText('CLASS DUTY · WISH DAY', 64, 108);
    ctx.strokeStyle = 'rgba(248,252,246,0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(64, 128);
    ctx.lineTo(940, 128);
    ctx.stroke();

    ctx.font = '34px sans-serif';
    ctx.fillStyle = 'rgba(238,247,238,0.82)';
    ctx.fillText('1. Homeroom & Attendance (Shoe Locker #14)', 72, 192);
    ctx.fillText('2. 2F Library Archive & Computer Lab', 72, 252);
    ctx.fillText('3. 3F Science Lab & Music / Art Room', 72, 312);
    ctx.fillText('4. Gym Assembly — On The Bell!', 72, 372);
    ctx.fillStyle = '#fde078';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText('Note: Teacher Desk Key rests on Chalk Tray', 72, 434);
    return track(finalizeTex(canvas));
  })();

  // 2. HD Computer Lab Whiteboard
  const whiteboard = (() => {
    const c = makeCanvas(1024, 512);
    if (!c) return null;
    const { canvas, ctx } = c;
    const bg = ctx.createLinearGradient(0, 0, 0, 512);
    bg.addColorStop(0, '#ffffff');
    bg.addColorStop(1, '#eef3f7');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1024, 512);

    // Metallic silver frame & marker tray highlight
    ctx.strokeStyle = '#9aa8b8';
    ctx.lineWidth = 22;
    ctx.strokeRect(11, 11, 1002, 490);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 3;
    ctx.strokeRect(22, 22, 980, 468);

    ctx.fillStyle = '#1d3c63';
    ctx.font = 'bold 44px sans-serif';
    ctx.fillText('COMPUTER LAB · PERIOD 4', 64, 98);
    ctx.fillStyle = '#334155';
    ctx.font = '30px monospace';
    ctx.fillText('1. Log in with Student ID', 72, 178);
    ctx.fillText('2. Save project to School Network', 72, 236);
    ctx.fillText('3. Shut down terminals before Assembly Bell', 72, 294);

    // Simple flow diagram box on right
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 5;
    ctx.strokeRect(660, 148, 280, 150);
    ctx.fillStyle = '#1e40af';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('PA NETWORK', 716, 198);
    ctx.font = '22px monospace';
    ctx.fillText('Basement Gen ->', 700, 236);
    ctx.fillText('Staff Room Mic', 706, 270);

    ctx.fillStyle = '#2563eb';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText('Backup Power: Basement Boiler Room (Fuel + 60A Fuse)', 72, 422);
    return track(finalizeTex(canvas));
  })();

  // 3. Entrance Attendance Board ("Absent: #14")
  const attendanceBoard = (() => {
    const c = makeCanvas(768, 480);
    if (!c) return null;
    const { canvas, ctx } = c;
    ctx.fillStyle = '#f5f1e7';
    ctx.fillRect(0, 0, 768, 480);
    ctx.strokeStyle = '#7c5938';
    ctx.lineWidth = 20;
    ctx.strokeRect(10, 10, 748, 460);
    ctx.fillStyle = '#1f334a';
    ctx.font = 'bold 40px sans-serif';
    ctx.fillText('DAILY ATTENDANCE BOARD', 50, 82);
    ctx.fillStyle = '#475569';
    ctx.font = '28px sans-serif';
    ctx.fillText('Shoe Lockers 01 – 20   ·   Present: 19 / 20', 50, 146);
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(46, 186, 676, 114);
    ctx.fillStyle = '#fff7f7';
    ctx.font = 'bold 62px monospace';
    ctx.fillText('ABSENT: #14', 176, 264);
    ctx.fillStyle = '#334155';
    ctx.font = '26px sans-serif';
    ctx.fillText('Inspect Shoe Locker #14 for left-behind relay.', 50, 368);
    return track(finalizeTex(canvas));
  })();

  // 4. Staff Room Wall Calendar with 3 circled dates (04, 17, 29)
  const staffCalendar = (() => {
    const c = makeCanvas(768, 576);
    if (!c) return null;
    const { canvas, ctx } = c;
    ctx.fillStyle = '#fcf9f2';
    ctx.fillRect(0, 0, 768, 576);
    ctx.fillStyle = '#1e3a5f';
    ctx.fillRect(0, 0, 768, 102);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 40px sans-serif';
    ctx.fillText('AUTUMN TERM · SAFE DATES', 54, 66);
    const circled = new Set([4, 17, 29]);
    let day = 1;
    for (let r = 0; r < 5; r++) {
      for (let col = 0; col < 7; col++) {
        if (day > 31) break;
        const x = 52 + col * 98;
        const y = 172 + r * 80;
        ctx.fillStyle = circled.has(day) ? '#b91c1c' : '#2c3e50';
        ctx.font = circled.has(day) ? 'bold 38px monospace' : '32px monospace';
        ctx.fillText(String(day).padStart(2, '0'), x, y);
        if (circled.has(day)) {
          ctx.strokeStyle = '#dc2626';
          ctx.lineWidth = 7;
          ctx.beginPath();
          ctx.arc(x + 22, y - 12, 33, 0, Math.PI * 2);
          ctx.stroke();
        }
        day++;
      }
    }
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 760, 568);
    return track(finalizeTex(canvas));
  })();

  // 5. Library Archive Order Poster
  const libraryPoster = (() => {
    const c = makeCanvas(768, 512);
    if (!c) return null;
    const { canvas, ctx } = c;
    ctx.fillStyle = '#f4ead7';
    ctx.fillRect(0, 0, 768, 512);
    ctx.strokeStyle = '#6f4e37';
    ctx.lineWidth = 18;
    ctx.strokeRect(9, 9, 750, 494);
    ctx.fillStyle = '#3b2414';
    ctx.font = 'bold 38px serif';
    ctx.fillText('ARCHIVE SHELVING ORDER', 80, 88);
    const items = [
      { n: '1. MOON ATLAS', col: '#1d4ed8' },
      { n: '2. BELL LEDGER', col: '#b45309' },
      { n: '3. WISH FABLES', col: '#6d28d9' },
    ];
    items.forEach((it, idx) => {
      ctx.fillStyle = it.col;
      ctx.fillRect(66, 134 + idx * 102, 636, 74);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 34px sans-serif';
      ctx.fillText(it.n, 100, 184 + idx * 102);
    });
    return track(finalizeTex(canvas));
  })();

  // 6. Music / Art Room Melody Sheet (C - E - G - A)
  const musicMelodySheet = (() => {
    const c = makeCanvas(768, 384);
    if (!c) return null;
    const { canvas, ctx } = c;
    ctx.fillStyle = '#fbf7ec';
    ctx.fillRect(0, 0, 768, 384);
    ctx.strokeStyle = '#785a3a';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, 754, 370);
    ctx.fillStyle = '#1f2937';
    ctx.font = 'bold 34px serif';
    ctx.fillText('SCHOOL ASSEMBLY HYMN (GRAND PIANO)', 54, 68);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 3;
    for (let l = 0; l < 5; l++) {
      ctx.beginPath();
      ctx.moveTo(56, 128 + l * 28);
      ctx.lineTo(712, 128 + l * 28);
      ctx.stroke();
    }
    const notes = [
      { label: 'C', x: 165, y: 240 },
      { label: 'E', x: 315, y: 212 },
      { label: 'G', x: 465, y: 184 },
      { label: 'A', x: 615, y: 168 },
    ];
    for (const n of notes) {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.ellipse(n.x, n.y, 20, 14, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(n.x + 15, n.y - 72, 6, 72);
      ctx.fillStyle = '#dc2626';
      ctx.font = 'bold 38px sans-serif';
      ctx.fillText(n.label, n.x - 14, 336);
    }
    return track(finalizeTex(canvas));
  })();

  // 7. Science Lab Periodic & Chemistry Chart (Blue + Yellow -> Green)
  const chemChart = (() => {
    const c = makeCanvas(768, 512);
    if (!c) return null;
    const { canvas, ctx } = c;
    ctx.fillStyle = '#eef6f8';
    ctx.fillRect(0, 0, 768, 512);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, 754, 498);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 36px sans-serif';
    ctx.fillText('LAB REAGENT MIXING & SAFETY', 56, 78);
    const cols = ['#2563eb', '#eab308', '#16a34a'];
    const labels = ['BLUE', 'YELLOW', 'EMERALD'];
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = cols[i];
      ctx.beginPath();
      ctx.arc(146 + i * 238, 224, 62, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.fillStyle = '#1e293b';
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText(labels[i], 102 + i * 238, 332);
    }
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 54px sans-serif';
    ctx.fillText('+', 246, 240);
    ctx.fillText('=', 486, 240);
    ctx.fillStyle = '#b45309';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('WARNING: Mixing reagents vents loud steam!', 80, 444);
    return track(finalizeTex(canvas));
  })();

  // 8. Music / Art Room Blue Cork Pinboard with Student Sketches
  const artPinboard = (() => {
    const c = makeCanvas(1024, 512);
    if (!c) return null;
    const { canvas, ctx } = c;
    ctx.fillStyle = '#4e919e';
    ctx.fillRect(0, 0, 1024, 512);
    ctx.strokeStyle = '#a07243';
    ctx.lineWidth = 28;
    ctx.strokeRect(14, 14, 996, 484);

    const papers = [
      { x: 64, y: 66, w: 185, h: 170, bg: '#fffef7', accent: '#60a5fa', sky: '#bae6fd', hill: '#4ade80' },
      { x: 288, y: 58, w: 200, h: 180, bg: '#fefce8', accent: '#f59e0b', sky: '#fde68a', hill: '#86efac' },
      { x: 536, y: 72, w: 190, h: 165, bg: '#f8fafc', accent: '#f472b6', sky: '#fbcfe8', hill: '#34d399' },
      { x: 774, y: 62, w: 185, h: 175, bg: '#fff7ed', accent: '#38bdf8', sky: '#bae6fd', hill: '#65a30d' },
      { x: 112, y: 274, w: 210, h: 170, bg: '#fef2f2', accent: '#fb7185', sky: '#fed7aa', hill: '#4ade80' },
      { x: 376, y: 278, w: 230, h: 168, bg: '#f0fdf4', accent: '#34d399', sky: '#bae6fd', hill: '#16a34a' },
      { x: 664, y: 272, w: 230, h: 172, bg: '#eff6ff', accent: '#60a5fa', sky: '#93c5fd', hill: '#22c55e' },
    ];
    for (const p of papers) {
      // Drop shadow
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(p.x + 6, p.y + 8, p.w, p.h);
      // Paper sheet
      ctx.fillStyle = p.bg;
      ctx.fillRect(p.x, p.y, p.w, p.h);
      // Mini watercolor sketch inside
      ctx.fillStyle = p.sky;
      ctx.fillRect(p.x + 14, p.y + 20, p.w - 28, p.h * 0.45);
      ctx.fillStyle = p.hill;
      ctx.beginPath();
      ctx.arc(p.x + p.w * 0.5, p.y + p.h * 0.82, p.w * 0.42, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = p.accent;
      ctx.beginPath();
      ctx.arc(p.x + p.w * 0.28, p.y + 48, 16, 0, Math.PI * 2);
      ctx.fill();
      // Red/yellow thumbtack
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(p.x + p.w * 0.5, p.y + 10, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    return track(finalizeTex(canvas));
  })();

  // 8b & 8c. Framed Watercolor Art Paintings (matching Music/Art Room wall & easels!)
  const makePainting = (skyTop: string, skyBot: string, hillCol: string, sunCol: string) => {
    const c = makeCanvas(512, 384);
    if (!c) return null;
    const { canvas, ctx } = c;
    ctx.fillStyle = '#f8f5ec';
    ctx.fillRect(0, 0, 512, 384);
    const sky = ctx.createLinearGradient(0, 32, 0, 240);
    sky.addColorStop(0, skyTop);
    sky.addColorStop(1, skyBot);
    ctx.fillStyle = sky;
    ctx.fillRect(32, 32, 448, 220);
    // Fluffy anime clouds
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const [cx, cy, r] of [[120, 96, 28], [150, 90, 34], [182, 98, 24], [350, 112, 30], [382, 108, 26]]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Sun
    ctx.fillStyle = sunCol;
    ctx.beginPath();
    ctx.arc(410, 82, 26, 0, Math.PI * 2);
    ctx.fill();
    // Rolling green hills
    ctx.fillStyle = hillCol;
    ctx.beginPath();
    ctx.moveTo(32, 352);
    ctx.quadraticCurveTo(160, 180, 310, 250);
    ctx.quadraticCurveTo(410, 210, 480, 255);
    ctx.lineTo(480, 352);
    ctx.closePath();
    ctx.fill();
    // Wood frame
    ctx.strokeStyle = '#9c6f40';
    ctx.lineWidth = 22;
    ctx.strokeRect(11, 11, 490, 362);
    return track(finalizeTex(canvas));
  };
  const artPaintingA = makePainting('#60a5fa', '#e0f2fe', '#4ade80', '#fef08a');
  const artPaintingB = makePainting('#fb923c', '#fef3c7', '#22c55e', '#fde047');

  // 9. Principal's Sealed 8-Ring Emblem
  const mascotSeal = (() => {
    const c = makeCanvas(512, 512);
    if (!c) return null;
    const { canvas, ctx } = c;
    ctx.fillStyle = '#0c1626';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(256, 256, 200, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.fillStyle = '#7dd3fc';
      ctx.beginPath();
      ctx.arc(256 + Math.cos(a) * 165, 256 + Math.sin(a) * 165, 22, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#e0f2fe';
    ctx.font = 'bold 42px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SEALED', 256, 248);
    ctx.font = 'bold 28px monospace';
    ctx.fillText('8 RINGS', 256, 294);
    return track(finalizeTex(canvas));
  })();

  // 10. Emergency Green Exit Sign
  const exitSign = (() => {
    const c = makeCanvas(256, 128);
    if (!c) return null;
    const { canvas, ctx } = c;
    ctx.fillStyle = '#059669';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#ecfdf5';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 240, 112);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 46px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('EXIT', 128, 82);
    return track(finalizeTex(canvas));
  })();

  // 11. HD Iconic Round School Clock Face (matching Lobby & Clock Tower renders!)
  const clockFace = (() => {
    const c = makeCanvas(512, 512);
    if (!c) return null;
    const { canvas, ctx } = c;
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 512, 512);
    // Subtle porcelain rim shading
    const grad = ctx.createRadialGradient(256, 256, 160, 256, 256, 244);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.88, '#f1f5f9');
    grad.addColorStop(1, '#cbd5e1');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(256, 256, 244, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.arc(256, 256, 234, 0, Math.PI * 2);
    ctx.stroke();

    // Hour & minute ticks
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2 - Math.PI * 0.5;
      const major = i % 5 === 0;
      ctx.strokeStyle = major ? '#0f172a' : '#64748b';
      ctx.lineWidth = major ? 9 : 3;
      ctx.beginPath();
      ctx.moveTo(256 + Math.cos(a) * (major ? 186 : 202), 256 + Math.sin(a) * (major ? 186 : 202));
      ctx.lineTo(256 + Math.cos(a) * 214, 256 + Math.sin(a) * 214);
      ctx.stroke();
    }
    // Crisp numbers 12, 3, 6, 9
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 42px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('12', 256, 96);
    ctx.fillText('3', 416, 256);
    ctx.fillText('6', 256, 416);
    ctx.fillText('9', 96, 256);

    // Hands frozen at iconic 6:12 (matching Wish Day lore!)
    ctx.strokeStyle = '#0f172a';
    ctx.lineCap = 'round';
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.moveTo(256, 256);
    ctx.lineTo(256 - 24, 380);
    ctx.stroke();
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(256, 256);
    ctx.lineTo(392, 162);
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(256, 256, 16, 0, Math.PI * 2);
    ctx.fill();
    return track(finalizeTex(canvas));
  })();

  // 12. School Gate Stone Plaque
  const schoolPlaque = (() => {
    const c = makeCanvas(512, 160);
    if (!c) return null;
    const { canvas, ctx } = c;
    ctx.fillStyle = '#d9d4c7';
    ctx.fillRect(0, 0, 512, 160);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 496, 144);
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 34px serif';
    ctx.textAlign = 'center';
    ctx.fillText('HILLSIDE ELEMENTARY', 256, 74);
    ctx.font = '22px sans-serif';
    ctx.fillStyle = '#475569';
    ctx.fillText('TSUKIMIDAI MUNICIPAL SCHOOL', 256, 118);
    return track(finalizeTex(canvas));
  })();

  // 13. Ultra-HD 2048px Polished School Corridor & Main Lobby Porcelain Tiles + Bump Map!
  const corridorTile = (() => {
    const c = makeCanvas(2048, 2048);
    if (!c) return null;
    const { canvas, ctx } = c;
    ctx.fillStyle = '#d8d4ca';
    ctx.fillRect(0, 0, 2048, 2048);
    const tile = 512;
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const shadeA = (x + y) % 2 === 0 ? '#eeeae1' : '#e4e0d6';
        const shadeB = (x + y) % 2 === 0 ? '#f6f3ec' : '#ece8df';
        const tg = ctx.createLinearGradient(x * tile, y * tile, (x + 1) * tile, (y + 1) * tile);
        tg.addColorStop(0, shadeA);
        tg.addColorStop(0.5, shadeB);
        tg.addColorStop(1, shadeA);
        ctx.fillStyle = tg;
        ctx.fillRect(x * tile + 6, y * tile + 6, tile - 12, tile - 12);

        // Subtle realistic marble mineral veins & warm porcelain mottling
        ctx.strokeStyle = 'rgba(162,155,142,0.14)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(x * tile + 42, y * tile + 96 + ((x * 53 + y * 97) % 120));
        ctx.bezierCurveTo(
          x * tile + 190,
          y * tile + 180,
          x * tile + 320,
          y * tile + 260,
          x * tile + 472,
          y * tile + 370
        );
        ctx.stroke();

        // Crisp bevel highlight on top-left edge & soft shadow on bottom-right edge
        ctx.fillStyle = 'rgba(255,255,255,0.42)';
        ctx.fillRect(x * tile + 8, y * tile + 8, tile - 16, 6);
        ctx.fillRect(x * tile + 8, y * tile + 8, 6, tile - 16);
        ctx.fillStyle = 'rgba(90,84,74,0.12)';
        ctx.fillRect(x * tile + 8, (y + 1) * tile - 14, tile - 16, 6);
      }
    }
    ctx.strokeStyle = '#b4afa2';
    ctx.lineWidth = 9;
    for (let i = 0; i <= 4; i++) {
      ctx.beginPath();
      ctx.moveTo(i * tile, 0);
      ctx.lineTo(i * tile, 2048);
      ctx.moveTo(0, i * tile);
      ctx.lineTo(2048, i * tile);
      ctx.stroke();
    }
    return track(finalizeTex(canvas, 14, 5));
  })();

  const corridorTileBump = (() => {
    const c = makeCanvas(1024, 1024);
    if (!c) return null;
    const { canvas, ctx } = c;
    ctx.fillStyle = '#c8c8c8';
    ctx.fillRect(0, 0, 1024, 1024);
    const tile = 256;
    for (let i = 0; i <= 4; i++) {
      ctx.fillStyle = '#262626';
      ctx.fillRect(i * tile - 4, 0, 8, 1024);
      ctx.fillRect(0, i * tile - 4, 1024, 8);
    }
    for (let i = 0; i < 1800; i++) {
      const px = (i * 197) % 1024;
      const py = (i * 353) % 1024;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(60,60,60,0.08)';
      ctx.fillRect(px, py, 3, 2);
    }
    return track(finalizeTex(canvas, 14, 5, true));
  })();

  // 14. Ultra-HD 2048px Warm Honey-Oak Classroom / Library / Music Wood Planks + Bump Map!
  const classroomWood = (() => {
    const c = makeCanvas(2048, 2048);
    if (!c) return null;
    const { canvas, ctx } = c;
    ctx.fillStyle = '#cfa06b';
    ctx.fillRect(0, 0, 2048, 2048);
    const tones = ['#d9ad78', '#cca06a', '#d4a671', '#c79761', '#dcaf7b', '#cfa16c'];
    for (let row = 0; row < 16; row++) {
      const y = row * 128;
      const offset = (row % 3) * 360;
      for (let seg = -1; seg < 4; seg++) {
        const x = seg * 680 + offset;
        const base = tones[(row + seg + 10) % tones.length];
        const pg = ctx.createLinearGradient(x, y, x, y + 128);
        pg.addColorStop(0, base);
        pg.addColorStop(0.5, '#dfba89');
        pg.addColorStop(1, base);
        ctx.fillStyle = pg;
        ctx.fillRect(x, y, 676, 124);
        // Fine multi-strand anime oak wood fiber grain + subtle knots
        ctx.strokeStyle = 'rgba(112,66,26,0.14)';
        ctx.lineWidth = 2.5;
        for (let g = 0; g < 7; g++) {
          ctx.beginPath();
          ctx.moveTo(x + 12, y + 16 + g * 16);
          ctx.bezierCurveTo(
            x + 220,
            y + 12 + g * 16 + ((row + g) % 2 === 0 ? 5 : -5),
            x + 450,
            y + 20 + g * 16,
            x + 664,
            y + 16 + g * 16
          );
          ctx.stroke();
        }
        // Plank end seam & bevel highlight
        ctx.fillStyle = 'rgba(255,244,220,0.22)';
        ctx.fillRect(x + 4, y + 3, 668, 4);
        ctx.strokeStyle = '#8b5e30';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + 128);
        ctx.stroke();
      }
      ctx.strokeStyle = '#8c6033';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(2048, y);
      ctx.stroke();
    }
    return track(finalizeTex(canvas, 5, 3));
  })();

  const classroomWoodBump = (() => {
    const c = makeCanvas(1024, 1024);
    if (!c) return null;
    const { canvas, ctx } = c;
    ctx.fillStyle = '#c4c4c4';
    ctx.fillRect(0, 0, 1024, 1024);
    for (let row = 0; row < 16; row++) {
      const y = row * 64;
      ctx.fillStyle = '#202020';
      ctx.fillRect(0, y, 1024, 4);
      const offset = (row % 3) * 180;
      for (let seg = -1; seg < 4; seg++) {
        ctx.fillRect(seg * 340 + offset, y, 4, 64);
      }
      ctx.strokeStyle = 'rgba(70,70,70,0.25)';
      ctx.lineWidth = 1.5;
      for (let g = 0; g < 6; g++) {
        ctx.beginPath();
        ctx.moveTo(0, y + 10 + g * 9);
        ctx.lineTo(1024, y + 10 + g * 9);
        ctx.stroke();
      }
    }
    return track(finalizeTex(canvas, 5, 3, true));
  })();

  // 15. HD Gymnasium Maple Hardwood Floor with Crisp Court Lines
  const gymWood = (() => {
    const c = makeCanvas(1024, 1024);
    if (!c) return null;
    const { canvas, ctx } = c;
    ctx.fillStyle = '#d4a362';
    ctx.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 32; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#dba968' : '#cb9a59';
      ctx.fillRect(0, i * 32, 1024, 30);
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 10;
    ctx.strokeRect(48, 48, 928, 928);
    ctx.beginPath();
    ctx.moveTo(48, 512);
    ctx.lineTo(976, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(512, 512, 132, 0, Math.PI * 2);
    ctx.stroke();
    return track(finalizeTex(canvas, 1, 1));
  })();

  // 16. Outdoor Swimming Pool Water
  const poolWater = (() => {
    const c = makeCanvas(512, 512);
    if (!c) return null;
    const { canvas, ctx } = c;
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#38bdf8');
    grad.addColorStop(0.5, '#0ea5e9');
    grad.addColorStop(1, '#0284c7');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 512; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    for (const lx of [128, 256, 384]) {
      ctx.fillRect(lx - 4, 24, 8, 464);
    }
    return track(finalizeTex(canvas));
  })();

  // 17. HD Anime Sunlit School Window Pane (Blue Sky + Summer Clouds + Distant Trees + Crisp White Mullions!)
  const windowPane = (() => {
    const c = makeCanvas(512, 512);
    if (!c) return null;
    const { canvas, ctx } = c;
    // Bright Japanese anime sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, 512);
    sky.addColorStop(0, '#5bb4f0');
    sky.addColorStop(0.52, '#a7dcfb');
    sky.addColorStop(0.76, '#dcf2ff');
    sky.addColorStop(1, '#79ba6e');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 512, 512);

    // Soft white anime clouds
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    for (const [cx, cy, r] of [
      [110, 128, 42], [156, 118, 52], [204, 134, 38],
      [348, 152, 46], [398, 144, 54], [442, 160, 34],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft distant Urayama hillside & trees at bottom third of window
    ctx.fillStyle = '#5da354';
    ctx.beginPath();
    ctx.moveTo(0, 512);
    ctx.quadraticCurveTo(140, 355, 290, 415);
    ctx.quadraticCurveTo(410, 365, 512, 405);
    ctx.lineTo(512, 512);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#43853c';
    for (const [tx, ty, tr] of [[65, 455, 48], [160, 468, 42], [355, 458, 52], [450, 462, 46]]) {
      ctx.beginPath();
      ctx.arc(tx, ty, tr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Diagonal bright sunlight glass reflection streaks
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.moveTo(45, 0);
    ctx.lineTo(135, 0);
    ctx.lineTo(25, 512);
    ctx.lineTo(-40, 512);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(275, 0);
    ctx.lineTo(325, 0);
    ctx.lineTo(205, 512);
    ctx.lineTo(155, 512);
    ctx.closePath();
    ctx.fill();

    // Crisp aluminum/white Japanese school window frame & 3×2 sliding mullions
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 22;
    ctx.strokeRect(11, 11, 490, 490);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(170, 0);
    ctx.lineTo(170, 512);
    ctx.moveTo(342, 0);
    ctx.lineTo(342, 512);
    ctx.moveTo(0, 152);
    ctx.lineTo(512, 152);
    ctx.stroke();

    // Fine dark mullion shadow line for HD depth
    ctx.strokeStyle = 'rgba(30,41,59,0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(22, 22, 468, 468);
    return track(finalizeTex(canvas));
  })();

  // 17b. Ultra-HD 2048x1024 Realistic Panoramic Anime Exterior Window Backdrop (NO painted bars — sits behind real 3D glass & mullions!)
  const windowBackdrop = (() => {
    const c = makeCanvas(2048, 1024);
    if (!c) return null;
    const { canvas, ctx } = c;
    // Rich Makoto Shinkai atmospheric Japanese summer sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, 1024);
    sky.addColorStop(0.0, '#1e78c8');
    sky.addColorStop(0.28, '#4ba5ec');
    sky.addColorStop(0.56, '#9fd8fb');
    sky.addColorStop(0.74, '#dff4ff');
    sky.addColorStop(0.84, '#fff8e8');
    sky.addColorStop(1.0, '#a8d38d');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 2048, 1024);

    // Subtle warm sun halo glow upper-right
    const sunGlow = ctx.createRadialGradient(1580, 220, 18, 1580, 220, 520);
    sunGlow.addColorStop(0, 'rgba(255,252,232,0.92)');
    sunGlow.addColorStop(0.28, 'rgba(255,244,205,0.42)');
    sunGlow.addColorStop(1, 'rgba(255,244,205,0.0)');
    ctx.fillStyle = sunGlow;
    ctx.fillRect(0, 0, 2048, 1024);

    // Sculpted volumetric cumulus anime clouds (bright sunlit tops + soft periwinkle undersides!)
    const drawCloudCluster = (cx: number, cy: number, s: number) => {
      const puffs: Array<[number, number, number]> = [
        [-130 * s, 24 * s, 68 * s],
        [-62 * s, -8 * s, 92 * s],
        [18 * s, -28 * s, 108 * s],
        [98 * s, -2 * s, 86 * s],
        [156 * s, 28 * s, 62 * s],
        [0, 32 * s, 96 * s],
      ];
      // Soft sky-blue cloud shadow base
      ctx.fillStyle = 'rgba(154,196,232,0.52)';
      for (const [ox, oy, r] of puffs) {
        ctx.beginPath();
        ctx.arc(cx + ox, cy + oy + 18 * s, r * 0.96, 0, Math.PI * 2);
        ctx.fill();
      }
      // Bright sunlit white cloud billows
      ctx.fillStyle = 'rgba(255,255,255,0.94)';
      for (const [ox, oy, r] of puffs) {
        ctx.beginPath();
        ctx.arc(cx + ox, cy + oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    drawCloudCluster(420, 280, 1.35);
    drawCloudCluster(1120, 220, 1.15);
    drawCloudCluster(1760, 330, 1.05);
    drawCloudCluster(780, 440, 0.85);

    // Far misty blue-green Japanese hillside range (atmospheric perspective)
    ctx.fillStyle = '#7ba89b';
    ctx.beginPath();
    ctx.moveTo(0, 1024);
    ctx.lineTo(0, 690);
    ctx.quadraticCurveTo(360, 560, 740, 640);
    ctx.quadraticCurveTo(1180, 515, 1620, 625);
    ctx.quadraticCurveTo(1860, 580, 2048, 630);
    ctx.lineTo(2048, 1024);
    ctx.closePath();
    ctx.fill();

    // Mid-ground Urayama wooded ridge & town roofs peeking at horizon
    ctx.fillStyle = '#539458';
    ctx.beginPath();
    ctx.moveTo(0, 1024);
    ctx.lineTo(0, 770);
    ctx.quadraticCurveTo(420, 665, 880, 748);
    ctx.quadraticCurveTo(1360, 650, 2048, 740);
    ctx.lineTo(2048, 1024);
    ctx.closePath();
    ctx.fill();

    // Foreground sunlit schoolyard trees along bottom edge of vista
    const treeClusters: Array<[number, number, number, string]> = [
      [140, 895, 130, '#3e7f41'], [310, 915, 115, '#529b4d'], [520, 935, 105, '#3b793e'],
      [840, 940, 118, '#4c9449'], [1140, 920, 128, '#3b7b3f'], [1480, 910, 136, '#4c964a'],
      [1780, 900, 140, '#3a783d'], [1960, 920, 115, '#529b4d'],
    ];
    for (const [tx, ty, tr, col] of treeClusters) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(tx, ty, tr, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(182,235,140,0.28)';
      ctx.beginPath();
      ctx.arc(tx - tr * 0.22, ty - tr * 0.25, tr * 0.65, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle sunlit horizon mist veil
    const mist = ctx.createLinearGradient(0, 620, 0, 860);
    mist.addColorStop(0, 'rgba(232,246,255,0.0)');
    mist.addColorStop(0.5, 'rgba(232,246,255,0.24)');
    mist.addColorStop(1, 'rgba(232,246,255,0.0)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, 620, 2048, 240);

    return track(finalizeTex(canvas));
  })();

  // 18. Ultra-HD 1024px School Wall Cream Plaster + Timber Dado Rail + Lower Wainscoting + Baseboard + Bump Map!
  const wallWainscot = (() => {
    const c = makeCanvas(1024, 1024);
    if (!c) return null;
    const { canvas, ctx } = c;
    const up = ctx.createLinearGradient(0, 0, 0, 660);
    up.addColorStop(0, '#f5efe2');
    up.addColorStop(0.6, '#efe8d9');
    up.addColorStop(1, '#e6decb');
    ctx.fillStyle = up;
    ctx.fillRect(0, 0, 1024, 660);

    // Fine hand-troweled anime stucco plaster grain
    for (let i = 0; i < 4200; i++) {
      const px = (i * 211 + (i >> 2) * 37) % 1024;
      const py = (i * 157 + (i >> 3) * 29) % 656;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.07)' : 'rgba(110,92,68,0.05)';
      ctx.fillRect(px, py, 4, 3);
    }

    // Subtle vertical architectural plaster panel joints
    ctx.strokeStyle = 'rgba(155,140,115,0.18)';
    ctx.lineWidth = 3;
    for (let x = 256; x < 1024; x += 256) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 660);
      ctx.stroke();
    }

    // Sculpted warm oak dado chair rail with top highlight & drop shadow
    ctx.fillStyle = '#c49866';
    ctx.fillRect(0, 650, 1024, 8);
    ctx.fillStyle = '#a47746';
    ctx.fillRect(0, 658, 1024, 28);
    ctx.fillStyle = '#6f4b28';
    ctx.fillRect(0, 686, 1024, 8);
    ctx.fillStyle = 'rgba(40,28,16,0.16)';
    ctx.fillRect(0, 694, 1024, 10);

    // Lower pale sage-cream wainscoting panels with crisp tongue-and-groove vertical lines
    const low = ctx.createLinearGradient(0, 694, 0, 968);
    low.addColorStop(0, '#d8d0bc');
    low.addColorStop(1, '#ccc3ae');
    ctx.fillStyle = low;
    ctx.fillRect(0, 694, 1024, 274);
    for (let x = 0; x < 1024; x += 128) {
      ctx.fillStyle = 'rgba(85,74,58,0.18)';
      ctx.fillRect(x, 694, 4, 274);
      ctx.fillStyle = 'rgba(255,252,244,0.22)';
      ctx.fillRect(x + 4, 694, 3, 274);
    }

    // Dark cedar timber floor baseboard + top molding
    ctx.fillStyle = '#856444';
    ctx.fillRect(0, 966, 1024, 8);
    ctx.fillStyle = '#634930';
    ctx.fillRect(0, 974, 1024, 50);
    return track(finalizeTex(canvas, 3, 1));
  })();

  const wallWainscotBump = (() => {
    const c = makeCanvas(512, 512);
    if (!c) return null;
    const { canvas, ctx } = c;
    ctx.fillStyle = '#909090';
    ctx.fillRect(0, 0, 512, 512);
    // Raised dado chair rail
    ctx.fillStyle = '#e8e8e8';
    ctx.fillRect(0, 326, 512, 18);
    ctx.fillStyle = '#383838';
    ctx.fillRect(0, 344, 512, 4);
    // Vertical wainscoting tongue-and-groove indentations
    for (let x = 0; x < 512; x += 64) {
      ctx.fillStyle = '#484848';
      ctx.fillRect(x, 348, 3, 136);
    }
    // Raised baseboard
    ctx.fillStyle = '#dcdcdc';
    ctx.fillRect(0, 484, 512, 28);
    return track(finalizeTex(canvas, 3, 1, true));
  })();

  // 19. HD Acoustic School Ceiling Tile Grid
  const ceilingGrid = (() => {
    const c = makeCanvas(512, 512);
    if (!c) return null;
    const { canvas, ctx } = c;
    ctx.fillStyle = '#f6f4ee';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = '#d6d3cb';
    ctx.lineWidth = 4;
    for (let i = 0; i <= 512; i += 128) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }
    return track(finalizeTex(canvas, 12, 4));
  })();

  // 20. HD Wooden School Sliding/Hinged Classroom Door with Upper 3-Pane Glass Window
  const doorWoodGlass = (() => {
    const c = makeCanvas(512, 1024);
    if (!c) return null;
    const { canvas, ctx } = c;
    // Warm honey-oak door slab
    ctx.fillStyle = '#b98856';
    ctx.fillRect(0, 0, 512, 1024);
    ctx.strokeStyle = '#7c5630';
    ctx.lineWidth = 24;
    ctx.strokeRect(12, 12, 488, 1000);

    // Upper frosted/sky-tinted glass panel (matching Corridor View render!)
    const gl = ctx.createLinearGradient(68, 72, 444, 512);
    gl.addColorStop(0, '#c7e6fb');
    gl.addColorStop(0.5, '#e8f5ff');
    gl.addColorStop(1, '#a9d6f5');
    ctx.fillStyle = gl;
    ctx.fillRect(68, 76, 376, 430);
    ctx.strokeStyle = '#8b6138';
    ctx.lineWidth = 14;
    ctx.strokeRect(68, 76, 376, 430);
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(68, 220);
    ctx.lineTo(444, 220);
    ctx.moveTo(68, 364);
    ctx.lineTo(444, 364);
    ctx.stroke();

    // Lower recessed oak panels
    ctx.fillStyle = '#a57647';
    ctx.fillRect(68, 560, 376, 390);
    ctx.strokeStyle = '#7c5630';
    ctx.lineWidth = 10;
    ctx.strokeRect(68, 560, 376, 390);

    // Metallic vertical pull handle
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(398, 490, 22, 130);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 3;
    ctx.strokeRect(398, 490, 22, 130);
    return track(finalizeTex(canvas));
  })();

  // 21. Crisp 512x320 Computer Lab & Staff Room Realistic OS Desktop Monitor Screen
  const monitorScreen = (() => {
    const c = makeCanvas(512, 320);
    if (!c) return null;
    const { canvas, ctx } = c;
    // Modern sky-blue anime desktop wallpaper
    const bg = ctx.createLinearGradient(0, 0, 512, 320);
    bg.addColorStop(0, '#0f2952');
    bg.addColorStop(0.55, '#1d4ed8');
    bg.addColorStop(1, '#38bdf8');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 320);
    // Subtle wallpaper light wave
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.arc(410, 210, 145, 0, Math.PI * 2);
    ctx.fill();

    // Left desktop icons
    const iconCols = ['#fbbf24', '#38bdf8', '#4ade80', '#f472b6', '#c084fc'];
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = iconCols[i];
      ctx.fillRect(16, 18 + i * 44, 24, 24);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(14, 46 + i * 44, 28, 5);
    }

    // Main active application window (School Portal / Code / Spreadsheet)
    ctx.fillStyle = 'rgba(15,23,42,0.35)';
    ctx.fillRect(68, 28, 344, 224);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(62, 22, 344, 224);
    // Title bar + traffic lights
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(62, 22, 344, 26);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath(); ctx.arc(78, 35, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath(); ctx.arc(94, 35, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#22c55e';
    ctx.beginPath(); ctx.arc(110, 35, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e0f2fe';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('TSUKIMIDAI SCHOOL LAB · TERMINAL', 132, 39);

    // Sidebar + data charts/code lines inside window
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(62, 48, 78, 198);
    for (let r = 0; r < 7; r++) {
      ctx.fillStyle = r === 1 ? '#3b82f6' : '#94a3b8';
      ctx.fillRect(72, 60 + r * 24, 56, 12);
    }
    // Graph panel
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(152, 60, 240, 88);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(162, 132);
    ctx.lineTo(196, 108);
    ctx.lineTo(232, 118);
    ctx.lineTo(274, 82);
    ctx.lineTo(318, 96);
    ctx.lineTo(380, 70);
    ctx.stroke();
    // Document / code rows below
    for (let row = 0; row < 5; row++) {
      ctx.fillStyle = row % 2 === 0 ? '#334155' : '#64748b';
      ctx.fillRect(152, 160 + row * 15, 110 + ((row * 37) % 115), 7);
    }

    // Bottom OS taskbar with glowing icons & clock
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 286, 512, 34);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(12, 294, 18, 18);
    for (let t = 0; t < 4; t++) {
      ctx.fillStyle = t === 0 ? '#60a5fa' : '#475569';
      ctx.fillRect(44 + t * 28, 294, 18, 18);
    }
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('15:42', 456, 308);
    return track(finalizeTex(canvas));
  })();

  // 22. Steel Locker Vent Louvers
  const lockerVents = (() => {
    const c = makeCanvas(256, 512);
    if (!c) return null;
    const { canvas, ctx } = c;
    ctx.fillStyle = '#9aa8b6';
    ctx.fillRect(0, 0, 256, 512);
    ctx.strokeStyle = '#526273';
    ctx.lineWidth = 10;
    ctx.strokeRect(6, 6, 244, 500);
    ctx.fillStyle = '#334155';
    for (let i = 0; i < 6; i++) {
      ctx.fillRect(46, 54 + i * 16, 164, 7);
      ctx.fillRect(46, 372 + i * 16, 164, 7);
    }
    // Name card slot & metallic handle
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(88, 18, 80, 22);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(204, 224, 18, 64);
    return track(finalizeTex(canvas));
  })();

  // 23. HD Library Colorful Bookshelf Spines (5 packed rows of books!)
  const bookshelfSpines = (() => {
    const c = makeCanvas(1024, 1024);
    if (!c) return null;
    const { canvas, ctx } = c;
    ctx.fillStyle = '#8b5e34';
    ctx.fillRect(0, 0, 1024, 1024);
    const spineCols = [
      '#c84b31', '#2d6a9f', '#3d8b5b', '#d49a2a', '#6d4c9a',
      '#b84a62', '#2e8b8b', '#c96f32', '#3f62a6', '#6b8e3e', '#8e44ad',
    ];
    for (let shelf = 0; shelf < 5; shelf++) {
      const sy = 26 + shelf * 198;
      // Deep shelf cavity shadow
      ctx.fillStyle = '#3b2412';
      ctx.fillRect(24, sy, 976, 170);
      let bx = 30;
      let idx = shelf * 11;
      while (bx < 972) {
        const bw = 20 + ((idx * 13) % 24);
        const bh = 118 + ((idx * 19) % 44);
        const col = spineCols[idx % spineCols.length];
        ctx.fillStyle = col;
        ctx.fillRect(bx, sy + (170 - bh), bw - 3, bh);
        // Gold horizontal spine trim bands
        ctx.fillStyle = 'rgba(255,244,200,0.45)';
        ctx.fillRect(bx + 2, sy + (170 - bh) + 16, bw - 7, 5);
        ctx.fillRect(bx + 2, sy + 150, bw - 7, 4);
        bx += bw;
        idx++;
      }
      // Solid wooden shelf ledge + highlight
      ctx.fillStyle = '#a97443';
      ctx.fillRect(16, sy + 170, 992, 26);
      ctx.fillStyle = '#c48d57';
      ctx.fillRect(16, sy + 170, 992, 6);
    }
    return track(finalizeTex(canvas));
  })();

  // 24. Ultra-HD Science Lab Periodic Table of Elements Chart
  const periodicTable = (() => {
    const c = makeCanvas(1024, 512);
    if (!c) return null;
    const { canvas, ctx } = c;
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 1024, 512);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, 1010, 498);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText('PERIODIC TABLE OF THE ELEMENTS', 220, 56);

    const groupCols = [
      '#fca5a5', '#fdba74', '#fde047', '#bef264', '#86efac', '#5eead4',
      '#7dd3fc', '#93c5fd', '#a5b4fc', '#c4b5fd', '#f0abfc', '#fda4af',
      '#fde68a', '#bbf7d0', '#bae6fd', '#ddd6fe', '#fbcfe8', '#cbd5e1',
    ];
    const symbols = [
      'H', 'He', 'Li', 'Be', 'B', 'C', 'N', 'O', 'F', 'Ne', 'Na', 'Mg', 'Al', 'Si', 'P', 'S', 'Cl', 'Ar',
      'K', 'Ca', 'Sc', 'Ti', 'V', 'Cr', 'Mn', 'Fe', 'Co', 'Ni', 'Cu', 'Zn', 'Ga', 'Ge', 'As', 'Se', 'Br', 'Kr',
    ];
    let symIdx = 0;
    const cellW = 50;
    const cellH = 48;
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 18; col++) {
        if (row === 0 && col > 0 && col < 17) continue;
        if ((row === 1 || row === 2) && col >= 2 && col <= 11) continue;
        const x = 58 + col * (cellW + 1);
        const y = 84 + row * (cellH + 3);
        ctx.fillStyle = groupCols[col % groupCols.length];
        ctx.fillRect(x, y, cellW - 2, cellH - 2);
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x, y, cellW - 2, cellH - 2);
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 17px sans-serif';
        const sym = symbols[symIdx % symbols.length];
        ctx.fillText(sym, x + 10, y + 30);
        ctx.font = '10px monospace';
        ctx.fillText(String(symIdx + 1), x + 4, y + 12);
        symIdx++;
      }
    }
    return track(finalizeTex(canvas));
  })();

  // 25. Realistic Transparent Metallic Chain-Link Safety Fence for Rooftop Terrace
  const chainLinkFence = (() => {
    const c = makeCanvas(512, 512);
    if (!c) return null;
    const { canvas, ctx } = c;
    ctx.clearRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(218,228,238,0.82)';
    ctx.lineWidth = 5;
    const step = 32;
    for (let i = -512; i < 1024; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 512, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(i, 512);
      ctx.lineTo(i + 512, 0);
      ctx.stroke();
    }
    // Subtle steel wire shadow edge
    ctx.strokeStyle = 'rgba(65,80,98,0.45)';
    ctx.lineWidth = 2;
    for (let i = -512; i < 1024; i += step) {
      ctx.beginPath();
      ctx.moveTo(i + 3, 0);
      ctx.lineTo(i + 515, 512);
      ctx.stroke();
    }
    return track(finalizeTex(canvas, 14, 2));
  })();

  // 26. Waterproofed Japanese School Rooftop Concrete Tiles with Expansion Joints
  const roofConcrete = (() => {
    const c = makeCanvas(1024, 1024);
    if (!c) return null;
    const { canvas, ctx } = c;
    ctx.fillStyle = '#c5c9ce';
    ctx.fillRect(0, 0, 1024, 1024);
    // Subtle sun-weathered concrete variation per tile
    const grid = 4;
    const tile = 1024 / grid;
    for (let r = 0; r < grid; r++) {
      for (let col = 0; col < grid; col++) {
        const shade = ((r * 7 + col * 11) % 5) * 4 - 8;
        ctx.fillStyle = `rgb(${198 + shade}, ${201 + shade}, ${205 + shade})`;
        ctx.fillRect(col * tile + 4, r * tile + 4, tile - 8, tile - 8);
      }
    }
    // Fine concrete speckle
    for (let i = 0; i < 3600; i++) {
      const px = (i * 197) % 1024;
      const py = (i * 271) % 1024;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.1)' : 'rgba(60,70,82,0.09)';
      ctx.fillRect(px, py, 3, 3);
    }
    // Dark tar waterproofing expansion seams
    ctx.strokeStyle = '#6f7782';
    ctx.lineWidth = 7;
    for (let i = 0; i <= 1024; i += tile) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 1024); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(1024, i); ctx.stroke();
    }
    return track(finalizeTex(canvas, 12, 4));
  })();

  // 27. Corridor Cork Bulletin Notice Board with School Club Flyers
  const bulletinBoard = (() => {
    const c = makeCanvas(768, 448);
    if (!c) return null;
    const { canvas, ctx } = c;
    ctx.fillStyle = '#b98958';
    ctx.fillRect(0, 0, 768, 448);
    ctx.strokeStyle = '#6b4728';
    ctx.lineWidth = 22;
    ctx.strokeRect(11, 11, 746, 426);
    const notices = [
      { x: 42, y: 40, w: 155, h: 170, bg: '#fffef5', hdr: '#2563eb', title: 'SCIENCE CLUB' },
      { x: 220, y: 48, w: 165, h: 155, bg: '#fef2f2', hdr: '#dc2626', title: 'SPORTS DAY' },
      { x: 410, y: 36, w: 150, h: 176, bg: '#f0fdf4', hdr: '#16a34a', title: 'CHORUS TRYOUT' },
      { x: 582, y: 46, w: 146, h: 162, bg: '#fffbeb', hdr: '#d97706', title: 'LIBRARY HRS' },
      { x: 64, y: 232, w: 190, h: 162, bg: '#eff6ff', hdr: '#1d4ed8', title: 'CLEANING DUTY' },
      { x: 294, y: 226, w: 185, h: 170, bg: '#fdf4ff', hdr: '#9333ea', title: 'ART CONTEST' },
      { x: 516, y: 234, w: 196, h: 158, bg: '#ffffff', hdr: '#0f172a', title: 'EXAM SCHEDULE' },
    ];
    for (const n of notices) {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(n.x + 5, n.y + 6, n.w, n.h);
      ctx.fillStyle = n.bg;
      ctx.fillRect(n.x, n.y, n.w, n.h);
      ctx.fillStyle = n.hdr;
      ctx.fillRect(n.x, n.y, n.w, 28);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText(n.title, n.x + 10, n.y + 19);
      ctx.fillStyle = '#475569';
      for (let ln = 0; ln < 5; ln++) {
        ctx.fillRect(n.x + 12, n.y + 44 + ln * 20, n.w - 28 - (ln % 3) * 18, 6);
      }
      ctx.fillStyle = '#ef4444';
      ctx.beginPath(); ctx.arc(n.x + n.w * 0.5, n.y + 7, 6, 0, Math.PI * 2); ctx.fill();
    }
    return track(finalizeTex(canvas));
  })();

  return {
    chalkboard,
    whiteboard,
    attendanceBoard,
    staffCalendar,
    libraryPoster,
    musicMelodySheet,
    chemChart,
    artPinboard,
    artPaintingA,
    artPaintingB,
    mascotSeal,
    exitSign,
    clockFace,
    schoolPlaque,
    corridorTile,
    corridorTileBump,
    classroomWood,
    classroomWoodBump,
    gymWood,
    poolWater,
    windowPane,
    windowBackdrop,
    wallWainscot,
    wallWainscotBump,
    ceilingGrid,
    doorWoodGlass,
    monitorScreen,
    lockerVents,
    bookshelfSpines,
    periodicTable,
    chainLinkFence,
    roofConcrete,
    bulletinBoard,
    dispose: () => {
      for (const t of created) t.dispose();
    },
  };
}
