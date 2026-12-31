import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Component, Inject, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MatSnackBar } from '@angular/material/snack-bar';
import { finalize } from 'rxjs/operators';
import { SharedService } from '../../modules/shared/services/shared.service';
import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

@Component({
  selector: 'app-publish-approve-request-form',
  templateUrl: './publish-approve-request-form.component.html',
  styleUrls: ['./publish-approve-request-form.component.scss'],
  standalone: false
})



export class PublishApproveRequestFormComponent implements OnInit {
  globalConfigData:any
  approvalRequestForm!: FormGroup;
  loading = false;
  minDate = new Date()
  currentAparYear = new Date()
  selectedAparYear = ''
  constructor(
    public dialogRef: MatDialogRef<PublishApproveRequestFormComponent>,
    @Inject(MAT_DIALOG_DATA) public data: { requestData: any, marketplaceAcknowledged: boolean },
    private fb: FormBuilder,
    private sharedService: SharedService,
    private snackBar: MatSnackBar
  ) { }

  ngOnInit(): void {
    this.currentAparYear = this.sharedService.portalData?.parentAppData?.configData?.cbpPlanYear?.currentYear
    this.globalConfigData = this.sharedService.portalData?.parentAppData?.configData?.cbpPlanYear    
    this.initializeForm();
    
  }

  initializeForm(): void {
    this.approvalRequestForm = this.fb.group({
      request_name: ['', [
        Validators.required,
        Validators.maxLength(70),
        Validators.pattern('^[a-zA-Z0-9 -]+$')
      ]],
      plan_year:[this.currentAparYear,[Validators.required]],
      due_date: [null, [
    Validators.required,
    futureDateValidator()
  ]]
    });
  }

  cancelForm(): void {
    this.dialogRef.close();
  }

  closeDialog(): void {
    this.dialogRef.close();
  }

  onAparSelectionChange(value: string) {
    this.selectedAparYear = value
  
  }
approveAndPublish() {

    if (this.approvalRequestForm.invalid) {
      return;
    }

    this.loading = true;

    const formValue = this.approvalRequestForm.value;

    const payload = {
      request_id:  this.data?.requestData?.demand_id || this.data?.requestData?.id,
      plan_name: formValue.request_name,
      due_date: formValue.due_date ? new Date(formValue.due_date).toISOString().split('T')[0] : null,
      plan_year: formValue.plan_year,
      marketplace_acknowledged: this.data?.marketplaceAcknowledged ?? false
    };

    console.log('payload', payload);

    this.sharedService.approveAndPublishMDOApprovalRequests(payload)
      .subscribe({
        next: (res: any) => {
          this.loading = false;

          this.snackBar.open(
            'Plan approved and published successfully',
            'X',
            {
              duration: 3000,
              panelClass: ['snackbar-success']
            }
          );

          this.dialogRef.close('success');
        },

        error: (err) => {
          this.loading = false
          console.error(err);

          const errorMessage =
            err?.error?.detail ||
            err?.error?.message ||
            'Failed to reject request';

          this.snackBar.open(
            errorMessage,
            'X',
            {
              duration: 5000,
              panelClass: ['snackbar-error']
            }
          );
        }
      });
  }

  get request_name() {
  return this.approvalRequestForm.get('request_name');
}

get due_date() {
  return this.approvalRequestForm.get('due_date');
}

get plan_year() {
  return this.approvalRequestForm.get('plan_year');
}
}

export function futureDateValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {

    if (!control.value) {
      return null;
    }

    const date = new Date(control.value);

    if (!(date instanceof Date) || isNaN(date.getTime())) {
      return { invalidDate: true };
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    date.setHours(0, 0, 0, 0);

    return date < today ? { pastDate: true } : null;
  };
}