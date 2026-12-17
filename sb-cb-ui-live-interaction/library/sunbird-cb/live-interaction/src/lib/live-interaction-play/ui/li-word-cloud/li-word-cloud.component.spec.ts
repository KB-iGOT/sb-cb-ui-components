import { ComponentFixture, TestBed } from '@angular/core/testing'
import { LI_WORD_COLOURS, LiWordCloudComponent, liAssignWordColours, liWordCloudLayout, liWordColour } from './li-word-cloud.component'

describe('liWordCloudLayout', () => {
  it('sizes words by log(count) / log(maxCount) between min and max', () => {
    const cloud = liWordCloudLayout([['a', 1], ['b', 10], ['c', 100]], 30, 10, 50)
    const size = (word: string) => cloud.find(item => item.word === word)!.size
    expect(size('c')).toBe(50)
    expect(size('b')).toBe(30)
    expect(size('a')).toBe(10)
  })

  it('places the heaviest in the middle, alternating outwards, the same way every time', () => {
    const words: [string, number][] = [['e', 1], ['a', 5], ['c', 3], ['b', 4], ['d', 2]]
    expect(liWordCloudLayout(words).map(item => item.word)).toEqual(['d', 'b', 'a', 'c', 'e'])
    expect(liWordCloudLayout(words.slice().reverse()).map(item => item.word)).toEqual(['d', 'b', 'a', 'c', 'e'])
  })

  it('keeps the top max words, merges repeats and drops empty or zero ones', () => {
    const words: [string, number][] = Array.from({ length: 40 }, (_v, index) => [`w${index}`, index + 1] as [string, number])
    expect(liWordCloudLayout(words).length).toBe(30)
    expect(liWordCloudLayout([['x', 1], ['x', 2], ['', 4], ['y', 0]])).toEqual([{ word: 'x', count: 3, size: 44, colour: liWordColour('x') }])
    expect(liWordCloudLayout(null)).toEqual([])
  })

  it('starts every word at one of the ten colours, from the word itself', () => {
    expect(LI_WORD_COLOURS).toBe(10)
    expect(liWordColour('design')).toBe(liWordColour('design'))
    const colours = ['design', 'flow', 'सरल', 'users', 'empathy', 'research'].map(liWordColour)
    expect(colours.every(colour => colour >= 0 && colour < LI_WORD_COLOURS)).toBe(true)
    expect(new Set(colours).size).toBeGreaterThan(1)
  })

  it('gives up to ten words ten different colours, then repeats', () => {
    const ten = Array.from({ length: 10 }, (_v, index) => [`w${index}`, index + 1] as [string, number])
    expect(new Set(liWordCloudLayout(ten).map(item => item.colour)).size).toBe(10)
    const twelve = Array.from({ length: 12 }, (_v, index) => [`w${index}`, index + 1] as [string, number])
    const colours = liWordCloudLayout(twelve).map(item => item.colour)
    expect(new Set(colours).size).toBe(10)
    expect(colours.every(colour => colour >= 0 && colour < LI_WORD_COLOURS)).toBe(true)
  })

  it('moves a word off a colour a shown word already has, and keeps given colours', () => {
    const colours = new Map<string, number>([['first', liWordColour('second')]])
    liAssignWordColours(['first', 'second'], colours)
    expect(colours.get('first')).toBe(liWordColour('second'))
    expect(colours.get('second')).toBe((liWordColour('second') + 1) % LI_WORD_COLOURS)
  })

  it('keeps a word\'s colour as other answers arrive', () => {
    const colours = new Map<string, number>()
    const before = liWordCloudLayout([['design', 1]], 30, 14, 44, colours)[0].colour
    const after = liWordCloudLayout([['flow', 9], ['design', 1], ['users', 5]], 30, 14, 44, colours)
    expect(after.find(item => item.word === 'design')!.colour).toBe(before)
    expect(new Set(after.map(item => item.colour)).size).toBe(3)
  })

  it('makes all words the largest size when every count is 1', () => {
    expect(liWordCloudLayout([['a', 1], ['b', 1]], 30, 14, 44).map(item => item.size)).toEqual([44, 44])
  })
})

describe('LiWordCloudComponent', () => {
  let fixture: ComponentFixture<LiWordCloudComponent>

  beforeEach(() => {
    TestBed.configureTestingModule({ declarations: [LiWordCloudComponent] })
    fixture = TestBed.createComponent(LiWordCloudComponent)
  })

  it('shows each word as text with its size and a stable colour', () => {
    fixture.componentRef.setInput('words', [['design', 4], ['<b>x</b>', 1], ['सहयोग', 2]])
    fixture.detectChanges()
    const words = Array.from(fixture.nativeElement.querySelectorAll('.li-cloud-word')) as HTMLElement[]
    expect(words.map(word => word.textContent)).toEqual(['सहयोग', 'design', '<b>x</b>'])
    const design = words[1]
    expect(design.style.fontSize).toBe('44px')
    expect(design.classList).toContain(`li-cloud-word--c${liWordColour('design')}`)
    expect(fixture.nativeElement.querySelector('b')).toBeNull()
  })

  it('keeps a word\'s element when its count changes', () => {
    fixture.componentRef.setInput('words', [['design', 1], ['flow', 2]])
    fixture.detectChanges()
    const before = fixture.nativeElement.querySelector('[data-word="design"]')
    fixture.componentRef.setInput('words', [['design', 3], ['flow', 2]])
    fixture.detectChanges()
    const after = fixture.nativeElement.querySelector('[data-word="design"]') as HTMLElement
    expect(after).toBe(before)
    expect(after.getAttribute('data-count')).toBe('3')
  })

  it('shows the empty text without words', () => {
    fixture.componentRef.setInput('emptyLabel', 'No responses yet')
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('.li-cloud-empty').textContent.trim()).toBe('No responses yet')
  })
})
