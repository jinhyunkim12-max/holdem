// 직접 그린 상서로운 동물 캐릭터 8종
(function (root) {
  const eyes = (y = 30, dx = 8) => `<circle cx="${32 - dx}" cy="${y}" r="2.8" fill="#1c1410"/><circle cx="${32 + dx}" cy="${y}" r="2.8" fill="#1c1410"/>`;
  const mouth = (y = 43) => `<path d="M27 ${y} Q32 ${y + 4} 37 ${y}" fill="none" stroke="#1c1410" stroke-width="2" stroke-linecap="round"/>`;
  const nose = (c = '#1c1410', y = 37) => `<ellipse cx="32" cy="${y}" rx="3.5" ry="2.5" fill="${c}"/>`;
  const head = c => `<circle cx="32" cy="35" r="21" fill="${c}"/>`;
  const dot = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
  const tri = (pts, c) => `<polygon points="${pts}" fill="${c}"/>`;

  const line = (d, c, w = 2) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const path = (d, c) => `<path d="${d}" fill="${c}"/>`;
  const big = (y = 31, dx = 9) => dot(32 - dx, y, 4.6, '#fff') + dot(32 + dx, y, 4.6, '#fff') + dot(32 - dx, y, 2.4, '#1c1410') + dot(32 + dx, y, 2.4, '#1c1410');

  // 백호·청룡·주작·현무·기린·봉황·거북·용
  const LIST = [
    ['백호', '#5a6b8c', dot(15, 19, 8, '#fff') + dot(49, 19, 8, '#fff') + dot(15, 19, 4, '#f3a6bd') + dot(49, 19, 4, '#f3a6bd') + head('#f7f7f2')
      + line('M32 14 L32 23 M24 16 L27 23 M40 16 L37 23 M11 33 L19 34 M53 33 L45 34 M12 43 L20 41 M52 43 L44 41', '#2b2f3a', 3)
      + `<ellipse cx="32" cy="42" rx="11" ry="8" fill="#fff"/>` + dot(24, 30, 3.4, '#4aa8e8') + dot(40, 30, 3.4, '#4aa8e8') + eyes() + nose('#c0485a') + mouth()],
    ['청룡', '#e8c766', line('M22 18 L17 5 M19 11 L12 9', '#8a5a2a', 3.5) + line('M42 18 L47 5 M45 11 L52 9', '#8a5a2a', 3.5)
      + tri('14,26 3,30 14,38', '#1f9a8a') + tri('50,26 61,30 50,38', '#1f9a8a') + head('#2fae9c') + `<ellipse cx="32" cy="44" rx="14" ry="10" fill="#8fe0c8"/>`
      + big() + dot(27, 41, 1.8, '#14564c') + dot(37, 41, 1.8, '#14564c') + line('M20 44 Q9 45 8 56 M44 44 Q55 45 56 56', '#e9fff8', 2) + line('M25 49 Q32 53 39 49', '#14564c')],
    ['주작', '#3b2d55', path('M32 17 Q22 2 29 3 Q30 8 32 9 Q33 1 39 2 Q36 8 35 17Z', '#ffb429') + path('M12 30 Q2 22 6 14 Q10 24 18 24Z M52 30 Q62 22 58 14 Q54 24 46 24Z', '#ff8a2a')
      + head('#e8432c') + path('M14 40 Q32 62 50 40 Q42 50 32 46 Q22 50 14 40Z', '#ff8a2a') + big(31, 8) + tri('26,38 38,38 32,49', '#ffcf3a')],
    ['현무', '#7fb0a0', `<circle cx="32" cy="30" r="25" fill="#2f4a3c"/>` + line('M32 6 L32 16 M14 14 L22 22 M50 14 L42 22 M7 31 L17 31 M57 31 L47 31', '#86b58f', 2)
      + `<circle cx="32" cy="39" r="17" fill="#6f9468"/>` + eyes(36, 7) + dot(29, 44, 1.3, '#1c1410') + dot(35, 44, 1.3, '#1c1410') + mouth(48)
      + line('M9 47 Q4 34 14 30', '#d7c36a', 3.5) + dot(14, 29, 4, '#d7c36a') + dot(15, 28, 1.2, '#1c1410')],
    ['기린', '#4f7d6a', tri('15,22 6,8 25,19', '#e3a24a') + tri('49,22 58,8 39,19', '#e3a24a') + line('M32 17 Q31 8 36 2', '#fff0c2', 5)
      + dot(13, 36, 8, '#e8622f') + dot(51, 36, 8, '#e8622f') + dot(17, 48, 7, '#e8622f') + dot(47, 48, 7, '#e8622f') + head('#f0bd5c')
      + line('M24 22 q4 4 8 0 q4 4 8 0 M28 27 q4 4 8 0', '#b9772a', 1.8) + `<ellipse cx="32" cy="45" rx="11" ry="9" fill="#fbe7bd"/>` + eyes(33)
      + dot(28, 43, 1.5, '#7a4a18') + dot(36, 43, 1.5, '#7a4a18') + mouth(48)],
    ['봉황', '#8fc9e8', line('M32 17 Q26 4 17 6 M32 17 Q33 3 30 2 M32 17 Q40 4 49 7', '#1f9a8a', 2.5) + dot(17, 6, 4, '#e8468a') + dot(30, 4, 4, '#ffb429') + dot(49, 7, 4, '#7b52c7')
      + path('M14 34 Q0 36 3 54 Q10 46 18 46Z', '#7b52c7') + path('M50 34 Q64 36 61 54 Q54 46 46 46Z', '#1f9a8a') + head('#e8468a')
      + path('M17 45 Q32 64 47 45 Q40 52 32 50 Q24 52 17 45Z', '#ffb429') + `<ellipse cx="32" cy="34" rx="15" ry="11" fill="#ffe1ee"/>`
      + line('M20 31 Q24 27 28 31 M36 31 Q40 27 44 31', '#1c1410', 2.5) + tri('27,37 37,37 32,47', '#ffb429') + dot(20, 38, 2.5, '#f58ab6') + dot(44, 38, 2.5, '#f58ab6')],
    ['거북', '#f0d98a', `<ellipse cx="32" cy="27" rx="27" ry="22" fill="#8a5a34"/>` + line('M24 9 L40 9 L45 18 L40 27 L24 27 L19 18 Z M19 18 L7 20 M45 18 L57 20 M24 27 L16 40 M40 27 L48 40', '#d9a866', 2.2)
      + dot(10, 47, 6, '#63b85a') + dot(54, 47, 6, '#63b85a') + `<circle cx="32" cy="41" r="17" fill="#7fd06f"/>` + big(38, 7) + dot(21, 45, 2.8, '#f59aa8') + dot(43, 45, 2.8, '#f59aa8') + mouth(48)],
    ['용', '#8c2f39', line('M22 19 Q14 14 16 4 M17 11 L9 9', '#fff0c2', 4) + line('M42 19 Q50 14 48 4 M47 11 L55 9', '#fff0c2', 4)
      + dot(12, 30, 7, '#e8432c') + dot(52, 30, 7, '#e8432c') + dot(12, 43, 7, '#e8432c') + dot(52, 43, 7, '#e8432c') + head('#f4b92e')
      + line('M19 25 L28 29 M45 25 L36 29', '#7a1f16', 3) + eyes(32) + `<ellipse cx="32" cy="45" rx="14" ry="10" fill="#ffe08a"/>` + dot(27, 41, 2, '#7a1f16') + dot(37, 41, 2, '#7a1f16')
      + path('M23 47 Q32 56 41 47Z', '#7a1f16') + tri('25,47 29,47 27,51', '#fff') + tri('35,47 39,47 37,51', '#fff') + line('M19 43 Q8 40 5 51 M45 43 Q56 40 59 51', '#ffe08a', 2) + dot(32, 19, 4, '#e8432c')]
  ];

  const index = i => Number.isInteger(i) && LIST[i] ? i : 0;
  const svg = i => {
    const [name, bg, art] = LIST[index(i)];
    return `<svg class="avatar" viewBox="0 0 64 64" role="img" aria-label="${name}"><circle cx="32" cy="32" r="31" fill="${bg}"/>${art}</svg>`;
  };

  root.Avatars = { svg, index, names: LIST.map(a => a[0]), count: LIST.length };
})(window);
