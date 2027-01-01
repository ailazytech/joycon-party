// MotionKit：Joy-Con 體感 SDK。這個檔案由 sdk/build.js 產生，請改 sdk/ 裡的原始檔
const MotionKit = (() => {
const window = { get navigator() { return globalThis.navigator; }, get localStorage() { return globalThis.localStorage; } }, module = undefined, require = undefined;
// ── i18n.js ──
// 多語系：每一列依序是 繁中、簡中、英、日、韓。{名字} 會換成變數。別人可以用 MotionKit.addLocale 加自己的語言
(function (root) {
  'use strict';
  const CODES = ['zh-TW', 'zh-CN', 'en', 'ja', 'ko'], locales = { 'zh-TW': '繁體中文', 'zh-CN': '简体中文', en: 'English', ja: '日本語', ko: '한국어' };
  const ROWS = {
    player: ['玩家 {n}', '玩家 {n}', 'Player {n}', 'プレイヤー {n}', '플레이어 {n}'],
    'pad.L': ['Joy-Con（左）', 'Joy-Con（左）', 'Joy-Con (L)', 'Joy-Con（L）', 'Joy-Con (L)'], 'pad.R': ['Joy-Con（右）', 'Joy-Con（右）', 'Joy-Con (R)', 'Joy-Con（R）', 'Joy-Con (R)'], 'pad.Pro': ['Pro 手把', 'Pro 手柄', 'Pro Controller', 'Pro コントローラー', 'Pro 컨트롤러'],
    'body.leftHand': ['左手', '左手', 'Left hand', '左手', '왼손'], 'body.rightHand': ['右手', '右手', 'Right hand', '右手', '오른손'], 'body.leftThigh': ['左腿', '左腿', 'Left leg', '左脚', '왼쪽 다리'], 'body.rightThigh': ['右腿', '右腿', 'Right leg', '右脚', '오른쪽 다리'],
    'err.browser': ['這個瀏覽器不能讀手把，請改用 Chrome 或 Edge', '这个浏览器不能读取手柄，请改用 Chrome 或 Edge', 'This browser cannot read controllers. Please use Chrome or Edge.', 'このブラウザーではコントローラーを読み取れません。Chrome か Edge を使ってください', '이 브라우저에서는 컨트롤러를 읽을 수 없습니다. Chrome이나 Edge를 사용하세요'],
    'err.closed': ['手把已經斷線', '手柄已经断开', 'The controller is disconnected', 'コントローラーが切断されました', '컨트롤러 연결이 끊어졌습니다'],
    'err.recording': ['這支手把正在錄', '这只手柄正在录制', 'This controller is already recording', 'このコントローラーは記録中です', '이 컨트롤러는 이미 녹화 중입니다'],
    'err.cancel': ['取消了', '已取消', 'Cancelled', 'キャンセルしました', '취소했습니다'],
    'err.profile': ['這不是身分檔', '这不是身份文件', 'This is not a profile file', 'プロフィールのファイルではありません', '프로필 파일이 아닙니다'],
    'rec.small': ['動作太小，再做一次', '动作太小，再做一次', 'Too small. Do it again.', '動きが小さすぎます。もう一度', '동작이 너무 작아요. 다시 해 보세요'],

    // 校正：手
    'cal.still': ['先把手把放在桌上不要動', '先把手柄放在桌上不要动', 'Put the controller on a table and leave it still', 'コントローラーを机に置いて動かさないでください', '컨트롤러를 책상에 놓고 움직이지 마세요'],
    'cal.aimC': ['拿起手把直握，ZL／ZR 那端指向螢幕正中央', '拿起手柄竖握，ZL／ZR 那端指向屏幕正中央', 'Hold it upright and point the ZL/ZR end at the center of the screen', '縦に持ち、ZL／ZR 側を画面の中央に向けてください', '세로로 잡고 ZL/ZR 쪽을 화면 가운데로 향하세요'],
    'cal.aimL': ['指向螢幕左邊', '指向屏幕左边', 'Point at the left side of the screen', '画面の左に向けてください', '화면 왼쪽을 가리키세요'], 'cal.aimR': ['指向螢幕右邊', '指向屏幕右边', 'Point at the right side of the screen', '画面の右に向けてください', '화면 오른쪽을 가리키세요'],
    'cal.left': ['往左揮！', '往左挥！', 'Swing left!', '左に振って！', '왼쪽으로 휘두르세요!'], 'cal.left.prep': ['先把手把移到右邊準備', '先把手柄移到右边准备', 'Move it to the right to get ready', '右側に構えてください', '오른쪽으로 옮겨 준비하세요'],
    'cal.right': ['往右揮！', '往右挥！', 'Swing right!', '右に振って！', '오른쪽으로 휘두르세요!'], 'cal.right.prep': ['先把手把移到左邊準備', '先把手柄移到左边准备', 'Move it to the left to get ready', '左側に構えてください', '왼쪽으로 옮겨 준비하세요'],
    'cal.up': ['由下往上揮！', '由下往上挥！', 'Swing up!', '下から上に振って！', '아래에서 위로 휘두르세요!'], 'cal.up.prep': ['先把手把放低準備', '先把手柄放低准备', 'Lower it to get ready', '低く構えてください', '아래로 내려 준비하세요'],
    'cal.down': ['由上往下揮！', '由上往下挥！', 'Swing down!', '上から下に振って！', '위에서 아래로 휘두르세요!'], 'cal.down.prep': ['先把手把舉高準備', '先把手柄举高准备', 'Raise it to get ready', '高く構えてください', '위로 들어 준비하세요'],
    'cal.wheelC': ['改成雙手橫握，像方向盤一樣擺正', '改成双手横握，像方向盘一样摆正', 'Hold it sideways with both hands, level like a steering wheel', '両手で横に持ち、ハンドルのようにまっすぐにしてください', '양손으로 가로로 잡고 운전대처럼 수평을 맞추세요'],
    'cal.wheelL': ['像開車一樣往左轉，轉到你覺得打滿', '像开车一样往左转，转到你觉得打满', 'Steer left as far as feels like full lock', '運転するように左へいっぱいまで回してください', '운전하듯 왼쪽으로 끝까지 돌리세요'], 'cal.wheelR': ['往右轉，轉到你覺得打滿', '往右转，转到你觉得打满', 'Steer right as far as feels like full lock', '右へいっぱいまで回してください', '오른쪽으로 끝까지 돌리세요'],
    'cal.try': ['試試看：轉方向盤，再揮幾下', '试试看：转方向盘，再挥几下', 'Try it: steer, then swing a few times', '試してみましょう：ハンドルを回して、何回か振ってください', '해 보세요: 운전대를 돌리고 몇 번 휘두르세요'],
    'cal.wheelC.up': ['一樣直握，手腕擺正、不要歪', '一样竖握，手腕摆正、不要歪', 'Keep it upright with your wrist straight', '縦に持ったまま、手首をまっすぐにしてください', '세로로 잡은 채 손목을 곧게 펴세요'],
    'cal.wheelL.up': ['直握，像轉門把一樣往左轉，轉到你覺得打滿', '竖握，像转门把一样往左转，转到你觉得打满', 'Upright, twist left like a doorknob as far as feels full', '縦に持ち、ドアノブのように左へいっぱいまでひねってください', '세로로 잡고 문손잡이처럼 왼쪽으로 끝까지 비트세요'], 'cal.wheelR.up': ['往右轉，轉到你覺得打滿', '往右转，转到你觉得打满', 'Twist right as far as feels full', '右へいっぱいまでひねってください', '오른쪽으로 끝까지 비트세요'],
    'cal.try.up': ['試試看：左右轉手腕，再揮幾下', '试试看：左右转手腕，再挥几下', 'Try it: twist your wrist both ways, then swing a few times', '試してみましょう：手首を左右にひねり、何回か振ってください', '해 보세요: 손목을 좌우로 비틀고 몇 번 휘두르세요'],
    'cal.note.twice': ['兩下的方向差太多，再揮一次。揮完請停住', '两下的方向差太多，再挥一次。挥完请停住', 'The two swings went in different directions. Swing again and stop at the end.', '2 回の向きが違いすぎます。もう一度振り、振り終わったら止めてください', '두 번의 방향이 너무 달라요. 다시 휘두르고 끝에서 멈추세요'],
    'cal.note.four': ['四個方向分不太出來，從往左揮重來。揮完請停住，不要馬上收回', '四个方向分不太出来，从往左挥重来。挥完请停住，不要马上收回', 'The four directions look alike. Start again from the left swing, and hold still after each one.', '4 方向の区別がつきません。左からやり直し、振り終わったらすぐ戻さず止めてください', '네 방향이 잘 구분되지 않아요. 왼쪽부터 다시 하고, 휘두른 뒤 바로 되돌리지 말고 멈추세요'],
    'cal.note.aim': ['左右差太少，再指一次，角度大一點', '左右差太少，再指一次，角度大一点', 'Left and right are too close. Point again with a wider angle.', '左右の差が小さすぎます。もっと大きく向けてください', '좌우 차이가 너무 작아요. 더 크게 가리키세요'], 'cal.note.wheel': ['左右轉的角度太小，再轉一次', '左右转的角度太小，再转一次', 'The turn was too small. Turn again.', '回す角度が小さすぎます。もう一度回してください', '돌린 각도가 너무 작아요. 다시 돌리세요'],
    // 校正：腿
    'leg.still': ['綁在大腿前面或外側，面向螢幕站好不動', '绑在大腿前面或外侧，面向屏幕站好不动', 'Strap it to the front or outside of your thigh, face the screen and stand still', '太ももの前か外側に固定し、画面を向いて動かずに立ってください', '허벅지 앞이나 바깥쪽에 묶고 화면을 보고 가만히 서세요'],
    'leg.run': ['原地跑，腿抬起來', '原地跑，腿抬起来', 'Run in place and lift your legs', 'その場で脚を上げて走ってください', '다리를 들며 제자리에서 뛰세요'],
    'leg.jump': ['往上跳！', '往上跳！', 'Jump!', 'ジャンプ！', '점프!'], 'leg.jump.prep': ['停下來，站好', '停下来，站好', 'Stop and stand still', '止まって立ってください', '멈추고 바로 서세요'],
    'leg.left': ['往左跳一步！', '往左跳一步！', 'Hop to the left!', '左へ跳んで！', '왼쪽으로 뛰세요!'], 'leg.left.prep': ['回到中間站好（左邊留點空間）', '回到中间站好（左边留点空间）', 'Back to the middle (leave room on your left)', '中央に戻ってください（左を空けて）', '가운데로 돌아오세요 (왼쪽에 공간 확보)'],
    'leg.right': ['往右跳一步！', '往右跳一步！', 'Hop to the right!', '右へ跳んで！', '오른쪽으로 뛰세요!'], 'leg.right.prep': ['回到中間站好（右邊留點空間）', '回到中间站好（右边留点空间）', 'Back to the middle (leave room on your right)', '中央に戻ってください（右を空けて）', '가운데로 돌아오세요 (오른쪽에 공간 확보)'],
    'leg.squat': ['蹲下去，停一秒', '蹲下去，停一秒', 'Squat and hold for a second', 'しゃがんで 1 秒止まってください', '쪼그려 앉아 1초 멈추세요'], 'leg.squat.prep': ['回到中間站好', '回到中间站好', 'Back to the middle', '中央に戻ってください', '가운데로 돌아오세요'],
    'leg.try': ['試試看：跑、跳、左右跳、蹲', '试试看：跑、跳、左右跳、蹲', 'Try it: run, jump, hop both ways, squat', '試してみましょう：走る、跳ぶ、左右に跳ぶ、しゃがむ', '해 보세요: 뛰기, 점프, 좌우 뛰기, 쪼그려 앉기'],
    'leg.note.high': ['再跳高一點', '再跳高一点', 'Jump a little higher', 'もう少し高く跳んでください', '조금 더 높이 뛰세요'], 'leg.note.far': ['跳遠一點，或跳快一點', '跳远一点，或跳快一点', 'Hop farther or faster', 'もっと遠くか、もっと速く跳んでください', '더 멀리 또는 더 빠르게 뛰세요'], 'leg.note.sides': ['左右分不太出來，兩邊再各跳兩次', '左右分不太出来，两边再各跳两次', 'Left and right look alike. Hop twice more on each side.', '左右の区別がつきません。両側にあと 2 回ずつ跳んでください', '좌우가 잘 구분되지 않아요. 양쪽으로 두 번씩 더 뛰세요'],

    // 細部設定
    'group.sense': ['靈敏度', '灵敏度', 'Sensitivity', '感度', '감도'], 'group.aim': ['準心', '准星', 'Aiming', '照準', '조준'], 'group.steer': ['方向盤', '方向盘', 'Steering', 'ハンドル', '핸들'], 'group.pad': ['手把', '手柄', 'Controller', 'コントローラー', '컨트롤러'], 'group.enable': ['要偵測的動作', '要侦测的动作', 'Motions to detect', '検出する動き', '감지할 동작'],
    'set.swing': ['揮', '挥', 'Swing', '振る', '휘두르기'], 'set.throw': ['拋、丟', '抛、丢', 'Throw', '投げる', '던지기'], 'set.hit': ['往下敲', '往下敲', 'Hit', 'たたく', '내려치기'], 'set.punch': ['出拳', '出拳', 'Punch', 'パンチ', '펀치'], 'set.step': ['手拿著跑', '手持跑步', 'Running (in hand)', '走る（手持ち）', '달리기 (손)'], 'set.lean': ['左右傾斜閃躲', '左右倾斜闪躲', 'Leaning to dodge', '傾けて避ける', '기울여 피하기'],
    'set.run': ['跑（抬腿）', '跑（抬腿）', 'Running (leg lift)', '走る（脚上げ）', '달리기 (다리 들기)'], 'set.jump': ['往上跳', '往上跳', 'Jump', 'ジャンプ', '점프'], 'set.hop': ['左右跳', '左右跳', 'Side hop', '左右ジャンプ', '좌우 뛰기'], 'set.squat': ['蹲', '蹲', 'Squat', 'しゃがむ', '쪼그려 앉기'], 'set.kick': ['踢', '踢', 'Kick', 'キック', '발차기'], 'set.pedal': ['踩踏', '踩踏', 'Pedaling', 'ペダル', '페달'],
    'set.gesture': ['自錄動作的寬鬆程度', '自录动作的宽松程度', 'Recorded motion tolerance', '記録した動きの許容度', '녹화 동작 허용 범위'], 'set.power': ['力道（越大越省力）', '力道（越大越省力）', 'Power (higher needs less effort)', 'パワー（大きいほど軽い力で）', '힘 (클수록 적은 힘으로)'], 'set.gap': ['同一動作最短間隔', '同一动作最短间隔', 'Minimum time between repeats', '同じ動きの最短間隔', '같은 동작 최소 간격'],
    'set.aim': ['準心速度', '准星速度', 'Aim speed', '照準の速さ', '조준 속도'], 'set.smooth': ['準心平滑（越大越穩、越慢）', '准星平滑（越大越稳、越慢）', 'Aim smoothing (steadier but slower)', '照準のなめらかさ（大きいほど安定・遅い）', '조준 부드러움 (클수록 안정적이고 느림)'], 'set.invertX': ['準心左右相反', '准星左右相反', 'Invert aim left/right', '照準の左右を反転', '조준 좌우 반전'], 'set.invertY': ['準心上下相反', '准星上下相反', 'Invert aim up/down', '照準の上下を反転', '조준 상하 반전'],
    'set.steer': ['轉向靈敏度', '转向灵敏度', 'Steering sensitivity', 'ハンドルの感度', '핸들 감도'], 'set.steerDead': ['中間不動的範圍', '中间不动的范围', 'Center dead zone', '中央の遊び', '중앙 무반응 범위'], 'set.steerCurve': ['曲線（越大中間越細）', '曲线（越大中间越细）', 'Curve (higher is finer near center)', 'カーブ（大きいほど中央が細かい）', '곡선 (클수록 중앙이 섬세함)'], 'set.invertSteer': ['左右相反', '左右相反', 'Invert steering', '左右を反転', '좌우 반전'],
    'set.predict': ['畫面提前量（越大越跟手，太大會晃）', '画面提前量（越大越跟手，太大会晃）', 'Prediction (more responsive, too high overshoots)', '先読み（大きいほど追従、大きすぎると行き過ぎる）', '예측 (클수록 반응이 빠르고, 너무 크면 지나침)'],
    'set.rumble': ['震動強度', '震动强度', 'Rumble strength', '振動の強さ', '진동 세기'], 'set.stickDead': ['搖桿中間不動的範圍', '摇杆中间不动的范围', 'Stick dead zone', 'スティックの遊び', '스틱 무반응 범위'],
    'set.on.swing': ['揮', '挥', 'Swing', '振る', '휘두르기'], 'set.on.throw': ['拋、丟', '抛、丢', 'Throw', '投げる', '던지기'], 'set.on.hit': ['往下敲', '往下敲', 'Hit', 'たたく', '내려치기'], 'set.on.punch': ['出拳', '出拳', 'Punch', 'パンチ', '펀치'], 'set.on.step': ['跑步', '跑步', 'Running', '走る', '달리기'], 'set.on.jump': ['往上跳', '往上跳', 'Jump', 'ジャンプ', '점프'], 'set.on.hop': ['左右跳', '左右跳', 'Side hop', '左右ジャンプ', '좌우 뛰기'], 'set.on.squat': ['蹲', '蹲', 'Squat', 'しゃがむ', '쪼그려 앉기'], 'set.on.kick': ['踢', '踢', 'Kick', 'キック', '발차기'], 'set.on.pedal': ['踩踏', '踩踏', 'Pedaling', 'ペダル', '페달'], 'set.on.gesture': ['自錄動作', '自录动作', 'Recorded motions', '記録した動き', '녹화 동작'], 'set.on.pose': ['自錄姿勢', '自录姿势', 'Recorded poses', '記録したポーズ', '녹화 자세'],
    'group.power': ['力道', '力道', 'Power', 'パワー', '힘'],
    'set.steerL': ['左邊打滿的角度', '左边打满的角度', 'Full lock, left', '左いっぱいの角度', '왼쪽 최대 각도'],
    'set.steerR': ['右邊打滿的角度', '右边打满的角度', 'Full lock, right', '右いっぱいの角度', '오른쪽 최대 각도'],
    'set.steerSmooth': ['平滑（越大越穩、越慢）', '平滑（越大越稳、越慢）', 'Smoothing (steadier but slower)', 'なめらかさ（大きいほど安定・遅い）', '부드러움 (클수록 안정적이고 느림)'],
    'set.steerMax': ['最大輸出', '最大输出', 'Maximum output', '最大出力', '최대 출력'],
    'set.powerMin': ['多快算 0%', '多快算 0%', 'Speed that counts as 0%', '0% とみなす速さ', '0%로 볼 속도'],
    'set.powerMax': ['多快算 100%', '多快算 100%', 'Speed that counts as 100%', '100% とみなす速さ', '100%로 볼 속도'],
    'set.powerCurve': ['曲線（越大輕揮越細）', '曲线（越大轻挥越细）', 'Curve (higher is finer for light swings)', 'カーブ（大きいほど弱い振りが細かい）', '곡선 (클수록 약한 동작이 섬세함)'],
    'tune.hint': ['拿著手把就能調：↑↓（X／B）選項目，←→（Y／A）加減，按住會變快；按下搖桿歸中。', '拿着手柄就能调：↑↓（X／B）选项目，←→（Y／A）加减，按住会变快；按下摇杆归中。', 'Adjust from the controller: up/down (X/B) picks a row, left/right (Y/A) changes it, hold to go faster, press the stick to recenter.', 'コントローラーで調整できます：↑↓（X／B）で項目、←→（Y／A）で増減、長押しで速く、スティック押し込みで中央に戻します。', '컨트롤러로 조절: ↑↓ (X/B) 항목 선택, ←→ (Y/A) 증감, 길게 누르면 빨라짐, 스틱을 누르면 중앙 맞춤.'],
    'tune.hint.steer': ['轉到你想要的極限，按 ZL／ZR，那個角度就是打滿。', '转到你想要的极限，按 ZL／ZR，那个角度就是打满。', 'Turn as far as you like and press ZL/ZR to make that angle full lock.', '好きなところまで回して ZL／ZR を押すと、その角度がいっぱいになります。', '원하는 만큼 돌리고 ZL/ZR을 누르면 그 각도가 최대가 됩니다.'],
    'tune.hint.power': ['用你的全力揮一下，按 ZL／ZR，那一下就是 100%。', '用你的全力挥一下，按 ZL／ZR，那一下就是 100%。', 'Swing as hard as you want, then press ZL/ZR to make it 100%.', '思いきり振ってから ZL／ZR を押すと、その振りが 100% になります。', '힘껏 휘두른 뒤 ZL/ZR을 누르면 그 세기가 100%가 됩니다.'],
    'tune.fine': ['細膩', '细腻', 'Fine', 'きめ細かい', '섬세함'],
    'tune.normal': ['標準', '标准', 'Standard', '標準', '표준'],
    'tune.quick': ['靈敏', '灵敏', 'Quick', '敏感', '민감'],
    'tune.undo': ['復原上一步', '撤销上一步', 'Undo', '元に戻す', '실행 취소'],
    'tune.nowL': ['現在＝左邊打滿', '现在＝左边打满', 'This = full left', '今の角度＝左いっぱい', '지금 = 왼쪽 최대'],
    'tune.nowR': ['現在＝右邊打滿', '现在＝右边打满', 'This = full right', '今の角度＝右いっぱい', '지금 = 오른쪽 최대'],
    'tune.now0': ['剛才那下＝0%', '刚才那下＝0%', 'Last swing = 0%', 'さっきの振り＝0%', '방금 동작 = 0%'],
    'tune.now100': ['剛才那下＝100%', '刚才那下＝100%', 'Last swing = 100%', 'さっきの振り＝100%', '방금 동작 = 100%'],
    'tune.test.steer': ['測驗：追線 15 秒', '测验：追线 15 秒', 'Test: follow the line, 15 s', 'テスト：線を 15 秒追う', '테스트: 선 따라가기 15초'],
    'tune.test.aim': ['測驗：追 10 個點', '测验：追 10 个点', 'Test: hit 10 targets', 'テスト：10 個の点を追う', '테스트: 표적 10개'],
    'tune.test.power': ['測驗：控制力道 6 下', '测验：控制力道 6 下', 'Test: control 6 swings', 'テスト：6 回の力加減', '테스트: 힘 조절 6회'],
    'tune.stop': ['停止測驗', '停止测验', 'Stop the test', 'テストを止める', '테스트 중지'],
    'tune.score.steer': ['平均偏差 {n}%', '平均偏差 {n}%', 'Average error {n}%', '平均のずれ {n}%', '평균 오차 {n}%'],
    'tune.score.aim': ['平均 {n} 秒一個', '平均 {n} 秒一个', '{n} s per target', '1 個あたり平均 {n} 秒', '표적당 평균 {n}초'],
    'tune.score.power': ['平均差 {n}%', '平均差 {n}%', 'Off by {n}% on average', '平均のずれ {n}%', '평균 오차 {n}%'],
    'tune.last': ['（上次 {n}，越小越好）', '（上次 {n}，越小越好）', '(last time {n}, lower is better)', '（前回 {n}、小さいほど良い）', '(지난번 {n}, 작을수록 좋음)'],
    'tune.low': ['（越小越好）', '（越小越好）', '(lower is better)', '（小さいほど良い）', '(작을수록 좋음)'],
    'tune.want': ['揮出 {n}%', '挥出 {n}%', 'Swing at {n}%', '{n}% で振る', '{n}%로 휘두르세요'],
    'tune.angle': ['轉 {a}° → 輸出 {o}%', '转 {a}° → 输出 {o}%', 'Turned {a}° → output {o}%', '角度 {a}° → 出力 {o}%', '각도 {a}° → 출력 {o}%'],
    'tune.swing': ['最快 {s}°/秒 → 力道 {p}%', '最快 {s}°/秒 → 力道 {p}%', 'Peak {s}°/s → power {p}%', '最高 {s}°/秒 → パワー {p}%', '최고 {s}°/초 → 힘 {p}%'],
    'tune.swingme': ['揮一下看看', '挥一下看看', 'Swing to try it', '振ってみてください', '휘둘러 보세요'],
    'tune.nopad': ['還沒連手把：可以先用滑鼠在圖上左右移動，試轉向的手感。', '还没连手柄：可以先用鼠标在图上左右移动，试转向的手感。', 'No controller yet: move the mouse over the picture to try the steering.', '未接続：図の上でマウスを左右に動かすと、ハンドルの感触を試せます。', '아직 연결 안 됨: 그림 위에서 마우스를 좌우로 움직여 핸들 느낌을 시험할 수 있습니다.'],
    'tune.done': ['完成', '完成', 'Done', '完了', '완료'],
    'ui.set': ['手感設定', '手感设置', 'Feel settings', '操作感の設定', '조작감 설정'],
    'ui.scope': ['套用到', '应用到', 'Apply to', '適用先', '적용 대상'], 'ui.scope.all': ['全部', '全部', 'Everything', 'すべて', '전체'], 'ui.reset': ['還原', '还原', 'Reset', '戻す', '되돌리기'], 'ui.resetAll': ['全部還原預設', '全部还原默认', 'Reset everything', 'すべて初期値に戻す', '모두 기본값으로'], 'ui.recenter': ['歸中', '归中', 'Recenter', '中央に戻す', '중앙 맞추기'],
    'ui.on': ['開', '开', 'On', 'オン', '켜짐'], 'ui.off': ['關', '关', 'Off', 'オフ', '꺼짐'], 'ui.back': ['回實驗室', '回实验室', 'Back to the lab', 'ラボに戻る', '실험실로'], 'ui.lang': ['語言', '语言', 'Language', '言語', '언어'],

    // 實驗室
    'ui.title': ['動作實驗室', '动作实验室', 'Motion Lab', 'モーションラボ', '동작 실험실'], 'ui.exit': ['離開', '离开', 'Exit', '終了', '나가기'], 'ui.profile': ['身分', '身份', 'Profile', 'プロフィール', '프로필'], 'ui.pick': ['選身分', '选身份', 'Choose a profile', 'プロフィールを選ぶ', '프로필 선택'], 'ui.name': ['名字', '名字', 'Name', '名前', '이름'], 'ui.new': ['新增', '新增', 'New', '追加', '추가'], 'ui.export': ['匯出', '导出', 'Export', '書き出す', '내보내기'], 'ui.import': ['匯入', '导入', 'Import', '読み込む', '가져오기'],
    'ui.imported': ['已匯入身分', '已导入身份', 'Profile imported', 'プロフィールを読み込みました', '프로필을 가져왔습니다'], 'ui.importFail': ['匯入失敗：{e}', '导入失败：{e}', 'Import failed: {e}', '読み込めませんでした：{e}', '가져오지 못했습니다: {e}'],
    'ui.openFail': ['{pad} 連不上：{e}。請關掉 Steam，或重新配對。', '{pad} 连不上：{e}。请关掉 Steam，或重新配对。', 'Could not open {pad}: {e}. Close Steam or pair it again.', '{pad} に接続できません：{e}。Steam を終了するか、ペアリングし直してください。', '{pad}에 연결할 수 없습니다: {e}. Steam을 끄거나 다시 페어링하세요.'], 'ui.connectFail': ['連接失敗：{e}', '连接失败：{e}', 'Connection failed: {e}', '接続できませんでした：{e}', '연결 실패: {e}'],
    'ui.s1': ['1. 手把', '1. 手柄', '1. Controllers', '1. コントローラー', '1. 컨트롤러'], 'ui.connect': ['連接手把', '连接手柄', 'Connect a controller', 'コントローラーを接続', '컨트롤러 연결'], 'ui.more': ['再連一支', '再连一只', 'Connect another', 'もう 1 本接続', '하나 더 연결'], 'ui.side': ['手部動作用哪隻手錄：', '手部动作用哪只手录：', 'Record hand motions with: ', '手の動きを記録する手：', '손동작을 녹화할 손: '], 'ui.which': ['哪個部位', '哪个部位', 'Body part', '部位', '부위'], 'ui.whose': ['第幾個人', '第几个人', 'Player', 'プレイヤー', '플레이어'], 'ui.nth': ['第 {n} 人', '第 {n} 人', 'Player {n}', '{n} 人目', '{n}번째 사람'], 'ui.battery': ['電量 {n}%', '电量 {n}%', 'Battery {n}%', '電池 {n}%', '배터리 {n}%'], 'ui.cal': ['校正', '校准', 'Calibrate', '調整する', '보정'], 'ui.recal': ['重新校正', '重新校准', 'Calibrate again', '調整し直す', '다시 보정'],
    'ui.live.hand': ['仰角 {p}°　側傾 {r}°　步頻 {c}', '仰角 {p}°　侧倾 {r}°　步频 {c}', 'Pitch {p}°  Roll {r}°  Steps {c}/min', '仰角 {p}°　傾き {r}°　歩数 {c}/分', '상하 {p}°  기울기 {r}°  걸음 {c}/분'], 'ui.live.leg': ['腿抬 {a}°　步頻 {c}', '腿抬 {a}°　步频 {c}', 'Leg {a}°  Steps {c}/min', '脚 {a}°　歩数 {c}/分', '다리 {a}°  걸음 {c}/분'], 'ui.dps': ['{n}°/秒', '{n}°/秒', '{n}°/s', '{n}°/秒', '{n}°/초'], 'ui.link': ['每秒 {r} 份　掉包 {l}%　最長間隔 {g} 毫秒', '每秒 {r} 份　丢包 {l}%　最长间隔 {g} 毫秒', '{r} reports/s  {l}% lost  longest gap {g} ms', '毎秒 {r} 件　欠落 {l}%　最長間隔 {g} ミリ秒', '초당 {r}개  손실 {l}%  최장 간격 {g}ms'],
    'ui.s2': ['2. 要測哪些動作（✔＝這個身分已經錄過）', '2. 要测哪些动作（✔＝这个身份已经录过）', '2. Motions to test (✔ = already recorded in this profile)', '2. 試す動き（✔＝このプロフィールで記録済み）', '2. 시험할 동작 (✔ = 이 프로필에서 이미 녹화함)'], 'ui.custom': ['自訂', '自定义', 'Custom', 'カスタム', '사용자 지정'], 'ui.customName': ['自訂動作的名字', '自定义动作的名字', 'Name of your motion', '動きの名前', '동작 이름'], 'ui.part': ['用手還是腿', '用手还是腿', 'Hand or leg', '手か脚か', '손 또는 다리'], 'ui.hand': ['手', '手', 'Hand', '手', '손'], 'ui.leg': ['腿', '腿', 'Leg', '脚', '다리'], 'ui.add': ['加入', '加入', 'Add', '追加', '추가'], 'ui.dup': ['已經有這個名字了', '已经有这个名字了', 'That name is already used', 'その名前はもう使われています', '이미 있는 이름입니다'], 'ui.noname': ['先幫動作取個名字', '先给动作取个名字', 'Give the motion a name first', '先に動きの名前を付けてください', '먼저 동작 이름을 정하세요'], 'ui.own': ['照你自己的方式做', '照你自己的方式做', 'Do it your own way', '自分のやり方でどうぞ', '자신만의 방식으로 하세요'],
    'ui.s3': ['3. 開始', '3. 开始', '3. Start', '3. スタート', '3. 시작'], 'ui.start': ['錄 {a} 次＋驗收 {b} 次（{n} 個動作）', '录 {a} 次＋验收 {b} 次（{n} 个动作）', 'Record {a}× + test {b}× ({n} motions)', '記録 {a} 回＋確認 {b} 回（{n} 種類）', '녹화 {a}회 + 확인 {b}회 (동작 {n}개)'], 'ui.testOnly': ['只驗收錄過的', '只验收录过的', 'Only test recorded ones', '記録済みだけ確認', '녹화한 것만 확인'], 'ui.last': ['看上次報告', '看上次报告', 'Last report', '前回の結果', '지난 결과'], 'ui.safe': ['先套好腕帶，確認周圍沒有人。', '先套好腕带，确认周围没有人。', 'Put on the wrist strap and check that nobody is close.', 'ストラップを付け、周りに人がいないか確認してください。', '손목 스트랩을 끼우고 주변에 사람이 없는지 확인하세요.'],
    'ui.skip': ['跳過這個', '跳过这个', 'Skip this', 'これを飛ばす', '건너뛰기'], 'ui.end': ['結束', '结束', 'Finish', '終わる', '끝내기'], 'ui.hold': ['擺好，停住！', '摆好，停住！', 'Pose and hold!', '構えて、止まって！', '자세를 잡고 멈추세요!'], 'ui.beat': ['開始，跟著嗶聲！', '开始，跟着哔声！', 'Go, follow the beeps!', 'スタート、音に合わせて！', '시작, 신호음에 맞추세요!'], 'ui.do': ['做！', '做！', 'Go!', 'どうぞ！', '하세요!'], 'ui.restNow': ['回到起點，停穩…', '回到起点，停稳…', 'Back to the start and hold still…', '最初の位置に戻って止まってください…', '처음 자세로 돌아가 멈추세요…'], 'ui.ok': ['好了', '好了', 'Done', 'OK', '됐어요'],
    'ui.recN': ['錄動作 {i}／{n}', '录动作 {i}／{n}', 'Recording {i}/{n}', '記録 {i}／{n}', '녹화 {i}/{n}'], 'ui.testN': ['驗收 {i}／{n}　看到什麼就做什麼', '验收 {i}／{n}　看到什么就做什么', 'Test {i}/{n}: do what you see', '確認 {i}／{n}　出たとおりに動いてください', '확인 {i}/{n}  보이는 동작을 하세요'], 'ui.right': ['✔ 認對了', '✔ 认对了', '✔ Recognized', '✔ 正解', '✔ 맞았어요'], 'ui.wrong': ['✖ 認成「{x}」', '✖ 认成「{x}」', '✖ Read as “{x}”', '✖「{x}」と判定', '✖ "{x}"(으)로 인식'], 'ui.missed': ['✖ 沒認出來', '✖ 没认出来', '✖ Not recognized', '✖ 認識できませんでした', '✖ 인식하지 못함'],
    'ui.report': ['報告：{n}', '报告：{n}', 'Report: {n}', '結果：{n}', '결과: {n}'], 'ui.exportReport': ['匯出報告', '导出报告', 'Export report', '結果を書き出す', '결과 내보내기'], 'ui.reportInfo': ['錄的動作已經存進這個身分。覺得不準就匯出報告，裡面有每一次的感測資料，可以拿來調整判定。', '录的动作已经存进这个身份。觉得不准就导出报告，里面有每一次的传感数据，可以拿来调整判定。', 'Your motions are saved in this profile. If detection feels off, export the report: it holds the sensor data of every try and can be used for tuning.', '記録した動きはこのプロフィールに保存されました。正確でないと感じたら結果を書き出してください。毎回のセンサーデータが入っていて、判定の調整に使えます。', '녹화한 동작은 이 프로필에 저장되었습니다. 정확하지 않으면 결과를 내보내세요. 매번의 센서 데이터가 들어 있어 판정을 조정하는 데 쓸 수 있습니다.'],
    'col.name': ['動作', '动作', 'Motion', '動き', '동작'], 'col.hit': ['自錄命中', '自录命中', 'Recorded', '記録の正解', '녹화 적중'], 'col.wrong': ['認錯成', '认错成', 'Mistaken for', '間違えた先', '잘못 인식'], 'col.builtin': ['內建判定', '内置判定', 'Built-in', '内蔵の判定', '내장 판정'], 'col.angle': ['轉動角度', '转动角度', 'Rotation', '回転角度', '회전 각도'], 'col.speed': ['最快', '最快', 'Top speed', '最高速度', '최고 속도'], 'col.acc': ['力度', '力度', 'Force', '強さ', '세기'], 'col.sat': ['破表', '超量程', 'Off the scale', '測定限界', '측정 한계'], 'col.advice': ['建議', '建议', 'Advice', 'アドバイス', '조언'],
    'adv.beat': ['準', '准', 'On the beat', '正確', '정확함'], 'adv.off': ['偏差較大，擺動再明顯一點', '偏差较大，摆动再明显一点', 'Off the beat. Move more clearly.', 'ずれています。もっとはっきり動いてください', '차이가 커요. 더 크게 움직이세요'], 'adv.none': ['沒偵測到', '没侦测到', 'Nothing detected', '検出できませんでした', '감지되지 않음'], 'adv.untested': ['還沒驗收', '还没验收', 'Not tested yet', '未確認', '아직 확인 안 함'], 'adv.good': ['可以放心用', '可以放心用', 'Ready to use', '安心して使えます', '안심하고 쓸 수 있어요'], 'adv.fair': ['能用，建議多錄幾次', '能用，建议多录几次', 'Usable. Record a few more.', '使えます。もう数回の記録がおすすめ', '쓸 수 있어요. 몇 번 더 녹화하세요'], 'adv.vary': ['每次做得差太多，重錄時動作一致一點', '每次做得差太多，重录时动作一致一点', 'Your tries vary too much. Record again more consistently.', '毎回の動きが違いすぎます。そろえて記録し直してください', '매번 너무 달라요. 더 일정하게 다시 녹화하세요'], 'adv.alike': ['跟別的動作太像，換個做法或別同時用', '跟别的动作太像，换个做法或别同时用', 'Too close to another motion. Change it or do not use both.', '別の動きに似すぎています。やり方を変えるか、同時に使わないでください', '다른 동작과 너무 비슷해요. 방식을 바꾸거나 함께 쓰지 마세요'],
    'ui.calStep': ['校正{b}　第 {n} 步', '校准{b}　第 {n} 步', 'Calibrating: {b}, step {n}', '{b}の調整　ステップ {n}', '{b} 보정  {n}단계'], 'ui.calRest': ['不急，移好後停穩', '不急，移好后停稳', 'Take your time, then hold still', 'あわてず移動して、止まってください', '천천히 옮긴 뒤 멈추세요'], 'ui.calPress': ['擺好後按 {k}', '摆好后按 {k}', 'Then press {k}', '構えたら {k} を押してください', '자세를 잡고 {k}를 누르세요'], 'ui.calSwing': ['大力揮，揮完停住', '大力挥，挥完停住', 'Swing hard, then stop', '大きく振って、止めてください', '크게 휘두르고 멈추세요'], 'ui.calAuto': ['照著做，會自動繼續', '照着做，会自动继续', 'Follow along, it continues by itself', 'そのとおりにすると自動で進みます', '따라 하면 자동으로 넘어갑니다'], 'ui.next': ['下一步', '下一步', 'Next', '次へ', '다음'], 'ui.cancel': ['取消', '取消', 'Cancel', 'キャンセル', '취소'], 'ui.calDone': ['校正完成，已經記住了', '校准完成，已经记住了', 'Calibrated and saved', '調整が終わり、保存しました', '보정을 마치고 저장했습니다'],
    'key.leg': ['手上那支的 ZL／ZR', '手上那只的 ZL／ZR', 'ZL/ZR on the one in your hand', '手に持っているほうの ZL／ZR', '손에 든 컨트롤러의 ZL/ZR'], 'key.L': ['→ 或 ZL', '→ 或 ZL', '→ or ZL', '→ か ZL', '→ 또는 ZL'], 'key.R': ['A 或 ZR', 'A 或 ZR', 'A or ZR', 'A か ZR', 'A 또는 ZR'],
    'say.swing:left': ['揮左', '挥左', 'Swing left', '左に振った', '왼쪽 휘두르기'], 'say.swing:right': ['揮右', '挥右', 'Swing right', '右に振った', '오른쪽 휘두르기'], 'say.swing:up': ['揮上', '挥上', 'Swing up', '上に振った', '위로 휘두르기'], 'say.swing:down': ['揮下', '挥下', 'Swing down', '下に振った', '아래로 휘두르기'], 'say.hit': ['敲', '敲', 'Hit', 'たたいた', '치기'], 'say.throw': ['拋', '抛', 'Throw', '投げた', '던지기'], 'say.punch': ['出拳', '出拳', 'Punch', 'パンチ', '펀치'], 'say.kick:front': ['前踢', '前踢', 'Front kick', '前蹴り', '앞차기'], 'say.kick:side': ['側踢', '侧踢', 'Side kick', '横蹴り', '옆차기'], 'say.jump': ['跳', '跳', 'Jump', 'ジャンプ', '점프'], 'say.hop:1': ['右跳', '右跳', 'Hop right', '右に跳んだ', '오른쪽 뛰기'], 'say.hop:-1': ['左跳', '左跳', 'Hop left', '左に跳んだ', '왼쪽 뛰기'], 'say.squat': ['蹲', '蹲', 'Squat', 'しゃがんだ', '쪼그려 앉기'], 'say.pedal': ['踩', '踩', 'Pedal', 'ペダル', '페달'],
    'cat.swing': ['揮擊', '挥击', 'Swings', '振る', '휘두르기'], 'cat.box': ['拳擊', '拳击', 'Boxing', 'ボクシング', '복싱'], 'cat.pose': ['姿勢', '姿势', 'Poses', 'ポーズ', '자세'], 'cat.ball': ['球類與弓箭', '球类与弓箭', 'Ball sports and archery', '球技と弓', '구기와 활'], 'cat.leg': ['腿（要綁腿）', '腿（要绑腿）', 'Legs (strap needed)', '脚（固定が必要）', '다리 (고정 필요)'], 'cat.beat': ['節奏（跟著嗶聲）', '节奏（跟着哔声）', 'Rhythm (follow the beeps)', 'リズム（音に合わせて）', '리듬 (신호음에 맞춰)'],
    'act.swingLeft': ['往左揮', '往左挥', 'Swing left', '左に振る', '왼쪽으로 휘두르기'], 'tip.swingLeft': ['手先移到右邊，再往左揮', '手先移到右边，再往左挥', 'Start on the right, then swing left', '右に構えてから左に振る', '오른쪽에서 왼쪽으로 휘두르세요'], 'act.swingRight': ['往右揮', '往右挥', 'Swing right', '右に振る', '오른쪽으로 휘두르기'], 'tip.swingRight': ['手先移到左邊，再往右揮', '手先移到左边，再往右挥', 'Start on the left, then swing right', '左に構えてから右に振る', '왼쪽에서 오른쪽으로 휘두르세요'], 'act.chop': ['往下劈', '往下劈', 'Chop down', '振り下ろす', '내려 베기'], 'tip.chop': ['舉高，再往下劈', '举高，再往下劈', 'Raise it, then chop down', '高く上げてから振り下ろす', '높이 들었다가 내려치세요'], 'act.rise': ['往上撩', '往上撩', 'Swing up', '振り上げる', '올려 베기'], 'tip.rise': ['放低，再往上揮', '放低，再往上挥', 'Lower it, then swing up', '低く構えてから振り上げる', '낮췄다가 위로 휘두르세요'],
    'act.jab': ['直拳', '直拳', 'Straight punch', 'ストレート', '스트레이트'], 'tip.jab': ['往前打直再收回來', '往前打直再收回来', 'Punch straight out and pull back', 'まっすぐ打って戻す', '앞으로 뻗었다가 거두세요'], 'act.hook': ['勾拳', '勾拳', 'Hook', 'フック', '훅'], 'tip.hook': ['手肘彎著，從旁邊往中間打', '手肘弯着，从旁边往中间打', 'Elbow bent, punch in from the side', 'ひじを曲げて横から中央へ打つ', '팔꿈치를 굽히고 옆에서 가운데로 치세요'], 'act.uppercut': ['上勾拳', '上勾拳', 'Uppercut', 'アッパー', '어퍼컷'], 'tip.uppercut': ['由下往上打', '由下往上打', 'Punch upward from below', '下から上へ打つ', '아래에서 위로 치세요'],
    'act.flat': ['平舉', '平举', 'Arm level', '水平に伸ばす', '수평으로 들기'], 'tip.flat': ['手臂往前或往旁邊平舉，停住', '手臂往前或往旁边平举，停住', 'Hold your arm level to the front or side', '腕を前か横に水平に伸ばして止める', '팔을 앞이나 옆으로 수평으로 들고 멈추세요'], 'act.high': ['舉高', '举高', 'Arm up', '高く上げる', '위로 들기'], 'tip.high': ['手臂往上舉直，停住', '手臂往上举直，停住', 'Raise your arm straight up and hold', '腕をまっすぐ上げて止める', '팔을 곧게 들고 멈추세요'], 'act.low': ['垂下', '垂下', 'Arm down', '下ろす', '내리기'], 'tip.low': ['手自然垂下，停住', '手自然垂下，停住', 'Let your arm hang and hold', '腕を自然に下ろして止める', '팔을 자연스럽게 내리고 멈추세요'], 'act.lift': ['上托', '上托', 'Lift', '持ち上げる', '받쳐 올리기'], 'tip.lift': ['手心朝上，從腰部往上托', '手心朝上，从腰部往上托', 'Palm up, lift from your waist', '手のひらを上に、腰から持ち上げる', '손바닥을 위로 하고 허리에서 올리세요'],
    'act.bowl': ['保齡球', '保龄球', 'Bowling', 'ボウリング', '볼링'], 'tip.bowl': ['往後擺，再往前丟出去', '往后摆，再往前丢出去', 'Swing back, then roll it forward', '後ろに引いてから前に投げる', '뒤로 뺐다가 앞으로 굴리세요'], 'act.forehand': ['正拍', '正拍', 'Forehand', 'フォアハンド', '포핸드'], 'tip.forehand': ['像打網球一樣正手揮', '像打网球一样正手挥', 'A forehand swing, like tennis', 'テニスのようにフォアで振る', '테니스처럼 포핸드로 휘두르세요'], 'act.backhand': ['反拍', '反拍', 'Backhand', 'バックハンド', '백핸드'], 'tip.backhand': ['反手揮', '反手挥', 'A backhand swing', 'バックで振る', '백핸드로 휘두르세요'], 'act.serve': ['發球', '发球', 'Serve', 'サーブ', '서브'], 'tip.serve': ['從頭上往前打下去', '从头上往前打下去', 'Hit forward and down from overhead', '頭の上から前へ打ち下ろす', '머리 위에서 앞으로 내려치세요'], 'act.shoot': ['投籃', '投篮', 'Basketball shot', 'シュート', '농구 슛'], 'tip.shoot': ['舉到額頭前往前上方推，手腕下壓', '举到额头前往前上方推，手腕下压', 'Push up and forward from your forehead and flick your wrist', '額の前から前上へ押し出し、手首を返す', '이마 앞에서 앞위로 밀고 손목을 꺾으세요'], 'act.draw': ['拉弓', '拉弓', 'Draw a bow', '弓を引く', '활 당기기'], 'tip.draw': ['從前面往後拉到臉旁邊', '从前面往后拉到脸旁边', 'Pull back from the front to your cheek', '前から顔の横まで引く', '앞에서 얼굴 옆까지 당기세요'],
    'act.frontKick': ['前踢', '前踢', 'Front kick', '前蹴り', '앞차기'], 'tip.frontKick': ['往前踢，踢完馬上放下', '往前踢，踢完马上放下', 'Kick forward and put your foot down right away', '前に蹴って、すぐ下ろす', '앞으로 차고 바로 내리세요'], 'act.sideKick': ['側踢', '侧踢', 'Side kick', '横蹴り', '옆차기'], 'tip.sideKick': ['往外側踢，踢完馬上放下', '往外侧踢，踢完马上放下', 'Kick outward and put your foot down right away', '外側に蹴って、すぐ下ろす', '바깥쪽으로 차고 바로 내리세요'], 'act.jump': ['往上跳', '往上跳', 'Jump', 'ジャンプ', '점프'], 'tip.jump': ['原地往上跳', '原地往上跳', 'Jump straight up', 'その場で跳ぶ', '제자리에서 뛰세요'], 'act.hopLeft': ['往左跳', '往左跳', 'Hop left', '左に跳ぶ', '왼쪽으로 뛰기'], 'tip.hopLeft': ['往左跳一步，再慢慢走回來', '往左跳一步，再慢慢走回来', 'Hop left, then walk back slowly', '左に跳んで、ゆっくり歩いて戻る', '왼쪽으로 뛰고 천천히 돌아오세요'], 'act.hopRight': ['往右跳', '往右跳', 'Hop right', '右に跳ぶ', '오른쪽으로 뛰기'], 'tip.hopRight': ['往右跳一步，再慢慢走回來', '往右跳一步，再慢慢走回来', 'Hop right, then walk back slowly', '右に跳んで、ゆっくり歩いて戻る', '오른쪽으로 뛰고 천천히 돌아오세요'], 'act.squat': ['深蹲', '深蹲', 'Squat', 'スクワット', '스쿼트'], 'tip.squat': ['蹲下去停半秒，再站起來', '蹲下去停半秒，再站起来', 'Squat, hold half a second, stand up', 'しゃがんで 0.5 秒止まり、立つ', '앉아서 0.5초 멈췄다가 일어서세요'],
    'act.jog': ['原地跑', '原地跑', 'Run in place', 'その場で走る', '제자리 달리기'], 'tip.jog': ['每一聲踩一步，跑 8 秒', '每一声踩一步，跑 8 秒', 'One step per beep for 8 seconds', '1 音に 1 歩、8 秒間走る', '신호음마다 한 걸음, 8초 동안'], 'act.pedal': ['踩踏', '踩踏', 'Pedal', 'ペダルをこぐ', '페달 밟기'], 'tip.pedal': ['每一聲踩一圈，踩 8 秒。坐著或騎健身車都行', '每一声踩一圈，踩 8 秒。坐着或骑健身车都行', 'One turn per beep for 8 seconds, seated or on an exercise bike', '1 音に 1 回転、8 秒間。座ったままでもエアロバイクでも OK', '신호음마다 한 바퀴, 8초 동안. 앉아서도 실내 자전거로도 됩니다'],
  };
  const tables = Object.fromEntries(CODES.map((c, i) => [c, Object.fromEntries(Object.entries(ROWS).map(([k, r]) => [k, r[i]]))]));
  const has = (c) => Object.prototype.hasOwnProperty.call(tables, c);
  // 依序找最接近的語言；都沒有就用 fallback
  function match(list, fallback = 'en') {
    for (const raw of list) { const c = String(raw || ''), l = c.toLowerCase(), hit = Object.keys(tables).find((k) => k.toLowerCase() === l); if (hit) return hit;
      if (l.startsWith('zh')) return /hant|tw|hk|mo/.test(l) ? 'zh-TW' : 'zh-CN'; const near = Object.keys(tables).find((k) => k.toLowerCase().split('-')[0] === l.split('-')[0]); if (l && near) return near; }
    return fallback;
  }
  const own = (c, key) => (has(c) && Object.prototype.hasOwnProperty.call(tables[c], key) ? tables[c][key] : undefined);
  function text(code, key, vars) { const s = own(code, key) ?? own('en', key) ?? key; return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)) : s; }
  const translator = (code = 'en') => (key, vars) => text(code, key, vars);
  // 加新語言，或改掉現有的句子。沒寫到的鍵用英文
  function add(code, table, name) { tables[code] = { ...(has(code) ? tables[code] : {}), ...table }; locales[code] = name || locales[code] || code; }
  const api = { text, translator, match, has, add, locales, tables };
  if (typeof module !== 'undefined') module.exports = api; else root.I18nLib = api;
})(typeof window !== 'undefined' ? window : globalThis);
// ── motion.js ──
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
// ── leg.js ──
// 綁在大腿上的手把：跑、跳、左右跳、蹲。綁的角度不限，左右方向靠校正學
(function (root) {
  'use strict';
  const { vec } = typeof require !== 'undefined' ? require('./motion.js') : root.MotionLib;
  const { translator } = typeof require !== 'undefined' ? require('./i18n.js') : root.I18nLib;
  const { dot, add, norm, len } = vec, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), DEG = 180 / Math.PI;
  const TUNING = {
    lift: 12,          // 跑：大腿抬起幾度算一次
    air: 0.16,         // 跳：離地多久（秒）
    side: 0.7,         // 左右跳：側向速度（公尺／秒）
    squat: 45,         // 蹲：大腿彎下幾度
    kickSpeed: 330, kickAngle: 40, // 踢：大腿甩起來的角速度、至少抬幾度
    pedal: 14,         // 踩踏：大腿上下幾度算一圈
    S: [0, 0, -1],     // 玩家右邊在手把座標的方向（預設：按鍵面朝左）
  };
  // 使用者的細部設定，倍率越大越靈敏
  function tune(T, m) { const k = (n) => m[n] || 1; return { ...T, lift: T.lift / k('run'), air: Math.max(0.06, T.air / k('jump')), side: T.side / k('hop'), squat: clamp(T.squat / k('squat'), 25, 85), kickSpeed: T.kickSpeed / k('kick'), kickAngle: Math.max(15, T.kickAngle / k('kick')), pedal: T.pedal / k('pedal') }; }
  class Leg {
    constructor(onEvent) { this.onEvent = onEvent || (() => {}); this.T = TUNING; this.cal = null; this.mods = null; this.N = null; this.clock = 0; this.reset(); }
    reset() { this.low = 0; this.high = 0; this.rising = false; this.liftAt = -9; this.gaps = []; this.air = 0; this.ground = 1; this.vel = [0, 0, 0]; this.peak = 0; this.hopAt = -9; this.jumpAt = -9; this.jumped = false; this.bent = 0; this.squat = false; this.angle = 0; this.calm = 0; this.rate = 0; this.kick = null; this.kickAt = -9; this.turns = []; this.turnAt = -9; this.pLow = 90; this.pHigh = 0; this.pUp = false; }
    setCal(cal) { this.cal = cal; this._build(); if (cal && cal.N) this.N = cal.N; this.reset(); }
    tune(mods) { this.mods = mods; this._build(); }
    _build() { const T = this.cal ? { ...TUNING, ...this.cal } : TUNING; this.T = this.mods ? tune(T, this.mods) : T; }
    recenter(up) { if (up && (!this.N || this.calm > 0.4)) this.N = [...up]; } // 站穩時才更新站姿
    get cadence() { return this.clock - this.liftAt > 1 || !this.gaps.length ? 0 : 120 / (this.gaps.reduce((a, b) => a + b) / this.gaps.length); } // 這條腿抬一次＝兩步
    // 騎車模式：坐著踩，只看大腿上下，不判跑跳蹲踢
    set mode(m) { this._mode = m; this.reset(); } get mode() { return this._mode || 'stand'; }
    get rpm() { return this.clock - this.turnAt > 2 || !this.turns.length ? 0 : 60 / (this.turns.reduce((a, b) => a + b) / this.turns.length); }
    _pedal(a) {
      const T = this.T, now = this.clock;
      if (this.pUp) { this.pHigh = Math.max(this.pHigh, a); if (a < this.pHigh - T.pedal * 0.6) { this.pUp = false; this.pLow = a; } return; }
      this.pLow = Math.min(this.pLow, a); if (a < this.pLow + T.pedal) return;
      this.pUp = true; this.pHigh = a; const gap = now - this.turnAt; this.turnAt = now; if (gap > 2) this.turns = []; else if (gap > 0.3) { this.turns.push(gap); if (this.turns.length > 3) this.turns.shift(); } else return;
      this.onEvent({ type: 'pedal', rpm: this.rpm });
    }
    // 踢：很快甩起來、又馬上放下。跑步中的抬腿、蹲下（會停在底部）都不算
    _kick(a, up, dt) {
      const T = this.T, now = this.clock; let k = this.kick;
      if (!k) { if (this.rate > T.kickSpeed * 0.5 && !(this.gaps.length > 1 && this.gaps.reduce((p, q) => p + q) / this.gaps.length < 1) && !this.air && now - this.kickAt > 0.4) this.kick = { t: 0, from: Math.max(0, a - 10), top: a, peak: this.rate, up: [...up] }; return; }
      k.t += dt; k.peak = Math.max(k.peak, this.rate); if (a > k.top) { k.top = a; for (let i = 0; i < 3; i++) k.up[i] = up[i]; }
      if (k.t > 0.7 || this.air > 0.06) { this.kick = null; return; }
      if (a > k.top - 12) return; this.kick = null; if (k.peak < T.kickSpeed || k.top - k.from < T.kickAngle) return;
      const side = dot(add(k.up, this.N, -dot(k.up, this.N)), T.S), whole = Math.sin(k.top / DEG); this.kickAt = now; // 腿抬高時，大腿往哪邊倒就是往哪踢
      this.onEvent({ type: 'kick', dir: Math.abs(side) > whole * 0.7 ? 'side' : 'front', angle: k.top, speed: k.peak, power: clamp((k.peak - T.kickSpeed) / 700, 0, 1) });
    }
    sample(acc, up, dt = 0.005) {
      if (!up) return; const T = this.T, now = this.clock += dt, g = len(acc); if (!this.N) this.N = [...up];
      this.calm = Math.abs(g - 1) < 0.12 ? this.calm + dt : 0;
      this.angle = Math.acos(clamp(dot(up, this.N), -1, 1)) * DEG; const a = this.angle; this.rate += (((a - (this.was ?? a)) / dt) - this.rate) * 0.25; this.was = a;
      if (this.mode === 'pedal') { this._pedal(a); if (this.tap) this.tap(g, dt); return; }
      // 離地：幾乎感覺不到重力
      if (g < 0.45) { this.air += dt; this.ground = 0; } else { this.ground += dt; if (this.ground > 0.03) { this.air = 0; this.jumped = false; } }
      // 側向速度：蹬出去時累積；離地時保持，落地煞車剛好抵消
      const vert = dot(acc, up) - dot(up, up), keep = this.air ? 1 : 1 - dt / 0.35, vel = this.vel;
      for (let i = 0; i < 3; i++) vel[i] = vel[i] * keep + (acc[i] - up[i] - up[i] * vert) * 9.8 * dt;
      const s = dot(vel, T.S);
      if (Math.abs(s) > Math.abs(this.peak) || s * this.peak < 0) this.peak = s;
      if (Math.abs(this.peak) > T.side && now - this.hopAt > 0.6 && now - this.jumpAt > 0.5 && (Math.abs(s) < Math.abs(this.peak) * 0.9 || this.air > 0.04)) {
        this.hopAt = now; this.jumped = true; this.onEvent({ type: 'hop', dir: this.peak > 0 ? 1 : -1, v: Math.abs(this.peak) }); this.peak = 0;
      }
      if (this.air >= T.air && !this.jumped && now - this.hopAt > 0.6 && now - this.jumpAt > 0.4) { this.jumped = true; this.jumpAt = now; this.onEvent({ type: 'jump' }); }
      this._kick(a, up, dt);
      // 蹲：彎著停住，跑步抬腿很快就放下所以不算
      this.bent = a > T.squat ? this.bent + dt : 0;
      if (!this.squat && this.bent > 0.3) { this.squat = true; this.onEvent({ type: 'squat' }); } else if (this.squat && a < T.squat * 0.65) { this.squat = false; this.onEvent({ type: 'stand' }); }
      // 跑：大腿一抬一放
      if (this.rising) { this.high = Math.max(this.high, a); if (a < this.high - T.lift * 0.6) { this.rising = false; this.low = a; } }
      else { this.low = Math.min(this.low, a); if (a > this.low + T.lift && !this.squat && !this.air) {
        this.rising = true; this.high = a; const gap = now - this.liftAt; this.liftAt = now;
        if (gap > 1.4) this.gaps = []; else if (gap > 0.2) { this.gaps.push(gap); if (this.gaps.length > 3) this.gaps.shift(); }
        this.onEvent({ type: 'step', n: 2 }); } }
      if (this.tap) this.tap(g, dt);
    }
  }

  // ── 綁腿校正：站好 → 跑 → 跳 → 左跳 → 右跳 → 蹲 → 試用 ──
  const STEPS = [
    { id: 'still', icon: '🧍' },
    { id: 'run', icon: '🏃', need: 6 },
    { id: 'jump', icon: '⬆️', prep: 1, need: 2 },
    { id: 'left', icon: '⬅️', prep: 1, need: 2 },
    { id: 'right', icon: '➡️', prep: 1, need: 2 },
    { id: 'squat', icon: '⬇️', prep: 1, need: 1 },
    { id: 'try', icon: '✅' },
  ], REST = 2, CALM = 0.5;
  class LegCal {
    constructor(leg, t = translator('zh-TW')) { this.t = t; this.leg = leg; this.old = leg.cal; this.leg.setCal(null); this.i = 0; this.note = ''; this.d = { air: [], lifts: [], left: [], right: [], runVel: [], runAir: 0 }; this.total = STEPS.length; this.rest = REST; leg.tap = (g, dt) => this.tap(g, dt); this.enter(); }
    get step() { const s = STEPS[this.i], o = { ...s, title: this.t('leg.' + s.id) }; if (s.prep) o.prep = this.t(`leg.${s.id}.prep`); return o; } get need() { return STEPS[this.i].need || 0; }
    relax() { this.resting = true; this.restT = 0; this.act = null; }
    enter() { this.count = 0; this.stillT = 0; this.resting = false; this.act = null; this.bent = 0; this.lastHigh = 0; if (this.step.prep) this.relax(); }
    next() { this.i++; this.enter(); if (this.step.id === 'try') this.leg.setCal(this.result()); }
    back(id, note) { this.i = STEPS.findIndex((s) => s.id === id); this.note = note; if (this.d[id]) this.d[id] = []; if (id === 'left') this.d.right = []; if (id === 'jump') this.d.air = []; this.enter(); }
    cancel() { this.leg.tap = null; this.leg.setCal(this.old); }
    stroke() {}
    done() { this.note = ''; if (++this.count >= this.need) this.next(); else this.relax(); }
    tap(g, dt) {
      const id = STEPS[this.i].id, L = this.leg, d = this.d; if (this.resting) { this.restT += dt; if (this.restT > REST && L.calm > CALM) this.resting = false; return; }
      if (id === 'still') { this.stillT = L.calm > 0 && L.angle < 6 ? this.stillT + dt : 0; if (!this.stillT) L.N = null; if (this.stillT > 1.2) this.next(); }
      else if (id === 'run') {
        d.runVel.push([...L.vel]); if (d.runVel.length > 4000) d.runVel.shift(); d.runAir = Math.max(d.runAir, L.air); if (L.rising) this.lastHigh = Math.max(this.lastHigh, L.angle); else if (this.lastHigh) { d.lifts.push(this.lastHigh); this.lastHigh = 0; if (++this.count >= this.need) this.next(); }
      } else if (id === 'squat') { this.bent = L.angle > 30 ? this.bent + dt : 0; if (this.bent) this.deep = Math.max(this.deep || 0, L.angle); if (this.bent > 0.6) { d.deep = this.deep; this.done(); } }
      else if (id !== 'try') { // 跳：從一動到站穩算一次
        if (!this.act) { if (L.calm > 0) return; this.act = { air: 0, v: [0, 0, 0], t: 0 }; }
        const a = this.act; a.t += dt; a.air = Math.max(a.air, L.air); if (len(L.vel) > len(a.v)) a.v = [...L.vel]; if (L.calm < 0.35) return; this.act = null;
        if (id === 'jump') { if (a.air < 0.1) { if (a.t > 0.6) this.note = this.t('leg.note.high'); return this.relax(); } d.air.push(a.air); return this.done(); }
        if (len(a.v) < 0.5) { if (a.t > 0.6) this.note = this.t('leg.note.far'); return this.relax(); }
        d[id].push(a.v); if (id === 'right' && this.count + 1 >= this.need) { const [l, r] = ['left', 'right'].map((k) => d[k].reduce((p, q) => add(p, q, 1), [0, 0, 0])); if (dot(norm(l), norm(r)) > -0.4) return this.back('left', this.t('leg.note.sides')); } this.done();
      }
    }
    update() {} // 感測資料一筆一筆從 tap 進來
    confirm() { if (this.step.id !== 'try') return null; this.leg.tap = null; return this.leg.cal; }
    result() {
      const d = this.d, sum = (k) => d[k].reduce((p, q) => add(p, q, 1), [0, 0, 0]), S = norm(add(sum('right'), sum('left'), -1)), hop = Math.min(...[...d.left, ...d.right].map((v) => Math.abs(dot(v, S)))), run = Math.max(0, ...d.runVel.map((v) => Math.abs(dot(v, S)))), lift = [...d.lifts].sort((a, b) => a - b)[d.lifts.length >> 1], jump = Math.min(...d.air);
      return { v: 1, S, N: [...this.leg.N], side: Math.min(Math.max(hop * 0.55, run * 1.25, 0.35), hop * 0.85), air: Math.min(Math.max(jump * 0.5, d.runAir * 1.25, 0.08), jump * 0.85), lift: clamp(lift * 0.4, 6, 20), squat: clamp(d.deep * 0.7, 30, 60) };
    }
  }
  const api = { Leg, LegCal, STEPS, TUNING };
  if (typeof module !== 'undefined') module.exports = api; else root.LegLib = api;
})(typeof window !== 'undefined' ? window : globalThis);
// ── joycon.js ──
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
// ── calibrate.js ──
// 校正流程：靜置 → 指向中左右 → 四方向各揮兩下 → 轉彎中左右（照選的握法）→ 試用確認
(function (root) {
  'use strict';
  const { TUNING, vec } = typeof require !== 'undefined' ? require('./motion.js') : root.MotionLib;
  const { translator } = typeof require !== 'undefined' ? require('./i18n.js') : root.I18nLib;
  const { dot, add, norm, len } = vec;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const STEPS = [
    { id: 'still', icon: '🎮' },
    { id: 'aimC', pose: 1, icon: '⏺️' },
    { id: 'aimL', pose: 1, icon: '⬅️' },
    { id: 'aimR', pose: 1, icon: '➡️' },
    { id: 'left', swing: 1, icon: '⬅️' },
    { id: 'right', swing: 1, icon: '➡️' },
    { id: 'up', swing: 1, icon: '⬆️' },
    { id: 'down', swing: 1, icon: '⬇️' },
    { id: 'wheelC', pose: 1, icon: '🚗' },
    { id: 'wheelL', pose: 1, icon: '↩️' },
    { id: 'wheelR', pose: 1, icon: '↪️' },
    { id: 'try', pose: 1, icon: '✅' },
  ];
  // 直握的人全程不用換握法，說明文字不同。文字都在 i18n.js
  const UP = {
    wheelC: { icon: '✊' },
    wheelL: {},
    wheelR: {},
    try: {},
  };
  const REST = 2, CALM = 0.5; // 每一下之前留給玩家移回來的時間（秒），之後要停穩這麼久才開始收
  const NEED = 2, QUIET = 0.6; // 每個方向揮幾下；停多久算揮完

  class Calibrator {
    constructor(motion, grip = 'up', t = translator('zh-TW')) { this.t = t; this.m = motion; this.grip = grip; this.old = motion.cal; motion.setCal(null); this.i = 0; this.note = ''; this.d = {}; this.enter(); }
    get step() { const s = STEPS[this.i], up = this.grip === 'up' && UP[s.id], o = { ...s, ...up, title: this.t(`cal.${s.id}${up ? '.up' : ''}`) }; if (s.swing) o.prep = this.t(`cal.${s.id}.prep`); return o; }
    relax() { this.resting = true; this.restT = this.calm = 0; this.best = null; }
    enter() { this.resting = false; if (this.step.swing) this.relax(); this.count = 0; this.best = null; this.quiet = 0; this.sum = [0, 0]; if (this.step.id === 'still') this.m.still = 0; }
    next() { this.i++; this.enter(); }
    back(id, note) { this.i = STEPS.findIndex((s) => s.id === id); this.note = note; this.enter(); }
    cancel() { this.m.setCal(this.old); }

    stroke(s) { // 往回拉和收手也會有動作，取最快的那一下
      if (!this.step.swing || this.resting || s.peak < 200) return;
      this.quiet = 0; if (!this.best || s.peak > this.best.peak) this.best = s;
    }
    update(dt) {
      if (this.step.id === 'still' && this.m.still > 200) { this.m.bias = [...this.m.mean]; this.note = ''; this.next(); return; }
      if (this.resting) { // 移回起點，這段時間怎麼動都不算
        this.restT += dt; this.calm = this.m.speed < 70 ? this.calm + dt : 0; if (this.restT >= REST && this.calm >= CALM) this.resting = false; return;
      }
      if (!this.best || (this.quiet += dt) < QUIET) return;
      const s = this.best, l = Math.hypot(s.x, s.y) || 1; this.best = null; this.quiet = 0; this.note = '';
      this.sum[0] += s.x / l; this.sum[1] += s.y / l; (this.d.peaks ||= []).push(s.peak);
      if (++this.count < NEED) return this.relax();
      const id = this.step.id, k = Math.hypot(...this.sum);
      if (k < NEED * 0.7) { this.d.peaks.splice(-NEED); this.back(id, this.t('cal.note.twice')); return; }
      this.d[id] = this.sum.map((v) => v / k);
      if (id === 'down') {
        const { left, right, up, down } = this.d, o = (a, b) => a[0] * b[0] + a[1] * b[1];
        if (o(left, right) > -0.3 || o(up, down) > -0.3 || [[left, up], [left, down], [right, up], [right, down]].some(([a, b]) => o(a, b) > 0.8)) {
          this.d.peaks = []; this.back('left', this.t('cal.note.four')); return;
        }
      }
      this.next();
    }
    // 按下確認鍵：記住目前姿勢。回傳校正結果代表完成
    confirm() {
      const d = this.d, m = this.m, id = this.step.id;
      if (!this.step.pose) return null;
      if (id === 'try') return m.cal;
      this.note = '';
      if (id === 'aimC') m.recenter();
      if (id === 'aimL') d.aimL = m.yawRaw;
      if (id === 'aimR') {
        d.aimR = m.yawRaw;
        if (d.aimL * d.aimR >= 0 || Math.min(Math.abs(d.aimL), Math.abs(d.aimR)) < 6) { this.back('aimC', this.t('cal.note.aim')); return null; }
      }
      if (id === 'wheelC') d.wheelC = [...m.up];
      if (id === 'wheelL') d.wheelL = [...m.up];
      if (id === 'wheelR') {
        const C = d.wheelC, free = this.grip === 'up', side = add(m.up, d.wheelL, -1); let L = add(side, C, -dot(side, C));
        if (free && Math.abs(norm(L)[1]) > 0.8 && len(L) > 0.1) L = [0, Math.sign(L[1]), 0]; // 轉的時候手有點抬高也不算進去
        const N = norm(L), raw = (u) => { const l = dot(u, N); return Math.atan2(l, free ? len(add(u, N, -l)) : dot(u, C)) * 180 / Math.PI; }, angle = (u) => raw(u) - raw(C);
        const l = len(L) > 0.1 ? -angle(d.wheelL) : 0, r = len(L) > 0.1 ? angle(m.up) : 0;
        if (l < 10 || r < 10) { this.back('wheelC', this.t('cal.note.wheel')); return null; }
        d.wheel = { playerLeft: N, steerL: clamp(l * 0.9, 12, 80), steerR: clamp(r * 0.9, 12, 80) };
        m.setCal(this.result()); m.recenter(N, free); m.neutral = { L: N, U: C, offset: raw(C) * Math.PI / 180, free };
      }
      this.next(); return null;
    }
    result() {
      const d = this.d, p = [...d.peaks].sort((a, b) => a - b), T = TUNING;
      const swingSpeed = clamp(p[0] * 0.6, 220, 600), k = swingSpeed / T.swingSpeed;
      const laneAngle = clamp(Math.min(Math.abs(d.aimL), Math.abs(d.aimR)) / 2, 5, 25);
      return {
        v: 1, ...d.wheel, dirs: { left: d.left, right: d.right, up: d.up, down: d.down },
        swingSpeed, throwSpeed: T.throwSpeed * k, hitSpeed: Math.max(T.strokeStart + 20, T.hitSpeed * k),
        powerMin: swingSpeed * 0.75, powerMax: clamp(p[p.length >> 1] * 1.4, swingSpeed * 1.8, 2200),
        laneAngle, laneClamp: laneAngle * 2.4, laneSign: d.aimR > 0 ? 1 : -1,
      };
    }
  }
  const api = { Calibrator, STEPS, NEED, REST };
  if (typeof module !== 'undefined') module.exports = api; else root.CalLib = api;
})(typeof window !== 'undefined' ? window : globalThis);
// ── gesture.js ──
// 自錄動作：把一次動作切成一段、轉成跟身體對齊的特徵，再跟錄過的範本比對（DTW）。姿勢（平舉、舉高）另外比角度。
(function (root) {
  'use strict';
  const { vec } = typeof require !== 'undefined' ? require('./motion.js') : root.MotionLib;
  const { translator } = typeof require !== 'undefined' ? require('./i18n.js') : root.I18nLib;
  const { dot, len, add, norm } = vec, DEG = 180 / Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const N = 24, C = 9, BAND = 5; // 每段縮成 24 格 × 9 個數：角速度（上、左、前）、加速度（上、左、前）、重力在手把上的方向
  const CUT = { start: 1, end: 0.5, calm: 0.15, min: 0.12, max: 2, pre: 24 }, MAX = 1024; // MAX：一段最多幾筆
  const r3 = (v) => Math.round(v * 1000) / 1000;

  // 一筆一筆餵感測值，切出「從一動到停」的片段
  class Cutter {
    constructor(onSegment) { this.onSegment = onSegment || (() => {}); this.pre = new Float64Array(CUT.pre * C); this.buf = new Float64Array(MAX * C); this.reset(); this.t = 0; }
    get rows() { return this.on; } // 正在記錄一段動作
    // up、fwd：手把座標裡的單位向量。傳進來的陣列都只讀不存
    sample(acc, gyro, up, fwd, dt = 0.005) {
      this.t += dt;
      let lx = up[1] * fwd[2] - up[2] * fwd[1], ly = up[2] * fwd[0] - up[0] * fwd[2], lz = up[0] * fwd[1] - up[1] * fwd[0], n = Math.sqrt(lx * lx + ly * ly + lz * lz) || 1; lx /= n; ly /= n; lz /= n; // 左
      let fx = ly * up[2] - lz * up[1], fy = lz * up[0] - lx * up[2], fz = lx * up[1] - ly * up[0]; n = Math.sqrt(fx * fx + fy * fy + fz * fz) || 1; fx /= n; fy /= n; fz /= n; // 前
      const x = acc[0] - up[0], y = acc[1] - up[1], z = acc[2] - up[2], g0 = gyro[0], g1 = gyro[1], g2 = gyro[2], speed = len(gyro), a = Math.sqrt(x * x + y * y + z * z);
      this.e += ((speed / 250 + a / 0.6) - this.e) * 0.2; this.calm = this.e < CUT.end ? this.calm + dt : 0; this.up = up;
      const b = this.on ? this.buf : this.pre, o = (this.on ? this.n : this.head) * C;
      b[o] = g0 * up[0] + g1 * up[1] + g2 * up[2]; b[o + 1] = g0 * lx + g1 * ly + g2 * lz; b[o + 2] = g0 * fx + g1 * fy + g2 * fz; b[o + 3] = x * up[0] + y * up[1] + z * up[2]; b[o + 4] = x * lx + y * ly + z * lz; b[o + 5] = x * fx + y * fy + z * fz; b[o + 6] = up[0]; b[o + 7] = up[1]; b[o + 8] = up[2];
      if (!this.on) {
        this.head = (this.head + 1) % CUT.pre; if (this.count < CUT.pre) this.count++; if (this.e <= CUT.start) return;
        for (let i = 0; i < this.count; i++) { const s = (this.head - this.count + i + CUT.pre) % CUT.pre * C; for (let c = 0; c < C; c++) this.buf[i * C + c] = this.pre[s + c]; } // 把動作開始前一小段接在前面
        this.on = true; this.n = this.count; this.count = this.head = 0; this.t0 = this.t; this.pw = this.pa = 0; this.sat = false;
      } else this.n++;
      if (speed > this.pw) this.pw = speed; if (a > this.pa) this.pa = a;
      for (let i = 0; i < 3; i++) if (Math.abs(acc[i]) > 7.7 || Math.abs(gyro[i]) > 1930) this.sat = true;
      const dur = this.t - this.t0;
      if (this.calm >= CUT.calm || dur >= CUT.max || this.n >= MAX) {
        this.on = false; const tail = Math.round(this.calm / dt) - 6; if (tail > 0) this.n -= tail;
        if (dur - this.calm >= CUT.min && this.n > 0) this.onSegment(segment(this.buf, this.n, dt, this.pw, this.pa, this.sat));
      }
    }
    reset() { this.on = false; this.n = this.count = this.head = 0; this.e = 0; this.calm = 0; }
  }

  // rows：n 列 × C 個數，攤平成一條
  function segment(rows, n, dt, speed, acc, sat) {
    const f = new Float32Array(N * C); let w = 0, a = 0, far = 0, x = 0, y = 0, z = 0;
    for (let i = 0, o = 0; i < n; i++, o += C) {
      w += rows[o] * rows[o] + rows[o + 1] * rows[o + 1] + rows[o + 2] * rows[o + 2]; a += rows[o + 3] * rows[o + 3] + rows[o + 4] * rows[o + 4] + rows[o + 5] * rows[o + 5];
      x += rows[o] * dt; y += rows[o + 1] * dt; z += rows[o + 2] * dt; far = Math.max(far, x * x + y * y + z * z); // 離起點最遠轉了幾度
    }
    w = Math.max(60, Math.sqrt(w / n)); a = Math.max(0.3, Math.sqrt(a / n));
    for (let i = 0; i < N; i++) { // 每格取平均，才不會漏掉尖峰
      const s = Math.floor(i * n / N), e = Math.max(s + 1, Math.floor((i + 1) * n / N)); for (let k = s; k < e; k++) for (let c = 0; c < C; c++) f[i * C + c] += rows[k * C + c] / (e - s) / (c < 3 ? w : c < 6 ? a : 1);
    }
    return { f, w, a, dur: n * dt, speed, acc, angle: Math.sqrt(far), sat: !!sat };
  }
  // 兩段動作差多少：0＝一樣，約 1 以上就是不同動作。limit：確定超過就提早放棄，回傳 Infinity
  const W = N + 1, D = new Float32Array(W * W);
  function distance(p, q, limit = Infinity) {
    const rest = 0.3 * Math.abs(Math.log(p.w / q.w)) + 0.15 * Math.abs(Math.log(p.a / q.a)) + 0.25 * Math.abs(Math.log(p.dur / q.dur)), A = p.f, B = q.f; if (rest >= limit) return Infinity;
    D.fill(1e9); D[0] = 0;
    for (let i = 1; i <= N; i++) {
      let low = 1e9; const to = Math.min(N, i + BAND), o = (i - 1) * C, a0 = A[o], a1 = A[o + 1], a2 = A[o + 2], a3 = A[o + 3], a4 = A[o + 4], a5 = A[o + 5], a6 = A[o + 6], a7 = A[o + 7], a8 = A[o + 8];
      for (let j = Math.max(1, i - BAND); j <= to; j++) {
        const k = (j - 1) * C, d0 = a0 - B[k], d1 = a1 - B[k + 1], d2 = a2 - B[k + 2], d3 = a3 - B[k + 3], d4 = a4 - B[k + 4], d5 = a5 - B[k + 5], d6 = a6 - B[k + 6], d7 = a7 - B[k + 7], d8 = a8 - B[k + 8], c = i * W + j;
        const v = D[c] = Math.sqrt(d0 * d0 + d1 * d1 + d2 * d2 + (d3 * d3 + d4 * d4 + d5 * d5) * 0.5 + (d6 * d6 + d7 * d7 + d8 * d8) * 1.2) + Math.min(D[c - W], D[c - 1], D[c - W - 1]); if (v < low) low = v;
      }
      if (low / N * 0.7 + rest > limit + 1e-6) return Infinity; // 之後只會更大
    }
    return D[W * W - 1] / N * 0.7 + rest;
  }

  const pack = (s) => ({ f: Array.from(s.f, (v) => Math.round(v * 100)), w: r3(s.w), a: r3(s.a), dur: r3(s.dur), speed: r3(s.speed), acc: r3(s.acc), angle: r3(s.angle), sat: s.sat });
  const unpack = (s) => ({ ...s, f: Float32Array.from(s.f, (v) => v / 100) });

  // 一組動作範本。part：'hand'／'leg'，只跟同一種部位的動作比
  class GestureSet {
    constructor() { this.items = {}; this.dirty = true; }
    get names() { return Object.keys(this.items); }
    has(name) { return !!this.items[name]; }
    add(name, sample, { part = 'hand', kind = 'move', label } = {}) { const g = this.items[name] ||= { part, kind, label: label || name, list: [] }; g.list.push(sample); this.dirty = true; return g.list.length; }
    remove(name) { delete this.items[name]; this.dirty = true; }
    same(part, kind) { return Object.entries(this.items).filter(([, g]) => g.part === part && g.kind === kind && g.list.length); }
    // 每個動作可接受的誤差：看自己幾次之間差多少，再用「離別的動作多遠」收緊
    train() {
      for (const [name, g] of Object.entries(this.items)) {
        if (g.kind === 'pose') continue;
        const own = g.list.map((s, i) => Math.min(...g.list.filter((_, k) => k !== i).map((q) => distance(s, q)))), spread = own.length > 1 ? Math.max(...own) : 0.5;
        const far = Math.min(1e9, ...this.same(g.part, 'move').filter(([n]) => n !== name).flatMap(([, o]) => o.list.flatMap((q) => g.list.map((s) => distance(s, q)))));
        g.limit = clamp(Math.min(spread * 1.6 + 0.15, Math.max(far * 0.85, spread * 1.1)), 0.3, 1.4);
      }
      this._poses(); this.ready();
    }
    _poses() {
      for (const g of Object.values(this.items)) if (g.kind === 'pose') g.u = norm(g.list.reduce((s, v) => add(s, v, 1), [0, 0, 0]));
      for (const [name, g] of Object.entries(this.items)) if (g.kind === 'pose') { const near = Math.min(180, ...this.same(g.part, 'pose').filter(([n]) => n !== name).map(([, o]) => Math.acos(clamp(dot(g.u, o.u), -1, 1)) * DEG)); g.tol = clamp(near * 0.45, 8, 28); }
    }
    // 依部位和種類分好，比對時不用每次重新篩
    ready() { this.index = {}; for (const [name, g] of Object.entries(this.items)) if (g.list.length) (this.index[g.part + g.kind] ||= []).push([name, g]); this.dirty = false; }
    // 回傳 { name, score 0～1, distance } 或 null（不像任何一個）。skip：驗證時略過自己；loose：放寬倍率
    classify(seg, part = 'hand', skip, loose = 1) {
      if (this.dirty) this.train(); const all = [];
      for (const [name, g] of this.index[part + 'move'] || []) { let a = Infinity, b = Infinity, n = 0; for (const s of g.list) { if (s === skip) continue; n++; const d = distance(seg, s, b); if (d < a) { b = a; a = d; } else if (d < b) b = d; } if (n) all.push({ name, d: n > 1 ? a * 0.7 + b * 0.3 : a, limit: g.limit * loose }); } // 只需要最像的兩次
      all.sort((a, b) => a.d - b.d); const b = all[0]; if (!b || b.d > b.limit) return null;
      return { name: b.name, label: this.items[b.name].label, distance: b.d, score: clamp(1 - b.d / b.limit * 0.6, 0, 1), second: all[1] ? all[1].name : null };
    }
    pose(up, part = 'hand', loose = 1) {
      if (this.dirty) this.train(); const l = this.index[part + 'pose']; if (!l) return null; let best = null, low = 180;
      for (const p of l) { const a = Math.acos(clamp(dot(up, p[1].u), -1, 1)) * DEG; if (a < p[1].tol * loose && a < low) { best = p; low = a; } }
      return best && { name: best[0], label: best[1].label, angle: low };
    }
    // 輪流拿一次出來考自己：每個動作認得幾次、認錯成什麼
    evaluate() {
      const out = {}; if (this.dirty) this.train();
      for (const [name, g] of Object.entries(this.items)) { const r = out[name] = { label: g.label, total: g.list.length, hit: 0, miss: 0, wrong: {} }; for (const s of g.list) { const c = g.kind === 'pose' ? this.pose(s, g.part) : this.classify(s, g.part, s); if (!c) r.miss++; else if (c.name === name) r.hit++; else r.wrong[c.name] = (r.wrong[c.name] || 0) + 1; } }
      return out;
    }
    toJSON() { const o = {}; for (const [n, g] of Object.entries(this.items)) o[n] = { part: g.part, kind: g.kind, label: g.label, limit: g.limit, list: g.list.map((s) => (g.kind === 'pose' ? s.map(r3) : pack(s))) }; return o; }
    static from(json) { const g = new GestureSet(); for (const [n, x] of Object.entries(json || {})) g.items[n] = { part: x.part, kind: x.kind, label: x.label, limit: x.limit, list: x.list.map((s) => (x.kind === 'pose' ? s : unpack(s))) }; g.dirty = Object.values(g.items).some((x) => x.kind !== 'pose' && !(x.limit > 0)); if (!g.dirty) { g._poses(); g.ready(); } return g; } // 誤差值跟著存檔，載入時不用重算
  }

  // 錄一個動作 n 次。時間全靠感測資料推進，所以離線重播也能用。
  // 狀態：rest（回到起點）→ go（做動作）→ 自動收下 → … → done
  class Recorder {
    constructor({ kind = 'move', count = 5, seconds = 6, rest = 0.9, t = translator('zh-TW') } = {}) { Object.assign(this, { t, kind, count, seconds, rest, taken: [], state: 'rest', t: 0, best: null, note: '', on: () => {} }); }
    set(state) { this.state = state; this.t = 0; this.on(state, this); }
    segment(seg) { if (this.state !== 'go' || this.kind !== 'move') return; const v = (s) => s.speed / 500 + s.acc; if (!this.best || v(seg) > v(this.best)) this.best = seg; this.quiet = 0; }
    sample(cutter, dt = 0.005) {
      this.t += dt; const calm = cutter.calm;
      if (this.state === 'rest') { if (this.t > this.rest && calm > 0.35) { this.best = null; this.quiet = 0; this.moved = false; this.sum = [0, 0, 0]; this.set('go'); } return; }
      if (this.state !== 'go') return;
      if (this.kind === 'move') { if (this.best && !cutter.rows && (this.quiet += dt) > 0.3) { if (this.best.speed < 90 && this.best.acc < 0.35) { this.note = this.t('rec.small'); this.best = null; return this.set('rest'); } this.take(this.best); } }
      else if (this.kind === 'pose') { if (cutter.e > 0.8) this.moved = true; if (this.t > 1 && calm > 0.6) this.take([...cutter.up]); }
      else if (this.t >= this.seconds) this.take({ seconds: this.t });
    }
    take(v) { this.note = ''; this.taken.push(v); this.on('take', this, v); this.set(this.taken.length >= this.count ? 'done' : 'rest'); }
  }

  const api = { Cutter, GestureSet, Recorder, distance, segment };
  if (typeof module !== 'undefined') module.exports = api; else root.GestureLib = api;
})(typeof window !== 'undefined' ? window : globalThis);
// ── settings.js ──
// 細部設定：靈敏度、開關、方向、平滑、震動……疊在校正值上面。
// 層級由低到高：SDK 預設 → 遊戲預設（kit.settings.defaults）→ 這個身分全身共用 → 這個身分的某個部位
(function (root) {
  'use strict';
  const HAND = ['left', 'right'], LEG = ['legL', 'legR'], PARTS = [...HAND, ...LEG];
  const x = (key, group, on = 'hand', o = {}) => ({ key, group, on, type: 'number', min: 0.3, max: 3, step: 0.01, def: 1, unit: '×', ...o }), flag = (key, group, on, def) => ({ key, group, on, type: 'boolean', def });
  // on：這項用在 hand、leg 還是 any。單位 × 是倍率，越大越靈敏。def 是 null 的，沒設定時用校正值
  const SCHEMA = [
    x('swing', 'sense'), x('throw', 'sense'), x('hit', 'sense'), x('punch', 'sense'), x('step', 'sense'), x('lean', 'sense'),
    x('run', 'sense', 'leg'), x('jump', 'sense', 'leg'), x('hop', 'sense', 'leg'), x('squat', 'sense', 'leg'), x('kick', 'sense', 'leg'), x('pedal', 'sense', 'leg'),
    x('gesture', 'sense', 'any', { min: 0.5, max: 1.6 }), x('gap', 'sense', 'any', { min: 0, max: 1, def: 0, unit: 's' }),
    x('power', 'power'), x('powerMin', 'power', 'hand', { min: 50, max: 1500, step: 10, def: null, unit: '°/s' }), x('powerMax', 'power', 'hand', { min: 200, max: 3000, step: 10, def: null, unit: '°/s' }), x('powerCurve', 'power'),
    x('aim', 'aim'), x('smooth', 'aim', 'hand', { min: 0, max: 0.3, step: 0.005, def: 0, unit: 's' }), flag('invertX', 'aim', 'hand', false), flag('invertY', 'aim', 'hand', false),
    x('steer', 'steer'), x('steerL', 'steer', 'hand', { min: 5, max: 120, step: 0.5, def: null, unit: '°' }), x('steerR', 'steer', 'hand', { min: 5, max: 120, step: 0.5, def: null, unit: '°' }), x('steerDead', 'steer', 'hand', { min: 0, max: 15, step: 0.1, def: 2.5, unit: '°' }), x('steerCurve', 'steer'), x('steerSmooth', 'steer', 'hand', { min: 0, max: 0.3, step: 0.005, def: 0, unit: 's' }), x('steerMax', 'steer', 'hand', { min: 0.2, max: 1 }), flag('invertSteer', 'steer', 'hand', false),
    x('rumble', 'pad', 'any', { min: 0 }), x('predict', 'pad', 'hand', { min: 0, max: 40, step: 1, def: 12, unit: 'ms' }), x('stickDead', 'pad', 'hand', { min: 0.05, max: 0.5, step: 0.01, def: 0.2, unit: '' }),
    ...['swing', 'throw', 'hit', 'punch'].map((k) => flag('on.' + k, 'enable', 'hand', true)), flag('on.step', 'enable', 'any', true), ...['jump', 'hop', 'squat', 'kick', 'pedal'].map((k) => flag('on.' + k, 'enable', 'leg', true)), flag('on.gesture', 'enable', 'any', true), flag('on.pose', 'enable', 'any', true),
  ];
  const BY = Object.fromEntries(SCHEMA.map((s) => [s.key, s])), fits = (s, part) => s.on === 'any' || (LEG.includes(part) ? 'leg' : 'hand') === s.on;
  // 不認得的鍵或型別不對回傳 undefined；數字夾在範圍內
  function clean(key, v) { const s = BY[key]; if (!s) return undefined; if (s.type === 'boolean') return typeof v === 'boolean' ? v : undefined; return typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.max(s.min, Math.min(s.max, v)) * 1000) / 1000 : undefined; }
  const cleanAll = (o) => { const out = {}; for (const [k, v] of Object.entries(o && typeof o === 'object' ? o : {})) { const c = clean(k, v); if (c !== undefined) out[k] = c; } return out; };
  const cleanStore = (o) => { const out = {}; for (const p of ['all', ...PARTS]) { const c = cleanAll(o && o[p]); if (Object.keys(c).length) out[p] = c; } return out; }; // 匯入的檔案不一定可信

  class Settings {
    // host.data(profileId)：這個身分的資料；host.save(profileId)：存檔並套用；host.where(pad)：{ part, profile }；host.t：翻譯
    constructor(host, defaults) { this.host = host; this.base = cleanAll(defaults); }
    // 每一項的名稱、範圍、單位、預設值，可以直接拿來畫設定畫面。part 給了就只列用得到的
    schema(part) { return SCHEMA.filter((s) => !part || part === 'all' || fits(s, part)).map((s) => ({ ...s, def: s.key in this.base ? this.base[s.key] : s.def, label: this.host.t('set.' + s.key), groupLabel: this.host.t('group.' + s.group) })); }
    // where：手把、部位（left、right、legL、legR）或不給（全身共用）
    _at(where) { if (!where || where === 'all') return { part: 'all' }; if (typeof where === 'string') { if (!PARTS.includes(where)) throw new Error('part: ' + where); return { part: where }; } return this.host.where(where); }
    _need(key) { if (!BY[key]) throw new Error('setting: ' + key); }
    get(key, where) { this._need(key); return this.all(where)[key]; }
    all(where) { const { part, profile } = this._at(where), s = this.host.data(profile).settings || {}, o = {}; for (const d of SCHEMA) o[d.key] = d.def; return Object.assign(o, this.base, s.all, part === 'all' ? null : s[part]); }
    // 這一項有沒有在這一層改過
    has(key, where) { const { part, profile } = this._at(where), s = this.host.data(profile).settings; return !!(s && s[part] && key in s[part]); }
    set(key, value, where) { this._need(key); const v = clean(key, value); if (v === undefined) throw new Error(`setting: ${key} = ${value}`); const { part, profile } = this._at(where), d = this.host.data(profile); ((d.settings ||= {})[part] ||= {})[key] = v; return this.host.save(profile); }
    // 不給 key 就整層清掉；where 是 '*' 連各部位一起清
    reset(key, where) {
      if (where === '*') { const s = this.host.data().settings || {}; if (key) for (const p in s) delete s[p][key]; else this.host.data().settings = {}; return this.host.save(); }
      const { part, profile } = this._at(where), s = this.host.data(profile).settings; if (s && s[part]) { if (key) delete s[part][key]; else delete s[part]; } return this.host.save(profile);
    }
    // 整層存起來、放回去：復原用
    snapshot(where) { if (where === '*') return JSON.parse(JSON.stringify(this.host.data().settings || {})); const { part, profile } = this._at(where), s = this.host.data(profile).settings; return { ...(s && s[part]) }; }
    restore(snap, where) { if (where === '*') { this.host.data().settings = cleanStore(snap); return this.host.save(); } const { part, profile } = this._at(where), d = this.host.data(profile); (d.settings ||= {})[part] = cleanAll(snap); return this.host.save(profile); }
    // 遊戲自己的預設手感，玩家改過的優先
    defaults(o) { for (const k in o) if (clean(k, o[k]) === undefined) throw new Error(`setting: ${k} = ${o[k]}`); this.base = cleanAll(o); return this.host.save(null); }
  }
  const api = { Settings, SCHEMA, cleanStore };
  if (typeof module !== 'undefined') module.exports = api; else root.SettingsLib = api;
})(typeof window !== 'undefined' ? window : globalThis);
// ── track.js ──
// 動作軌跡：手把約 15 毫秒才來一份資料，跟螢幕更新對不上。這裡把每筆取樣的時間排好，畫面要哪個時間點就給哪個
// 有資料的時間用補間；比最新資料還晚的，照目前的轉速往前推一點點
(function (root) {
  'use strict';
  const CAP = 128, F = 7, DEG = 180 / Math.PI; // 每筆：時間（毫秒）、方向 x y z、前端角速度、方向盤、累計轉動
  const MAX = 45, GONE = 100; // 最多往前推幾毫秒；資料停多久就不推了
  class Track {
    constructor() { this.b = new Float64Array(CAP * F); this.n = 0; this.t = 0; this.off = null; this.read = 0; this.turned = 0; this.arrived = 0; }
    // 每筆取樣呼叫一次（在 motion.sample 之後）
    push(m, dt) {
      if (!m.up || !m.fwd) return; const o = (this.n % CAP) * F, b = this.b, u = m.up, f = m.fwd; this.t += dt * 1000; this.turned += m.speed * dt;
      b[o] = this.t; b[o + 1] = f[1] * u[2] - f[2] * u[1]; b[o + 2] = u[0]; b[o + 3] = f[0]; b[o + 4] = m.speed; b[o + 5] = m.steer; b[o + 6] = this.turned; this.n++;
    }
    // 每份報告到達時呼叫。藍牙只會晚到不會早到，所以取最早的那條線當真正的時間，忽快忽慢就被抹平了
    arrive(now) { const d = now - this.t; this.arrived = now; if (this.off === null || d < this.off || d - this.off > 150) this.off = d; else this.off += (d - this.off) * 0.02; }
    _o(i) { return (((i % CAP) + CAP) % CAP) * F; }
    get age() { return this.off === null ? 0 : performance.now() - this.t - this.off; } // 最新一筆資料是幾毫秒前的動作
    // 上次拿過之後的新取樣，由舊到新。判定用這個，揮再快也不會跳過中間
    take() {
      const out = [], b = this.b; for (let i = Math.max(this.read, this.n - CAP + 1); i < this.n; i++) { const o = this._o(i); out.push({ t: b[o] + (this.off || 0), d: { x: b[o + 1], y: b[o + 2], z: b[o + 3] }, speed: b[o + 4], steer: b[o + 5] }); } this.read = this.n; return out;
    }
    // now：畫面時間（performance.now()）；lead：再往前預測幾毫秒。還沒有資料回傳 null
    at(now, lead = 0) {
      if (!this.n) return null; const b = this.b, l = this._o(this.n - 1), T = now + lead - (this.off ?? now - this.t), over = T - b[l];
      if (over <= 0) { // 補間
        let i = this.n - 1; const low = Math.max(0, this.n - CAP + 1); while (i > low && b[this._o(i - 1)] > T) i--; if (i === low) return this._out(this._o(i), 0, 0, 0, b[this._o(i) + 5]);
        const p = this._o(i - 1), q = this._o(i), k = Math.max(0, Math.min(1, (T - b[p]) / (b[q] - b[p] || 1))), v = [1, 2, 3].map((c) => b[p + c] + (b[q + c] - b[p + c]) * k), r = Math.hypot(...v) || 1; return { d: { x: v[0] / r, y: v[1] / r, z: v[2] / r }, speed: b[p + 4] + (b[q + 4] - b[p + 4]) * k, steer: b[p + 5] + (b[q + 5] - b[p + 5]) * k, ahead: 0 };
      }
      if (this.n < 6) return this._out(l, 0, 0, 0, b[l + 5]);
      const m = this._o(this.n - 3), e = this._o(this.n - 5), h = Math.min(over, MAX) * (over > GONE ? Math.max(0, 1 - (over - GONE) / 60) : 1), t1 = b[l] - b[m] || 1, t0 = b[m] - b[e] || 1;
      const ax = b[m + 2] * b[l + 3] - b[m + 3] * b[l + 2], ay = b[m + 3] * b[l + 1] - b[m + 1] * b[l + 3], az = b[m + 1] * b[l + 2] - b[m + 2] * b[l + 1], s = Math.hypot(ax, ay, az), w = Math.asin(Math.min(1, s)) / t1, w0 = Math.asin(Math.min(1, Math.hypot(b[e + 2] * b[m + 3] - b[e + 3] * b[m + 2], b[e + 3] * b[m + 1] - b[e + 1] * b[m + 3], b[e + 1] * b[m + 2] - b[e + 2] * b[m + 1]))) / t0;
      const slow = Math.min(0, (w - w0) / ((t1 + t0) / 2)), g = slow < 0 ? Math.min(h, -w / slow) : h, turn = Math.max(0, w * g + slow * g * g / 2), ds = (b[l + 5] - b[m + 5]) / t1; // 正在減速就照減速推，才不會衝過頭
      return this._out(l, s > 1e-6 ? turn : 0, ax / (s || 1), [ay / (s || 1), az / (s || 1)], Math.max(-1, Math.min(1, b[l + 5] + ds * h * 0.7)), h);
    }
    _out(o, a, x, yz, steer, ahead = 0) { // 把方向繞 (x, y, z) 轉 a 弧度
      const b = this.b, dx = b[o + 1], dy = b[o + 2], dz = b[o + 3]; if (!a) return { d: { x: dx, y: dy, z: dz }, speed: b[o + 4], steer, ahead }; const [y, z] = yz, c = Math.cos(a), s = Math.sin(a);
      return { d: { x: dx * c + (y * dz - z * dy) * s, y: dy * c + (z * dx - x * dz) * s, z: dz * c + (x * dy - y * dx) * s }, speed: b[o + 4], steer, ahead };
    }
  }
  const between = (a, b) => Math.acos(Math.max(-1, Math.min(1, a.x * b.x + a.y * b.y + a.z * b.z))) * DEG; // 兩個方向差幾度
  const api = { Track, between };
  if (typeof module !== 'undefined') module.exports = api; else root.TrackLib = api;
})(typeof window !== 'undefined' ? window : globalThis);
// ── haptics.js ──
// 震動節奏：每一段是 [毫秒, 低頻 Hz, 低頻強度, 高頻 Hz, 高頻強度]。低頻是重量感，高頻是銳利感
// p 是力道 0～1。藍牙大約 15 毫秒才送得出一筆，所以每段不要短於 14 毫秒
(function (root) {
  'use strict';
  // 要有打擊感：① 主要那段放在 160／320 Hz 附近，馬達在這裡最有力，太低反而沒感覺 ② 重擊要撐到約 0.1 秒以上才會覺得「重」，輕碰就短短一下 ③ 輕重的強度和長度一起變
  const HAPTICS = {
    cut: (p) => [[16 + 8 * p, 165, 0.3 + 0.7 * p, 330, 0.35 + 0.65 * p], [14 + 30 * p, 130, 0.12 + 0.75 * p, 430, 0.15 + 0.4 * p], [14 + 40 * p, 105, 0.05 + 0.5 * p, 520, 0.08 + 0.22 * p], [14, 100, 0, 300, 0], [14 + 10 * p, 180, 0.04 + 0.4 * p, 380, 0.06 + 0.28 * p]], // 砍進去、咬住、劃開、穿出
    dull: () => [[30, 95, 0.6, 150, 0.15], [20, 90, 0, 120, 0], [28, 85, 0.35, 120, 0]],                               // 砍歪了：悶悶的
    clang: (p) => [[15 + 5 * p, 220, 0.45 + 0.5 * p, 640, 0.65 + 0.35 * p], [14, 160, 0, 600, 0.2], [14 + 10 * p, 230, 0.15 + 0.6 * p, 700, 0.3 + 0.5 * p], [30 + 40 * p, 180, 0.05 + 0.2 * p, 560, 0.1 + 0.2 * p]], // 砍到硬的：彈手
    boom: () => [[60, 60, 1, 160, 1], [70, 70, 0.8, 160, 0.6], [130, 60, 0.45, 130, 0.25]],
    pick: () => [[15, 160, 0.05, 640, 0.45], [18, 160, 0, 640, 0], [15, 160, 0.05, 820, 0.45]],                        // 吃到東西：兩下輕點
    graze: () => [[15, 120, 0.2, 700, 0.5], [30, 110, 0.4, 420, 0.2]],
    punch: (p) => [[18 + 14 * p, 160, 0.3 + 0.7 * p, 320, 0.25 + 0.7 * p], [16 + 40 * p, 120, 0.15 + 0.8 * p, 200, 0.08 + 0.3 * p], [14 + 56 * p, 85, 0.04 + 0.5 * p, 140, 0.02 + 0.1 * p]], // 拳頭打在身上：重、慢慢沉下去
    knock: (p) => [[15 + 5 * p, 190, 0.3 + 0.7 * p, 480, 0.35 + 0.6 * p], [14 + 20 * p, 145, 0.1 + 0.6 * p, 320, 0.08 + 0.25 * p], [14 + 30 * p, 100, 0.04 + 0.36 * p, 200, 0.03 + 0.06 * p]], // 敲木頭、皮鼓、擊球：脆，有回彈
    shot: () => [[18, 160, 1, 420, 1], [26, 110, 0.85, 220, 0.35], [40, 80, 0.35, 140, 0.08]],                        // 開槍：往後一頂
    rattle: (n) => Array.from({ length: n * 2 }, (_, i) => (i % 2 ? [16, 90, 0, 300, 0] : [15 + (i * 7) % 11, 110 + (i * 37) % 80, 0.9 * (1 - i / n / 2.4), 300 + (i * 53) % 260, 0.8 * (1 - i / n / 2.2)])), // 一片東西倒下：連續、越來越弱
    crash: () => [[40, 120, 1, 240, 1], [20, 60, 0, 200, 0], [70, 80, 0.95, 160, 0.6], [120, 60, 0.4, 110, 0.12]],
    // 揮的時候手上的風阻：p 是現在多快。每格更新，回傳 hum 的四個數字
    drag: (p) => [105 + 60 * p, 0.05 + 0.4 * p * p, 240 + 170 * p, 0.03 + 0.28 * p * p],
  };
  const api = { HAPTICS };
  if (typeof module !== 'undefined') module.exports = api; else root.HapticsLib = api;
})(typeof window !== 'undefined' ? window : globalThis);
// ── profile.js ──
// 身分：每個人一份校正值、細部設定、語言、動作範本和各遊戲自己的資料。存在瀏覽器裡，可以匯出成檔案帶走
(function (root) {
  'use strict';
  const { cleanStore } = typeof require !== 'undefined' ? require('./settings.js') : root.SettingsLib;
  const memory = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  class Profiles {
    constructor(storage, prefix = 'motionkit', t = (k, v) => `Player ${v ? v.n : ''}`.trim()) {
      this.t = t; this.cache = new Map();
      try { this.s = storage || root.localStorage || memory(); this.s.getItem('x'); } catch { this.s = memory(); }
      this.prefix = prefix; this.failed = false; const i = this._read('profiles'); this.index = i && Array.isArray(i.list) ? i : { current: null, list: [] }; this.fresh = !this.index.list.length;
      if (this.fresh) this.create(); if (!this.current) this.index.current = this.index.list[0].id;
      this.onChange = () => {};
    }
    // 目前身分的資料；open 拿指定身分的（兩個人同時玩、各用各的）
    get data() { return this.open(); }
    open(id = this.index.current) { let d = this.cache.get(id); if (!d) this.cache.set(id, d = this._load(id)); return d; }
    has(id) { return this.index.list.some((p) => p.id === id); }
    _read(k) { try { return JSON.parse(this.s.getItem(`${this.prefix}.${k}`)); } catch { return null; } }
    _write(k, v) { try { this.s.setItem(`${this.prefix}.${k}`, JSON.stringify(v)); } catch { this.failed = true; } }
    _load(id) { const d = this._read('p.' + id); return { v: 1, cals: {}, gestures: {}, data: {}, settings: {}, ...(d || {}) }; }
    get list() { return this.index.list.map((p) => ({ ...p, current: p.id === this.index.current })); }
    get current() { return this.index.list.find((p) => p.id === this.index.current); }
    save(id = this.index.current) { this._write('p.' + id, this.open(id)); this._write('profiles', this.index); return !this.failed; }
    create(name, data) { const id = uid(); this.index.list.push({ id, name: this._name(name) }); this._write('p.' + id, { v: 1, cals: {}, gestures: {}, data: {}, settings: {}, ...data }); if (!this.index.current) this.index.current = id; this._write('profiles', this.index); return id; }
    _name(name) { return String(name || '').trim().slice(0, 20) || this.t('player', { n: Math.max(1, this.index.list.length + 1) }); }
    use(id) { if (!this.index.list.some((p) => p.id === id)) return false; this.index.current = id; this.cache.delete(id); this._write('profiles', this.index); this.onChange(this.current); return true; }
    rename(id, name) { const p = this.index.list.find((q) => q.id === id); if (p) { p.name = this._name(name); this._write('profiles', this.index); } }
    remove(id) { // 至少留一個
      if (this.index.list.length < 2) return false; this.index.list = this.index.list.filter((p) => p.id !== id); this.cache.delete(id); try { this.s.removeItem(`${this.prefix}.p.${id}`); } catch { /* 刪不掉就算了，清單已經沒有它 */ }
      if (this.index.current === id) this.use(this.index.list[0].id); else this._write('profiles', this.index); return true;
    }
    get(key, fallback = null) { return key in this.data.data ? this.data.data[key] : fallback; }
    set(key, value) { this.data.data[key] = value; return this.save(); }
    export(id = this.index.current) { const p = this.index.list.find((q) => q.id === id); return JSON.stringify({ type: 'motionkit-profile', v: 1, name: p.name, ...this.open(id) }); }
    import(text) { const o = JSON.parse(text); if (!o || o.type !== 'motionkit-profile' || o.v !== 1) throw new Error(this.t('err.profile')); const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}); return this.create(o.name, { cals: obj(o.cals), gestures: obj(o.gestures), data: obj(o.data), settings: cleanStore(o.settings), ...(typeof o.locale === 'string' ? { locale: o.locale } : {}) }); }
  }
  const api = { Profiles, memory };
  if (typeof module !== 'undefined') module.exports = api; else root.ProfileLib = api;
})(typeof window !== 'undefined' ? window : globalThis);
// ── kit.js ──
// MotionKit：對外的入口。連手把、指定誰的哪個部位、收動作事件、校正、錄動作、換身分
(function (root) {
  'use strict';
  const R = (f, g) => (typeof require !== 'undefined' ? require(f) : root[g]);
  const { JoyCon, Stream, VENDOR, KINDS } = R('./joycon.js', 'JoyConLib'), { Motion, TUNING, powerOut } = R('./motion.js', 'MotionLib'), { Leg, LegCal, TUNING: LEG } = R('./leg.js', 'LegLib'), { Calibrator, REST } = R('./calibrate.js', 'CalLib'), G = R('./gesture.js', 'GestureLib'), { Profiles, memory } = R('./profile.js', 'ProfileLib'), I18n = R('./i18n.js', 'I18nLib'), { Settings, SCHEMA } = R('./settings.js', 'SettingsLib'), { Track } = R('./track.js', 'TrackLib'), { HAPTICS } = R('./haptics.js', 'HapticsLib');
  const BODY = { leftHand: 'L', rightHand: 'R', leftThigh: 'H', rightThigh: 'G' }, NAME = { leftHand: '左手', rightHand: '右手', leftThigh: '左腿', rightThigh: '右腿' };
  const bare = (k) => k.slice(k.indexOf(':') + 1), bodyOf = (h) => Object.keys(BODY).find((k) => BODY[k] === h) || null, isLeg = (b) => /Thigh$/.test(b || '');
  const SPACED = new Set(['swing', 'throw', 'hit', 'punch', 'kick', 'gesture']), OFF = Object.fromEntries(SCHEMA.filter((s) => s.key.startsWith('on.')).map((s) => [s.key.slice(3), s.key])); // SPACED：受「兩次動作最短間隔」管的事件
  OFF.force = OFF.swing; OFF.stand = OFF.squat; OFF.poseend = OFF.pose;

  class MotionKit {
    // hid：預設 navigator.hid；storage：預設 localStorage；max：最多幾支；locale：預設語言，不給就看瀏覽器；settings：這個遊戲的預設手感
    constructor({ hid, storage, prefix = 'motionkit', max = 8, autoReconnect = true, locale, settings } = {}) {
      this._locale = I18n.match(locale ? [locale] : (root.navigator && (root.navigator.languages || [root.navigator.language])) || []); this.t = (key, vars) => I18n.text(this.locale, key, vars); this.seats = new Map(); this.sets = new Map();
      this.hid = hid || (root.navigator && root.navigator.hid) || null; this.max = max; this.pads = new Map(); this.serial = 0; this.fns = new Map();
      this.profiles = new Profiles(storage, prefix, this.t); this.profiles.onChange = (p) => { this.sets.clear(); for (const [n, id] of this.seats) if (!this.profiles.has(id)) this.seats.delete(n); for (const q of this.pads.values()) this.apply(q); this.emit({ type: 'profile', profile: p }); };
      this.settings = new Settings({ t: this.t, data: (id) => this.profiles.open(id), where: (pad) => ({ part: this.part(pad), profile: this.profileOf(pad) }), save: (id) => { const ok = id === null || this.profiles.save(id); for (const q of this.pads.values()) this.tune(q); this.emit({ type: 'settings' }); return ok; } }, settings);
      void this.gestures; // 先把範本準備好，不要等到第一個動作才算
      if (this.hid && autoReconnect) this.watch();
    }
    get supported() { return !!this.hid; }
    // ── 語言：這個身分選過的優先，其次是建構時給的，再來看瀏覽器 ──
    get locale() { const own = this.profiles && this.profiles.data.locale; return own && I18n.has(own) ? own : this._locale; }
    set locale(code) { const c = I18n.match([code], null); if (!c) throw new Error('locale: ' + code); this.profiles.data.locale = c; this.profiles.save(); this.emit({ type: 'locale', locale: c }); }
    // ── 誰坐第幾個位子：兩個人同時玩時各用各的身分（校正、設定、動作）。沒指定的都用目前身分 ──
    seat(player, id) { if (id && !this.profiles.has(id)) throw new Error('profile: ' + id); if (id) this.seats.set(player, id); else this.seats.delete(player); for (const p of this.pads.values()) if (p.player === player) this.apply(p); }
    profileOf(pad) { return this.seats.get(pad.player) || this.profiles.index.current; }
    gesturesOf(pad) { return this._set(this.profileOf(pad)); }
    get gestures() { return this._set(this.profiles.index.current); }
    _set(id) { let g = this.sets.get(id); if (!g) { this.sets.set(id, g = G.GestureSet.from(this.profiles.open(id).gestures)); if (g.dirty) g.train(); } return g; }
    on(type, fn) { const s = this.fns.get(type) || new Set(); this.fns.set(type, s.add(fn)); return () => s.delete(fn); }
    emit(e) { for (const k of [e.type, '*']) for (const f of this.fns.get(k) || []) f(e); }
    watch() {
      this.hid.getDevices().then((l) => l.forEach((d) => this.add(d))).catch(() => {});
      this.hid.addEventListener('connect', (e) => this.add(e.device)); this.hid.addEventListener('disconnect', (e) => this.drop(e.device));
      this.timer = setInterval(() => { const t = performance.now(); for (const p of this.pads.values()) if (p.ready && t - (p.lastReport || p.readyAt || t) > 3000) p.wake().catch(() => {}); }, 3000);
    }
    // 跳出瀏覽器的選擇視窗；一定要在使用者按按鈕時呼叫。回傳這次連上的手把
    async connect() {
      if (!this.hid) throw new Error(this.t('err.browser'));
      const l = await this.hid.requestDevice({ filters: Object.keys(KINDS).map((p) => ({ vendorId: VENDOR, productId: +p })) }), out = []; for (const d of l) { const p = await this.add(d); if (p) out.push(p); } return out;
    }
    async add(device) {
      if (this.pads.has(device) || !KINDS[device.productId] || this.pads.size >= this.max) return null;
      const pad = new JoyCon(device, (e) => this.input(e), this.t); this.attach(pad); this.pads.set(device, pad); this.emit({ type: 'opening', pad });
      try { await pad.open(); pad.ready = true; this.emit({ type: 'connect', pad }); return pad; } catch (error) { this.pads.delete(device); pad.close(); this.emit({ type: 'error', pad, error }); return null; }
    }
    // 沒有真手把也能接：pad 只要有 motion、leg、strap()、setCal()、recenter()（測試、重播用）
    attach(pad) {
      pad.n = this.serial++; pad.player = 1; pad.pose = null; pad.poseT = 0; pad.lastAct = {}; pad.track = new Track(); pad.set = this.settings.all(pad); const w = [0, 0, 0], side = [0, 0, 0];
      pad.cutter = new G.Cutter((s) => { this.emit({ type: 'segment', pad, segment: s }); if (pad.recorder) return pad.recorder.segment(s); const g = pad.set['on.gesture'] && this.gesturesOf(pad).classify(s, this.part(pad), undefined, pad.set.gesture); if (g) this.input({ type: 'gesture', name: bare(g.name), label: g.label, score: g.score, power: this.power(pad, s), speed: s.speed, acc: s.acc, duration: s.dur, from: pad }); });
      pad.onSample = (acc, gyro, dt = 0.005) => {
        const m = pad.motion; if (!m.up) return; pad.track.push(m, dt); if (pad.rawTap) pad.rawTap(acc, gyro, dt); const S = pad.leg && pad.leg.T.S, u = m.up; for (let i = 0; i < 3; i++) w[i] = gyro[i] - m.bias[i];
        if (S) { side[0] = u[1] * S[2] - u[2] * S[1]; side[1] = u[2] * S[0] - u[0] * S[2]; side[2] = u[0] * S[1] - u[1] * S[0]; } pad.cutter.sample(acc, w, u, S ? side : m.fwd, dt);
        if (pad.recorder) return pad.recorder.sample(pad.cutter, dt);
        const p = pad.cutter.calm > 0.1 ? this.gesturesOf(pad).pose(u, this.part(pad), pad.set.gesture) : pad.pose, n = p && p.name; if (n !== pad.poseName) { pad.poseName = n; pad.poseT = 0; } else pad.poseT += dt;
        if (n !== (pad.pose && pad.pose.name) && pad.poseT > 0.25) { const old = pad.pose; pad.pose = p || null; if (old) this.input({ type: 'poseend', name: bare(old.name), from: pad }); if (p) this.input({ type: 'pose', name: bare(p.name), label: p.label, angle: p.angle, from: pad }); }
      };
      return pad;
    }
    // 左右手、左右腿的動作分開記，因為方向是鏡像的
    part(pad) { return { L: 'left', R: 'right', H: 'legL', G: 'legR' }[pad.hand] || 'right'; }
    key(pad, name) { return `${this.part(pad)}:${name}`; }
    // 這支手把目前認得哪些自錄動作。range 是這個人錄的時候實際做到的範圍 [最小, 最大]，姿勢沒有
    actions(pad) { const p = this.part(pad); return Object.entries(this.gesturesOf(pad).items).filter(([, g]) => g.part === p).map(([k, g]) => ({ name: bare(k), label: g.label, kind: g.kind, count: g.list.length, range: g.kind === 'move' ? Object.fromEntries([['angle', 'angle'], ['speed', 'speed'], ['acc', 'acc'], ['duration', 'dur']].map(([n, f]) => [n, [Math.min(...g.list.map((s) => s[f] || 0)), Math.max(...g.list.map((s) => s[f] || 0))]])) : null })); }
    forget(pad, name) { const id = this.profileOf(pad); this._set(id).remove(this.key(pad, name)); return this.saveGestures(id); }
    power(pad, s) { return Math.max(powerOut(pad.motion.T, s.speed), Math.max(0, Math.min(1, (s.acc - 1) / 6)) ** pad.motion.T.powerCurve); }
    // 所有手把事件的出口：關掉的動作、間隔太短的重複動作在這裡擋下
    input(e) {
      const p = e.from, k = OFF[e.type]; if (k && !p.set[k]) return;
      if (p.set.gap && e.type === 'force' && p.lastAct.swing !== e.at) return; // 那一下的 swing 已經被擋掉了
      if (p.set.gap && SPACED.has(e.type)) { const t = p.motion.clock; if (t - (p.lastAct[e.type] ?? -9) < p.set.gap) return; p.lastAct[e.type] = t; }
      e.pad = p; e.body = p.body || null; e.player = p.player; this.emit(e);
    }
    drop(device) { const pad = this.pads.get(device); if (!pad) return; pad.close(); this.pads.delete(device); this.emit({ type: 'disconnect', pad }); }

    // 指定這支是誰的、綁在哪。body：leftHand、rightHand、leftThigh、rightThigh；grip：up 直握、side 橫握
    assign(pad, { body = pad.body, player = pad.player || 1, grip = pad.grip || 'up' } = {}) { pad.body = body || null; pad.hand = BODY[body] || null; pad.player = player; pad.grip = grip; this.apply(pad); if (pad.light) pad.light(pad.hand === 'L' ? 1 : pad.hand ? 3 : 0); return pad; }
    apply(pad) { if (pad.hand && !pad.body) pad.body = bodyOf(pad.hand); pad.strap(isLeg(pad.body)); this.tune(pad); if (pad.body) { pad.setCal(this.calOf(pad)); pad.recenter(false); } }
    tune(pad) { const s = pad.set = this.settings.all(pad); if (pad.tune) pad.tune(s); else { pad.motion.tune(s); if (pad.leg) pad.leg.tune(s); } } // 只換門檻，不會重設方向
    find(body, player = 1) { return [...this.pads.values()].find((p) => p.body === body && p.player === player) || null; }
    recenter(player) { for (const p of this.pads.values()) if (p.body && (!player || p.player === player)) p.recenter(false); }

    // ── 校正 ──
    calKey(pad) { return `${pad.kind}.${pad.hand}.${pad.grip || 'up'}`; }
    calOf(pad) { const c = this.profiles.open(this.profileOf(pad)).cals[this.calKey(pad)]; return c && c.v === 1 ? c : null; }
    saveCal(pad, cal) { const id = this.profileOf(pad); this.profiles.open(id).cals[this.calKey(pad)] = cal; pad.setCal(cal); return this.profiles.save(id); }
    // 開始校正，回傳一個流程物件：step（圖示、說明）、resting、confirm()、cancel()；onChange、onDone 由你接
    calibrate(pad) {
      const kit = this, c = pad.leg ? new LegCal(pad.leg, this.t) : new Calibrator(pad.motion, pad.grip, this.t); let last = performance.now(), off = [], over = false;
      const s = { pad, onChange() {}, onDone() {}, get step() { return c.step; }, get index() { return c.i; }, get resting() { return !!c.resting; }, get note() { return c.note; }, get count() { return c.count; },
        confirm() { const r = c.confirm(); if (r) { kit.saveCal(pad, r); end(r); } else s.onChange(s); }, cancel() { c.cancel(); end(null); } };
      const end = (r) => { if (over) return; over = true; clearInterval(timer); off.forEach((f) => f()); pad.recenter(false); s.onDone(r); };
      const timer = setInterval(() => { const t = performance.now(), k = [c.i, c.count, c.resting, c.note].join(); c.update((t - last) / 1000); last = t; if (k !== s.key) { s.key = k; s.onChange(s); } }, 30);
      off.push(this.on('stroke', (e) => { if (e.pad === pad) c.stroke(e); }), this.on('confirm', (e) => { if (e.pad === pad || pad.leg && !isLeg(e.body)) s.confirm(); }), this.on('disconnect', (e) => { if (e.pad === pad) s.cancel(); })); return s;
    }

    // ── 自錄動作 ──
    saveGestures(id = this.profiles.index.current) { const g = this._set(id); g.train(); this.profiles.open(id).gestures = g.toJSON(); return this.profiles.save(id); }
    // 錄一個動作：await kit.record(pad, 'kick', { count: 5 })；onState(state, recorder) 用來更新畫面。save:false 只回傳不存
    record(pad, name, { label, kind = 'move', count = 5, seconds, save = true, onState } = {}) {
      return new Promise((ok, no) => {
        if (pad.recorder) return no(new Error(this.t('err.recording'))); const r = pad.recorder = new G.Recorder({ kind, count, seconds, t: this.t }), off = this.on('disconnect', (e) => { if (e.pad === pad) r.cancel(); }), end = () => { off(); if (pad.recorder === r) pad.recorder = null; pad.cutter.reset(); };
        r.cancel = () => { end(); no(new Error(this.t('err.cancel'))); };
        r.on = (state, rec, v) => { if (state === 'done') { end(); if (save) { const key = this.key(pad, name), id = this.profileOf(pad), g = this._set(id); g.remove(key); for (const s of r.taken) g.add(key, s, { part: this.part(pad), kind, label: label || name }); this.saveGestures(id); } } if (onState) onState(state, r, v); if (state === 'done') ok(r.taken); };
        if (onState) onState('rest', r);
      });
    }
    close() { clearInterval(this.timer); for (const d of [...this.pads.keys()]) this.drop(d); }
  }
  Object.assign(MotionKit, { version: '0.3.0', locales: I18n.locales, addLocale: I18n.add, SETTINGS: SCHEMA, HAPTICS, Track, Stream, BODY, NAME, isLeg, bodyOf, Motion, TUNING, LEG_TUNING: LEG, Leg, Calibrator, LegCal, CAL_REST: REST, Cutter: G.Cutter, GestureSet: G.GestureSet, Recorder: G.Recorder, Profiles, memoryStorage: memory, JoyCon });
  if (typeof module !== 'undefined') module.exports = MotionKit; else root.MotionKit = MotionKit;
})(typeof window !== 'undefined' ? window : globalThis);
// ── tuner.js ──
// 手感設定：左邊即時試、右邊調。轉向、準心、力道都有圖和小測驗，調完馬上知道有沒有變好
// new MotionKit.Tuner(元素, kit, { tab, onExit })
(function (root) {
  'use strict';
  const MotionKit = root.MotionKit, { build, steerOut, powerOut } = root.MotionLib;
  const TABS = ['steer', 'aim', 'power', 'sense', 'pad', 'enable'], W = 640, H = 300;
  const PRESET = {
    steer: { fine: { steer: 0.8, steerCurve: 1.6, steerDead: 1.5, steerSmooth: 0.03 }, quick: { steer: 1.5, steerCurve: 0.9, steerDead: 1.5, steerSmooth: 0 } },
    aim: { fine: { aim: 0.7, smooth: 0.04 }, quick: { aim: 1.5, smooth: 0 } },
    power: { fine: { power: 0.85, powerCurve: 1.3 }, quick: { power: 1.5, powerCurve: 0.8 } },
  };
  const MOVE = { up: [-1, 0], X: [-1, 0], down: [1, 0], B: [1, 0], left: [0, -1], Y: [0, -1], right: [0, 1], A: [0, 1] };
  const CSS = `.mkt{position:absolute;inset:0;overflow:auto;background:#0e0726;color:#fff;font:16px/1.5 "Microsoft JhengHei UI","PingFang TC",sans-serif;text-align:left;padding:14px 22px;box-sizing:border-box}.mkt *{box-sizing:border-box}.mkt h2{margin:0;font-size:24px;color:#ffe45c}.mkt p{margin:6px 0}.mkt button,.mkt select,.mkt input{font:inherit;color:#fff;background:#3a2468;border:2px solid #7a5ab8;border-radius:10px;padding:4px 12px}.mkt button{font-weight:700;cursor:pointer}.mkt button:hover,.mkt :focus-visible{border-color:#ffe45c;outline:none}.mkt button:disabled{opacity:.4;cursor:default}.mkt .go{background:#e8405e;border-color:#ff8a9c}.mkt .bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:flex-start;margin-bottom:10px}.mkt .sp{flex:1}.mkt .on{background:#2c7a5c;border-color:#5cffb0}.mkt .two{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);gap:18px;align-items:start}.mkt .try{position:sticky;top:0}.mkt canvas{width:100%;display:block;background:#0b0520;border:2px solid #7a5ab8;border-radius:12px}.mkt .live{color:#ffe45c;font-size:20px;font-weight:700;font-variant-numeric:tabular-nums;min-height:1.5em}.mkt .score{color:#5cffb0;min-height:1.5em}.mkt .dim{opacity:.8;font-size:14px}.mkt .set{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 10px;align-items:center;padding:6px 10px;border-radius:10px;border:2px solid transparent}.mkt .set.sel{border-color:#ffe45c;background:#24154a}.mkt .set.mine>span{color:#ffe45c}.mkt .ctl{display:flex;gap:6px;align-items:center;grid-column:1/-1}.mkt .ctl input[type=range]{flex:1;min-width:0;padding:0;accent-color:#ffe45c}.mkt .ctl input[type=number]{width:92px;text-align:right;padding:3px 6px}.mkt .ctl i{width:34px;font-style:normal;opacity:.8}.mkt .set input[type=checkbox]{width:24px;height:24px;accent-color:#5cffb0}.mkt .set .back{padding:0 8px;font-size:13px}@media(max-width:820px){.mkt .two{grid-template-columns:1fr}}`;
  const h = (tag, o = {}, ...kids) => { const e = document.createElement(tag); for (const k in o) if (k === 'on') Object.assign(e, o[k]); else if (k in e) e[k] = o[k]; else e.setAttribute(k, o[k]); e.append(...kids.filter((x) => x != null && x !== false)); return e; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mean = (a) => a.reduce((p, q) => p + q, 0) / (a.length || 1);

  class Tuner {
    constructor(el, kit, { tab = 'steer', onExit } = {}) {
      this.kit = kit; this.t = kit.t; this.onExit = onExit; this.tab = tab; this.scope = 'all'; this.sel = 0; this.undo = []; this.swings = []; this.logs = []; this.best = {}; this.mouse = 0; this.held = null; this.trail = [];
      if (!document.getElementById('mkt-css')) document.head.append(h('style', { id: 'mkt-css', textContent: CSS })); this.el = h('div', { className: 'mkt' }); el.append(this.el);
      this.off = kit.on('*', (e) => this.event(e)); this.center(); this.draw(); let last = performance.now(); const loop = (now) => { if (this.dead) return; this.frame(Math.min(0.1, (now - last) / 1000)); last = now; requestAnimationFrame(loop); }; requestAnimationFrame(loop);
    }
    destroy() { this.dead = true; this.off(); this.el.remove(); }
    get pads() { return [...this.kit.pads.values()].filter((p) => p.ready !== false && p.body); }
    get pad() { const l = this.pads; if (this.scope !== 'all') return l.find((p) => this.kit.part(p) === this.scope) || null; return this.pick && l.includes(this.pick) ? this.pick : l.find((p) => !p.leg) || l[0] || null; }
    get T() { const p = this.pad; return p ? p.motion.T : build(null, this.kit.settings.all(this.scope)); }
    center() { for (const p of this.pads) p.recenter(true); } // true：照校正時學到的握法當方向盤
    get list() { return this.kit.settings.schema(this.scope).filter((s) => s.group === this.tab); }

    // ── 改設定 ──
    keep() { const now = JSON.stringify(this.kit.settings.snapshot(this.scope)), top = this.undo[this.undo.length - 1]; if (!top || top.s !== now || top.scope !== this.scope) this.undo.push({ scope: this.scope, s: now }); if (this.undo.length > 50) this.undo.shift(); }
    // 連續拖拉算同一步，復原才會一次回到拖之前
    put(key, v) { const t = performance.now(); if (this.lastKey !== key || t - this.lastAt > 800) this.keep(); this.lastKey = key; this.lastAt = t; this.kit.settings.set(key, v, this.scope); if (key === 'rumble' && this.pad && this.pad.rumble) { clearTimeout(this.buzz); this.buzz = setTimeout(() => this.pad && this.pad.rumble(200, 0.7, 120), 120); } this.fill(); }
    many(o) { this.keep(); this.lastKey = null; for (const k in o) if (o[k] === null) this.kit.settings.reset(k, this.scope); else this.kit.settings.set(k, o[k], this.scope); this.fill(); }
    back() { const u = this.undo.pop(); if (!u) return; this.lastKey = null; this.kit.settings.restore(JSON.parse(u.s), u.all ? '*' : u.scope); if (this.scope !== u.scope) { this.scope = u.scope; this.draw(); } else this.fill(); }
    // 沒設定過的打滿角度、力道範圍，顯示目前實際在用的值（來自校正）
    value(s) { const v = this.kit.settings.get(s.key, this.scope); return v == null ? this.T[s.key] * this.kit.settings.get(s.group, this.scope) : v; }
    step(s, n) { if (!s) return; if (s.type === 'boolean') return this.put(s.key, n > 0); this.put(s.key, clamp(Math.round(this.value(s) / s.step + n) * s.step, s.min, s.max)); }
    // 把現在的角度當成打滿。總倍率歸 1，另一邊維持原本的實際角度
    lock(side) {
      const a = this.angle, d = side || Math.sign(a), T = this.T; if (Math.abs(a) < 5 || Math.sign(a) !== d) return; const v = Math.round(clamp(Math.abs(a), 5, 120) * 2) / 2;
      this.many({ steer: 1, steerL: d < 0 ? v : clamp(T.steerL, 5, 120), steerR: d > 0 ? v : clamp(T.steerR, 5, 120) }); this.ping();
    }
    full(top) { const s = this.swings[this.swings.length - 1], T = this.T; if (!s) return; const lo = top ? Math.min(T.powerMin, s.peak * 0.6) : s.peak, hi = top ? s.peak : Math.max(T.powerMax, s.peak + 100); this.many({ power: 1, powerMin: clamp(Math.round(lo), 50, 1500), powerMax: clamp(Math.round(hi), 200, 3000) }); this.ping(); }
    ping() { const p = this.pad; if (p && p.rumble) p.rumble(260, 0.6, 80); }

    // ── 手把 ──
    event(e) {
      if (['connect', 'disconnect', 'profile', 'locale'].includes(e.type)) { this.undo = []; this.draw(); return; }
      const p = e.pad; if (!p || !p.body) return; if (this.scope === 'all' && !p.leg && e.type !== 'button') this.pick = this.pick && this.pick !== p && this.pick.motion.speed > p.motion.speed ? this.pick : p;
      if (e.type === 'button') {
        const m = MOVE[e.name]; if (!e.down) { if (this.held && this.held.name === e.name) this.held = null; return; } if (!p.leg) this.pick = p;
        if (m) { if (m[0]) { const n = this.list.length; this.sel = n ? (this.sel + m[0] + n) % n : 0; this.fill(true); } else { this.held = { name: e.name, n: m[1], t: 0, at: 0.4 }; this.step(this.list[this.sel], m[1]); } }
        else if (e.name === 'ZL' || e.name === 'ZR') { if (this.tab === 'steer') this.lock(); else if (this.tab === 'power') this.full(true); }
        else if (e.name === 'lstick' || e.name === 'rstick') { this.center(); this.trail = []; } return;
      }
      if (e.type === 'stroke') { if (this.pad === p && e.peak > 200) this.swing(e); return; }
      const tag = e.type + (e.dir != null ? ':' + e.dir : ''), name = [tag, e.type].map((k) => this.t('say.' + k)).find((s, i) => s !== 'say.' + [tag, e.type][i]) || (e.type === 'gesture' || e.type === 'pose' ? e.label : ''); if (name && (this.scope === 'all' || p === this.pad)) { this.logs.unshift({ name: `${this.t('body.' + p.body)}　${name}`, power: e.power, at: performance.now() }); this.logs.length = Math.min(7, this.logs.length); }
    }
    // 往回拉和收手也會有動作，半秒內只留最快的那一下
    swing(e) { const t = performance.now(), l = this.swings, last = l[l.length - 1]; if (last && t - last.at < 500) { if (e.peak > last.peak) last.peak = e.peak; } else l.push({ peak: e.peak, at: t }); if (l.length > 8) l.shift(); }

    // ── 畫面 ──
    draw() {
      const kit = this.kit, t = this.t, parts = { all: t('ui.scope.all'), left: t('body.leftHand'), right: t('body.rightHand'), legL: t('body.leftThigh'), legR: t('body.rightThigh') }, groups = [...new Set(kit.settings.schema(this.scope).map((s) => s.group))].sort((a, b) => TABS.indexOf(a) - TABS.indexOf(b)); if (!groups.includes(this.tab)) this.tab = groups[0];
      this.test = null; this.rows = new Map(); this.sel = Math.min(this.sel, this.list.length - 1); const P = PRESET[this.tab], normal = P && Object.fromEntries([...Object.keys(P.fine), ...(this.tab === 'steer' ? ['steerMax'] : [])].map((k) => [k, null])), // 換預設時，學到的打滿角度與力道範圍留著
         b = (label, onclick, o = {}) => h('button', { on: { onclick }, ...o }, label);
      this.cv = h('canvas', { width: W * 2, height: H * 2 }); this.cv.onmousemove = (e) => { const r = this.cv.getBoundingClientRect(); this.mouse = ((e.clientX - r.left) / r.width * 2 - 1) * 60; }; this.liveText = h('div', { className: 'live' }); this.score = h('div', { className: 'score', role: 'status' }); this.testBtn = ['steer', 'aim', 'power'].includes(this.tab) && b(t('tune.test.' + this.tab), () => (this.test ? this.stop() : this.begin()), { id: 'mkt-test' }); this.undoBtn = b(t('tune.undo'), () => this.back(), { id: 'mkt-undo' });
      this.el.replaceChildren(
        h('div', { className: 'bar' }, h('h2', {}, t('ui.set')), h('span', {}, kit.profiles.current.name), h('label', {}, t('ui.scope') + ' ', h('select', { id: 'mkt-scope', on: { onchange: (e) => { this.scope = e.target.value; this.draw(); } } }, ...Object.entries(parts).map(([k, v]) => h('option', { value: k, selected: k === this.scope }, v)))), h('span', { className: 'sp' }), this.undoBtn, b(t('ui.resetAll'), () => { this.undo.push({ scope: this.scope, all: 1, s: JSON.stringify(kit.settings.snapshot('*')) }); this.lastKey = null; kit.settings.reset(null, '*'); this.fill(); }, { id: 'mkt-reset' }), this.onExit && b(t('tune.done'), () => this.onExit(), { id: 'mkt-done', className: 'go' })),
        h('div', { className: 'bar' }, ...groups.map((g) => { const e = b(t('group.' + g), () => { this.tab = g; this.sel = 0; this.trail = []; this.draw(); }, { className: g === this.tab ? 'on' : '' }); e.dataset.tab = g; return e; })),
        h('div', { className: 'two' },
          h('div', { className: 'try' }, this.cv, this.liveText, this.score, h('div', { className: 'bar' }, this.testBtn, b(t('ui.recenter'), () => { this.center(); this.trail = []; }), this.tab === 'steer' && b(t('tune.nowL'), () => this.lock(-1), { id: 'mkt-lockl' }), this.tab === 'steer' && b(t('tune.nowR'), () => this.lock(1), { id: 'mkt-lockr' }), this.tab === 'power' && b(t('tune.now0'), () => this.full(false)), this.tab === 'power' && b(t('tune.now100'), () => this.full(true), { id: 'mkt-full' })), h('p', { className: 'dim' }, this.pad ? t('tune.hint') : t('tune.nopad')), this.pad && ['steer', 'power'].includes(this.tab) && h('p', { className: 'dim' }, t('tune.hint.' + this.tab))),
          h('div', {}, P && h('div', { className: 'bar' }, ...['fine', 'normal', 'quick'].map((k) => { const e = b(t('tune.' + k), () => this.many({ ...normal, ...P[k] })); e.dataset.preset = k; return e; })), ...this.list.map((s, i) => this.row(s, i))))); this.fill();
    }
    row(s, i) {
      const t = this.t, num = s.type === 'number', o = {}, act = (f) => () => { this.sel = i; f(); }; o.back = h('button', { className: 'back', on: { onclick: act(() => { this.many({ [s.key]: null }); }) } }, t('ui.reset'));
      if (num) { const a = { min: s.min, max: s.max, step: s.step, 'aria-label': s.label }; o.range = h('input', { type: 'range', ...a, on: { oninput: (e) => { this.sel = i; this.put(s.key, +e.target.value); } } }); o.num = h('input', { type: 'number', ...a, on: { onchange: (e) => { this.sel = i; if (e.target.value !== '' && Number.isFinite(+e.target.value)) this.put(s.key, +e.target.value); else this.fill(); } } }); }
      else o.box = h('input', { type: 'checkbox', 'aria-label': s.label, on: { onchange: (e) => { this.sel = i; this.put(s.key, e.target.checked); } } });
      o.el = h('div', { className: 'set' }, h('span', {}, s.label), num ? o.back : h('span', { className: 'bar', style: 'margin:0' }, o.back, o.box), num && h('div', { className: 'ctl' }, h('button', { 'aria-label': s.label + ' −', on: { onclick: act(() => this.step(s, -1)) } }, '−'), o.range, h('button', { 'aria-label': s.label + ' +', on: { onclick: act(() => this.step(s, 1)) } }, '+'), o.num, h('i', {}, s.unit))); o.el.dataset.set = s.key; o.s = s; this.rows.set(s.key, o); return o.el;
    }
    fill(scroll) {
      let i = 0; for (const o of this.rows.values()) { const v = this.value(o.s), mine = this.kit.settings.has(o.s.key, this.scope); if (o.box) o.box.checked = v; else { o.range.value = v; if (document.activeElement !== o.num || !scroll) o.num.value = +(+v).toFixed(3); } o.el.classList.toggle('mine', mine); o.back.style.visibility = mine ? 'visible' : 'hidden'; o.el.classList.toggle('sel', i === this.sel); if (scroll && i === this.sel) o.el.scrollIntoView({ block: 'nearest' }); i++; }
      this.undoBtn.disabled = !this.undo.length;
    }

    // ── 即時試 ──
    get angle() { const p = this.pad; return p ? p.motion.steerAngle : this.mouse; }
    get steer() { const p = this.pad; return p ? p.motion.steer : steerOut(this.T, this.mouse); }
    begin() { this.test = { k: this.tab, t: -3, e: [], n: 0, at: { x: 0, y: 0 }, hold: 0, want: 0.6, from: performance.now() }; this.trail = []; this.score.textContent = ''; this.testBtn.textContent = this.t('tune.stop'); this.next(); }
    stop(done) {
      const q = this.test; this.test = null; this.testBtn.textContent = this.t('tune.test.' + this.tab); if (!done || !q) return; const n = q.k === 'aim' ? mean(q.e) : mean(q.e) * 100, txt = this.t('tune.score.' + q.k, { n: n.toFixed(q.k === 'aim' ? 2 : 1) }), old = this.best[q.k];
      this.score.textContent = `${txt}${old == null ? this.t('tune.low') : this.t('tune.last', { n: old.toFixed(q.k === 'aim' ? 2 : 1) })}`; this.best[q.k] = n;
    }
    next() { const q = this.test; if (q.k === 'aim') { const o = q.at; do q.at = { x: Math.random() * 1.6 - 0.8, y: Math.random() * 1.4 - 0.7 }; while (Math.hypot(q.at.x - o.x, q.at.y - o.y) < 0.5); } if (q.k === 'power') { let w; do w = [0.2, 0.35, 0.5, 0.65, 0.8, 1][Math.floor(Math.random() * 6)]; while (w === q.want); q.want = w; q.from = performance.now(); } }
    line(t) { return 0.5 * Math.sin(t * 0.9) + 0.3 * Math.sin(t * 2.1 + 1) + 0.15 * Math.sin(t * 3.7 + 2); } // 有大彎也有小修正
    frame(dt) {
      const k = this.held; if (k) { k.t += dt; if (k.t > k.at) { k.at += 0.05; this.step(this.list[this.sel], k.n * (k.t > 1.6 ? 5 : 1)); } } // 按住：先等一下，再連續加減，越久越快
      const c = this.cv.getContext('2d'); c.setTransform(2, 0, 0, 2, 0, 0); c.clearRect(0, 0, W, H); c.lineWidth = 2; c.font = '15px sans-serif'; this.clock = (this.clock || 0) + dt; const q = this.test; if (q) q.t += dt;
      if (this.tab === 'steer') this.drawSteer(c, q, dt); else if (this.tab === 'aim') this.drawAim(c, q, dt); else if (this.tab === 'power') this.drawPower(c, q); else this.drawLog(c);
      if (q && q.t < 0) { c.fillStyle = '#ffe45c'; c.font = '900 70px sans-serif'; c.textAlign = 'center'; c.fillText(Math.ceil(-q.t), W / 2, H / 2 + 24); c.textAlign = 'left'; }
    }
    drawSteer(c, q, dt) { // 左：追線；右：角度→輸出的曲線
      const T = this.T, a = this.angle, v = this.steer, w = 340, x = (s) => 20 + (s + 1) / 2 * (w - 40), y0 = 230, time = q ? Math.max(0, q.t) : this.clock; c.strokeStyle = '#4a3480'; c.strokeRect(20, 10, w - 40, H - 20);
      c.strokeStyle = '#7df9ff'; c.lineWidth = 5; c.beginPath(); for (let y = 10; y < H - 10; y += 6) c.lineTo(x(this.line(time + (y0 - y) / 110)), y); c.stroke();
      this.trail.push({ x: v, t: time }); while (this.trail.length > 60 || this.trail[0] && this.trail[0].t > time) this.trail.shift(); c.strokeStyle = '#ffe45c88'; c.lineWidth = 3; c.beginPath(); for (const p of this.trail) { const y = y0 + (time - p.t) * 110; if (y < H - 10) c.lineTo(x(p.x), y); } c.stroke(); c.fillStyle = '#ffe45c'; c.beginPath(); c.arc(x(v), y0, 9, 0, 7); c.fill();
      if (q && q.t > 0) { q.e.push(Math.abs(v - this.line(q.t))); if (q.t > 15) this.stop(true); }
      const gx = 370, gw = 250, gy = 25, gh = 250, R = Math.max(T.steerL, T.steerR, Math.abs(a)) * 1.15, px = (d) => gx + (d / R + 1) / 2 * gw, py = (o) => gy + (1 - o) / 2 * gh; c.lineWidth = 1; c.strokeStyle = '#4a3480'; c.strokeRect(gx, gy, gw, gh); c.beginPath(); c.moveTo(px(0), gy); c.lineTo(px(0), gy + gh); c.moveTo(gx, py(0)); c.lineTo(gx + gw, py(0)); c.stroke();
      c.strokeStyle = '#5cffb0'; c.lineWidth = 3; c.beginPath(); for (let i = 0; i <= 120; i++) { const d = (i / 60 - 1) * R; c.lineTo(px(d), py(steerOut(T, d))); } c.stroke(); c.fillStyle = '#ffe45c'; c.beginPath(); c.arc(px(a), py(v), 7, 0, 7); c.fill(); c.fillStyle = '#cbb8ff'; c.fillText(`${T.steerL.toFixed(1)}°`, gx, H - 6); c.textAlign = 'right'; c.fillText(`${T.steerR.toFixed(1)}°`, gx + gw, H - 6); c.textAlign = 'left';
      this.liveText.textContent = this.t('tune.angle', { a: a.toFixed(1), o: (v * 100).toFixed(1) });
    }
    drawAim(c, q, dt) {
      const p = this.pad, m = p ? p.motion.aim : { x: clamp(this.mouse / 60, -1, 1), y: 0 }, x = (v) => W / 2 + v * (W / 2 - 24), y = (v) => H / 2 - v * (H / 2 - 24); c.strokeStyle = '#4a3480'; c.lineWidth = 1; c.beginPath(); c.moveTo(W / 2, 0); c.lineTo(W / 2, H); c.moveTo(0, H / 2); c.lineTo(W, H / 2); c.stroke();
      if (q) { const on = Math.hypot(x(m.x) - x(q.at.x), y(m.y) - y(q.at.y)) < 22; c.fillStyle = on ? '#5cffb0' : '#e8405e'; c.beginPath(); c.arc(x(q.at.x), y(q.at.y), 20, 0, 7); c.fill(); if (q.t > 0) { q.hold = on ? q.hold + dt : 0; if (q.hold > 0.25) { q.hold = 0; const now = q.t; q.e.push(now - (q.was || 0)); q.was = now; if (q.e.length >= 10) this.stop(true); else this.next(); } } }
      this.trail.push(m); if (this.trail.length > 40) this.trail.shift(); c.strokeStyle = '#ffe45c66'; c.lineWidth = 3; c.beginPath(); for (const s of this.trail) if ('y' in s) c.lineTo(x(s.x), y(s.y)); c.stroke(); c.strokeStyle = '#ffe45c'; c.beginPath(); c.arc(x(m.x), y(m.y), 11, 0, 7); c.stroke(); c.fillStyle = '#ffe45c'; c.beginPath(); c.arc(x(m.x), y(m.y), 3, 0, 7); c.fill();
      this.liveText.textContent = `X ${(m.x * 100).toFixed(1)}%　Y ${(m.y * 100).toFixed(1)}%`;
    }
    drawPower(c, q) { // 橫軸是多快，綠線是換算成的力道，黃點是最近幾下
      const T = this.T, l = this.swings, last = l[l.length - 1], R = Math.max(T.powerMax * 1.2, ...l.map((s) => s.peak * 1.05)), x = (s) => 30 + s / R * (W - 60), y = (p) => 255 - p * 215; c.strokeStyle = '#4a3480'; c.lineWidth = 1; for (const p of [0, 0.25, 0.5, 0.75, 1]) { c.beginPath(); c.moveTo(30, y(p)); c.lineTo(W - 30, y(p)); c.stroke(); }
      c.strokeStyle = '#5cffb0'; c.lineWidth = 3; c.beginPath(); for (let i = 0; i <= 150; i++) c.lineTo(x(R * i / 150), y(powerOut(T, R * i / 150))); c.stroke(); l.forEach((s, i) => { c.globalAlpha = 0.25 + 0.75 * (i + 1) / l.length; c.fillStyle = '#ffe45c'; c.beginPath(); c.arc(x(s.peak), y(powerOut(T, s.peak)), i === l.length - 1 ? 10 : 6, 0, 7); c.fill(); }); c.globalAlpha = 1;
      c.fillStyle = '#cbb8ff'; c.textAlign = 'center'; for (const v of [T.powerMin, T.powerMax]) c.fillText(`${Math.round(v)}°/s`, x(v), 285); c.textAlign = 'left';
      if (q && q.t > 0) { c.strokeStyle = '#ff8a9c'; c.setLineDash([10, 6]); c.beginPath(); c.moveTo(30, y(q.want)); c.lineTo(W - 30, y(q.want)); c.stroke(); c.setLineDash([]); if (last && last.at > q.from && performance.now() - last.at > 550) { q.e.push(Math.abs(powerOut(T, last.peak) - q.want)); if (q.e.length >= 6) this.stop(true); else this.next(); } }
      const s = last ? this.t('tune.swing', { s: Math.round(last.peak), p: Math.round(powerOut(T, last.peak) * 100) }) : this.t('tune.swingme'); this.liveText.textContent = this.test ? `${this.t('tune.want', { n: Math.round(this.test.want * 100) })}　${s}` : s;
    }
    drawLog(c) { this.logs.forEach((l, i) => { c.globalAlpha = 1 - i * 0.12; c.fillStyle = i ? '#cbb8ff' : '#ffe45c'; c.font = `${i ? 20 : 28}px sans-serif`; c.fillText(l.name, 30, 50 + i * 36); if (l.power != null) { c.fillStyle = '#5cffb0'; c.fillRect(330, 34 + i * 36, l.power * 260, 18); } }); c.globalAlpha = 1; const p = this.pad; this.liveText.textContent = p ? this.t('ui.dps', { n: Math.round(p.motion.speed) }) : ''; if (!this.logs.length && p) { c.fillStyle = '#cbb8ff'; c.font = '22px sans-serif'; c.fillText(this.t('tune.swingme'), 30, 60); } }
  }
  Tuner.TABS = TABS; MotionKit.Tuner = Tuner;
})(typeof window !== 'undefined' ? window : globalThis);
// ── lab.js ──
// 動作實驗室：接手把 → 選動作 → 每個動作錄幾次 → 隨機出題驗收 → 報告。new MotionKit.Lab(元素, kit) 就能嵌進任何網頁
(function (root) {
  'use strict';
  const MotionKit = root.MotionKit, BODIES = Object.keys(MotionKit.BODY);
  // 名稱與說明都在 i18n.js：act.<id>、tip.<id>。builtin：內建判定應該出現的事件，用來比較內建和自錄哪個準
  const A = (id, icon, x = {}) => ({ id, icon, part: 'hand', kind: 'move', ...x }), leg = { part: 'leg' };
  const ACTIONS = {
    swing: [A('swingLeft', '⬅️', { builtin: 'swing:left' }), A('swingRight', '➡️', { builtin: 'swing:right' }), A('chop', '⬇️', { builtin: 'swing:down' }), A('rise', '⬆️', { builtin: 'swing:up' })],
    box: [A('jab', '👊', { builtin: 'punch' }), A('hook', '↪️'), A('uppercut', '🥊')],
    pose: [A('flat', '➖', { kind: 'pose' }), A('high', '🙌', { kind: 'pose' }), A('low', '🧍', { kind: 'pose' }), A('lift', '🤲')],
    ball: [A('bowl', '🎳', { builtin: 'throw' }), A('forehand', '🎾'), A('backhand', '🏓'), A('serve', '🏐', { builtin: 'swing:down' }), A('shoot', '🏀'), A('draw', '🏹')],
    leg: [A('frontKick', '🦵', { ...leg, builtin: 'kick:front' }), A('sideKick', '🦿', { ...leg, builtin: 'kick:side' }), A('jump', '⏫', { ...leg, builtin: 'jump' }), A('hopLeft', '↙️', { ...leg, builtin: 'hop:-1' }), A('hopRight', '↘️', { ...leg, builtin: 'hop:1' }), A('squat', '🏋️', { ...leg, builtin: 'squat' })],
    beat: [A('jog', '🏃', { kind: 'rhythm', part: 'any', target: 150 }), A('pedal', '🚴', { ...leg, kind: 'rhythm', target: 60 })],
  };
  const CSS = `.mk{position:absolute;inset:0;overflow:auto;background:#0e0726f2;color:#fff;font:16px/1.6 "Microsoft JhengHei UI","PingFang TC",sans-serif;text-align:left;padding:18px 26px;box-sizing:border-box}.mk *{box-sizing:border-box}.mk h2{margin:0;font-size:26px;color:#ffe45c}.mk h3{margin:14px 0 6px;font-size:18px;color:#7df9ff}.mk p{margin:4px 0}.mk button,.mk select,.mk input{font:inherit;color:#fff;background:#3a2468;border:2px solid #7a5ab8;border-radius:10px;padding:5px 14px}.mk button{font-weight:700;cursor:pointer}.mk button:hover,.mk :focus-visible{border-color:#ffe45c;outline:none}.mk button:disabled{opacity:.4;cursor:default}.mk .go{background:#e8405e;border-color:#ff8a9c}.mk .row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}.mk .row{justify-content:flex-start}.mk .stage .row{justify-content:center}.mk .foot{position:sticky;bottom:-18px;background:#0e0726;padding:12px 0;margin-top:10px;border-top:1px solid #4a3480}.mk .sp{flex:1}.mk .chip{background:#24154a}.mk .chip.on{background:#2c7a5c;border-color:#5cffb0}.mk .pad{display:grid;grid-template-columns:auto auto auto 1fr;gap:4px 14px;align-items:center;background:#24154a;border-radius:12px;padding:10px 14px;margin:8px 0}.mk .bar{height:10px;border-radius:6px;background:#0b0520;overflow:hidden}.mk .bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#7df9ff,#ffe45c)}.mk .live{color:#ffe45c;font-variant-numeric:tabular-nums}.mk .stage{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:10px}.mk .stage .icon{font-size:110px;line-height:1.1}.mk .stage .t{font-size:44px;font-weight:900;color:#ffe45c}.mk .stage .s{font-size:26px}.mk .stage.now .s{color:#5cffb0;font-weight:900}.mk .dots{font-size:28px;letter-spacing:6px}.mk table{border-collapse:collapse;width:100%}.mk td,.mk th{padding:6px 10px;border-bottom:1px solid #4a3480;text-align:left}.mk .ok{color:#5cffb0}.mk .mid{color:#ffe45c}.mk .bad{color:#ff8a9c}.mk .msg{color:#ffb8a0;min-height:1.6em}`;
  const h = (tag, o = {}, ...kids) => { const e = document.createElement(tag); for (const k in o) if (k === 'on') Object.assign(e, o[k]); else if (k in e) e[k] = o[k]; else e.setAttribute(k, o[k]); e.append(...kids.filter((x) => x != null && x !== false)); return e; };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), mean = (a) => (a.length ? a.reduce((p, q) => p + q) / a.length : 0), all = Object.values(ACTIONS).flat();

  class Lab {
    constructor(el, kit, { onExit } = {}) {
      this.kit = kit; this.onExit = onExit; this.reps = 5; this.tests = 5; this.picked = new Set(['swingLeft', 'swingRight', 'chop', 'jab']); this.custom = []; this.results = {}; this.saw = [];
      if (!document.getElementById('mk-css')) document.head.append(h('style', { id: 'mk-css', textContent: CSS })); this.el = h('div', { className: 'mk' }); el.append(this.el);
      this.t = kit.t; this.view = 'home'; this.off = kit.on('*', (e) => this.event(e)); this.loadCustom(); this.home(); this.timer = setInterval(() => this.live(), 80);
    }
    destroy() { this.stop = true; if (this.now) this.now.cancel(); if (this.tuner) this.tuner.destroy(); clearInterval(this.timer); this.off(); this.el.remove(); }
    nameOf(a) { return a.name || this.t('act.' + a.id); } tipOf(a) { return a.name ? this.t('ui.own') : this.t('tip.' + a.id); }
    draw() { if (this.view !== 'set') this.home(); } // 手感設定自己會更新
    loadCustom() { this.custom = Object.entries(this.kit.gestures.items).map(([k, g]) => [k.slice(k.indexOf(':') + 1), g]).filter(([id]) => !all.some((a) => a.id === id)).map(([id, g]) => A(id, '✨', { name: g.label, kind: g.kind, part: g.part.startsWith('leg') ? 'leg' : 'hand' })); this.custom = this.custom.filter((a, i, l) => l.findIndex((b) => b.id === a.id) === i); }
    beep(f = 880, d = 0.09, v = 0.15) { try { const c = this.ac ||= new AudioContext(), o = c.createOscillator(), g = c.createGain(); c.resume(); o.frequency.value = f; g.gain.setValueAtTime(v, c.currentTime); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + d); o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + d); } catch { /* 沒有聲音也能用 */ } }
    event(e) {
      if (['connect', 'disconnect', 'profile', 'locale'].includes(e.type)) { if (e.type === 'profile') this.loadCustom(); if (!this.busy) this.draw(); return; }
      if (e.type === 'error') { this.say(this.t('ui.openFail', { pad: e.pad.name, e: e.error.message })); return; }
      if (['segment', 'opening', 'button', 'stroke', 'force', 'nav', 'settings'].includes(e.type)) return; const tag = e.type + (e.dir != null ? ':' + e.dir : ''); if (this.busy) this.saw.push(tag); if (e.pad) e.pad.labLast = e.type === 'gesture' || e.type === 'pose' ? `${this.labelOf(e.name, e.label)}${e.score ? ' ' + Math.round(e.score * 100) + '%' : ''}` : (has(this.t, 'say.' + tag) || has(this.t, 'say.' + e.type) || e.pad.labLast);
    }
    labelOf(id, label) { const a = this.action(id); return a ? this.nameOf(a) : label || id; }
    say(s) { this.note = s; const m = this.el.querySelector('.msg'); if (m) m.textContent = s; }
    get pads() { return [...this.kit.pads.values()].filter((p) => p.ready !== false); }
    padFor(a) { const l = this.pads.filter((p) => p.body), hand = l.filter((p) => !p.leg), legs = l.filter((p) => p.leg), main = hand.find((p) => p.body === this.side) || hand.find((p) => p.body === 'rightHand') || hand[0]; return a.part === 'leg' ? legs[0] : a.part === 'any' ? legs[0] || main : main; }
    action(id) { return [...all, ...this.custom].find((a) => a.id === id); }

    home() {
      if (this.tuner) { this.tuner.destroy(); this.tuner = null; this.el.style.padding = ''; } this.busy = false; this.view = 'home'; const kit = this.kit, P = kit.profiles, t = this.t;
      if (!this.pads.some((p) => p.body)) this.pads.forEach((p, i) => kit.assign(p, { body: ['rightHand', 'leftHand', 'rightThigh', 'leftThigh'][i] || 'rightHand' }));
      const name = h('input', { value: P.current.name, maxLength: 20, 'aria-label': t('ui.name'), size: 10, on: { onchange: (e) => { P.rename(P.current.id, e.target.value); this.home(); } } }), file = h('input', { type: 'file', accept: '.json', hidden: true, on: { onchange: async (e) => { try { P.use(P.import(await e.target.files[0].text())); this.say(t('ui.imported')); } catch (x) { this.say(t('ui.importFail', { e: x.message })); } } } });
      const chip = (a) => { const b = h('button', { className: 'chip' + (this.picked.has(a.id) ? ' on' : ''), title: this.tipOf(a), disabled: !this.padFor(a), on: { onclick: () => { if (!this.picked.delete(a.id)) this.picked.add(a.id); this.home(); } } }, `${a.icon} ${this.nameOf(a)}${this.known(a) ? ' ✔' : ''}`); b.dataset.act = a.id; return b; };
      const mine = h('input', { placeholder: t('ui.customName'), maxLength: 12, 'aria-label': t('ui.customName') }), part = h('select', { 'aria-label': t('ui.part') }, h('option', { value: 'hand' }, t('ui.hand')), h('option', { value: 'leg' }, t('ui.leg')));
      const n = [...this.picked].filter((id) => this.action(id) && this.padFor(this.action(id))).length, sides = this.pads.filter((p) => p.body && !p.leg);
      this.el.replaceChildren(h('div', { className: 'row' }, h('h2', {}, t('ui.title')), h('span', { className: 'sp' }), h('label', {}, '🌐 ', h('select', { id: 'mk-lang', 'aria-label': t('ui.lang'), on: { onchange: (e) => { kit.locale = e.target.value; } } }, ...Object.entries(MotionKit.locales).map(([k, v]) => h('option', { value: k, selected: k === kit.locale }, v)))), h('button', { id: 'mk-set', on: { onclick: () => this.tuning() } }, '🎚️ ' + t('ui.set')), this.onExit && h('button', { id: 'mk-exit', on: { onclick: () => this.onExit() } }, t('ui.exit'))),
        h('p', { className: 'msg', role: 'status' }, this.note || ''),
        h('div', { className: 'row' }, h('b', {}, t('ui.profile')), h('select', { 'aria-label': t('ui.pick'), on: { onchange: (e) => P.use(e.target.value) } }, ...P.list.map((p) => h('option', { value: p.id, selected: p.current }, p.name))), name, h('button', { on: { onclick: () => P.use(P.create()) } }, t('ui.new')), h('button', { on: { onclick: () => download(`motionkit-${P.current.name}.json`, P.export()) } }, t('ui.export')), h('button', { on: { onclick: () => file.click() } }, t('ui.import')), file),
        h('h3', {}, t('ui.s1')), ...this.pads.map((p) => this.padCard(p)), h('div', { className: 'row' }, h('button', { className: this.pads.length ? '' : 'go', on: { onclick: () => kit.connect().catch((e) => this.say(t('ui.connectFail', { e: e.message }))) } }, this.pads.length ? t('ui.more') : t('ui.connect')), sides.length > 1 && h('span', {}, t('ui.side')), sides.length > 1 && h('select', { 'aria-label': t('ui.side'), on: { onchange: (e) => { this.side = e.target.value; this.home(); } } }, ...sides.map((p) => h('option', { value: p.body, selected: p === this.padFor({ part: 'hand' }) }, t('body.' + p.body))))),
        h('h3', {}, t('ui.s2')), ...Object.entries(ACTIONS).map(([g, l]) => h('p', { className: 'row' }, h('span', {}, t('cat.' + g)), ...l.map(chip))), h('p', { className: 'row' }, h('span', {}, t('ui.custom')), ...this.custom.map(chip), mine, part, h('button', { on: { onclick: () => { const v = mine.value.trim().replace(/[:<>]/g, ''); if (!v || this.action(v)) return this.say(v ? t('ui.dup') : t('ui.noname')); this.custom.push(A(v, '✨', { name: v, part: part.value })); this.picked.add(v); this.home(); } } }, t('ui.add'))),
        h('div', { className: 'row foot' }, h('b', {}, t('ui.s3')), h('button', { className: 'go', id: 'mk-start', disabled: !n, on: { onclick: () => this.run(true) } }, t('ui.start', { a: this.reps, b: this.tests, n })), h('button', { id: 'mk-test', disabled: !n, on: { onclick: () => this.run(false) } }, t('ui.testOnly')), Object.keys(this.results).length > 0 && h('button', { on: { onclick: () => this.report() } }, t('ui.last')), h('span', {}, t('ui.safe')))); this.live(); // 馬上填好手把資訊，不然那兩行晚一點才出現，整頁會跳，連點會點歪
    }
    key(a) { const p = this.padFor(a); return p && this.kit.key(p, a.id); }
    known(a) { const k = this.key(a); return !!k && this.kit.gestures.has(k); }
    padCard(p) {
      const kit = this.kit, t = this.t, sel = h('select', { 'aria-label': t('ui.which'), on: { onchange: (e) => { kit.assign(p, { body: e.target.value }); this.home(); } } }, ...BODIES.map((k) => h('option', { value: k, selected: p.body === k }, t('body.' + k))));
      const who = h('select', { 'aria-label': t('ui.whose'), on: { onchange: (e) => kit.assign(p, { player: +e.target.value }) } }, ...[1, 2, 3, 4].map((n) => h('option', { value: n, selected: p.player === n }, t('ui.nth', { n }))));
      p.labBar = h('i'); p.labText = h('span', { className: 'live' }); p.labLink = h('span', { style: 'grid-column:1/-1;opacity:.75;font-size:14px' }); return h('div', { className: 'pad' }, h('b', {}, `${p.leg ? '🦵' : '🎮'} ${t('pad.' + p.kind)}${p.battery == null ? '' : '　' + t('ui.battery', { n: p.battery * 25 })}`), h('span', {}, sel, ' ', who), h('button', { on: { onclick: () => this.calibrate(p) } }, kit.calOf(p) ? t('ui.recal') : t('ui.cal')), p.labText, h('div', { className: 'bar', style: 'grid-column:1/-1' }, p.labBar), p.labLink);
    }
    live() {
      if (this.busy) return; const t = this.t; if (this.view === 'set') return;
      for (const p of this.pads) {
        if (!p.labBar) continue; const m = p.motion, n = Math.round; p.labBar.style.width = Math.min(100, m.speed / 12) + '%';
        p.labText.textContent = `${p.leg ? t('ui.live.leg', { a: n(p.leg.angle), c: n(p.leg.cadence) }) : t('ui.live.hand', { p: n(m.pitchAbs), r: n(m.rollAbs), c: n(m.cadence) })}　${t('ui.dps', { n: n(m.speed) })}　${p.labLast || ''}`;
        const k = p.link; if (k && k.rate) p.labLink.textContent = t('ui.link', { r: n(k.rate), l: (k.loss * 100).toFixed(1), g: n(k.gap) });
      }
    }

    // 手感設定是獨立的元件（tuner.js），這裡只是放進來
    tuning(tab) { this.view = 'set'; this.el.replaceChildren(); this.el.style.padding = 0; this.tuner = new MotionKit.Tuner(this.el, this.kit, { tab, onExit: () => this.home() }); }

    show(a, state, sub, dots = '') { this.el.replaceChildren(h('div', { className: 'stage' + (state === 'go' ? ' now' : '') }, h('div', {}, this.title), h('div', { className: 'icon' }, a.icon), h('div', { className: 't' }, this.nameOf(a)), h('div', { className: 's' }, sub), h('div', { className: 'dots' }, dots), h('p', {}, this.tipOf(a)), h('p', { className: 'msg', role: 'status' }, this.now && this.now.note || ''), h('div', { className: 'row' }, h('button', { on: { onclick: () => { this.skip = true; if (this.now) this.now.cancel(); } } }, this.t('ui.skip')), h('button', { on: { onclick: () => { this.stop = true; if (this.now) this.now.cancel(); } } }, this.t('ui.end'))))); }
    // 錄 count 次；每次回傳感測摘要、內建判定、原始資料（給開發者調整用）
    async take(a, pad, count, save) {
      const out = []; let raw = [], beat; pad.rawTap = (acc, g) => { if (raw.length < 1600) raw.push([...acc, ...g].map((v) => Math.round(v * 1000) / 1000)); };
      const mode = pad.leg && a.id === 'pedal'; if (mode) pad.leg.mode = 'pedal'; const rates = [];
      try {
        await this.kit.record(pad, a.id, { label: this.nameOf(a), kind: a.kind, count, seconds: 8, save, onState: (st, r, v) => {
          this.now = r; const dots = '●'.repeat(r.taken.length) + '○'.repeat(Math.max(0, count - r.taken.length)); clearInterval(beat);
          if (st === 'take') { out.push({ value: v, saw: [...new Set(this.saw)], raw, rate: rates.length ? mean(rates.slice(rates.length >> 1)) : 0 }); if (pad.rumble) pad.rumble(220, 0.5, 70); this.beep(1320); return; }
          if (st === 'go') { raw = []; this.saw = []; if (pad.rumble) pad.rumble(300, 0.6, 90); this.beep(990); if (a.kind === 'rhythm') beat = setInterval(() => { this.beep(660, 0.05); rates.push(pad.leg ? (mode ? pad.leg.rpm : pad.leg.cadence) : pad.motion.cadence); }, 60000 / a.target); }
          this.show(a, st, this.t(st === 'go' ? a.kind === 'pose' ? 'ui.hold' : a.kind === 'rhythm' ? 'ui.beat' : 'ui.do' : st === 'rest' ? 'ui.restNow' : 'ui.ok'), dots);
        } }); return out;
      } finally { clearInterval(beat); pad.rawTap = null; if (mode) pad.leg.mode = 'stand'; this.now = null; }
    }
    async run(record) {
      const list = [...this.picked].map((id) => this.action(id)).filter((a) => a && this.padFor(a)); this.busy = true; this.stop = false; this.note = '';
      const res = {}, one = async (a, n, save) => { this.skip = false; try { return await this.take(a, this.padFor(a), n, save); } catch { return null; } };
      if (record) for (const [i, a] of list.entries()) { if (this.stop) break; this.title = this.t('ui.recN', { i: i + 1, n: list.length }); const r = await one(a, a.kind === 'rhythm' ? 1 : this.reps, a.kind !== 'rhythm'); if (r) (res[a.id] ||= { a, takes: [], tests: [] }).takes = r; }
      const quiz = []; for (const a of list) if (a.kind !== 'rhythm' && this.known(a)) for (let i = 0; i < this.tests; i++) quiz.push(a); else if (a.kind === 'rhythm' && !record) quiz.push(a); for (let i = quiz.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [quiz[i], quiz[k]] = [quiz[k], quiz[i]]; }
      const drop = new Set(); for (const [i, a] of quiz.entries()) {
        if (this.stop) break; if (drop.has(a.id)) continue; this.quiz = true; this.title = this.t('ui.testN', { i: i + 1, n: quiz.length }); const r = await one(a, 1, false); if (!r) { if (this.skip) drop.add(a.id); continue; }
        const s = res[a.id] ||= { a, takes: [], tests: [] }; if (a.kind === 'rhythm') { s.takes = r; continue; } const p = this.padFor(a), part = this.kit.part(p), set = this.kit.gesturesOf(p), loose = this.kit.settings.get('gesture', p), c = a.kind === 'pose' ? set.pose(r[0].value, part, loose) : set.classify(r[0].value, part, undefined, loose), got = c && c.name.slice(c.name.indexOf(':') + 1); s.tests.push({ ...r[0], got }); this.show(a, 'rest', got === a.id ? this.t('ui.right') : got ? this.t('ui.wrong', { x: this.labelOf(got, c.label) }) : this.t('ui.missed')); this.beep(got === a.id ? 1320 : 220, 0.15); await wait(450);
      }
      this.busy = false; if (Object.keys(res).length) { this.results = res; this.report(); } else this.home();
    }
    summary() {
      return Object.values(this.results).map(({ a, takes, tests }) => { const every = [...takes, ...tests], v = every.map((r) => r.value), wrong = {}; for (const t of tests) if (t.got !== a.id) { const k = t.got ? this.labelOf(t.got) : MISS; wrong[k] = (wrong[k] || 0) + 1; }
        const m = a.kind === 'move'; return { id: a.id, name: this.nameOf(a), kind: a.kind, tests: tests.length, hits: tests.filter((t) => t.got === a.id).length, wrong, builtin: a.builtin ? every.filter((r) => r.saw.includes(a.builtin)).length / (every.length || 1) : null, speed: m ? mean(v.map((s) => s.speed)) : null, acc: m ? mean(v.map((s) => s.acc)) : null, angle: m ? mean(v.map((s) => s.angle)) : null, saturated: m ? v.filter((s) => s.sat).length / (v.length || 1) : null, rate: a.kind === 'rhythm' ? every[0] && every[0].rate : null, target: a.target }; });
    }
    report() {
      this.busy = false; this.view = 'report'; const t = this.t, rows = this.summary(), pc = (x) => (x == null ? '—' : Math.round(x * 100) + '%'), num = (x, u) => (x == null ? '—' : `${u === 'g' ? x.toFixed(1) : Math.round(x)}${u}`), cls = (x) => (x >= 0.9 ? 'ok' : x >= 0.7 ? 'mid' : 'bad');
      const advice = (r) => { if (r.kind === 'rhythm') { const e = Math.abs(r.rate - r.target) / r.target; return t(e < 0.08 ? 'adv.beat' : r.rate ? 'adv.off' : 'adv.none'); } if (!r.tests) return t('adv.untested'); const k = r.hits / r.tests; return t(k >= 0.9 ? 'adv.good' : k >= 0.7 ? 'adv.fair' : Object.keys(r.wrong)[0] === MISS ? 'adv.vary' : 'adv.alike'); };
      this.el.replaceChildren(h('div', { className: 'row' }, h('h2', {}, t('ui.report', { n: this.kit.profiles.current.name })), h('span', { className: 'sp' }), h('button', { id: 'mk-export', on: { onclick: () => download(`yeshi-lab-${stamp()}.json`, JSON.stringify(this.data())) } }, t('ui.exportReport')), h('button', { className: 'go', on: { onclick: () => this.home() } }, t('ui.back'))),
        h('p', {}, t('ui.reportInfo')),
        h('table', {}, h('tr', {}, ...['name', 'hit', 'wrong', 'builtin', 'angle', 'speed', 'acc', 'sat', 'advice'].map((k) => h('th', {}, t('col.' + k)))), ...rows.map((r) => { const k = r.tests ? r.hits / r.tests : null; return h('tr', {}, h('td', {}, r.name), h('td', { className: k == null ? '' : cls(k) }, r.kind === 'rhythm' ? `${Math.round(r.rate || 0)}／${r.target}` : r.tests ? `${r.hits}／${r.tests}` : '—'), h('td', {}, Object.entries(r.wrong).map(([n, c]) => `${n === MISS ? t('ui.missed').slice(2) : n}×${c}`).join('、') || '—'), h('td', { className: r.builtin == null ? '' : cls(r.builtin) }, pc(r.builtin)), h('td', {}, num(r.angle, '°')), h('td', {}, r.speed == null ? '—' : t('ui.dps', { n: Math.round(r.speed) })), h('td', {}, num(r.acc, 'g')), h('td', {}, pc(r.saturated)), h('td', {}, advice(r))); })));
    }
    data() { return { type: 'motionkit-lab', v: 1, sdk: MotionKit.version, saved: new Date().toISOString(), ua: navigator.userAgent, pads: this.pads.map((p) => ({ kind: p.kind, body: p.body, grip: p.grip, cal: this.kit.calOf(p), settings: this.kit.settings.all(p), link: p.link, sensor: p.sensor })), summary: this.summary(), actions: Object.values(this.results).map(({ a, takes, tests }) => ({ id: a.id, name: this.nameOf(a), kind: a.kind, part: a.part, takes: takes.map((t) => ({ saw: t.saw, raw: t.raw })), tests: tests.map((t) => ({ got: t.got, saw: t.saw, raw: t.raw })) })) }; }
    calibrate(pad) {
      this.busy = true; const t = this.t, s = this.kit.calibrate(pad), draw = () => { const st = s.step, key = t(pad.leg ? 'key.leg' : pad.kind === 'L' ? 'key.L' : 'key.R'); this.el.replaceChildren(h('div', { className: 'stage' + (s.resting ? '' : ' now') }, h('div', {}, t('ui.calStep', { b: t('body.' + pad.body), n: s.index + 1 })), h('div', { className: 'icon' }, s.resting ? '🔄' : st.icon), h('div', { className: 't' }, s.resting ? st.prep : st.title), h('div', { className: 's' }, s.resting ? t('ui.calRest') : st.pose || st.id === 'try' ? t('ui.calPress', { k: key }) : t(st.swing ? 'ui.calSwing' : 'ui.calAuto')), h('p', { className: 'msg', role: 'status' }, s.note), h('div', { className: 'row' }, h('button', { on: { onclick: () => s.confirm() } }, t('ui.next')), h('button', { on: { onclick: () => s.cancel() } }, t('ui.cancel'))))); };
      s.onChange = draw; s.onDone = (r) => { this.busy = false; this.note = r ? t('ui.calDone') : ''; this.home(); }; draw();
    }
  }
  const MISS = '-', has = (t, k) => { const s = t(k); return s === k ? '' : s; }; // MISS：沒認出來
  const stamp = () => new Date().toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-');
  function download(name, text) { const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); }
  Lab.ACTIONS = ACTIONS; MotionKit.Lab = Lab;
})(typeof window !== 'undefined' ? window : globalThis);
return window.MotionKit;
})();
export { MotionKit };
export default MotionKit;
