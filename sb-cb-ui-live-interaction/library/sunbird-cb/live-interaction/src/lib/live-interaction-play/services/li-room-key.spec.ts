import * as nodeCrypto from 'crypto'
import { TextEncoder as NodeTextEncoder } from 'util'
import { liQueryLearnerHost, liQuerySocketUrl, liRoomKey } from './li-room-key'

const CTX = { programId: 'do_P1', batchId: 'B1', sessionId: 'S1', groupId: 'grp_A' }

/** the server's rule (protocol §2), with Node's own SHA-256 */
function expectedKey(source: string): string {
  return nodeCrypto.createHash('sha256').update(source).digest('base64')
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '').slice(0, 22)
}

describe('liRoomKey', () => {
  const saved = { crypto: (globalThis as any).crypto, encoder: (globalThis as any).TextEncoder }

  beforeAll(() => {
    // jsdom may lack them; the browser has both
    if (!(globalThis as any).crypto || !(globalThis as any).crypto.subtle) {
      // the typings here predate webcrypto; the Node runtime has it
      Object.defineProperty(globalThis, 'crypto', { value: (nodeCrypto as any).webcrypto, configurable: true })
    }
    if (!(globalThis as any).TextEncoder) {
      (globalThis as any).TextEncoder = NodeTextEncoder
    }
  })

  afterAll(() => {
    Object.defineProperty(globalThis, 'crypto', { value: saved.crypto, configurable: true })
    ;(globalThis as any).TextEncoder = saved.encoder
  })

  it('is the first 22 characters of base64url(SHA-256("programId|batchId|sessionId|groupId"))', async () => {
    const key = await liRoomKey(CTX)
    expect(key).toBe(expectedKey('do_P1|B1|S1|grp_A'))
    expect(key).toHaveLength(22)
    expect(key).toMatch(/^[A-Za-z0-9_-]+$/)
  })

  it('differs for another group (a new run)', async () => {
    expect(await liRoomKey({ ...CTX, groupId: 'grp_B' })).not.toBe(await liRoomKey(CTX))
  })

  it('the query-mode learner host gives the room key as the code', done => {
    liQueryLearnerHost().getRtsCode(CTX).subscribe(code => {
      expect(code).toBe(expectedKey('do_P1|B1|S1|grp_A'))
      done()
    })
  })
})

describe('liQuerySocketUrl (protocol §1.3)', () => {
  it('puts the room, the user and the role in the URL', () => {
    expect(liQuerySocketUrl('wss://portal.example.net/rts/ws', { roomKey: 'fe-test-01', userId: 'u1', name: 'Asha', role: 'PARTICIPANT' }))
      .toBe('wss://portal.example.net/rts/ws?roomKey=fe-test-01&userId=u1&name=Asha&role=PARTICIPANT')
    expect(liQuerySocketUrl('wss://portal.example.net/rts/ws', { roomKey: 'fe-test-01', userId: 'pc1', name: 'Trainer', role: 'COORDINATOR' }))
      .toBe('wss://portal.example.net/rts/ws?roomKey=fe-test-01&userId=pc1&name=Trainer&role=COORDINATOR')
  })

  it('a stage adds view=STAGE; a name is encoded, and left out when there is none', () => {
    expect(liQuerySocketUrl('wss://d/rts/ws', { roomKey: 'k', userId: 'pc1', role: 'COORDINATOR', view: 'STAGE' }))
      .toBe('wss://d/rts/ws?roomKey=k&userId=pc1&role=COORDINATOR&view=STAGE')
    expect(liQuerySocketUrl('wss://d/rts/ws', { roomKey: 'k', userId: 'u 1', name: 'Asha K', role: 'PARTICIPANT' }))
      .toBe('wss://d/rts/ws?roomKey=k&userId=u%201&name=Asha%20K&role=PARTICIPANT')
  })
})
