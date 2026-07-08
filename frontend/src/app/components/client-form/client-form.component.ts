import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ClientService } from '../../services/client.service';
import { Router, RouterLink } from '@angular/router';

@Component({
  selector: 'app-client-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './client-form.component.html',
  styleUrl: './client-form.component.scss'
})
export class ClientFormComponent {
  clientForm: FormGroup;
  submitError: string | null = null;
  isSubmitting = false;

  constructor(
    private fb: FormBuilder,
    private clientService: ClientService,
    private router: Router
  ) {
    this.clientForm = this.fb.group({
      name:    ['', [Validators.required, Validators.minLength(3)]],
      company: [''],
      email:   ['', [Validators.required, Validators.email]],
      address: ['']
    });
  }

  get name()  { return this.clientForm.get('name')!; }
  get email() { return this.clientForm.get('email')!; }

  onSubmit(): void {
    if (this.clientForm.invalid) {
      this.clientForm.markAllAsTouched();
      return;
    }

    this.isSubmitting = true;
    this.submitError = null;

    this.clientService.createClient(this.clientForm.value).subscribe({
      next: () => this.router.navigate(['/clients']),
      error: (err) => {
        this.isSubmitting = false;
        this.submitError = err.error?.error || 'Failed to save client. Please try again.';
      }
    });
  }
}
