// 화면과 진행: 방장(딜러), 참가자, 연습 모드
(function () {
  const $ = id => document.getElementById(id);
  const TURN_MS = 60000, SHOW_MS = 14000, FOLD_MS = 7000, RESUME_MS = 8000, GONE_MS = 45000; // 승부를 본 판은 결과를 읽을 시간을 더 준다
  // ?u=2 처럼 붙이면 한 브라우저에서 다른 사람으로 시험할 수 있다
  const NS = 'holdem' + (new URLSearchParams(location.search).get('u') || '') + ':';
  const load = k => { try { return JSON.parse(localStorage.getItem(NS + k)); } catch (e) { return null; } };
  const save = (k, v) => { try { localStorage.setItem(NS + k, JSON.stringify(v)); } catch (e) { /* 저장 불가 환경 */ } };

  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const cleanName = s => String(s || '').trim().slice(0, 8) || '손님';

  let mode = null;   // host | guest | practice
  let view = null;   // 지금 화면 상태
  let send = null;   // 내 행동을 전달하는 함수
  let net = null, timers = [];
  let online = true, lastSeen = 0, raiseOpen = false, shownStep = -1;
  let voice = null, lastMove = null, lastEmote = null;
  let farewell = null; // 딜러가 나갈 때 알리는 함수
  let lastBust = null;
  document.addEventListener('visibilitychange', () => { if (!document.hidden) lastSeen = Date.now(); });
  const EMOTES = ['빨리빨리 합시다 ⏰', '나이스! 👍', '뻥카 아냐? 🤨', '아 아깝다 😭', '한 판 더! 🔥', 'ㅋㅋㅋ 🤣'];
  const emoteAt = {};

  // ── 음성대화 ──
  function setupVoice(myId, signal) {
    voice = Voice.create({
      myId, signal, onChange: renderMic,
      others: () => view ? view.seats.filter(p => p && !p.left && p.id !== myId).map(p => p.id) : []
    });
    $('mic').hidden = false;
    renderMic();
  }
  function renderMic() {
    if (!voice) return;
    Sound.duck(voice.on);
    $('mic').textContent = !voice.on ? '🎙 음성대화 참여' : voice.muted ? '🔇 마이크 꺼짐' : '🎙 마이크 켜짐';
    $('mic').classList.toggle('live', voice.on && !voice.muted);
    $('micInfo').textContent = voice.on ? `음성 연결 ${voice.connected}명` : '';
  }
  $('mic').onclick = async () => {
    if (!voice) return;
    try { await voice.toggle(); }
    catch (e) { alert('마이크를 쓸 수 없어요. 마이크 권한을 허용했는지 확인하고, 카톡 안이라면 크롬이나 사파리로 열어주세요.'); }
  };

  const every = (fn, ms) => timers.push(setInterval(fn, ms));
  // 모두가 같은 곳에서 테이블을 찾는다 (사이트 주소마다 하나)
  const LOBBY = 'holdem-kr/lobby/' + encodeURIComponent(location.host + location.pathname.replace(/index\.html$/, ''));
  let session = 0; // 화면을 벗어난 뒤에 끝난 비동기 작업은 버린다

  // ── 딜러 로직 (방장과 연습 모드 공용) ──
  function makeDealer(game, onChange) {
    let turnKey = '', turnAt = 0, endKey = 0, endAt = 0, idleAt = 0;
    const readyCount = () => game.seats.filter(p => p && !p.left && !p.away && p.chips > 0).length;
    const dealer = {
      game,
      get running() { return game.handNo > 0; }, // 한 번 시작하면 계속 이어진다
      start() { const ok = Poker.startHand(game); onChange(); return ok; },
      // 지금 차례의 남은 시간(ms)
      left() { return turnKey === game.handNo + ':' + game.step ? Math.max(0, TURN_MS - (Date.now() - turnAt)) : TURN_MS; },
      handle(id, a) {
        if (a.type === 'leave') Poker.leave(game, id);
        else if (a.type === 'rebuy') Poker.rebuy(game, id);
        else if (a.type === 'in') Poker.raiseHand(game, id);
        else if (a.type === 'out') Poker.sitOut(game, id, true);
        else if (a.type === 'start') return;
        else if (a.type === 'emote') {
          const seat = Poker.seatOf(game, id);
          // 도배 방지: 한 사람당 2초에 한 번
          if (seat < 0 || !EMOTES[a.i] || Date.now() - (emoteAt[id] || 0) < 2000) return;
          emoteAt[id] = Date.now();
          game.emote = { n: (game.emote ? game.emote.n : 0) + 1, seat, i: a.i };
        }
        else {
          if (a.step !== game.step) return; // 지난 화면에서 누른 것은 무시
          if (!Poker.act(game, id, a.type, a.amount)) return;
          const p = game.seats[Poker.seatOf(game, id)];
          if (p) p.away = false;
        }
        onChange();
      },
      tick() {
        const now = Date.now();
        if (game.turn >= 0) {
          const key = game.handNo + ':' + game.step;
          if (key !== turnKey) { turnKey = key; turnAt = now; }
          else if (now - turnAt > TURN_MS) {
            const p = game.seats[game.turn];
            const seat = game.turn, type = Poker.legal(game, seat).check ? 'check' : 'fold';
            Poker.act(game, p.id, type);
            game.timeout = { n: (game.timeout ? game.timeout.n : 0) + 1, seat, type };
            onChange();
          }
        } else if (game.phase === 'showdown') {
          if (endKey !== game.handNo) { endKey = game.handNo; endAt = now; }
          else if (now - endAt > (game.result.showdown ? SHOW_MS : FOLD_MS)) { Poker.startHand(game); onChange(); }
        } else if (game.phase === 'waiting' && game.handNo > 0) {
          // 사람이 모자라 멈췄거나 딜러를 막 이어받은 경우: 2명이 되면 잠시 뒤 다시 시작
          if (readyCount() < 2) idleAt = 0;
          else if (!idleAt) idleAt = now;
          else if (now - idleAt > RESUME_MS) { idleAt = 0; Poker.startHand(game); onChange(); }
        }
      }
    };
    return dealer;
  }

  async function identity() {
    let me = load('me');
    if (!me) { me = await Net.makeKeys(); save('me', me); }
    return me;
  }
  // 테이블을 옮길 때 음성대화는 켜둔 채로 간다
  async function move(go) {
    const talking = voice && voice.on;
    goHome();
    await go();
    if (talking && voice) voice.toggle().catch(() => {});
  }

  // ── 방장 ──
  async function startHost(saved) {
    mode = 'host';
    const { room, broker, epoch = 0 } = saved;
    const keys = await identity(); // 딜러였다가 참가자가 돼도 같은 사람으로 알아본다
    const hostId = await Net.fingerprint(keys.pub);
    let game = saved.game;
    if (!game) { game = Poker.createGame(saved.opts); Object.assign(game.bank, load('bank')); } // 새 테이블에도 지난 칩을 이어서
    game.bank = game.bank || {};
    const since = saved.since || Date.now();
    const announce = () => net.send(LOBBY, { room, pub: keys.pub, since, epoch, ts: Date.now(), started: game.handNo > 0 }, true);
    const peers = saved.peers || {}; // id -> pub
    const keyCache = {};
    const keyFor = async id => keyCache[id] || (keyCache[id] = await Net.sharedKey(keys.priv, peers[id]));
    const topic = `holdem-kr/${room}`;

    async function push(id) {
      if (!peers[id]) return;
      const v = Poker.view(game, id);
      v.running = dealer.running; v.epoch = epoch; v.host = hostId; v.left = dealer.left();
      net.send(`${topic}/p/${id}`, await Net.seal(await keyFor(id), v));
    }
    function changed() {
      save('host', { v: 2, room, broker, since, epoch, opts: saved.opts, game, peers, at: Date.now() });
      view = Poker.view(game, hostId);
      view.running = dealer.running; view.left = dealer.left();
      setClock(view);
      render();
      Object.keys(peers).forEach(push);
    }
    const dealer = makeDealer(game, changed);
    Poker.sit(game, hostId, saved.name, myChar());

    send = a => a.type === 'start' ? dealer.start() : dealer.handle(hostId, a);
    const relay = async (to, from, data) => {
      if (peers[to]) net.send(`${topic}/p/${to}`, await Net.seal(await keyFor(to), { voice: { from, data } }));
    };
    setupVoice(hostId, (to, data) => relay(to, hostId, data));

    const seen = {}, heard_ = {};
    game.seats.forEach(p => { if (p) heard_[p.id] = Date.now(); });
    every(() => {
      const lost = game.seats.filter(p => p && p.id !== hostId && !p.away && !p.left && Date.now() - (heard_[p.id] || 0) > GONE_MS);
      lost.forEach(p => Poker.sitOut(game, p.id));
      if (lost.length) changed();
    }, 5000);
    farewell = async () => {
      for (const id of Object.keys(peers)) net.send(`${topic}/p/${id}`, await Net.seal(await keyFor(id), { bye: true }));
      net.send(LOBBY, null, true);
    };
    let queue = Promise.resolve();
    // 동시에 두 테이블이 생기면 한쪽이 양보한다: 게임이 시작된 쪽, 그다음 먼저 연 쪽이 남는다
    const rival = b => {
      if (!Net.isFresh(b) || b.room === room) return;
      const started = game.handNo > 0;
      // 딜러를 새로 이어받은 테이블(epoch)이 우선
      const theyWin = (b.epoch || 0) !== epoch ? (b.epoch || 0) > epoch : b.started !== started ? b.started : b.since < since || (b.since === since && b.room < room);
      if (!theyWin) return announce();
      save('host', null);
      move(() => startGuest({ broker, room: b.room, hostPub: b.pub }, saved.name));
    };
    net = Net.connect(broker, [`${topic}/h`, LOBBY], (msg, from) => {
      if (from === LOBBY) return rival(msg);
      queue = queue.then(async () => {
        if (typeof msg.pub !== 'string') return;
        const id = await Net.fingerprint(msg.pub);
        const key = keyCache[id] || await Net.sharedKey(keys.priv, msg.pub);
        const a = await Net.open(key, msg); // 본인 키가 아니면 여기서 실패
        if (!(a.seq > (seen[id] || 0))) return;
        seen[id] = a.seq;
        heard_[id] = Date.now();
        peers[id] = msg.pub; keyCache[id] = key;
        if (a.type === 'hello') {
          const before = Poker.seatOf(game, id);
          const p = before >= 0 && game.seats[before];
          if (p && p.gone) { p.gone = false; p.away = false; changed(); }
          if (!p || p.left || p.name !== cleanName(a.name) || p.char !== Avatars.index(a.char)) {
            if (Poker.sit(game, id, cleanName(a.name), Avatars.index(a.char)) < 0) return net.send(`${topic}/p/${id}`, await Net.seal(key, { full: true }));
            changed();
          } else await push(id);
        } else if (a.type === 'voice') {
          if (Poker.seatOf(game, id) < 0) return;
          if (a.to === hostId) voice.receive(id, a.data);
          else await relay(a.to, id, a.data);
        } else dealer.handle(id, a);
      }).catch(() => {});
    }, up => { online = up; if (up) { announce(); changed(); } else render(); }, LOBBY);

    every(() => dealer.tick(), 500);
    every(announce, 3000);
    showTable();
    changed();
  }

  // ── 참가자 ──
  async function startGuest(r, name) {
    mode = 'guest';
    save('seated', Date.now());
    const me = await identity();
    const id = await Net.fingerprint(me.pub);
    const key = await Net.sharedKey(me.priv, r.hostPub);
    const topic = `holdem-kr/${r.room}`;
    let seq = Date.now();
    let outbox = Promise.resolve();
    const tell = a => outbox = outbox.then(async () => {
      a.seq = seq = Math.max(seq + 1, Date.now());
      const sealed = await Net.seal(key, a);
      net.send(`${topic}/h`, { pub: me.pub, ...sealed });
    }).catch(() => {});
    send = tell;
    let left = false, hostLeft = false;
    const hello = () => { if (!left) tell({ type: 'hello', name, char: myChar() }); };
    let lastStep = '';
    net = Net.connect(r.broker, `${topic}/p/${id}`, async msg => {
      try {
        const v = await Net.open(key, msg);
        if (v.bye) { hostLeft = true; lastSeen = Date.now() - 14000; return; }
        lastSeen = Date.now(); hostLeft = false;
        if (v.voice) return void (voice && voice.receive(v.voice.from, v.voice.data));
        if (v.full) { left = true; save('seated', null); return goHome('방이 꽉 찼어요 (최대 8명).'); }
        const sig = JSON.stringify({ ...v, left: 0 }); // 남은 시간만 달라진 것은 다시 그리지 않는다
        view = v;
        setClock(v);
        if (sig !== lastStep) { lastStep = sig; render(); } else renderStatus();
      } catch (e) { /* 다른 키의 메시지 */ }
    }, up => { online = up; if (up) hello(); renderStatus(); });
    every(hello, 4000);
    every(() => { if (!view && online) hello(); }, 1000); // 앉기 전에는 자주 두드린다
    setupVoice(id, (to, data) => tell({ type: 'voice', to, data }));
    every(renderStatus, 2000);
    lastSeen = Date.now();
    let looking = false;
    // 나는 몇 번째로 이어받을 차례인가 (구경 중인 사람은 뒤로)
    const rank = () => {
      const line = view.seats.filter(p => p && !p.left && p.id !== view.host).sort((a, b) => a.away - b.away);
      return Math.max(0, line.findIndex(p => p.id === id));
    };
    every(async () => {
      if (looking || left || !online || Date.now() - lastSeen < 14000) return; // 화면이 뒤에 있어도 확인한다
      looking = true;
      const mine = session;
      try {
        const found = await Net.findTable(LOBBY);
        if (mine === session) {
          const b = found.beacon;
          if (b && b.room !== r.room) await move(() => startGuest({ broker: found.broker, room: b.room, hostPub: b.pub }, name));
          else if (!view) { if (!b) await move(() => enter(name)); }
          else if (Date.now() - lastSeen > 16000 + rank() * 9000) {
            const game = Poker.restore(view, hostLeft);
            const next = { room: Net.randomId(9), broker: found.broker, name, game, opts: game.opts, epoch: (view.epoch || 0) + 1 };
            await move(() => startHost(next));
          }
        }
      } catch (e) { /* 다음에 다시 */ }
      looking = false;
    }, 3000);
    showTable();
    render();
  }

  // ── 연습 (통신 없음) ──
  function startPractice(name) {
    mode = 'practice';
    const [sb, bb] = $('blinds').value.split('/').map(Number);
    const game = Poker.createGame({ startChips: Number($('chips').value), sb, bb });
    const bots = [['bot1', '봇 민수'], ['bot2', '봇 지영'], ['bot3', '봇 태호']];
    Poker.sit(game, 'me', name, myChar());
    bots.forEach(([id, n], i) => Poker.sit(game, id, n, (myChar() + i + 1) % Avatars.count));
    const dealer = makeDealer(game, () => { view = Poker.view(game, 'me'); view.running = dealer.running; view.left = dealer.left(); setClock(view); render(); });
    send = a => a.type === 'start' ? dealer.start() : dealer.handle('me', a);
    let botStep = -1, botAt = 0;
    every(() => {
      dealer.tick();
      const p = game.seats[game.turn];
      if (p && p.id !== 'me') {
        if (botStep !== game.step) { botStep = game.step; botAt = Date.now() + 1200; }
        else if (Date.now() >= botAt) {
          const l = Poker.legal(game, game.turn);
          const strength = Poker.best([...p.cards, ...game.board]).score[0];
          const roll = Math.random();
          let type = l.check ? 'check' : 'call', amount;
          if (l.canRaise && (strength >= 2 ? roll < .5 : roll < .08)) { type = 'raise'; amount = l.minTo; }
          else if (!l.check && strength === 0 && l.toCall > 20 && roll < .7) type = 'fold';
          dealer.handle(p.id, { type, amount, step: game.step });
        }
      }
      bots.forEach(([id]) => Poker.rebuy(game, id));
    }, 300);
    showTable();
    dealer.start();
  }

  // ── 화면 ──
  function showTable() { Sound.table(true); $('home').hidden = true; $('table').hidden = false; $('invite').hidden = mode === 'practice'; }
  function goHome(msg) {
    session++;
    timers.forEach(clearInterval); timers = [];
    if (net) net.close();
    if (voice) voice.stop();
    Sound.table(false); Sound.duck(false); heard = null; table = null; turnKey = '';
    voice = null; $('mic').hidden = true; $('micInfo').textContent = '';
    net = null; view = null; mode = null; shownStep = -1; lastMove = null; lastEmote = null; lastBust = null; lastTimeout = null; deadline = 0; $('timer').hidden = true; $('toast').hidden = true; $('bust').innerHTML = ''; document.querySelectorAll('.bubble').forEach(b => b.remove()); $('emotes').hidden = true; $('menu').hidden = true; $('restBtn').hidden = true; last = null; shownResult = 0; $('result').hidden = true; $('lastBtn').hidden = true; $('fx').innerHTML = '';
    $('table').hidden = true; $('home').hidden = false;
    initHome(msg);
  }

  function renderStatus() {
    let t = mode === 'practice' ? '연습 모드 (봇 상대)' : !online ? '🔴 연결 중…' : '🟢 연결됨';
    if (mode === 'guest' && online && Date.now() - lastSeen > 12000) t = '🟡 딜러 연결 확인 중';
    if (mode === 'host') t += ' · 내가 딜러';
    $('status').textContent = t;
  }

  // 인원수별로 쓰는 자리 번호 (0=아래, 시계 방향)
  const LAYOUT = [[0], [0], [0, 4], [0, 3, 5], [0, 2, 4, 6], [0, 2, 3, 5, 6], [0, 1, 3, 4, 5, 7], [0, 1, 2, 3, 5, 6, 7], [0, 1, 2, 3, 4, 5, 6, 7]];
  function seatXY(i, me) {
    const from = me < 0 ? 0 : me; // 내 자리를 항상 아래로
    const order = view.seats.map((p, s) => p ? s : -1).filter(s => s >= 0).sort((a, b) => (a - from + 8) % 8 - (b - from + 8) % 8);
    const k = LAYOUT[order.length][Math.max(0, order.indexOf(i))];
    const P = [[50, 92], [13, 76], [11, 49], [14, 21], [50, 11], [86, 21], [89, 49], [87, 76]];
    return P[k];
  }
  const seatPos = (i, me) => { const [x, y] = seatXY(i, me); return `left:clamp(54px, ${x}%, calc(100% - 54px));top:clamp(72px, ${y}%, 100%)`; };

  // 새로 들어온 베팅이 있으면 손이 칩을 놓는다
  function playMove(v) {
    const n = v.move ? v.move.n : 0;
    if (lastMove !== null && n > lastMove) {
      Sound.play(v.move.allIn ? 'allin' : 'bet');
      // 콜 소리는 칩 소리 뒤에 따라 나온다
      const felt = $('felt'), [x, y] = seatXY(v.move.seat, v.me);
      const from = { x: felt.clientWidth * x / 100, y: felt.clientHeight * y / 100 };
      const k = v.move.allIn ? .62 : .45;
      const to = { x: from.x + (felt.clientWidth / 2 - from.x) * k, y: from.y + (felt.clientHeight / 2 - from.y) * k };
      Fx.bet($('fx'), from, to, v.move.amount, v.move.allIn);
    }
    lastMove = n;
  }

  function render() {
    renderStatus();
    if (!view) { $('message').textContent = '테이블에 앉는 중이에요…'; $('actions').innerHTML = ''; return; }
    const v = view, over = v.phase === 'showdown';
    const winners = over && v.result ? v.result.winners.map(w => w.seat) : [];
    $('seats').innerHTML = v.seats.map((p, i) => {
      if (!p) return '';
      const cls = [i === v.me && 'me', seatXY(i, v.me)[0] < 30 && 'left', seatXY(i, v.me)[0] > 70 && 'right', v.turn === i && 'turn', (p.folded || (!p.inHand && v.phase !== 'waiting')) && 'folded', winners.includes(i) && 'win'].filter(Boolean).join(' ');
      const hand = over && v.result.hands[i];
      const act = hand || (p.left ? '퇴장' : p.rest ? '💤 자리비움' : p.away ? '👀 구경 중' : !p.inHand && v.phase !== 'waiting' ? '✋ 다음 판부터' : p.last);
      return `<div data-i="${i}" class="seat ${cls}" style="${seatPos(i, v.me)}"><div class="box">${Avatars.svg(p.char)}
        <div class="cards">${i === v.me ? '' : p.cards.map(c => Guide.card(c)).join('')}</div>
        <div class="name">${v.dealer === i ? '<span class="dealer">D</span>' : ''}${v.phase !== 'waiting' && i === v.sbSeat ? '<span class="blind">SB</span>' : ''}${v.phase !== 'waiting' && i === v.bbSeat ? '<span class="blind big">BB</span>' : ''}${esc(p.name)}</div>
        <div>💰${p.chips}${p.buyins > 1 ? ` <small>(충전${p.buyins - 1})</small>` : ''}</div>
        <div class="act">${esc(act || '')}</div></div>
        <div class="bet">${p.total ? Fx.stacks(p.total) + `<span>${i === v.me ? '내가 낸 칩 ' + p.total + ' · ' : p.total + '<br>'}${Fx.count(p.total)}개</span>` : ''}</div></div>`;
    }).join('');

    const count = v.seats.filter(Boolean).length;
    $('pot').textContent = v.phase === 'waiting' ? `${count} / 8명` : `팟 ${v.pot}`;
    const best = over && v.result.showdown ? v.result.winners[0].cards : [];
    $('board').innerHTML = v.board.map(c => Guide.card(c, best.includes(c) ? 'hi' : '')).join('');
    $('message').classList.toggle('won', over);
    $('message').textContent = v.phase === 'waiting' ? (mode === 'host' ? '2명 이상 모이면\n게임 시작을 눌러주세요' : '딜러가 시작하길 기다려요')
      : over ? v.result.winners.map(w => `🏆 ${w.name} 승! +${w.amount}${w.hand ? ' ' + w.hand : ''}`).join('\n')
        + (v.result.showdown ? '' : '\n(나머지 모두 폴드)') + (v.running ? '\n잠시 후 다음 판' : '')
      : v.seats[v.me] && v.seats[v.me].rest ? '자리비움 중이에요\n칩과 자리는 그대로예요'
      : v.seats[v.me] && v.seats[v.me].away ? '구경 중이에요. 끼려면 아래 ✋ 손들기'
      : v.turn === v.me ? '내 차례!' : v.seats[v.turn] ? `${v.seats[v.turn].name} 차례` : '';
    $('log').innerHTML = v.log.slice().reverse().map(l => `<li>${esc(l)}</li>`).join('');

    playCards(v);
    playPeople(v);
    remember(v);
    playTimeout(v);
    drawClock();
    $('restBtn').hidden = !v.seats[v.me] || !!v.seats[v.me].away;
    playMove(v);
    playEmote(v);
    playBust(v);
    renderResult(v);
    renderMine(v);
    renderBlinds(v);
    renderActions(v);
    if (v.turn === v.me && v.me >= 0 && shownStep !== v.step && navigator.vibrate) { try { navigator.vibrate(120); } catch (e) { /* 미지원 */ } }
    shownStep = v.step;
  }

  function playEmote(v) {
    const n = v.emote ? v.emote.n : 0;
    if (lastEmote !== null && n > lastEmote) {
      const { seat, i } = v.emote;
      document.querySelectorAll(`.bubble[data-seat="${seat}"]`).forEach(b => b.remove());
      const b = document.createElement('div');
      b.className = 'bubble';
      b.dataset.seat = seat;
      b.textContent = EMOTES[i];
      document.body.appendChild(b); // 테이블 밖으로도 나올 수 있게
      const at = $('seats').querySelector(`[data-i="${seat}"]`);
      if (at) {
        const r = at.getBoundingClientRect(), half = b.offsetWidth / 2;
        b.style.left = Math.max(half + 4, Math.min(innerWidth - half - 4, r.left + r.width / 2)) + scrollX + 'px';
        b.style.top = Math.max(2, r.top - b.offsetHeight - 6) + scrollY + 'px';
      }
      Sound.play('emote');
      setTimeout(() => b.remove(), 3000);
    }
    lastEmote = n;
  }

  // 새 판은 섞고 돌리는 소리, 공용카드가 깔리면 뒤집는 소리
  let heard = null;
  function playCards(v) {
    const now = { hand: v.handNo, board: v.board.length, did: v.did ? v.did.n : 0, over: v.phase === 'showdown' };
    if (heard) {
      if (now.did > heard.did && v.did.kind !== 'raise') Sound.play(v.did.kind, v.did.kind === 'call' ? .25 : 0);
      if (now.over && !heard.over) {
        // 승부를 보는 판은 공개 효과음 뒤에 승리음
        const shown = v.result && v.result.showdown;
        if (shown) Sound.play('showdown', .3);
        Sound.play('win', shown ? 2 : .5);
      }
      if (now.hand > heard.hand) { Sound.play('shuffle'); Sound.play('deal', 1.3); }
      else for (let i = 0; i < now.board - heard.board; i++) Sound.play('flip', i * .18);
    }
    heard = now;
  }

  // 테이블이 사라져도 이어갈 수 있게, 본 칩을 이 기기에도 적어 둔다
  function remember(v) {
    if (mode !== 'host' && mode !== 'guest') return;
    const bank = Object.assign(load('bank') || {}, v.bank);
    v.seats.forEach(q => {
      if (!q || (q.chips === 0 && q.allIn)) return;
      if (q.chips > 0) bank[q.id] = { chips: q.chips, buyins: q.buyins };
      else delete bank[q.id];
    });
    save('bank', bank);
  }

  // 차례 제한 시간 표시
  let deadline = 0, lastTimeout = null;
  function setClock(v) { deadline = v.turn >= 0 ? Date.now() + v.left : 0; drawClock(); }
  function drawClock() {
    const v = view, box = $('timer');
    const p = v && v.turn >= 0 && v.seats[v.turn];
    box.hidden = !(mode && p && deadline);
    if (box.hidden) return;
    const sec = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    const mine = v.turn === v.me;
    $('timerText').textContent = mine ? `⏱ 내 차례 ${sec}초 · 지나면 자동 ${v.legal && v.legal.check ? '체크' : '폴드'}` : `⏱ ${p.name} 차례 ${sec}초`;
    $('timerBar').style.width = Math.min(100, sec / (TURN_MS / 1000) * 100) + '%';
    box.classList.toggle('mine', mine);
    box.classList.toggle('low', sec <= 10);
  }
  setInterval(drawClock, 500);
  function playTimeout(v) {
    const n = v.timeout ? v.timeout.n : 0;
    if (lastTimeout !== null && n > lastTimeout) {
      const { seat, type } = v.timeout, what = type === 'check' ? '체크' : '폴드';
      const who = seat === v.me ? '내가' : v.seats[seat] ? v.seats[seat].name + '님이' : '';
      if (who) toast(`⏰ ${who} 60초를 넘겨 자동 ${what}됐어요`);
    }
    lastTimeout = n;
  }
  function toast(text) {
    const t = $('toast');
    t.textContent = text;
    t.hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => t.hidden = true, 4000);
  }

  // 입장, 칩 다시 받기, 내 차례 알림
  let table = null, turnKey = '';
  function playPeople(v) {
    const now = new Map(v.seats.filter(p => p && !p.left).map(p => [p.id, p.buyins]));
    if (table) {
      if ([...now.keys()].some(id => !table.has(id))) Sound.play('join');
      if ([...now].some(([id, n]) => table.has(id) && n > table.get(id))) Sound.play('rebuy');
    }
    table = now;
    const key = v.me >= 0 && v.turn === v.me ? v.handNo + ':' + v.step : '';
    if (key && key !== turnKey) Sound.play('turn', .4);
    turnKey = key;
  }
  // 남은 시간 10초부터 1초마다
  setInterval(() => {
    const left = deadline - Date.now();
    if (mode && turnKey && left > 0 && left <= 10000) Sound.play('timer');
  }, 1000);

  // ── 승부 결과 ──
  let last = null, shownResult = 0;
  const num = n => ({ 14: 'A', 13: 'K', 12: 'Q', 11: 'J' })[n] || String(n);
  const subject = hand => hand + (hand === '트리플' ? '이' : '가');
  function reason(table) {
    const top = table[0];
    const next = table.find(t => Poker.compare(top.score, t.score) !== 0);
    if (!next) return '패가 똑같아서 나눠 가졌어요.';
    if (top.hand !== next.hand) return `${subject(top.hand)} ${next.hand}보다 높은 족보예요.`;
    const i = top.score.findIndex((x, k) => k > 0 && x !== next.score[k]);
    return `둘 다 ${top.hand}지만 숫자에서 갈렸어요: ${num(top.score[i])} > ${num(next.score[i])}`;
  }
  function resultHtml(r) {
    const title = r.winners.map(w => `🏆 ${esc(w.name)} 승! +${w.amount}`).join('<br>');
    if (!r.showdown) return `<h3>${title}</h3><p>다른 사람이 모두 폴드해서<br>패를 공개하지 않고 이겼어요.</p>`;
    const rows = r.table.map(t => `<div class="hand${t.amount ? ' won' : ''}">
      <div><b>${esc(t.name)}</b> · ${t.hand}</div>
      <div class="five">${t.cards.map(c => Guide.card(c, t.hole.includes(c) ? 'hi' : '')).join('')}</div></div>`).join('');
    return `<h3>${title}</h3><p>${reason(r.table)}</p>${rows}<small>노란 테두리 = 손에 들고 있던 카드</small>`;
  }
  function showResult() {
    $('result').innerHTML = resultHtml(last) + '<button>닫기</button>';
    $('result').querySelector('button').onclick = () => $('result').hidden = true;
    $('result').hidden = false;
    $('result').scrollTop = 0;
  }
  function renderResult(v) {
    if (v.phase === 'showdown' && v.result) {
      last = v.result;
      // 승부를 본 판은 모두에게, 폴드로 끝난 판은 이긴 사람에게 자동으로 띄운다
      if (shownResult !== v.handNo) {
        shownResult = v.handNo;
        if (last.showdown || last.winners.some(w => w.seat === v.me)) showResult();
        else $('result').hidden = true;
      }
    } else if (v.phase === 'preflop' && shownResult && shownResult !== v.handNo) {
      shownResult = 0;
      $('result').hidden = true;
    }
    $('lastBtn').hidden = !last;
  }
  $('lastBtn').onclick = () => last && ($('result').hidden ? showResult() : ($('result').hidden = true));

  function renderBlinds(v) {
    const role = v.phase === 'waiting' || v.me < 0 || !v.seats[v.me].inHand ? ''
      : v.me === v.sbSeat ? `<b>나는 이번 판 스몰블라인드</b> · ${v.sb}칩을 먼저 냈어요`
      : v.me === v.bbSeat ? `<b>나는 이번 판 빅블라인드</b> · ${v.bb}칩을 먼저 냈어요` : '';
    $('blindInfo').innerHTML = `${role ? `<div>${role}</div>` : ''}
      <span class="blind">SB</span> 스몰블라인드 ${v.sb}: 카드 보기 전에 먼저 내는 작은 참가비<br>
      <span class="blind big">BB</span> 빅블라인드 ${v.bb}: 그 두 배. 첫 베팅의 기준 금액<br>
      <small>판마다 옆자리로 돌아가요. 낸 칩은 내 베팅에 포함돼요.</small>`;
  }

  // 누가 칩을 다 잃으면, 결과를 잠깐 본 뒤 경비원이 끌고 나간다
  function playBust(v) {
    const n = v.bust ? v.bust.n : 0;
    if (lastBust !== null && n > lastBust) {
      const names = v.bust.names;
      timers.push(setTimeout(() => { $('result').hidden = true; Fx.bust($('bust'), names); }, 3500));
    }
    lastBust = n;
  }

  function renderMine(v) {
    const p = v.seats[v.me];
    $('myCards').innerHTML = p ? p.cards.map(c => Guide.card(c, 'big')).join('') : '';
    $('tip').textContent = !p || !p.cards.length ? '' : p.folded ? '이번 판은 폴드'
      : v.me === v.sbSeat ? `내가 스몰블라인드 (${v.sb})` : v.me === v.bbSeat ? `내가 빅블라인드 (${v.bb})` : '';
  }

  function renderActions(v) {
    const box = $('actions');
    const p = v.seats[v.me];
    const l = v.legal;
    box.innerHTML = '';
    const button = (label, sub, fn, primary) => {
      const b = document.createElement('button');
      b.innerHTML = `${label}${sub ? `<small>${sub}</small>` : ''}`;
      if (primary) b.className = 'primary';
      b.onclick = fn;
      box.appendChild(b);
      return b;
    };
    if (p && p.away) button(p.rest ? '↩ 돌아오기' : '✋ 손들고 끼기', '다음 판부터 카드를 받아요', () => send({ type: 'in' }), true);
    if (p && p.chips === 0 && (!p.inHand || v.phase === 'showdown')) button('칩 다시 받기', '게임칩이라 공짜', () => send({ type: 'rebuy' }), true);
    if (mode === 'host' && (v.phase === 'waiting' || (v.phase === 'showdown' && !v.running))) {
      const n = v.seats.filter(q => q && q.chips > 0 && !q.away && !q.left).length;
      button('게임 시작', n < 2 ? '2명 이상 필요' : `${n}명`, () => send({ type: 'start' }), true).disabled = n < 2;
    }
    if (!l) { raiseOpen = false; return; }
    const step = v.step;
    const go = (type, amount) => {
      raiseOpen = false; box.innerHTML = '';
      send({ type, amount, step });
      setTimeout(() => { if (view && view.step === step && view.legal) renderActions(view); }, 3000);
    };
    button('폴드', '포기', () => go('fold'));
    if (l.check) button('체크', '그냥 넘기기', () => go('check'), true);
    else button(l.toCall >= p.chips ? `올인 ${l.toCall}` : `콜 ${l.toCall}`, '따라가기', () => go('call'), true);
    if (!l.canRaise) return;
    button(v.seats.some(q => q && q.bet) ? '레이즈' : '벳', '더 걸기', () => { raiseOpen = raiseOpen === step ? false : step; renderActions(v); });
    if (raiseOpen !== step) return;
    const wrap = document.createElement('div');
    wrap.className = 'raise';
    wrap.innerHTML = `<input type="range" min="${l.minTo}" max="${l.maxTo}" value="${l.minTo}">`;
    const input = wrap.firstChild;
    const ok = document.createElement('button');
    ok.className = 'primary';
    const label = () => ok.textContent = Number(input.value) >= l.maxTo ? `올인 ${l.maxTo}` : `${input.value}까지 걸기`;
    const clamp = x => Math.max(l.minTo, Math.min(l.maxTo, Math.round(x)));
    const called = v.pot + l.toCall, base = p.bet + l.toCall;
    [['최소', l.minTo], ['팟 절반', base + called / 2], ['팟', base + called], ['올인', l.maxTo]].forEach(([t, x]) => {
      const b = document.createElement('button');
      b.textContent = t;
      b.onclick = () => { input.value = clamp(x); label(); };
      wrap.appendChild(b);
    });
    input.oninput = label;
    ok.onclick = () => go('raise', Number(input.value));
    label();
    wrap.appendChild(ok);
    box.appendChild(wrap);
  }

  // ── 튜토리얼 ──
  let page = 0;
  function showPage(n) {
    page = Math.max(0, Math.min(Guide.PAGES.length - 1, n));
    $('guideBody').innerHTML = Guide.PAGES[page];
    $('gPage').textContent = `${page + 1} / ${Guide.PAGES.length}`;
    $('gPrev').disabled = page === 0;
    $('gNext').textContent = page === Guide.PAGES.length - 1 ? '끝' : '다음';
    $('guide').scrollTop = 0;
  }
  const openGuide = n => { showPage(n); $('guide').showModal(); };
  $('gPrev').onclick = () => showPage(page - 1);
  $('gNext').onclick = () => page === Guide.PAGES.length - 1 ? $('guide').close() : showPage(page + 1);
  $('gClose').onclick = () => $('guide').close();
  $('guideBody').onclick = e => {
    const b = e.target.closest('[data-choice]');
    if (!b) return;
    const q = b.parentElement;
    const right = b.dataset.choice === q.dataset.answer;
    q.querySelector('.feedback').textContent = right ? '⭕ 정답! ' + q.dataset.why : '❌ 다시 골라보세요';
  };

  EMOTES.forEach((text, i) => {
    const b = document.createElement('button');
    b.textContent = text;
    b.onclick = () => { if (send) send({ type: 'emote', i }); $('emotes').hidden = true; };
    $('emotes').appendChild(b);
  });
  const soundLabels = () => {
    $('bgmBtn').textContent = Sound.on.bgm ? '🎵 음악 켬' : '🎵 음악 끔';
    $('sfxBtn').textContent = Sound.on.sfx ? '🔊 효과음 켬' : '🔇 효과음 끔';
  };
  $('bgmBtn').onclick = () => { Sound.toggle('bgm'); soundLabels(); };
  $('sfxBtn').onclick = () => { Sound.toggle('sfx'); soundLabels(); };
  soundLabels();
  $('restBtn').onclick = () => {
    if (view && view.turn === view.me && !confirm('지금 자리를 비우면 이번 판은 폴드돼요. 비울까요?')) return;
    if (send) send({ type: 'out' });
    $('menu').hidden = true;
  };
  const panel = (open, close) => () => { $(open).hidden = !$(open).hidden; $(close).hidden = true; };
  $('emoteBtn').onclick = panel('emotes', 'menu');
  $('menuBtn').onclick = panel('menu', 'emotes');
  $('rankList').innerHTML = Guide.rankList();
  $('ranks').open = load('ranksOpen') === null ? innerWidth >= 900 : load('ranksOpen') === true;
  $('ranks').ontoggle = () => save('ranksOpen', $('ranks').open);

  // ── 첫 화면 ──
  const myChar = () => Avatars.index(load('char'));
  function renderChars() {
    $('chars').innerHTML = Avatars.names.map((n, i) =>
      `<button type="button" data-char="${i}" aria-pressed="${i === myChar()}">${Avatars.svg(i)}<span>${n}</span></button>`).join('');
  }
  $('chars').onclick = e => {
    const b = e.target.closest('[data-char]');
    if (!b) return;
    save('char', Number(b.dataset.char));
    renderChars();
  };
  const nameValue = () => {
    const n = $('name').value.trim();
    if (!n) { $('name').focus(); showMsg('닉네임을 먼저 적어주세요.'); return null; }
    save('name', n);
    return n;
  };
  const showMsg = m => { $('homeMsg').textContent = m || ''; $('homeMsg').hidden = !m; };

  function initHome(msg) {
    $('name').value = load('name') || '';
    renderChars();
    $('inapp').hidden = !/KAKAOTALK/i.test(navigator.userAgent);
    showMsg(msg);
    if (!window.isSecureContext || !crypto.subtle) showMsg('https 주소로 열어야 게임할 수 있어요.');
  }

  // 열린 테이블이 있으면 앉고, 없으면 내가 딜러가 되어 연다
  async function enter(name) {
    const mine = ++session;
    $('enter').disabled = true;
    showMsg('테이블 찾는 중…');
    try {
      const found = await Net.findTable(LOBBY);
      if (mine !== session || mode) return;
      showMsg('');
      const b = found.beacon;
      let host = load('host');
      if (host && (host.v !== 2 || Date.now() - host.at > 12 * 3600000)) host = null;
      if (b && !(host && host.room === b.room)) await startGuest({ broker: found.broker, room: b.room, hostPub: b.pub }, name);
      else {
        if (!host) {
          const [sb, bb] = $('blinds').value.split('/').map(Number);
          host = { room: Net.randomId(9), opts: { startChips: Number($('chips').value), sb, bb } };
        }
        await startHost(Object.assign(host, { name, broker: found.broker }));
      }
    } catch (e) { showMsg(e.message); }
    finally { $('enter').disabled = false; }
  }
  $('enter').onclick = () => { const n = nameValue(); if (n) enter(n); };
  $('learn').onclick = () => openGuide(0);
  $('help').onclick = () => openGuide(Guide.rankingPage);
  $('practice').onclick = () => startPractice(cleanName($('name').value || '나'));
  $('exit').onclick = () => {
    if (mode === 'host') {
      if (!confirm('나가면 다른 사람이 딜러를 이어받아요. 하던 판은 낸 칩을 돌려주고 새로 시작해요. 나갈까요?')) return;
      save('host', null); save('seated', null);
      mode = null;
      timers.forEach(clearInterval); timers = [];
      return void farewell().finally(() => setTimeout(() => goHome(), 300));
    } else if (mode === 'guest') {
      if (!confirm('게임에서 나갈까요?')) return;
      save('seated', null);
      send({ type: 'leave' });
      timers.forEach(clearInterval); timers = [];
      return void setTimeout(() => goHome(), 300);
    }
    goHome();
  };
  $('invite').onclick = async () => {
    const url = location.origin + location.pathname;
    try {
      if (navigator.share) await navigator.share({ title: '한판 홀덤', text: '포커 한 판 하자 🃏', url });
      else { await navigator.clipboard.writeText(url); alert('링크를 복사했어요. 카톡에 붙여넣으세요.'); }
    } catch (e) {
      if (e.name !== 'AbortError') prompt('이 링크를 복사해서 카톡에 보내세요', url);
    }
  };

  // 딜러였던 사람이 새로고침하면 바로 이어간다
  (function boot() {
    history.replaceState(null, '', location.pathname + location.search);
    initHome();
    const host = load('host'), name = load('name');
    const seated = Math.max(host ? host.at : 0, load('seated') || 0);
    if (name && Date.now() - seated < 12 * 3600000) enter(name);
  })();
})();
