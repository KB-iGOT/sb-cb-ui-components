import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'

import { AppTocIframePageComponent } from './app-toc-iframe-page.component'

const URL_A = 'https://a.example.com/launch?x=1&y=a+b'
const URL_B = 'https://b.example.com/'

describe('AppTocIframePageComponent', () => {
  let fixture: ComponentFixture<AppTocIframePageComponent>

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppTocIframePageComponent],
      providers: [provideRouter([])],
    }).compileComponents()
    fixture = TestBed.createComponent(AppTocIframePageComponent)
    fixture.componentRef.setInput('redirectUrl', '/app/toc/ext/1')
  })

  const render = (url: any) => {
    fixture.componentRef.setInput('iframeUrl', url)
    fixture.detectChanges()
  }
  const find = (selector: string) => fixture.nativeElement.querySelector(selector)

  it('should embed a valid url, with our message as the fallback content', () => {
    render(URL_A)
    expect(find('object').getAttribute('data') ?? find('object').data).toBe(URL_A)
    expect(find('object .not-able-to-open h2').textContent).toContain('refused to open')
    expect(find('object .btn-secondary').getAttribute('href')).toBe('/app/toc/ext/1')
    const link = find('object .btn-primary')
    expect(link.getAttribute('href')).toBe(URL_A)
    expect(link.getAttribute('target')).toBe('_blank')
  })

  it('should recreate the embed when the course changes', () => {
    render(URL_A)
    const first = find('object')
    render(URL_B)
    expect(find('object')).not.toBe(first)
    expect(find('object').getAttribute('data') ?? find('object').data).toBe(URL_B)
    expect(find('object .btn-primary').getAttribute('href')).toBe(URL_B)
  })

  it('should have no late direct child in the object, which would load the course twice', () => {
    render(URL_A)
    expect(Array.from(find('object').children).map((e: any) => e.className)).toEqual(['fallback'])
  })

  it.each(['', '   ', undefined, 'javascript:alert(1)', 'https://', 'example.com'])(
    'should show the header and an invalid link message for %p', url => {
      render(url)
      expect(find('object')).toBeNull()
      expect(find('.iframe-header a[aria-label="Back"]')).not.toBeNull()
      expect(find('.not-able-to-open h2').textContent).toContain('not valid')
      expect(find('.btn-primary')).toBeNull()
    })
})
