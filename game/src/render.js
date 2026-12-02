// Everything the eye sees: the grass and asphalt, the curbs and walls, the
// cars with their own silhouettes, the skid marks and sparks, the HUD (lap,
// position, speed, times, minimap) and the title / countdown / pause /
// finish screens. The camera follows the player; the title shot pulls right
// back so the whole circuit reads in one frame.
import { BOOST_PADS, CARS, PALETTE, TOTAL_LAPS, TRACK_HALF_WIDTH, WORLD } from './config.js';
import { pointAt, tangentAt, TRACK } from './track.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** Format a time in seconds as M:SS.mmm (rounded to the millisecond first). */
export function formatTime(t) {
  if (!t || !Number.isFinite(t)) return '--:--.---';
  const ms = Math.round(t * 1000);
  const m = Math.floor(ms / 60000);
  const s = (ms % 60000) / 1000;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

/** Ordinal for a race position: 1st, 2nd, 3rd, 4th. */
export function ordinal(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let width = 1280;
  let height = 720;
  let scale = 1;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(320, Math.floor(rect.width));
    height = Math.max(240, Math.floor(rect.height));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    scale = 1;
  }
  resize();
  window.addEventListener('resize', resize);

  // ---- scenery, pre-rendered once onto an offscreen canvas ----
  const ground = document.createElement('canvas');
  ground.width = WORLD.width;
  ground.height = WORLD.height;
  paintGround(ground.getContext('2d'));

  function paintGround(g) {
    // Grass with a mown checker and a sandy runoff ring.
    g.fillStyle = PALETTE.grassA;
    g.fillRect(0, 0, WORLD.width, WORLD.height);
    g.fillStyle = PALETTE.grassB;
    const cell = 130;
    for (let y = 0; y < WORLD.height / cell; y += 1) {
      for (let x = 0; x < WORLD.width / cell; x += 1) {
        if ((x + y) % 2 === 0) g.fillRect(x * cell, y * cell, cell, cell);
      }
    }
    // A sandy apron hugging the track, then the asphalt band itself.
    strokeTrack(g, TRACK_HALF_WIDTH + 46, PALETTE.sand);
    strokeTrack(g, TRACK_HALF_WIDTH + 8, '#d8d8d8');
    strokeTrack(g, TRACK_HALF_WIDTH, PALETTE.asphalt);
    // Centre dashes and the red-white curbs on the tight corners.
    g.setLineDash([46, 54]);
    strokeTrack(g, 0, 'rgba(255,255,255,0.55)', 4);
    g.setLineDash([]);
    paintCurbs(g);
    paintStartLine(g);
    paintBoostPads(g);
    paintScenery(g);
  }

  function strokeTrack(g, halfWidth, color, widthOverride) {
    g.beginPath();
    const pts = TRACK.points;
    g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 1) g.lineTo(pts[i][0], pts[i][1]);
    g.closePath();
    g.strokeStyle = color;
    g.lineWidth = widthOverride ?? halfWidth * 2;
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.stroke();
  }

  function paintCurbs(g) {
    for (let i = 0; i < TRACK.samples; i += 8) {
      const curve = Math.abs(TRACK.curvature[i]);
      if (curve < 0.00045) continue;
      const p = TRACK.points[i];
      const t = TRACK.tangents[i];
      const nx = -t[1];
      const ny = t[0];
      const side = TRACK.curvature[i] > 0 ? 1 : -1;
      g.fillStyle = (Math.floor(i / 8) % 2 === 0) ? PALETTE.curbA : PALETTE.curbB;
      g.save();
      g.translate(p[0] + nx * side * (TRACK_HALF_WIDTH + 2), p[1] + ny * side * (TRACK_HALF_WIDTH + 2));
      g.rotate(Math.atan2(t[1], t[0]));
      g.fillRect(-14, -7, 28, 14);
      g.restore();
    }
  }

  function paintStartLine(g) {
    const p = pointAt(0);
    const t = tangentAt(0);
    g.save();
    g.translate(p[0], p[1]);
    g.rotate(Math.atan2(t[1], t[0]));
    const rows = 2;
    const cols = 8;
    const cw = (TRACK_HALF_WIDTH * 2) / cols;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        g.fillStyle = (r + c) % 2 === 0 ? '#111827' : '#f8fafc';
        g.fillRect(-9 + r * 9, -TRACK_HALF_WIDTH + c * cw, 9, cw);
      }
    }
    g.restore();
  }

  function paintBoostPads(g) {
    for (const pad of BOOST_PADS) {
      const p = pointAt(pad.u);
      const t = tangentAt(pad.u);
      g.save();
      g.translate(p[0], p[1]);
      g.rotate(Math.atan2(t[1], t[0]));
      g.fillStyle = 'rgba(34, 211, 238, 0.9)';
      g.fillRect(-34, -TRACK_HALF_WIDTH + 14, 68, 26);
      g.fillRect(-34, TRACK_HALF_WIDTH - 40, 68, 26);
      g.fillStyle = '#083344';
      g.font = 'bold 15px sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('BOOST', 0, -TRACK_HALF_WIDTH + 27);
      g.fillText('BOOST', 0, TRACK_HALF_WIDTH - 27);
      g.restore();
    }
  }

  function paintScenery(g) {
    // Grandstand blocks beside the start straight, tyre stacks at the
    // hairpin, and a few trees so the infield is not bare grass.
    const stand = (x, y, w, h, color) => {
      g.fillStyle = color;
      g.fillRect(x, y, w, h);
      g.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = 0; i < 4; i += 1) g.fillRect(x + 8, y + 8 + i * 14, w - 16, 6);
    };
    stand(560, 330, 260, 62, '#7c3aed');
    stand(1420, 330, 260, 62, '#0ea5e9');
    stand(1960, 1080, 60, 220, '#f59e0b');
    const tyre = (x, y) => {
      g.fillStyle = '#1f2937';
      g.beginPath(); g.arc(x, y, 16, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#4b5563';
      g.beginPath(); g.arc(x, y, 8, 0, Math.PI * 2); g.fill();
    };
    tyre(1500, 1560); tyre(1540, 1560); tyre(1520, 1524);
    tyre(760, 900); tyre(800, 900);
    const tree = (x, y) => {
      g.fillStyle = '#166534';
      g.beginPath(); g.arc(x, y, 26, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#15803d';
      g.beginPath(); g.arc(x - 8, y - 8, 18, 0, Math.PI * 2); g.fill();
    };
    tree(1150, 780); tree(1350, 900); tree(950, 1650); tree(2050, 1150); tree(620, 1150);
    // A lake in the infield, south of the S-curves.
    g.fillStyle = '#38bdf8';
    g.beginPath();
    g.ellipse(1180, 1620, 150, 70, 0.3, 0, Math.PI * 2);
    g.fill();
  }

  // ---- per-frame drawing ----

  function drawCar(car) {
    const color = car.isPlayer ? car.spec.color : car.color;
    const dark = car.isPlayer ? car.spec.dark : car.dark;
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(2, 4, 26, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    // Body: a wedge nose, a cabin, a rear wing — one silhouette per car is
    // told by its colour, the wedge by its shape.
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(24, 0);
    ctx.lineTo(12, -11);
    ctx.lineTo(-16, -12);
    ctx.lineTo(-22, -8);
    ctx.lineTo(-22, 8);
    ctx.lineTo(-16, 12);
    ctx.lineTo(12, 11);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = dark;
    ctx.fillRect(-20, -13, 7, 26); // rear wing
    ctx.fillStyle = 'rgba(15,23,42,0.85)';
    ctx.beginPath(); // cabin
    ctx.moveTo(6, -8); ctx.lineTo(-4, -8); ctx.lineTo(-8, 0); ctx.lineTo(-4, 8); ctx.lineTo(6, 8);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(2, -6, 5, 12); // windscreen glint
    // Wheels.
    ctx.fillStyle = '#111827';
    ctx.fillRect(12, -14, 10, 5); ctx.fillRect(12, 9, 10, 5);
    ctx.fillRect(-14, -14, 10, 5); ctx.fillRect(-14, 9, 10, 5);
    // Drift smoke puffs at the rear wheels.
    if (car.drifting) {
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.arc(-20, -12, 5 + Math.random() * 4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(-22, 12, 5 + Math.random() * 4, 0, Math.PI * 2); ctx.fill();
    }
    // Wall scrape sparks.
    if (car.scraping) {
      ctx.fillStyle = '#fde047';
      for (let i = 0; i < 5; i += 1) {
        ctx.beginPath();
        ctx.arc((Math.random() - 0.5) * 30, (Math.random() < 0.5 ? -1 : 1) * (13 + Math.random() * 8), 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    // Name tag above rivals.
    if (!car.isPlayer) {
      ctx.save();
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 3;
      ctx.strokeText(car.name, car.x, car.y - 26);
      ctx.fillText(car.name, car.x, car.y - 26);
      ctx.restore();
    }
  }

  function drawSkids(cars) {
    ctx.save();
    ctx.strokeStyle = 'rgba(17,24,39,0.5)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (const car of cars) {
      for (let i = 1; i < car.marks.length; i += 1) {
        const a = car.marks[i - 1];
        const b = car.marks[i];
        ctx.globalAlpha = Math.min(a.life, b.life) * 0.6;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawMinimap(race, x, y, w, h) {
    ctx.save();
    ctx.fillStyle = PALETTE.hudSoft;
    roundRect(x, y, w, h, 10);
    ctx.fill();
    const sx = w / WORLD.width;
    const sy = h / WORLD.height;
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 3;
    ctx.beginPath();
    TRACK.points.forEach((p, i) => {
      const px = x + p[0] * sx;
      const py = y + p[1] * sy;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.stroke();
    for (const car of race.cars) {
      ctx.fillStyle = car.isPlayer ? car.spec.color : car.color;
      ctx.beginPath();
      ctx.arc(x + car.x * sx, y + car.y * sy, car.isPlayer ? 5 : 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.restore();
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawHud(race, screen) {
    const player = race.player;
    const speedKmh = Math.round(Math.abs(player.speed) * 0.36);
    // Top-left: lap and position.
    ctx.save();
    ctx.fillStyle = PALETTE.hudSoft;
    roundRect(16, 14, 210, 86, 12);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(`LAP ${race.playerLap}/${TOTAL_LAPS}`, 30, 48);
    ctx.font = 'bold 22px sans-serif';
    ctx.fillStyle = race.playerPosition === 1 ? '#fde047' : '#fff';
    ctx.fillText(ordinal(race.playerPosition), 30, 82);
    ctx.font = '16px sans-serif';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('PLACE', 92, 82);
    ctx.restore();
    // Top-right: speed and boost.
    ctx.save();
    ctx.fillStyle = PALETTE.hudSoft;
    roundRect(width - 226, 14, 210, 86, 12);
    ctx.fill();
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 40px sans-serif';
    ctx.fillText(String(speedKmh), width - 66, 58);
    ctx.font = '16px sans-serif';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('km/h', width - 30, 58);
    if (player.boost > 0) {
      ctx.fillStyle = '#22d3ee';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText('BOOST!', width - 30, 84);
    } else if (player.offTrack) {
      ctx.fillStyle = '#f87171';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText('OFF TRACK', width - 30, 84);
    } else if (player.drifting) {
      ctx.fillStyle = '#fdba74';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText('DRIFT', width - 30, 84);
    }
    ctx.restore();
    // Bottom-left: lap times.
    ctx.save();
    ctx.fillStyle = PALETTE.hudSoft;
    roundRect(16, height - 92, 240, 78, 12);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.font = '15px sans-serif';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(`LAST  ${formatTime(race.lastLapTime)}`, 30, height - 62);
    ctx.fillText(`BEST  ${formatTime(race.bestLapTime)}`, 30, height - 34);
    ctx.restore();
    // Bottom-right: minimap.
    drawMinimap(race, width - 226, height - 156, 210, 142);
    // Countdown lights across the top centre.
    if (screen === SCREEN_COUNTDOWN) {
      const step = 3 - Math.floor(race.countdown);
      ctx.save();
      ctx.textAlign = 'center';
      for (let i = 0; i < 3; i += 1) {
        ctx.beginPath();
        ctx.arc(width / 2 - 56 + i * 56, 64, 20, 0, Math.PI * 2);
        ctx.fillStyle = i < step ? '#ef4444' : 'rgba(255,255,255,0.25)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.5)';
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      ctx.font = 'bold 34px sans-serif';
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 6;
      ctx.strokeText(step > 0 ? String(4 - step) : 'GO!', width / 2, 140);
      ctx.fillText(step > 0 ? String(4 - step) : 'GO!', width / 2, 140);
      ctx.restore();
    }
  }

  function drawTitle(race, carIndex) {
    ctx.save();
    ctx.fillStyle = 'rgba(10, 10, 30, 0.55)';
    ctx.fillRect(0, 0, width, height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 64px sans-serif';
    ctx.shadowColor = 'rgba(0,0,0,0.7)';
    ctx.shadowBlur = 12;
    ctx.fillText('SUNSET GRAND PRIX', width / 2, 120);
    ctx.shadowBlur = 0;
    ctx.font = '20px sans-serif';
    ctx.fillStyle = '#fde68a';
    ctx.fillText('Three laps. Four cars. One sunset. Pick your machine — Left/Right to choose, SPACE to race.', width / 2, 158);
    // Car cards.
    const cardW = 250;
    const gap = 30;
    const totalW = cardW * 3 + gap * 2;
    const x0 = (width - totalW) / 2;
    const y0 = 210;
    CARS.forEach((car, i) => {
      const x = x0 + i * (cardW + gap);
      const selected = i === carIndex;
      ctx.fillStyle = selected ? 'rgba(255,255,255,0.95)' : 'rgba(15,23,42,0.8)';
      roundRect(x, y0, cardW, 190, 14);
      ctx.fill();
      if (selected) {
        ctx.strokeStyle = '#fb923c';
        ctx.lineWidth = 4;
        roundRect(x, y0, cardW, 190, 14);
        ctx.stroke();
      }
      ctx.fillStyle = selected ? '#0f172a' : '#e2e8f0';
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText(car.name, x + cardW / 2, y0 + 40);
      ctx.font = '15px sans-serif';
      ctx.fillStyle = selected ? '#334155' : '#94a3b8';
      ctx.fillText(car.blurb, x + cardW / 2, y0 + 66);
      // The car, drawn big.
      ctx.save();
      ctx.translate(x + cardW / 2, y0 + 120);
      ctx.scale(2.2, 2.2);
      ctx.rotate(0);
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.moveTo(24, 0); ctx.lineTo(12, -11); ctx.lineTo(-16, -12);
      ctx.lineTo(-22, -8); ctx.lineTo(-22, 8); ctx.lineTo(-16, 12); ctx.lineTo(12, 11);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = car.dark;
      ctx.fillRect(-20, -13, 7, 26);
      ctx.fillStyle = 'rgba(15,23,42,0.85)';
      ctx.beginPath(); ctx.moveTo(6, -8); ctx.lineTo(-4, -8); ctx.lineTo(-8, 0); ctx.lineTo(-4, 8); ctx.lineTo(6, 8); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#111827';
      ctx.fillRect(12, -14, 10, 5); ctx.fillRect(12, 9, 10, 5);
      ctx.fillRect(-14, -14, 10, 5); ctx.fillRect(-14, 9, 10, 5);
      ctx.restore();
      ctx.font = '14px sans-serif';
      ctx.fillStyle = selected ? '#475569' : '#94a3b8';
      ctx.fillText(`Top ${Math.round(car.topSpeed * 0.36)} km/h · Grip ${car.grip.toFixed(1)}`, x + cardW / 2, y0 + 172);
    });
    ctx.font = '16px sans-serif';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText('Arrows / WASD to drive · Down / S to brake · P to pause · M to mute', width / 2, height - 60);
    ctx.fillText('Beat VEX, ORIN and MOSS over 3 laps — brake early for the hairpin, ride the boost pads.', width / 2, height - 32);
    ctx.restore();
  }

  function drawPaused() {
    ctx.save();
    ctx.fillStyle = 'rgba(10, 10, 30, 0.6)';
    ctx.fillRect(0, 0, width, height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 48px sans-serif';
    ctx.fillText('PAUSED', width / 2, height / 2 - 10);
    ctx.font = '20px sans-serif';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText('Press P or SPACE to keep racing', width / 2, height / 2 + 32);
    ctx.restore();
  }

  function drawOver(race) {
    ctx.save();
    ctx.fillStyle = 'rgba(10, 10, 30, 0.62)';
    ctx.fillRect(0, 0, width, height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 56px sans-serif';
    const place = race.playerPosition;
    ctx.fillText(place === 1 ? 'YOU WIN!' : `FINISHED ${ordinal(place).toUpperCase()}`, width / 2, 130);
    ctx.fillStyle = '#fff';
    ctx.font = '22px sans-serif';
    ctx.fillText(`Total time ${formatTime(race.finishTime)} · Best lap ${formatTime(race.bestLapTime)}`, width / 2, 172);
    // Results table.
    const rows = race.results;
    const tableW = 460;
    const x0 = (width - tableW) / 2;
    const y0 = 210;
    ctx.fillStyle = 'rgba(15,23,42,0.85)';
    roundRect(x0, y0, tableW, 56 + rows.length * 40, 12);
    ctx.fill();
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'left';
    rows.forEach((row, i) => {
      const y = y0 + 40 + i * 40;
      ctx.fillStyle = row.color;
      ctx.fillText(`${row.place}`, x0 + 24, y);
      ctx.fillStyle = '#fff';
      ctx.fillText(row.name, x0 + 70, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(row.place === 1 ? formatTime(row.time) : `+${(row.time - rows[0].time).toFixed(1)}s`, x0 + tableW - 24, y);
      ctx.textAlign = 'left';
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '20px sans-serif';
    ctx.fillText('Press SPACE to race again', width / 2, y0 + 96 + rows.length * 40);
    ctx.restore();
  }

  return {
    /** Paint one frame. `screen` is one of the SCREEN_* constants. */
    draw(race, screen, carIndex, overview) {
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = PALETTE.grassA;
      ctx.fillRect(0, 0, width, height);
      const player = race.player;
      let zoom = 1;
      let camX = player.x;
      let camY = player.y;
      if (overview) {
        // Title shot: fit the whole circuit in the frame.
        zoom = Math.min(width / (WORLD.width + 80), height / (WORLD.height + 80));
        camX = WORLD.width / 2;
        camY = WORLD.height / 2;
      } else {
        zoom = Math.min(width / 1100, height / 800);
        zoom = Math.max(0.55, Math.min(1.05, zoom));
        const halfW = width / 2 / zoom;
        const halfH = height / 2 / zoom;
        camX = Math.max(halfW, Math.min(WORLD.width - halfW, camX));
        camY = Math.max(halfH, Math.min(WORLD.height - halfH, camY));
      }
      ctx.save();
      ctx.translate(width / 2, height / 2);
      ctx.scale(zoom, zoom);
      ctx.translate(-camX, -camY);
      ctx.drawImage(ground, 0, 0);
      drawSkids(race.cars);
      // Rivals first so the player draws on top.
      for (const car of race.cars) if (!car.isPlayer) drawCar(car);
      drawCar(player);
      ctx.restore();
      if (screen === SCREEN_TITLE) drawTitle(race, carIndex);
      else if (screen === SCREEN_PAUSED) drawPaused();
      else if (screen === SCREEN_OVER) drawOver(race);
      if (screen !== SCREEN_TITLE) drawHud(race, screen);
    },
    /** Current canvas size, for the screenshot helper. */
    size() {
      return { width, height };
    },
  };
}
