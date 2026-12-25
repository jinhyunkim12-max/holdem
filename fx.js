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

  root.Fx = { bet, stacks };
})(window);
