// 動作辨識：輸入每 5ms 一筆的加速度（g）與角速度（度/秒），輸出傾斜、指向與揮／拋／打事件。
// 手把座標（右手定則）：X 朝 ZL/ZR 那端、Y 朝左、Z 從按鍵面朝外。
(function (root) {
  'use strict';
  const RAD = Math.PI / 180;
  const X = [1, 0, 0];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = (a) => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]); // 比 Math.hypot 快很多
  const add = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  // 下面兩個直接改傳進來的陣列。每秒要跑幾百次，不配置新陣列才不會一直觸發記憶體回收
  const unit = (v) => { const l = len(v) || 1; v[0] /= l; v[1] /= l; v[2] /= l; };
  const spin = (v, w, k) => { const x = v[0], y = v[1], z = v[2]; v[0] = x + (y * w[2] - z * w[1]) * k; v[1] = y + (z * w[0] - x * w[2]) * k; v[2] = z + (x * w[1] - y * w[0]) * k; unit(v); }; // 世界座標固定的向量，在手把座標裡會反著轉：dv = v × ω
  const spinRaw = (v, w, k) => { const l = len(v); spin(v, w, k); v[0] *= l; v[1] *= l; v[2] *= l; }; // 保留長度
  const flatten = (v, up) => { const d = dot(v, up); v[0] -= up[0] * d; v[1] -= up[1] * d; v[2] -= up[2] * d; unit(v); }; // 去掉垂直的部分

  // 手感門檻集中在這裡，實機調整只要改這一區
  const TUNING = {
    strokeStart: 160, strokeEnd: 90,      // 一次動作的起訖角速度
    swingSpeed: 400, swingAngle: 25,      // 揮
    throwSpeed: 350, throwAngle: 30,      // 拋
    hitSpeed: 260, hitAngle: 12,          // 打
    backGap: 0.4, backRatio: 0.55,        // 收手：揮完幾秒內開始反向、出手速度不到上一下的幾成，就標成 back（起始值，要用真手把紀錄校）
    powerMin: 300, powerMax: 1400,        // 力道 0～1 對應的角速度
    laneAngle: 10, laneClamp: 24, laneSign: 1,         // 打地鼠左右瞄準
    steerL: 40, steerR: 40, steerDead: 2.5,        // 方向盤打滿的角度、死區
    stepRise: 0.18, stepGap: 0.2,          // 原地跑：重力起伏多大、兩步最短間隔（秒）
    dodgeOn: 18, dodgeOff: 11, aimClamp: 28, // 左右閃的傾斜角、弓箭瞄準範圍
    punchStart: 1.2, punchMax: 4.5,       // 出拳：往前的加速度（g）
    crankSpeed: 150,                      // 捲線
    aimY: 1, smooth: 0,                  // 準心上下方向、平滑（秒）
    steerCurve: 1, steerSign: 1, steerSmooth: 0, steerMax: 1, powerCurve: 1, // 方向盤曲線、方向、平滑（秒）、最大輸出；力道曲線
  };
  // 使用者的細部設定疊在校正值上面。倍率越大越靈敏＝門檻越低
  function tune(T, m) {
    const floor = T.strokeStart + 10, k = (n) => m[n] || 1, o = { ...T };
    o.swingSpeed = Math.max(floor, T.swingSpeed / k('swing')); o.swingAngle = T.swingAngle / k('swing');
    o.throwSpeed = Math.max(floor, T.throwSpeed / k('throw')); o.throwAngle = T.throwAngle / k('throw');
    o.hitSpeed = Math.max(floor, T.hitSpeed / k('hit')); o.hitAngle = T.hitAngle / k('hit');
    o.punchStart = T.punchStart / k('punch'); o.punchMax = T.punchMax / k('punch'); o.stepRise = T.stepRise / k('step');
    o.powerMin = (m.powerMin ?? T.powerMin) / k('power'); o.powerMax = Math.max(o.powerMin + 50, (m.powerMax ?? T.powerMax) / k('power')); o.powerCurve = k('powerCurve');
    o.aimClamp = T.aimClamp / k('aim'); o.laneAngle = Math.max(4, T.laneAngle / k('aim')); o.laneClamp = o.laneAngle * T.laneClamp / T.laneAngle; o.laneSign = T.laneSign * (m.invertX ? -1 : 1); o.aimY = m.invertY ? -1 : 1; o.smooth = m.smooth || 0;
    o.steerL = (m.steerL ?? T.steerL) / k('steer'); o.steerR = (m.steerR ?? T.steerR) / k('steer'); if (m.steerDead != null) o.steerDead = m.steerDead; o.steerCurve = k('steerCurve'); o.steerSmooth = m.steerSmooth || 0; o.steerMax = m.steerMax ?? 1; o.steerSign = m.invertSteer ? -1 : 1;
    o.dodgeOn = T.dodgeOn / k('lean'); o.dodgeOff = T.dodgeOff / k('lean'); return o;
  }

  const build = (cal, mods) => { const T = cal ? { ...TUNING, ...cal } : TUNING; return mods ? tune(T, mods) : T; };
  // 轉了 a 度 → 輸出 -1～1。曲線大於 1：中間細、兩端快；小於 1 相反
  function steerOut(T, a) {
    const over = Math.abs(a) - T.steerDead; if (over < 0) return 0; const v = Math.min(1, over / Math.max(1, (a > 0 ? T.steerR : T.steerL) - T.steerDead));
    return Math.sign(a) * T.steerSign * (T.steerCurve === 1 ? v : v ** T.steerCurve) * T.steerMax;
  }
  // 最快角速度（度/秒）→ 力道 0～1
  function powerOut(T, peak) { const v = clamp((peak - T.powerMin) / (T.powerMax - T.powerMin), 0, 1); return T.powerCurve === 1 ? v : v ** T.powerCurve; }

  // 揮到一半，估這一下最快會到多快。人揮手的速度曲線是鐘形（最小急動度模型）：
  // 看轉了幾度 a、現在多快 v、還在加速多少 r，就知道走到曲線的哪裡（u：0 起手、.5 最快），再換算成頂點的速度
  function reach(a, v, r) {
    const q = r * a / (v * v); if (!(q > 0)) return v; let lo = .28, hi = .5; // 已經在減速＝頂點過了
    for (let i = 0; i < 10; i++) { const u = (lo + hi) / 2; if ((10 - 15 * u + 6 * u * u) * (1 - 2 * u) / (15 * (1 - u) ** 3) > q) lo = u; else hi = u; }
    return (1 + (Math.min(1.5, 1 / (16 * lo * lo * (1 - lo) ** 2)) - 1) * .75) * v; // 每個人的曲線不完全一樣，採信七成五（模擬 171 種揮法，平均誤差從 12% 降到 4%）
  }

  const DIRS = { left: [-1, 0], right: [1, 0], up: [0, 1], down: [0, -1] };

  class Motion {
    constructor(onEvent) {
      this.onEvent = onEvent || (() => {});
      this.up = null; this.left = [0, 1, 0]; this.fwd = null; this.leak = 0; // fwd：玩家正前方；leak：每秒往正中央拉回多少（消除左右飄移）
      this.bias = [0, 0, 0]; this.mean = [0, 0, 0]; this.aMean = [0, 0, 1]; this.still = 0;
      this.aimYaw = 0; this.pitch0 = 0; this.roll0 = 0; this.dodge = 0; this.moved = 0; this.clock = 0; this.flick = 0;
      this.aFast = 1; this.aSlow = 1; this.low = 1; this.stepAt = -9; this.gaps = []; this.armed = false;
      this.push = 0; this.pullAt = -9; this.punchAt = -9; this.punchPeak = 0;
      this.cal = null; this.mods = null; this.T = TUNING; this.yawRaw = 0; this.sx = this.sy = this.ss = 0; this.w = [0, 0, 0];
      this.yaw = 0; this.lane = 0; this.crank = 0; this.speed = 0;
      this.stroke = null; this.last = null; this.strike = null; this.neutral = null; // last：上一次有出手的揮動，用來認收手
    }

    // 套用校正結果（null＝預設值）
    setCal(cal) { if (this.onOp) this.onOp('setcal', { cal }); this.cal = cal; this._build(); this.yaw = 0; this.lane = 0; }
    // 細部設定，見 settings.js。null＝全部用預設；不影響校正值，也不會重設目前的方向
    tune(mods) { if (this.onOp) this.onOp('tune', { mods }); this.mods = mods; this._build(); }
    _build() { this.T = build(this.cal, this.mods); }

    // playerLeft：玩家的左邊在手把座標的哪個方向（跟握法有關）；free＝直握，前端抬高或放低都不影響轉向
    recenter(playerLeft, free = false) {
      if (this.onOp) this.onOp('recenter', { left: playerLeft || null, free });
      if (playerLeft) this.free = free;
      this.yaw = 0; this.yawRaw = 0; this.lane = 0;
      if (playerLeft) this.playerLeft = playerLeft;
      this.aimYaw = 0; this.dodge = 0; this.sx = this.sy = this.ss = 0;
      if (this.up) { this.pitch0 = this.pitchAbs; this.roll0 = this.rollAbs; this.fwd = this._front(); }
      if (!this.up || !this.playerLeft) return;
      const L = this.playerLeft, l = dot(this.up, L);
      const flat = add(this.up, L, -l);
      if (len(flat) < 0.2) { this.neutral = null; return; }
      this.neutral = { L, U: norm(flat), offset: Math.atan2(l, len(flat)), free: this.free };
    }

    _front() { // 手把前端的水平方向；直立拿的時候用背面
      const v = Math.abs(this.up[0]) < 0.94 ? X : [0, 0, -1]; return norm(add(v, this.up, -dot(v, this.up)));
    }
    // 手把前端在空間中的實際指向（單位向量）：x 右、y 上、z 前
    get dir() {
      if (!this.up || !this.fwd) return { x: 0, y: 0, z: 1 };
      return { x: cross(this.fwd, this.up)[0], y: this.up[0], z: this.fwd[0] };
    }
    get pitchAbs() { return this.up ? Math.asin(clamp(this.up[0], -1, 1)) / RAD : 0; } // 前端朝上為正，靠重力不會飄
    get rollAbs() { return this.up ? Math.asin(clamp(this.up[1], -1, 1)) / RAD : 0; }  // 右側下沉為正
    get aim() { return this.T.smooth ? { x: this.sx, y: this.sy } : { x: this.aimYaw / this.T.aimClamp, y: this._aimY() }; }
    _aimY() { return clamp((this.pitchAbs - this.pitch0) / this.T.aimClamp, -1, 1) * this.T.aimY; }
    get cadence() { // 每分鐘步數；停下來 0.8 秒內歸零
      if (this.clock - this.stepAt > 0.8 || this.gaps.length < 2) return 0;
      return 60 / (this.gaps.reduce((a, b) => a + b) / this.gaps.length);
    }

    get steerAngle() { // 度，右轉為正
      if (!this.neutral || !this.up) return 0;
      const { L, U, offset, free } = this.neutral, l = dot(this.up, L);
      let a = Math.atan2(l, free ? Math.sqrt(Math.max(0, 1 - l * l)) : dot(this.up, U)) - offset;
      if (a > Math.PI) a -= 2 * Math.PI; if (a < -Math.PI) a += 2 * Math.PI;
      return a / RAD;
    }
    get steer() { return this.T.steerSmooth ? this.ss : steerOut(this.T, this.steerAngle); }

    // acc、gyroRaw 只讀不存，呼叫端可以重複用同一個陣列
    sample(acc, gyroRaw, dt = 0.005) {
      const T = this.T, w = this.w, mean = this.mean, slow = this.aMean, bias = this.bias, aLen = len(acc);
      // 手把靜止約半秒時，順便校正陀螺儀零點
      let dg = 0, da = 0; for (let i = 0; i < 3; i++) { mean[i] = mean[i] * 0.97 + gyroRaw[i] * 0.03; slow[i] = slow[i] * 0.97 + acc[i] * 0.03; dg += (gyroRaw[i] - mean[i]) ** 2; da += (acc[i] - slow[i]) ** 2; }
      this.still = dg < 9 && da < 0.0025 && len(mean) < 15 ? this.still + 1 : 0;
      if (this.still > 100) for (let i = 0; i < 3; i++) bias[i] += (mean[i] - bias[i]) * 0.05;

      for (let i = 0; i < 3; i++) w[i] = gyroRaw[i] - bias[i]; const speedAll = len(w);
      if (!this.up) { if (aLen < 0.3) return; this.up = norm(acc); this.fwd = this._front(); }
      const up = this.up, left = this.left, fwd = this.fwd;

      spin(up, w, RAD * dt); spin(left, w, RAD * dt); spin(fwd, w, RAD * dt);
      if (Math.abs(aLen - 1) < 0.15 && speedAll < 200) {
        const k = 0.02 / (1 + speedAll / 30); for (let i = 0; i < 3; i++) up[i] += (acc[i] / aLen - up[i]) * k; unit(up); // 轉越快越不信加速度計
        const s = Math.sqrt(up[2] * up[2] + up[1] * up[1]); // up × X。手把幾乎直立時沒有意義，沿用積分的結果
        if (s > 0.5) { left[0] += (0 - left[0]) * 0.03; left[1] += (up[2] / s - left[1]) * 0.03; left[2] += (-up[1] / s - left[2]) * 0.03; unit(left); }
      }
      flatten(left, up);
      if (this.leak && Math.abs(up[0]) < 0.8) { const f = this._front(), k = this.leak * dt; for (let i = 0; i < 3; i++) fwd[i] += f[i] * k; }
      flatten(fwd, up);

      const down = dot(w, left); // 往前／往下甩為正
      const speed = Math.sqrt(w[2] * w[2] + w[1] * w[1]);
      this.speed = speed;
      if (speedAll > T.crankSpeed) this.crank += speedAll * dt / 360;

      const turn = -dot(w, up) * dt; this.yawRaw += turn;
      this.yaw = clamp(this.yaw + turn * T.laneSign, -T.laneClamp, T.laneClamp); // 右為正
      this.lane = this.yaw > T.laneAngle - (this.lane === 1 ? 3 : 0) ? 1 : this.yaw < (this.lane === -1 ? 3 : 0) - T.laneAngle ? -1 : 0;
      this.aimYaw = clamp(this.aimYaw + turn * T.laneSign, -T.aimClamp, T.aimClamp);
      if (T.smooth) { const k = 1 - Math.exp(-dt / T.smooth); this.sx += (this.aimYaw / T.aimClamp - this.sx) * k; this.sy += (this._aimY() - this.sy) * k; }
      if (T.steerSmooth) this.ss += (steerOut(T, this.steerAngle) - this.ss) * (1 - Math.exp(-dt / T.steerSmooth));
      const roll = this.rollAbs - this.roll0;
      this.dodge = roll > (this.dodge === 1 ? T.dodgeOff : T.dodgeOn) ? 1 : roll < -(this.dodge === -1 ? T.dodgeOff : T.dodgeOn) ? -1 : 0;
      this.moved = Math.max(this.moved, speedAll);
      this._step(aLen, dt);
      this._punch(acc[0] - up[0], speedAll);
      this._stroke(w, speed, dt);
      this._strike(down, speed, dt);
    }

    // 正在揮的這一下，預估最快會到幾度／秒；沒在揮是 0
    get ahead() { const s = this.stroke; return s ? Math.max(s.peak, reach(s.angle, this.speed, s.rate)) : 0; }
    // 出拳＝先往前加速、再煞住。收拳是先往後，所以剛往後加速過就不算
    _punch(a, spin) {
      const T = this.T; this.push += (a - this.push) * 0.3;
      if (this.push < -T.punchStart * 0.6) { this.pullAt = this.clock; }
      if (this.push > T.punchStart && this.clock - this.pullAt > 0.12 && this.clock - this.punchAt > 0.25) this.punchPeak = Math.max(this.punchPeak, this.push);
      if (this.punchPeak && this.push < this.punchPeak * 0.7) {
        if (spin < 700) { this.punchAt = this.clock; this.onEvent({ type: 'punch', pitch: this.pitchAbs - this.pitch0, power: clamp((this.punchPeak - T.punchStart) / (T.punchMax - T.punchStart), 0, 1) ** T.powerCurve }); }
        this.punchPeak = 0;
      }
    }

    // 每踏一步，合加速度會起伏一次
    _step(a, dt) {
      const T = this.T; this.clock += dt;
      this.aFast += (Math.min(a, 4) - this.aFast) * 0.15; this.aSlow += (this.aFast - this.aSlow) * 0.01;
      this.low = Math.min(this.low + dt * 0.4, this.aFast);
      if (this.aFast < this.aSlow) this.armed = true;
      const gap = this.clock - this.stepAt;
      if (!this.armed || gap < T.stepGap || this.aFast < this.aSlow + T.stepRise * 0.5 || this.aFast - this.low < T.stepRise) return;
      this.armed = false; this.stepAt = this.clock; this.low = this.aFast;
      if (gap > 0.8) this.gaps = []; else { this.gaps.push(gap); if (this.gaps.length > 5) this.gaps.shift(); }
      this.onEvent({ type: 'step' });
    }

    // 方向用起手那一刻的基準判到底：揮很大時手把會轉過頭，跟著手把算的話，一刀會變成「左」再變成「右」
    _stroke(w, speed, dt) {
      const T = this.T, k = RAD * dt; let s = this.stroke;
      // 手腕最近約 0.12 秒內甩得最快的那一下（度／秒，順時針為正）：放開球、擊球的瞬間拿來當旋轉
      this.wrist = (this.wrist || 0) + (w[0] - (this.wrist || 0)) * Math.min(1, dt / .014); const f0 = this.flick * Math.exp(-dt / .12); this.flick = Math.abs(this.wrist) > Math.abs(f0) ? this.wrist : f0;
      if (this.last) { spin(this.last.axis, w, k); if (this.clock - this.last.end > 1) this.last = null; }
      if (s) { spin(s.tip, w, k); spin(s.left, w, k); if (s.angle) spinRaw(s.axis, w, k); }
      // 轉回頭算新的一次（扭轉手腕 w[0] 不算）
      const over = s && (speed < T.strokeEnd || w[1] * s.axis[1] + w[2] * s.axis[2] < 0);
      // 過了最快點：這時才知道整下的力道，補送一次。swing 是為了不延遲，力道是估的
      if (s && s.fire && !s.told && (over || speed < s.peak * .85)) { s.told = true; const l = Math.hypot(s.x, s.y) || 1; this.onEvent({ type: 'force', dir: s.dir, power: powerOut(T, s.peak), peak: s.peak, x: s.x / l, y: s.y / l, at: s.fired, back: s.back }); }
      if (over) {
        this.onEvent({ type: 'stroke', x: s.x, y: s.y, peak: s.peak, twist: s.twist, flick: s.flick, power: powerOut(T, s.peak), swung: !!s.fire });
        if (s.fire) this.last = { axis: norm(s.axis), end: this.clock, fire: s.fire };
        s = this.stroke = null;
      }
      if (!s) {
        if (speed < T.strokeStart) return;
        s = this.stroke = { at: this.clock, tip: [1, 0, 0], left: this.left.slice(), axis: [0, 0, 0], x: 0, y: 0, angle: 0, peak: 0, twist: 0, flick: 0, fire: 0, v: speed, rate: 0 };
      }
      const tip = s.tip, l = s.left;
      s.axis[1] += w[1] * dt; s.axis[2] += w[2] * dt;
      s.x -= ((w[1] * tip[2] - w[2] * tip[1]) * l[0] + w[2] * tip[0] * l[1] - w[1] * tip[0] * l[2]) * dt; // 前端往左右走多少：−(ω × 起手指向)·左
      s.y -= (w[1] * l[1] + w[2] * l[2]) * dt;                                                          // 往上抬多少
      s.twist += w[0] * dt; if (speed > s.peak * .5 && Math.abs(this.flick) > Math.abs(s.flick)) s.flick = this.flick; // 手腕旋轉，順時針為正。twist 轉了多少度，flick 揮得最快那一段手腕甩多快
      s.angle += speed * dt; s.peak = Math.max(s.peak, speed); s.rate += ((speed - s.v) / dt - s.rate) * .65; s.v = speed;
      if (!s.fire && speed > T.swingSpeed && s.angle > T.swingAngle) {
        s.fire = s.peak; const D = T.dirs || DIRS, fit = (q) => D[q][0] * s.x + D[q][1] * s.y; // 找最接近的方向
        const dir = Object.keys(D).reduce((a, b) => (fit(b) > fit(a) ? b : a)), p = this.last, e = { type: 'swing', dir, power: powerOut(T, this.ahead), x: s.x / (Math.hypot(s.x, s.y) || 1), y: s.y / (Math.hypot(s.x, s.y) || 1) };
        // 揮完馬上往回走、又比上一下慢很多＝收手，不是想再揮一次。兩邊都比「出手瞬間」的速度，左右連砍才不會被誤殺
        if (p && s.at - p.end < T.backGap && s.fire < p.fire * T.backRatio && dot(p.axis, norm(s.axis)) < -0.5) e.back = true;
        s.dir = dir; s.fired = this.clock; s.back = !!e.back;
        this.onEvent(e);
      }
    }

    // 往前／往下的動作獨立追蹤，剛轉完方向就敲也算得到
    _strike(down, speed, dt) {
      const T = this.T;
      let s = this.strike;
      if (s && down < T.strokeEnd) s = this.strike = null;
      if (!s) {
        if (down < T.strokeStart) return;
        s = this.strike = { down: 0, angle: 0, peak: 0, lane: this.lane };
      }
      s.down += down * dt; s.angle += speed * dt; s.peak = Math.max(s.peak, down);
      if (s.down < s.angle * 0.6 || down > s.peak * 0.75) return; // 過了最快點＝出手／打到
      const power = powerOut(T, s.peak);
      if (!s.hit && s.peak > T.hitSpeed && s.down > T.hitAngle) { s.hit = true; this.onEvent({ type: 'hit', power, lane: s.lane, ...this.aim }); }
      if (!s.thrown && s.peak > T.throwSpeed && s.down > T.throwAngle) { s.thrown = true; this.onEvent({ type: 'throw', power }); }
    }
  }

  const api = { Motion, TUNING, build, steerOut, powerOut, reach, vec: { dot, cross, len, add, norm, unit, flatten } };
  if (typeof module !== 'undefined') module.exports = api; else root.MotionLib = api;
})(typeof window !== 'undefined' ? window : globalThis);
