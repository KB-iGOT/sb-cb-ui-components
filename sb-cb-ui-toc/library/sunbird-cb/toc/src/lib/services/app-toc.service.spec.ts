import { TestBed } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { provideRouter } from '@angular/router'

import { AppTocService } from './app-toc.service'

describe('AppTocService', () => {
  beforeEach(() => TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
    ],
  }))

  it('should be created', () => {
    const service: AppTocService = TestBed.inject(AppTocService)
    expect(service).toBeTruthy()
  })

  describe('mapSessionCompletionPercentage (session attendance on the batch sessions)', () => {
    const progress = [{ contentId: 's1', status: 2, completionPercentage: 100, lastCompletedTime: '2026-12-03 10:29:00' }]
    const batchOf = () => ({ content: [{ batchAttributes: { sessionDetails_v2: [{ sessionId: 's1' }, { sessionId: 's2' }] } }] })
    const sessions = (batch: any) => batch.content[0].batchAttributes.sessionDetails_v2

    it('applies progress sent later', () => {
      const service: AppTocService = TestBed.inject(AppTocService)
      const batch = batchOf()
      service.mapSessionCompletionPercentage(batch)
      service.updateResumaData(progress)
      expect(sessions(batch)[0]).toEqual(expect.objectContaining({ completionStatus: 2, lastCompletedTime: '2026-12-03 10:29:00' }))
    })

    it('applies progress that was read before it was asked for (viewer: enrolment list after the hierarchy)', () => {
      const service: AppTocService = TestBed.inject(AppTocService)
      service.updateResumaData(progress)
      const batch = batchOf()
      service.mapSessionCompletionPercentage(batch)
      expect(sessions(batch)[0]).toEqual(expect.objectContaining({ completionStatus: 2, completionPercentage: 100 }))
      expect(sessions(batch)[1].completionStatus).toBeUndefined()
    })

    it('leaves sessions alone for progress of other content', () => {
      const service: AppTocService = TestBed.inject(AppTocService)
      service.updateResumaData([{ contentId: 'do_other', status: 2 }])
      const batch = batchOf()
      service.mapSessionCompletionPercentage(batch)
      expect(sessions(batch).every((session: any) => session.completionStatus === undefined)).toBe(true)
    })
  })
})
