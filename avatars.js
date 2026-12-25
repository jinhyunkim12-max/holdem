// 직접 그린 동물 캐릭터 8종
(function (root) {
  const eyes = (y = 30, dx = 8) => `<circle cx="${32 - dx}" cy="${y}" r="2.8" fill="#1c1410"/><circle cx="${32 + dx}" cy="${y}" r="2.8" fill="#1c1410"/>`;
  const mouth = (y = 43) => `<path d="M27 ${y} Q32 ${y + 4} 37 ${y}" fill="none" stroke="#1c1410" stroke-width="2" stroke-linecap="round"/>`;
  const nose = (c = '#1c1410', y = 37) => `<ellipse cx="32" cy="${y}" rx="3.5" ry="2.5" fill="${c}"/>`;
  const head = c => `<circle cx="32" cy="35" r="21" fill="${c}"/>`;
  const dot = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
  const tri = (pts, c) => `<polygon points="${pts}" fill="${c}"/>`;

  const LIST = [
    ['곰', '#6b8fd6', dot(15, 18, 8, '#8a5a34') + dot(49, 18, 8, '#8a5a34') + head('#a06a3e') + `<ellipse cx="32" cy="41" rx="11" ry="9" fill="#e6c49c"/>` + eyes() + nose() + mouth()],
    ['토끼', '#e58aa8', `<ellipse cx="22" cy="14" rx="6" ry="15" fill="#fff"/><ellipse cx="42" cy="14" rx="6" ry="15" fill="#fff"/><ellipse cx="22" cy="14" rx="2.5" ry="10" fill="#f3a6bd"/><ellipse cx="42" cy="14" rx="2.5" ry="10" fill="#f3a6bd"/>` + head('#fff') + eyes() + nose('#e4587a') + mouth()],
    ['고양이', '#5bb89a', tri('12,30 14,6 32,18', '#f2a93b') + tri('52,30 50,6 32,18', '#f2a93b') + head('#f2a93b') + eyes() + nose('#c0485a') + mouth() + `<path d="M6 36 L19 38 M6 45 L19 42 M58 36 L45 38 M58 45 L45 42" stroke="#1c1410" stroke-width="1.5"/>`],
    ['여우', '#4a5a8a', tri('10,32 12,5 32,20', '#e8702a') + tri('54,32 52,5 32,20', '#e8702a') + head('#e8702a') + `<path d="M12 40 Q22 38 32 34 Q42 38 52 40 Q46 56 32 56 Q18 56 12 40Z" fill="#fff"/>` + eyes() + nose() + mouth(44)],
    ['펭귄', '#8fd0ee', head('#22314f') + `<path d="M32 24 Q18 14 15 32 Q15 52 32 53 Q49 52 49 32 Q46 14 32 24Z" fill="#fff"/>` + eyes(32, 7) + tri('26,38 38,38 32,46', '#f4a623')],
    ['개구리', '#e6c65c', head('#5fb347') + dot(20, 17, 9, '#5fb347') + dot(44, 17, 9, '#5fb347') + dot(20, 17, 5.5, '#fff') + dot(44, 17, 5.5, '#fff') + dot(20, 17, 2.8, '#1c1410') + dot(44, 17, 2.8, '#1c1410') + `<path d="M18 39 Q32 52 46 39" fill="none" stroke="#1c1410" stroke-width="2.5" stroke-linecap="round"/>`],
    ['판다', '#9ac46a', dot(14, 18, 8, '#222') + dot(50, 18, 8, '#222') + head('#fff') + `<ellipse cx="23" cy="31" rx="7" ry="8" fill="#222"/><ellipse cx="41" cy="31" rx="7" ry="8" fill="#222"/>` + dot(24, 31, 2.6, '#fff') + dot(40, 31, 2.6, '#fff') + nose() + mouth()],
    ['호랑이', '#c96a6a', dot(15, 19, 8, '#f08c1e') + dot(49, 19, 8, '#f08c1e') + head('#f6a02c') + `<path d="M32 14 L32 23 M24 16 L27 23 M40 16 L37 23 M11 33 L19 34 M53 33 L45 34 M12 43 L20 41 M52 43 L44 41" stroke="#2a1608" stroke-width="3" stroke-linecap="round"/><ellipse cx="32" cy="42" rx="11" ry="8" fill="#fff"/>` + eyes() + nose() + mouth()]
  ];

  const index = i => Number.isInteger(i) && LIST[i] ? i : 0;
  const svg = i => {
    const [name, bg, art] = LIST[index(i)];
    return `<svg class="avatar" viewBox="0 0 64 64" role="img" aria-label="${name}"><circle cx="32" cy="32" r="31" fill="${bg}"/>${art}</svg>`;
  };

  root.Avatars = { svg, index, names: LIST.map(a => a[0]), count: LIST.length };
})(window);
