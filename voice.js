// 음성대화: 마이크를 켠 사람끼리 직접(WebRTC) 연결한다. 연결 신호만 방장을 거친다.
(function (root) {
  const ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }] };

  // signal(상대, 내용): 신호 보내기 / others(): 같은 방의 다른 사람 id 목록 / onChange(): 버튼 갱신
  function create({ myId, signal, others, onChange }) {
    let stream = null, muted = false, timer = null, starting = false;
    const links = {}; // id -> { pc, audio, at }

    function drop(id) {
      const l = links[id];
      if (!l) return;
      delete links[id];
      l.pc.close();
      l.audio.remove();
      onChange();
    }
    function open(id) {
      drop(id);
      const pc = new RTCPeerConnection(ICE);
      const audio = document.createElement('audio');
      audio.autoplay = true;
      audio.setAttribute('playsinline', '');
      document.body.appendChild(audio);
      links[id] = { pc, audio, at: Date.now() };
      stream.getTracks().forEach(t => pc.addTrack(t, stream));
      pc.ontrack = e => { audio.srcObject = e.streams[0]; audio.play().catch(() => {}); };
      pc.onconnectionstatechange = onChange;
      return pc;
    }
    // 연결 후보를 다 모아 한 번에 보낸다
    const gathered = pc => new Promise(res => {
      if (pc.iceGatheringState === 'complete') return res();
      const done = () => pc.iceGatheringState === 'complete' && res();
      pc.addEventListener('icegatheringstatechange', done);
      setTimeout(res, 2500);
    });
    async function offer(id) {
      const pc = open(id);
      await pc.setLocalDescription(await pc.createOffer());
      await gathered(pc);
      if (links[id] && links[id].pc === pc) signal(id, { kind: 'offer', sdp: pc.localDescription.sdp });
    }

    async function receive(from, m) {
      if (!stream || !m) return;
      try {
        const l = links[from];
        if (m.kind === 'join' || m.kind === 'here') {
          // 방금 시작한 연결은 건드리지 않는다. 둘 중 id가 앞선 쪽이 먼저 건다.
          if (l && Date.now() - l.at < 7000) return;
          if (myId < from) await offer(from);
          else if (m.kind === 'join') signal(from, { kind: 'here' });
        } else if (m.kind === 'offer') {
          const pc = open(from);
          await pc.setRemoteDescription({ type: 'offer', sdp: m.sdp });
          await pc.setLocalDescription(await pc.createAnswer());
          await gathered(pc);
          if (links[from] && links[from].pc === pc) signal(from, { kind: 'answer', sdp: pc.localDescription.sdp });
        } else if (m.kind === 'answer' && l && l.pc.signalingState === 'have-local-offer') {
          await l.pc.setRemoteDescription({ type: 'answer', sdp: m.sdp });
        }
      } catch (e) { drop(from); }
    }

    // 빠진 상대를 주기적으로 다시 부르고, 나간 사람은 정리한다
    function sweep() {
      const ids = others();
      Object.keys(links).forEach(id => { if (!ids.includes(id)) drop(id); });
      ids.forEach(id => {
        const l = links[id];
        if (!l || (Date.now() - l.at > 12000 && l.pc.connectionState !== 'connected')) { drop(id); signal(id, { kind: 'join' }); }
      });
      onChange();
    }

    return {
      receive,
      get on() { return !!stream; },
      get muted() { return muted; },
      get connected() { return Object.values(links).filter(l => l.pc.connectionState === 'connected').length; },
      // 처음 누르면 참여, 그다음부터는 마이크 끄기/켜기
      async toggle() {
        if (starting) return;
        if (stream) {
          muted = !muted;
          stream.getAudioTracks().forEach(t => t.enabled = !muted);
          return onChange();
        }
        starting = true;
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
          muted = false;
          timer = setInterval(sweep, 4000);
          sweep();
        } finally { starting = false; }
      },
      stop() {
        clearInterval(timer);
        Object.keys(links).forEach(drop);
        if (stream) stream.getTracks().forEach(t => t.stop());
        stream = null;
      }
    };
  }

  root.Voice = { create };
})(window);
