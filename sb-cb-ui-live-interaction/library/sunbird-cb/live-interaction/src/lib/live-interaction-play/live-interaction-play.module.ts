import { NgModule } from '@angular/core'
import { CommonModule } from '@angular/common'
import { MatDialogModule } from '@angular/material/dialog'
import { MatIconModule } from '@angular/material/icon'
import { MatSnackBarModule } from '@angular/material/snack-bar'
import { LiCoordinatorComponent } from './containers/li-coordinator/li-coordinator.component'
import { LiParticipantComponent } from './containers/li-participant/li-participant.component'
import { LiPipComponent } from './containers/li-pip/li-pip.component'
import { LiStageComponent } from './containers/li-stage/li-stage.component'
import { LiCountUpDirective } from './directives/li-count-up.directive'
import { LiAnswerInputComponent } from './ui/li-answer-input/li-answer-input.component'
import { LiBannerComponent } from './ui/li-banner/li-banner.component'
import { LiConfirmDialogComponent } from './ui/li-confirm-dialog/li-confirm-dialog.component'
import { LiCountdownComponent } from './ui/li-countdown/li-countdown.component'
import { LiLeaveDialogComponent } from './ui/li-leave-dialog/li-leave-dialog.component'
import { LiLiveResultsCardComponent } from './ui/li-live-results-card/li-live-results-card.component'
import { LiPipCardComponent } from './ui/li-pip-card/li-pip-card.component'
import { LiOptionBarsComponent } from './ui/li-option-bars/li-option-bars.component'
import { LiPersonRowComponent } from './ui/li-person-row/li-person-row.component'
import { LiPlayHeaderComponent } from './ui/li-play-header/li-play-header.component'
import { LiQrPanelComponent } from './ui/li-qr-panel/li-qr-panel.component'
import { LiQuestionCardComponent } from './ui/li-question-card/li-question-card.component'
import { LiQuestionListComponent } from './ui/li-question-list/li-question-list.component'
import { LiReportQuestionComponent } from './ui/li-report-question/li-report-question.component'
import { LiReportsComponent } from './ui/li-reports/li-reports.component'
import { LiReportDownloadComponent } from './ui/li-report-download/li-report-download.component'
import { LiRespondentGroupsComponent } from './ui/li-respondent-groups/li-respondent-groups.component'
import { LiRespondentsDialogComponent } from './ui/li-respondents-dialog/li-respondents-dialog.component'
import { LiResultsComponent } from './ui/li-results/li-results.component'
import { LiStatusPillComponent } from './ui/li-status-pill/li-status-pill.component'
import { LiTextAnswersComponent } from './ui/li-text-answers/li-text-answers.component'
import { LiTimerControlComponent } from './ui/li-timer-control/li-timer-control.component'
import { LiWordCloudComponent } from './ui/li-word-cloud/li-word-cloud.component'

const LI_PLAY_PIECES = [
  LiCountUpDirective,
  LiStatusPillComponent,
  LiPersonRowComponent,
  LiQrPanelComponent,
  LiBannerComponent,
  LiConfirmDialogComponent,
  LiPlayHeaderComponent,
  LiQuestionCardComponent,
  LiOptionBarsComponent,
  LiWordCloudComponent,
  LiTextAnswersComponent,
  LiResultsComponent,
  LiCountdownComponent,
  LiTimerControlComponent,
  LiLiveResultsCardComponent,
  LiQuestionListComponent,
  LiReportQuestionComponent,
  LiReportsComponent,
  LiReportDownloadComponent,
  LiAnswerInputComponent,
  LiLeaveDialogComponent,
  LiPipCardComponent,
  LiRespondentGroupsComponent,
  LiRespondentsDialogComponent,
  LiCoordinatorComponent,
  LiStageComponent,
  LiParticipantComponent,
  LiPipComponent,
]

/**
 * Live Interaction run time (screens spec §3): the shared presentational pieces, the socket state layer and the
 * containers, for the Program Coordinator page and the learner player. Independent of the consumption library; the
 * question types in models/li-question.model.ts are the one copy, shared with live-interaction-authoring.
 * The host provides LI_PLAY_HOST, and may provide LIVE_INTERACTION_PLAY_CONFIG and LI_RTS_CONNECTION_FACTORY.
 */
@NgModule({
  declarations: LI_PLAY_PIECES,
  imports: [
    CommonModule,
    MatDialogModule,
    MatIconModule,
    MatSnackBarModule,
  ],
  exports: LI_PLAY_PIECES,
})
export class LiveInteractionPlayModule { }
