// MotionKit 型別
export type Body = 'leftHand' | 'rightHand' | 'leftThigh' | 'rightThigh';
export type Vec3 = [number, number, number];
export type ButtonName = 'A' | 'B' | 'X' | 'Y' | 'up' | 'down' | 'left' | 'right' | 'L' | 'R' | 'ZL' | 'ZR' | 'SL' | 'SR' | 'plus' | 'minus' | 'lstick' | 'rstick' | 'home' | 'capture';

/** 手把發出的事件都帶這些欄位 */
export interface PadEvent { pad: Pad; body: Body | null; player: number }
export interface EventMap {
  connect: { pad: Pad };
  disconnect: { pad: Pad };
  opening: { pad: Pad };
  error: { pad: Pad; error: Error };
  profile: { profile: ProfileInfo };
  /** 細部設定改了 */
  settings: {};
  locale: { locale: string };
  /** 揮。出手的瞬間就送，所以 power（0～1）是推估整下會到多大力；約 0.06 秒後的 force 才是實際值。back：揮完順勢收手，多半該忽略。x、y 是揮的角度（單位向量，右、上為正） */
  swing: PadEvent & { dir: 'left' | 'right' | 'up' | 'down'; power: number; x: number; y: number; back?: true };
  /** 揮到最快、剛開始慢下來的那一刻：整下實際的力道 power 0～1、peak 最快的角速度（度／秒）。每個 swing 接著一個，拿來補特效、修正球速 */
  force: PadEvent & { dir: 'left' | 'right' | 'up' | 'down'; power: number; peak: number; x: number; y: number; back?: boolean };
  /** 往下敲。lane：起手時指向左、中、右；x、y：打到的當下指哪裡，跟 motion.aim 同單位 */
  hit: PadEvent & { lane: number; x: number; y: number; power: number };
  /** 往前拋、丟 */
  throw: PadEvent & { power: number };
  /** 出拳。pitch：這一拳比置中時抬高幾度，往下打是負的 */
  punch: PadEvent & { power: number; pitch: number };
  /** 一次揮動收尾：x 右為正、y 上為正，peak 是最快的角速度（度／秒），twist 是手腕轉了多少度，flick 是揮最快那段手腕甩多快（度／秒，順時針為正），swung 表示這一下有送出 swing。比 swing 晚約 0.1 秒，不要拿它的時間判時機 */
  stroke: PadEvent & { x: number; y: number; peak: number; twist: number; flick: number; power: number; swung: boolean };
  /** 跑步的一步。綁腿的只看得到自己那條腿，所以 n 是 2；手拿的沒有 n */
  step: PadEvent & { n?: number };
  jump: PadEvent;
  /** 左右跳：-1 左、1 右 */
  hop: PadEvent & { dir: -1 | 1; v: number };
  squat: PadEvent;
  stand: PadEvent;
  kick: PadEvent & { dir: 'front' | 'side'; angle: number; speed: number; power: number };
  /** 踩了一圈。要先設 pad.leg.mode = 'pedal' */
  pedal: PadEvent & { rpm: number };
  /** 認出自錄動作。score 0～1 是有多像 */
  gesture: PadEvent & { name: string; label: string; score: number; power: number; speed: number; acc: number; duration: number };
  /** 擺出自錄姿勢並停住／離開姿勢 */
  pose: PadEvent & { name: string; label: string; angle: number };
  poseend: PadEvent & { name: string };
  button: PadEvent & { name: ButtonName; down: boolean };
  /** 通用按鍵：confirm＝A／ZR／→／ZL，back＝B／↓，trigger／release＝ZR／ZL 按下／放開 */
  confirm: PadEvent; back: PadEvent; trigger: PadEvent; release: PadEvent; menu: PadEvent; recenter: PadEvent; mark: PadEvent;
  nav: PadEvent & { dir?: -1 | 1; dy?: -1 | 1 };
  /** 切出一段動作的原始特徵，想自己做辨識時用 */
  segment: { pad: Pad; segment: Segment };
}
export type AnyEvent = { [K in keyof EventMap]: { type: K } & EventMap[K] }[keyof EventMap];

export interface Segment { f: Float32Array; w: number; a: number; dur: number; speed: number; acc: number; angle: number; sat: boolean }
export interface Motion {
  /** 重力反方向在手把上的方向；還沒收到資料時是 null */
  readonly up: Vec3 | null;
  /** 角速度，度／秒 */
  readonly speed: number;
  /** 前端朝上為正，度 */
  readonly pitchAbs: number;
  /** 右側下沉為正，度 */
  readonly rollAbs: number;
  /** 準心：x 會慢慢飄，用 recenter() 歸零 */
  readonly aim: { x: number; y: number };
  /** 方向盤轉了幾度，右轉為正（還沒套死區與曲線） */
  readonly steerAngle: number;
  /** 方向盤 -1～1，已套用死區、曲線、平滑 */
  readonly steer: number;
  /** 每分鐘步數 */
  readonly cadence: number;
}
export interface Leg {
  /** 'pedal' 是踩踏，這時不判跑跳蹲踢 */
  mode: 'stand' | 'pedal';
  readonly angle: number;
  readonly cadence: number;
  readonly rpm: number;
  readonly squat: boolean;
}
export interface Pad {
  readonly kind: 'L' | 'R' | 'Pro';
  readonly name: string;
  readonly n: number;
  readonly mac?: string;
  body: Body | null;
  player: number;
  grip: 'up' | 'side';
  /** 0～4，還不知道時是 null */
  battery: number | null;
  /** 按住的鍵 */
  held: ButtonName[];
  stick: [number, number];
  motion: Motion;
  /** 指定成腿時才有 */
  leg: Leg | null;
  /** 連線品質，約每 2 秒更新 */
  readonly link: Link;
  rumble(freq?: number, amp?: number, ms?: number): void;
  /** 照節奏震，可以用 MotionKit.HAPTICS.cut(力道) 等現成的 */
  haptic(steps: HapticStep[], gain?: number): void;
  /** 持續的低聲震動：每格呼叫，停止呼叫就停 */
  hum(freq: number, amp: number, high?: number, highAmp?: number): void;
  /** 每筆取樣的軌跡，畫面用它補間和預測 */
  readonly track: Track;
  light(bits: number): Promise<void>;
}

/** [毫秒, 低頻 Hz, 低頻強度, 高頻 Hz, 高頻強度] */
export type HapticStep = [number, number, number, number, number];
export interface Track {
  /** 指定時間點的方向與方向盤；lead 是再往前預測幾毫秒 */
  at(now: number, lead?: number): { d: { x: number; y: number; z: number }; speed: number; steer: number; ahead: number } | null;
  /** 上次拿過之後的新取樣，判定用 */
  take(): { t: number; d: { x: number; y: number; z: number }; speed: number; steer: number }[];
  /** 最新一筆是幾毫秒前的動作 */
  readonly age: number;
}

export interface Link {
  /** 每秒收到幾份報告 */ rate: number;
  /** 掉包比例 0～1 */ loss: number;
  /** 到達時間平均偏差（毫秒） */ jitter: number;
  /** 最長間隔（毫秒） */ gap: number;
  /** 一份報告涵蓋幾毫秒；measured 是 false 時為預設的 15 */ period: number;
  measured: boolean;
  /** 指令重送次數 */ retries: number;
  /** 感測器校正值來源：使用者校正、出廠、預設 */ sensor: 'user' | 'factory' | 'default';
}

export type Part = 'left' | 'right' | 'legL' | 'legR';
export type SettingKey =
  | 'steer' | 'steerL' | 'steerR' | 'steerDead' | 'steerCurve' | 'steerSmooth' | 'steerMax' | 'invertSteer'
  | 'aim' | 'smooth' | 'invertX' | 'invertY' | 'power' | 'powerMin' | 'powerMax' | 'powerCurve'
  | 'swing' | 'throw' | 'hit' | 'punch' | 'step' | 'lean' | 'run' | 'jump' | 'hop' | 'squat' | 'kick' | 'pedal' | 'gesture' | 'gap'
  | 'rumble' | 'predict' | 'stickDead'
  | `on.${'swing' | 'throw' | 'hit' | 'punch' | 'step' | 'jump' | 'hop' | 'squat' | 'kick' | 'pedal' | 'gesture' | 'pose'}`;
export type SettingValue = number | boolean | null;
export interface SettingInfo { key: SettingKey; group: string; on: 'hand' | 'leg' | 'any'; type: 'number' | 'boolean'; min?: number; max?: number; step?: number; unit?: string; def: SettingValue; label: string; groupLabel: string }
/** where：不給或 'all'＝全身共用；部位；或一支手把（用它的部位與身分） */
export interface Settings {
  schema(part?: Part | 'all'): SettingInfo[];
  /** null 代表沒設定，用校正值 */
  get(key: SettingKey, where?: Part | 'all' | Pad): SettingValue;
  all(where?: Part | 'all' | Pad): Record<SettingKey, SettingValue>;
  has(key: SettingKey, where?: Part | 'all' | Pad): boolean;
  /** 馬上生效並存檔。超出範圍會夾住，型別不對會丟錯 */
  set(key: SettingKey, value: number | boolean, where?: Part | 'all' | Pad): boolean;
  /** where 是 '*' 時連各部位一起清 */
  reset(key?: SettingKey | null, where?: Part | 'all' | '*' | Pad): boolean;
  snapshot(where?: Part | 'all' | '*' | Pad): object;
  restore(snapshot: object, where?: Part | 'all' | '*' | Pad): boolean;
  /** 這個遊戲的預設手感；玩家改過的優先 */
  defaults(values: Partial<Record<SettingKey, number | boolean>>): boolean;
}

export interface ProfileInfo { id: string; name: string }
export interface Profiles {
  readonly list: (ProfileInfo & { current: boolean })[];
  readonly current: ProfileInfo;
  /** 新增但不切換，回傳 id */
  create(name?: string): string;
  use(id: string): boolean;
  rename(id: string, name: string): void;
  /** 至少會留一個 */
  remove(id: string): boolean;
  /** 你的遊戲要存的東西。鍵名請加自己的前綴 */
  get<T = unknown>(key: string, fallback?: T): T;
  set(key: string, value: unknown): boolean;
  export(id?: string): string;
  /** 回傳新身分的 id；格式不對會丟錯 */
  import(text: string): string;
}
export interface CalibrationSession {
  readonly pad: Pad;
  readonly step: { id: string; icon: string; title: string; prep?: string; pose?: boolean; swing?: boolean };
  readonly index: number;
  readonly resting: boolean;
  readonly note: string;
  readonly count: number;
  confirm(): void;
  cancel(): void;
  onChange(session: CalibrationSession): void;
  /** 取消時是 null；完成時已經存進身分 */
  onDone(result: object | null): void;
}
export interface RecordOptions {
  label?: string;
  /** move：一次動作；pose：停住的姿勢；rhythm：連續做 seconds 秒，只計時不存範本 */
  kind?: 'move' | 'pose' | 'rhythm';
  count?: number;
  seconds?: number;
  save?: boolean;
  /** rest＝請回到起點、go＝請做動作、take＝收下一次、done＝完成。一呼叫 record 就會先收到 rest */
  onState?(state: 'rest' | 'go' | 'take' | 'done', recorder: { taken: unknown[]; note: string; count: number; cancel(): void }, value?: unknown): void;
}
export interface Options {
  hid?: unknown;
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  /** 存檔鍵的前綴。同一個網址下用同一個前綴的遊戲共用身分 */
  prefix?: string;
  max?: number;
  /** 自動接回允許過的手把，預設 true */
  autoReconnect?: boolean;
  /** 預設語言，例如 'en'。不給就看瀏覽器；玩家選過的優先 */
  locale?: string;
  /** 這個遊戲的預設手感 */
  settings?: Partial<Record<SettingKey, number | boolean>>;
}
export class MotionKit {
  constructor(options?: Options);
  static readonly version: string;
  static readonly NAME: Record<Body, string>;
  static Lab: typeof Lab;
  static readonly HAPTICS: Record<'cut' | 'dull' | 'clang' | 'boom' | 'pick' | 'graze' | 'punch' | 'knock' | 'shot' | 'rattle' | 'crash', (power: number) => HapticStep[]>;
  static Tuner: typeof Tuner;
  /** 語言代碼 → 名稱 */
  static readonly locales: Record<string, string>;
  /** 加語言或改句子；沒寫到的用英文 */
  static addLocale(code: string, table: Record<string, string>, name?: string): void;
  static memoryStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  /** 瀏覽器能不能讀手把（Chrome、Edge 電腦版） */
  readonly supported: boolean;
  readonly pads: Map<unknown, Pad>;
  readonly profiles: Profiles;
  readonly settings: Settings;
  locale: string;
  t(key: string, vars?: Record<string, string | number>): string;
  /** 第幾個玩家用哪個身分（校正、設定、動作）；null＝用目前身分 */
  seat(player: number, profileId: string | null): void;
  /** 跳出選手把的視窗；要在按鈕的 click 裡呼叫 */
  connect(): Promise<Pad[]>;
  assign(pad: Pad, to: { body?: Body | null; player?: number; grip?: 'up' | 'side' }): Pad;
  find(body: Body, player?: number): Pad | null;
  recenter(player?: number): void;
  calibrate(pad: Pad): CalibrationSession;
  record(pad: Pad, name: string, options?: RecordOptions): Promise<unknown[]>;
  /** 這支手把目前認得的自錄動作。range 是這個人錄的時候實際做到的 [最小, 最大]：角度（度）、最快角速度（度／秒）、力度（g）、時間（秒） */
  actions(pad: Pad): { name: string; label: string; kind: 'move' | 'pose'; count: number; range: Record<'angle' | 'speed' | 'acc' | 'duration', [number, number]> | null }[];
  forget(pad: Pad, name: string): boolean;
  on<K extends keyof EventMap>(type: K, fn: (e: { type: K } & EventMap[K]) => void): () => void;
  on(type: '*', fn: (e: AnyEvent) => void): () => void;
  close(): void;
}
/** 動作實驗室畫面。element 要有大小，並設 position: relative 或 absolute */
export class Lab {
  constructor(element: HTMLElement, kit: MotionKit, options?: { onExit?(): void });
  destroy(): void;
}
/** 手感設定畫面：邊試邊調轉向、準心、力道。element 的要求和 Lab 一樣 */
export class Tuner {
  constructor(element: HTMLElement, kit: MotionKit, options?: { tab?: 'steer' | 'aim' | 'power' | 'sense' | 'pad' | 'enable'; onExit?(): void });
  destroy(): void;
}
export default MotionKit;
