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
