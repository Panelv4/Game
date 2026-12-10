// Every spoken line in the game: subtitle text + voice-clip id.
// Voice clips are generated into /public/voice as mp3s; if a clip is missing
// the subtitle still shows and the game continues silently.
export const SPEAKERS = {
  narrator: 'COMMAND',
  agent: 'AGENT',
  k1: 'RANA',
  k2: 'SALIM',
  g1: 'PRIYA',
  g2: 'ANANYA',
  g3: 'KAVYA',
};

export const LINES = {
  // ---- intro / agent (COMMAND + AGENT share one voice) ----
  narr_intro: {
    speaker: 'narrator', voice: 'narr_intro',
    text: 'Zero two hundred hours. A storm over the compound. Three girls are being held inside — two armed men with them. Get them out quietly. Or get them out alive. Your call.',
  },
  narr_entry: {
    speaker: 'narrator', voice: 'narr_entry',
    text: 'The gate is open. The wind will cover your steps outside — but inside that house, every sound matters.',
  },
  agent_shh: { speaker: 'agent', voice: 'agent_shh', text: 'Shh... stay quiet. Stay low. I am getting you out.' },
  agent_speaklow: { speaker: 'agent', voice: 'agent_speaklow', text: 'Quiet now — speak low. They can hear you.' },
  agent_move: { speaker: 'agent', voice: 'agent_move', text: 'We move. Stay behind me — and stay quiet.' },
  agent_win: { speaker: 'agent', voice: 'agent_win', text: 'All three are safe. Let us go home.' },

  // ---- kidnapper 1: RANA (gruff) ----
  k1_windows: { speaker: 'k1', voice: 'k1_windows', text: 'Check the windows. Boss wants them moved before dawn.' },
  k1_wind: { speaker: 'k1', voice: 'k1_wind', text: 'You hear something? ... Nah. Just the wind.' },
  k1_who: { speaker: 'k1', voice: 'k1_who', text: 'Who is there?! Show yourself!' },
  k1_talk: { speaker: 'k1', voice: 'k1_talk', text: 'Someone is talking out there. I heard it.' },
  k1_alert: { speaker: 'k1', voice: 'k1_alert', text: 'He is here! Move, move!' },

  // ---- kidnapper 2: SALIM (nervous) ----
  k2_relax: { speaker: 'k2', voice: 'k2_relax', text: 'Relax. Nobody is coming. Not in this storm.' },
  k2_off: { speaker: 'k2', voice: 'k2_off', text: 'I do not like this. Something feels off tonight.' },
  k2_check: { speaker: 'k2', voice: 'k2_check', text: 'I am going to check outside. Cover me.' },
  k2_voice: { speaker: 'k2', voice: 'k2_voice', text: 'Shut up and listen... there it is again.' },
  k2_alert: { speaker: 'k2', voice: 'k2_alert', text: 'Contact! Contact! He is in the compound!' },

  // ---- reaction / combat ----
  react_ally1: { speaker: 'k1', voice: 'react_ally1', text: 'No! They got him! They killed him!' },
  react_ally2: { speaker: 'k2', voice: 'react_ally2', text: 'He is down! He is down! Sound the alarm!' },
  react_body1: { speaker: 'k1', voice: 'react_body1', text: 'Who did this?! Come out and fight me!' },
  react_body2: { speaker: 'k2', voice: 'react_body2', text: 'Whoever did this... he will pay. I swear it.' },
  hurt1: { speaker: 'k1', voice: 'hurt1', text: 'Agh! I am hit!' },
  hurt2: { speaker: 'k2', voice: 'hurt2', text: 'Agh! I am bleeding! You got me!' },
  girl_scream: { speaker: 'g2', voice: 'girl_scream', text: 'Ah! Gunshots! Do not let them find us!' },
  g2_shh: { speaker: 'g2', voice: 'g2_shh', text: 'Shh! They will hear us!' },
  g2_name: { speaker: 'g2', voice: 'g2_name', text: 'Please do not leave us here. Please.' },
  react_see: { speaker: 'k1', voice: 'react_see', text: 'There you are! Got you!' },
  // ---- girls ----
  g1_quiet: { speaker: 'g1', voice: 'g1_quiet', text: 'Please... we have to keep quiet.' },
  g1_hear: { speaker: 'g1', voice: 'g1_hear', text: 'Did you hear that? Someone is there. Someone came for us.' },
  g1_thanks: { speaker: 'g1', voice: 'g1_thanks', text: 'Thank you... please, get us out of here.' },
  g2_shh: { speaker: 'g2', voice: 'g2_shh', text: 'Shh! They will hear us!' },
  g2_name: { speaker: 'g2', voice: 'g2_name', text: 'Please do not leave us here. Please.' },
  g2_scared: { speaker: 'g2', voice: 'g2_scared', text: 'I cannot take this any more... how much longer?' },
  g3_murmur: { speaker: 'g3', text: 'Is it over? Are we going home?', italic: true },
};

// ---- chatter pools (pulled at runtime) ----
export const NPC_CHATTER = {
  k1: ['k1_windows', 'k1_wind', 'k2_relax'],
  k2: ['k2_relax', 'k2_off', 'k2_check'],
};
export const NPC_HEAR_VOICE = { k1: ['k1_talk', 'k1_who'], k2: ['k2_voice', 'k2_off'] };
export const NPC_HEAR_NOISE = { k1: ['k1_wind', 'k1_who'], k2: ['k2_off', 'k2_check'] };
export const NPC_ALERT = { k1: ['k1_alert'], k2: ['k2_alert'] };
export const NPC_REACT_ALLY = { k1: ['react_ally1'], k2: ['react_ally2'] };
export const NPC_REACT_BODY = { k1: ['react_body1'], k2: ['react_body2'] };
export const NPC_HURT = { k1: ['hurt1'], k2: ['hurt2'] };

export const GIRL_WHISPERS = ['g1_quiet', 'g2_shh', 'g1_hear', 'g3_murmur'];
export const GIRL_LOUD = ['g2_scared', 'g2_name'];
export const GIRL_FREED = ['g1_thanks', 'g2_name'];

let lastLineKey = null;

export function speak(ctx, key, opts = {}) {
  const line = LINES[key];
  if (!line) return Promise.resolve();
  ctx.events.emit('subtitle', {
    speaker: SPEAKERS[line.speaker] ?? line.speaker,
    text: line.text,
    italic: !!line.italic,
  });
  if (!ctx.voicesEnabled) return Promise.resolve();
  return ctx.audio.playVoice(line.voice ?? key, {
    pos: opts.pos ? { x: opts.pos.x, y: opts.pos.y ?? 1.5, z: opts.pos.z } : null,
    volume: opts.volume ?? 1,
    maxDist: opts.maxDist ?? 26,
    bus: opts.bus,
  });
}

export function pickLine(pool, avoidRepeat = true) {
  if (!pool.length) return null;
  let key = pool[Math.floor(Math.random() * pool.length)];
  if (avoidRepeat && key === lastLineKey && pool.length > 1) {
    key = pool[(pool.indexOf(key) + 1) % pool.length];
  }
  lastLineKey = key;
  return key;
}
