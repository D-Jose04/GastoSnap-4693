import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface Gasto {
  id: number;
  usuario_id: number;
  descripcion: string;
  monto: number;
  categoria: string;
  fecha: string;
  nota?: string | null;
  foto?: string | null;
  fotoUrl?: string | null;
}

export interface CrearGastoPayload {
  descripcion: string;
  monto: number;
  categoria: string;
  fecha: string;
  nota?: string;
  fotoBase64?: string;
}

@Injectable({
  providedIn: 'root'
})
export class GastosService {
  private apiUrl = `${environment.apiUrl}/gastos`;

  constructor(private http: HttpClient) {}

  obtenerGastos(): Observable<Gasto[]> {
    return this.http.get<Gasto[]>(this.apiUrl);
  }

  crearGasto(payload: CrearGastoPayload): Observable<Gasto> {
    return this.http.post<Gasto>(this.apiUrl, payload);
  }

  eliminarGasto(id: number): Observable<{ mensaje: string }> {
    return this.http.delete<{ mensaje: string }>(`${this.apiUrl}/${id}`);
  }
}