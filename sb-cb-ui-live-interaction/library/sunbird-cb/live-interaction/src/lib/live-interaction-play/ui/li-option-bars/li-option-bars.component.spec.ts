import { ComponentFixture, TestBed } from '@angular/core/testing'
import { LiCountUpDirective } from '../../directives/li-count-up.directive'
import { LiOptionBarsComponent, liBarRows, liPercent } from './li-option-bars.component'

const options = [{ id: 'o1', text: 'Red' }, { id: 'o2', text: '<b>Blue</b><script>alert(1)</script>' }, { id: 'o3', text: 'Green' }]

describe('liBarRows', () => {
  it('makes the most chosen option the leader and the rest "other", with % of the respondents', () => {
    const rows = liBarRows(options, [14, 20, 0], 34, [], false, 'live')
    expect(rows.map(row => [row.tone, row.percent, row.count])).toEqual([['other', 41, 14], ['leader', 59, 20], ['other', 0, 0]])
  })

  it('marks every option tied for the lead', () => {
    expect(liBarRows(options, [3, 3, 1], 7, [], false, 'live').map(row => row.tone)).toEqual(['leader', 'leader', 'other'])
  })

  it('shows empty grey bars with no answers', () => {
    expect(liBarRows(options, [], null, [], false, 'live').map(row => [row.tone, row.percent])).toEqual([['empty', 0], ['empty', 0], ['empty', 0]])
  })

  it('turns the correct option green once revealed, the others keeping their live colours', () => {
    const rows = liBarRows(options, [5, 1, 1], 7, ['o2'], true, 'live')
    expect(rows.map(row => [row.tone, row.correct])).toEqual([['leader', false], ['correct', true], ['other', false]])
  })

  it('does not show the answer key before reveal', () => {
    expect(liBarRows(options, [5, 1, 1], 7, ['o2'], false, 'live').some(row => row.correct)).toBe(false)
  })

  it('colours a report purple with the correct option green', () => {
    expect(liBarRows(options, [5, 1, 1], 7, ['o1'], false, 'report').map(row => row.tone)).toEqual(['correct', 'report', 'report'])
  })

  it('takes % of the counts\' sum without a total (multiple choice counts each pick)', () => {
    expect(liBarRows(options, [2, 2, 0], null, [], false, 'live').map(row => row.percent)).toEqual([50, 50, 0])
    expect(liPercent(1, 0)).toBe(0)
    expect(liPercent(3, 2)).toBe(100)
  })
})

describe('LiOptionBarsComponent', () => {
  let fixture: ComponentFixture<LiOptionBarsComponent>

  function render(inputs: Partial<LiOptionBarsComponent>): HTMLElement {
    fixture = TestBed.createComponent(LiOptionBarsComponent)
    Object.keys(inputs).forEach(key => fixture.componentRef.setInput(key, (inputs as any)[key]))
    fixture.detectChanges()
    return fixture.nativeElement
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ declarations: [LiOptionBarsComponent, LiCountUpDirective] })
  })

  it('shows "41% (14)" per option, the leader dark, the bar at its width, and the option HTML sanitized', () => {
    const element = render({ options, counts: [14, 20, 0], total: 34 })
    const bars = Array.from(element.querySelectorAll('.li-bar')) as HTMLElement[]
    expect(bars.map(bar => bar.querySelector('.li-bar-value')!.textContent!.replace(/\s+/g, ''))).toEqual(['41%(14)', '59%(20)', '0%(0)'])
    expect(bars[1].classList).toContain('li-bar--leader')
    expect(bars[0].classList).toContain('li-bar--other')
    expect((bars[0].querySelector('.li-bar-fill') as HTMLElement).style.width).toBe('41%')
    const text = bars[1].querySelector('.li-bar-text') as HTMLElement
    expect(text.querySelector('b')!.textContent).toBe('Blue')
    expect(text.querySelector('script')).toBeNull()
  })

  it('shows an option\'s image under its text; an image-only option gets "Option n" as alt', () => {
    const element = render({
      options: [{ id: 'o1', text: 'Red', imageUrl: 'https://cdn.example.net/red.png' }, { id: 'o2', text: '', imageUrl: '/assets/blue.png' }],
      counts: [1, 0], total: 1,
    })
    const images = Array.from(element.querySelectorAll('.li-option-img')) as HTMLImageElement[]
    expect(images.map(image => image.getAttribute('src'))).toEqual(['https://cdn.example.net/red.png', '/assets/blue.png'])
    expect(images.map(image => image.getAttribute('alt'))).toEqual(['Red', 'Option 2'])
  })

  it('names each progressbar by its option label', () => {
    const element = render({ options, counts: [1, 0, 0], total: 1 })
    const tracks = Array.from(element.querySelectorAll('[role="progressbar"]')) as HTMLElement[]
    expect(tracks.length).toBe(3)
    tracks.forEach((track, index) => {
      const label = element.querySelector(`[id="${track.getAttribute('aria-labelledby')}"]`) as HTMLElement
      expect(label).toBeTruthy()
      expect(label.classList).toContain('li-bar-label')
      expect(label.closest('.li-bar')!.getAttribute('data-option-id')).toBe(options[index].id)
    })
  })

  it('marks the correct option with ✓ after reveal', () => {
    const element = render({ options, counts: [1, 2, 3], total: 6, correctIds: ['o1'], revealed: true })
    const correct = element.querySelector('.li-bar--correct') as HTMLElement
    expect(correct.getAttribute('data-option-id')).toBe('o1')
    expect(correct.querySelector('.li-bar-check')).toBeTruthy()
    expect(element.querySelector('[data-option-id="o2"]')!.classList).toContain('li-bar--other')
    expect(element.querySelector('[data-option-id="o3"]')!.classList).toContain('li-bar--leader')
  })

  it('shows the report variant with the count above and % in the bar', () => {
    const element = render({ options, counts: [6, 3, 1], total: 10, correctIds: ['o1'], variant: 'report' })
    expect(element.querySelector('.li-bars--report')).toBeTruthy()
    const first = element.querySelector('.li-bar') as HTMLElement
    expect(first.querySelector('.li-bar-count')!.textContent!.trim()).toBe('6')
    expect(first.querySelector('.li-bar-fill-percent')!.textContent!.trim()).toBe('60%')
    expect(element.querySelectorAll('.li-bar--report').length).toBe(2)
  })

  it('scrolls more than six options', () => {
    const many = Array.from({ length: 7 }, (_v, index) => ({ id: `o${index}`, text: `O${index}` }))
    expect(render({ options: many, counts: [] }).querySelector('.li-bars--scroll')).toBeTruthy()
    fixture.destroy()
    expect(render({ options, counts: [] }).querySelector('.li-bars--scroll')).toBeNull()
  })
})
