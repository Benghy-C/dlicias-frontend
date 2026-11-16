import { environment } from 'src/environments/environment';
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { EmpleadoAdministrado } from './models/empleado-administrado.model';
import { EstadoEmpleado } from './models/estado-empleado.model';
import { Rol } from './models/rol.model';

export interface CategoriaProducto {
  id: number;
  nombreCategoria: string;
}

export interface Producto {
  id: number;
  nombre: string;
  precio: number;
  stock: number;
  categoria: CategoriaProducto;
  descripcion?: string | null;
  imagenUrl?: string | null;
  visible?: boolean;
  disponible?: boolean;
  destacado?: boolean;
  orden?: number;
}

/** Datos editables de un producto de la carta. */
export interface DatosProducto {
  nombre: string;
  precio: number;
  categoria: { id: number };
  descripcion: string | null;
  visible: boolean;
  disponible: boolean;
  destacado: boolean;
  orden: number;
  stock?: number;
}

export type MotivoStock = 'INGRESO' | 'MERMA' | 'CONTEO';

export interface MovimientoStock {
  id: number;
  cantidad: number;
  motivo: MotivoStock;
  nota: string | null;
  stockResultante: number;
  usuario: string | null;
  fecha: string;
}

@Injectable({
  providedIn: 'root'
})
export class AdministracionService {

  private readonly baseUrl = environment.apiUrl;

  constructor(private readonly http: HttpClient) {}

  // LISTAR PRODUCTOS POR CATEGORÍA
  obtenerProductos(): Observable<any[]> {
    return this.http.get<any[]>(`${this.baseUrl}/productos/categoriaPro`);
  }

  // CARTA PÚBLICA (solo visibles, en el orden del administrador)
  obtenerCarta(): Observable<Producto[]> {
    return this.http.get<Producto[]>(`${this.baseUrl}/productos/carta`);
  }

  // LISTAR CATEGORÍAS
  listarCategorias(): Observable<CategoriaProducto[]> {
    return this.http.get<CategoriaProducto[]>(`${this.baseUrl}/categorias/listarCategoria`);
  }

  // BORRAR PRODUCTO
  BorrarProducto(idPro: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/productos/borrar/${idPro}`);
  }

  // ACTUALIZAR PRECIO Y STOCK
  actualizarPro(
    id: number,
    producto: { precio: number; stock: number }
  ): Observable<Producto> {
    return this.http.put<Producto>(`${this.baseUrl}/productos/Actualizar/${id}`, producto);
  }

  // ===== Carta: datos completos, estado, foto y stock con historial =====
  crearProductoCompleto(datos: DatosProducto): Observable<Producto> {
    return this.http.post<Producto>(`${this.baseUrl}/productos/crear`, datos);
  }

  guardarDatosProducto(id: number, datos: DatosProducto): Observable<Producto> {
    return this.http.put<Producto>(`${this.baseUrl}/productos/${id}/datos`, datos);
  }

  cambiarEstadoProducto(id: number, estado: { visible?: boolean; disponible?: boolean; destacado?: boolean }): Observable<Producto> {
    return this.http.put<Producto>(`${this.baseUrl}/productos/${id}/estado`, estado);
  }

  subirFotoProducto(id: number, archivo: Blob, nombre: string): Observable<Producto> {
    const datos = new FormData();
    datos.append('archivo', archivo, nombre);
    return this.http.post<Producto>(`${this.baseUrl}/productos/${id}/imagen`, datos);
  }

  fotosDisponibles(): Observable<{ disponible: boolean }> {
    return this.http.get<{ disponible: boolean }>(`${this.baseUrl}/productos/fotos/disponible`);
  }

  ajustarStock(id: number, ajuste: { motivo: MotivoStock; cantidad: number; nota: string }): Observable<Producto> {
    return this.http.post<Producto>(`${this.baseUrl}/productos/${id}/stock`, ajuste);
  }

  movimientosStock(id: number): Observable<MovimientoStock[]> {
    return this.http.get<MovimientoStock[]>(`${this.baseUrl}/productos/${id}/movimientos`);
  }

  eliminarProducto(id: number): Observable<{ eliminado: boolean; ocultado: boolean }> {
    return this.http.delete<{ eliminado: boolean; ocultado: boolean }>(`${this.baseUrl}/productos/borrar/${id}`);
  }

  // REGISTRAR NUEVO PRODUCTO
  registrarProducto(
    producto: {
      nombre: string;
      precio: number;
      stock: number;
      categoria: { id: number };
    }
  ): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/productos/crear`, producto);
  }

  // ----gestion empleados

  listarEmpleados(): Observable<EmpleadoAdministrado[]> {
    return this.http.get<EmpleadoAdministrado[]>(`${this.baseUrl}/empleados`);
  }

  crearEmpleados(empleado: EmpleadoAdministrado): Observable<EmpleadoAdministrado>{
    return this.http.post<EmpleadoAdministrado>(`${this.baseUrl}/empleados/crear`, empleado);
  }

  obtenerPorIdEmpleados(id: number): Observable<EmpleadoAdministrado> {
    return this.http.get<EmpleadoAdministrado>(`${this.baseUrl}/empleados/codigoempleado/${id}`);
  }

  actualizarEmpleados(id: number, empleado: EmpleadoAdministrado): Observable<EmpleadoAdministrado> {
    return this.http.put<EmpleadoAdministrado>(`${this.baseUrl}/empleados/actualizarempleado/${id}`, empleado);
  }

  eliminarEmpleados(id: number) : Observable<any> {
    return this.http.delete(`${this.baseUrl}/empleados/eliminarempleado/${id}`, { responseType: 'text' });
  }

  // gestion estado de empleados
  listarEstadoEmpleado(): Observable<EstadoEmpleado[]> {
    return this.http.get<EstadoEmpleado[]>(`${this.baseUrl}/estadoempleado`);
  }

  //gestion rol empleado
  listarRoles(): Observable<Rol[]> {
    return this.http.get<Rol[]>(`${this.baseUrl}/roles`);
  }

  validarAdmin(usuarioLogin: string, contrasena: string) {
    return this.http.post<boolean>(`${this.baseUrl}/empleados/validar-admin`, {
      usuarioLogin,
      contrasena
    });
  }

 //Estadistica
  listarPedidos(fechaInicio: string, fechaFin: string): Observable<any[]> {
    return this.http.get<any[]>(`${this.baseUrl}/pedidos/Completado`,{ params: { fechaInicio, fechaFin } } );
  }


  ventaPorProducto(fechaInicio: string, fechaFin: string): Observable<any[]> {
    return this.http.get<any[]>(`${this.baseUrl}/pedidos/VentaPorProduc`,{ params: { fechaInicio, fechaFin } });
  }

  ProMasVent(fechaInicio: string, fechaFin: string): Observable<any[]> {
    return this.http.get<any[]>(`${this.baseUrl}/pedidos/ProMV` ,{ params: { fechaInicio, fechaFin } });
  }
  ProMenosVent(fechaInicio: string, fechaFin: string): Observable<any[]> {
    return this.http.get<any[]>(`${this.baseUrl}/pedidos/ProMenV` ,{ params: { fechaInicio, fechaFin} });
  }

  ComparacionVentasMensuales(mes: number, anio: number, mes2 : number, anio2: number): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/pedidos/CompVentasMensuales`,{ params: { mes, anio, mes2, anio2 } });
  }

  anioymesActual(): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/pedidos/mesAnio`);
  }
}