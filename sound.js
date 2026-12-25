// 배경음악과 효과음. 휴대폰은 화면을 한 번 눌러야 소리가 나므로 첫 터치 때 깨운다.
(function (root) {
  const FILES = { bgm: 'bgm_poker_v2', shuffle: 'sfx_shuffle', deal: 'sfx_card_deal', flip: 'sfx_card_flip', bet: 'sfx_chip_bet', allin: 'sfx_allin', emote: 'sfx_emote', join: 'sfx_join', rebuy: 'sfx_rebuy', showdown: 'sfx_showdown', timer: 'sfx_timer', turn: 'sfx_turn', win: 'sfx_win', fold: 'sfx_fold', check: 'sfx_check', call: 'sfx_call' };
  const get = k => { try { return localStorage.getItem('holdem-snd-' + k) !== '0'; } catch (e) { return true; } };
  const put = (k, v) => { try { localStorage.setItem('holdem-snd-' + k, v ? '1' : '0'); } catch (e) { /* 저장 불가 */ } };

  const on = { bgm: get('bgm'), sfx: get('sfx') };
  const buffers = {};
  let ctx = null, bgmGain = null, bgmSrc = null, active = false, ducked = false;

  function load(name) {
    if (!buffers[name]) {
      buffers[name] = fetch(`snd/${FILES[name]}.mp3`).then(r => r.arrayBuffer())
        .then(data => new Promise((res, rej) => ctx.decodeAudioData(data, res, rej)))
        .catch(() => { delete buffers[name]; return null; });
    }
    return buffers[name];
  }
  function wake() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    if (!ctx) {
      ctx = new AC();
      bgmGain = ctx.createGain();
      bgmGain.connect(ctx.destination);
      Object.keys(FILES).forEach(load);
    }
    if (ctx.state !== 'running' && !document.hidden) ctx.resume();
    return true;
  }
  // 음성대화 중에는 음악을 더 작게
  const level = () => { if (bgmGain) bgmGain.gain.value = ducked ? .06 : .22; };

  async function syncBgm() {
    const want = active && on.bgm;
    if (!want) { if (bgmSrc) { bgmSrc.stop(); bgmSrc = null; } return; }
    if (bgmSrc || !ctx) return;
    const buf = await load('bgm');
    if (!buf || bgmSrc || !(active && on.bgm)) return;
    bgmSrc = ctx.createBufferSource();
    bgmSrc.buffer = buf;
    bgmSrc.loop = true;
    bgmSrc.connect(bgmGain);
    level();
    bgmSrc.start();
  }

  async function play(name, delay = 0) {
    if (!active || !on.sfx || !ctx || ctx.state !== 'running') return;
    const when = ctx.currentTime + delay;
    const buf = await load(name);
    if (!buf || !active || !on.sfx) return;
    const src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = buf;
    gain.gain.value = .8;
    src.connect(gain).connect(ctx.destination);
    src.start(Math.max(when, ctx.currentTime));
  }

  ['pointerdown', 'keydown'].forEach(t => document.addEventListener(t, () => { if (wake()) syncBgm(); }, true));
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend(); else ctx.resume();
  });

  root.Sound = {
    on, play,
    toggle(k) { on[k] = !on[k]; put(k, on[k]); if (wake()) syncBgm(); },
    table(inGame) { active = inGame; if (inGame) wake(); syncBgm(); },
    duck(v) { ducked = v; level(); }
  };
})(window);
