import { NgModule } from '@angular/core'
import { CommonModule } from '@angular/common'
import { FormsModule } from '@angular/forms'
import { CKEditorModule } from '@ckeditor/ckeditor5-angular'
import { AssessmentRichTextComponent } from '../assessments/components/assessment-rich-text/assessment-rich-text.component'

/**
 * The CKEditor rich text field (`sb-uic-assessment-rich-text`) on its own, so a feature can use it
 * without pulling in the whole AssessmentModule. AssessmentModule imports this, so assessments are unchanged.
 * The host must provide 'environment' (cbpPortal) for image upload, as it already does for assessments.
 */
@NgModule({
  declarations: [AssessmentRichTextComponent],
  imports: [CommonModule, FormsModule, CKEditorModule],
  exports: [AssessmentRichTextComponent],
})
export class RichTextEditorModule { }
