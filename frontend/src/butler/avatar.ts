// 管家头像：返回一段自带动画的 SVG 字符串，地图标记和 v-html 共用。
// 体积感靠同一个轮廓叠几层颜色，不用渐变和 clipPath，所以整段没有任何 id，
// 同一页放多少个头像都不会互相覆盖。

import type { ButlerMood, ButlerShape } from '@/types/butler'

export const BUTLER_SHAPES: ButlerShape[] = ['circle', 'squircle', 'drop', 'star', 'cloud', 'leaf']

/** 和后端 butler_service.py 的 _COLORS 是同一组；key 对应文案 butler.profile.colors.{key} */
export const BUTLER_COLORS: { key: string; value: string }[] = [
  { key: 'coral', value: '#e5705f' },
  { key: 'amber', value: '#e0a11b' },
  { key: 'moss', value: '#3fa66b' },
  { key: 'teal', value: '#17a2a2' },
  { key: 'blue', value: '#3f7fe0' },
  { key: 'violet', value: '#8a6fd8' },
  { key: 'rose', value: '#d9679c' },
  { key: 'slate', value: '#5f7894' },
]

const FALLBACK_COLOR = '#3f7fe0'
const INK = '#1d2b3a'

interface Body {
  path: string
  /** 描边宽度，用来把尖角磨圆 */
  round: number
  /** 两眼中点 */
  face: [number, number]
  /** 单只眼睛离中点多远 */
  gap: number
  /** 高光位置 */
  shine: [number, number]
  /** 耳朵、呆毛、叶柄这类长在身体后面的小零件 */
  back?: (color: string, dark: string) => string
  /** 盖在身体上的纹路 */
  front?: (dark: string) => string
  feet: boolean
}

const BODIES: Record<ButlerShape, Body> = {
  circle: {
    path: 'M50 14A37 37 0 1 1 50 88A37 37 0 1 1 50 14Z',
    round: 3,
    face: [50, 49],
    gap: 13,
    shine: [29, 30],
    back: (_color, dark) =>
      `<path d="M50 17C49 10 53 5 60 6M50 17C49 12 45 9 40 11" fill="none" stroke="${dark}" stroke-width="4.5" stroke-linecap="round"/>`,
    feet: true,
  },
  squircle: {
    path: 'M50 14C77 14 87 24 87 51C87 78 77 88 50 88C23 88 13 78 13 51C13 24 23 14 50 14Z',
    round: 3,
    face: [50, 49],
    gap: 13.5,
    shine: [27, 29],
    back: (color, dark) =>
      `<circle cx="25" cy="18" r="10.5" fill="${dark}"/><circle cx="75" cy="18" r="10.5" fill="${dark}"/>` +
      `<circle cx="25" cy="16.5" r="9" fill="${color}"/><circle cx="75" cy="16.5" r="9" fill="${color}"/>`,
    feet: true,
  },
  drop: {
    path: 'M56 7C56 22 84 33 84 55A34 34 0 1 1 16 55C16 35 46 27 56 7Z',
    round: 5,
    face: [50, 55],
    gap: 12.5,
    shine: [29, 41],
    feet: true,
  },
  star: {
    path:
      'M50 15L59.4 26.8Q64.4 33.2 72 36L86.1 41.3L77.8 53.8Q73.3 60.6 73 68.7L72.3 83.7L57.8 79.7' +
      'Q50 77.5 42.2 79.7L27.7 83.7L27 68.7Q26.7 60.6 22.2 53.8L13.9 41.3L28 36Q35.6 33.2 40.6 26.8Z',
    round: 13,
    face: [50, 50],
    gap: 12,
    shine: [43, 25],
    feet: false,
  },
  cloud: {
    path: 'M27 85A19 19 0 0 1 21 50A17 17 0 0 1 45 29A20 20 0 0 1 80 39A25 25 0 0 1 75 85Z',
    round: 4,
    face: [51, 56],
    gap: 13,
    shine: [55, 31],
    feet: true,
  },
  leaf: {
    path: 'M86 11C46 8 13 27 13 59C13 77 26 88 44 88C74 88 91 52 86 11Z',
    round: 5,
    face: [47, 54],
    gap: 12.5,
    shine: [30, 36],
    back: (_color, dark) =>
      `<path d="M26 78C20 84 15 87 8 89" fill="none" stroke="${dark}" stroke-width="5.5" stroke-linecap="round"/>`,
    front: (dark) =>
      `<path d="M80 17C73 22 68 27 64 33M74 21L63 20M75 21L76 32" fill="none" stroke="${dark}" stroke-width="2.4" stroke-linecap="round" opacity=".45"/>`,
    feet: true,
  },
}

export function butlerSvg(
  p: { shape: ButlerShape; color: string },
  mood: ButlerMood,
  size: number
): string {
  // 结果会进 v-html 和地图标记，颜色不合格式就换掉，绝不原样拼进去
  const color = /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : FALLBACK_COLOR
  const px = Math.min(512, Math.max(12, Math.round(Number(size) || 48)))
  const body = BODIES[p.shape] ?? BODIES.circle
  const dark = mix(color, '#14233a', 0.32)
  const light = mix(color, '#ffffff', 0.2)
  const moving = !prefersReducedMotion()
  const small = px < 44

  const outline = (fill: string, transform = '') =>
    `<path d="${body.path}" fill="${fill}" stroke="${fill}" stroke-width="${body.round}" stroke-linejoin="round"${transform}/>`

  const feet = body.feet
    ? `<ellipse cx="38" cy="91" rx="9" ry="5" fill="${dark}"/><ellipse cx="62" cy="91" rx="9" ry="5" fill="${dark}"/>`
    : ''

  const figure =
    feet +
    (body.back ? body.back(color, dark) : '') +
    outline(dark) +
    outline(color, ' transform="translate(50 48) scale(.96 .95) translate(-50 -50)"') +
    outline(light, ' opacity=".6" transform="translate(46 45) scale(.72 .68) translate(-50 -50)"') +
    `<ellipse rx="7" ry="3.8" fill="#fff" opacity=".6" transform="translate(${body.shine[0]} ${body.shine[1]}) rotate(-38)"/>` +
    (body.front ? body.front(dark) : '') +
    face(body, mood, moving ? blinkSeconds(p.shape, color) : 0, small)

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${px}" height="${px}" ` +
    `aria-hidden="true" focusable="false" style="display:block;overflow:visible">` +
    `<g${POSE[mood] ?? ''}>${moving ? bodyMotion(mood) : ''}${figure}</g>` +
    extras(mood, dark, moving) +
    `</svg>`
  )
}

// ---------- 表情 ----------

const POSE: Record<ButlerMood, string> = {
  idle: '',
  happy: '',
  think: ' transform="rotate(-6 50 92)"',
  sleep: ' transform="translate(50 94) scale(1.03 .94) translate(-50 -94)"',
}

function face(body: Body, mood: ButlerMood, blink: number, small: boolean): string {
  const [cx, cy] = body.face
  const g = body.gap
  // 小尺寸把五官放大一点，不然 32px 时眼睛糊成一团
  const zoom = small ? 1.16 : 1
  const at = (x: number, y: number, inner: string) => `<g transform="translate(${x} ${y})">${inner}</g>`
  const line = (d: string, width: number) =>
    `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`
  const cheeks = (opacity: number) =>
    `<ellipse cx="${-g - 8}" cy="11" rx="5.5" ry="3.4" fill="#ff6f7d" opacity="${opacity}"/>` +
    `<ellipse cx="${g + 8}" cy="11" rx="5.5" ry="3.4" fill="#ff6f7d" opacity="${opacity}"/>`

  let parts: string
  if (mood === 'happy') {
    const arc = line('M-7.5 3.5Q0 -8.5 7.5 3.5', 4.8)
    parts =
      cheeks(0.6) +
      at(-g, 0, arc) +
      at(g, 0, arc) +
      `<path d="M-9 9H9C9 18 4.5 22.5 0 22.5S-9 18 -9 9Z" fill="#6b2337"/>` +
      `<path d="M-5 18.6Q0 14.4 5 18.6Q3 22 0 22T-5 18.6Z" fill="#ff8f94"/>`
  } else if (mood === 'sleep') {
    const arc = line('M-7.5 -.5Q0 7 7.5 -.5', 4.4)
    parts = cheeks(0.35) + at(-g, 2, arc) + at(g, 2, arc) + `<ellipse cx="0" cy="15.5" rx="3.2" ry="3.8" fill="#6b2337"/>`
  } else if (mood === 'think') {
    // 眼珠往右上看，一边眉毛挑起来，嘴巴撇着
    parts =
      at(-g, 0, eyeball(2.8, -3.6, blink, false)) +
      at(g, 0, eyeball(2.8, -3.6, blink, false)) +
      at(-g, -13.5, line('M-6 1.5L6 0', 3.2)) +
      at(g, -16.5, line('M-6 1Q0 -4 6 -.5', 3.2)) +
      line('M-3 16.5L6.5 13.5', 3.4)
  } else {
    parts =
      cheeks(0.3) +
      at(-g, 0, eyeball(0, 0.6, blink, true)) +
      at(g, 0, eyeball(0, 0.6, blink, true)) +
      line('M-5 13.5Q0 18.5 5 13.5', 3.2)
  }
  return `<g transform="translate(${cx} ${cy}) scale(${zoom})">${parts}</g>`
}

/** 眼白加眼珠；blink 是眨眼周期（秒），0 表示不动 */
function eyeball(lookX: number, lookY: number, blink: number, wander: boolean): string {
  const lid = blink
    ? `<animateTransform attributeName="transform" type="scale" dur="${blink}s" begin="-1s" repeatCount="indefinite" ` +
      `values="1 1;1 1;1 .08;1 1;1 1;1 .08;1 1;1 1" keyTimes="0;.44;.46;.485;.86;.88;.905;1"/>`
    : ''
  const glance =
    blink && wander
      ? `<animateTransform attributeName="transform" type="translate" dur="${(blink * 2.3).toFixed(2)}s" repeatCount="indefinite" ` +
        `values="0 0;0 0;2.8 -.6;2.8 -.6;0 0;0 0;-2.8 .4;-2.8 .4;0 0;0 0" keyTimes="0;.2;.22;.32;.34;.6;.62;.72;.74;1"/>`
      : ''
  return (
    `<g>${lid}<ellipse rx="8.8" ry="10.2" fill="#fff"/>` +
    `<g>${glance}<ellipse cx="${lookX}" cy="${lookY}" rx="5.3" ry="6.6" fill="${INK}"/>` +
    `<circle cx="${lookX + 1.8}" cy="${lookY - 2.6}" r="2" fill="#fff"/></g></g>`
  )
}

function bodyMotion(mood: ButlerMood): string {
  if (mood === 'happy') {
    return (
      `<animateTransform attributeName="transform" type="translate" dur=".5s" repeatCount="4" ` +
      `calcMode="spline" keyTimes="0;.5;1" keySplines=".2 .7 .4 1;.6 0 .8 .3" values="0 0;0 -9;0 0"/>`
    )
  }
  if (mood === 'sleep') {
    // 打呼时肚子一起一伏；additive 叠在趴着的姿势上
    return (
      `<animateTransform attributeName="transform" type="translate" additive="sum" dur="3.4s" repeatCount="indefinite" ` +
      `calcMode="spline" keyTimes="0;.5;1" keySplines=".4 0 .6 1;.4 0 .6 1" values="0 0;0 1.6;0 0"/>`
    )
  }
  return ''
}

/** 身体外面的小动静：高兴的火花、想事情的气泡、睡觉的 z */
function extras(mood: ButlerMood, dark: string, moving: boolean): string {
  if (mood === 'happy') {
    return (
      `<path d="M11 22L4 15M6 34H-2M89 22L96 15M94 34H102" fill="none" stroke="#f29a2e" stroke-width="4.6" stroke-linecap="round"/>`
    )
  }
  if (mood === 'think') {
    const dots = [77, 85, 93]
      .map((x, i) => {
        const pulse = moving
          ? `<animate attributeName="opacity" values=".25;1;.25" dur="1.2s" begin="${(i * 0.2).toFixed(1)}s" repeatCount="indefinite"/>`
          : ''
        return `<circle cx="${x}" cy="11" r="2.7" fill="${INK}">${pulse}</circle>`
      })
      .join('')
    return (
      `<circle cx="73" cy="27" r="3.6" fill="#fff" stroke="${dark}" stroke-width="2"/>` +
      `<rect x="68" y="0" width="34" height="22" rx="11" fill="#fff" stroke="${dark}" stroke-width="2.4"/>${dots}`
    )
  }
  if (mood === 'sleep') {
    return zed(76, 17, 1, dark, moving, 0) + zed(88, 1, 1.35, dark, moving, 0.9)
  }
  return ''
}

function zed(x: number, y: number, scale: number, dark: string, moving: boolean, delay: number): string {
  const d = 'M0 0H9L0 10H9'
  const breathe = moving
    ? `<animate attributeName="opacity" values=".25;1;1;.25" dur="2.8s" begin="${delay}s" repeatCount="indefinite"/>`
    : ''
  return (
    `<g transform="translate(${x} ${y}) scale(${scale})"><g>${breathe}` +
    `<path d="${d}" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="${d}" fill="none" stroke="${dark}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></g></g>`
  )
}

// ---------- 小工具 ----------

/** 每个管家眨眼快慢不一样，一排站着才不会齐刷刷一起眨 */
function blinkSeconds(shape: ButlerShape, color: string): number {
  let h = 0
  for (const ch of shape + color) h = (h * 31 + ch.charCodeAt(0)) % 997
  return 5 + (h % 30) / 10
}

function mix(hex: string, target: string, amount: number): string {
  const read = (s: string, i: number) => parseInt(s.slice(i, i + 2), 16)
  return (
    '#' +
    [1, 3, 5]
      .map((i) => Math.round(read(hex, i) * (1 - amount) + read(target, i) * amount))
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
  )
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
