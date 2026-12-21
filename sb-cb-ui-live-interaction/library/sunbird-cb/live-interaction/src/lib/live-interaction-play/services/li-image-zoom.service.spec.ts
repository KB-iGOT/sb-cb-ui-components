import { LiPlayImageZoomService } from './li-image-zoom.service'

describe('LiPlayImageZoomService', () => {
  let service: LiPlayImageZoomService

  function image(natural: [number, number], shown: [number, number], src = 'https://portal/a.png') {
    const img = document.createElement('img')
    img.src = src
    Object.defineProperty(img, 'naturalWidth', { value: natural[0] })
    Object.defineProperty(img, 'naturalHeight', { value: natural[1] })
    Object.defineProperty(img, 'clientWidth', { value: shown[0] })
    Object.defineProperty(img, 'clientHeight', { value: shown[1] })
    img.getBoundingClientRect = () => ({ left: 10, top: 100, right: 10 + shown[0], bottom: 100 + shown[1],
      width: shown[0], height: shown[1], x: 10, y: 100, toJSON: () => ({}) })
    document.body.appendChild(img)
    return img
  }

  const hover = () => document.querySelector('.sb-uic-li-image-hover')
  const lightbox = () => document.querySelector('.sb-uic-li-image-lightbox') as HTMLElement | null
  const flush = () => new Promise(resolve => setTimeout(resolve))

  beforeEach(() => {
    document.body.innerHTML = ''
    service = new LiPlayImageZoomService(document)
  })

  afterEach(() => service.ngOnDestroy())

  it('shows a preview beside an image shown smaller than it is, and hides it', () => {
    const img = image([800, 600], [160, 120])
    service.showHover(img)
    const preview = hover() as HTMLElement
    expect(preview).not.toBeNull()
    expect(preview.querySelector('img')!.src).toBe('https://portal/a.png')
    // 800×600 fitted in 420×320 keeps its shape
    expect(preview.style.width).toBe('420px')
    expect(preview.style.height).toBe('315px')
    expect(preview.style.left).toBe(`${10 + 160 + 12}px`)

    service.hideHover()
    expect(hover()).toBeNull()
  })

  it('shows no preview for an image already shown at its size', () => {
    service.showHover(image([100, 80], [100, 80]))
    expect(hover()).toBeNull()
  })

  it('opens the image in full, and closes it with the close button, the backdrop or Escape', async () => {
    const img = image([800, 600], [160, 120])
    service.showHover(img)
    service.open(img)
    expect(hover()).toBeNull()
    expect(lightbox()).not.toBeNull()
    expect(lightbox()!.querySelector('img')!.src).toBe('https://portal/a.png')
    expect(document.activeElement).toBe(lightbox()!.querySelector('button'))

    // a click on the image itself keeps it open
    lightbox()!.querySelector('img')!.click()
    expect(service.isOpen).toBe(true)

    lightbox()!.querySelector('button')!.click()
    await flush()
    expect(lightbox()).toBeNull()

    service.open(img)
    lightbox()!.click()
    await flush()
    expect(lightbox()).toBeNull()

    service.open(img)
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    const below = jest.fn()
    document.body.addEventListener('keydown', below)
    document.body.dispatchEvent(escape)
    await flush()
    expect(lightbox()).toBeNull()
    // the dialog under it does not see that Escape
    expect(below).not.toHaveBeenCalled()
    document.body.removeEventListener('keydown', below)
  })

  it('opens one at a time, and gives focus back when closed', async () => {
    const button = document.createElement('button')
    document.body.appendChild(button)
    button.focus()
    const img = image([800, 600], [160, 120])
    service.open(img)
    service.open(img)
    expect(document.querySelectorAll('.sb-uic-li-image-lightbox').length).toBe(1)
    // no hover preview over the full view
    service.showHover(img)
    expect(hover()).toBeNull()

    service.close()
    await flush()
    expect(document.activeElement).toBe(button)
  })
})
