// Mission director v3: three-act structure (arrival → discovery → extraction),
// environmental storytelling (evidence), meaningful choice, trust-driven endings.
// Ambient scares, mic->noise bridge, combat reactions, win/lose, stats.
import * as THREE from 'three';
import { randRange, clamp, formatTime } from '../core/utils.js';
import { speak, INTEL_ITEMS, CHOICES, ENDINGS } from './dialogue.js';
import { recordEnding } from '../core/save.js';

export function createDirector(ctx) {
  const d = {
    phase: 'menu', // menu | intro | gate | terrace | infiltrate | clear | rescue | escort | done
    act: 'ACT I — ARRIVAL',
    startTime: 0,
    scareTimer: randRange(28, 55),
    micNoiseTimer: 0,
    screamCd: 0,
    objective: '',
    choiceDone: false,
    choiceTimer: 5,
    stats: {
      time: 0, detections: 0, shots: 0, takedowns: 0, shushes: 0, girlsSaved: 0, intel: 0,
    },
  };

  ctx.events.on('spotted', () => { d.stats.detections++; });
  ctx.events.on('shushed', () => { d.stats.shushes++; });
  ctx.events.on('npcDown', ({ cause }) => {
    if (cause === 'takedown') d.stats.takedowns++;
  });

  // girls scream when the shooting starts
  ctx.events.on('noise', (evt) => {
    if (evt.type === 'gun' && !ctx.girls.anyFreed && d.screamCd <= 0 && d.phase !== 'menu' && d.phase !== 'intro') {
      d.screamCd = 30;
      speak(ctx, 'girl_scream', { pos: ctx.girls.roomCenter(), maxDist: 26, volume: 1.1 });
      ctx.girls.state.loudness = clamp(ctx.girls.state.loudness + 15, 0, 100);
    }
  });

  ctx.events.on('gateOpened', () => {
    if (d.phase === 'gate') {
      d.phase = 'terrace';
      setObjective('Climb the fire-escape stairs to the terrace', 'ACT I — ARRIVAL');
    }
  });

  ctx.events.on('girlsFreed', () => {
    d.stats.girlsSaved = 3;
    if (d.phase !== 'escort' && d.phase !== 'done') {
      d.phase = 'escort';
      setObjective('Escort the girls to the van', 'ACT III — EXTRACTION');
      speak(ctx, 'agent_move', { maxDist: 22 });
    }
  });

  ctx.events.on('gameover', ({ win }) => {
    if (d.phase === 'done') return;
    d.phase = 'done';
    if (!win) setTimeout(() => finish(false), 900);
  });

  function setObjective(text, act) {
    if (act) d.act = act;
    if (d.objective === text) return;
    d.objective = text;
    ctx.events.emit('objective', { text, act: d.act });
  }

  // ---------- environmental storytelling: evidence items ----------
  const paperMat = new THREE.MeshStandardMaterial({ color: 0xcfc8b8, roughness: 0.92, side: THREE.DoubleSide, emissive: 0x1c1a14 });
  const photoMat = new THREE.MeshStandardMaterial({ color: 0x2a3444, roughness: 0.82, side: THREE.DoubleSide, emissive: 0x11151c });
  const boxMat = new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.5, metalness: 0.55 });
  const intelItems = INTEL_ITEMS.map((def, i) => {
    const pos = new THREE.Vector3(...def.pos);
    let mesh;
    if (def.kind === 'paper') {
      mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.4), paperMat);
      mesh.rotation.set(-Math.PI / 2, 0, i * 1.7);
    } else if (def.kind === 'photo') {
      mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.27), photoMat);
      mesh.rotation.set(-Math.PI / 2, 0, i * 1.3);
    } else {
      mesh = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.1, 0.27), boxMat);
      mesh.rotation.y = i * 1.9;
    }
    mesh.position.copy(pos);
    ctx.scene.add(mesh);
    return { ...def, pos, mesh, taken: false };
  });
  ctx.intelItems = intelItems;

  ctx.useIntel = (item) => {
    if (!item || item.taken) return;
    item.taken = true;
    item.mesh.visible = false;
    d.stats.intel++;
    ctx.audio.play('cloth', { volume: 0.3 });
    ctx.ui.intel(item.title, item.text);
    for (const g of ctx.girls.list) ctx.girls.modifyTrust(g.id, 0.04);
    ctx.events.emit('intelFound', { id: item.id });
    if (d.stats.intel === 3) {
      ctx.events.emit('subtitle', {
        speaker: 'COMMAND', text: 'Good finds. The pattern is clear now — this was a handover. Get those girls out.', italic: true,
      });
    }
  };

  // ---------- mission flow ----------
  async function startMission() {
    d.startTime = ctx.elapsed;
    d.phase = 'intro';
    ctx.audio.startAmbient();
    ctx.ui.setCinematic(true);

    await ctx.ui.storySequence([
      'A three-floor safehouse. A storm.',
      'Three girls are being held on the ground floor.',
      'You enter from the back — over the terrace.',
    ]);

    const V = THREE.Vector3;
    ctx.cinematics.play([
      {
        dur: 5.4,
        fromPos: new V(-34, 26, -52), toPos: new V(-13, 15, -30),
        fromLook: new V(0, 5, -2), toLook: new V(0, 6, -2),
        fovFrom: 50, fovTo: 57,
        voice: 'narr_intro', sfx: 'thunder', sfxVolume: 0.55,
      },
      {
        dur: 4.6,
        fromPos: new V(17, 14, -22), toPos: new V(7.5, 11.6, -11),
        fromLook: new V(0, 10, -2), toLook: new V(0, 9.6, 0),
        fovFrom: 57, fovTo: 62,
        sfx: 'wind_loop', sfxVolume: 0.22, sfxRate: 1.25,
      },
      {
        dur: 4.4,
        fromPos: new V(3, 2.6, -44), toPos: new V(1.5, 1.7, -37),
        fromLook: new V(0, 1.8, -31), toLook: new V(0.4, 1.5, -26),
        fovFrom: 62, fovTo: 68,
        voice: 'narr_entry',
        onEnter: () => ctx.audio.play('radio_blip', { volume: 0.5 }),
      },
    ], () => {
      ctx.ui.setCinematic(false);
      d.phase = 'gate';
      setObjective('Open the back gate', 'ACT I — ARRIVAL');
    });
  }

  // ending selection — driven by outcomes and trust, not arbitrary
  function pickEnding() {
    const saved = ctx.girls.list.filter((g) => g.freed).length;
    if (saved < 3) return 'lost';
    if (d.stats.detections === 0) return 'ghost';
    return ctx.girls.avgTrust >= 0.62 ? 'clean' : 'rough';
  }

  function finish(win) {
    d.stats.time = ctx.elapsed - d.startTime;
    const endingId = win ? pickEnding() : 'lost';
    const ending = ENDINGS[endingId] ?? ENDINGS.lost;
    try { recordEnding(endingId, { time: d.stats.time, intel: d.stats.intel, detections: d.stats.detections }); } catch (e) { /* private mode */ }
    if (win) {
      ctx.ui.setCinematic(true);
      const cam = ctx.camera.position.clone();
      const V = THREE.Vector3;
      const ex = ctx.exterior.extraction.pos;
      ctx.cinematics.play([
        {
          dur: 3.6,
          fromPos: cam.clone().add(new V(0, 1.4, 0)), toPos: cam.clone().add(new V(2.6, 2.4, 3.6)),
          fromLook: ex.clone().add(new V(0, 1.4, 0)),
          toLook: ex.clone().add(new V(0, 1.2, 0)),
          fovFrom: 68, fovTo: 54,
          voice: 'agent_win', sfx: 'van_idle', sfxVolume: 0.4,
        },
        {
          dur: 3.4,
          fromPos: new V(7, 3.4, 31), toPos: new V(16, 11, 44),
          fromLook: new V(0, 1.5, 25), toLook: new V(0, 4, 12),
          fovFrom: 54, fovTo: 47,
          sfx: 'whoosh', sfxVolume: 0.5,
        },
      ], () => {
        ctx.ui.setCinematic(false);
        ctx.ui.showEnd(true, summarize(), ending);
      });
    } else {
      ctx.ui.showEnd(false, summarize(), ENDINGS.lost);
    }
  }

  function summarize() {
    return {
      time: formatTime(d.stats.time),
      detections: String(d.stats.detections),
      shots: String(d.stats.shots),
      takedowns: String(d.stats.takedowns),
      shushes: String(d.stats.shushes),
      evidence: `${d.stats.intel} / 4`,
      girls: `${d.stats.girlsSaved} / 3`,
    };
  }

  // ---------- ambient scares ----------
  function ambientScare() {
    switch (Math.floor(Math.random() * 4)) {
      case 0:
        ctx.audio.play('stinger', { volume: 0.16, rate: 1.18 });
        ctx.events.emit('subtitle', { speaker: '—', text: '*a scream rides the wind*', italic: true });
        break;
      case 1:
        ctx.sky.strike();
        break;
      case 2:
        ctx.audio.playAt('door_creak', { x: 0, y: 1, z: 6 }, { volume: 0.5, maxDist: 30 });
        ctx.events.emit('subtitle', { speaker: '—', text: '*a door creaks somewhere below*', italic: true });
        break;
      default:
        ctx.audio.playAt('cloth', ctx.girls.roomCenter(), { volume: 0.4, maxDist: 22 });
        ctx.audio.play('stinger', { volume: 0.1, rate: 1.35 });
        ctx.events.emit('subtitle', { speaker: '—', text: '*something drags across the floor*', italic: true });
        break;
    }
    d.scareTimer = randRange(34, 68);
  }

  // ---------- per-frame ----------
  function update(dt) {
    if (d.phase === 'menu' || d.phase === 'done') return;

    d.stats.time = ctx.elapsed - d.startTime;
    if (d.screamCd > 0) d.screamCd -= dt;

    // --- player voice -> world noise (microphone) ---
    const mic = ctx.mic;
    if (mic.state.enabled && mic.state.speaking) {
      d.micNoiseTimer -= dt;
      if (d.micNoiseTimer <= 0) {
        d.micNoiseTimer = 0.55;
        const tier = mic.voiceTier();
        const radius = tier === 3 ? 24 : tier === 2 ? 13 : 4.5;
        const outdoorMask = ctx.world.isInside(ctx.player.position) ? 1 : 0.62;
        ctx.events.emit('noise', { pos: ctx.player.position.clone(), radius: radius * outdoorMask, type: 'voice' });
      }
    }

    // --- phase transitions ---
    const p = ctx.player.position;
    const ROOF = ctx.building.ROOF_Y;

    if (d.phase === 'terrace') {
      if (p.y > ROOF - 0.7 && Math.abs(p.x) < 12 && p.z > -9 && p.z < 7) {
        d.phase = 'infiltrate';
        setObjective('Get down to the ground floor — the girls are there', 'ACT I — ARRIVAL');
        ctx.audio.play('stinger', { volume: 0.2 });
        ctx.events.emit('subtitle', { speaker: '—', text: '*the roof is soaked — the house breathes below*', italic: true });
      }
    } else if (d.phase === 'infiltrate') {
      if (p.y < 0.6 && ctx.world.isInside(p)) {
        d.phase = 'clear';
        d.choiceTimer = 5;
        setObjective('Search for evidence — then neutralise the two captors', 'ACT II — DISCOVERY');
        ctx.audio.play('stinger', { volume: 0.22 });
        ctx.events.emit('subtitle', { speaker: '—', text: '*the house smells of smoke and fear*', italic: true });
      }
    } else if (d.phase === 'clear') {
      // meaningful choice — first contact with the captives' room
      if (!d.choiceDone && !ctx.cinematics.active) {
        d.choiceTimer -= dt;
        if (d.choiceTimer <= 0) {
          d.choiceDone = true;
          ctx.ui.choice(CHOICES.firstContact, (opt) => {
            for (const g of ctx.girls.list) ctx.girls.modifyTrust(g.id, opt.trust);
            ctx.events.emit('subtitle', { speaker: 'AGENT', text: opt.label.replace(/^"|"$/g, ''), italic: false });
            ctx.audio.playVoice(opt.line, { volume: 1, maxDist: 12 }).catch?.(() => {});
          });
        }
      }
      const down = ctx.npcs.filter((n) => n.isDown).length;
      if (down === ctx.npcs.length) {
        d.phase = 'rescue';
        setObjective('Free the girls', 'ACT III — EXTRACTION');
        ctx.events.emit('subtitle', { speaker: '—', text: '*the house is quiet now*', italic: true });
      } else if (ctx.girls.anyFreed) {
        d.phase = 'escort';
      }
    } else if (d.phase === 'rescue' && ctx.girls.anyFreed) {
      d.phase = 'escort';
    }

    // --- extraction ---
    if (d.phase === 'escort' && ctx.girls.allFreed) {
      const ex = ctx.exterior.extraction;
      const allThere = ctx.girls.list.every((g) => g.girl.group.position.distanceTo(ex.pos) < ex.radius + 1.8);
      const playerThere = p.distanceTo(ex.pos) < ex.radius;
      if (allThere && playerThere) {
        d.phase = 'done';
        finish(true);
      }
    }

    // --- ambient scares ---
    d.scareTimer -= dt;
    if (d.scareTimer <= 0 && !ctx.cinematics.active) ambientScare();

    // --- audio tension ---
    const npcAlert = Math.max(0, ...ctx.npcs.map((n) => n.alert));
    const tension = clamp(Math.max(npcAlert / 100, ctx.girls.loudness / 160, (100 - ctx.player.health) / 130), 0, 1);
    ctx.audio.setTension(tension);
  }

  return {
    d, update, startMission, setObjective, finish,
    get phase() { return d.phase; },
  };
}
