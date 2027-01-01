// 把 SDK 各檔包成單一檔案：node sdk/build.js。改完 sdk/ 裡的檔案都要重跑（tests/sdk.test.js 會檢查）
const fs = require('fs'), path = require('path');
const FILES = ['i18n', 'motion', 'leg', 'joycon', 'calibrate', 'gesture', 'settings', 'track', 'haptics', 'profile', 'kit', 'tuner', 'lab'];
const HEAD = '// MotionKit：Joy-Con 體感 SDK。這個檔案由 sdk/build.js 產生，請改 sdk/ 裡的原始檔\n';
// 每個檔案都以為自己掛在 window 上；這裡換成內部物件，不污染別人的頁面
function bundle() {
  const src = FILES.map((f) => `// ── ${f}.js ──\n` + fs.readFileSync(path.join(__dirname, f + '.js'), 'utf8').replace(/\r\n/g, '\n').trimEnd()).join('\n');
  return `(() => {\nconst window = { get navigator() { return globalThis.navigator; }, get localStorage() { return globalThis.localStorage; } }, module = undefined, require = undefined;\n${src}\nreturn window.MotionKit;\n})()`;
}
const outputs = () => { const b = bundle(); return { 'motionkit.js': `${HEAD}globalThis.MotionKit = ${b};\n`, 'motionkit.mjs': `${HEAD}const MotionKit = ${b};\nexport { MotionKit };\nexport default MotionKit;\n`, 'motionkit.d.ts': fs.readFileSync(path.join(__dirname, 'index.d.ts'), 'utf8').replace(/\r\n/g, '\n') }; };
module.exports = { outputs };
if (require.main === module) { const d = path.join(__dirname, 'dist'); fs.mkdirSync(d, { recursive: true }); for (const [n, t] of Object.entries(outputs())) { fs.writeFileSync(path.join(d, n), t); console.log(n, (t.length / 1024).toFixed(0) + ' KB'); } }
