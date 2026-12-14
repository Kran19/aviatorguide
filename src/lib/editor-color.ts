export const DEFAULT_TEXT_COLOR = '#ffffff'

const DARK_BG_RGB = { r: 10, g: 10, b: 10 } as const

export interface RgbaColor {
  r: number
  g: number
  b: number
  a: number
}

export interface DarkColorCheckOptions {
  /** When true (e.g. clipboard paste), also strip muted neutral grays copied from light-mode sites. */
  stripMediumNeutralGrays?: boolean
}

const DYNAMIC_OR_SYSTEM_DARK_KEYWORDS = new Set([
  'black',
  'windowtext',
  'canvastext',
  'text',
  'fieldtext',
  'buttontext',
  'menutext',
  'captiontext',
  'infotext',
  'currentcolor',
  'inherit',
  'initial',
  'unset',
  'revert',
  'revert-layer',
])

const CSS_NAMED_HEX: Record<string, string> = {
  aliceblue: '#f0f8ff',
  antiquewhite: '#faebd7',
  aqua: '#00ffff',
  aquamarine: '#7fffd4',
  azure: '#f0ffff',
  beige: '#f5f5dc',
  bisque: '#ffe4c4',
  black: '#000000',
  blanchedalmond: '#ffebcd',
  blue: '#0000ff',
  blueviolet: '#8a2be2',
  brown: '#a52a2a',
  burlywood: '#deb887',
  cadetblue: '#5f9ea0',
  chartreuse: '#7fff00',
  chocolate: '#d2691e',
  coral: '#ff7f50',
  cornflowerblue: '#6495ed',
  cornsilk: '#fff8dc',
  crimson: '#dc143c',
  cyan: '#00ffff',
  darkblue: '#00008b',
  darkcyan: '#008b8b',
  darkgoldenrod: '#b8860b',
  darkgray: '#a9a9a9',
  darkgrey: '#a9a9a9',
  darkgreen: '#006400',
  darkkhaki: '#bdb76b',
  darkmagenta: '#8b008b',
  darkolivegreen: '#556b2f',
  darkorange: '#ff8c00',
  darkorchid: '#9932cc',
  darkred: '#8b0000',
  darksalmon: '#e9967a',
  darkseagreen: '#8fbc8f',
  darkslateblue: '#483d8b',
  darkslategray: '#2f4f4f',
  darkslategrey: '#2f4f4f',
  darkturquoise: '#00ced1',
  darkviolet: '#9400d3',
  deeppink: '#ff1493',
  deepskyblue: '#00bfff',
  dimgray: '#696969',
  dimgrey: '#696969',
  dodgerblue: '#1e90ff',
  firebrick: '#b22222',
  floralwhite: '#fffaf0',
  forestgreen: '#228b22',
  fuchsia: '#ff00ff',
  gainsboro: '#dcdcdc',
  ghostwhite: '#f8f8ff',
  gold: '#ffd700',
  goldenrod: '#daa520',
  gray: '#808080',
  grey: '#808080',
  green: '#008000',
  greenyellow: '#adff2f',
  honeydew: '#f0fff0',
  hotpink: '#ff69b4',
  indianred: '#cd5c5c',
  indigo: '#4b0082',
  ivory: '#fffff0',
  khaki: '#f0e68c',
  lavender: '#e6e6fa',
  lavenderblush: '#fff0f5',
  lawngreen: '#7cfc00',
  lemonchiffon: '#fffacd',
  lightblue: '#add8e6',
  lightcoral: '#f08080',
  lightcyan: '#e0ffff',
  lightgoldenrodyellow: '#fafad2',
  lightgray: '#d3d3d3',
  lightgrey: '#d3d3d3',
  lightgreen: '#90ee90',
  lightpink: '#ffb6c1',
  lightsalmon: '#ffa07a',
  lightseagreen: '#20b2aa',
  lightskyblue: '#87cefa',
  lightslategray: '#778899',
  lightslategrey: '#778899',
  lightsteelblue: '#b0c4de',
  lightyellow: '#ffffe0',
  lime: '#00ff00',
  limegreen: '#32cd32',
  linen: '#faf0e6',
  magenta: '#ff00ff',
  maroon: '#800000',
  mediumaquamarine: '#66cdaa',
  mediumblue: '#0000cd',
  mediumorchid: '#ba55d3',
  mediumpurple: '#9370db',
  mediumseagreen: '#3cb371',
  mediumslateblue: '#7b68ee',
  mediumspringgreen: '#00fa9a',
  mediumturquoise: '#48d1cc',
  mediumvioletred: '#c71585',
  midnightblue: '#191970',
  mintcream: '#f5fffa',
  mistyrose: '#ffe4e1',
  moccasin: '#ffe4b5',
  navajowhite: '#ffdead',
  navy: '#000080',
  oldlace: '#fdf5e6',
  olive: '#808000',
  olivedrab: '#6b8e23',
  orange: '#ffa500',
  orangered: '#ff4500',
  orchid: '#da70d6',
  palegoldenrod: '#eee8aa',
  palegreen: '#98fb98',
  paleturquoise: '#afeeee',
  palevioletred: '#db7093',
  papayawhip: '#ffefd5',
  peachpuff: '#ffdab9',
  peru: '#cd853f',
  pink: '#ffc0cb',
  plum: '#dda0dd',
  powderblue: '#b0e0e6',
  purple: '#800080',
  rebeccapurple: '#663399',
  red: '#ff0000',
  rosybrown: '#bc8f8f',
  royalblue: '#4169e1',
  saddlebrown: '#8b4513',
  salmon: '#fa8072',
  sandybrown: '#f4a460',
  seagreen: '#2e8b57',
  seashell: '#fff5ee',
  sienna: '#a0522d',
  silver: '#c0c0c0',
  skyblue: '#87ceeb',
  slateblue: '#6a5acd',
  slategray: '#708090',
  slategrey: '#708090',
  snow: '#fffafa',
  springgreen: '#00ff7f',
  steelblue: '#4682b4',
  tan: '#d2b48c',
  teal: '#008080',
  thistle: '#d8bfd8',
  tomato: '#ff6347',
  turquoise: '#40e0d0',
  violet: '#ee82ee',
  wheat: '#f5deb3',
  white: '#ffffff',
  whitesmoke: '#f5f5f5',
  yellow: '#ffff00',
  yellowgreen: '#9acd32',
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)))
}

function clampAlpha(a: number): number {
  return Math.max(0, Math.min(1, a))
}

function parseAlphaToken(token?: string): number | null {
  if (!token) return 1
  const t = token.trim().toLowerCase()
  if (t.endsWith('%')) {
    const num = parseFloat(t.slice(0, -1))
    return Number.isFinite(num) ? clampAlpha(num / 100) : null
  }
  const num = parseFloat(t)
  return Number.isFinite(num) ? clampAlpha(num) : null
}

function parseRgbChannel(token: string): number | null {
  const t = token.trim().toLowerCase()
  if (t.endsWith('%')) {
    const pct = parseFloat(t.slice(0, -1))
    return Number.isFinite(pct) ? clampByte((pct / 100) * 255) : null
  }
  const num = parseFloat(t)
  return Number.isFinite(num) ? clampByte(num) : null
}

function parseAngleDegrees(token: string): number | null {
  const t = token.trim().toLowerCase()
  if (t.endsWith('deg')) {
    const n = parseFloat(t.slice(0, -3))
    return Number.isFinite(n) ? n : null
  }
  if (t.endsWith('rad')) {
    const n = parseFloat(t.slice(0, -3))
    return Number.isFinite(n) ? (n * 180) / Math.PI : null
  }
  if (t.endsWith('turn')) {
    const n = parseFloat(t.slice(0, -4))
    return Number.isFinite(n) ? n * 360 : null
  }
  if (t.endsWith('grad')) {
    const n = parseFloat(t.slice(0, -4))
    return Number.isFinite(n) ? n * 0.9 : null
  }
  const n = parseFloat(t)
  return Number.isFinite(n) ? n : null
}

function parsePercentOrUnit(token: string, percentScale: number): number | null {
  const t = token.trim().toLowerCase()
  if (t.endsWith('%')) {
    const n = parseFloat(t.slice(0, -1))
    return Number.isFinite(n) ? (n / 100) * percentScale : null
  }
  const n = parseFloat(t)
  return Number.isFinite(n) ? n : null
}

function linearSrgbToByte(c: number): number {
  const clamped = Math.max(0, Math.min(1, c))
  const srgb =
    clamped <= 0.0031308
      ? 12.92 * clamped
      : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055
  return clampByte(srgb * 255)
}

function oklabToRgba(L: number, a: number, b: number, alpha: number): RgbaColor {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b
  const s_ = L - 0.0894841775 * a - 1.291485548 * b

  const l = l_ * l_ * l_
  const m = m_ * m_ * m_
  const s = s_ * s_ * s_

  const rLin = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s
  const gLin = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s
  const bLin = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s

  return {
    r: linearSrgbToByte(rLin),
    g: linearSrgbToByte(gLin),
    b: linearSrgbToByte(bLin),
    a: clampAlpha(alpha),
  }
}

function hslToRgba(hDeg: number, sPct: number, lPct: number, alpha: number): RgbaColor {
  const h = (((hDeg % 360) + 360) % 360) / 360
  const s = Math.max(0, Math.min(100, sPct)) / 100
  const l = Math.max(0, Math.min(100, lPct)) / 100

  if (s === 0) {
    const val = clampByte(l * 255)
    return { r: val, g: val, b: val, a: clampAlpha(alpha) }
  }

  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t
    if (tt < 0) tt += 1
    if (tt > 1) tt -= 1
    if (tt < 1 / 6) return p + (q - p) * 6 * tt
    if (tt < 1 / 2) return q
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6
    return p
  }

  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  return {
    r: clampByte(hue2rgb(p, q, h + 1 / 3) * 255),
    g: clampByte(hue2rgb(p, q, h) * 255),
    b: clampByte(hue2rgb(p, q, h - 1 / 3) * 255),
    a: clampAlpha(alpha),
  }
}

function parseHexColor(hex: string): RgbaColor | null {
  const clean = hex.slice(1)
  if (/^[0-9a-f]{3}$/i.test(clean)) {
    return {
      r: parseInt(clean[0] + clean[0], 16),
      g: parseInt(clean[1] + clean[1], 16),
      b: parseInt(clean[2] + clean[2], 16),
      a: 1,
    }
  }
  if (/^[0-9a-f]{4}$/i.test(clean)) {
    return {
      r: parseInt(clean[0] + clean[0], 16),
      g: parseInt(clean[1] + clean[1], 16),
      b: parseInt(clean[2] + clean[2], 16),
      a: parseInt(clean[3] + clean[3], 16) / 255,
    }
  }
  if (/^[0-9a-f]{6}$/i.test(clean)) {
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16),
      a: 1,
    }
  }
  if (/^[0-9a-f]{8}$/i.test(clean)) {
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16),
      a: parseInt(clean.slice(6, 8), 16) / 255,
    }
  }
  return null
}

function splitFnArgs(body: string): { parts: string[]; alphaToken?: string } {
  const slashIdx = body.indexOf('/')
  const mainPart = slashIdx === -1 ? body : body.slice(0, slashIdx)
  const alphaToken = slashIdx === -1 ? undefined : body.slice(slashIdx + 1).trim()
  const parts = mainPart.includes(',')
    ? mainPart.split(',').map((s) => s.trim()).filter(Boolean)
    : mainPart.trim().split(/\s+/).filter(Boolean)

  if (slashIdx === -1 && parts.length === 4) {
    return { parts: parts.slice(0, 3), alphaToken: parts[3] }
  }
  return { parts, alphaToken }
}

function resolveColorViaDom(raw: string): string | null {
  if (typeof document === 'undefined' || !document.body) return null
  const probe = document.createElement('span')
  probe.style.display = 'none'
  probe.style.color = ''
  probe.style.color = raw
  if (!probe.style.color) return null
  document.body.appendChild(probe)
  try {
    return getComputedStyle(probe).color || null
  } finally {
    probe.remove()
  }
}

export function normalizeColorValue(color?: string | null): string {
  if (!color) return ''
  return color
    .trim()
    .replace(/['"]+/g, '')
    .replace(/\s*!important\s*$/i, '')
    .trim()
}

export function isDynamicOrUnresolvedColorKeyword(color?: string | null): boolean {
  const lower = normalizeColorValue(color).toLowerCase()
  if (!lower) return false
  if (DYNAMIC_OR_SYSTEM_DARK_KEYWORDS.has(lower)) return true
  if (lower.includes('var(') || lower.includes('env(') || lower.includes('light-dark(')) {
    return true
  }
  return false
}

export function parseCssColorToRgba(color?: string | null): RgbaColor | null {
  const normalized = normalizeColorValue(color)
  if (!normalized) return null
  const lower = normalized.toLowerCase()

  if (lower === 'transparent') {
    return { r: 0, g: 0, b: 0, a: 0 }
  }
  if (isDynamicOrUnresolvedColorKeyword(lower)) {
    return null
  }
  if (CSS_NAMED_HEX[lower]) {
    return parseHexColor(CSS_NAMED_HEX[lower])
  }
  if (lower.startsWith('#')) {
    return parseHexColor(lower)
  }

  const rgbMatch = lower.match(/^rgba?\((.+)\)$/)
  if (rgbMatch) {
    const { parts, alphaToken } = splitFnArgs(rgbMatch[1])
    if (parts.length === 3) {
      const r = parseRgbChannel(parts[0])
      const g = parseRgbChannel(parts[1])
      const b = parseRgbChannel(parts[2])
      const a = parseAlphaToken(alphaToken)
      if (r !== null && g !== null && b !== null && a !== null) {
        return { r, g, b, a }
      }
    }
  }

  const hslMatch = lower.match(/^hsla?\((.+)\)$/)
  if (hslMatch) {
    const { parts, alphaToken } = splitFnArgs(hslMatch[1])
    if (parts.length === 3) {
      const h = parseAngleDegrees(parts[0])
      const s = parsePercentOrUnit(parts[1], 100)
      const l = parsePercentOrUnit(parts[2], 100)
      const a = parseAlphaToken(alphaToken)
      if (h !== null && s !== null && l !== null && a !== null) {
        return hslToRgba(h, s, l, a)
      }
    }
  }

  const oklchMatch = lower.match(/^oklch\((.+)\)$/)
  if (oklchMatch) {
    const { parts, alphaToken } = splitFnArgs(oklchMatch[1])
    if (parts.length === 3) {
      const L = parsePercentOrUnit(parts[0], 1)
      const C = parsePercentOrUnit(parts[1], 0.4)
      const H = parseAngleDegrees(parts[2])
      const a = parseAlphaToken(alphaToken)
      if (L !== null && C !== null && H !== null && a !== null) {
        const rad = (H * Math.PI) / 180
        return oklabToRgba(L, C * Math.cos(rad), C * Math.sin(rad), a)
      }
    }
  }

  const oklabMatch = lower.match(/^oklab\((.+)\)$/)
  if (oklabMatch) {
    const { parts, alphaToken } = splitFnArgs(oklabMatch[1])
    if (parts.length === 3) {
      const L = parsePercentOrUnit(parts[0], 1)
      const aLab = parsePercentOrUnit(parts[1], 0.4)
      const bLab = parsePercentOrUnit(parts[2], 0.4)
      const a = parseAlphaToken(alphaToken)
      if (L !== null && aLab !== null && bLab !== null && a !== null) {
        return oklabToRgba(L, aLab, bLab, a)
      }
    }
  }

  const srgbMatch = lower.match(/^color\(\s*srgb\s+(.+)\)$/)
  if (srgbMatch) {
    const { parts, alphaToken } = splitFnArgs(srgbMatch[1])
    if (parts.length === 3) {
      const r = parsePercentOrUnit(parts[0], 1)
      const g = parsePercentOrUnit(parts[1], 1)
      const b = parsePercentOrUnit(parts[2], 1)
      const a = parseAlphaToken(alphaToken)
      if (r !== null && g !== null && b !== null && a !== null) {
        return {
          r: clampByte(r * 255),
          g: clampByte(g * 255),
          b: clampByte(b * 255),
          a,
        }
      }
    }
  }

  // Fallback for lab(), lch(), hwb(), color-mix(), etc. in browser runtime
  const domResolved = resolveColorViaDom(normalized)
  if (domResolved && domResolved.toLowerCase() !== lower) {
    return parseCssColorToRgba(domResolved)
  }

  return null
}

function channelToLinear(byteVal: number): number {
  const s = byteVal / 255
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
}

export function getRelativeLuminanceOnDarkBg(rgba: RgbaColor): {
  luminance: number
  spread: number
} {
  const r = rgba.r * rgba.a + DARK_BG_RGB.r * (1 - rgba.a)
  const g = rgba.g * rgba.a + DARK_BG_RGB.g * (1 - rgba.a)
  const b = rgba.b * rgba.a + DARK_BG_RGB.b * (1 - rgba.a)
  const luminance =
    0.2126 * channelToLinear(r) +
    0.7152 * channelToLinear(g) +
    0.0722 * channelToLinear(b)
  const spread = Math.max(r, g, b) - Math.min(r, g, b)
  return { luminance, spread }
}

export function isDarkOrUnreadableTextColor(
  color?: string | null,
  options: DarkColorCheckOptions = {}
): boolean {
  const normalized = normalizeColorValue(color)
  if (!normalized) return false
  if (isDynamicOrUnresolvedColorKeyword(normalized)) return true

  const rgba = parseCssColorToRgba(normalized)
  if (!rgba) {
    // Unknown external color keyword/expression -> treat as unreadable so text safely defaults to white.
    return true
  }
  if (rgba.a <= 0.15) return true

  const { luminance, spread } = getRelativeLuminanceOnDarkBg(rgba)
  if (luminance < 0.18) {
    return true
  }
  if (options.stripMediumNeutralGrays && spread <= 28 && luminance < 0.75) {
    return true
  }
  return false
}

function isWhiteOrDarkBackgroundColor(color?: string | null): boolean {
  const normalized = normalizeColorValue(color)
  if (!normalized) return false
  const lower = normalized.toLowerCase()
  if (lower === 'transparent' || lower === 'none' || lower === 'initial' || lower === 'inherit') {
    return true
  }
  const rgba = parseCssColorToRgba(normalized)
  if (!rgba) return true
  if (rgba.a <= 0.08) return true
  const { luminance, spread } = getRelativeLuminanceOnDarkBg(rgba)
  // Strip white/off-white light-mode backgrounds (which would make white text invisible) and near-black backgrounds
  if (luminance > 0.8 && spread <= 30) return true
  if (luminance < 0.06 && spread <= 20) return true
  return false
}

export function rgbToHex(color?: string | null): string {
  const rgba = parseCssColorToRgba(color)
  if (!rgba) return DEFAULT_TEXT_COLOR
  const r = clampByte(rgba.r).toString(16).padStart(2, '0')
  const g = clampByte(rgba.g).toString(16).padStart(2, '0')
  const b = clampByte(rgba.b).toString(16).padStart(2, '0')
  return `#${r}${g}${b}`
}

function splitCssDeclarations(styleText: string): string[] {
  const declarations: string[] = []
  let current = ''
  let parenDepth = 0
  let quoteChar: '"' | "'" | null = null

  for (let i = 0; i < styleText.length; i++) {
    const ch = styleText[i]
    if (quoteChar) {
      current += ch
      if (ch === quoteChar && styleText[i - 1] !== '\\') {
        quoteChar = null
      }
      continue
    }
    if (ch === '"' || ch === "'") {
      quoteChar = ch
      current += ch
      continue
    }
    if (ch === '(') {
      parenDepth++
      current += ch
      continue
    }
    if (ch === ')' && parenDepth > 0) {
      parenDepth--
      current += ch
      continue
    }
    if (ch === ';' && parenDepth === 0) {
      if (current.trim()) declarations.push(current.trim())
      current = ''
      continue
    }
    current += ch
  }
  if (current.trim()) declarations.push(current.trim())
  return declarations
}

export function stripDarkColorFromStyleAttr(
  styleValue: string,
  options: DarkColorCheckOptions = {}
): string {
  if (!styleValue) return ''
  const declarations = splitCssDeclarations(styleValue)
  const kept: string[] = []

  for (const decl of declarations) {
    const colonIdx = decl.indexOf(':')
    if (colonIdx === -1) {
      kept.push(decl)
      continue
    }
    const prop = decl.slice(0, colonIdx).trim().toLowerCase()
    const val = decl.slice(colonIdx + 1).trim()
    if (prop === 'color' && isDarkOrUnreadableTextColor(val, options)) {
      continue
    }
    kept.push(decl)
  }

  return kept.join('; ')
}

function stripLightOrBlackMarkHighlight(html: string): string {
  // Unwrap <mark> tags only when their background-color is white/off-white/black/transparent
  // (e.g. light-mode copy wrapper), preserving all inner text/nodes and keeping real colored highlights.
  return html.replace(
    /<mark\b([^>]*)>([\s\S]*?)<\/mark>/gi,
    (fullMatch, rawAttrs: string, innerHtml: string) => {
      const dataColorMatch = rawAttrs.match(/\sdata-color\s*=\s*(["'])([\s\S]*?)\1/i)
      const styleMatch = rawAttrs.match(/\sstyle\s*=\s*(["'])([\s\S]*?)\1/i)
      const styleBg = styleMatch ? getStylePropertyValue(styleMatch[2], 'background-color') : ''
      const bg = dataColorMatch?.[2] || styleBg
      if (!bg || !isWhiteOrDarkBackgroundColor(bg)) {
        return fullMatch
      }
      const cleanedAttrs = rawAttrs
        .replace(/\sdata-color\s*=\s*(["'])[\s\S]*?\1/gi, '')
        .replace(/(\s+style\s*=\s*)(["'])([\s\S]*?)\2/gi, (_m, prefix: string, q: string, s: string) => {
          const nextStyle = stripPropertyFromStyleAttr(s, 'background-color')
          return nextStyle ? `${prefix}${q}${nextStyle}${q}` : ''
        })
        .trim()
      if (!cleanedAttrs) {
        return innerHtml
      }
      return `<span ${cleanedAttrs}>${innerHtml}</span>`
    }
  )
}

function getStylePropertyValue(styleValue: string, propName: string): string {
  const target = propName.toLowerCase()
  const declarations = splitCssDeclarations(styleValue)
  for (const decl of declarations) {
    const colonIdx = decl.indexOf(':')
    if (colonIdx === -1) continue
    if (decl.slice(0, colonIdx).trim().toLowerCase() === target) {
      return decl.slice(colonIdx + 1).trim()
    }
  }
  return ''
}

export function sanitizePastedHtml(html: string): string {
  if (!html) return html
  // Clean inline colors linearly without passing fragments through DOMParser HTML5 tree building,
  // ensuring partial table rows/cells (<tr>/<td>), custom nodes, and comments are never dropped.
  const withoutDarkColors = stripDarkColorsFromHtmlString(html, {
    stripMediumNeutralGrays: true,
  })
  return stripLightOrBlackMarkHighlight(withoutDarkColors)
}

function stripPropertyFromStyleAttr(styleValue: string, propName: string): string {
  if (!styleValue) return ''
  const target = propName.toLowerCase()
  const declarations = splitCssDeclarations(styleValue)
  const kept = declarations.filter((decl) => {
    const colonIdx = decl.indexOf(':')
    if (colonIdx === -1) return true
    return decl.slice(0, colonIdx).trim().toLowerCase() !== target
  })
  return kept.join('; ')
}

function cleanTagAttributes(
  tagName: string,
  rawAttrs: string,
  options: DarkColorCheckOptions
): string {
  if (!rawAttrs) return rawAttrs

  let updatedAttrs = rawAttrs.replace(
    /(\s+style\s*=\s*)(["'])([\s\S]*?)\2/gi,
    (_m, prefix: string, quote: string, styleVal: string) => {
      const cleaned = stripDarkColorFromStyleAttr(styleVal, options)
      return cleaned ? `${prefix}${quote}${cleaned}${quote}` : ''
    }
  )

  if (tagName.toLowerCase() === 'font') {
    updatedAttrs = updatedAttrs.replace(
      /(\s+color\s*=\s*)(["'])([\s\S]*?)\2/gi,
      (attrMatch, _p: string, _q: string, colorVal: string) =>
        isDarkOrUnreadableTextColor(colorVal, options) ? '' : attrMatch
    )
  }

  return updatedAttrs
}

export function stripDarkColorsFromHtmlString(
  html: string,
  options: DarkColorCheckOptions = {}
): string {
  if (!html) return html

  const out: string[] = []
  let i = 0
  const len = html.length

  while (i < len) {
    const lt = html.indexOf('<', i)
    if (lt === -1) {
      out.push(html.slice(i))
      break
    }

    if (lt > i) {
      out.push(html.slice(i, lt))
    }

    // HTML comments or declarations (<!...>, <?...>)
    if (html[lt + 1] === '!' || html[lt + 1] === '?') {
      const endMarker = html.startsWith('<!--', lt) ? '-->' : '>'
      const closeIdx = html.indexOf(endMarker, lt + 2)
      if (closeIdx === -1) {
        out.push(html.slice(lt))
        break
      }
      const endPos = closeIdx + endMarker.length
      out.push(html.slice(lt, endPos))
      i = endPos
      continue
    }

    // Read tag name (skip closing tags like </div>)
    let p = lt + 1
    const isClosing = html[p] === '/'
    if (isClosing) {
      const closeGt = html.indexOf('>', p)
      if (closeGt === -1) {
        out.push(html.slice(lt))
        break
      }
      out.push(html.slice(lt, closeGt + 1))
      i = closeGt + 1
      continue
    }

    const nameStart = p
    while (p < len && /[a-zA-Z0-9-]/.test(html[p])) {
      p++
    }
    const tagName = html.slice(nameStart, p)
    if (!tagName || !/^[a-zA-Z]/.test(tagName)) {
      out.push('<')
      i = lt + 1
      continue
    }

    // Linear scan to the tag's closing '>' while respecting quoted attributes
    let quote: '"' | "'" | null = null
    let gt = -1
    for (let q = p; q < len; q++) {
      const ch = html[q]
      if (quote) {
        if (ch === quote) quote = null
      } else if (ch === '"' || ch === "'") {
        quote = ch
      } else if (ch === '>') {
        gt = q
        break
      }
    }

    if (gt === -1) {
      out.push(html.slice(lt))
      break
    }

    let attrEnd = gt
    let selfClose = ''
    if (gt > p && html[gt - 1] === '/') {
      attrEnd = gt - 1
      selfClose = '/'
    }

    const lowerTag = tagName.toLowerCase()
    const rawAttrs = html.slice(p, attrEnd)
    const cleanedAttrs =
      lowerTag === 'script' || lowerTag === 'style'
        ? rawAttrs
        : cleanTagAttributes(tagName, rawAttrs, options)

    out.push(`<${tagName}${cleanedAttrs}${selfClose}>`)
    i = gt + 1

    // Skip raw contents of <script> and <style> verbatim
    if ((lowerTag === 'script' || lowerTag === 'style') && !selfClose) {
      const closeTagRe = new RegExp(`</${lowerTag}\\s*>`, 'i')
      const rest = html.slice(i)
      const match = closeTagRe.exec(rest)
      if (!match) {
        out.push(rest)
        break
      }
      out.push(rest.slice(0, match.index + match[0].length))
      i += match.index + match[0].length
    }
  }

  return out.join('')
}
