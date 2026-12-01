import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  Validators
} from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import {
  IonicModule,
  LoadingController,
  ToastController
} from '@ionic/angular';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import {
  CrearGastoPayload,
  GastosService
} from '../../core/services/gastos.service';

@Component({
  selector: 'app-nuevo-gasto',
  templateUrl: './nuevo-gasto.page.html',
  styleUrls: ['./nuevo-gasto.page.scss'],
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule, IonicModule]
})
export class NuevoGastoPage {
  gastoForm: FormGroup;
  categorias: string[] = [
    'Alimentación',
    'Transporte',
    'Servicios',
    'Entretenimiento',
    'Otros'
  ];

  fotoBase64: string | null = null;
  guardando = false;

  constructor(
    private fb: FormBuilder,
    private gastosService: GastosService,
    private router: Router,
    private loadingCtrl: LoadingController,
    private toastCtrl: ToastController
  ) {
    this.gastoForm = this.fb.group({
      descripcion: [
        '',
        [Validators.required, Validators.minLength(3), Validators.maxLength(100)]
      ],
      monto: [null, [Validators.required, Validators.min(0.01)]],
      categoria: ['', [Validators.required]],
      fecha: [this.obtenerFechaLocal(), [Validators.required]],
      nota: ['', [Validators.maxLength(200)]]
    });
  }

  private obtenerFechaLocal(): string {
    const hoy = new Date();
    const anio = hoy.getFullYear();
    const mes = String(hoy.getMonth() + 1).padStart(2, '0');
    const dia = String(hoy.getDate()).padStart(2, '0');
    return `${anio}-${mes}-${dia}`;
  }

  campoInvalido(campo: string): boolean {
    const control = this.gastoForm.get(campo);
    return !!(control && control.invalid && (control.dirty || control.touched));
  }

  async capturarFoto(usarGaleria = false): Promise<void> {
    try {
      const image = await Camera.getPhoto({
        quality: 70,
        allowEditing: false,
        resultType: CameraResultType.DataUrl,
        source: usarGaleria ? CameraSource.Photos : CameraSource.Camera,
        width: 1024
      });

      if (image.dataUrl) {
        this.fotoBase64 = image.dataUrl;
      }
    } catch (err: any) {
      const msg = String(err?.message || '');
      // Si el usuario simplemente canceló la cámara, no mostramos error
      if (!msg.toLowerCase().includes('cancel')) {
        await this.mostrarToast('No se pudo capturar la imagen del recibo.', 'danger');
      }
    }
  }

  quitarFoto(): void {
    this.fotoBase64 = null;
  }

  async guardarGasto(): Promise<void> {
    if (this.gastoForm.invalid) {
      this.gastoForm.markAllAsTouched();
      return;
    }

    this.guardando = true;
    const loading = await this.loadingCtrl.create({
      message: 'Guardando gasto...'
    });
    await loading.present();

    const valores = this.gastoForm.value;
    const payload: CrearGastoPayload = {
      descripcion: String(valores.descripcion).trim(),
      monto: Number(valores.monto),
      categoria: valores.categoria,
      fecha: valores.fecha,
      nota: valores.nota ? String(valores.nota).trim() : undefined,
      fotoBase64: this.fotoBase64 || undefined
    };

    this.gastosService.crearGasto(payload).subscribe({
      next: async () => {
        this.guardando = false;
        await loading.dismiss();
        await this.mostrarToast('Gasto registrado correctamente.', 'success');
        this.router.navigate(['/home'], { replaceUrl: true });
      },
      error: async (err: any) => {
        this.guardando = false;
        await loading.dismiss();
        const msg = err?.error?.mensaje || 'Error al guardar el gasto.';
        await this.mostrarToast(msg, 'danger');
      }
    });
  }

  private async mostrarToast(
    message: string,
    color: 'success' | 'danger'
  ): Promise<void> {
    const toast = await this.toastCtrl.create({
      message,
      duration: 2500,
      color,
      position: 'bottom'
    });
    await toast.present();
  }
}