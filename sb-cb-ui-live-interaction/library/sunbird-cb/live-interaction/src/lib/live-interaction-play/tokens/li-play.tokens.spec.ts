import { LI_PLAY_DEFAULT_CONFIG, LI_PLAY_DEFAULT_LABELS, resolveLiPlayConfig } from './li-play.tokens'

describe('resolveLiPlayConfig', () => {
  it('gives the defaults without input', () => {
    const config = resolveLiPlayConfig()
    expect(config).toEqual(LI_PLAY_DEFAULT_CONFIG)
    expect(config.joinPath).toBe('apis/proxies/v8/rts/v1/join')
    expect(config.reconnect).toEqual({ delaysMs: [1000, 2000, 4000, 8000, 16000, 30000], attempts: 6 })
    expect(config.requestTimeoutMs).toBe(10000)
  })

  it('puts the host values on top, label by label', () => {
    const config = resolveLiPlayConfig({
      socketUrl: 'wss://x/rts/ws', reconnect: { attempts: 2 }, requestTimeoutMs: 500, labels: { launch: 'Start' },
    })
    expect(config.socketUrl).toBe('wss://x/rts/ws')
    expect(config.reconnect).toEqual({ delaysMs: [1000, 2000, 4000, 8000, 16000, 30000], attempts: 2 })
    expect(config.requestTimeoutMs).toBe(500)
    expect(config.labels.launch).toBe('Start')
    expect(config.labels.retry).toBe(LI_PLAY_DEFAULT_LABELS.retry)
  })
})

describe('resolveLiPlayConfig: labelSource', () => {
  it('asks the source on each read, so text loaded later shows; nothing from it falls back', () => {
    const texts: { [key: string]: string } = {}
    const config = resolveLiPlayConfig({ labels: { learnerLeave: 'Leave now' }, labelSource: key => texts[key] })
    expect(config.labels.learnerEndedTitle).toBe('Session complete!')
    expect(config.labels.learnerLeave).toBe('Leave now')
    texts['learnerEndedTitle'] = 'सत्र पूरा हुआ!'
    texts['learnerLeave'] = ''
    expect(config.labels.learnerEndedTitle).toBe('सत्र पूरा हुआ!')
    expect(config.labels.learnerLeave).toBe('Leave now')
    expect(Object.keys(config.labels)).toEqual(Object.keys(LI_PLAY_DEFAULT_LABELS))
  })

  it('a source that throws falls back to the default', () => {
    const config = resolveLiPlayConfig({ labelSource: () => { throw new Error('not ready') } })
    expect(config.labels.learnerRetrySubmit).toBe('Retry submit')
  })
})
