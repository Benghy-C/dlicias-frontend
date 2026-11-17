import { AfterViewInit, ChangeDetectorRef, Component, OnDestroy, ViewEncapsulation } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { DatePipe, DecimalPipe } from '@angular/common';
import { PersonalSidebarComponent } from '../../components/personal-sidebar/personal-sidebar.component';
import { AdministracionService } from '../administracion.service';
import { EmpleadoService } from '../../empleado.service';
import { CajaService, CierreCaja } from '../../caja/caja.service';

import Chart from 'chart.js/auto';
import * as echarts from 'echarts';
import flatpickr from 'flatpickr';
import { Spanish } from 'flatpickr/dist/l10n/es';

// Paleta de gráficos alineada con la marca: naranjas primero y tonos de apoyo después.
const PALETA = [
  '#ff5e00', '#2f6f9f', '#ffad45', '#3a9d7a', '#c2410c', '#6b5bd2',
  '#e0607e', '#7a4f00', '#2bb3c0', '#8f2453', '#9aa63a', '#4a3f38',
];
const COLOR_MES_1 = '#2f6f9f';
const COLOR_MES_2 = '#ff5e00';
const FUENTE = "'Poppins', sans-serif";

@Component({
  selector: 'app-estadisticas',
  standalone: true,
  // Sin encapsulación para que los estilos de flatpickr alcancen el calendario, que se monta en <body>.
  encapsulation: ViewEncapsulation.None,
  imports: [FormsModule, DecimalPipe, DatePipe, PersonalSidebarComponent],
  templateUrl: './estadisticas.component.html',
  styleUrls: ['../../styles/personal-base.css', './estadisticas.component.css'],
})
export class EstadisticasComponent implements AfterViewInit, OnDestroy {
  readonly colorMes1 = COLOR_MES_1;
  readonly colorMes2 = COLOR_MES_2;

  chartCircular: echarts.ECharts | null = null;
  chartBarras: Chart | null = null;
  chartComparacion: echarts.ECharts | null = null;

  mostrarModalCerrar = false;
  mostrarMasVendidos = true;

  // Resumen del periodo
  pedidos: any[] = [];
  cargandoPedidos = true;
  errorPedidos = false;
  productoEstrella: { producto: string; cantidad: number } | null = null;

  // Filtro de fechas
  fechaInicioSeleccionada: Date = this.hoy();
  fechaFinSeleccionada: Date = this.hoy();
  flatInicio: any;
  flatFin: any;

  // Comparación mensual
  mes1: number;
  anio1: number;
  mes2: number;
  anio2: number;
  mesesdisponibles: { nombre: string; valor: number }[] = [];
  aniosdisponibles: number[] = [];
  cargandoMeses = true;

  get sinMesesParaComparar(): boolean {
    return !this.cargandoMeses && this.mesesdisponibles.length === 0;
  }

  productoSeleccionadoActual: string | null = null;
  mapaColores: { [producto: string]: string } = {};

  private intervalo?: ReturnType<typeof setInterval>;
  private readonly alRedimensionar = () => {
    this.chartCircular?.resize();
    this.chartBarras?.resize();
    this.chartComparacion?.resize();
  };

  /** Arqueos de caja de los últimos turnos (los registra el cajero en Caja → Cobros). */
  cierresCaja: CierreCaja[] = [];

  private cargarCierresCaja() {
    this.cajaService.cierres(10).subscribe({
      next: cierres => { this.cierresCaja = cierres; this.cd.detectChanges(); },
      error: () => { this.cierresCaja = []; },
    });
  }

  estadoDiferencia(valor: number): 'cuadra' | 'sobra' | 'falta' {
    if (Math.abs(valor) < 0.005) return 'cuadra';
    return valor > 0 ? 'sobra' : 'falta';
  }

  constructor(
    private readonly router: Router,
    private readonly gerenteService: AdministracionService,
    private readonly empleadoService: EmpleadoService,
    private readonly cd: ChangeDetectorRef,
    private readonly cajaService: CajaService
  ) {
    const hoy = new Date();
    const mesActual = hoy.getMonth() + 1;
    const anioActual = hoy.getFullYear();
    this.mes1 = mesActual === 1 ? 12 : mesActual - 1;
    this.anio1 = mesActual === 1 ? anioActual - 1 : anioActual;
    this.mes2 = mesActual;
    this.anio2 = anioActual;
  }

  ngAfterViewInit(): void {
    window.addEventListener('resize', this.alRedimensionar);
    this.cargarCalendario();
    this.cargarMesesYAnioDisponibles();
    this.actualizarDatos();
    this.cargarCierresCaja();
    this.intervalo = setInterval(() => this.actualizarDatos(), 1_800_000);
  }

  ngOnDestroy(): void {
    window.removeEventListener('resize', this.alRedimensionar);
    clearInterval(this.intervalo);
    this.flatInicio?.destroy();
    this.flatFin?.destroy();
    this.chartCircular?.dispose();
    this.chartBarras?.destroy();
    this.chartComparacion?.dispose();
  }

  actualizarDatos() {
    this.cargarPedidos();
    this.cargarProductoEstrella();
    this.crearGraficoCircular();
    this.crearGraficoBarras();
    this.cargarComparacion();
  }

  // ===== Resumen =====
  get totalIngresos(): number {
    return this.pedidos.reduce((acc, p) => acc + (Number(p.totalPedido) || 0), 0);
  }

  get ticketPromedio(): number {
    return this.pedidos.length ? this.totalIngresos / this.pedidos.length : 0;
  }

  get pedidosRecientes(): any[] {
    return this.pedidos.slice(0, 10);
  }

  get rangoTexto(): string {
    const f = (d: Date) => d.toLocaleDateString('es-PE', { day: 'numeric', month: 'short' });
    const inicio = f(this.fechaInicioSeleccionada);
    const fin = f(this.fechaFinSeleccionada);
    return inicio === fin ? inicio : `${inicio} – ${fin}`;
  }

  private getRangoFechas() {
    return {
      inicio: this.formatoFecha(this.fechaInicioSeleccionada),
      fin: this.formatoFecha(this.fechaFinSeleccionada),
    };
  }

  // Fecha local (YYYY-MM-DD). toISOString() usaba UTC y en Lima desplazaba el rango un día por la noche.
  private formatoFecha(fecha: Date): string {
    const d = new Date(fecha);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  cargarCalendario() {
    const comun = {
      dateFormat: 'Y-m-d',
      altInput: true,
      altFormat: 'd/m/Y',
      allowInput: false,
      locale: Spanish,
    };
    this.flatInicio = flatpickr('#datepickerInicio', {
      ...comun,
      defaultDate: this.fechaInicioSeleccionada,
      maxDate: this.fechaFinSeleccionada,
      onChange: (fechas: Date[]) => {
        if (!fechas.length) return;
        this.fechaInicioSeleccionada = fechas[0];
        this.flatFin?.set('minDate', fechas[0]);
        this.actualizarDatos();
      },
    });
    this.flatFin = flatpickr('#datepickerFin', {
      ...comun,
      maxDate: 'today',
      defaultDate: this.fechaFinSeleccionada,
      minDate: this.fechaInicioSeleccionada,
      onChange: (fechas: Date[]) => {
        if (!fechas.length) return;
        this.fechaFinSeleccionada = fechas[0];
        this.flatInicio?.set('maxDate', fechas[0]);
        this.actualizarDatos();
      },
    });
  }

  // Fecha de hoy a las 00:00. flatpickr compara con la hora y, si minDate lleva la hora actual, deshabilita el día de hoy.
  private hoy(): Date {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }

  rangoRapido(dias: number) {
    const fin = this.hoy();
    const inicio = this.hoy();
    inicio.setDate(fin.getDate() - (dias - 1));
    this.fechaInicioSeleccionada = inicio;
    this.fechaFinSeleccionada = fin;
    this.flatInicio?.set('maxDate', fin);
    this.flatFin?.set('minDate', inicio);
    this.flatInicio?.setDate(inicio, false);
    this.flatFin?.setDate(fin, false);
    this.actualizarDatos();
  }

  cargarPedidos() {
    const { inicio, fin } = this.getRangoFechas();
    this.cargandoPedidos = true;
    this.gerenteService.listarPedidos(inicio, fin).subscribe({
      next: (pedidos) => {
        this.pedidos = (pedidos ?? []).sort((a: any, b: any) => b.id - a.id);
        this.cargandoPedidos = false;
        this.errorPedidos = false;
        this.cd.detectChanges();
      },
      error: (err) => {
        console.error('Error al cargar pedidos:', err);
        this.cargandoPedidos = false;
        this.errorPedidos = true;
        this.cd.detectChanges();
      },
    });
  }

  cargarProductoEstrella() {
    const { inicio, fin } = this.getRangoFechas();
    this.gerenteService.ProMasVent(inicio, fin).subscribe({
      next: (data) => {
        this.productoEstrella = data?.[0] ?? null;
        this.cd.detectChanges();
      },
      error: () => (this.productoEstrella = null),
    });
  }

  // ===== Gráfico circular =====
  cambiarOrden(masVendidos: boolean) {
    if (this.mostrarMasVendidos === masVendidos) return;
    this.mostrarMasVendidos = masVendidos;
    this.crearGraficoCircular();
  }

  private colorDe(producto: string): string {
    if (!this.mapaColores[producto]) {
      this.mapaColores[producto] = PALETA[Object.keys(this.mapaColores).length % PALETA.length];
    }
    return this.mapaColores[producto];
  }

  crearGraficoCircular() {
    const dom = document.getElementById('graficoCircular');
    if (!dom) return;

    const { inicio, fin } = this.getRangoFechas();
    const orden = this.mostrarMasVendidos
      ? this.gerenteService.ProMasVent(inicio, fin)
      : this.gerenteService.ProMenosVent(inicio, fin);

    orden.subscribe({
      next: (data) => {
        this.chartCircular?.dispose();
        this.chartCircular = echarts.init(dom);

        const vacio = !data?.length;
        this.chartCircular.setOption({
          textStyle: { fontFamily: FUENTE },
          title: vacio ? { text: 'Sin ventas en este periodo', left: 'center', top: 'middle', textStyle: { color: '#8a7d74', fontSize: 14, fontWeight: 500 } } : undefined,
          tooltip: { trigger: 'item', formatter: '{b}: {c} und. ({d}%)' },
          legend: { type: 'scroll', bottom: 0, icon: 'circle', itemWidth: 10, textStyle: { color: '#4a3f38' } },
          series: [{
            name: 'Cantidad',
            type: 'pie',
            radius: ['45%', '72%'],
            center: ['50%', '45%'],
            itemStyle: { borderColor: '#fff', borderWidth: 2, borderRadius: 6 },
            label: { show: false },
            emphasis: { label: { show: true, fontWeight: 600, formatter: '{b}\n{c} und.' } },
            data: (data ?? []).map((d: any) => ({ name: d.producto, value: d.cantidad, itemStyle: { color: this.colorDe(d.producto) } })),
          }],
        });
        this.chartCircular.on('click', (params: any) => this.crearGraficoBarras(params.name));
      },
      error: (err) => console.error('Error al cargar gráfico circular:', err),
    });
  }

  // ===== Gráfico de barras =====
  crearGraficoBarras(producto?: string) {
    const ctx = document.getElementById('graficoBarras') as HTMLCanvasElement | null;
    if (!ctx) return;

    if (producto && producto === this.productoSeleccionadoActual) {
      producto = undefined;
      this.productoSeleccionadoActual = null;
    } else {
      this.productoSeleccionadoActual = producto || null;
    }
    this.cd.detectChanges();

    const { inicio, fin } = this.getRangoFechas();
    this.gerenteService.ventaPorProducto(inicio, fin).subscribe({
      next: (data: any[]) => {
        const datos = producto ? data.filter(d => d.producto === producto) : data;
        const labels = datos.map(d => d.producto);
        const valores = datos.map(d => d.totalGanancia);
        const colores = labels.map(l => this.colorDe(l));

        if (this.chartBarras) {
          this.chartBarras.data.labels = labels;
          this.chartBarras.data.datasets[0].data = valores;
          this.chartBarras.data.datasets[0].backgroundColor = colores;
          this.chartBarras.update();
          return;
        }

        this.chartBarras = new Chart(ctx, {
          type: 'bar',
          data: { labels, datasets: [{ label: 'Ventas (S/)', data: valores, backgroundColor: colores, borderRadius: 6, maxBarThickness: 42 }] },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            font: { family: FUENTE },
            scales: {
              x: { grid: { display: false }, ticks: { color: '#62564e', font: { family: FUENTE } } },
              y: { beginAtZero: true, grid: { color: '#f1ebe6' }, border: { display: false },
                ticks: { color: '#8a7d74', font: { family: FUENTE }, callback: (v: any) => `S/ ${v}` } },
            },
            plugins: {
              legend: { display: false },
              tooltip: { callbacks: { label: (c: any) => ` S/ ${Number(c.parsed.y).toFixed(2)}` } },
            },
          },
        } as any);
      },
      error: (err) => console.error('Error al cargar gráfico de barras:', err),
    });
  }

  verTodosLosProductos() {
    if (this.productoSeleccionadoActual) this.crearGraficoBarras(this.productoSeleccionadoActual);
  }

  // ===== Comparación mensual =====
  obtenerNombreMes(mes: number): string {
    const nombres = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
    return nombres[Number(mes) - 1] || '';
  }

  cargarMesesYAnioDisponibles() {
    this.cargandoMeses = true;
    this.gerenteService.anioymesActual().subscribe({
      next: (res: any[][]) => {
        const filas = res ?? [];
        const meses = new Map<number, string>();
        filas.forEach(r => meses.set(Number(r[1]), this.obtenerNombreMes(r[1])));
        this.mesesdisponibles = Array.from(meses, ([valor, nombre]) => ({ valor, nombre })).sort((a, b) => a.valor - b.valor);
        this.aniosdisponibles = Array.from(new Set(filas.map(r => Number(r[0])))).sort();

        // Si el mes o año por defecto no tiene ventas, usa los disponibles para que los selectores no queden vacíos.
        const hayMes = (m: number) => this.mesesdisponibles.some(x => x.valor === m);
        const hayAnio = (a: number) => this.aniosdisponibles.includes(a);
        if (this.mesesdisponibles.length) {
          if (!hayMes(this.mes1)) this.mes1 = this.mesesdisponibles[0].valor;
          if (!hayMes(this.mes2)) this.mes2 = this.mesesdisponibles[this.mesesdisponibles.length - 1].valor;
          if (!hayAnio(this.anio1)) this.anio1 = this.aniosdisponibles[0];
          if (!hayAnio(this.anio2)) this.anio2 = this.aniosdisponibles[this.aniosdisponibles.length - 1];
        }
        this.cargandoMeses = false;
        this.cd.detectChanges();
        if (this.mesesdisponibles.length) this.cargarComparacion();
      },
      error: (err) => {
        console.error('Error cargando meses/años disponibles', err);
        this.cargandoMeses = false;
        this.cd.detectChanges();
      },
    });
  }

  cargarComparacion() {
    const dom = document.getElementById('graficoComparacion');
    if (!dom || !this.mesesdisponibles.length) return;

    this.gerenteService.ComparacionVentasMensuales(this.mes1, this.anio1, this.mes2, this.anio2).subscribe({
      next: (resp) => {
        const serie = (filas: any[][]) => (filas ?? []).map(d => [d[0], d[1]]);
        const nombre1 = `${this.obtenerNombreMes(this.mes1)} ${this.anio1}`;
        const nombre2 = `${this.obtenerNombreMes(this.mes2)} ${this.anio2}`;

        this.chartComparacion?.dispose();
        this.chartComparacion = echarts.init(dom);
        this.chartComparacion.setOption({
          textStyle: { fontFamily: FUENTE },
          grid: { left: 56, right: 20, top: 40, bottom: 36 },
          tooltip: { trigger: 'axis', valueFormatter: (v: any) => `S/ ${Number(v).toFixed(2)}` },
          legend: { top: 0, right: 0, icon: 'circle', itemWidth: 10, textStyle: { color: '#4a3f38' } },
          xAxis: {
            type: 'value', min: 1, max: 31, interval: 5, name: 'Día', nameLocation: 'middle', nameGap: 26,
            axisLine: { lineStyle: { color: '#d4d0cc' } }, axisLabel: { color: '#8a7d74' }, splitLine: { show: false },
            axisPointer: { label: { formatter: (p: any) => `Día ${Math.round(p.value)}` } },
          },
          yAxis: {
            type: 'value', axisLabel: { color: '#8a7d74', formatter: 'S/ {value}' },
            splitLine: { lineStyle: { color: '#f1ebe6' } },
          },
          series: [
            { name: nombre1, type: 'line', smooth: true, showSymbol: false, data: serie(resp?.DPL), color: COLOR_MES_1, lineStyle: { width: 2.5 } },
            { name: nombre2, type: 'line', smooth: true, showSymbol: false, data: serie(resp?.DSL), color: COLOR_MES_2, lineStyle: { width: 2.5 },
              areaStyle: { color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: '#ff5e0026' }, { offset: 1, color: '#ff5e0000' }]) } },
          ],
        });
      },
      error: (err) => console.error('Error al cargar comparación', err),
    });
  }

  // ===== Sesión =====
  CerrarSesion(event?: Event) {
    event?.preventDefault();
    this.mostrarModalCerrar = true;
  }

  confirmarCerrarSesion() {
    this.empleadoService.logout();
    this.mostrarModalCerrar = false;
    void this.router.navigate(['/personal/iniciar-sesion']);
  }
}
