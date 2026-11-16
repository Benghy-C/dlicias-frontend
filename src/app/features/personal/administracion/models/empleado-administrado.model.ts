import { EstadoEmpleado } from "./estado-empleado.model";
import { Rol } from "./rol.model";

export interface EmpleadoAdministrado{
    idEmpleado?: number;
    nombre?: string;
    apellido?: string;
    rol?: Rol | null;
    usuarioLogin?: string;
    contrasenaHash?: string;
    estado?: EstadoEmpleado | null;
    online?: number;
}