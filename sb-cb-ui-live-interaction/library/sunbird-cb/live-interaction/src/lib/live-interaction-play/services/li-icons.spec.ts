import { LI_ICONS, liIconSvg } from './li-icons'

describe('liIconSvg', () => {
  it('wraps a 24 x 24 icon\'s paths in an SVG in the text colour', () => {
    expect(liIconSvg('check')).toBe(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">${LI_ICONS['check']}</svg>`)
  })

  it('keeps the viewBox of an icon that brings its own (Figma export, Material Symbols), in the text colour', () => {
    const started = liIconSvg('co_present')
    expect(started.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="currentColor"><path d="M3.25973')).toBe(true)
    expect(started).not.toContain('#1B4CA1')
    expect(started).not.toContain('clip')
    expect(liIconSvg('hourglass_top')).toContain('viewBox="0 -960 960 960"')
    expect((liIconSvg('hourglass_top').match(/<svg/g) || []).length).toBe(1)
  })
})
