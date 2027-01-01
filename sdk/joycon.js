// 第一代 Joy-Con／Pro 手把的 WebHID 驅動：指令確認與重送、出廠校正值、實際取樣間隔、掉包補償、連線品質
(function (root) {
  'use strict';
  const { Motion } = typeof require !== 'undefined' ? require('./motion.js') : root.MotionLib;
  const { Leg } = typeof require !== 'undefined' ? require('./leg.js') : root.LegLib;
  const { translator } = typeof require !== 'undefined' ? require('./i18n.js') : root.I18nLib;
  const VENDOR = 0x057e;
  const KINDS = { 0x2006: 'L', 0x2007: 'R', 0x2009: 'Pro' };
  const ACC = 0.000244, GYRO = 0.06103; // 沒有校正值時，每單位的 g 與 度/秒
  const GAP = 60, TIMEOUT = 150, TRIES = 3; // 兩個指令至少隔多久（毫秒，太密手把會不理或斷線）、等回覆多久、最多送幾次
  const FILL = 6; // 最多補幾份掉包；再長就不猜了
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // ── 校正值：手把裡存著每支自己的零點與比例 ──
  const NO_CAL = { acc: [ACC, ACC, ACC], off: [0, 0, 0], gyro: [GYRO, GYRO, GYRO] };
  // v：12 個整數，依序是加速度零點、加速度比例、陀螺儀零點、陀螺儀比例。數字不合理就回傳 null
  function imuCal(v) {
    if (!v || v.length !== 12) return null; const near = (x, c) => x > c * 0.7 && x < c * 1.3, c = { acc: [], off: [], gyro: [] };
    for (let i = 0; i < 3; i++) { const a = v[3 + i] - v[i], g = v[9 + i] - v[6 + i]; if (!near(a, 16384) || !near(g, 13371) || Math.abs(v[6 + i]) > 2000) return null; c.acc.push(4 / a); c.off.push(v[6 + i]); c.gyro.push(816 / g); } // 加速度不扣零點：長時間實測的結果比較準（Linux 驅動也這樣做）
    return c;
  }
  // 搖桿：[中心 x, y, 往上範圍 x, y, 往下範圍 x, y]
  const STICK = [2048, 2048, 1400, 1400, 1400, 1400];
  function stickCal(b, left) {
    if (!b || b.length !== 9) return null; const p = []; for (let i = 0; i < 9; i += 3) p.push(b[i] | (b[i + 1] & 15) << 8, b[i + 1] >> 4 | b[i + 2] << 4);
    const c = left ? [p[2], p[3], p[0], p[1], p[4], p[5]] : [p[0], p[1], p[4], p[5], p[2], p[3]]; // 左：最大、中心、最小；右：中心、最小、最大
    return c.every((v, i) => (i < 2 ? v > 1000 && v < 3100 : v > 400 && v < 2200)) ? c : null;
  }

  function stickAt(data, o, c, out) {
    const b = data.getUint8(o + 1), x = (data.getUint8(o) | (b & 15) << 8) - c[0], y = (b >> 4 | data.getUint8(o + 2) << 4) - c[1];
    out[0] = Math.max(-1, Math.min(1, x / (x > 0 ? c[2] : c[4]))); out[1] = Math.max(-1, Math.min(1, y / (y > 0 ? c[3] : c[5]))); return out;
  }
  // 第 i 筆取樣寫進 out（加速度 3 個、角速度 3 個）
  function imuAt(kind, data, i, c, out) {
    const o = 12 + i * 12, flip = kind === 'R' ? -1 : 1; // 右 Joy-Con 的感測器裝反，Y、Z 要反相
    for (let k = 0; k < 3; k++) { const f = k ? flip : 1; out[k] = data.getInt16(o + k * 2, true) * c.acc[k] * f; out[3 + k] = (data.getInt16(o + 6 + k * 2, true) - c.off[k]) * c.gyro[k] * f; }
    return out;
  }

  // 每顆按鍵各自的名字（樂器、選單用）。SL／SR 左右兩支分開。三個位元組合成一個數字比對，沒變就不用處理
  const KEYS = [['Y', 0], ['X', 1], ['B', 2], ['A', 3], ['SR', 4], ['SL', 5], ['R', 6], ['ZR', 7], ['minus', 8], ['plus', 9], ['rstick', 10], ['lstick', 11], ['home', 12], ['capture', 13], ['down', 16], ['up', 17], ['right', 18], ['left', 19], ['SR', 20], ['SL', 21], ['L', 22], ['ZL', 23]].map(([n, b]) => [n, 1 << b]);
  const bitsOf = (data) => data.getUint8(2) | (data.getUint8(3) & 0x3f) << 8 | data.getUint8(4) << 16;
  const pressed = (data) => { const b = bitsOf(data); return KEYS.filter(([, m]) => b & m).map(([n]) => n); };
  const COMMON = {
    confirm: 0x840088,   // A／ZR、→／ZL
    back: 0x010004,      // B、↓
    trigger: 0x800080,   // ZR／ZL，可以按住
    menu: 0x000300,      // ＋／－
    recenter: 0x000c00,  // 按下搖桿
    mark: 0x003000,      // HOME／截圖：在紀錄裡做記號
  }, NAMES = Object.keys(COMMON);

  // 一次解析成好讀的物件（測試、離線分析用；即時接收走下面不配置記憶體的路徑）。data：0x30 報告，不含 report ID
  function parse(kind, data, cal = NO_CAL) {
    const samples = [0, 1, 2].map((i) => { const v = imuAt(kind, data, i, cal, []); return { acc: v.slice(0, 3), gyro: v.slice(3) }; }), [sx, sy] = stickAt(data, kind === 'R' ? 8 : 5, STICK, []), b = bitsOf(data);
    return { samples, sx, sy, battery: data.getUint8(1) >> 5, buttons: Object.fromEntries(NAMES.map((n) => [n, !!(b & COMMON[n])])) };
  }

  // ── 時間：藍牙報告會擠在一起到、也會掉。手把自己的時間碼（一個位元組，會繞回）能分辨這兩種情況 ──
  // 時間碼跑多快沒有公開規格，所以拿一段資料的到達時間來學；還沒學會或不規律時，就當每份 15 毫秒、不判斷掉包
  class Clock {
    constructor() { this.period = 15; this.trusted = false; this.per = 0; this.t = null; this.k = 0; this.hist = new Uint16Array(256); this._clear(); }
    _clear() { this.n = 0; this.sumT = 0; this.sumK = 0; this.hist.fill(0); }
    // t：到達時間（毫秒）、k：時間碼。回傳中間掉了幾份
    push(t, k) {
      if (this.t === null) { this.t = t; this.k = k; return 0; }
      const d = t - this.t, q = (k - this.k) & 255; this.t = t; this.k = k;
      if (d > 1000 || d < 0) { this._clear(); return 0; } // 斷線過或睡著了，不算掉包
      this.n++; this.sumT += d; this.sumK += q; this.hist[q]++;
      const lost = this.trusted ? Math.max(0, Math.round(q / this.per) - 1) : 0;
      if (this.n >= (this.trusted ? 300 : 80)) this._learn(); return lost;
    }
    _learn() {
      let mid = 0; for (let c = this.hist[0]; c * 2 < this.n && mid < 255;) c += this.hist[++mid];
      const w = mid > 2 ? Math.max(1, Math.round(mid * 0.1)) : 0; let near = 0, sum = 0; for (let i = Math.max(0, mid - w); i <= Math.min(255, mid + w); i++) { near += this.hist[i]; sum += this.hist[i] * i; }
      const per = sum / (near || 1), p = this.sumK ? this.sumT / this.sumK * per : 0; this.fits = near / this.n;
      if (mid && near >= this.n * 0.8 && p > 6 && p < 20) { this.per = per; this.period = this.trusted ? this.period + (p - this.period) * 0.3 : p; this.trusted = true; }
      else if (near < this.n * 0.5 || !mid) { this.trusted = false; this.period = 15; }
      this._clear();
    }
    get dt() { return Math.fround(this.period / 3000); } // 一份報告有 3 筆取樣。用 32 位元，紀錄檔重播才會一模一樣
  }

  // 報告 → 一筆一筆的取樣。掉包時用前後兩筆拉直線補上，動作的時間才不會變短。重播紀錄檔也走這裡
  class Stream {
    // sink(加速度, 角速度, 秒)：兩個陣列會重複使用，要留著請自己複製
    constructor(kind, sink) { this.kind = kind; this.sink = sink; this.cal = NO_CAL; this.now = new Float64Array(6); this.last = new Float64Array(6); this.has = false; this.acc = [0, 0, 0]; this.gyro = [0, 0, 0]; }
    setImu(v) { this.cal = imuCal(v) || NO_CAL; }
    _put(k, dt) { const a = this.last, b = this.now; for (let i = 0; i < 3; i++) { this.acc[i] = a[i] + (b[i] - a[i]) * k; this.gyro[i] = a[i + 3] + (b[i + 3] - a[i + 3]) * k; } this.sink(this.acc, this.gyro, dt); }
    feed(data, dt = 0.005, lost = 0) {
      for (let i = 0; i < 3; i++) {
        imuAt(this.kind, data, i, this.cal, this.now); if (!this.has) { this.last.set(this.now); this.has = true; }
        if (!i && lost && lost <= FILL) for (let n = lost * 3, k = 1; k <= n; k++) this._put(k / (n + 1), dt);
        this._put(1, dt); this.last.set(this.now);
      }
    }
  }

  // 每一側 4 個位元組：高頻與低頻各有自己的頻率和強度
  const level = (amp) => { if (!(amp > 0)) return 0; amp = Math.min(1, amp); const enc = Math.log2(amp * 1000) * 32 - 0x60, v = amp < 0.117 ? enc / (5 - amp * amp) - 1 : amp < 0.23 ? enc - 0x5c : enc * 2 - 0xf6; return Math.max(0, Math.min(0xc8, Math.round(v / 2) * 2)); };
  function rumbleBytes(freq, amp, high = freq, highAmp = amp) {
    const la = level(amp), ha = level(highAmp); if (!la && !ha) return [0x00, 0x01, 0x40, 0x40];
    const code = (f) => Math.round(32 * Math.log2(Math.max(82, f) * 0.1)), hf = (code(Math.min(1252, high)) - 0x60) * 4, lf = Math.round(32 * Math.log2(Math.max(41, Math.min(626, freq)) * 0.1)) - 0x40, half = la / 2;
    return [hf & 0xff, ha + (hf >> 8), lf + (half & 1 ? 0x80 : 0), 0x40 + (half >> 1)];
  }
  const QUIET = rumbleBytes(160, 0);

  class JoyCon {
    constructor(device, onEvent, t = translator()) {
      this.device = device; this.kind = KINDS[device.productId]; this.t = t;
      this.stick = [0, 0]; this.menuAt = 0; this.hand = null; this.grip = 'up'; // 哪隻手拿（null＝沒在用）、直握 up／橫握 side
      this.count = 0; this.battery = null; this.lastReport = 0; this.readyAt = 0; this.stickDead = 0.2; this.power = 1; // power：震動強度倍率
      this.motion = new Motion((e) => { if (!this.leg) onEvent({ ...e, from: this }); }); this.leg = null; // leg：綁在腿上時改用腿的判定
      this.onEvent = onEvent; this.held = []; this.bits = 0; this.nav = this.navY = 0; this._xy = [0, 0];
      this.clock = new Clock(); this.sensor = { imu: null, stick: null }; this.stickCal = STICK; // sensor：校正值來源與原始數字
      this.stream = new Stream(this.kind, (acc, gyro, dt) => { this.motion.sample(acc, gyro, dt); if (this.leg) this.leg.sample(acc, this.motion.up, dt); if (this.onSample) this.onSample(acc, gyro, dt); });
      this._q = []; this._sentAt = -1e9; this._vib = QUIET; this.acked = false; this.legacy = false; this.closed = false;
      this._stat = { at: 0, n: 0, lost: 0, off: 0, gap: 0, last: 0, retries: 0 }; this._link = { rate: 0, loss: 0, jitter: 0, gap: 0 };
      this._listener = (e) => this._report(e);
    }
    get name() { return this.t('pad.' + this.kind); }
    // 連線品質：每秒幾份、掉包比例、到達時間平均差多少毫秒、最長間隔、一份涵蓋幾毫秒、重送幾次。前四項約每 2 秒更新
    get link() { return { ...this._link, period: this.clock.period, measured: this.clock.trusted, retries: this._stat.retries, sensor: this.sensor.imu ? this.sensor.imu.from : 'default' }; }

    async open() {
      if (!this.device.opened) await this.device.open();
      this.device.addEventListener('inputreport', this._listener);
      const info = await this.command(0x02); if (!info) this.legacy = true; // 完全不回覆的相容手把：照順序送完就好，不等
      if (info && info.byteLength >= 24) this.mac = Array.from({ length: 6 }, (_, i) => info.getUint8(18 + i).toString(16).padStart(2, '0')).join(''); // 手把自己的編號，分得出兩支同款
      if (!this.legacy) await this._factory();
      for (const [cmd, arg] of [[0x40, 1], [0x48, 1], [0x30, 1], [0x03, 0x30]]) await this.command(cmd, [arg]); // 感測器、震動、燈號、完整回報
      if (this.legacy && this.acked) { this.legacy = false; await this._factory(); } // 剛連上反應慢，後來有回覆了
      this.readyAt = performance.now();
    }
    async wake() { if (this._waking) return; this._waking = true; try { await this.command(0x40, [1]); await this.command(0x48, [1]); await this.command(0x03, [0x30]); } finally { this._waking = false; } }
    light(n) { return this.command(0x30, [n]).then(() => {}, () => {}); }
    close() {
      this.closed = true; clearTimeout(this._stop); this.device.removeEventListener('inputreport', this._listener);
      for (const c of this._q.splice(0)) c.no(new Error(this.t('err.closed'))); if (this._pend) this._pend(null);
      if (this.device.opened) this.device.close().catch(() => {});
    }

    // ── 送出：指令排隊，一個確認了才送下一個；震動不排隊，只送最新的一筆 ──
    // 回傳手把的回覆（DataView）；沒回覆或手把拒絕是 null。連送出都失敗才會丟錯
    command(sub, args = [], key) { return new Promise((ok, no) => { if (this.closed) return no(new Error(this.t('err.closed'))); this._q.push({ sub, args, key, ok, no }); this._run(); }); }
    async _run() {
      if (this._running) return; this._running = true;
      while (this._q.length && !this.closed) {
        const c = this._q[0]; let r = null, error = null;
        for (let i = 0; i < (this.legacy ? 1 : this.acked ? TRIES : 5) && !r && !this.closed; i++) {
          const rest = this._sentAt + GAP - performance.now(); if (rest > 0) await wait(rest); if (this.closed) break;
          if (i) this._stat.retries++; error = null; const back = this.legacy ? null : this._await(c);
          try { this._sentAt = performance.now(); await this._send(0x01, [c.sub, ...c.args]); } catch (e) { error = e; if (this._pend) this._pend(null); continue; }
          if (back) r = await back; if (r === false) { r = null; break; } // 手把明確拒絕，重送也沒用
        }
        if (this._q[0] === c) { this._q.shift(); if (error) c.no(error); else c.ok(r); }
      }
      this._running = false;
    }
    _await(c) { return new Promise((ok) => { const done = (v) => { clearTimeout(t); if (this._pend === done) this._pend = null; ok(v); }, t = setTimeout(() => done(null), TIMEOUT); done.c = c; this._pend = done; }); }
    _reply(d) {
      if (d.byteLength < 14) return; this.acked = true; const p = this._pend; if (!p || d.getUint8(13) !== p.c.sub) return;
      if (!(d.getUint8(12) & 0x80)) return p(false); if (p.c.key != null && (d.byteLength < 19 || d.getUint32(14, true) !== p.c.key)) return; // 讀記憶體要對得上位址，不然是上一次的回覆
      p(d);
    }
    _send(id, extra = []) { this.count = (this.count + 1) & 15; return this.device.sendReport(id, new Uint8Array([this.count, ...this._vib, ...this._vib, ...extra])); }
    async _shake(bytes) {
      this._vib = bytes; this._vibNew = true; if (this._vibing) return; this._vibing = true;
      try { while (this._vibNew && !this.closed) { this._vibNew = false; await this._send(0x10); } } catch { /* 震動送不出去不影響遊戲 */ } finally { this._vibing = false; }
    }
    rumble(freq = 160, amp = 0.6, ms = 80) { this.haptic([[ms, freq, amp, freq, amp]]); }
    // 照節奏震：steps 見 haptics.js。新的會蓋掉舊的
    haptic(steps, gain = 1) { const k = gain * this.power; if (!(k > 0) || this.closed) return; clearTimeout(this._stop); this.playing = true; let i = 0, at = performance.now(); const next = () => { while (i < steps.length - 1 && performance.now() > at + steps[i][0]) at += steps[i++][0]; if (i >= steps.length) { this.playing = false; return this._shake(QUIET); } const [ms, lf, la, hf, ha] = steps[i++]; this._shake(rumbleBytes(lf, la * k, hf, ha * k)); at += ms; this._stop = setTimeout(next, Math.max(0, at - performance.now())); }; next(); }
    // 持續的低聲震動（風切、引擎）：每格呼叫，停止呼叫就會自己停。有節奏在播時讓路
    hum(freq, amp, high = freq, highAmp = 0) {
      if (this.playing || this.closed) return; const now = performance.now(), k = this.power, b = rumbleBytes(freq, amp * k, high, highAmp * k), off = !(amp * k > 0.004 || highAmp * k > 0.004);
      if (off ? this._vib === QUIET : now - (this._humAt || 0) < 30) return; clearTimeout(this._stop); this._humAt = now; if (off) return this._shake(QUIET); this._shake(b); this._stop = setTimeout(() => this._shake(QUIET), 120);
    }

    // ── 讀出廠與使用者（在主機上校正過的）校正值 ──
    async _read(addr, len) { const r = await this.command(0x10, [addr & 255, addr >> 8 & 255, addr >> 16 & 255, addr >> 24 & 255, len], addr); return r && r.byteLength >= 19 + len && r.getUint8(18) === len ? new Uint8Array(r.buffer, r.byteOffset + 19, len).slice() : null; }
    async _factory() {
      const left = this.kind !== 'R', magic = (b, o) => b && b[o] === 0xb2 && b[o + 1] === 0xa1, ints = (b, o) => { const v = new DataView(b.buffer, b.byteOffset + o, 24); return Array.from({ length: 12 }, (_, i) => v.getInt16(i * 2, true)); };
      const user = await this._read(0x8026, 26), sticks = await this._read(0x8010, 22), so = left ? 0 : 11;
      let imu = magic(user, 0) && { from: 'user', v: ints(user, 2) }; if (!imu || !imuCal(imu.v)) { const f = await this._read(0x6020, 24); imu = f && { from: 'factory', v: ints(f, 0) }; }
      let stick = magic(sticks, so) && { from: 'user', v: stickCal(sticks.subarray(so + 2, so + 11), left) }; if (!stick || !stick.v) { const f = await this._read(0x603d, 18); stick = f && { from: 'factory', v: stickCal(f.subarray(left ? 0 : 9, left ? 9 : 18), left) }; }
      this.setSensor({ imu: imu && imuCal(imu.v) ? imu : null, stick: stick && stick.v ? stick : null });
    }
    setSensor(s) { this.sensor = s; this.stream.setImu(s.imu && s.imu.v); this.stickCal = s.stick ? s.stick.v : STICK; if (this.motion.onOp) this.motion.onOp('sensor', s); }

    strap(on) { if (!!this.leg !== on) this.leg = on ? new Leg((e) => this.onEvent({ ...e, from: this })) : null; }
    setCal(cal) { this.motion.setCal(cal); if (this.leg) this.leg.setCal(cal); }
    // 套用使用者的細部設定（見 settings.js）
    tune(s) { this.motion.tune(s); if (this.leg) this.leg.tune(s); this.stickDead = s ? s.stickDead : 0.2; this.power = s ? s.rumble : 1; }
    recenter(sideways) {
      if (this.leg) this.leg.recenter(this.motion.up);
      const learned = sideways && this.motion.cal && this.motion.cal.playerLeft;
      const flat = !sideways || this.grip === 'up' || this.kind === 'Pro';
      this.motion.recenter(learned || (flat ? [0, 1, 0] : this.kind === 'R' ? [-1, 0, 0] : [1, 0, 0]), this.grip === 'up');
    }

    // ── 接收 ──
    _report(e) {
      const d = e.data; if (e.reportId === 0x21) return this._reply(d); if (e.reportId !== 0x30 || d.byteLength < 48) return;
      const now = performance.now(), at = e.timeStamp || now, lost = this.clock.push(at, d.getUint8(0)), dt = this.clock.dt; this.lastReport = now; this._count(at, lost);
      if (this.onRaw) this.onRaw(d, dt, lost);
      this.battery = d.getUint8(1) >> 5; this.stream.feed(d, dt, lost); if (this.track) this.track.arrive(now);
      const b = bitsOf(d), was = this.bits, diff = b ^ was;
      if (diff) {
        this.bits = b; this.held = KEYS.filter((k) => b & k[1]).map((k) => k[0]); this.trigger = !!(b & COMMON.trigger);
        for (const down of [true, false]) for (const [name, m] of KEYS) if (diff & m && !!(b & m) === down) this.onEvent({ type: 'button', name, down, from: this });
        for (const n of NAMES) if (b & COMMON[n] && !(was & COMMON[n])) this.onEvent({ type: n, from: this });
        if (was & COMMON.trigger && !this.trigger) this.onEvent({ type: 'release', from: this });
        if (!(b & COMMON.menu)) this.menuAt = 0; else if (!(was & COMMON.menu)) this.menuAt = now; // 長按＋／－回大廳
      }
      const [x, y] = stickAt(d, this.kind === 'R' ? 8 : 5, this.stickCal, this._xy), z = this.stickDead; this.stick[0] = Math.abs(x) < z ? 0 : x; this.stick[1] = Math.abs(y) < z ? 0 : y;
      const nav = x > 0.6 ? 1 : x < -0.6 ? -1 : 0, navY = y > 0.6 ? -1 : y < -0.6 ? 1 : 0; // 往下為正
      if (nav !== this.nav) { this.nav = nav; if (nav) this.onEvent({ type: 'nav', dir: nav, from: this }); }
      if (navY !== this.navY) { this.navY = navY; if (navY) this.onEvent({ type: 'nav', dy: navY, from: this }); }
    }
    _count(t, lost) {
      const s = this._stat; if (!s.at || t - s.last > 1000) { s.at = s.last = t; s.n = s.lost = s.off = s.gap = 0; return; }
      const d = t - s.last; s.last = t; s.n++; s.lost += lost; s.off += Math.abs(d - this.clock.period); if (d > s.gap) s.gap = d;
      if (t - s.at < 2000) return; const l = this._link; l.rate = s.n / (t - s.at) * 1000; l.loss = s.lost / (s.n + s.lost); l.jitter = s.off / s.n; l.gap = s.gap; s.at = t; s.n = s.lost = s.off = s.gap = 0;
    }
  }

  const api = { JoyCon, Stream, Clock, parse, pressed, rumbleBytes, imuCal, stickCal, VENDOR, KINDS };
  if (typeof module !== 'undefined') module.exports = api; else root.JoyConLib = api;
})(typeof window !== 'undefined' ? window : globalThis);
