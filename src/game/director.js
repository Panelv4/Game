// Mission director: flow, objectives, scares, mic->world noise bridge, win/lose, stats.
import * as THREE from 'three';
import { randRange, pick, clamp, formatTime } from '../core/utils.js';
import { speak } from './dialogue.js';

export function createDirector(ctx) {
  const d = {
    phase: 'menu', // menu | intro | infiltrate | clear | rescue | escort | done
    startTime: 0,
    scareTimer: randRange(28, 55),
    micNoiseTimer: 0,
    objective: '',
    stats: {
      time: 0, detections: 0, shots: 0, takedowns: 0, shushes: 0, girlsSaved: 0,
    },
  };

  ctx.events.on('spotted', () => { d.stats.detections++; });
  ctx.events.on('shushed', () => { d.stats.shushes++; });
  ctx.events.on('npcDown', ({ cause }) => { if (cause === 'takedown') d.stats.takedowns++; });

  ctx.events.on('girlsFreed', () => {
    d.stats.girlsSaved = 3;
    if (d.phase === 'rescue' || d.phase === 'clear') {
      d.phase = 'escort';
      setObjective('Escort the girls to the van at the gate');
      speak(ctx, 'agent_move', { maxDist: 22 });
    }
  });

  ctx.events.on('gameover', ({ win }) => {
    if (d.phase === 'done') return;
    d.phase = 'done';
    if (!win) {
      setTimeout(() => finish(false), 900);
    }
  });

  function setObjective(text) {
    if (d.objective === text) return;
    d.objective = text;
    ctx.events.emit('objective', { text });
  }

  // ---------- mission flow ----------
  async function startMission() {
    d.startTime = ctx.elapsed;
    d.phase = 'intro';
    ctx.audio.startAmbient();
    ctx.ui.setCinematic(true);

    // briefing card
    await ctx.ui.storySequence([
      'A remote compound, 0200 hours.',
      'Three girls. Two armed captors.',
      'The storm is your cover — and their alarm.',
    ]);

    const V = THREE.Vector3;
    ctx.cinematics.play([
      {
        dur: 5.2,
        fromPos: new V(-38, 22, 46), toPos: new V(-16, 11, 30),
        fromLook: new V(0, 2, -6), toLook: new V(0, 2, -8),
        fovFrom: 52, fovTo: 58,
        voice: 'narr_intro', sfx: 'thunder', sfxVolume: 0.5,
      },
      {
        dur: 4.6,
        fromPos: new V(9, 2.2, 12), toPos: new V(3.2, 1.85, 2.5),
        fromLook: new V(0, 1.6, -6), toLook: new V(0, 1.5, -4),
        fovFrom: 60, fovTo: 64,
        sfx: 'wind_loop', sfxVolume: 0.2, sfxRate: 1.2,
      },
      {
        dur: 4.2,
        fromPos: new V(2.2, 1.7, 24), toPos: new V(1.6, 1.66, 26.5),
        fromLook: new V(0.4, 1.5, 6), toLook: new V(1.6, 1.5, 10),
        fovFrom: 64, fovTo: 68,
        voice: 'narr_entry',
        onEnter: () => ctx.audio.play('radio_blip', { volume: 0.5 }),
      },
    ], () => {
      ctx.ui.setCinematic(false);
      d.phase = 'infiltrate';
      setObjective('Infiltrate the house — stay quiet');
    });
  }

  function finish(win) {
    d.stats.time = ctx.elapsed - d.startTime;
    if (win) {
      ctx.ui.setCinematic(true);
      const cam = ctx.camera.position.clone();
      const V = THREE.Vector3;
      ctx.cinematics.play([
        {
          dur: 3.4,
          fromPos: cam.clone().add(new V(0, 1.2, 0)), toPos: cam.clone().add(new V(2.4, 2.2, 3.4)),
          fromLook: ctx.exterior.extraction.pos.clone().add(new V(0, 1.4, 0)),
          toLook: ctx.exterior.extraction.pos.clone().add(new V(0, 1.2, 0)),
          fovFrom: 68, fovTo: 54,
          voice: 'agent_win', sfx: 'van_idle', sfxVolume: 0.4,
        },
        {
          dur: 3.2,
          fromPos: new V(6, 3.2, 36), toPos: new V(14, 9, 48),
          fromLook: new V(0, 1.5, 28), toLook: new V(0, 2, 20),
          fovFrom: 54, fovTo: 48,
          sfx: 'whoosh', sfxVolume: 0.5,
        },
      ], () => {
        ctx.ui.setCinematic(false);
        ctx.ui.showEnd(true, summarize());
      });
    } else {
      ctx.ui.showEnd(false, summarize());
    }
  }

  function summarize() {
    return {
      time: formatTime(d.stats.time),
      detections: String(d.stats.detections),
      shots: String(d.stats.shots),
      takedowns: String(d.stats.takedowns),
      shushes: String(d.stats.shushes),
      girls: `${d.stats.girlsSaved} / 3`,
    };
  }

  // ---------- ambient scares ----------
  function ambientScare() {
    const pickIdx = Math.floor(Math.random() * 4);
    switch (pickIdx) {
      case 0:
        ctx.audio.play('stinger', { volume: 0.16, rate: 1.18 });
        ctx.events.emit('subtitle', { speaker: '—', text: '*a scream rides the wind*', italic: true });
        break;
      case 1:
        ctx.sky.strike();
        break;
      case 2:
        ctx.audio.playAt('door_creak', { x: 0, y: 1, z: -4 }, { volume: 0.5, maxDist: 30 });
        ctx.events.emit('subtitle', { speaker: '—', text: '*the front door creaks*', italic: true });
        break;
      default:
        ctx.audio.playAt('cloth', ctx.girls.roomCenter(), { volume: 0.4, maxDist: 22 });
        ctx.audio.play('stinger', { volume: 0.1, rate: 1.35 });
        ctx.events.emit('subtitle', { speaker: '—', text: '*something drags across the floor above*', italic: true });
        break;
    }
    d.scareTimer = randRange(34, 68);
  }

  // ---------- per-frame ----------
  function update(dt) {
    if (d.phase === 'menu' || d.phase === 'done') return;

    d.stats.time = ctx.elapsed - d.startTime;

    // --- player voice becomes world noise (microphone) ---
    const mic = ctx.mic;
    if (mic.state.enabled && mic.state.speaking) {
      d.micNoiseTimer -= dt;
      if (d.micNoiseTimer <= 0) {
        d.micNoiseTimer = 0.55;
        const tier = mic.voiceTier();
        const radius = tier === 3 ? 24 : tier === 2 ? 13 : 4.5;
        const outdoorMask = ctx.world.isInside(ctx.player.position) ? 1 : 0.62;
        ctx.events.emit('noise', {
          pos: ctx.player.position.clone(),
          radius: radius * outdoorMask,
          type: 'voice',
        });
      }
    }

    // --- phase transitions ---
    const p = ctx.player.position;
    if (d.phase === 'infiltrate') {
      if (p.distanceTo(new THREE.Vector3(0, 0, -8)) < 15 || ctx.world.isInside(p)) {
        d.phase = 'clear';
        setObjective('Neutralise the two captors — or slip past them');
        ctx.audio.play('stinger', { volume: 0.22 });
        ctx.events.emit('subtitle', { speaker: '—', text: '*the house smells of smoke and fear*', italic: true });
      }
    } else if (d.phase === 'clear') {
      const down = ctx.npcs.filter((n) => n.isDown).length;
      if (down === ctx.npcs.length) {
        d.phase = 'rescue';
        setObjective('Free the girls');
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
      const allThere = ctx.girls.list.every((g) => g.girl.group.position.distanceTo(ex.pos) < ex.radius + 1.5);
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
