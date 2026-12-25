// 칩 연출: 손이 나와 금액만큼의 칩을 놓고 간다. 올인은 두 손으로 확 밀어넣는다.
(function (root) {
  const DENOMS = [[500, '#7a3fb0'], [100, '#222'], [25, '#1f8a4c'], [5, '#c8102e'], [1, '#d9d9d9']];

  // 금액을 칩 단위로 나눠 색깔별 기둥으로 쌓는다
  function stacks(amount) {
    let rest = amount;
    const cols = [];
    DENOMS.forEach(([v, color]) => {
      let n = Math.floor(rest / v);
      rest -= n * v;
      for (; n > 0; n -= 8) cols.push({ color, n: Math.min(n, 8) });
    });
    return '<span class="chips">' + cols.slice(0, 8).map(c =>
      `<span class="col">${`<i style="background-color:${c.color}"></i>`.repeat(c.n)}</span>`).join('') + '</span>';
  }

  const HAND = `<svg viewBox="0 0 60 110"><g fill="#f1c29a" stroke="#6b4128" stroke-width="2" stroke-linejoin="round">
    <path d="M17 68 L12 46 Q11 39 16 39 Q20 39 21 45 L23 55 L22 20 Q22 14 26.5 14 Q31 14 31 20 L32 48 L33 13 Q33 7 37.5 7 Q42 7 42 13 L41 49 L43 18 Q44 13 48 13 Q52 14 51.5 20 L50 54 L52 36 Q53 31 56 32 Q59 33 58 39 L55 70 Q52 84 45 88 L23 88 Q19 80 17 68Z"/></g>
    <path d="M20 86 L48 86 L52 110 L16 110Z" fill="#2b3f6b" stroke="#141d33" stroke-width="2"/><rect x="20" y="86" width="28" height="6" fill="#fff"/></svg>`;

  function el(layer, cls, html) {
    const d = document.createElement('div');
    d.className = cls;
    d.innerHTML = html;
    layer.appendChild(d);
    return d;
  }
  const at = (p, extra = '') => `translate(${p.x}px, ${p.y}px) translate(-50%, -50%) ${extra}`;

  // from, to: layer 안의 좌표(px)
  function bet(layer, from, to, amount, allIn) {
    if (!layer.animate) return;
    const dx = to.x - from.x, dy = to.y - from.y, len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len;
    const deg = Math.atan2(dy, dx) * 180 / Math.PI + 90;
    const behind = (p, d) => ({ x: p.x - ux * d, y: p.y - uy * d });
    const start = behind(from, 30), travel = allIn ? 380 : 450;
    const ease = allIn ? 'cubic-bezier(.6,0,.2,1.4)' : 'ease-out';

    const pile = el(layer, 'fxPile' + (allIn ? ' all' : ''), stacks(amount));
    pile.animate([{ transform: at(start) }, { transform: at(to) }], { duration: travel, easing: ease, fill: 'forwards' });

    (allIn ? [-24, 24] : [0]).forEach(side => {
      const shift = p => ({ x: p.x - uy * side, y: p.y + ux * side });
      const flip = side > 0 ? ' scaleX(-1)' : '';
      const hand = el(layer, 'fxHand', HAND);
      const pos = (p, o) => ({ transform: at(shift(p), `rotate(${deg}deg)${flip}`), opacity: o });
      const a = pos(behind(start, 34), 1), b = pos(behind(to, 34), 1), gone = pos(behind(from, 60), 0);
      hand.animate([a, b], { duration: travel, easing: ease, fill: 'forwards' });
      setTimeout(() => hand.animate([b, gone], { duration: 350, easing: 'ease-in', fill: 'forwards' }), travel + 220);
      setTimeout(() => hand.remove(), travel + 600);
    });

    if (allIn) {
      const shout = el(layer, 'fxShout', `올인! ${amount}`);
      shout.animate([{ transform: 'translate(-50%,-50%) scale(.3)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1.25)', opacity: 1, offset: .25 },
        { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: .8 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 0 }], { duration: 1600, delay: travel - 100, fill: 'both' });
      setTimeout(() => layer.parentElement.animate([0, -8, 8, -5, 5, 0].map(x => ({ transform: `translateX(${x}px)` })), { duration: 320 }), travel - 60);
      setTimeout(() => shout.remove(), travel + 1700);
    }
    const stay = allIn ? 1900 : 1200;
    setTimeout(() => pile.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' }), stay);
    setTimeout(() => pile.remove(), stay + 320);
  }

  // 직접 그린 경비원 둘이 칩을 다 잃은 사람을 끌고 나간다
  const guard = x => `<g transform="translate(${x} 0)" stroke="#111" stroke-width="2" stroke-linejoin="round">
    <path d="M14 112 L18 140 L28 140 L30 118 L32 140 L42 140 L46 112Z" fill="#1b1d24"/>
    <path d="M8 62 Q10 50 30 50 Q50 50 52 62 L48 114 L12 114Z" fill="#2a2d38"/>
    <path d="M24 52 L30 66 L36 52Z" fill="#fff"/><path d="M28 56 L32 56 L34 82 L30 88 L26 82Z" fill="#b3202f"/>
    <circle cx="30" cy="32" r="17" fill="#e9b98f"/>
    <path d="M12 26 Q14 10 30 10 Q46 10 48 26 Q30 18 12 26Z" fill="#1b1d24"/>
    <path d="M17 29 L29 29 L28 36 L19 36Z M31 29 L43 29 L41 36 L32 36Z M29 31 L31 31" fill="#0a0a0c"/>
    <path d="M24 43 L36 43" fill="none"/></g>`;
  const PERSON = `<g stroke="#111" stroke-width="2" stroke-linejoin="round">
    <path d="M70 120 L62 142 L72 142 L80 124 L90 142 L100 142 L92 120Z" fill="#345"/>
    <path d="M66 76 Q68 66 81 66 Q94 66 96 76 L93 122 L69 122Z" fill="#4da3ff"/>
    <path d="M68 76 L46 62 M94 76 L116 62" fill="none" stroke="#e9b98f" stroke-width="9" stroke-linecap="round"/>
    <circle cx="81" cy="50" r="15" fill="#f4cba4"/>
    <path d="M73 45 L78 50 M78 45 L73 50 M84 45 L89 50 M89 45 L84 50" fill="none"/>
    <ellipse cx="81" cy="58" rx="4" ry="3" fill="#7a2b2b"/></g>`;

  function bust(layer, names) {
    layer.innerHTML = '';
    const box = el(layer, 'bustBox', `<svg viewBox="0 0 162 146" aria-hidden="true">${PERSON}${guard(0)}${guard(102)}</svg>
      <p></p>`);
    box.querySelector('p').textContent = `${names.join(', ')}님이 돈을 다 잃어서 판에서 제외됐습니다`;
    const art = box.querySelector('svg');
    if (art.animate) {
      // 들어와서 → 붙잡고 버둥거리다 → 왼쪽으로 끌고 나간다
      const at = (x, r = 0, offset) => ({ transform: `translateX(${x}%) rotate(${r}deg)`, offset });
      art.animate([at(140, 0, 0), at(0, 0, .18), at(0, -4, .26), at(0, 4, .34), at(0, -4, .42), at(0, 4, .5), at(-10, -6, .62), at(-180, -8, 1)],
        { duration: 5000, fill: 'forwards' });
    }
    setTimeout(() => box.remove(), 5000);
  }

  // 금액을 칩으로 바꾸면 몇 개인지
  const count = amount => DENOMS.reduce((a, [v]) => ({ n: a.n + Math.floor(a.rest / v), rest: a.rest % v }), { n: 0, rest: amount }).n;

  root.Fx = { bet, bust, stacks, count };
})(window);
