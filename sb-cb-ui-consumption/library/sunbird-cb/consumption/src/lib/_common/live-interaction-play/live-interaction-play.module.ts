import { NgModule } from '@angular/core'
import { CommonModule } from '@angular/common'
import { MatDialogModule } from '@angular/material/dialog'
import { MatIconModule } from '@angular/material/icon'
import { MatSnackBarModule } from '@angular/material/snack-bar'
import { DialogComponentsModule } from '../dialog-components/dialog-components.module'
import { LiCoordinatorComponent } from './containers/li-coordinator/li-coordinator.component'
import { LiBannerComponent } from './ui/li-banner/li-banner.component'
import { LiPersonRowComponent } from './ui/li-person-row/li-person-row.component'
import { LiPlayHeaderComponent } from './ui/li-play-header/li-play-header.component'
import { LiQrPanelComponent } from './ui/li-qr-panel/li-qr-panel.component'
import { LiStatusPillComponent } from './ui/li-status-pill/li-status-pill.component'

/**
 * Live Interaction run time (screens spec §3): the shared presentational pieces, the socket state layer and the
 * containers, for the Program Coordinator page and the learner player. Independent of LiveInteractionModule
 * (authoring), whose model types only it uses.
 * The host provides LI_PLAY_HOST, and may provide LIVE_INTERACTION_PLAY_CONFIG and LI_RTS_CONNECTION_FACTORY.
 */
@NgModule({
  declarations: [
    LiStatusPillComponent,
    LiPersonRowComponent,
    LiQrPanelComponent,
    LiBannerComponent,
    LiPlayHeaderComponent,
    LiCoordinatorComponent,
  ],
  imports: [
    CommonModule,
    MatDialogModule,
    MatIconModule,
    MatSnackBarModule,
    DialogComponentsModule,
  ],
  exports: [
    LiStatusPillComponent,
    LiPersonRowComponent,
    LiQrPanelComponent,
    LiBannerComponent,
    LiPlayHeaderComponent,
    LiCoordinatorComponent,
  ],
})
export class LiveInteractionPlayModule { }
