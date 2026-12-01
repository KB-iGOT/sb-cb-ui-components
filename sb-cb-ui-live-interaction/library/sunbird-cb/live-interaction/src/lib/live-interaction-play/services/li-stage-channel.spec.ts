import { LiStageMessage } from '../models/li-play.model'
import { LiStageChannel, liStageChannelName } from './li-stage-channel'

class MockChannel {
  static instances: MockChannel[] = []
  onmessage: ((event: { data: any }) => void) | null = null
  readonly posted: any[] = []
  closed = false

  constructor(readonly name: string) {
    MockChannel.instances.push(this)
  }

  postMessage(message: any): void {
    this.posted.push(message)
  }

  close(): void {
    this.closed = true
  }
}

describe('LiStageChannel', () => {
  const original = (globalThis as any).BroadcastChannel
  let channel: LiStageChannel

  beforeEach(() => {
    MockChannel.instances = []
    channel = new LiStageChannel()
  })

  afterEach(() => {
    channel.ngOnDestroy()
    ;(globalThis as any).BroadcastChannel = original
  })

  it('posts on BroadcastChannel("li-<rtsCode>")', () => {
    (globalThis as any).BroadcastChannel = MockChannel
    expect(channel.open('ABC123')).toBe(true)
    expect(MockChannel.instances[0].name).toBe(liStageChannelName('ABC123'))
    expect(MockChannel.instances[0].name).toBe('li-ABC123')
    expect(channel.post('SHOW_QR')).toBe(true)
    expect(MockChannel.instances[0].posted).toEqual([{ type: 'SHOW_QR', rtsCode: 'ABC123' }])
  })

  it('passes on known commands from the other tab', () => {
    (globalThis as any).BroadcastChannel = MockChannel
    const received: LiStageMessage[] = []
    channel.messages$.subscribe(message => received.push(message))
    channel.open('ABC123')
    const mock = MockChannel.instances[0]
    mock.onmessage!({ data: { type: 'SHOW_LIVE', rtsCode: 'ABC123' } })
    mock.onmessage!({ data: { type: 'SOMETHING', rtsCode: 'ABC123' } })
    expect(received).toEqual([{ type: 'SHOW_LIVE', rtsCode: 'ABC123' }])
  })

  it('closes the channel', () => {
    (globalThis as any).BroadcastChannel = MockChannel
    channel.open('ABC123')
    channel.close()
    expect(MockChannel.instances[0].closed).toBe(true)
    expect(channel.post('SHOW_QR')).toBe(false)
  })

  it('does nothing without BroadcastChannel', () => {
    delete (globalThis as any).BroadcastChannel
    expect(channel.open('ABC123')).toBe(false)
    expect(channel.isOpen).toBe(false)
    expect(channel.post('SHOW_QR')).toBe(false)
  })
})
