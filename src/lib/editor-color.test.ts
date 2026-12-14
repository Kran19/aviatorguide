import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_TEXT_COLOR,
  isDarkOrUnreadableTextColor,
  rgbToHex,
  sanitizePastedHtml,
  stripDarkColorFromStyleAttr,
  stripDarkColorsFromHtmlString,
} from './editor-color'

test('isDarkOrUnreadableTextColor flags black, charcoal, Google Docs, Notion, and CSS vars', () => {
  const darkSamples = [
    '#000',
    '#000000',
    '#000000ff',
    '#202122',
    '#202124',
    '#0d0d0d',
    '#1f2328',
    '#333333',
    '#4b5563',
    '#6b7280',
    'rgb(32, 33, 34)',
    'rgb(32, 33, 36)',
    'rgba(0, 0, 0, 0.87)',
    'rgb(13 13 13 / 95%)',
    'hsl(0, 0%, 15%)',
    'oklch(0.2 0 0)',
    'oklab(0.22 0 0)',
    'black',
    'windowtext',
    'CanvasText',
    'currentColor',
    'inherit',
    'var(--tw-prose-body)',
    'midnightblue',
    'darkslategray',
    'transparent',
  ]

  for (const sample of darkSamples) {
    assert.equal(
      isDarkOrUnreadableTextColor(sample),
      true,
      `Expected ${sample} to be flagged as dark/unreadable`
    )
  }
})

test('isDarkOrUnreadableTextColor preserves white and bright intentional accent colors', () => {
  const brightSamples = [
    '#ffffff',
    '#10b981',
    '#22c55e',
    '#3b82f6',
    '#60a5fa',
    '#ef4444',
    '#f59e0b',
    '#ffcc00',
    '#ec4899',
    '#06b6d4',
    'rgb(255, 255, 255)',
    'rgb(16, 185, 129)',
    'oklch(0.75 0.15 160)',
    'gold',
    'white',
  ]

  for (const sample of brightSamples) {
    assert.equal(
      isDarkOrUnreadableTextColor(sample),
      false,
      `Expected ${sample} to be preserved`
    )
  }
})

test('stripMediumNeutralGrays cleans copied muted grays without touching bright accents', () => {
  assert.equal(
    isDarkOrUnreadableTextColor('#757575', { stripMediumNeutralGrays: true }),
    true
  )
  assert.equal(
    isDarkOrUnreadableTextColor('rgb(156, 163, 175)', { stripMediumNeutralGrays: true }),
    true
  )
  assert.equal(
    isDarkOrUnreadableTextColor('#10b981', { stripMediumNeutralGrays: true }),
    false
  )
  assert.equal(
    isDarkOrUnreadableTextColor('#ffcc00', { stripMediumNeutralGrays: true }),
    false
  )
})

test('stripDarkColorFromStyleAttr only removes dark color and preserves background-color and other properties', () => {
  assert.equal(
    stripDarkColorFromStyleAttr('color: rgb(32, 33, 34); font-weight: bold; background-color: #ffcc00'),
    'font-weight: bold; background-color: #ffcc00'
  )
  assert.equal(
    stripDarkColorFromStyleAttr('border-color: #000000; color: #202124 !important; text-align: justify'),
    'border-color: #000000; text-align: justify'
  )
  assert.equal(
    stripDarkColorFromStyleAttr('color: #10b981; font-style: italic'),
    'color: #10b981; font-style: italic'
  )
  assert.equal(stripDarkColorFromStyleAttr('color: rgb(32, 33, 34)'), '')
})

test('stripDarkColorsFromHtmlString and sanitizePastedHtml strip dark colors with zero data loss', () => {
  const pasted =
    '<p style="color: rgb(32, 33, 34); text-align: left;"><span style="color: #202124; font-weight: 700;">Corridor inside o</span> <a href="https://aviatorgameguide.com/test?a=1&b=2" style="color: #0000ee">Read more</a> <span style="color: #10b981">Emerald</span> <font color="#1f2328">Legacy</font></p><figure class="blog-image-wrapper"><img src="/uploads/a.png" alt="color: black inside alt > text" /></figure><table><tr><td style="color: oklch(0.2 0 0); background-color: #111111;">Cell 1</td></tr></table>'

  const cleaned = stripDarkColorsFromHtmlString(pasted, { stripMediumNeutralGrays: true })
  const cleanedPasteFallback = sanitizePastedHtml(pasted)

  for (const output of [cleaned, cleanedPasteFallback]) {
    assert.ok(output.includes('Corridor inside o'), 'Must preserve all text content')
    assert.ok(output.includes('Read more'), 'Must preserve link text')
    assert.ok(output.includes('href="https://aviatorgameguide.com/test?a=1&b=2"'), 'Must preserve href')
    assert.ok(output.includes('color: #10b981'), 'Must preserve bright accent color')
    assert.ok(output.includes('alt="color: black inside alt > text"'), 'Must preserve attributes containing > and color text')
    assert.ok(output.includes('Cell 1'), 'Must preserve table cell text')
    assert.ok(output.includes('background-color: #111111'), 'Must preserve background-color')
    assert.ok(!output.includes('rgb(32, 33, 34)'), 'Must strip dark rgb color')
    assert.ok(!output.includes('#202124'), 'Must strip dark hex color')
    assert.ok(!output.includes('oklch(0.2 0 0)'), 'Must strip dark oklch color')
    assert.ok(!output.includes('color="#1f2328"'), 'Must strip dark font color attr')
  }
})

test('stripDarkColorsFromHtmlString handles malformed HTML safely in linear time without dropping content', () => {
  const malformed = '<div class="unclosed ' + ' '.repeat(5000) + 'data-x="1">Corridor inside o</div>'
  const start = Date.now()
  const out = stripDarkColorsFromHtmlString(malformed)
  const elapsedMs = Date.now() - start
  assert.ok(out.includes('Corridor inside o'))
  assert.ok(elapsedMs < 100, `Expected linear runtime, took ${elapsedMs}ms`)
})

test('sanitizePastedHtml preserves orphan table cells and handles <mark> backgrounds without data loss', () => {
  const orphanCells =
    '<tr><td style="color: rgb(32, 33, 34)">Cell A</td><td style="color: #202124">Cell B</td></tr>'
  const cleanedCells = sanitizePastedHtml(orphanCells)
  assert.equal(cleanedCells, '<tr><td>Cell A</td><td>Cell B</td></tr>')

  const whiteMark = '<mark style="background-color: #ffffff; color: #202124">Copied</mark>'
  assert.equal(sanitizePastedHtml(whiteMark), 'Copied')

  const realHighlight =
    '<mark data-color="#ffcc00" style="background-color: #ffcc00; color: inherit">Important</mark>'
  const cleanedHighlight = sanitizePastedHtml(realHighlight)
  assert.ok(cleanedHighlight.includes('data-color="#ffcc00"'))
  assert.ok(cleanedHighlight.includes('background-color: #ffcc00'))
  assert.ok(cleanedHighlight.includes('Important'))
})

test('stripDarkColorsFromHtmlString preserves <script>/<style> blocks verbatim', () => {
  const html =
    '<p style="color: #000000">Hello</p><script>const s = "<span style=\\"color: #000000\\">x</span>";</script>'
  const out = stripDarkColorsFromHtmlString(html)
  assert.ok(out.includes('<p>Hello</p>'))
  assert.ok(out.includes('const s = "<span style=\\"color: #000000\\">x</span>";'))
})

test('rgbToHex always returns a valid 7-character hex string defaulting to white', () => {
  assert.equal(rgbToHex(undefined), DEFAULT_TEXT_COLOR)
  assert.equal(rgbToHex(''), '#ffffff')
  assert.equal(rgbToHex('white'), '#ffffff')
  assert.equal(rgbToHex('rgb(32, 33, 34)'), '#202122')
  assert.equal(rgbToHex('rgba(16, 185, 129, 0.8)'), '#10b981')
  assert.equal(rgbToHex('#abc'), '#aabbcc')
  assert.equal(rgbToHex('#10b981cc'), '#10b981')
  assert.equal(rgbToHex('oklch(0.696 0.17 162.48)'), '#00bc7d')
  assert.equal(rgbToHex('not-a-color'), '#ffffff')
})
