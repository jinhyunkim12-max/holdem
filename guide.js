// 카드 그리기 + 룰 튜토리얼
(function (root) {
  const SYM = { s: '♠', h: '♥', d: '♦', c: '♣' };
  // 숫자 카드의 무늬 위치 [가로%, 세로%]
  const L = 38, C = 50, R = 62;
  const PIPS = {
    A: [[C, 50]], 2: [[C, 20], [C, 80]], 3: [[C, 20], [C, 50], [C, 80]],
    4: [[L, 20], [R, 20], [L, 80], [R, 80]], 5: [[L, 20], [R, 20], [C, 50], [L, 80], [R, 80]],
    6: [[L, 20], [R, 20], [L, 50], [R, 50], [L, 80], [R, 80]],
    7: [[L, 20], [R, 20], [C, 35], [L, 50], [R, 50], [L, 80], [R, 80]],
    8: [[L, 20], [R, 20], [C, 35], [L, 50], [R, 50], [C, 65], [L, 80], [R, 80]],
    9: [[L, 18], [R, 18], [L, 39], [R, 39], [C, 50], [L, 61], [R, 61], [L, 82], [R, 82]],
    T: [[L, 18], [R, 18], [C, 29], [L, 39], [R, 39], [L, 61], [R, 61], [C, 71], [L, 82], [R, 82]]
  };
  // J·Q·K 인물 (직접 그린 그림): 시종, 여왕, 왕
  function figure(rank, red) {
    const main = red ? '#c8102e' : '#23336b', sub = red ? '#23336b' : '#2f7d5b';
    const gold = '#e8b93c', skin = '#f4cba4', line = 'stroke="#2a1c12" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"';
    const body = `<path d="M6 100 Q8 66 30 64 Q52 66 54 100Z" fill="${main}" ${line}/><path d="M22 65 L30 100 L38 65 Q30 70 22 65Z" fill="${gold}" ${line}/>`;
    const head = `<circle cx="30" cy="44" r="15" fill="${skin}" ${line}/>`;
    const face = `<g fill="#2a1c12"><circle cx="24.5" cy="42" r="2"/><circle cx="35.5" cy="42" r="2"/></g>`;
    const smile = `<path d="M26 51 Q30 54 34 51" fill="none" ${line}/>`;
    let art;
    if (rank === 'K') art = body + head + face +
      `<path d="M16 46 Q18 70 30 72 Q42 70 44 46 Q38 54 30 50 Q22 54 16 46Z" fill="#8a6a4a" ${line}/><path d="M22 50 Q26 47 30 50 Q34 47 38 50" fill="none" ${line}/>` +
      `<path d="M13 31 L11 10 L21 20 L30 6 L39 20 L49 10 L47 31Z" fill="${gold}" ${line}/><circle cx="30" cy="24" r="3.5" fill="${main}" ${line}/>` +
      `<path d="M52 96 L52 50 M46 58 L58 58" fill="none" stroke="#7d8794" stroke-width="3.5" stroke-linecap="round"/>`;
    else if (rank === 'Q') art =
      `<path d="M30 24 Q6 26 11 62 Q12 76 6 80 Q22 82 24 66 L36 66 Q38 82 54 80 Q48 76 49 62 Q54 26 30 24Z" fill="#7a3f1d" ${line}/>` +
      body + head + face + smile +
      `<path d="M15 40 Q20 26 34 31 Q40 36 45 38 Q42 24 30 26 Q18 26 15 40Z" fill="#7a3f1d" ${line}/>` +
      `<path d="M17 27 L18 14 L24 20 L30 9 L36 20 L42 14 L43 27 Q30 21 17 27Z" fill="${gold}" ${line}/><circle cx="30" cy="19" r="2.6" fill="${sub}"/>` +
      `<path d="M49 96 L49 72" stroke="#2f7d5b" stroke-width="2.5"/><g fill="#e4587a" ${line}><circle cx="49" cy="64" r="5"/><circle cx="43.5" cy="70" r="5"/><circle cx="54" cy="70" r="5"/></g><circle cx="49" cy="69" r="3" fill="${gold}"/>`;
    else art = body +
      `<path d="M14 40 Q12 58 19 62 L21 40Z M46 40 Q48 58 41 62 L39 40Z" fill="#c88a2e" ${line}/>` + head + face + smile +
      `<path d="M12 34 Q16 14 34 17 Q50 20 49 33 Q32 26 12 34Z" fill="${sub}" ${line}/><path d="M42 22 Q48 4 58 6 Q56 18 45 25Z" fill="${main}" ${line}/>` +
      `<path d="M9 98 L9 40 M9 26 L4 40 L14 40Z" fill="#cfd6de" stroke="#5b6470" stroke-width="2.5" stroke-linejoin="round"/>`;
    return `<svg class="court" viewBox="0 0 60 100" aria-hidden="true">${art}</svg>`;
  }
  function card(c, cls = '') {
    if (c === '??') return `<span class="card back ${cls}"></span>`;
    const r = c[0] === 'T' ? '10' : c[0];
    const s = SYM[c[1]] + '\uFE0E';
    const corner = `<span class="idx">${r}<i>${s}</i></span>`;
    const face = PIPS[c[0]]
      ? PIPS[c[0]].map(([x, y]) => `<span class="pip${y > 50 ? ' flip' : ''}${c[0] === 'A' ? ' ace' : ''}" style="left:${x}%;top:${y}%">${s}</span>`).join('')
      : figure(c[0], 'hd'.includes(c[1]));
    return `<span class="card ${'hd'.includes(c[1]) ? 'red' : ''} ${cls}" role="img" aria-label="${r}${s}">${corner}<span class="mid">${s}</span>${face}${corner.replace('idx', 'idx end')}</span>`;
  }
  const cards = (str, cls) => str.split(' ').map(c => card(c, cls)).join('');

  const RANKING = [
    ['로열 플러시', 'As Ks Qs Js Ts', '같은 무늬 10·J·Q·K·A'],
    ['스트레이트 플러시', '9h 8h 7h 6h 5h', '같은 무늬로 연속 5장'],
    ['포카드', 'Qs Qh Qd Qc 4s', '같은 숫자 4장'],
    ['풀하우스', 'Ks Kh Kd 7c 7s', '3장 + 2장'],
    ['플러시', 'Ad Jd 8d 5d 2d', '같은 무늬 5장'],
    ['스트레이트', '9s 8h 7d 6c 5s', '연속 숫자 5장'],
    ['트리플', '8s 8h 8d Kc 3s', '같은 숫자 3장'],
    ['투페어', 'As Ah 9d 9c 4s', '페어 2개'],
    ['원페어', 'Js Jh Ad 6c 2s', '같은 숫자 2장'],
    ['하이카드', 'Ah Qs 9d 6c 3s', '아무것도 없으면 높은 카드']
  ];
  const rankingHtml = () => '<h2>족보 (위가 셈)</h2>' + RANKING.map(([n, c, d]) =>
    `<div class="rank"><b>${n}<br><small>${d}</small></b>${cards(c)}</div>`).join('') +
    '<p>무늬에는 높낮이가 없어요. 같은 족보면 숫자가 높은 쪽이 이기고, 완전히 같으면 나눠 가져요.</p>';

  const quiz = (question, choices, answer, why) => `<p><b>${question}</b></p><div class="quiz" data-answer="${answer}" data-why="${why}">` +
    choices.map((c, i) => `<button data-choice="${i}">${c}</button>`).join('') + '<p class="feedback"></p></div>';

  const PAGES = [
    `<h2>목표는 딱 하나</h2><p>가운데 쌓인 칩(<b>팟</b>)을 가져오는 것. 방법은 두 가지예요.</p><ul><li>끝까지 남아서 <b>가장 센 패</b>를 만들거나</li><li>다른 사람이 모두 <b>포기</b>하게 만들거나 (패가 약해도 OK. 이게 블러핑)</li></ul>`,
    `<h2>카드는 이렇게 받아요</h2><p>나만 보는 카드 2장</p><p>${cards('As Kh')}</p><p>모두가 같이 쓰는 카드 5장</p><p>${cards('Ad 7c 2s Kd 9h')}</p><p>총 7장 중 <b>가장 센 5장</b>이 내 패예요. 위 예시는 A 두 장 + K 두 장 = <b>투페어</b>.</p>`,
    `<h2>한 판의 흐름</h2><ol><li><b>블라인드</b>: 두 사람이 돌아가며 먼저 칩을 내요 (참가비 같은 것)</li><li><b>프리플랍</b>: 내 카드 2장 보고 베팅</li><li><b>플랍</b>: 공용카드 3장 공개 → 베팅</li><li><b>턴</b>: 1장 더 → 베팅</li><li><b>리버</b>: 마지막 1장 → 베팅</li><li><b>쇼다운</b>: 남은 사람끼리 패 공개</li></ol>`,
    `<h2>블라인드가 뭐예요?</h2><p>아무도 안 걸면 게임이 심심하니까, 카드를 보기 전에 <b>두 사람이 먼저 칩을 내요.</b></p><ul><li><b>D (딜러 버튼)</b>: 순서의 기준. 판마다 한 칸씩 옮겨가요</li><li><b>SB (스몰블라인드)</b>: 딜러 다음 사람이 작은 금액을 냄 (예: 5)</li><li><b>BB (빅블라인드)</b>: 그다음 사람이 두 배를 냄 (예: 10)</li></ul><p>다른 사람이 계속하려면 최소 빅블라인드만큼은 내야 해요. 스몰은 차액만 더 내면 되고, 빅은 아무도 안 올렸으면 공짜로 체크할 수 있어요.</p><p><small>둘이 칠 때는 딜러가 스몰블라인드예요.</small></p>`,
    `<h2>내 차례에 할 수 있는 것</h2><ul><li><b>체크</b>: 낼 돈이 없을 때 그냥 넘기기</li><li><b>콜</b>: 앞사람이 건 만큼 따라 내기</li><li><b>벳 / 레이즈</b>: 먼저 걸기 / 더 올리기</li><li><b>폴드</b>: 이번 판 포기 (낸 칩은 못 돌려받아요)</li><li><b>올인</b>: 가진 칩 전부. 칩이 모자라도 낸 만큼은 겨룰 수 있어요</li></ul><p>60초 동안 안 누르면 자동으로 체크 또는 폴드돼요.</p>`,
    rankingHtml(),
    `<h2>퀴즈 1</h2>` + quiz('어느 쪽이 이길까요?', ['플러시 (같은 무늬 5장)', '스트레이트 (연속 5장)'], 0, '플러시가 스트레이트보다 세요.'),
    `<h2>퀴즈 2</h2><p>내 카드 ${cards('9s 9h')}<br>공용 ${cards('9d Kc Ks 4h 2d')}</p>` + quiz('내 패는?', ['트리플', '투페어', '풀하우스'], 2, '9 세 장 + K 두 장 = 풀하우스!'),
    `<h2>퀴즈 3</h2>` + quiz('아무도 베팅하지 않았고 내 패가 별로예요. 가장 좋은 선택은?', ['폴드', '체크'], 1, '공짜로 다음 카드를 볼 수 있으니 폴드할 이유가 없어요.'),
    `<h2>처음이라면 이것만</h2><ul><li>시작 카드가 약하면(예: 7과 2) 과감히 폴드</li><li>A·K나 페어로 시작하면 좋아요</li><li>내 패가 무슨 족보인지는 <b>직접</b> 읽어야 해요</li><li>헷갈리면 게임 화면 아래 <b>족보 순서</b>표를 보세요</li></ul><p>이제 <b>연습하기</b>로 봇이랑 한두 판 해보세요!</p>`
  ];

  // 게임 화면에 붙여두는 족보표
  const rankList = () => RANKING.map(([n, c, d]) => `<li class="rank"><b>${n}</b><small>${d}</small><span class="ex">${cards(c)}</span></li>`).join('');

  root.Guide = { card, PAGES, rankingPage: 5, rankList };
})(window);
