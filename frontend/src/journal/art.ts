// 旅行收藏格子盒 —— 36 款统一风格手绘 SVG 小物件与和纸衬底模块
// 约定：所有 SVG 片段均使用 100×100 画布，内部不含任何 <defs> / <filter> / <linearGradient> / id / <text>，
// 多实例同屏零 ID 冲突；待去凹槽由页面唯一 <filter> 按物件轮廓实时压出内阴影。

import type { JournalCategory } from '@/types/butler'

export type PaperKey = 'ai' | 'sakura' | 'matcha' | 'kinari' | 'yamabuki' | 'fuji'

export type ArtKey =
  | 'torii'
  | 'kiyomizu'
  | 'lantern'
  | 'kinkaku'
  | 'rockgarden'
  | 'mogao'
  | 'crescent'
  | 'chedi'
  | 'console'
  | 'whaleshark'
  | 'bamboo'
  | 'castle'
  | 'bridge'
  | 'ema'
  | 'tower'
  | 'tuktuk'
  | 'apsaras'
  | 'camel'
  | 'foxmask'
  | 'fan'
  | 'omamori'
  | 'postcard'
  | 'matcha'
  | 'yudofu'
  | 'takoyaki'
  | 'dango'
  | 'mangorice'
  | 'tomyum'
  | 'coconut'
  | 'skewers'
  | 'seafood'
  | 'coffee'
  | 'ramen'
  | 'artifact'
  | 'bell'
  | 'mountainsea'

export interface ArtDef {
  key: ArtKey
  kind: JournalCategory
  paper: PaperKey
  match: RegExp
  svg: string
}

interface PaperDef {
  c: string
  w: number
  h: number
  body: string
}

const rings = (cx: number, cy: number, c: string, s: string): string =>
  [16.5, 11, 5.5]
    .map((r) => `<circle cx='${cx}' cy='${cy}' r='${r}' fill='${c}' stroke='${s}' stroke-width='1.3'/>`)
    .join('')

const bloom = (cx: number, cy: number, r: number, c: string): string =>
  [0, 72, 144, 216, 288]
    .map((a) => `<circle cx='${cx}' cy='${cy - r * 1.05}' r='${r}' fill='${c}' transform='rotate(${a} ${cx} ${cy})'/>`)
    .join('') + `<circle cx='${cx}' cy='${cy}' r='${r * 0.9}' fill='${c}'/>`

const svgDataUri = (w: number, h: number, body: string): string =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}'>${body}</svg>`
  )}")`

export const PAPERS: Record<PaperKey, PaperDef> = {
  ai: {
    c: '#d3e1f2',
    w: 36,
    h: 18,
    body: [
      [18, 0],
      [0, 9],
      [36, 9],
      [18, 18],
      [0, 27],
      [36, 27],
    ]
      .map(([x, y]) => rings(x, y, '#d3e1f2', '#b4c9e6'))
      .join(''),
  },
  sakura: {
    c: '#f6dcd8',
    w: 44,
    h: 44,
    body:
      bloom(11, 12, 3.6, '#edc1bf') +
      bloom(33, 34, 3.6, '#edc1bf') +
      `<circle cx='32' cy='9' r='1.5' fill='#edc1bf'/><circle cx='10' cy='33' r='1.5' fill='#edc1bf'/>`,
  },
  matcha: {
    c: '#dfe9cd',
    w: 24,
    h: 42,
    body: `<path d='M0 0L12 21L24 0M0 42L12 21L24 42M0 21H24M0 .5H24' fill='none' stroke='#c6d6ab' stroke-width='1.3'/>`,
  },
  kinari: {
    c: '#f3e9d2',
    w: 28,
    h: 28,
    body: `<path d='M0 0h14v14H0zM14 14h14v14H14z' fill='#eaddbd'/>`,
  },
  yamabuki: {
    c: '#f3dfae',
    w: 30,
    h: 30,
    body: `<g fill='none' stroke='#e2c57b' stroke-width='1.3'><circle cx='0' cy='0' r='15'/><circle cx='30' cy='0' r='15'/><circle cx='0' cy='30' r='15'/><circle cx='30' cy='30' r='15'/><circle cx='15' cy='15' r='15'/></g>`,
  },
  fuji: {
    c: '#e3ddf0',
    w: 24,
    h: 24,
    body: `<path d='M0 0h4v24H0zM9 0h2v24H9zM16 0h6v24h-6z' fill='#d3cae7'/>`,
  },
}

const PAPER_STYLE_CACHE: Record<PaperKey, Record<string, string>> = {
  ai: buildPaperStyle('ai'),
  sakura: buildPaperStyle('sakura'),
  matcha: buildPaperStyle('matcha'),
  kinari: buildPaperStyle('kinari'),
  yamabuki: buildPaperStyle('yamabuki'),
  fuji: buildPaperStyle('fuji'),
}

function buildPaperStyle(key: PaperKey): Record<string, string> {
  const p = PAPERS[key]
  return {
    '--jr-paper-c': p.c,
    '--jr-paper-i': svgDataUri(p.w, p.h, p.body),
    '--jr-paper-s': `${p.w}px ${p.h}px`,
    '--jr-paper-s2': `${(p.w * 1.7).toFixed(1)}px ${(p.h * 1.7).toFixed(1)}px`,
  }
}

export function paperVars(key: PaperKey): Record<string, string> {
  return PAPER_STYLE_CACHE[key] ?? PAPER_STYLE_CACHE.kinari
}

export const WOOD_FIBER_URI = svgDataUri(
  60,
  60,
  `<g fill='#cfc3ab' opacity='.55'><rect x='7' y='11' width='5' height='1' rx='.5'/><rect x='38' y='5' width='4' height='1' rx='.5' transform='rotate(40 40 5)'/><rect x='24' y='31' width='6' height='1' rx='.5' transform='rotate(-25 27 31)'/><rect x='49' y='44' width='4' height='1' rx='.5'/><rect x='10' y='50' width='5' height='1' rx='.5' transform='rotate(60 12 50)'/></g>`
)

export const ART_LIST: ArtDef[] = [
  // ==================== 1–13 原有打卡地标 ====================
  {
    key: 'torii',
    kind: 'spot',
    paper: 'ai',
    match: /稻荷|鸟居|鳥居|大社|inari|torii/i,
    svg: `
<path d="M36 90 45.5 61h9L64 90Z" fill="#ddd5c6" stroke="#a2988a" stroke-width="1.4" stroke-linejoin="round"/>
<path d="M40.5 79h19M43 70h14" fill="none" stroke="#a2988a" stroke-width="1.2"/>
<g transform="translate(50 89) scale(.37) translate(-50 -89)" stroke-linejoin="round" stroke-width="4.5">
  <path d="M17.5 89 23 34h9l-3.5 55ZM82.5 89 77 34h-9l3.5 55ZM11 46h78v8H11ZM12 28Q50 33 88 28v8Q50 40 12 36Z" fill="#a23220" stroke="#6b1d11"/>
</g>
<g transform="translate(50 89) scale(.61) translate(-50 -89)" stroke-linejoin="round" stroke-width="3.2">
  <path d="M17.5 89 23 34h9l-3.5 55ZM82.5 89 77 34h-9l3.5 55Z" fill="#c2412b" stroke="#7d2415"/>
  <path d="M11 46h78v8H11ZM12 28Q50 33 88 28v8Q50 40 12 36Z" fill="#c2412b" stroke="#7d2415"/>
  <path d="M5 16Q50 27 95 16l-3 13Q50 36 8 29Z" fill="#33262b" stroke="#33262b"/>
</g>
<rect x="13.5" y="87" width="19" height="6" rx="2.5" fill="#b9b2a6" stroke="#857d72" stroke-width="1.6"/>
<rect x="67.5" y="87" width="19" height="6" rx="2.5" fill="#b9b2a6" stroke="#857d72" stroke-width="1.6"/>
<path d="M22.5 33h9.5L28.8 88H17.5ZM77.5 33H68l3.2 55h11.3Z" fill="#e5513a" stroke="#9c2a19" stroke-width="2.4" stroke-linejoin="round"/>
<path d="M29.3 36l-2.6 51M74.3 36l2.4 51" fill="none" stroke="#bf3a26" stroke-width="2.6" stroke-linecap="round"/>
<path d="M24.8 37.5 21.6 77M71.3 37.5l2.6 39" fill="none" stroke="#ff8d70" stroke-width="1.8" stroke-linecap="round"/>
<path d="M18.2 79h10.9l-.3 9H17.5ZM81.8 79H70.9l.3 9h11.3Z" fill="#33262b" stroke="#33262b" stroke-width="2.4" stroke-linejoin="round"/>
<rect x="10" y="46" width="80" height="8" rx="1.5" fill="#e5513a" stroke="#9c2a19" stroke-width="2.4"/>
<path d="M12.5 48.3h75" fill="none" stroke="#ff8d70" stroke-width="1.6" stroke-linecap="round"/>
<path d="M32.5 46.5h2.6v7h-2.6ZM64.9 46.5h2.6v7h-2.6Z" fill="#9c2a19"/>
<rect x="43.5" y="34.5" width="13" height="12.5" rx="1" fill="#33262b" stroke="#e8b33a" stroke-width="1.5"/>
<path d="M48 38v5.5M52 38v5.5" fill="none" stroke="#e8b33a" stroke-width="1.4" stroke-linecap="round"/>
<path d="M11.5 27.5Q50 33 88.5 27.5l-.5 8.5Q50 40.5 12 36Z" fill="#e5513a" stroke="#9c2a19" stroke-width="2.4" stroke-linejoin="round"/>
<path d="M4.5 15.5Q50 26.5 95.5 15.5L92.5 27Q50 34 7.5 27Z" fill="#33262b" stroke="#33262b" stroke-width="2.4" stroke-linejoin="round"/>
<path d="M9 19Q50 29 91 19" fill="none" stroke="#6d5c63" stroke-width="1.8" stroke-linecap="round"/>`,
  },
  {
    key: 'kiyomizu',
    kind: 'spot',
    paper: 'matcha',
    match: /清水|舞台|悬空寺|吊脚楼|kiyomizu/i,
    svg: `
<path d="M3 93Q8 80 22 82Q36 77 50 83Q66 77 80 82Q93 81 97 93Z" fill="#7fae5c" stroke="#4d7c3a" stroke-width="2.2" stroke-linejoin="round"/>
<path d="M18.5 57h3.6v30h-3.6ZM30.5 57h3.6v30h-3.6ZM42.3 57h3.6v30h-3.6ZM54.1 57h3.6v30h-3.6ZM65.9 57h3.6v30h-3.6ZM77.9 57h3.6v30h-3.6Z" fill="#b57b49" stroke="#74482a" stroke-width="1.2" stroke-linejoin="round"/>
<path d="M15 63.5h70v2.8H15ZM15 71h70v2.8H15ZM15 78.5h70v2.8H15Z" fill="#c98f5b" stroke="#74482a" stroke-width="1.1" stroke-linejoin="round"/>
<rect x="24" y="40" width="52" height="14" fill="#7b5238" stroke="#4f3222" stroke-width="2"/>
<path d="M28 43.5h8v10h-8ZM39 43.5h8v10h-8ZM53 43.5h8v10h-8ZM64 43.5h8v10h-8Z" fill="#f6e7c6"/>
<path d="M32 43.5v10M43 43.5v10M57 43.5v10M68 43.5v10M28 48.5h44" fill="none" stroke="#b79a72" stroke-width="1"/>
<path d="M13 48.5h74M15 48.5v5M24 48.5v5M76 48.5v5M85 48.5v5" fill="none" stroke="#74482a" stroke-width="1.6" stroke-linecap="round"/>
<rect x="10.5" y="53" width="79" height="5" rx="1" fill="#dcaa72" stroke="#74482a" stroke-width="2"/>
<path d="M5 38.5Q24 37 32.5 24h35Q76 37 95 38.5l-4.5 6.5Q50 48.5 9.5 45Z" fill="#5f4c45" stroke="#35282a" stroke-width="2.4" stroke-linejoin="round"/>
<path d="M33.5 27.5h33Q72 35 82 38.5Q50 41.5 18 38.5Q28 35 33.5 27.5Z" fill="#7b665c"/>
<path d="M27 33.5Q50 36 73 33.5M21 37.5Q50 40.5 79 37.5" fill="none" stroke="#5f4c45" stroke-width="1.2"/>
<path d="M36 24 50 12.5 64 24Z" fill="#5f4c45" stroke="#35282a" stroke-width="2.4" stroke-linejoin="round"/>
<path d="M43.5 23.5 50 18l6.5 5.5Z" fill="#f6e7c6"/>
<rect x="29" y="21.8" width="42" height="4.6" rx="1.6" fill="#35282a"/>
<g fill="#a53c1d" stroke="#a53c1d" stroke-width="4" stroke-linejoin="round"><circle cx="10.5" cy="81" r="6.5"/><circle cx="19" cy="76.5" r="6"/><circle cx="22.5" cy="85" r="5.5"/><circle cx="12" cy="88" r="4.5"/></g>
<g fill="#e4673c"><circle cx="10.5" cy="81" r="6.5"/><circle cx="19" cy="76.5" r="6"/><circle cx="22.5" cy="85" r="5.5"/><circle cx="12" cy="88" r="4.5"/></g>
<path d="M6.5 79q2.5-4 6.5-3.5M15.5 74q3-3 6.5-1.5" fill="none" stroke="#f9a876" stroke-width="1.8" stroke-linecap="round"/>
<circle cx="14" cy="84" r="1.3" fill="#f7c46a"/><circle cx="21" cy="81.5" r="1.3" fill="#f7c46a"/><circle cx="24.5" cy="87.5" r="1.1" fill="#f7c46a"/><circle cx="8.5" cy="86" r="1.1" fill="#f7c46a"/>
<g fill="#2f6238" stroke="#2f6238" stroke-width="4" stroke-linejoin="round"><circle cx="80" cy="83.5" r="5.5"/><circle cx="88" cy="78" r="6.5"/><circle cx="91" cy="87" r="5"/></g>
<g fill="#55955a"><circle cx="80" cy="83.5" r="5.5"/><circle cx="88" cy="78" r="6.5"/><circle cx="91" cy="87" r="5"/></g>
<path d="M76.5 81.5q2-3.5 5.5-3M84 75.5q3.5-3.5 7.5-1.5" fill="none" stroke="#93cf8b" stroke-width="1.8" stroke-linecap="round"/>`,
  },
  {
    key: 'lantern',
    kind: 'spot',
    paper: 'sakura',
    match: /八坂|祇园|祇園|灯笼|提灯|ちょうちん|浅草|yasaka|gion|lantern|asakusa/i,
    svg: `
<circle cx="50" cy="62" r="29" fill="#ffd56a" opacity=".42"/>
<path d="M22 28v9M50 28v10M78 28v9" fill="none" stroke="#5b4a44" stroke-width="1.8"/>
<path d="M3.5 9.5Q50 19 96.5 9.5l-3 9.5Q50 26 6.5 19Z" fill="#37292e" stroke="#37292e" stroke-width="2.4" stroke-linejoin="round"/>
<path d="M8 13Q50 21.5 92 13" fill="none" stroke="#6d5c63" stroke-width="1.8" stroke-linecap="round"/>
<rect x="9" y="21.5" width="82" height="7.5" rx="1.5" fill="#e5513a" stroke="#9c2a19" stroke-width="2.4"/>
<path d="M12 24h76" fill="none" stroke="#ff8d70" stroke-width="1.6" stroke-linecap="round"/>
<g stroke-linejoin="round">
  <ellipse cx="22" cy="52" rx="12.5" ry="14" fill="#fffaf0" stroke="#a89a8c" stroke-width="2.2"/>
  <path d="M27 39.5q8 5 7.5 13-.5 8-8 12.5 4-6 4-12.5 0-7-3.5-13Z" fill="#eadfce"/>
  <path d="M10.5 47q11.5 3 23 0M9.8 53q12.2 3 24.4 0M11 59q11 3 22 0" fill="none" stroke="#d6c9b6" stroke-width="1.1"/>
  <path d="M19 45.5v12M24.5 46q3 5.5-.5 11" fill="none" stroke="#2f262b" stroke-width="2.6" stroke-linecap="round"/>
  <rect x="15.5" y="35.5" width="13" height="4.6" rx="1.2" fill="#37292e"/>
  <rect x="16" y="64.5" width="12" height="4.2" rx="1.2" fill="#37292e"/>
  <ellipse cx="78" cy="52" rx="12.5" ry="14" fill="#fffaf0" stroke="#a89a8c" stroke-width="2.2"/>
  <path d="M83 39.5q8 5 7.5 13-.5 8-8 12.5 4-6 4-12.5 0-7-3.5-13Z" fill="#eadfce"/>
  <path d="M66.5 47q11.5 3 23 0M65.8 53q12.2 3 24.4 0M67 59q11 3 22 0" fill="none" stroke="#d6c9b6" stroke-width="1.1"/>
  <path d="M75 45.5v12M80.5 46q3 5.5-.5 11" fill="none" stroke="#2f262b" stroke-width="2.6" stroke-linecap="round"/>
  <rect x="71.5" y="35.5" width="13" height="4.6" rx="1.2" fill="#37292e"/>
  <rect x="72" y="64.5" width="12" height="4.2" rx="1.2" fill="#37292e"/>
</g>
<ellipse cx="50" cy="62" rx="17.5" ry="20" fill="#ffe9a6" stroke="#b98a2e" stroke-width="2.4"/>
<ellipse cx="46" cy="59" rx="10" ry="13" fill="#fff7d6"/>
<path d="M34 54q16 4 32 0M32.8 62q17.2 4 34.4 0M34 70q16 4 32 0" fill="none" stroke="#e3c06a" stroke-width="1.2"/>
<path d="M45 52.5v17M52.5 53q5 8-.5 16M44 60.5h5" fill="none" stroke="#2f262b" stroke-width="3.2" stroke-linecap="round"/>
<rect x="41" y="38" width="18" height="5.5" rx="1.4" fill="#37292e"/>
<rect x="42" y="80.5" width="16" height="5" rx="1.4" fill="#37292e"/>
<path d="M50 85.5v3.5" fill="none" stroke="#9c2a19" stroke-width="1.6"/>
<path d="M47.5 88.5h5l1 7.5h-7Z" fill="#e5513a" stroke="#9c2a19" stroke-width="1.4" stroke-linejoin="round"/>`,
  },
  {
    key: 'kinkaku',
    kind: 'spot',
    paper: 'ai',
    match: /金阁|金閣|鹿苑|水榭|kinkaku|golden pavilion/i,
    svg: `
<ellipse cx="50" cy="90" rx="45" ry="6.5" fill="#9fcbe8" stroke="#5b93c0" stroke-width="2"/>
<path d="M30 90.5h14M50 92.5h17M38 94h8M62 89.5h9" fill="none" stroke="#f3cf63" stroke-width="1.8" stroke-linecap="round"/>
<path d="M12 91q4-1.5 8 0M78 92q4-1.5 8 0" fill="none" stroke="#e4f3fd" stroke-width="1.4" stroke-linecap="round"/>
<rect x="19" y="82" width="62" height="5" rx="1.2" fill="#8c6a4c" stroke="#55402f" stroke-width="2"/>
<rect x="24" y="70" width="52" height="12.5" fill="#fff6e2" stroke="#55402f" stroke-width="2"/>
<path d="M44 71h12v11H44Z" fill="#6b4c38"/>
<path d="M29.5 70.5v11.5M36.5 70.5v11.5M63.5 70.5v11.5M70.5 70.5v11.5M24 75.5h20M56 75.5h20" fill="none" stroke="#8c6a4c" stroke-width="1.3"/>
<rect x="26" y="55" width="48" height="13.5" fill="#f2b632" stroke="#a9700f" stroke-width="2.2"/>
<path d="M27.5 56.5h20v10.5h-20Z" fill="#ffd869"/>
<path d="M33 56v12M40 56v12M47 56v12M53 56v12M60 56v12M67 56v12" fill="none" stroke="#c98c18" stroke-width="1.2"/>
<path d="M20.5 64.5h59M22.5 64.5v4M31 64.5v4M69 64.5v4M77.5 64.5v4" fill="none" stroke="#7d5a26" stroke-width="1.5" stroke-linecap="round"/>
<rect x="19.5" y="67.5" width="61" height="3.6" rx="1" fill="#b98a4e" stroke="#55402f" stroke-width="1.6"/>
<path d="M8.5 49.5Q29 49 37 42.5h26Q71 49 91.5 49.5L87.5 56Q50 58.5 12.5 56Z" fill="#5a4a4f" stroke="#31262b" stroke-width="2.4" stroke-linejoin="round"/>
<path d="M38 44.5h24Q68 49 78 50.5Q50 52.5 22 50.5Q32 49 38 44.5Z" fill="#786870"/>
<rect x="37" y="31.5" width="26" height="11.5" fill="#f2b632" stroke="#a9700f" stroke-width="2.2"/>
<path d="M38.5 33h10.5v8.5H38.5Z" fill="#ffd869"/>
<path d="M41.5 42.5v-5q2.2-3 4.4 0v5ZM54.1 42.5v-5q2.2-3 4.4 0v5Z" fill="#6b4c38"/>
<path d="M48.3 42.5v-6h3.4v6Z" fill="#8a5a17"/>
<path d="M23.5 28Q41 26.5 50 13Q59 26.5 76.5 28L73 33.5Q50 35.5 27 33.5Z" fill="#5a4a4f" stroke="#31262b" stroke-width="2.4" stroke-linejoin="round"/>
<path d="M50 16.5Q57 26.5 68 28.5Q50 30.5 32 28.5Q43 26.5 50 16.5Z" fill="#786870"/>
<path d="M50 13.5V9" fill="none" stroke="#a9700f" stroke-width="1.8"/>
<path d="M44.5 8.5Q47 3.5 50.5 6.5Q53 2.5 57.5 4.5Q55 7 54.5 9.5Q50 11.5 44.5 8.5Z" fill="#f2b632" stroke="#a9700f" stroke-width="1.3" stroke-linejoin="round"/>`,
  },
  {
    key: 'rockgarden',
    kind: 'spot',
    paper: 'kinari',
    match: /龙安|龍安|石庭|枯山水|园林|庭園|ryoan|rock garden|zen garden/i,
    svg: `
<path d="M9.5 38H90.5L98 85H2Z" fill="#f1ebdc" stroke="#a79d88" stroke-width="2.2" stroke-linejoin="round"/>
<path d="M12 43.5h76M10.5 49.5h79M9.5 56h81M8.5 63.5h83M7 71.5h86M5.5 79.5h89" fill="none" stroke="#d3cab6" stroke-width="1.3"/>
<ellipse cx="26" cy="64" rx="19.5" ry="9.5" fill="#f1ebdc" stroke="#d3cab6" stroke-width="1.3"/>
<ellipse cx="26" cy="64" rx="16" ry="7.3" fill="#f1ebdc" stroke="#d3cab6" stroke-width="1.3"/>
<ellipse cx="55" cy="48.5" rx="11.5" ry="5" fill="#f1ebdc" stroke="#d3cab6" stroke-width="1.3"/>
<ellipse cx="77" cy="69" rx="16.5" ry="8.3" fill="#f1ebdc" stroke="#d3cab6" stroke-width="1.3"/>
<ellipse cx="77" cy="69" rx="13.3" ry="6.2" fill="#f1ebdc" stroke="#d3cab6" stroke-width="1.3"/>
<ellipse cx="26" cy="64.5" rx="12.5" ry="5" fill="#86aa55" stroke="#557a36" stroke-width="1.6"/>
<ellipse cx="55" cy="49" rx="7.5" ry="2.8" fill="#86aa55" stroke="#557a36" stroke-width="1.4"/>
<ellipse cx="77" cy="69.5" rx="10.5" ry="4.2" fill="#86aa55" stroke="#557a36" stroke-width="1.6"/>
<path d="M17 64.5 21 51.5l7.5 2.5 4 10.5Z" fill="#6a6570" stroke="#3d3943" stroke-width="1.8" stroke-linejoin="round"/>
<path d="M21 51.5l7.5 2.5-2 5.5-6.5-.5Z" fill="#9a95a0"/>
<path d="M30.5 65.5l3-5 4 1.5 1 3.5Z" fill="#6a6570" stroke="#3d3943" stroke-width="1.6" stroke-linejoin="round"/>
<path d="M51 49.5l3-7 4.5 2 1.5 5Z" fill="#6a6570" stroke="#3d3943" stroke-width="1.6" stroke-linejoin="round"/>
<path d="M54 42.5l4.5 2-1.5 3-4-.5Z" fill="#9a95a0"/>
<path d="M69.5 69.5l3.5-11 7 3 2.5 8Z" fill="#6a6570" stroke="#3d3943" stroke-width="1.8" stroke-linejoin="round"/>
<path d="M73 58.5l7 3-2 4.5-6-.5Z" fill="#9a95a0"/>
<path d="M81 71l4-3.5 4.5 3.5Z" fill="#6a6570" stroke="#3d3943" stroke-width="1.6" stroke-linejoin="round"/>
<path d="M9.5 26H90.5v12H9.5Z" fill="#d19d55" stroke="#8a6230" stroke-width="2.2" stroke-linejoin="round"/>
<path d="M11 29.5h30v3.5H11ZM52 31.5h37v5H52Z" fill="#e4b874"/>
<path d="M18 37q3-4 8-2M60 37.5q5-5 11-1.5M38 27.5q4 2 9 0" fill="none" stroke="#b07f3d" stroke-width="1.4" stroke-linecap="round"/>
<path d="M5 19.5h90l2.5 7H2.5Z" fill="#4c4954" stroke="#2c2a33" stroke-width="2.2" stroke-linejoin="round"/>
<path d="M8 21.5h84" fill="none" stroke="#7c7886" stroke-width="1.6" stroke-linecap="round"/>
<path d="M14 23v3M24 23v3M34 23v3M44 23v3M56 23v3M66 23v3M76 23v3M86 23v3" fill="none" stroke="#2c2a33" stroke-width="1.2"/>
<path d="M2 85h96l1 7.5H1Z" fill="#bd8956" stroke="#76502d" stroke-width="2.2" stroke-linejoin="round"/>
<path d="M4 87.2h92" fill="none" stroke="#e0b17d" stroke-width="1.4" stroke-linecap="round"/>
<path d="M25 88.5v4M50 88.5v4M75 88.5v4" fill="none" stroke="#76502d" stroke-width="1.2"/>`,
  },

  // ==================== 14–18 敦煌 / 西北 & 曼谷地标 ====================
  {
    key: 'mogao',
    kind: 'spot',
    paper: 'yamabuki',
    match: /莫高|千佛|石窟|九层楼|麦积|云冈|龙门|佛洞|洞窟|榆林窟|mogao|grotto|caves/i,
    svg: `
<path d="M7 91V52Q8 41 19 39L32 37v54ZM93 91V53Q92 42 81 40L68 38v53Z" fill="#e6c38c" stroke="#8f6332" stroke-width="2.2" stroke-linejoin="round"/>
<path d="M81 40Q92 42 93 53V91H78Q80 65 76 39Z" fill="#cf9f62"/>
<path d="M12 56q0-6 5-6t5 6v9H12ZM12 75q0-5.5 5-5.5t5 5.5v9H12ZM78 57q0-6 5-6t5 6v9H78ZM78 76q0-5.5 5-5.5t5 5.5v9H78Z" fill="#4f3726" stroke="#8f6332" stroke-width="1.5" stroke-linejoin="round"/>
<rect x="25" y="71" width="50" height="20" fill="#d94e37" stroke="#7d2315" stroke-width="2.2"/>
<path d="M43.5 91V78a6.5 6.5 0 0 1 13 0v13Z" fill="#3a251d" stroke="#7d2315" stroke-width="1.8"/>
<path d="M32 72v18M68 72v18M25 77h50" fill="none" stroke="#9e2f1e" stroke-width="1.6"/>
<path d="M16 70Q31 68.5 36.5 61.5h27Q69 68.5 84 70l-3.5 4.5h-61Z" fill="#3d8676" stroke="#204e44" stroke-width="2.2" stroke-linejoin="round"/>
<path d="M37.5 63.5h25Q67 68 75 69.5H25Q33 68 37.5 63.5Z" fill="#64b09f"/>
<rect x="30" y="49.5" width="40" height="12.5" fill="#e0553c" stroke="#7d2315" stroke-width="2"/>
<path d="M36 52.5h6v7h-6ZM47 52.5h6v7h-6ZM58 52.5h6v7h-6Z" fill="#fff2d6"/>
<path d="M20 48.5Q34 47 39.5 40h21Q66 47 80 48.5l-3.5 4.3h-53Z" fill="#3d8676" stroke="#204e44" stroke-width="2.2" stroke-linejoin="round"/>
<path d="M40.5 42h19Q64 46.5 71 48H29Q36 46.5 40.5 42Z" fill="#64b09f"/>
<rect x="36.5" y="29.5" width="27" height="11" fill="#e0553c" stroke="#7d2315" stroke-width="2"/>
<path d="M42 32h5v6.5h-5ZM53 32h5v6.5h-5Z" fill="#fff2d6"/>
<path d="M25.5 29Q40 27 50 14.5Q60 27 74.5 29L71 33.5H29Z" fill="#3d8676" stroke="#204e44" stroke-width="2.3" stroke-linejoin="round"/>
<path d="M50 17.5Q57 26.5 66 28.5H34Q43 26.5 50 17.5Z" fill="#64b09f"/>
<circle cx="50" cy="12" r="2.8" fill="#f3c13a" stroke="#96680e" stroke-width="1.4"/>
<rect x="4" y="89" width="92" height="5.5" rx="2" fill="#c79e6b" stroke="#7a5329" stroke-width="2"/>`,
  },
  {
    key: 'crescent',
    kind: 'spot',
    paper: 'kinari',
    match: /月牙泉|鸣沙|沙漠|沙丘|绿洲|沙坡头|戈壁|crescent|oasis|dune|desert|gobi/i,
    svg: `
<circle cx="76" cy="21" r="10.5" fill="#ffd76e" stroke="#cc8e22" stroke-width="2"/>
<circle cx="74.5" cy="19.5" r="6.5" fill="#fff3c4"/>
<path d="M4 66Q24 30 48 45Q69 27 96 56V89a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5Z" fill="#efc674" stroke="#966622" stroke-width="2.3" stroke-linejoin="round"/>
<path d="M48 45Q62 56 51 74Q34 86 15 89H91a5 5 0 0 0 5-5V56Q69 27 48 45Z" fill="#d9a148"/>
<path d="M10 60Q26 36 45 45M53 42Q69 32 89 51" fill="none" stroke="#fff0be" stroke-width="2.2" stroke-linecap="round"/>
<path d="M22 71Q45 55 71 71Q51 66 37 74Q27 80 34 86Q18 82 22 71Z" fill="#3fa3b8" stroke="#1f6373" stroke-width="2.2" stroke-linejoin="round"/>
<path d="M28 73Q44 63 62 70Q47 68 35 76Z" fill="#8ae0f0"/>
<path d="M36 80h11M46 76h8" fill="none" stroke="#e4fbff" stroke-width="1.5" stroke-linecap="round"/>
<g stroke-linejoin="round">
  <rect x="61" y="55" width="14" height="9" fill="#d94e37" stroke="#782315" stroke-width="1.7"/>
  <path d="M57 55Q68 47 79 55Z" fill="#463834" stroke="#291f1d" stroke-width="1.8"/>
  <path d="M65 57.5h6v6h-6Z" fill="#fff0cc"/>
</g>
<path d="M17 77q-3-7-1-12M20 79q1-6 4-10M69 75q2-6 6-9" fill="none" stroke="#4f8532" stroke-width="2" stroke-linecap="round"/>`,
  },
  {
    key: 'chedi',
    kind: 'spot',
    paper: 'ai',
    match: /大皇宫|玉佛|卧佛|郑王|黎明寺|四面佛|金塔|佛塔|白塔|大金塔|wat|grand palace|chedi|pagoda|stupa|erawan|arun/i,
    svg: `
<rect x="13" y="84" width="74" height="8" rx="2" fill="#fff8e8" stroke="#8f7852" stroke-width="2.2"/>
<rect x="18" y="77" width="64" height="7.5" rx="1.5" fill="#358f6d" stroke="#1e5943" stroke-width="2"/>
<rect x="23" y="70" width="54" height="7.5" rx="1.5" fill="#d94a38" stroke="#872418" stroke-width="2"/>
<path d="M21 80.5h58" fill="none" stroke="#7ad1ae" stroke-width="1.4"/>
<path d="M19 84V63l4-9 4 9v21ZM73 84V63l4-9 4 9v21Z" fill="#efb938" stroke="#96660e" stroke-width="1.9" stroke-linejoin="round"/>
<path d="M27 70Q30 49 39 42h22Q70 49 73 70Z" fill="#f3be3a" stroke="#96660e" stroke-width="2.3" stroke-linejoin="round"/>
<path d="M53 42h8Q70 49 73 70H59Q59 54 53 42Z" fill="#d4951a"/>
<path d="M33 65Q35 51 41.5 45" fill="none" stroke="#fff0a6" stroke-width="2.6" stroke-linecap="round"/>
<rect x="37" y="36.5" width="26" height="6" rx="2" fill="#f7ca48" stroke="#96660e" stroke-width="2"/>
<path d="M41 36.5L47.5 13h5L59 36.5Z" fill="#f3be3a" stroke="#96660e" stroke-width="2.2" stroke-linejoin="round"/>
<path d="M43 30h14M44.8 24.5h10.4M46.5 19h7" fill="none" stroke="#96660e" stroke-width="1.8" stroke-linecap="round"/>
<path d="M50 13V5.5" fill="none" stroke="#96660e" stroke-width="2.4" stroke-linecap="round"/>
<circle cx="50" cy="7" r="2.6" fill="#ffe98a" stroke="#96660e" stroke-width="1.4"/>
<path d="M31 61h38M29 66h42" fill="none" stroke="#b57b14" stroke-width="1.4"/>`,
  },
  {
    key: 'console',
    kind: 'spot',
    paper: 'fuji',
    match: /任天堂|游戏|遊戲|ゲーム|电玩|动漫|秋叶原|nintendo|game|arcade/i,
    svg: `
<g transform="rotate(-8 50 53)">
  <rect x="6" y="30" width="88" height="46" rx="13" fill="#eef1f5" stroke="#7d8a9d" stroke-width="2.4"/>
  <path d="M19 30h9.5v46H19A13 13 0 0 1 6 63V43A13 13 0 0 1 19 30Z" fill="#4f8fe6" stroke="#2c5fa8" stroke-width="2.4" stroke-linejoin="round"/>
  <path d="M81 30h-9.5v46H81A13 13 0 0 0 94 63V43A13 13 0 0 0 81 30Z" fill="#ea6a5c" stroke="#a83a2e" stroke-width="2.4" stroke-linejoin="round"/>
  <path d="M19 33.5h8M73 33.5h8" fill="none" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round" opacity=".6"/>
  <rect x="32" y="34.5" width="36" height="37" rx="3" fill="#27364d" stroke="#141f30" stroke-width="2"/>
  <path d="M34 66.5h32v3.5H34Z" fill="#5fb36a"/>
  <path d="M50 42l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5-5.8-3.1-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9Z" fill="#f6cf4a"/>
  <path d="M35 37.5h11l-8 11h-3Z" fill="#ffffff" opacity=".14"/>
  <path d="M12.5 46.5H16V43h4v3.5h3.5v4H20V54h-4v-3.5h-3.5Z" fill="#1d2b3a"/>
  <circle cx="18" cy="64.5" r="3.8" fill="#1d2b3a"/>
  <circle cx="85" cy="44.5" r="3.4" fill="#fff6e2" stroke="#a83a2e" stroke-width="1.2"/><circle cx="78.5" cy="50.5" r="3.4" fill="#fff6e2" stroke="#a83a2e" stroke-width="1.2"/>
  <circle cx="82" cy="65" r="3.8" fill="#1d2b3a"/>
</g>`,
  },
  {
    key: 'whaleshark',
    kind: 'spot',
    paper: 'kinari',
    match: /海游|水族|海洋|鲸|鯨|海豚|企鹅|aquarium|kaiyukan|whale|dolphin/i,
    svg: `
<circle cx="92" cy="29" r="3" fill="none" stroke="#6fa3d6" stroke-width="1.6"/><circle cx="85.5" cy="20.5" r="2" fill="none" stroke="#6fa3d6" stroke-width="1.5"/>
<path d="M18 50Q6 42 4.5 26.5Q18 33.5 26 45ZM18 56Q8.5 62 8 74Q19 68.5 25 60Z" fill="#3a6dae" stroke="#234b83" stroke-width="2.2" stroke-linejoin="round"/>
<path d="M42 35Q44 19.5 58 21Q54 28 55.5 34.5Z" fill="#3a6dae" stroke="#234b83" stroke-width="2.2" stroke-linejoin="round"/>
<path d="M13 53Q28 31 58 33Q82 35 95 49Q84 64.5 58 68Q28 71 13 53Z" fill="#4a82c4" stroke="#234b83" stroke-width="2.4" stroke-linejoin="round"/>
<path d="M15.5 55Q30 69.5 58 67Q82 63.5 94 49.8Q80 59.5 56 60.5Q32 61.5 15.5 55Z" fill="#e6f1fc"/>
<path d="M30 42.5q14-6.5 31-4" fill="none" stroke="#8fbbea" stroke-width="2.4" stroke-linecap="round"/>
<g fill="#e6f1fc"><circle cx="27" cy="48.5" r="1.5"/><circle cx="34.5" cy="45" r="1.5"/><circle cx="36" cy="52" r="1.5"/><circle cx="43.5" cy="47.5" r="1.5"/><circle cx="47" cy="54" r="1.5"/><circle cx="52.5" cy="44.5" r="1.5"/><circle cx="57" cy="51" r="1.5"/><circle cx="62" cy="43.5" r="1.5"/><circle cx="66.5" cy="49.5" r="1.5"/><circle cx="72" cy="43" r="1.5"/></g>
<path d="M64.5 60.5Q64 75 51.5 80.5Q54.5 70 54 62.5Z" fill="#3a6dae" stroke="#234b83" stroke-width="2.2" stroke-linejoin="round"/>
<path d="M72.5 53q-2 4 0 7.5M76.5 52q-2 4 0 7.5" fill="none" stroke="#7fa5cf" stroke-width="1.3" stroke-linecap="round"/>
<circle cx="84.5" cy="46" r="2.4" fill="#1d2b3a"/><circle cx="85.3" cy="45.2" r=".8" fill="#fff"/>
<path d="M94 50Q88.5 53 82.5 52.5" fill="none" stroke="#234b83" stroke-width="1.6" stroke-linecap="round"/>`,
  },
  {
    key: 'bamboo',
    kind: 'spot',
    paper: 'kinari',
    match: /竹|岚山|嵐山|bamboo|arashiyama/i,
    svg: `
<ellipse cx="50" cy="90" rx="36" ry="5" fill="#86aa55" stroke="#557a36" stroke-width="1.8"/>
<g transform="translate(6 0) rotate(-6 31 90)">
  <path d="M27 30q-14-11-24-2q13 7 24 2ZM27 49q-11-1-16 9q11-1 16-9Z" fill="#5fa046" stroke="#3a702a" stroke-width="1.6" stroke-linejoin="round"/>
  <path d="M26.5 90V22h9v68Z" fill="#7cb548" stroke="#3a702a" stroke-width="2.2" stroke-linejoin="round"/>
  <path d="M32.8 24v64" fill="none" stroke="#5c973a" stroke-width="2.6"/>
  <path d="M29 25v62" fill="none" stroke="#bfe384" stroke-width="1.6" stroke-linecap="round"/>
  <path d="M24.5 40.5h13M24.5 58.5h13M24.5 75.5h13" fill="none" stroke="#3a702a" stroke-width="3.2" stroke-linecap="round"/>
</g>
<g transform="translate(-7 0) rotate(7 69.5 90)">
  <path d="M73 38q14-9 23 1q-13 6-23-1ZM73 58q10-2 15 8q-10 0-15-8Z" fill="#5fa046" stroke="#3a702a" stroke-width="1.6" stroke-linejoin="round"/>
  <path d="M65.5 90V30h8v60Z" fill="#7cb548" stroke="#3a702a" stroke-width="2.2" stroke-linejoin="round"/>
  <path d="M71 32v56" fill="none" stroke="#5c973a" stroke-width="2.6"/>
  <path d="M68 33v55" fill="none" stroke="#bfe384" stroke-width="1.6" stroke-linecap="round"/>
  <path d="M63.5 46h12M63.5 63h12M63.5 79h12" fill="none" stroke="#3a702a" stroke-width="3.2" stroke-linecap="round"/>
</g>
<path d="M55 16q14-10 25 0q-14 6-25 0ZM45 13q-13-10-23-1q12 7 23 1Z" fill="#5fa046" stroke="#3a702a" stroke-width="1.6" stroke-linejoin="round"/>
<path d="M44.5 90V8h11v82Z" fill="#8cc454" stroke="#3a702a" stroke-width="2.4" stroke-linejoin="round"/>
<path d="M52.3 10v78" fill="none" stroke="#69a640" stroke-width="3"/>
<path d="M47.3 11v76" fill="none" stroke="#cdea96" stroke-width="1.8" stroke-linecap="round"/>
<path d="M42.5 27h15M42.5 47.5h15M42.5 68h15" fill="none" stroke="#3a702a" stroke-width="3.4" stroke-linecap="round"/>`,
  },
  {
    key: 'castle',
    kind: 'spot',
    paper: 'ai',
    match: /城|天守|玉门关|阳关|嘉峪关|关城|长城|城墙|故宫|castle|fort|pass|yumen|yangguan/i,
    svg: `
<path d="M15 93 25 71h50l10 22Z" fill="#aba59b" stroke="#625d55" stroke-width="2.2" stroke-linejoin="round"/>
<path d="M22.5 79h55M19 86h62M34 72v7M50 72v7M66 72v7M28 79v7M42 79v7M58 79v7M72 79v7M36 86v7M50 86v7M64 86v7" fill="none" stroke="#7d776d" stroke-width="1.2"/>
<path d="M27 73.5 20.5 89" fill="none" stroke="#d6d0c5" stroke-width="1.8" stroke-linecap="round"/>
<rect x="27" y="60" width="46" height="11.5" fill="#fffaf0" stroke="#625d55" stroke-width="2"/>
<path d="M32.5 63.5h4.5v5h-4.5ZM42.5 63.5H47v5h-4.5ZM53 63.5h4.5v5H53ZM63 63.5h4.5v5H63Z" fill="#3d4a52"/>
<path d="M14.5 58.5Q31 57 36 50.5h28Q69 57 85.5 58.5L82 63.5H18Z" fill="#4f9080" stroke="#27564c" stroke-width="2.4" stroke-linejoin="round"/>
<path d="M37 52.5h26Q67 56.5 75 58H25Q33 56.5 37 52.5Z" fill="#74b5a4"/>
<rect x="33" y="41.5" width="34" height="9.5" fill="#fffaf0" stroke="#625d55" stroke-width="2"/>
<path d="M34 42.5h32v2.6H34Z" fill="#e8b33a"/>
<path d="M39.5 46.2h4v4h-4ZM48 46.2h4v4h-4ZM56.5 46.2h4v4h-4Z" fill="#3d4a52"/>
<path d="M21.5 40Q36 38.5 40 32.5h20Q64 38.5 78.5 40L75 44.5H25Z" fill="#4f9080" stroke="#27564c" stroke-width="2.4" stroke-linejoin="round"/>
<path d="M41 34.5h18Q62 38 69 39.5H31Q38 38 41 34.5Z" fill="#74b5a4"/>
<rect x="38.5" y="24.5" width="23" height="8.5" fill="#fffaf0" stroke="#625d55" stroke-width="2"/>
<path d="M39.5 25.5h21v2.4h-21Z" fill="#e8b33a"/>
<path d="M44 28.8h4v4h-4ZM52 28.8h4v4h-4Z" fill="#3d4a52"/>
<path d="M27.5 23.5Q40 22 50 10Q60 22 72.5 23.5L69 28H31Z" fill="#4f9080" stroke="#27564c" stroke-width="2.4" stroke-linejoin="round"/>
<path d="M43.5 24 50 16.5l6.5 7.5Z" fill="#fffaf0" stroke="#27564c" stroke-width="1.5" stroke-linejoin="round"/>
<path d="M36.5 21q-3-3-1.5-6.5 2.5 1.5 3.5 5.5ZM63.5 21q3-3 1.5-6.5-2.5 1.5-3.5 5.5Z" fill="#e8b33a" stroke="#a9700f" stroke-width="1" stroke-linejoin="round"/>
<circle cx="50" cy="8.5" r="2.3" fill="#e8b33a" stroke="#a9700f" stroke-width="1.1"/>`,
  },
  {
    key: 'bridge',
    kind: 'spot',
    paper: 'kinari',
    match: /桥|橋|渡月|运河|水乡|bridge|togetsu|canal/i,
    svg: `
<path d="M3 62Q18 24 42 42Q57 22 77 40Q91 38 97 62Z" fill="#86b46a" stroke="#4d7c3a" stroke-width="2.2" stroke-linejoin="round"/>
<path d="M14 50q8-13 19-11M57 35.5q8-7 16-2" fill="none" stroke="#b9dc97" stroke-width="2" stroke-linecap="round"/>
<circle cx="30" cy="52" r="1.6" fill="#e4673c"/><circle cx="66" cy="48" r="1.6" fill="#e4673c"/><circle cx="82" cy="52" r="1.4" fill="#f7c46a"/><circle cx="45" cy="50" r="1.4" fill="#f7c46a"/>
<path d="M3 76q11.75-5 23.5 0t23.5 0 23.5 0 23.5 0V90Q50 97 3 90Z" fill="#9fcbe8" stroke="#5b93c0" stroke-width="2" stroke-linejoin="round"/>
<path d="M13 86q5-2 10 0M43 89.5q5-2 10 0M72 85.5q5-2 10 0" fill="none" stroke="#e4f3fd" stroke-width="1.5" stroke-linecap="round"/>
<path d="M19.5 60v21M26 59v22M41 56v26M47.5 55.5v26M53 55.5v26M59.5 56v26M74 59v22M80.5 60v21" fill="none" stroke="#74482a" stroke-width="3.2"/>
<path d="M17 70h11.5M38.5 69h11.5M50.5 69h11.5M71.5 70H83" fill="none" stroke="#74482a" stroke-width="2"/>
<path d="M3 60Q50 46 97 60v6.5Q50 52.5 3 66.5Z" fill="#cf965f" stroke="#74482a" stroke-width="2.2" stroke-linejoin="round"/>
<path d="M6 61.5Q50 48.5 94 61.5" fill="none" stroke="#efc394" stroke-width="1.4"/>
<path d="M9 51.5v8.5M21.5 48v8.5M35.5 45.3v8.5M50 44.3v8.5M64.5 45.3v8.5M78.5 48v8.5M91 51.5v8.5" fill="none" stroke="#74482a" stroke-width="2.2" stroke-linecap="round"/>
<path d="M5 56.5Q50 42.5 95 56.5" fill="none" stroke="#8a5a33" stroke-width="1.4"/>
<path d="M4.5 52.5Q50 38 95.5 52.5" fill="none" stroke="#8a5a33" stroke-width="3" stroke-linecap="round"/>`,
  },
  {
    key: 'ema',
    kind: 'spot',
    paper: 'sakura',
    match: /天满|天満|神社|神宫|神宮|绘马|絵馬|祈福|shrine|tenmangu|ema/i,
    svg: `
<path d="M40 24Q37 5.5 50 5.5T60 24" fill="none" stroke="#d8402f" stroke-width="2.8" stroke-linecap="round"/>
<path d="M50 15 90 37V84a4.5 4.5 0 0 1-4.5 4.5h-71A4.5 4.5 0 0 1 10 84V37Z" fill="#e9c189" stroke="#96672f" stroke-width="2.4" stroke-linejoin="round"/>
<path d="M90 37V84a4.5 4.5 0 0 1-4.5 4.5h-71A4.5 4.5 0 0 1 10 84v-2.5h71.5a4 4 0 0 0 4-4V34.5Z" fill="#d5a568"/>
<path d="M17 45q18-5 33 0t31-2M16 73q18 4 34 0t31 3" fill="none" stroke="#d5a568" stroke-width="1.3"/>
<path d="M49 19 13.5 39" fill="none" stroke="#fae1b6" stroke-width="2" stroke-linecap="round"/>
<circle cx="50" cy="25.5" r="2.6" fill="#96672f"/>
<path d="M21 81q15-4 24-17M33 74.5q9 2 15-2.5M45 64q10-1 16 4" fill="none" stroke="#5b3d2b" stroke-width="2.6" stroke-linecap="round"/>
<g fill="#e4546d" stroke="#a82c47" stroke-width="1.6"><circle cx="58" cy="43.6" r="6.2"/><circle cx="65" cy="48.7" r="6.2"/><circle cx="62.3" cy="57" r="6.2"/><circle cx="53.7" cy="57" r="6.2"/><circle cx="51" cy="48.7" r="6.2"/></g>
<circle cx="58" cy="51" r="6" fill="#e4546d"/>
<path d="M58 51v-5M58 51l4.7-1.5M58 51l2.9 4M58 51l-2.9 4M58 51l-4.7-1.5" fill="none" stroke="#f6cf4a" stroke-width="1.2" stroke-linecap="round"/>
<circle cx="58" cy="51" r="2.2" fill="#f6cf4a"/>
<circle cx="29" cy="68.5" r="4.2" fill="#e4546d" stroke="#a82c47" stroke-width="1.5"/><circle cx="75" cy="70" r="3.6" fill="#e4546d" stroke="#a82c47" stroke-width="1.5"/><circle cx="38" cy="60.5" r="2.6" fill="#f6a9b8" stroke="#a82c47" stroke-width="1.2"/>`,
  },
  {
    key: 'tower',
    kind: 'spot',
    paper: 'fuji',
    match: /塔|通天|新世界|观景|展望|王权|大厦|夜景|摩天|tower|observ|skywalk|mahanakhon|shinsekai/i,
    svg: `
<rect x="26" y="89.5" width="48" height="5" rx="1.6" fill="#b9b2a6" stroke="#857d72" stroke-width="1.6"/>
<path d="M32 91 43 47h14l11 44h-8.5L53.5 64h-7L40.5 91Z" fill="#8fa1b8" stroke="#44566f" stroke-width="2.2" stroke-linejoin="round"/>
<path d="M38 79.5h8M54 79.5h8M40.5 70h6.5M53 70h6.5M43.5 55h13M36.5 88 45.5 66M63.5 88 54.5 66" fill="none" stroke="#44566f" stroke-width="1.4"/>
<path d="M44.5 49.5 36 86" fill="none" stroke="#c3d0e0" stroke-width="1.6" stroke-linecap="round"/>
<rect x="35.5" y="58.5" width="29" height="6.5" rx="1.6" fill="#e6ecf3" stroke="#44566f" stroke-width="2"/>
<rect x="43.5" y="37.5" width="13" height="10.5" fill="#8fa1b8" stroke="#44566f" stroke-width="2"/>
<rect x="30" y="23.5" width="40" height="16.5" rx="3.8" fill="#f5f8fb" stroke="#44566f" stroke-width="2.4"/>
<rect x="33.5" y="28.5" width="33" height="6" rx="1.2" fill="#3f6fb0"/>
<path d="M40 28.5v6M46.5 28.5v6M53.5 28.5v6M60 28.5v6" fill="none" stroke="#f5f8fb" stroke-width="1.1"/>
<path d="M34.5 29.8h10" fill="none" stroke="#9cc3f2" stroke-width="1.3" stroke-linecap="round"/>
<rect x="33" y="19.5" width="34" height="5" rx="1.6" fill="#e5513a" stroke="#9c2a19" stroke-width="1.6"/>
<path d="M50 19.5V9" fill="none" stroke="#44566f" stroke-width="2.4" stroke-linecap="round"/>
<circle cx="50" cy="7.5" r="3.4" fill="#f6cf4a" stroke="#a9700f" stroke-width="1.4"/>`,
  },

  // ==================== 16–22 当地特色与丝路/东南亚风物 ====================
  {
    key: 'tuktuk',
    kind: 'local',
    paper: 'ai',
    match: /嘟嘟|突突|三轮|恰图恰|周末市场|集市|市集|泰丝|tuktuk|tuk-tuk|rickshaw|chatuchak|bazaar/i,
    svg: `
<ellipse cx="51" cy="87" rx="39" ry="5" fill="#cad7e6" opacity=".65"/>
<path d="M27 30H78l6 28v17a4 4 0 0 1-4 4H30l-8-14 5-17Z" fill="#3575c9" stroke="#1b3e73" stroke-width="2.3" stroke-linejoin="round"/>
<path d="M52 54h23v18H52Z" fill="#25579e"/>
<rect x="54" y="45" width="18" height="12" rx="3" fill="#c98548" stroke="#6e411c" stroke-width="1.8"/>
<path d="M30 30L22 54h21V30Z" fill="#bde0fa" stroke="#1b3e73" stroke-width="2.1" stroke-linejoin="round"/>
<path d="M28 35l-4 13" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"/>
<path d="M22 23Q53 16 83 24l3 7H20Z" fill="#f5c23e" stroke="#99670d" stroke-width="2.3" stroke-linejoin="round"/>
<path d="M36 21l-2 10M52 19.5v11.5M68 21l2 10" fill="none" stroke="#e36426" stroke-width="4.5"/>
<path d="M20 30h66" fill="none" stroke="#99670d" stroke-width="2.2"/>
<path d="M11 66q9-8 19 0l-3 7H12Z" fill="#f5c23e" stroke="#99670d" stroke-width="2" stroke-linejoin="round"/>
<circle cx="19" cy="57" r="4.6" fill="#fff3b0" stroke="#7d5814" stroke-width="1.8"/>
<path d="M28 65h54" fill="none" stroke="#f5c23e" stroke-width="2.6" stroke-linecap="round"/>
<circle cx="20" cy="78" r="9.5" fill="#2e3846" stroke="#171e26" stroke-width="2.2"/>
<circle cx="20" cy="78" r="4.2" fill="#e6ecf5"/>
<circle cx="71" cy="78" r="10" fill="#2e3846" stroke="#171e26" stroke-width="2.2"/>
<circle cx="71" cy="78" r="4.5" fill="#e6ecf5"/>`,
  },
  {
    key: 'apsaras',
    kind: 'local',
    paper: 'sakura',
    match: /飞天|琵琶|壁画|反弹琵琶|敦煌舞|丝巾|披肩|古乐|apsaras|pipa|lute|mural|ribbon/i,
    svg: `
<path d="M16 70C4 54 11 26 33 21c14-3 22 6 35 2 13-4 22-14 25-6 3 9-8 19-21 22" fill="none" stroke="#45a898" stroke-width="5.5" stroke-linecap="round"/>
<path d="M16 70C4 54 11 26 33 21c14-3 22 6 35 2" fill="none" stroke="#8ce3d3" stroke-width="2" stroke-linecap="round"/>
<path d="M20 84c-8-10 0-24 14-24 19 0 35 16 49 9 9-4 13-15 8-23" fill="none" stroke="#e3624a" stroke-width="5" stroke-linecap="round"/>
<path d="M34 60c19 0 35 16 49 9" fill="none" stroke="#ffad99" stroke-width="1.8" stroke-linecap="round"/>
<g transform="rotate(28 50 52)">
  <path d="M46.5 8h7l1.5 24h-10Z" fill="#8f5328" stroke="#4f2910" stroke-width="2" stroke-linejoin="round"/>
  <circle cx="44" cy="12" r="2.2" fill="#f2c14e" stroke="#7d530e" stroke-width="1.2"/>
  <circle cx="56" cy="12" r="2.2" fill="#f2c14e" stroke="#7d530e" stroke-width="1.2"/>
  <circle cx="44" cy="18.5" r="2.2" fill="#f2c14e" stroke="#7d530e" stroke-width="1.2"/>
  <circle cx="56" cy="18.5" r="2.2" fill="#f2c14e" stroke="#7d530e" stroke-width="1.2"/>
  <path d="M50 28C63 36 71 52 70 69c-1 14-10 23-20 23S31 83 30 69c-1-17 7-33 20-41Z" fill="#ebc386" stroke="#75451d" stroke-width="2.4" stroke-linejoin="round"/>
  <path d="M56 33c10 9 15 22 14 36-1 12-8 20-16 22 7-5 11-13 11-23 0-13-3-24-9-35Z" fill="#cf9c58"/>
  <path d="M38 56q-4 13 3 23" fill="none" stroke="#fff0cf" stroke-width="2.4" stroke-linecap="round"/>
  <path d="M46.5 24h7M46 28h8M45 33h10M44.5 38h11" fill="none" stroke="#5e3415" stroke-width="1.6" stroke-linecap="round"/>
  <circle cx="50" cy="56" r="5.5" fill="#d94e37" stroke="#7d2315" stroke-width="1.4"/>
  <circle cx="50" cy="56" r="2.2" fill="#f6cf57"/>
  <rect x="42" y="74" width="16" height="4.2" rx="1.4" fill="#5e3415"/>
  <path d="M47 18v56M49 18v56M51 18v56M53 18v56" fill="none" stroke="#6e4826" stroke-width="1.1"/>
</g>`,
  },
  {
    key: 'camel',
    kind: 'local',
    paper: 'yamabuki',
    match: /骆驼|驼铃|驼队|丝路|丝绸之路|西域|挂毯|地毯|camel|caravan|silk road/i,
    svg: `
<ellipse cx="52" cy="89" rx="37" ry="5" fill="#e8cfa0" stroke="#b5945b" stroke-width="1.5"/>
<path d="M34 62v25M42 63v23M66 63v24M74 61v24" fill="none" stroke="#7a4c20" stroke-width="5.2" stroke-linecap="round"/>
<path d="M34 62v25M42 63v23M66 63v24M74 61v24" fill="none" stroke="#c98e4b" stroke-width="2.6" stroke-linecap="round"/>
<path d="M22 30c-5 0-9-3-9-7 0-4 4-6 10-5l5 2c4 2 5 8 4 17 0 7 3 9 6 5 4-10 9-15 14-15s9 5 11 12c3-8 7-13 12-13 6 0 10 8 11 20 1 11-5 18-16 19H37c-9 0-14-6-14-16 0-8-1-15-1-19Z" fill="#db9f56" stroke="#7a4c20" stroke-width="2.4" stroke-linejoin="round"/>
<path d="M82 46c1 11-5 18-16 19H37c-6 0-10-3-12-8 10 3 34 4 47-1 6-2 9-6 10-10Z" fill="#b87c37"/>
<path d="M86 48q6 4 5 13" fill="none" stroke="#7a4c20" stroke-width="2.6" stroke-linecap="round"/>
<path d="M44 41h29l3 18H41Z" fill="#d64531" stroke="#7d2214" stroke-width="2" stroke-linejoin="round"/>
<path d="M46 45h25l2 10H44Z" fill="#368778"/>
<path d="M45 50h27" fill="none" stroke="#f5c84c" stroke-width="2.2" stroke-dasharray="3 2.5"/>
<path d="M44 59v4M51 59v4M58 59v4M65 59v4M72 59v4" fill="none" stroke="#f5c84c" stroke-width="2" stroke-linecap="round"/>
<circle cx="20" cy="21.5" r="1.8" fill="#231b16"/>
<path d="M25 18q2-4 5-2" fill="none" stroke="#7a4c20" stroke-width="2.2" stroke-linecap="round"/>
<path d="M16 25l12 6" fill="none" stroke="#c93b2b" stroke-width="2" stroke-linecap="round"/>
<circle cx="26" cy="40" r="3.6" fill="#f5c84c" stroke="#8f630e" stroke-width="1.5"/>`,
  },
  {
    key: 'foxmask',
    kind: 'local',
    paper: 'sakura',
    match: /狐|面具|脸谱|戏剧|お面|kitsune|mask/i,
    svg: `
<path d="M15.5 45C7 43 3 50 5.5 59M84.5 45c8.5-2 12.5 5 10 14" fill="none" stroke="#c9352b" stroke-width="2.8" stroke-linecap="round"/>
<path d="M18.5 6.5 42 27 16 41Z" fill="#fffaf2" stroke="#a8979a" stroke-width="2.4" stroke-linejoin="round"/>
<path d="M81.5 6.5 58 27 84 41Z" fill="#fffaf2" stroke="#a8979a" stroke-width="2.4" stroke-linejoin="round"/>
<path d="M22.5 15 35 27 21.5 34.5Z" fill="#dc4532"/><path d="M77.5 15 65 27 78.5 34.5Z" fill="#dc4532"/>
<path d="M50 95.5C44 95.5 39.5 86 29.5 75 16 63.5 10.5 49.5 14.5 37.5 18.5 26.5 33 21 50 21s31.5 5.5 35.5 16.5C89.5 49.5 84 63.5 70.5 75 60.5 86 56 95.5 50 95.5Z" fill="#fffaf2" stroke="#a8979a" stroke-width="2.4" stroke-linejoin="round"/>
<path d="M85.5 37.5C89.5 49.5 84 63.5 70.5 75 60.5 86 56 95.5 50 95.5c7-7 11.5-17 18-27C75 58 83 50 85.5 37.5Z" fill="#ebe0de"/>
<path d="M22 31q8-6 17-6.5" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/>
<path d="M50 25.5c3.5 4.5 4 9.5 0 15-4-5.5-3.5-10.5 0-15Z" fill="#dc4532"/>
<circle cx="40.5" cy="32" r="2.2" fill="#e8b33a"/><circle cx="59.5" cy="32" r="2.2" fill="#e8b33a"/>
<path d="M21 51.5Q31 37.5 44.5 50" fill="none" stroke="#dc4532" stroke-width="2.6" stroke-linecap="round"/>
<path d="M79 51.5Q69 37.5 55.5 50" fill="none" stroke="#dc4532" stroke-width="2.6" stroke-linecap="round"/>
<path d="M23.5 52.5Q32.5 42.5 43.5 51.5 33 55.5 23.5 52.5Z" fill="#2b2530"/>
<path d="M76.5 52.5Q67.5 42.5 56.5 51.5 67 55.5 76.5 52.5Z" fill="#2b2530"/>
<ellipse cx="34" cy="50.3" rx="3" ry="2.5" fill="#e8b33a"/><ellipse cx="66" cy="50.3" rx="3" ry="2.5" fill="#e8b33a"/>
<path d="M18.5 62.5l11 3M21 69.5l9.5.5M81.5 62.5l-11 3M79 69.5l-9.5.5" fill="none" stroke="#dc4532" stroke-width="2.2" stroke-linecap="round"/>
<path d="M50 90Q43.5 86.5 37 76.5M50 90Q56.5 86.5 63 76.5" fill="none" stroke="#2b2530" stroke-width="1.7" stroke-linecap="round"/>
<path d="M44.5 82Q50 79 55.5 82 54 88.5 50 90 46 88.5 44.5 82Z" fill="#2b2530"/>
<path d="M47.2 83q1.5-1 3-.8" fill="none" stroke="#8d8491" stroke-width="1.2" stroke-linecap="round"/>`,
  },
  {
    key: 'fan',
    kind: 'local',
    paper: 'yamabuki',
    match: /扇|团扇|折扇|うちわ|fan|sensu/i,
    svg: `
<path d="M50 78c7 4 9 9 4.5 14" fill="none" stroke="#c9352b" stroke-width="2" stroke-linecap="round"/>
<path d="M52 91.5h5.5l1 6.5h-7.5Z" fill="#e5513a" stroke="#9c2a19" stroke-width="1.3" stroke-linejoin="round"/>
<path d="M50 78L30.1 68.6M50 78L33 64M50 78L37.1 60.2M50 78L41.9 57.5M50 78L47.2 56.2M50 78L52.8 56.2M50 78L58.1 57.5M50 78L62.9 60.2M50 78L67 64M50 78L69.9 68.6" fill="none" stroke="#b98452" stroke-width="2.2" stroke-linecap="round"/>
<path d="M2.4 62.5A50 50 0 0 1 97.6 62.5L68.1 72.1A19 19 0 0 0 31.9 72.1Z" fill="#fff8e8" stroke="#a8946f" stroke-width="2.4" stroke-linejoin="round"/>
<path d="M7.8 51.2A50 50 0 0 1 15.8 41.6L37 64.1A19 19 0 0 0 34 67.8ZM25.9 34.2A50 50 0 0 1 37.6 29.6L45.3 59.6A19 19 0 0 0 40.8 61.4ZM50 28A50 50 0 0 1 62.4 29.6L54.7 59.6A19 19 0 0 0 50 59ZM74.1 34.2A50 50 0 0 1 84.2 41.6L63 64.1A19 19 0 0 0 59.2 61.4ZM92.2 51.2A50 50 0 0 1 97.6 62.5L68.1 72.1A19 19 0 0 0 66 67.8Z" fill="#efe3c8"/>
<path d="M2.4 62.5A50 50 0 0 1 97.6 62.5L89.9 65A42 42 0 0 0 10.1 65Z" fill="#3f5fa8"/>
<path d="M7.8 51.2A50 50 0 0 1 15.8 41.6L21.4 47.5A42 42 0 0 0 14.6 55.5ZM25.9 34.2A50 50 0 0 1 37.6 29.6L39.6 37.3A42 42 0 0 0 29.8 41.2ZM50 28A50 50 0 0 1 62.4 29.6L60.4 37.3A42 42 0 0 0 50 36ZM74.1 34.2A50 50 0 0 1 84.2 41.6L78.7 47.4A42 42 0 0 0 70.2 41.2ZM92.2 51.2A50 50 0 0 1 97.6 62.5L89.9 65A42 42 0 0 0 85.4 55.5Z" fill="#2f4a8c"/>
<path d="M11.5 65.5A40.5 40.5 0 0 1 88.5 65.5" fill="none" stroke="#e8b33a" stroke-width="1.6"/>
<circle cx="20" cy="48.5" r="1.5" fill="#f6d36b"/><circle cx="33" cy="37" r="1.3" fill="#f6d36b"/><circle cx="50" cy="32.5" r="1.5" fill="#f6d36b"/><circle cx="67.5" cy="37" r="1.3" fill="#f6d36b"/><circle cx="80.5" cy="48.5" r="1.5" fill="#f6d36b"/>
<path d="M50 38.5v3.2M41.5 44.5h17M45.5 47.5h9v5.2h-9ZM50 52.7V59l-2.2-1.2M44.8 55l-2.8 3.2M55.2 55l2.8 3.2" fill="none" stroke="#2b2530" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>
<rect x="64.5" y="50" width="5.2" height="5.2" rx=".9" fill="#d8402f" transform="rotate(14 67 52.5)"/>
<path d="M2.4 62.5A50 50 0 0 1 97.6 62.5" fill="none" stroke="#243a70" stroke-width="2.4"/>
<path d="M50 78 1.5 62.2M50 78 98.5 62.2" fill="none" stroke="#6b4426" stroke-width="4.2" stroke-linecap="round"/>
<path d="M50 78 1.5 62.2M50 78 98.5 62.2" fill="none" stroke="#a36b3c" stroke-width="2" stroke-linecap="round"/>
<circle cx="50" cy="78" r="3.2" fill="#e8b33a" stroke="#8a6212" stroke-width="1.4"/>`,
  },
  {
    key: 'omamori',
    kind: 'local',
    paper: 'ai',
    match: /御守|护身符|香囊|锦囊|平安符|福袋|お守|omamori|amulet|charm/i,
    svg: `
<path d="M50 25q-13-4-11-13 3-7 11 2 8-9 11-2 2 9-11 13Z" fill="none" stroke="#a8946f" stroke-width="4.6" stroke-linejoin="round"/>
<path d="M50 25q-13-4-11-13 3-7 11 2 8-9 11-2 2 9-11 13Z" fill="none" stroke="#fff8e8" stroke-width="2.4" stroke-linejoin="round"/>
<path d="M31 24h38l9 9.5V86a4.5 4.5 0 0 1-4.5 4.5h-47A4.5 4.5 0 0 1 22 86V33.5Z" fill="#dc4532" stroke="#8c2416" stroke-width="2.4" stroke-linejoin="round"/>
<path d="M69 24l9 9.5V86a4.5 4.5 0 0 1-4.5 4.5H63Q70 60 66 24Z" fill="#bf3625"/>
<path d="M26 36.5v50" fill="none" stroke="#f58a70" stroke-width="2" stroke-linecap="round"/>
<g fill="none" stroke="#f0c552" stroke-width="1.3" stroke-linejoin="round"><path d="M31 40l3-4 3 4-3 4ZM31 54l3-4 3 4-3 4ZM31 68l3-4 3 4-3 4ZM31 82l3-4 3 4-3 4ZM63 40l3-4 3 4-3 4ZM63 54l3-4 3 4-3 4ZM63 68l3-4 3 4-3 4ZM63 82l3-4 3 4-3 4Z"/></g>
<path d="M31.5 29.5h37" fill="none" stroke="#f0c552" stroke-width="1.5" stroke-dasharray="2.5 2"/>
<rect x="40.5" y="35" width="19" height="48" rx="1.6" fill="#fff8e8" stroke="#8c2416" stroke-width="1.6"/>
<g fill="#e8b33a" stroke="#a9700f" stroke-width="1"><circle cx="50" cy="52.5" r="3.6"/><circle cx="55.2" cy="56.3" r="3.6"/><circle cx="53.2" cy="62.4" r="3.6"/><circle cx="46.8" cy="62.4" r="3.6"/><circle cx="44.8" cy="56.3" r="3.6"/></g>
<circle cx="50" cy="58" r="3.4" fill="#e8b33a"/><circle cx="50" cy="58" r="1.5" fill="#dc4532"/>
<path d="M46 41.5h8M46 74.5h8M47.5 78h5" fill="none" stroke="#2b2530" stroke-width="2" stroke-linecap="round"/>
<circle cx="50" cy="27" r="1.8" fill="#8c2416"/>`,
  },
  {
    key: 'postcard',
    kind: 'local',
    paper: 'kinari',
    match: /明信片|车票|机票|船票|门票|印章|纪念章|邮票|冰箱贴|手账|书签|纪念品|伴手礼|postcard|ticket|stamp|magnet|souvenir/i,
    svg: `
<g transform="rotate(-7 46 46)">
  <rect x="10" y="18" width="68" height="48" rx="4" fill="#fffaf0" stroke="#9e8765" stroke-width="2.3"/>
  <path d="M78 22v40a4 4 0 0 1-4 4H14" fill="none" stroke="#e8dcc4" stroke-width="3"/>
  <rect x="61" y="24" width="11" height="13.5" rx="1" fill="#d9ebf9" stroke="#5b88b8" stroke-width="1.5"/>
  <path d="M62 35l4-5 3 3 2-2 1 4Z" fill="#5b88b8"/>
  <circle cx="55" cy="33" r="6" fill="none" stroke="#c94b38" stroke-width="1.5"/>
  <path d="M43 31q4-2 8 0t8 0M43 35q4-2 8 0t8 0" fill="none" stroke="#c94b38" stroke-width="1.3" stroke-linecap="round"/>
  <path d="M44 26v33" fill="none" stroke="#d8ccb4" stroke-width="1.4"/>
  <path d="M17 31h20M17 39h22M17 47h16" fill="none" stroke="#8a7456" stroke-width="2" stroke-linecap="round"/>
</g>
<g transform="rotate(8 58 72)">
  <path d="M24 58h66v24H24a3 3 0 0 1-3-3v-4a3.5 3.5 0 0 0 0-7v-7a3 3 0 0 1 3-3Z" fill="#fff3d6" stroke="#8f6d3d" stroke-width="2.2" stroke-linejoin="round"/>
  <path d="M24 58h21v24H24a3 3 0 0 1-3-3v-4a3.5 3.5 0 0 0 0-7v-7a3 3 0 0 1 3-3Z" fill="#3573c7" stroke="#1e4985" stroke-width="2.2" stroke-linejoin="round"/>
  <path d="M45 60v20" fill="none" stroke="#8f6d3d" stroke-width="1.6" stroke-dasharray="2.5 2.5"/>
  <path d="M28 67h11M28 73h8" fill="none" stroke="#ffffff" stroke-width="2.1" stroke-linecap="round"/>
  <path d="M52 67h28M52 73.5h19" fill="none" stroke="#7a5b30" stroke-width="2.1" stroke-linecap="round"/>
  <circle cx="81" cy="73.5" r="3" fill="#e65c3e"/>
</g>`,
  },

  // ==================== 23–33 各地美食与饮品 ====================
  {
    key: 'matcha',
    kind: 'food',
    paper: 'kinari',
    match: /抹茶|和菓子|茶道|茶席|宇治|绿茶|matcha|wagashi/i,
    svg: `
<path d="M54 78.5 79 64.5 98.5 78 73.5 93.5Z" fill="#e9dfcb" stroke="#b9ab90" stroke-width="1.6" stroke-linejoin="round"/>
<path d="M54 76 79 62 98.5 75.5 73.5 91Z" fill="#fffdf6" stroke="#b9ab90" stroke-width="1.6" stroke-linejoin="round"/>
<path d="M10 42C10 66 22 83 40 83s30-17 30-41Z" fill="#3a333c" stroke="#1d1920" stroke-width="2.4" stroke-linejoin="round"/>
<path d="M70 42C70 66 58 83 40 83c12-4 19-15 21.5-27C63 50 66 46 70 42Z" fill="#2a242c"/>
<path d="M15.5 50C17 63 23.5 73 32 77.5" fill="none" stroke="#6c6272" stroke-width="2.6" stroke-linecap="round"/>
<path d="M56.5 51 52 60.5l5.5 6.5-2 6" fill="none" stroke="#e8b33a" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M30.5 81h19l-1.5 6.5h-16Z" fill="#2a242c" stroke="#1d1920" stroke-width="2" stroke-linejoin="round"/>
<ellipse cx="40" cy="42" rx="30" ry="9.8" fill="#534a56" stroke="#1d1920" stroke-width="2.4"/>
<ellipse cx="40" cy="43" rx="26" ry="7.4" fill="#86b53c"/>
<ellipse cx="36" cy="42.2" rx="17" ry="4.5" fill="#b5d968"/>
<path d="M27 42.5q8-3.5 17-1.5 6 1.5 4 3.5" fill="none" stroke="#dff0a8" stroke-width="1.5" stroke-linecap="round"/>
<circle cx="52" cy="45.5" r="1.5" fill="#dff0a8"/><circle cx="56.5" cy="43" r="1" fill="#dff0a8"/><circle cx="22.5" cy="44.5" r="1.1" fill="#dff0a8"/>
<path d="M82.5 90.5 97 83" fill="none" stroke="#6b4a2f" stroke-width="1.8" stroke-linecap="round"/>
<g transform="translate(75.5 76.5) scale(1 .8)">
  <g fill="#f5a6ba" stroke="#c9607f" stroke-width="1.7" stroke-linejoin="round">
    <ellipse cy="-7.3" rx="5.4" ry="6.4"/>
    <ellipse cy="-7.3" rx="5.4" ry="6.4" transform="rotate(72)"/>
    <ellipse cy="-7.3" rx="5.4" ry="6.4" transform="rotate(144)"/>
    <ellipse cy="-7.3" rx="5.4" ry="6.4" transform="rotate(216)"/>
    <ellipse cy="-7.3" rx="5.4" ry="6.4" transform="rotate(288)"/>
  </g>
  <circle r="6.8" fill="#f5a6ba"/>
  <path d="M0 0V-9.5M0 0 9-2.9M0 0 5.6 7.7M0 0-5.6 7.7M0 0-9-2.9" fill="none" stroke="#c9607f" stroke-width="1.2" stroke-linecap="round" opacity=".7"/>
  <path d="M-6.5-9.5q2.5-3 5.5-1.5" fill="none" stroke="#ffd9e2" stroke-width="1.7" stroke-linecap="round"/>
  <circle r="2.7" fill="#f6cf4a" stroke="#c9952a" stroke-width="1"/>
</g>`,
  },
  {
    key: 'yudofu',
    kind: 'food',
    paper: 'ai',
    match: /豆腐|火锅|砂锅|寿喜烧|关东煮|锅|鍋|nabe|tofu|hotpot|sukiyaki/i,
    svg: `
<path d="M33 31c-6-6 4-10-1-17M50 27.5c-6-6.5 4.5-11-1-19M67 31c-6-6 4-10-1-17" fill="none" stroke="#8fa3b8" stroke-width="6.4" stroke-linecap="round" opacity=".45"/>
<path d="M33 31c-6-6 4-10-1-17M50 27.5c-6-6.5 4.5-11-1-19M67 31c-6-6 4-10-1-17" fill="none" stroke="#ffffff" stroke-width="3.8" stroke-linecap="round"/>
<path d="M17 86.5h66l3.5 6.5h-73Z" fill="#c59663" stroke="#7b5732" stroke-width="2" stroke-linejoin="round"/>
<path d="M13.5 47.5H7.5a3.5 3.5 0 0 0-3.5 3.5v1.5a6 6 0 0 0 6 6h5ZM86.5 47.5h6a3.5 3.5 0 0 1 3.5 3.5v1.5a6 6 0 0 1-6 6h-5Z" fill="#8f5230" stroke="#5c3018" stroke-width="2.2" stroke-linejoin="round"/>
<path d="M10 48C10 71 25 87.5 50 87.5S90 71 90 48Z" fill="#b06d42" stroke="#5c3018" stroke-width="2.4" stroke-linejoin="round"/>
<path d="M16 66.5C23 79.5 34.5 87.5 50 87.5s27-8 34-21C75 73.5 63.5 77 50 77s-25-3.5-34-10.5Z" fill="#8f5230"/>
<path d="M90 48C90 60 85 70 77 77c5-9 7-18 7.5-27Z" fill="#9a5c36"/>
<path d="M16.5 55c1.5 7 5 13 10.5 18" fill="none" stroke="#d99a6a" stroke-width="2.8" stroke-linecap="round"/>
<ellipse cx="50" cy="48" rx="40" ry="12.5" fill="#c27f4f" stroke="#5c3018" stroke-width="2.4"/>
<ellipse cx="50" cy="48.8" rx="35" ry="9.8" fill="#5c3018"/>
<ellipse cx="50" cy="50.3" rx="33" ry="8.3" fill="#e7d79c"/>
<path d="M20 50.5q10-6.5 30-5.5t30 4.5q-6 8-30 8.5T20 50.5Z" fill="#48653f"/>
<path d="M24 54.5q6 3 14 3.5M66 57q7-1 11-4" fill="none" stroke="#f6edc4" stroke-width="1.3" stroke-linecap="round"/>
<g stroke="#8f8672" stroke-width="1.3" stroke-linejoin="round">
  <path d="M22 44 35 39.5 48 44 35 48.5Z" fill="#fffdf6"/><path d="M22 44v7L35 55.5v-7Z" fill="#f1ead8"/><path d="M48 44v7L35 55.5v-7Z" fill="#d6ccb3"/>
  <path d="M52 42.5 65 38 78 42.5 65 47Z" fill="#fffdf6"/><path d="M52 42.5v7L65 54v-7Z" fill="#f1ead8"/><path d="M78 42.5v7L65 54v-7Z" fill="#d6ccb3"/>
  <path d="M39 50.5 50 46.7 61 50.5 50 54.3Z" fill="#fffdf6"/><path d="M39 50.5V54l11 3.8v-3.5Z" fill="#f1ead8"/><path d="M61 50.5V54L50 57.8v-3.5Z" fill="#d6ccb3"/>
</g>
<path d="M72 51l1.3 2.6 2.9.4-2.1 2 .5 2.9-2.6-1.4-2.6 1.4.5-2.9-2.1-2 2.9-.4Z" fill="#ee6b2e" stroke="#b6451a" stroke-width=".9" stroke-linejoin="round"/>
<circle cx="27.5" cy="55" r="1.7" fill="#f6edc4" stroke="#6fae4a" stroke-width="1.3"/><circle cx="32.5" cy="57.3" r="1.5" fill="#f6edc4" stroke="#6fae4a" stroke-width="1.3"/><circle cx="64.5" cy="58" r="1.5" fill="#f6edc4" stroke="#6fae4a" stroke-width="1.3"/>`,
  },
  {
    key: 'takoyaki',
    kind: 'food',
    paper: 'yamabuki',
    match: /章鱼|たこ焼|道顿堀|道頓堀|小丸子|大阪烧|煎饺|玉子烧|takoyaki|dotonbori|okonomiyaki/i,
    svg: `
<path d="M71 6 62.5 33" fill="none" stroke="#9c7742" stroke-width="3.2" stroke-linecap="round"/><path d="M71 6 62.5 33" fill="none" stroke="#e6c995" stroke-width="1.4" stroke-linecap="round"/>
<path d="M3.5 56.5h93Q91 82 76 87.5H24Q9 82 3.5 56.5Z" fill="#efd3a2" stroke="#9c7742" stroke-width="2.4" stroke-linejoin="round"/>
<g fill="#dc9a45" stroke="#93581f" stroke-width="2.2"><circle cx="37" cy="40" r="13"/><circle cx="63" cy="40" r="13"/></g>
<path d="M27.5 37q2-8.5 9.5-9t9.5 9q-3 2.5-6 .5-3 2.5-6.5 0-3 2-6.5-.5ZM53.5 37q2-8.5 9.5-9t9.5 9q-3 2.5-6 .5-3 2.5-6.5 0-3 2-6.5-.5Z" fill="#6b3416"/>
<g fill="#dc9a45" stroke="#93581f" stroke-width="2.2"><circle cx="24" cy="54" r="13.5"/><circle cx="76" cy="54" r="13.5"/><circle cx="50" cy="56" r="14.5"/></g>
<path d="M14 56q1-5.5 4.5-8M40 58.5q1-6 5-8.5M66 56q1-5.5 4.5-8" fill="none" stroke="#f6c97e" stroke-width="2.4" stroke-linecap="round"/>
<path d="M14 50q2.5-9 10-9.5t10 9.5q-3 3-6.5 1-3 2.5-6.5 0-3.5 2-7-1ZM66 50q2.5-9 10-9.5t10 9.5q-3 3-6.5 1-3 2.5-6.5 0-3.5 2-7-1ZM39.5 52q2.5-10 10.5-10.5T60.5 52q-3.5 3-7 1-3.5 2.5-7 0-3.5 2-7-1Z" fill="#6b3416"/>
<path d="M15 45.5q5 5 9.5 0t9 1.5 8.5-1 8.5 1.5 8.5-1.5 8.5 1 9-1.5 8 1" fill="none" stroke="#fff3c4" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
<g fill="#5f9a3c"><circle cx="21" cy="42.5" r="1.2"/><circle cx="29" cy="44" r="1.1"/><circle cx="46" cy="44.5" r="1.2"/><circle cx="55" cy="45.5" r="1.1"/><circle cx="72" cy="42.5" r="1.2"/><circle cx="80" cy="44.5" r="1.1"/><circle cx="36" cy="30.5" r="1.1"/><circle cx="64" cy="31" r="1.1"/></g>
<path d="M4.5 58.5q8 7 20 8.5 3 4 9 4.5 8 4 16.5 3.5 8.5.5 16.5-3.5 6-.5 9-4.5 12-1.5 20-8.5-4 18-16 26.5H24Q9 82 4.5 58.5Z" fill="#efd3a2"/>
<path d="M9.5 71Q15 82 24 87.5H76q9-5.5 14.5-16.5Q84 78.5 74 80.5H26Q16 78.5 9.5 71Z" fill="#dcb67d"/>
<path d="M3.5 56.5Q9 82 24 87.5H76Q91 82 96.5 56.5" fill="none" stroke="#9c7742" stroke-width="2.4" stroke-linejoin="round"/>
<path d="M12 66q3 6 7 10" fill="none" stroke="#fbe7c2" stroke-width="2" stroke-linecap="round"/>`,
  },
  {
    key: 'dango',
    kind: 'food',
    paper: 'matcha',
    match: /团子|団子|锦市场|錦市場|麻薯|大福|年糕|dango|mochi|nishiki/i,
    svg: `
<path d="M21 93 77 11" fill="none" stroke="#7d5230" stroke-width="5" stroke-linecap="round"/><path d="M21 93 77 11" fill="none" stroke="#dcaa72" stroke-width="2.2" stroke-linecap="round"/>
<circle cx="36" cy="71" r="14.5" fill="#7fa844" stroke="#4f7a26" stroke-width="2.4"/><circle cx="34.3" cy="69.3" r="12" fill="#a3c961"/>
<ellipse cx="29.5" cy="64" rx="4.6" ry="2.5" fill="#fff" opacity=".6" transform="rotate(-38 29.5 64)"/>
<circle cx="50" cy="50.5" r="14.5" fill="#e9dfcd" stroke="#a89a84" stroke-width="2.4"/><circle cx="48.3" cy="48.8" r="12" fill="#fffaf0"/>
<ellipse cx="43.5" cy="43.5" rx="4.6" ry="2.5" fill="#fff" transform="rotate(-38 43.5 43.5)"/>
<circle cx="64" cy="30" r="14.5" fill="#ea8ca4" stroke="#bf5877" stroke-width="2.4"/><circle cx="62.3" cy="28.3" r="12" fill="#f8b2c3"/>
<ellipse cx="57.5" cy="23" rx="4.6" ry="2.5" fill="#fff" opacity=".65" transform="rotate(-38 57.5 23)"/>`,
  },
  {
    key: 'mangorice',
    kind: 'food',
    paper: 'matcha',
    match: /芒果|糯米饭|热带水果|榴莲|木瓜|mango|sticky rice|durian/i,
    svg: `
<ellipse cx="50" cy="63" rx="43" ry="23" fill="#fffdf7" stroke="#b5a68e" stroke-width="2.3"/>
<ellipse cx="50" cy="63" rx="37" ry="18" fill="#63a844" stroke="#396b24" stroke-width="1.9"/>
<path d="M16 63h68M30 50l-6 13 6 13M50 47l-5 16 5 16M70 50l-6 13 6 13" fill="none" stroke="#48822e" stroke-width="1.3"/>
<path d="M19 61C19 46 31 39 43 41s19 10 17 21c-2 8-12 11-23 11S19 69 19 61Z" fill="#fffaf0" stroke="#9e907a" stroke-width="2.1"/>
<path d="M25 51q12-7 25 0" fill="none" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round"/>
<path d="M24 57q9 4 17-1t14 2" fill="none" stroke="#e8decb" stroke-width="2.4" stroke-linecap="round"/>
<g fill="#f2c438"><circle cx="33" cy="49" r="1.7"/><circle cx="40" cy="52" r="1.6"/><circle cx="46" cy="48" r="1.7"/><circle cx="37" cy="46" r="1.5"/></g>
<path d="M44 65C46 49 62 39 77 44c10 3 13 13 7 23-6 10-21 15-33 11-6-2-8-7-7-13Z" fill="#f7a824" stroke="#a6620c" stroke-width="2.3" stroke-linejoin="round"/>
<path d="M51 57l26-7M48 65l31-8M53 73l25-6M57 46l7 27M68 44l7 26" fill="none" stroke="#c97912" stroke-width="1.5" stroke-linecap="round"/>
<path d="M53 50q9-5 19-3" fill="none" stroke="#ffe184" stroke-width="2.2" stroke-linecap="round"/>`,
  },
  {
    key: 'tomyum',
    kind: 'food',
    paper: 'sakura',
    match: /冬阴功|泰餐|酸辣汤|咖喱|海鲜汤|叻沙|青木瓜|tom yum|tomyum|laksa|curry|thai/i,
    svg: `
<path d="M36 84h28l-3 7.5H39Z" fill="#467699" stroke="#284a63" stroke-width="2" stroke-linejoin="round"/>
<path d="M9 48C9 70 25 86 50 86s41-16 41-38Z" fill="#5c92b8" stroke="#284a63" stroke-width="2.4" stroke-linejoin="round"/>
<path d="M91 48c0 13-6 24-15 31 5-9 8-19 8.5-29Z" fill="#467699"/>
<path d="M13 60q37 11 74 0" fill="none" stroke="#fff7e8" stroke-width="2.4"/>
<ellipse cx="50" cy="48" rx="41" ry="13.5" fill="#fff7e8" stroke="#284a63" stroke-width="2.3"/>
<ellipse cx="50" cy="49" rx="36" ry="10.5" fill="#e65c32"/>
<ellipse cx="47" cy="48.5" rx="26" ry="6.8" fill="#f58453"/>
<path d="M27 46C25 36 35 31 43 36c6 4 6 12-1 15-5 2-9-1-8-5 1-3 5-3 6-1" fill="#ffa187" stroke="#b53d24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M24 45l-6-4 2 6-5 3 7 1Z" fill="#eb5638" stroke="#b53d24" stroke-width="1.4" stroke-linejoin="round"/>
<path d="M56 53c3-9 14-12 20-6 5 5 2 12-5 13-5 1-8-2-6-5" fill="#ffa187" stroke="#b53d24" stroke-width="2" stroke-linecap="round"/>
<path d="M64 38a9 9 0 0 1 15 7Z" fill="#98cf4c" stroke="#4c7a1e" stroke-width="1.8" stroke-linejoin="round"/>
<ellipse cx="45" cy="54" rx="6.5" ry="4" fill="#fff5e4" stroke="#9e876c" stroke-width="1.5"/>
<g fill="#4f9938"><circle cx="51" cy="43" r="2.8"/><circle cx="55" cy="45" r="2.4"/><circle cx="36" cy="54" r="2.3"/></g>`,
  },
  {
    key: 'coconut',
    kind: 'food',
    paper: 'matcha',
    match: /椰|椰青|杏皮水|果汁|奶茶|泰奶|冰饮|汽水|柠檬|饮品|果茶|甜胚子|coconut|juice|smoothie|milk tea|boba|drink/i,
    svg: `
<ellipse cx="49" cy="89" rx="31" ry="5" fill="#c7d9b8" opacity=".7"/>
<path d="M60 32l8-21 15-3" fill="none" stroke="#e04836" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M60 32l8-21 15-3" fill="none" stroke="#ffd8cf" stroke-width="1.6" stroke-dasharray="3 3" stroke-linecap="round"/>
<path d="M20 53C19 38 30 33 49 33s30 5 29 20c-1 21-12 35-29 35S21 74 20 53Z" fill="#73b548" stroke="#37661c" stroke-width="2.4" stroke-linejoin="round"/>
<path d="M78 53c-1 21-12 35-29 35 11-5 18-17 20-34 .5-8-1-14-4-19 9 2 13 8 13 18Z" fill="#528f2e"/>
<path d="M26 54q1 15 8 24" fill="none" stroke="#aae37d" stroke-width="2.8" stroke-linecap="round"/>
<path d="M23 43L35 27h28l12 16Q49 50 23 43Z" fill="#fffaf0" stroke="#8c7f6a" stroke-width="2.2" stroke-linejoin="round"/>
<ellipse cx="49" cy="31" rx="13.5" ry="4.5" fill="#bce6f7" stroke="#6d99ad" stroke-width="1.8"/>
<g transform="translate(74 68)">
  <g fill="#f2667a" stroke="#a62940" stroke-width="1.5"><circle cy="-6" r="5.2"/><circle cx="5.7" cy="-1.8" r="5.2"/><circle cx="3.5" cy="4.8" r="5.2"/><circle cx="-3.5" cy="4.8" r="5.2"/><circle cx="-5.7" cy="-1.8" r="5.2"/></g>
  <circle r="3" fill="#ffd24c"/>
</g>`,
  },
  {
    key: 'skewers',
    kind: 'food',
    paper: 'yamabuki',
    match: /烤串|羊肉串|烧烤|沙州夜市|夜市|耀华力|炸串|串烧|沙爹|烤肉串|skewer|kebab|bbq|satay|yakitori|night market|yaowarat/i,
    svg: `
<ellipse cx="50" cy="62" rx="43" ry="24" fill="#fbf2df" stroke="#a68658" stroke-width="2.3"/>
<ellipse cx="50" cy="62" rx="35" ry="18" fill="#f0dfc0" stroke="#cfb68c" stroke-width="1.4"/>
<path d="M10 38l76 36M16 27l76 36M22 16l74 35" fill="none" stroke="#8a5a2e" stroke-width="2.4" stroke-linecap="round"/>
<g stroke="#6b3015" stroke-width="1.9" stroke-linejoin="round">
  <rect x="24" y="41" width="13" height="11" rx="3" transform="rotate(25 30 46)" fill="#bf6234"/>
  <rect x="38" y="48" width="11" height="11" rx="2.5" transform="rotate(25 43 53)" fill="#e04834"/>
  <rect x="50" y="54" width="13" height="11" rx="3" transform="rotate(25 56 59)" fill="#bf6234"/>
  <rect x="64" y="60" width="12" height="11" rx="3" transform="rotate(25 70 65)" fill="#6aa343"/>

  <rect x="30" y="30" width="13" height="11" rx="3" transform="rotate(25 36 35)" fill="#cc6d3d"/>
  <rect x="44" y="37" width="11" height="11" rx="2.5" transform="rotate(25 49 42)" fill="#6aa343"/>
  <rect x="56" y="43" width="13" height="11" rx="3" transform="rotate(25 62 48)" fill="#bf6234"/>
  <rect x="70" y="49" width="12" height="11" rx="2.5" transform="rotate(25 76 54)" fill="#e04834"/>

  <rect x="36" y="19" width="13" height="11" rx="3" transform="rotate(25 42 24)" fill="#bf6234"/>
  <rect x="50" y="26" width="12" height="11" rx="3" transform="rotate(25 56 31)" fill="#cc6d3d"/>
  <rect x="63" y="32" width="11" height="11" rx="2.5" transform="rotate(25 68 37)" fill="#f2b838"/>
</g>
<g fill="#ffe19c"><circle cx="31" cy="44" r="1.3"/><circle cx="57" cy="57" r="1.3"/><circle cx="37" cy="33" r="1.3"/><circle cx="63" cy="46" r="1.3"/><circle cx="43" cy="22" r="1.3"/></g>`,
  },
  {
    key: 'seafood',
    kind: 'food',
    paper: 'ai',
    match: /海鲜|螃蟹|龙虾|大虾|生蚝|刺身|寿司|烤鱼|牛排|烤肉|seafood|crab|lobster|oyster|sushi|sashimi|steak|fish/i,
    svg: `
<ellipse cx="50" cy="61" rx="44" ry="25" fill="#f3f8fc" stroke="#6c8fb3" stroke-width="2.3"/>
<ellipse cx="50" cy="61" rx="36" ry="19" fill="none" stroke="#b9d1e8" stroke-width="1.5"/>
<path d="M23 57c-7-4-9-13-4-19 4-4 10-3 12 2l-4 5 6 2c1 5-3 11-10 10ZM77 57c7-4 9-13 4-19-4-4-10-3-12 2l4 5-6 2c-1 5 3 11 10 10Z" fill="#e65339" stroke="#8f2414" stroke-width="2.1" stroke-linejoin="round"/>
<path d="M28 63l-11 5M29 68l-9 8M33 72l-6 9M72 63l11 5M71 68l9 8M67 72l6 9" fill="none" stroke="#8f2414" stroke-width="3.2" stroke-linecap="round"/>
<ellipse cx="50" cy="60" rx="22" ry="15.5" fill="#eb593d" stroke="#8f2414" stroke-width="2.3"/>
<path d="M35 55q13-8 28-1" fill="none" stroke="#ff9d87" stroke-width="2.5" stroke-linecap="round"/>
<circle cx="44" cy="44.5" r="2" fill="#1f2630"/><circle cx="56" cy="44.5" r="2" fill="#1f2630"/>
<path d="M70 71a10 10 0 0 1 16-7Z" fill="#f7cf46" stroke="#b58912" stroke-width="1.8" stroke-linejoin="round"/>
<g fill="#58a143"><circle cx="23" cy="72" r="3"/><circle cx="27" cy="75" r="2.6"/><circle cx="20" cy="75" r="2.3"/></g>`,
  },
  {
    key: 'coffee',
    kind: 'food',
    paper: 'kinari',
    match: /咖啡|拿铁|美式|可颂|面包|蛋糕|甜点|烘焙|下午茶|茶馆|喫茶|冰激凌|coffee|latte|espresso|cafe|croissant|cake|bakery|dessert|pastry/i,
    svg: `
<ellipse cx="44" cy="66" rx="34" ry="13" fill="#f5ede0" stroke="#9e8b72" stroke-width="2.2"/>
<path d="M70 43h7.5a7.5 7.5 0 0 1 0 15H68" fill="none" stroke="#8f3d20" stroke-width="4.8" stroke-linecap="round"/>
<path d="M70 43h7.5a7.5 7.5 0 0 1 0 15H68" fill="none" stroke="#df734b" stroke-width="2.2" stroke-linecap="round"/>
<path d="M18 37C18 57 28 67 44 67s26-10 26-30Z" fill="#df734b" stroke="#8f3d20" stroke-width="2.3" stroke-linejoin="round"/>
<path d="M70 37c0 14-6 24-16 28 5-7 8-16 8.5-26Z" fill="#bf5630"/>
<ellipse cx="44" cy="37" rx="26" ry="9" fill="#fffaf0" stroke="#8f3d20" stroke-width="2.2"/>
<ellipse cx="44" cy="37.8" rx="22" ry="6.8" fill="#7d4c29"/>
<path d="M44 41.5c-5-3-8-6-5-8.5 2-1.5 4.5 0 5 1.8.5-1.8 3-3.3 5-1.8 3 2.5 0 5.5-5 8.5Z" fill="#fff6e5"/>
<path d="M35 24c-3-4 3-7-1-12M47 22c-3-4 3-7-1-12" fill="none" stroke="#b5a692" stroke-width="2.2" stroke-linecap="round"/>
<path d="M34 79c3-11 16-18 31-16 14 2 24 11 23 20-1 6-7 8-13 4-4-3-9-4-15-3-6 0-11 2-16 4-6 2-11-2-10-9Z" fill="#eb9f3e" stroke="#965812" stroke-width="2.3" stroke-linejoin="round"/>
<path d="M47 64q4 9 2 18M62 63q4 9 1 18M75 67q2 8-1 16" fill="none" stroke="#965812" stroke-width="1.9" stroke-linecap="round"/>
<path d="M49 67q9-3 18 0" fill="none" stroke="#ffe09c" stroke-width="2.4" stroke-linecap="round"/>`,
  },
  {
    key: 'ramen',
    kind: 'food',
    paper: 'kinari',
    match: /拉面|牛肉面|兰州|黄面|担担面|乌冬|荞麦|米粉|河粉|粿条|ラーメン|うどん|そば|面|麺|粉|ramen|udon|soba|noodle|pho/i,
    svg: `
<path d="M58 7 74 42M67 5 81 41" fill="none" stroke="#74482a" stroke-width="3.4" stroke-linecap="round"/><path d="M58.5 8 69 31M67.5 6 77 30" fill="none" stroke="#cf965f" stroke-width="1.3" stroke-linecap="round"/>
<path d="M36 84h28l-2.5 7.5h-23Z" fill="#bf3625" stroke="#8c2416" stroke-width="2" stroke-linejoin="round"/>
<path d="M8 46C8 68 24 86.5 50 86.5S92 68 92 46Z" fill="#dc4532" stroke="#8c2416" stroke-width="2.4" stroke-linejoin="round"/>
<path d="M92 46C92 59 86.5 70 78 77.5c5-9 7.5-18 8-27.5Z" fill="#bf3625"/>
<path d="M12.5 58.5q37.5 12 75 0" fill="none" stroke="#fff3df" stroke-width="2.2"/>
<path d="M16 62.5q3.5 8 10 13" fill="none" stroke="#f58a70" stroke-width="2.8" stroke-linecap="round"/>
<ellipse cx="50" cy="46" rx="42" ry="13.5" fill="#f06a52" stroke="#8c2416" stroke-width="2.4"/>
<ellipse cx="50" cy="47" rx="37" ry="10.5" fill="#e8b25c"/>
<path d="M20 47.5q5-4 10 0t10 0 10 0 10 0M24 52q5-3.5 10 0t10 0 10 0 10 0M42 43q5-3 10 0t10 0" fill="none" stroke="#fbe9a8" stroke-width="2.4" stroke-linecap="round"/>
<path d="M66 32.5l15 3.5-3.5 16-14-3.5Z" fill="#2f3b33" stroke="#1b241f" stroke-width="1.5" stroke-linejoin="round"/>
<ellipse cx="37" cy="42.5" rx="9.5" ry="6.8" fill="#fffaf0" stroke="#a89a84" stroke-width="1.5"/><ellipse cx="37.5" cy="42.8" rx="4.8" ry="3.5" fill="#f5a62a"/>
<ellipse cx="58" cy="51" rx="10.5" ry="5.8" fill="#dd8f6e" stroke="#96503a" stroke-width="1.5"/><path d="M52 51q6-3.5 11-.5" fill="none" stroke="#f6c5ab" stroke-width="1.6" stroke-linecap="round"/>
<ellipse cx="22.5" cy="45" rx="5.4" ry="3.8" fill="#ffffff" stroke="#e58aa0" stroke-width="1.4"/><path d="M20.5 45q1.5-2 3.5-.5t-1 2" fill="none" stroke="#e58aa0" stroke-width="1.2" stroke-linecap="round"/>
<circle cx="46" cy="55" r="1.6" fill="#e8b25c" stroke="#5f9a3c" stroke-width="1.3"/><circle cx="50.5" cy="40.5" r="1.5" fill="#e8b25c" stroke="#5f9a3c" stroke-width="1.3"/><circle cx="72" cy="53" r="1.5" fill="#e8b25c" stroke="#5f9a3c" stroke-width="1.3"/>`,
  },

  // ==================== 34–36 通用博物馆 / 寺院梵钟 / 山海风光 ====================
  {
    key: 'artifact',
    kind: 'spot',
    paper: 'kinari',
    match: /博物|美术|展览|文物|遗址|古迹|故居|老宅|汤普森|青铜|彩陶|艺术馆|museum|gallery|heritage|artifact|thompson|exhibition/i,
    svg: `
<rect x="20" y="83" width="60" height="9" rx="2.5" fill="#7d5335" stroke="#4a2e1a" stroke-width="2.2"/>
<rect x="42" y="85.5" width="16" height="4" rx="1" fill="#f0c451"/>
<path d="M34 32c-10 1-16 8-14 17 1 6 6 10 11 11M66 32c10 1 16 8 14 17-1 6-6 10-11 11" fill="none" stroke="#753918" stroke-width="4.6" stroke-linecap="round"/>
<path d="M34 32c-10 1-16 8-14 17 1 6 6 10 11 11M66 32c10 1 16 8 14 17-1 6-6 10-11 11" fill="none" stroke="#d97f45" stroke-width="2" stroke-linecap="round"/>
<path d="M38 14h24l-3 12c14 6 21 18 19 33-2 12-9 20-16 24H38c-7-4-14-12-16-24-2-15 5-27 19-33Z" fill="#d97f45" stroke="#753918" stroke-width="2.4" stroke-linejoin="round"/>
<path d="M59 26c14 6 21 18 19 33-2 12-9 20-16 24h-9c8-6 14-15 15-27 1-12-2-22-9-30Z" fill="#b35d28"/>
<ellipse cx="50" cy="14" rx="12" ry="3.6" fill="#f2ad78" stroke="#753918" stroke-width="2"/>
<path d="M23 47q13-8 27 0t27 0M23 58q13 8 27 0t27 0" fill="none" stroke="#33241d" stroke-width="2.4"/>
<circle cx="37" cy="52.5" r="3.2" fill="#fff3d9" stroke="#33241d" stroke-width="1.6"/>
<circle cx="63" cy="52.5" r="3.2" fill="#fff3d9" stroke="#33241d" stroke-width="1.6"/>
<path d="M30 35q-5 8-4 19" fill="none" stroke="#fcbd8d" stroke-width="2.4" stroke-linecap="round"/>`,
  },
  {
    key: 'bell',
    kind: 'spot',
    paper: 'fuji',
    match: /寺|钟|鐘|院|银阁|銀閣|天龙|temple|ginkaku|tenryu/i,
    svg: `
<path d="M80.5 13.5v51M93 13.5v51" fill="none" stroke="#a38c6d" stroke-width="1.6"/>
<rect x="74.5" y="63" width="23" height="8.5" rx="3.8" fill="#cf965f" stroke="#74482a" stroke-width="2"/>
<path d="M78 65.5h15" fill="none" stroke="#efc394" stroke-width="1.4" stroke-linecap="round"/>
<rect x="8" y="6.5" width="90" height="7.5" rx="1.5" fill="#b57b49" stroke="#74482a" stroke-width="2.2"/>
<path d="M11 9h84" fill="none" stroke="#dcaa72" stroke-width="1.4" stroke-linecap="round"/>
<path d="M39.5 21q0-7 5.5-7t5.5 7" fill="none" stroke="#2f5850" stroke-width="3.2" stroke-linecap="round"/>
<path d="M28 28Q28 20 45 20T62 28L66.5 72Q67.5 79 74 81.5H16Q22.5 79 23.5 72Z" fill="#6aa093" stroke="#2f5850" stroke-width="2.4" stroke-linejoin="round"/>
<path d="M53 20.7Q62 22 62 28L66.5 72Q67.5 79 74 81.5H57Q58.5 60 53 20.7Z" fill="#528679"/>
<path d="M31.5 30 28 70" fill="none" stroke="#a9d6c8" stroke-width="2.6" stroke-linecap="round"/>
<path d="M26.8 40h36.4M24.8 62h40.4M45 21v41" fill="none" stroke="#2f5850" stroke-width="1.6"/>
<g fill="#a9d6c8"><circle cx="34" cy="45.5" r="1.5"/><circle cx="39.5" cy="45.5" r="1.5"/><circle cx="34" cy="51" r="1.5"/><circle cx="39.5" cy="51" r="1.5"/><circle cx="34" cy="56.5" r="1.5"/><circle cx="39.5" cy="56.5" r="1.5"/><circle cx="50.5" cy="45.5" r="1.5"/><circle cx="56" cy="45.5" r="1.5"/><circle cx="50.5" cy="51" r="1.5"/><circle cx="56" cy="51" r="1.5"/><circle cx="50.5" cy="56.5" r="1.5"/><circle cx="56" cy="56.5" r="1.5"/></g>
<circle cx="45" cy="70.5" r="4.4" fill="#8cc0b2" stroke="#2f5850" stroke-width="1.5"/><circle cx="45" cy="70.5" r="1.5" fill="#2f5850"/>
<path d="M16 81.5h58v3.5a2.5 2.5 0 0 1-2.5 2.5h-53A2.5 2.5 0 0 1 16 85Z" fill="#528679" stroke="#2f5850" stroke-width="2" stroke-linejoin="round"/>`,
  },
  {
    key: 'mountainsea',
    kind: 'spot',
    paper: 'ai',
    match: /山|海|岛|島|湖|湾|滩|峡|峰|自然|公园|公園|雅丹|地质|海岸|日出|风景|风光|mountain|sea|ocean|beach|island|lake|bay|coast|park|nature|yadan/i,
    svg: `
<circle cx="67" cy="26" r="14" fill="#fde396" opacity=".65"/>
<circle cx="67" cy="26" r="10" fill="#f7b738" stroke="#c47d14" stroke-width="2"/>
<path d="M8 70L34 26l25 36Z" fill="#5587a6" stroke="#2c536b" stroke-width="2.3" stroke-linejoin="round"/>
<path d="M34 26l8 11.5-5 3-3-4-3.5 4.5-4-2.5Z" fill="#fffaf0"/>
<path d="M31 72L59 34l33 38Z" fill="#5fa168" stroke="#306338" stroke-width="2.3" stroke-linejoin="round"/>
<path d="M59 34l12 38h21Z" fill="#468250"/>
<path d="M5 71q11-6 22 0t22 0 22 0 24 0v16a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5Z" fill="#3c7ec2" stroke="#1f4f82" stroke-width="2.3" stroke-linejoin="round"/>
<path d="M5 80q11-5 22 0t22 0 22 0 24 0v7a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5Z" fill="#67b0e3"/>
<path d="M13 76q6-3 12 0M43 76q6-3 12 0M72 76q6-3 12 0M26 85q7-3 14 0M59 85q7-3 14 0" fill="none" stroke="#fffdf7" stroke-width="2" stroke-linecap="round"/>`,
  },
]

export const ART_MAP: Record<ArtKey, ArtDef> = ART_LIST.reduce(
  (acc, item) => {
    acc[item.key] = item
    return acc
  },
  {} as Record<ArtKey, ArtDef>
)

export function isArtKey(value: unknown): value is ArtKey {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(ART_MAP, value)
}

const CITY_FALLBACKS: { match: RegExp; defaults: Record<JournalCategory, ArtKey> }[] = [
  {
    match: /敦煌|兰州|西安|张掖|酒泉|嘉峪关|新疆|青海|西北|喀什|乌鲁木齐|dunhuang|lanzhou|xian/i,
    defaults: { spot: 'mogao', food: 'skewers', local: 'camel' },
  },
  {
    match: /曼谷|清迈|普吉|泰国|芭提雅|东南亚|新加坡|吉隆坡|巴厘|bangkok|chiang mai|phuket|thai|singapore/i,
    defaults: { spot: 'chedi', food: 'tomyum', local: 'tuktuk' },
  },
  {
    match: /京都|大阪|东京|奈良|宇治|神户|北海道|冲绳|日本|镰仓|箱根|kyoto|osaka|tokyo|nara|uji|japan/i,
    defaults: { spot: 'ema', food: 'ramen', local: 'omamori' },
  },
]

const GENERIC_FALLBACK: Record<JournalCategory, ArtKey> = {
  spot: 'mountainsea',
  food: 'coffee',
  local: 'postcard',
}

export function pickArtDetail(
  name: string,
  category: JournalCategory,
  city = ''
): { key: ArtKey; matchedByName: boolean } {
  const clean = name.trim()
  if (clean) {
    const sameKind = ART_LIST.find((item) => item.kind === category && item.match.test(clean))
    if (sameKind) return { key: sameKind.key, matchedByName: true }
    const anyKind = ART_LIST.find((item) => item.match.test(clean))
    if (anyKind) return { key: anyKind.key, matchedByName: true }
  }

  const cityContext = `${city} ${clean}`.trim()
  if (cityContext) {
    const region = CITY_FALLBACKS.find((entry) => entry.match.test(cityContext))
    if (region) return { key: region.defaults[category], matchedByName: false }
  }

  return { key: GENERIC_FALLBACK[category] ?? 'postcard', matchedByName: false }
}

/** 按名字 + 类别 + 城市自动挑选最贴切的一款手绘小物件 */
export function pickArt(name: string, category: JournalCategory, city?: string): ArtKey {
  return pickArtDetail(name, category, city).key
}

export function resolveArt(
  savedKey: string | undefined | null,
  name: string,
  category: JournalCategory,
  city?: string
): ArtKey {
  return isArtKey(savedKey) ? savedKey : pickArt(name, category, city)
}

export function artSvgHtml(key: string, className = 'jr-art'): string {
  const def = isArtKey(key) ? ART_MAP[key] : ART_MAP.postcard
  const cls = className ? ` class="${className}"` : ''
  return `<svg${cls} viewBox="0 0 100 100" aria-hidden="true" focusable="false">${def.svg}</svg>`
}

const escXml = (raw: string): string =>
  raw.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] ?? ch)

function shortStampCenter(name: string): { text: string; size: number } {
  const trimmed = name.replace(/^(the|a|an)\s+/i, '').trim()
  const latin = trimmed.match(/^[\p{Script=Latin}\p{N}]+/u)?.[0]
  if (latin && latin.length > 1) {
    const text = latin.slice(0, 6).toUpperCase()
    return { text, size: Math.min(28, Math.round(68 / Math.max(1, text.length * 0.68))) }
  }
  const chars = Array.from(trimmed.replace(/[^\p{L}\p{N}]/gu, '')).slice(0, 2).join('') || '打卡'
  return { text: chars, size: chars.length <= 2 ? 30 : 24 }
}

function hashSeed(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i += 1) {
    h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  }
  return h >>> 0
}

/** 打卡红圆橡皮章 SVG（无内部 ID，可安全用于列表票根旁和说明牌右上角） */
export function stampSvgHtml(opts: {
  name: string
  dateText: string
  seedText: string
  size?: number
  mini?: boolean
}): string {
  const { name, dateText, seedText, size = 80, mini = false } = opts
  const seed = hashSeed(seedText)
  const tilt = ((seed % 15) - 7) || -5
  const ink = '#c4402f'
  const center = shortStampCenter(name)
  const safeCenter = escXml(center.text)
  const safeDate = escXml(dateText)

  if (mini) {
    return (
      `<svg viewBox="0 0 120 120" width="${size}" height="${size}" aria-hidden="true" focusable="false">` +
      `<g transform="rotate(${tilt} 60 60)" fill="${ink}" font-weight="800" text-anchor="middle" opacity=".86">` +
      `<circle cx="60" cy="60" r="54" fill="none" stroke="${ink}" stroke-width="6"/>` +
      `<text x="60" y="72" font-size="${Math.min(38, center.size + 8)}">${safeCenter}</text>` +
      `</g></svg>`
    )
  }

  return (
    `<svg viewBox="0 0 120 120" width="${size}" height="${size}" aria-hidden="true" focusable="false">` +
    `<g transform="rotate(${tilt} 60 60)" fill="${ink}" font-weight="800" text-anchor="middle" opacity=".88">` +
    `<circle cx="60" cy="60" r="55" fill="none" stroke="${ink}" stroke-width="4"/>` +
    `<circle cx="60" cy="60" r="44" fill="${ink}" fill-opacity=".07" stroke="${ink}" stroke-width="2.2"/>` +
    `<text x="60" y="61" font-size="${center.size}">${safeCenter}</text>` +
    `<path d="M34 69H86" stroke="${ink}" stroke-width="2"/>` +
    `<text x="60" y="91" font-size="19">${safeDate}</text>` +
    `</g></svg>`
  )
}
