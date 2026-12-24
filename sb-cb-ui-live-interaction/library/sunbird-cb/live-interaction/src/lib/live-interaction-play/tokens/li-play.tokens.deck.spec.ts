import { LI_PLAY_DEFAULT_FEATURES, LI_PLAY_DEFAULT_TIMER, resolveLiPlayConfig } from './li-play.tokens'

describe('resolveLiPlayConfig: the Question Deck', () => {
  it('turns every feature off and gives the 120 s timer, ± 10 s, 10 s to 10 min, ending soon under 10 s', () => {
    const config = resolveLiPlayConfig()
    expect(config.features).toEqual({ updateTimer: false, hideResults: false, respondents: false, questionProgress: false })
    expect(config.features).toEqual(LI_PLAY_DEFAULT_FEATURES)
    expect(config.timer).toEqual({ defaultSec: 120, stepSec: 10, minSec: 10, maxSec: 600 })
    expect(config.timer).toEqual(LI_PLAY_DEFAULT_TIMER)
    expect(config.endingSoonSec).toBe(10)
    expect(config.labels.sessionClosed).toBe('Session closed - Responses are no longer being collected.')
    expect(config.labels.deckNotLaunchedHint).toContain('{lobby}')
  })

  it('takes the host\'s features one by one', () => {
    expect(resolveLiPlayConfig({ features: { updateTimer: true } }).features)
      .toEqual({ updateTimer: true, hideResults: false, respondents: false, questionProgress: false })
  })

  it('keeps the timer sane: min ≤ default ≤ max, positive values only', () => {
    expect(resolveLiPlayConfig({ timer: { stepSec: 30, maxSec: 60 } }).timer)
      .toEqual({ defaultSec: 60, stepSec: 30, minSec: 10, maxSec: 60 })
    expect(resolveLiPlayConfig({ timer: { defaultSec: 30 } }).timer.defaultSec).toBe(30)
    expect(resolveLiPlayConfig({ timer: { defaultSec: 5 } }).timer.defaultSec).toBe(10)
    expect(resolveLiPlayConfig({ timer: { defaultSec: 900 } }).timer.defaultSec).toBe(600)
    expect(resolveLiPlayConfig({ timer: { minSec: 60, maxSec: 30 } }).timer).toEqual({ defaultSec: 60, stepSec: 10, minSec: 60, maxSec: 60 })
    expect(resolveLiPlayConfig({ timer: { stepSec: -1 }, endingSoonSec: 0 })).toEqual(expect.objectContaining({
      timer: expect.objectContaining({ stepSec: 10 }), endingSoonSec: 10,
    }))
  })
})
