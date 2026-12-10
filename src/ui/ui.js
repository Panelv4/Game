// DOM UI: loading, menus, HUD, subtitles, prompts, story cards, choices,
// intel panels, confirm dialogs, end screens.
import { clamp } from '../core/utils.js';
import { grainDataURL } from '../world/textures.js';

const $ = (id) => document.getElementById(id);

export function createUI(ctx) {
  const els = {
    loading: $('loading-screen'), loadingFill: $('loading-fill'), loadingText: $('loading-text'),
    menu: $('menu-screen'), settings: $('settings-screen'), controls: $('controls-screen'),
    pause: $('pause-screen'), end: $('end-screen'), story: $('story-screen'), storyText: $('story-text'),
    hud: $('hud'), touch: $('touch-ui'),
    objectiveText: $('objective-text'),
    subtitleBar: $('subtitle-bar'), subtitleSpeaker: $('subtitle-speaker'), subtitleText: $('subtitle-text'),
    prompt: $('interact-prompt'), promptText: $('interact-text'),
    ammoMag: $('ammo-mag'), ammoReserve: $('ammo-reserve'), weaponName: $('weapon-name'),
    stance: $('stance-indicator'),
    micIndicator: $('mic-indicator'), micFill: $('mic-level-fill'), micState: $('mic-state'),
    girlsFill: $('girls-fill'), girlsState: $('girls-state'),
    healthFill: $('health-fill'), healthState: $('health-state'),
    alertVignette: $('alert-vignette'), flash: $('flash-overlay'),
    hitmarker: $('hitmarker'), noisePulse: $('noise-pulse'),
    shushButton: $('shush-button'),
    compassText: $('compass-text'),
    endTitle: $('end-title'), endBody: $('end-body'), endStats: $('end-stats'),
    objectiveAct: $('objective-act'),
    choiceOverlay: $('choice-overlay'), choicePrompt: $('choice-prompt'), choiceOptions: $('choice-options'),
    intelPanel: $('intel-panel'), intelTitle: $('intel-title'), intelText: $('intel-text'),
    confirmOverlay: $('confirm-overlay'), confirmText: $('confirm-text'),
    perfReadout: $('perf-readout'),
  };

  // film grain background
  $('grain').style.backgroundImage = `url(${grainDataURL()})`;

  let subtitleTimer = 0;
  let hitTimer = 0;
  let noiseTimer = 0;

  // ---------- events from the game ----------
  ctx.events.on('subtitle', ({ speaker, text, italic }) => {
    if (ctx.subtitles === false) return;
    els.subtitleSpeaker.textContent = speaker || '';
    els.subtitleText.textContent = text || '';
    els.subtitleText.style.fontStyle = italic ? 'italic' : 'normal';
    els.subtitleBar.classList.remove('hidden');
    subtitleTimer = Math.max(2.6, Math.min(6.5, 1.6 + (text?.length ?? 0) * 0.038));
  });
  ctx.events.on('objective', ({ text, act }) => setObjective(text, act));
  ctx.events.on('prompt', ({ text, key }) => setPrompt(text, key));
  ctx.events.on('hitmark', () => {
    hitTimer = 0.18;
    els.hitmarker.style.opacity = '1';
    els.hitmarker.style.transform = 'translate(-50%, -50%) rotate(45deg) scale(1.15)';
  });
  ctx.events.on('playerHit', () => {
    els.flash.style.transition = 'none';
    els.flash.style.background = 'rgba(190, 30, 20, 0.5)';
    els.flash.style.opacity = '1';
    requestAnimationFrame(() => {
      els.flash.style.transition = 'opacity 0.55s ease';
      els.flash.style.opacity = '0';
    });
  });
  ctx.events.on('lightning', () => {
    els.flash.style.transition = 'none';
    els.flash.style.background = 'rgba(180, 200, 255, 0.22)';
    els.flash.style.opacity = '1';
    requestAnimationFrame(() => {
      els.flash.style.transition = 'opacity 0.5s ease';
      els.flash.style.opacity = '0';
    });
  });
  ctx.events.on('enemyFired', () => {
    noiseTimer = 0.7;
    els.noisePulse.classList.remove('hidden');
    els.noisePulse.textContent = 'GUNFIRE';
  });
  ctx.events.on('shushPrompt', ({ show }) => {
    els.shushButton.classList.toggle('hidden', !show);
    if (ctx.input.isTouch) $('btn-shush')?.classList.toggle('hidden', !show);
  });

  // ---------- helpers ----------
  function setObjective(text, act) {
    if (act && els.objectiveAct) els.objectiveAct.textContent = act;
    els.objectiveText.textContent = text;
    els.objectiveText.parentElement.style.opacity = '0';
    els.objectiveText.parentElement.style.transition = 'opacity 0.5s';
    requestAnimationFrame(() => { els.objectiveText.parentElement.style.opacity = '1'; });
  }

  function setPrompt(text, key = 'F') {
    if (!text) {
      els.prompt.classList.add('hidden');
    } else {
      els.prompt.classList.remove('hidden');
      els.prompt.querySelector('.key').textContent = key;
      els.promptText.textContent = text;
    }
  }

  function setProgress(f, label) {
    els.loadingFill.style.width = `${clamp(f, 0, 1) * 100}%`;
    if (label) els.loadingText.textContent = label;
  }

  function hideLoading() {
    els.loading.style.opacity = '0';
    setTimeout(() => els.loading.classList.add('hidden'), 850);
  }

  function setCinematic(on) {
    document.body.classList.toggle('cinematic', on);
  }

  function storySequence(texts) {
    return new Promise((resolve) => {
      els.story.classList.remove('hidden');
      let i = 0;
      const step = () => {
        if (i >= texts.length) {
          els.storyText.classList.remove('visible');
          setTimeout(() => {
            els.story.classList.add('hidden');
            resolve();
          }, 700);
          return;
        }
        els.storyText.textContent = texts[i++];
        els.storyText.classList.add('visible');
        setTimeout(() => {
          els.storyText.classList.remove('visible');
          setTimeout(step, 650);
        }, 2600);
      };
      step();
    });
  }

  function showEnd(win, stats, ending = null) {
    els.end.classList.remove('hidden');
    els.end.classList.toggle('fail', !win);
    els.endTitle.textContent = ending?.title ?? (win ? 'MISSION COMPLETE' : 'MISSION FAILED');
    if (ending?.lines?.length) {
      els.endBody.innerHTML = ending.lines
        .map((l) => `<div class="end-line"><b>${l.speaker}</b> — ${l.text}</div>`)
        .join('');
    } else {
      els.endBody.textContent = win
        ? 'All three girls are in the van and the storm swallowed the sound of the whole operation. Nobody will ever know you were there.'
        : 'You went down in the storm. The girls are still inside that house. Try again — quieter this time.';
    }
    els.endStats.innerHTML = Object.entries(stats)
      .map(([k, v]) => `<div class="k">${k.toUpperCase()}</div><div class="v">${v}</div>`)
      .join('');
  }

  // ---------- story choice (trust-affecting) ----------
  function choice(data, onPick) {
    if (!els.choiceOverlay) return onPick?.(data.options[0]);
    els.choicePrompt.textContent = data.prompt;
    els.choiceOptions.innerHTML = '';
    for (const opt of data.options) {
      const b = document.createElement('button');
      b.className = 'choice-opt';
      b.textContent = opt.label;
      b.addEventListener('click', () => {
        ctx.audio.resume();
        ctx.audio.play('ui_click', { volume: 0.5 });
        els.choiceOverlay.classList.add('hidden');
        onPick?.(opt);
      });
      els.choiceOptions.appendChild(b);
    }
    els.choiceOverlay.classList.remove('hidden');
  }

  // ---------- intel / evidence panel ----------
  function intel(title, text) {
    if (!els.intelPanel) return;
    els.intelTitle.textContent = title;
    els.intelText.textContent = text;
    els.intelPanel.classList.remove('hidden');
  }
  $('btn-intel-close')?.addEventListener('click', () => {
    ctx.audio.play('ui_click', { volume: 0.5 });
    els.intelPanel?.classList.add('hidden');
  });

  // ---------- confirm dialog (mic privacy consent) ----------
  function confirm(text, onYes, onNo) {
    if (!els.confirmOverlay) return onYes?.();
    els.confirmText.textContent = text;
    els.confirmOverlay.classList.remove('hidden');
    const close = () => els.confirmOverlay.classList.add('hidden');
    $('btn-confirm-yes').onclick = () => { close(); onYes?.(); };
    $('btn-confirm-no').onclick = () => { close(); onNo?.(); };
  }

  // ---------- live perf readout (on-device measurement) ----------
  function perfReadout(str) {
    if (els.perfReadout) els.perfReadout.textContent = str;
  }

  // ---------- menu wiring ----------
  function bindMenu(handlers) {
    const click = (id, fn) => $(id)?.addEventListener('click', () => {
      ctx.audio.resume();
      ctx.audio.play('ui_click', { volume: 0.5 });
      fn();
    });
    click('btn-start', handlers.onStart);
    click('btn-training', handlers.onTraining);
    click('btn-settings', () => { els.menu.classList.add('hidden'); els.settings.classList.remove('hidden'); });
    click('btn-controls', () => { els.menu.classList.add('hidden'); els.controls.classList.remove('hidden'); });
    click('btn-settings-back', () => {
      els.settings.classList.add('hidden');
      if (ctx.state === 'menu') els.menu.classList.remove('hidden');
      else els.pause.classList.remove('hidden');
    });
    click('btn-controls-back', () => { els.controls.classList.add('hidden'); els.menu.classList.remove('hidden'); });
    click('btn-resume', handlers.onResume);
    click('btn-pause-settings', () => { els.pause.classList.add('hidden'); els.settings.classList.remove('hidden'); });
    click('btn-restart', () => location.reload());
    click('btn-quit', () => location.reload());
    click('btn-end-restart', () => location.reload());
    click('btn-end-menu', () => location.reload());
    click('btn-enable-mic', async () => {
      const ok = await ctx.mic.enable();
      $('mic-enable-state').textContent = ok ? 'listening' : 'denied';
    });

    // settings sliders
    const bindRange = (id, fn) => {
      const el = $(id);
      if (!el) return;
      el.addEventListener('input', () => fn(Number(el.value)));
    };
    // reflect current settings in the controls
    const initVal = (id, v) => { const el = $(id); if (el && v != null) el.value = v; };
    initVal('set-master', ctx.settings.master);
    initVal('set-sfx', ctx.settings.sfx);
    initVal('set-amb', ctx.settings.amb);
    initVal('set-voice', ctx.settings.voice);
    initVal('set-mic', ctx.settings.mic);
    initVal('set-look', ctx.settings.look);
    initVal('set-brightness', Math.round((ctx.settings.brightness ?? 1) * 100));
    if ($('set-quality')) $('set-quality').value = ctx.settings.qName ?? 'auto';
    if ($('set-subtitles')) $('set-subtitles').value = ctx.settings.subtitles === false ? 'off' : 'on';
    bindRange('set-master', (v) => { ctx.audio.setVolume('master', v / 100); saveSetting('master', v); });
    bindRange('set-sfx', (v) => { ctx.audio.setVolume('sfx', v / 100); saveSetting('sfx', v); });
    bindRange('set-amb', (v) => { ctx.audio.setVolume('amb', v / 100); saveSetting('amb', v); });
    bindRange('set-voice', (v) => { ctx.audio.setVolume('voice', v / 100); saveSetting('voice', v); });
    bindRange('set-mic', (v) => { ctx.mic.setSensitivity(v / 100); saveSetting('mic', v); });
    bindRange('set-look', (v) => { ctx.input.setSensitivity(v / 100); saveSetting('look', v); });
    bindRange('set-brightness', (v) => {
      ctx.setBrightness?.(v / 100);
      saveSetting('brightness', v / 100);
    });
    $('set-quality')?.addEventListener('change', (e) => {
      const q = e.target.value;
      saveSetting('quality', q);
      ctx.perf?.setQuality(q); // live: shadows, particles, resolution follow
    });
    $('set-subtitles')?.addEventListener('change', (e) => {
      const on = e.target.value !== 'off';
      ctx.subtitles = on;
      saveSetting('subtitles', on ? 'on' : 'off');
      if (!on) els.subtitleBar.classList.add('hidden');
    });
  }

  // settings persist through save.js (schema keys); legacy ctx.settings kept in sync
  function saveSetting(k, v) {
    ctx.settings[k] = v;
    const schemaMap = {
      look: ['sensitivity', v / 100], mic: ['micSens', v],
      quality: ['quality', v], brightness: ['brightness', v],
      subtitles: ['subtitles', v === 'on' || v === true],
      master: ['master', v], sfx: ['sfx', v], amb: ['amb', v], voice: ['voice', v],
    };
    const mapped = schemaMap[k];
    ctx.saveSettings?.({ ...(mapped ? { [mapped[0]]: mapped[1] } : {}), [k]: v });
  }

  function showMenu() {
    els.menu.classList.remove('hidden');
  }

  function hideMenu() {
    els.menu.classList.add('hidden');
    els.hud.classList.remove('hidden');
    if (ctx.input.isTouch) els.touch.classList.remove('hidden');
  }

  function showPause(on) {
    els.pause.classList.toggle('hidden', !on);
    if (on) document.body.classList.add('cinematic');
  }

  // ---------- per-frame ----------
  function update(dt, state) {
    if (subtitleTimer > 0) {
      subtitleTimer -= dt;
      if (subtitleTimer <= 0) els.subtitleBar.classList.add('hidden');
    }
    if (hitTimer > 0) {
      hitTimer -= dt;
      if (hitTimer <= 0) {
        els.hitmarker.style.opacity = '0';
        els.hitmarker.style.transform = 'translate(-50%, -50%) rotate(45deg) scale(1)';
      }
    }
    if (noiseTimer > 0) {
      noiseTimer -= dt;
      if (noiseTimer <= 0) els.noisePulse.classList.add('hidden');
    }

    if (!state) return;
    els.ammoMag.textContent = state.mag;
    els.ammoReserve.textContent = state.reserve;
    els.weaponName.textContent = state.reloading ? 'RELOADING…' : 'MK2 PISTOL';
    els.stance.textContent = state.stance;
    els.compassText.textContent = state.compass;

    els.micFill.style.width = `${clamp(state.micLevel, 0, 1) * 100}%`;
    els.micIndicator.classList.toggle('active', state.micActive);
    els.micState.textContent = state.micActive ? (state.micShouting ? 'SHOUTING' : 'MIC ON') : 'MIC OFF';

    const loud = state.girlsLoudness;
    els.girlsFill.style.width = `${clamp(loud / 100, 0.05, 1) * 100}%`;
    els.girlsFill.style.background = loud > 72 ? '#e03a2f' : loud > 45 ? '#e8a33d' : '#4fd08a';
    els.girlsState.textContent = loud > 72 ? 'TOO LOUD!' : loud > 45 ? 'restless' : 'calm';

    els.alertVignette.style.opacity = String(clamp(state.alert, 0, 1) * 0.9);
    els.shushButton.classList.toggle('hidden', !state.shushVisible);

    const hp = clamp(state.health ?? 100, 0, 100);
    els.healthFill.style.width = `${hp}%`;
    els.healthFill.style.background = hp > 60 ? '#4fd08a' : hp > 30 ? '#e8a33d' : '#e03a2f';
    els.healthState.textContent = String(Math.round(hp));
  }

  return {
    setProgress, hideLoading, setCinematic, storySequence, showEnd, bindMenu,
    showMenu, hideMenu, showPause, setObjective, setPrompt, update,
    choice, intel, confirm, perfReadout,
  };
}
