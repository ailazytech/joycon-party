// 自己的幽靈：記下最快抵達終點的那一趟，下次一起跑。每個玩家、每種運動、每個場景各一份
// 存在獨立的 localStorage 項目，不放進玩家存檔：那裡是整包一起寫，存不下會連進度都存不進去
(function (root) {
  'use strict';
  const HZ = 10, LAND = 1, N = 7, { PI, round, min, floor } = Math, wrap = (a) => a - 2 * PI * round(a / (2 * PI)); // LAND：改了 js/places.js 的路線或地形就加 1，舊的幽靈作廢
  const key = (id, place, who = root.Who.kit.profiles.current.id) => `ghost.${who}.${id}.${place}`, ver = (goal) => `${LAND}:${round(goal)}`;
  // 一筆是 [x, y, z, yaw, pit, rol, c]；c 是避震壓了多少
  const mix = (a, b, k) => a.map((v, i) => v + (i > 2 && i < 6 ? wrap(b[i] - v) : b[i] - v) * k);

  // 錄：每格給一次狀態，內插到每 0.1 秒一筆
  class Tape {
    constructor(s) { this.d = []; this.n = 0; this.t = 0; this.s = s; this.put(s); }
    put(s) { for (const v of s) this.d.push(round(v * 100)); this.n++; }
    add(t, s) { while (this.n / HZ <= t) this.put(mix(this.s, s, (this.n / HZ - this.t) / (t - this.t))); this.t = t; this.s = s; }
  }
  // 放：at 某一秒在哪裡；when 第一次跑到 z 是第幾秒（摔倒會倒退一點，所以看到那時為止最遠的）
  class Trace {
    constructor(T, d) { this.T = T; this.rows = Array.from({ length: d.length / N }, (_, i) => d.slice(i * N, i * N + N).map((v) => v / 100)); let m = -1e9; this.far = this.rows.map((r) => (m = Math.max(m, r[2]))); }
    at(t) {
      if (t >= this.T) return null; const i = min(this.rows.length - 2, floor(t * HZ)), a = this.rows[i], b = this.rows[i + 1], [x, y, z, yaw, pit, rol, c] = mix(a, b, t * HZ - i), v = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * HZ;
      return { x, y, z, yaw, pit, rol, c, v }; // v＝0：摔倒躺著
    }
    when(z) { const f = this.far; let lo = 1, hi = f.length - 1; while (lo < hi) { const m = lo + hi >> 1; if (f[m] < z) lo = m + 1; else hi = m; } const a = f[lo - 1], b = f[lo]; return (lo - 1 + (b > a ? Math.max(0, min(1, (z - a) / (b - a))) : 1)) / HZ; }
  }

  root.Ghost = {
    on: true, Tape, Trace,
    load(id, place, goal) { let o; try { o = JSON.parse(localStorage.getItem(key(id, place))); } catch { return null; /* 無痕模式 */ } return o && o.v === ver(goal) ? new Trace(o.T, o.d) : null; },
    save(id, place, goal, T, d) { try { localStorage.setItem(key(id, place), JSON.stringify({ v: ver(goal), T, d })); return true; } catch { return false; /* 空間不夠就不存，遊戲照常 */ } },
    drop(who) { for (const k of Object.keys(localStorage)) if (k.startsWith(`ghost.${who}.`)) localStorage.removeItem(k); },
  };
})(window);
