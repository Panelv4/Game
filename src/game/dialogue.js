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

// ============================================================
// ACT STRUCTURE — three-act thriller framing
// ============================================================
export const ACTS = {
  I:   { title: 'ACT I — ARRIVAL',     objective: 'Open the back gate' },
  II:  { title: 'ACT II — DISCOVERY',  objective: 'Search the house for evidence — then neutralise the captors' },
  III: { title: 'ACT III — EXTRACTION', objective: 'Free the girls and get them to the van' },
};

// ============================================================
// THE THREE CAPTIVES — distinct personalities, not objectives.
// Priya (24, medical intern) — protective, clear-voiced, steadies the others.
// Ananya (19, engineering student) — anxious, talks fast when scared, youngest.
// Kavya (22, law student) — guarded, observant; she recognised one captor.
// ============================================================
export const GIRL_LINES = {
  priya: {
    name: 'PRIYA',
    idle: [
      { text: 'They took our phones. All of them.' },
      { text: 'Ananya, breathe. In and out. Like I showed you.' },
      { text: 'The big one keeps asking who we told. We told no one.' },
    ],
    scared: [
      { text: 'Get down! Stay behind me — no, both of you, quiet!' },
      { text: 'They are coming. They are coming, do not make a sound.' },
    ],
    freed: [
      { text: 'You came. God, you actually came.', voice: 'g1_free' },
      { text: 'Kavya is hurt — she cannot walk fast. Please.' },
    ],
    escort: [
      { text: 'We are with you. Lead on.' },
      { text: 'Ananya, hold my hand. Do not look back.' },
    ],
    safe: [
      { text: 'My family. Do they know where we are?' },
      { text: 'Thank you. I will remember your face forever.' },
    ],
  },
  ananya: {
    name: 'ANANYA',
    idle: [
      { text: 'Did you hear that? That was the gate. Someone is here.' },
      { text: 'I want to go home. I just want to go home.', voice: 'g2_home' },
      { text: 'They said nobody is looking for us. That is not true, right?' },
    ],
    scared: [
      { text: 'Shh! They will hear us!', voice: 'g2_shh' },
      { text: 'Please do not leave us here. Please.', voice: 'g2_name' },
    ],
    freed: [
      { text: 'Is it over? Tell me it is over!', voice: 'g2_free' },
      { text: 'I knew someone would come. I knew it.' },
    ],
    escort: [
      { text: 'Are we there yet? Are we safe yet?' },
      { text: 'The rain — I cannot see. Stay close to me, please.' },
    ],
    safe: [
      { text: 'My mother must be sick with worry.' },
      { text: 'I am never sleeping with the window open again.' },
    ],
  },
  kavya: {
    name: 'KAVYA',
    idle: [
      { text: 'The smaller one. The one they call Salim. I know him. He is from my town. He kept saying he did not know me, but I see that he does.', voice: 'g3_think' },
      { text: 'They are moving us tomorrow. Tonight is the only night.' },
    ],
    scared: [
      { text: 'They have a buyer. Someone pays them for all of this. That is why they keep asking which one of us is Kavya.', voice: 'g3_buyer' },
      { text: 'Do not open the door. Do not let them see you.' },
    ],
    freed: [
      { text: 'Listen to me. The manifest. On the table downstairs. Take it. It proves everything, names and dates and all of it.', voice: 'g3_manifest' },
      { text: 'I can walk. I can walk. Go, help the others first. I am right behind you, I promise.', voice: 'g3_walk' },
    ],
    escort: [
      { text: 'This is the road they drove us in on. I remember the turns.' },
      { text: 'If we get out tonight, I am testifying. All of it. Every name I heard through that wall.', voice: 'g3_testify' },
    ],
    safe: [
      { text: 'You should know their names. Both of them. I do. I remember every voice in this house.', voice: 'g3_names' },
      { text: 'It is not over for me. But tonight, we won.' },
    ],
  },
};

// ============================================================
// ENVIRONMENTAL STORYTELLING — evidence the player discovers.
// ============================================================
export const INTEL_ITEMS = [
  {
    id: 'manifest', title: 'SHIPPING MANIFEST', kind: 'paper', pos: [6.1, 0.94, -2.4],
    text: 'A cargo manifest for a coastal freight route. Three "packages" listed for transfer at dawn. The buyer is only initials: "R.K.". The drop point is circled in red pen.',
  },
  {
    id: 'letter', title: 'AN UNSENT LETTER', kind: 'paper', pos: [-9.5, 0.13, 0.4],
    text: '"Amma, I am sorry I left without telling you about the internship. A boy from home is here — he says he does not know me, but I see that he does. If something happens, his name is—" The rest is torn away.',
  },
  {
    id: 'photo', title: 'TORN PHOTOGRAPH', kind: 'photo', pos: [-4.1, 3.55, -3.3],
    text: 'Three girls laughing under a college festival banner — Priya, Ananya, Kavya. The photo is torn along a fourth figure who has been cut out with a knife.',
  },
  {
    id: 'recorder', title: 'VOICE RECORDER', kind: 'box', pos: [-7.2, 10.36, -0.6],
    text: 'A cheap recorder, still warm. A voice: "The buyer wants three, not two. Find out which one is Kavya — he says she is not to be damaged." The battery light dies.',
  },
];

// ============================================================
// MEANINGFUL CHOICE — affects trust, not the outcome arbitrarily.
// ============================================================
export const CHOICES = {
  firstContact: {
    prompt: 'The three of them are shaking. How do you speak to them?',
    options: [
      { id: 'calm', label: '"You are safe now. I am getting you all out."', trust: 0.12, line: 'choice_calm' },
      { id: 'firm', label: '"Stay silent and stay close. We move now."', trust: 0.0, line: 'choice_firm' },
    ],
  },
};

// ============================================================
// ENDINGS — variations driven by player decisions, trust, outcomes.
// ghost: never detected, all saved       clean: all saved, high trust
// rough: all saved, low trust / blood    lost: someone left behind
// ============================================================
export const ENDINGS = {
  ghost: {
    title: 'GHOST',
    lines: [
      { speaker: 'NARRATOR', text: 'Not a shot fired in anger. The guards never knew your name. By dawn the compound stands empty, and the storm washes the prints away.' },
      { speaker: 'PRIYA', text: 'It is like you were never even there. Except that we are.' },
    ],
  },
  clean: {
    title: 'CLEAN EXTRACTION',
    lines: [
      { speaker: 'NARRATOR', text: 'Three lives carried out of the dark. They will wake tomorrow in a world that still has questions — but they will wake.' },
      { speaker: 'KAVYA', text: 'You kept every promise you made in that house.' },
    ],
  },
  rough: {
    title: 'ROUGH JUSTICE',
    lines: [
      { speaker: 'NARRATOR', text: 'Blood on the floor, thunder over the roof — but everyone who deserved to walk out, walked out. Not every night is clean.' },
      { speaker: 'ANANYA', text: 'I am glad it is over. I am not glad about how.' },
    ],
  },
  lost: {
    title: 'THE LONG NIGHT',
    lines: [
      { speaker: 'NARRATOR', text: 'Not everyone came home tonight. The storm does not care who deserves better. You carry what is left.' },
      { speaker: 'PRIYA', text: 'We remember the ones who did not make the van. Every day.' },
    ],
  },
};
