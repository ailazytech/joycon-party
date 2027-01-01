# MotionKit

讓網頁直接讀 Switch Joy-Con，把手和腿的動作變成事件。不用裝驅動、不用伺服器，沒有相依套件。

需要電腦版 Chrome 或 Edge，並先在系統藍牙設定配對手把。支援第一代 Joy-Con（左、右）和 Pro 手把。

## 開始

```html
<script src="dist/motionkit.js"></script>
<button id="go">連接手把</button>
<script>
  const kit = new MotionKit();
  document.getElementById('go').onclick = () => kit.connect();
  kit.on('connect', (e) => kit.assign(e.pad, { body: 'rightHand' }));
  kit.on('swing', (e) => console.log(e.dir, e.power));
</script>
```

用打包工具的話：`import MotionKit from './dist/motionkit.mjs'`，型別在 `dist/motionkit.d.ts`。
完整範例在 `examples/hello.html`，直接用瀏覽器打開就能跑。

## 指定部位

```js
kit.assign(pad, { body: 'leftThigh', player: 2 });
```

`body` 可以是 `leftHand`、`rightHand`、`leftThigh`、`rightThigh`。大腿用綁帶綁緊，手把哪面朝外都可以。每個事件都帶 `player` 和 `body`。沒有指定部位的手把仍會發事件，`body` 是 `null`。

## 內建事件

| 部位 | 事件 | 內容 |
|---|---|---|
| 手 | `swing` | `dir` 左右上下、`power` 0～1（出手那一刻就送，用加速的曲線推估整下會到多大力，平均誤差約 4%）；`x`、`y` 揮的角度；`back: true` 表示只是揮完收手，通常該忽略 |
| 手 | `hit`、`throw`、`punch` | 往下敲、往前拋、出拳，都有 `power`；`punch` 另有 `pitch`（往下打是負的） |
| 手 | `force` | 揮到最快的那一刻：整下實際的 `power`、`peak`。`swing` 是出手瞬間送的，力道只是推估；這個晚約 0.06 秒，拿來補特效和修正 |
| 手 | `stroke` | 一次揮動收尾：方向、最快速度 `peak`、手腕轉了幾度 `twist`、甩多快 `flick`（度／秒，順時針為正）、整下的 `power`、`swung`（有沒有出手）。要在放開按鍵的那一刻知道手腕甩多快（保齡球的弧球），讀 `pad.motion.flick`。比 `swing` 晚約 0.1 秒，只拿來補力道，不要拿來判時機 |
| 手、腿 | `step` | 原地跑的一步 |
| 腿 | `jump`、`hop`、`squat`、`stand` | 跳、左右跳（`dir` -1 或 1）、蹲、站起來 |
| 腿 | `kick` | `dir` 前或側、`angle`、`speed`、`power` |
| 腿 | `pedal` | 踩一圈，`rpm`。先設 `pad.leg.mode = 'pedal'` |
| 全部 | `button` | 每顆鍵的 `name` 與 `down` |

連續的數值直接讀：`pad.motion.steer`（方向盤）、`pad.motion.aim`（準心）、`pad.motion.pitchAbs`、`pad.motion.cadence`、`pad.leg.angle`、`pad.leg.rpm`。

## 自己錄動作

```js
await kit.record(pad, 'uppercut', { label: '上勾拳', count: 5, onState: (state, r) => showHint(state, r.note) });
kit.on('gesture', (e) => { if (e.name === 'uppercut') attack(e.power); });
```

- 做 5 次就能認。左手、右手、左腿、右腿各自要錄，因為方向是相反的。
- `kind: 'pose'` 錄停住的姿勢，會收到 `pose` 和 `poseend`。
- 內建事件在動作進行中就會發出；`gesture` 要等動作停下來才知道，會晚約 0.15 秒。要求快的用內建事件，要求細的用自錄動作。

### 這個人做得到多大

`kit.actions(pad)` 列出這支手把認得的動作，以及這個人錄的時候實際做到的範圍，可以拿來調難度：

```js
const chop = kit.actions(pad).find((a) => a.name === 'chop');
chop.range.angle;   // [62, 78]     轉了幾度
chop.range.speed;   // [840, 1120]  最快每秒幾度
chop.range.acc;     // [4.1, 6.3]   力度（g），超過 8 會破表
```

## 手感設定

```js
const tuner = new MotionKit.Tuner(document.getElementById('box'), kit, { tab: 'steer', onExit: () => tuner.destroy() });
```

現成的設定畫面，左邊即時試、右邊調，改了馬上生效並存進身分：

- **方向盤**：左右打滿角度分開設，另有死區、曲線、平滑、最大輸出。轉到想要的極限按 ZL／ZR，那個角度就是打滿。
- **準心、力道**：速度、平滑、多快算 0%、多快算 100%、曲線。
- 每頁有小測驗（追線、追點、控制力道），用分數比較兩種設定。
- 用手把方向鍵就能選項目和加減，手不用離開手把。

也可以用程式改：

```js
new MotionKit({ settings: { steer: 1.3, steerCurve: 1.4 } });   // 這個遊戲的預設手感
kit.settings.set('steerCurve', 1.8);                            // 玩家的，全身共用
kit.settings.set('swing', 1.5, 'left');                         // 只有左手
kit.settings.schema();                                          // 每一項的名稱、範圍、單位，自己畫畫面用
```

優先順序由低到高：SDK 預設、遊戲預設、玩家共用、玩家的某個部位。倍率越大越靈敏，疊在校正值上面，不會改掉校正。

## 畫面跟手

手把約 15 毫秒才來一份資料，跟螢幕更新對不上，直接畫 `pad.motion` 會一頓一頓的。`pad.track` 會照時間補間，再往前預測一點：

```js
function frame(now) {
  const v = pad.track.at(now, kit.settings.get('predict'));  // 畫面用：v.d 指向、v.steer 方向盤，還沒資料是 null
  for (const s of pad.track.take()) judge(s.t, s.d);         // 判定用：這一格新到的每一筆，由舊到新
}
```

`predict`（提前預測）可調 0～40 毫秒，預設 12。調高比較跟手，太高停手時會衝過頭。

## 震動

```js
pad.haptic(MotionKit.HAPTICS.cut(0.8));                       // 現成的節奏，0.8 是力道
pad.haptic([[20, 70, 1, 300, 0.6], [30, 60, 0.3, 200, 0]]);   // 自己排：[毫秒, 低頻 Hz, 低頻強度, 高頻 Hz, 高頻強度]
pad.hum(60, 0.2);                                             // 引擎之類的持續震動，每格呼叫，停止呼叫就停
```

現成的有 `cut(力道)`、`clang(力道)`、`dull()`、`boom()`、`pick()`、`graze()`、`crash()`。低頻是重量感，高頻是銳利感；每段不要短於 14 毫秒，藍牙送不了那麼快。

## 語言

內建繁中、簡中、英、日、韓，照瀏覽器自動選。`kit.locale = 'ja'` 會記在身分裡。`MotionKit.addLocale('fr', { 'ui.next': 'Suivant' }, 'Français')` 可以加新語言，沒翻到的句子用英文。

## 連線品質

`pad.link` 有每秒份數、掉包比例、抖動、最長間隔、指令重送次數，以及感測器校正值來源。掉包在 6 份以內會自動用前後資料補上，動作的時間和角度才不會變短。

## 動作實驗室

```js
const lab = new MotionKit.Lab(document.getElementById('box'), kit, { onExit: () => lab.destroy() });
```

一個現成的畫面：連手把、校正、錄動作、隨機出題驗收，最後列出每個動作的命中率、認錯成什麼、角度、速度和力度。放進有大小的元素裡就能用。

## 身分

每個人一份校正、細部設定、語言、錄過的動作和遊戲資料，存在瀏覽器的 `localStorage`。

```js
kit.profiles.use(kit.profiles.create('小美'));   // 切換後校正和動作自動換掉
kit.profiles.set('mygame.level', 3);
const text = kit.profiles.export();               // 換電腦時帶走
kit.seat(2, id);                                  // 兩個人同時玩：第 2 位用另一個身分
```

## 限制

- Joy-Con 只有加速度和陀螺儀，不知道手在空間中的位置，只知道方向和怎麼動。
- 水平方向會慢慢飄。上下和傾斜靠重力，不會飄。
- 加速度超過 8g、轉速超過約每秒 2000 度會破表，再用力也量不出差別。
- 藍牙同時接 4 支是設計目標，更多支要看藍牙晶片。
- 目前的準確度是用模擬訊號測的，還沒有大量真人資料。

## 修改

改完 `sdk/` 裡的檔案後執行 `node sdk/build.js` 重新產生 `dist/`，再跑 `node --test tests/*.test.js`。
