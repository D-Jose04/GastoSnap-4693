import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, NgForm } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { IonicModule, LoadingController, ToastController } from '@ionic/angular';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-registro',
  templateUrl: './registro.page.html',
  styleUrls: ['./registro.page.scss'],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    IonicModule
  ]
})
export class RegistroPage {
  modelo = {
    nombre: '',
    correo: '',
    password: '',
    confirmarPassword: ''
  };

  constructor(
    private authService: AuthService,
    private router: Router,
    private loadingCtrl: LoadingController,
    private toastCtrl: ToastController
  ) {}

  get passwordsCoinciden(): boolean {
    return this.modelo.password === this.modelo.confirmarPassword;
  }

  async onSubmit(form: NgForm): Promise<void> {
    if (form.invalid || !this.passwordsCoinciden) {
      form.control.markAllAsTouched();
      return;
    }

    const loading = await this.loadingCtrl.create({
      message: 'Registrando usuario...'
    });
    await loading.present();

    this.authService
      .registro({
        nombre: this.modelo.nombre.trim(),
        correo: this.modelo.correo.trim(),
        password: this.modelo.password
      })
      .subscribe({
        next: async (res) => {
          await loading.dismiss();
          await this.mostrarToast(res.mensaje || 'Registro exitoso', 'success');
          this.router.navigate(['/home'], { replaceUrl: true });
        },
        error: async (err) => {
          await loading.dismiss();
          const msg = err?.error?.mensaje || 'No se pudo completar el registro.';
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