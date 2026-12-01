import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, NgForm } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { IonicModule, LoadingController, ToastController } from '@ionic/angular';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-login',
  templateUrl: './login.page.html',
  styleUrls: ['./login.page.scss'],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    IonicModule
  ]
})
export class LoginPage {
  credenciales = {
    correo: '',
    password: ''
  };

  constructor(
    private authService: AuthService,
    private router: Router,
    private loadingCtrl: LoadingController,
    private toastCtrl: ToastController
  ) {}

  async onSubmit(form: NgForm): Promise<void> {
    if (form.invalid) {
      form.control.markAllAsTouched();
      return;
    }

    const loading = await this.loadingCtrl.create({
      message: 'Iniciando sesión...'
    });
    await loading.present();

    this.authService
      .login({
        correo: this.credenciales.correo.trim(),
        password: this.credenciales.password
      })
      .subscribe({
        next: async (res) => {
          await loading.dismiss();
          await this.mostrarToast(res.mensaje || 'Bienvenido a GastoSnap', 'success');
          this.router.navigate(['/home'], { replaceUrl: true });
        },
        error: async (err) => {
          await loading.dismiss();
          const msg = err?.error?.mensaje || 'Credenciales inválidas o error de conexión.';
          await this.mostrarToast(msg, 'danger');
        }
      });
  }

  private async mostrarToast(message: string, color: 'success' | 'danger'): Promise<void> {
    const toast = await this.toastCtrl.create({
      message,
      duration: 2500,
      color,
      position: 'bottom'
    });
    await toast.present();
  }
}