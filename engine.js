// 텍사스 홀덤 규칙 엔진. 화면·통신과 분리된 순수 로직.
(function (root) {
  const RANKS = '23456789TJQKA';
  const SUITS = 'shdc';
  const MAX_SEATS = 8;
  const NAMES = ['하이카드', '원페어', '투페어', '트리플', '스트레이트', '플러시', '풀하우스', '포카드', '스트레이트 플러시'];

  function randInt(n) {
    const a = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / n) * n;
    do crypto.getRandomValues(a); while (a[0] >= limit);
    return a[0] % n;
  }
  function newDeck() {
    const d = [];
    for (const r of RANKS) for (const s of SUITS) d.push(r + s);
    for (let i = d.length - 1; i > 0; i--) {
      const j = randInt(i + 1);
      [d[i], d[j]] = [d[j], d[i]];
    }
    return d;
  }

  const val = c => RANKS.indexOf(c[0]) + 2;

  // 5장 평가: [족보번호, 비교값...]
  function eval5(cards) {
    const v = cards.map(val).sort((a, b) => b - a);
    const flush = cards.every(c => c[1] === cards[0][1]);
    const counts = {};
    v.forEach(x => counts[x] = (counts[x] || 0) + 1);
    const groups = Object.keys(counts).map(Number).sort((a, b) => counts[b] - counts[a] || b - a);
    let straight = 0;
    if (groups.length === 5) {
      if (v[0] - v[4] === 4) straight = v[0];
      else if (v[0] === 14 && v[1] === 5) straight = 5;
    }
    if (straight && flush) return [8, straight];
    if (counts[groups[0]] === 4) return [7, ...groups];
    if (counts[groups[0]] === 3 && counts[groups[1]] === 2) return [6, ...groups];
    if (flush) return [5, ...v];
    if (straight) return [4, straight];
    if (counts[groups[0]] === 3) return [3, ...groups];
    if (counts[groups[0]] === 2 && counts[groups[1]] === 2) return [2, ...groups];
    if (counts[groups[0]] === 2) return [1, ...groups];
    return [0, ...v];
  }
  function compare(a, b) {
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      const d = (a[i] || 0) - (b[i] || 0);
      if (d) return d;
    }
    return 0;
  }
  // 2~7장 중 가장 센 5장
  function best(cards) {
    if (cards.length < 5) {
      const counts = {};
      cards.map(val).forEach(x => counts[x] = (counts[x] || 0) + 1);
      const g = Object.keys(counts).map(Number).sort((a, b) => counts[b] - counts[a] || b - a);
      const c0 = counts[g[0]], c1 = counts[g[1]];
      const cat = c0 === 4 ? 7 : c0 === 3 ? 3 : c0 === 2 ? (c1 === 2 ? 2 : 1) : 0;
      return { score: [cat, ...g], cards: cards.slice(), name: NAMES[cat] };
    }
    let top = null;
    const pick = (start, chosen) => {
      if (chosen.length === 5) {
        const score = eval5(chosen);
        if (!top || compare(score, top.score) > 0) top = { score, cards: chosen.slice() };
        return;
      }
      for (let i = start; i <= cards.length - (5 - chosen.length); i++) {
        chosen.push(cards[i]); pick(i + 1, chosen); chosen.pop();
      }
    };
    pick(0, []);
    top.name = top.score[0] === 8 && top.score[1] === 14 ? '로열 플러시' : NAMES[top.score[0]];
    return top;
  }

  function createGame(opts) {
    return {
      opts: Object.assign({ startChips: 1000, sb: 5, bb: 10 }, opts),
      seats: Array(MAX_SEATS).fill(null),
      phase: 'waiting', // waiting | preflop | flop | turn | river | showdown
      handNo: 0, step: 0, dealer: -1, turn: -1,
      board: [], deck: [], currentBet: 0, minRaise: 0,
      bank: {}, // 나간 사람이 남긴 칩: id -> { chips, buyins }
      result: null, log: []
    };
  }

  const inHand = p => p && p.inHand && !p.folded;
  const canAct = p => inHand(p) && !p.allIn;
  const pot = g => g.seats.reduce((s, p) => s + (p ? p.total : 0), 0);

  function log(g, msg) { g.log.push(msg); if (g.log.length > 30) g.log.shift(); }

  function nextSeat(g, from, pred) {
    for (let i = 1; i <= MAX_SEATS; i++) {
      const s = (from + i + MAX_SEATS) % MAX_SEATS;
      if (pred(g.seats[s])) return s;
    }
    return -1;
  }
  const seatOf = (g, id) => g.seats.findIndex(p => p && p.id === id);
  // 자리를 비울 때 남은 칩을 맡아 둔다. 다 잃었으면 다음에는 새로 시작한다.
  function keep(g, id, chips, buyins) {
    if (chips > 0) g.bank[id] = { chips, buyins };
    else delete g.bank[id];
  }

  function sit(g, id, name, char = 0) {
    let s = seatOf(g, id);
    if (s >= 0) { g.seats[s].name = name; g.seats[s].char = char; g.seats[s].left = false; return s; }
    s = g.seats.findIndex(p => !p);
    if (s < 0) return -1;
    const saved = g.bank[id];
    delete g.bank[id];
    g.seats[s] = { id, name, char, chips: saved ? saved.chips : g.opts.startChips, cards: [], bet: 0, total: 0, inHand: false,
      folded: false, allIn: false, acted: false, raiseLocked: false, left: false, away: g.handNo > 0, buyins: saved ? saved.buyins : 1, last: '' };
    log(g, saved ? `${name} 님 입장 (남은 칩 ${saved.chips} 그대로)` : `${name} 님 입장`);
    return s;
  }

  function leave(g, id) {
    const s = seatOf(g, id);
    if (s < 0) return;
    const p = g.seats[s];
    log(g, `${p.name} 님 퇴장`);
    p.left = true;
    if (p.inHand && g.phase !== 'showdown' && g.phase !== 'waiting') {
      if (!p.folded && !p.allIn) {
        p.folded = true; p.last = '폴드';
        if (g.seats.filter(inHand).length === 1 || g.turn === s) progress(g, s);
        else if (g.seats.filter(canAct).every(q => q.acted && q.bet === g.currentBet)) progress(g, s);
      }
    } else { keep(g, p.id, p.chips, p.buyins); g.seats[s] = null; }
  }

  // 연결이 끊긴 사람은 폴드시키고 구경 상태로 둔다 (자리와 칩은 유지)
  function sitOut(g, id, manual) {
    const s = seatOf(g, id);
    const p = g.seats[s];
    if (!p) return;
    p.away = true; p.gone = !manual; p.rest = !!manual;
    log(g, `${p.name} 님 ${manual ? '자리비움' : '연결 끊김'}`);
    if (p.inHand && !p.folded && !p.allIn && g.phase !== 'showdown' && g.phase !== 'waiting') {
      p.folded = true; p.last = '폴드';
      if (g.seats.filter(inHand).length === 1 || g.turn === s || g.seats.filter(canAct).every(q => q.acted && q.bet === g.currentBet)) progress(g, s);
    }
  }

  // 딜러가 사라졌을 때, 남은 사람이 보던 화면으로 테이블을 다시 차린다. 하던 판은 낸 칩을 돌려준다.
  function restore(v, hostLeft) {
    const g = createGame({ startChips: v.startChips, sb: v.sb, bb: v.bb });
    Object.assign(g.bank, v.bank);
    v.seats.forEach((q, i) => {
      if (!q) return;
      if (q.left || (hostLeft && q.id === v.host)) return keep(g, q.id, q.chips + (q.left ? 0 : q.total), q.buyins);
      const lost = q.id === v.host;
      g.seats[i] = { id: q.id, name: q.name, char: q.char, chips: q.chips + q.total, cards: [], bet: 0, total: 0, inHand: false, folded: false,
        allIn: false, acted: false, raiseLocked: false, left: false, away: lost || q.away, rest: q.rest, gone: lost, buyins: q.buyins, last: '' };
    });
    g.handNo = v.handNo; g.dealer = v.dealer; g.step = v.step + 1000;
    log(g, '딜러가 바뀌었어요. 낸 칩은 돌려드려요');
    return g;
  }

  function raiseHand(g, id) {
    const p = g.seats[seatOf(g, id)];
    if (!p || !p.away) return false;
    p.away = false; p.rest = false;
    log(g, `✋ ${p.name} 님 참여`);
    return true;
  }

  function rebuy(g, id) {
    const p = g.seats[seatOf(g, id)];
    if (!p || p.chips > 0 || (p.inHand && g.phase !== 'showdown' && g.phase !== 'waiting')) return false;
    p.chips = g.opts.startChips; p.buyins++;
    log(g, `${p.name} 님 칩 다시 받음`);
    return true;
  }

  function put(p, amount) {
    const a = Math.min(amount, p.chips);
    p.chips -= a; p.bet += a; p.total += a;
    if (p.chips === 0) p.allIn = true;
    return a;
  }

  const ready = p => p && !p.left && !p.away && p.chips > 0;

  function startHand(g) {
    if (!['waiting', 'showdown'].includes(g.phase)) return false;
    g.seats.forEach((p, i) => { if (p && p.left) { keep(g, p.id, p.chips, p.buyins); g.seats[i] = null; } });
    const players = g.seats.filter(ready);
    g.board = []; g.result = null; g.turn = -1;
    g.seats.forEach(p => {
      if (!p) return;
      Object.assign(p, { cards: [], bet: 0, total: 0, inHand: ready(p), folded: false, allIn: false, acted: false, raiseLocked: false, last: '' });
    });
    if (players.length < 2) { g.phase = 'waiting'; return false; }
    g.handNo++; g.step++;
    g.deck = newDeck();
    g.phase = 'preflop';
    const playing = p => p && p.inHand;
    g.dealer = nextSeat(g, g.dealer, playing);
    const sbSeat = players.length === 2 ? g.dealer : nextSeat(g, g.dealer, playing);
    const bbSeat = nextSeat(g, sbSeat, playing);
    g.seats.forEach(p => { if (playing(p)) p.cards = [g.deck.pop(), g.deck.pop()]; });
    g.sbSeat = sbSeat; g.bbSeat = bbSeat;
    put(g.seats[sbSeat], g.opts.sb); g.seats[sbSeat].last = '스몰블라인드';
    put(g.seats[bbSeat], g.opts.bb); g.seats[bbSeat].last = '빅블라인드';
    g.currentBet = g.opts.bb;
    g.minRaise = g.opts.bb;
    log(g, `── ${g.handNo}번째 판 ──`);
    progress(g, bbSeat);
    return true;
  }

  // 현재 차례가 할 수 있는 것
  function legal(g, s) {
    const p = g.seats[s];
    if (!p || g.turn !== s) return null;
    const toCall = Math.max(0, g.currentBet - p.bet);
    const maxTo = p.bet + p.chips;
    const othersCanAct = g.seats.some((q, i) => i !== s && canAct(q));
    const canRaise = !p.raiseLocked && maxTo > g.currentBet && othersCanAct;
    return {
      toCall: Math.min(toCall, p.chips), check: toCall === 0, canRaise,
      minTo: Math.min(g.currentBet + g.minRaise, maxTo), maxTo, pot: pot(g)
    };
  }

  function act(g, id, type, amount) {
    const s = seatOf(g, id);
    const l = s >= 0 && legal(g, s);
    if (!l) return false;
    const p = g.seats[s];
    const before = p.chips;
    if (type === 'fold') { p.folded = true; p.last = '폴드'; }
    else if (type === 'check') { if (!l.check) return false; p.last = '체크'; }
    else if (type === 'call') {
      if (l.check) p.last = '체크';
      else { put(p, l.toCall); p.last = p.allIn ? '올인' : '콜'; }
    } else if (type === 'raise') {
      const to = Math.floor(Number(amount));
      if (!l.canRaise || !(to >= l.minTo && to <= l.maxTo)) return false;
      const by = to - g.currentBet;
      const full = by >= g.minRaise;
      const wasBet = g.currentBet === 0;
      put(p, to - p.bet);
      g.currentBet = to;
      // 정식 레이즈면 모두 다시 행동. 모자란 올인은 이미 행동한 사람의 레이즈 권한을 다시 열지 않는다.
      g.seats.forEach((q, i) => {
        if (i === s || !canAct(q)) return;
        if (full) q.raiseLocked = false;
        else if (q.acted) q.raiseLocked = true;
        q.acted = false;
      });
      if (full) g.minRaise = by;
      p.last = p.allIn ? '올인' : wasBet ? `벳 ${to}` : `레이즈 ${to}`;
    } else return false;
    p.acted = true;
    g.step++;
    const kind = type === 'call' && l.check ? 'check' : type;
    g.did = { n: (g.did ? g.did.n : 0) + 1, kind };
    if (before > p.chips) g.move = { n: g.step, seat: s, amount: before - p.chips, allIn: p.allIn };
    log(g, `${p.name}: ${p.last}${type === 'call' && !l.check ? ' ' + l.toCall : ''}`);
    progress(g, s);
    return true;
  }

  // 다음 차례를 정하거나, 베팅 라운드를 끝낸다
  function progress(g, from) {
    if (g.seats.filter(inHand).length === 1) return finish(g);
    const actors = g.seats.filter(canAct);
    const needs = p => canAct(p) && (p.bet < g.currentBet || !p.acted);
    const settled = actors.length === 0 || (actors.length === 1 && actors[0].bet >= g.currentBet);
    const next = settled ? -1 : nextSeat(g, from, needs);
    if (next >= 0) { g.turn = next; g.step++; return; }
    nextStreet(g);
  }

  function nextStreet(g) {
    refund(g);
    g.seats.forEach(p => { if (p) { p.bet = 0; p.acted = false; p.raiseLocked = false; if (canAct(p)) p.last = ''; } });
    g.currentBet = 0; g.minRaise = g.opts.bb; g.turn = -1; g.step++;
    if (g.phase === 'river') return finish(g);
    if (g.phase === 'preflop') { g.phase = 'flop'; g.board.push(g.deck.pop(), g.deck.pop(), g.deck.pop()); }
    else { g.phase = g.phase === 'flop' ? 'turn' : 'river'; g.board.push(g.deck.pop()); }
    progress(g, g.dealer);
  }

  // 아무도 받지 않은 초과 베팅은 돌려준다
  function refund(g) {
    const sorted = g.seats.filter(p => p && p.total > 0).sort((a, b) => b.total - a.total);
    if (!sorted.length) return;
    const extra = sorted[0].total - (sorted[1] ? sorted[1].total : 0);
    if (extra > 0 && !sorted[0].folded) {
      sorted[0].chips += extra; sorted[0].total -= extra; sorted[0].bet -= Math.min(extra, sorted[0].bet);
      if (sorted[0].chips > 0) sorted[0].allIn = false;
    }
  }

  function finish(g) {
    refund(g);
    const alive = g.seats.map((p, i) => ({ p, i })).filter(x => inHand(x.p));
    const winners = {}; // seat -> 받은 칩
    const hands = {};
    const total = pot(g);
    if (alive.length === 1) winners[alive[0].i] = total;
    else {
      while (g.board.length < 5) g.board.push(g.deck.pop());
      alive.forEach(x => hands[x.i] = best([...x.p.cards, ...g.board]));
      // 사이드팟: 살아있는 사람들의 투입액 단계별로 나눠 계산
      const levels = [...new Set(alive.map(x => x.p.total))].sort((a, b) => a - b);
      let prev = 0;
      levels.forEach((level, li) => {
        const last = li === levels.length - 1;
        let amount = 0;
        g.seats.forEach(p => { if (p) amount += Math.max(0, (last ? p.total : Math.min(p.total, level)) - prev); });
        prev = level;
        const elig = alive.filter(x => x.p.total >= level);
        const top = elig.reduce((m, x) => compare(hands[x.i].score, m) > 0 ? hands[x.i].score : m, [-1]);
        const win = elig.filter(x => compare(hands[x.i].score, top) === 0)
          .sort((a, b) => (a.i - g.dealer + 7) % 8 - (b.i - g.dealer + 7) % 8);
        win.forEach((x, k) => {
          winners[x.i] = (winners[x.i] || 0) + Math.floor(amount / win.length) + (k < amount % win.length ? 1 : 0);
        });
      });
    }
    const lines = Object.entries(winners).map(([i, amt]) => {
      const p = g.seats[i];
      p.chips += amt;
      return { seat: Number(i), name: p.name, amount: amt, hand: hands[i] ? hands[i].name : '', cards: hands[i] ? hands[i].cards : [] };
    });
    // 승부에 참여한 사람들의 패 (센 순서). 족보를 이루는 카드가 앞에 오게 정렬한다.
    const table = Object.entries(hands).map(([i, h]) => {
      const p = g.seats[i];
      const count = c => h.cards.filter(d => d[0] === c[0]).length;
      const wheel = (h.score[0] === 4 || h.score[0] === 8) && h.score[1] === 5;
      const v = c => wheel && c[0] === 'A' ? 1 : val(c);
      return { seat: Number(i), name: p.name, hand: h.name, score: h.score, hole: p.cards,
        cards: h.cards.slice().sort((a, b) => count(b) - count(a) || v(b) - v(a)), amount: winners[i] || 0 };
    }).sort((a, b) => compare(b.score, a.score));
    g.result = {
      table, board: g.board.slice(), pot: total, winners: lines, showdown: alive.length > 1,
      hands: Object.fromEntries(Object.entries(hands).map(([i, h]) => [i, h.name]))
    };
    lines.forEach(w => log(g, `🏆 ${w.name} +${w.amount}${w.hand ? ' (' + w.hand + ')' : ''}`));
    const broke = g.seats.filter(p => p && p.inHand && p.chips === 0).map(p => p.name);
    if (broke.length) g.bust = { n: (g.bust ? g.bust.n : 0) + 1, names: broke };
    g.seats.forEach(p => { if (p) { p.bet = 0; p.total = 0; } });
    g.phase = 'showdown'; g.turn = -1; g.step++;
  }

  // 각 플레이어가 봐도 되는 정보만 담은 화면용 상태
  function view(g, id) {
    const me = seatOf(g, id);
    const reveal = g.phase === 'showdown' && g.result && g.result.showdown;
    return {
      phase: g.phase, handNo: g.handNo, step: g.step, dealer: g.dealer, turn: g.turn,
      move: g.move || null, did: g.did || null, bust: g.bust || null, timeout: g.timeout || null, emote: g.emote || null, board: g.board, pot: g.phase === 'showdown' ? g.result.pot : pot(g), me,
      sb: g.opts.sb, bb: g.opts.bb, startChips: g.opts.startChips, sbSeat: g.sbSeat, bbSeat: g.bbSeat, result: g.result, log: g.log.slice(-8), bank: g.bank,
      legal: me >= 0 ? legal(g, me) : null,
      seats: g.seats.map((p, i) => p && {
        id: p.id, name: p.name, char: p.char, chips: p.chips, total: p.total, bet: p.bet, inHand: p.inHand, folded: p.folded, allIn: p.allIn,
        last: p.last, left: p.left, away: p.away, rest: p.rest, buyins: p.buyins,
        cards: i === me || (reveal && inHand(p)) ? p.cards : (p.inHand && !p.folded ? ['??', '??'] : [])
      })
    };
  }

  root.Poker = { createGame, sit, leave, sitOut, restore, rebuy, raiseHand, startHand, act, legal, view, best, compare, seatOf, MAX_SEATS, NAMES };
})(window);
