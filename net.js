// 통신: 공개 MQTT 중계 서버(WebSocket) + 플레이어별 종단간 암호화.
// 중계 서버는 암호문만 보며, 각자의 카드는 본인 키로만 풀린다.
(function (root) {
  const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
  const enc = new TextEncoder(), dec = new TextDecoder();

  const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const randomId = n => b64(crypto.getRandomValues(new Uint8Array(n)));

  const ALG = { name: 'ECDH', namedCurve: 'P-256' };
  async function makeKeys() {
    const k = await crypto.subtle.generateKey(ALG, true, ['deriveKey']);
    return { priv: await crypto.subtle.exportKey('jwk', k.privateKey), pub: b64(await crypto.subtle.exportKey('raw', k.publicKey)) };
  }
  async function sharedKey(privJwk, peerPub) {
    const priv = await crypto.subtle.importKey('jwk', privJwk, ALG, false, ['deriveKey']);
    const pub = await crypto.subtle.importKey('raw', unb64(peerPub), ALG, false, []);
    return crypto.subtle.deriveKey({ name: 'ECDH', public: pub }, priv, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function fingerprint(pub) {
    return b64(await crypto.subtle.digest('SHA-256', unb64(pub))).slice(0, 16);
  }
  async function seal(key, obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj)));
    return { iv: b64(iv), d: b64(data) };
  }
  async function open(key, msg) {
    const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(msg.iv) }, key, unb64(msg.d));
    return JSON.parse(dec.decode(data));
  }

  // 최소 MQTT 3.1.1 클라이언트 (QoS 0)
  function str(s) { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; }
  function packet(head, body) {
    const len = [];
    let n = body.length;
    do { let d = n % 128; n = Math.floor(n / 128); if (n) d |= 128; len.push(d); } while (n);
    return new Uint8Array([head, ...len, ...body]);
  }

  function connect(brokerIndex, topic, onMessage, onStatus) {
    let ws, buf = new Uint8Array(0), alive = false, closed = false, pinger, retry, lastIn = 0;
    function start() {
      clearTimeout(retry);
      if (closed) return;
      const sock = ws = new WebSocket(BROKERS[brokerIndex], 'mqtt');
      sock.binaryType = 'arraybuffer';
      buf = new Uint8Array(0);
      sock.onopen = () => sock.send(packet(0x10, [...str('MQTT'), 4, 2, 0, 30, ...str('hp' + randomId(9))]));
      sock.onmessage = e => {
        if (sock !== ws) return;
        lastIn = Date.now();
        const inc = new Uint8Array(e.data), all = new Uint8Array(buf.length + inc.length);
        all.set(buf); all.set(inc, buf.length); buf = all;
        parse();
      };
      sock.onclose = () => {
        if (sock !== ws) return;
        alive = false; clearInterval(pinger);
        if (!closed) { onStatus(false); retry = setTimeout(start, 2000); }
      };
    }
    function parse() {
      for (;;) {
        let len = 0, mul = 1, i = 1;
        for (;;) {
          if (i >= buf.length) return;
          const d = buf[i++];
          len += (d & 127) * mul; mul *= 128;
          if (!(d & 128)) break;
        }
        if (buf.length < i + len) return;
        const type = buf[0] >> 4, body = buf.slice(i, i + len);
        buf = buf.slice(i + len);
        if (type === 2) ws.send(packet(0x82, [0, 1, ...str(topic), 0]));
        else if (type === 9) {
          alive = true; onStatus(true);
          clearInterval(pinger);
          pinger = setInterval(() => ws.readyState === 1 && ws.send(new Uint8Array([0xc0, 0])), 20000);
        } else if (type === 3) {
          const tl = (body[0] << 8) | body[1];
          try { onMessage(JSON.parse(dec.decode(body.slice(2 + tl)))); } catch (e) { /* 형식이 틀린 메시지는 무시 */ }
        }
      }
    }
    // 휴대폰에서 다른 앱에 다녀오면 연결이 죽어 있을 수 있어 다시 잇는다
    const wake = () => {
      if (document.visibilityState !== 'visible' || closed) return;
      if (!ws || ws.readyState > 1 || Date.now() - lastIn > 25000) {
        const old = ws; ws = null; if (old) old.close();
        alive = false; onStatus(false); start();
      }
    };
    document.addEventListener('visibilitychange', wake);
    start();
    return {
      send(to, obj) { if (alive && ws.readyState === 1) ws.send(packet(0x30, [...str(to), ...enc.encode(JSON.stringify(obj))])); },
      close() { closed = true; clearTimeout(retry); clearInterval(pinger); document.removeEventListener('visibilitychange', wake); if (ws) ws.close(); }
    };
  }

  // 열리는 중계 서버를 고른다 (방 만들 때 한 번)
  async function pickBroker() {
    for (let i = 0; i < BROKERS.length; i++) {
      const ok = await new Promise(res => {
        let done = false;
        const c = connect(i, 'hp/probe/' + randomId(6), () => {}, up => { if (up && !done) { done = true; c.close(); res(true); } });
        setTimeout(() => { if (!done) { done = true; c.close(); res(false); } }, 6000);
      });
      if (ok) return i;
    }
    throw new Error('중계 서버에 연결할 수 없어요');
  }

  root.Net = { connect, pickBroker, makeKeys, sharedKey, fingerprint, seal, open, randomId };
})(window);
