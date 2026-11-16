export interface CatalogPhoto {
  key: string;
  name: string;
  title: string;
  price: number;
  category: number;
  description: string;
  imagenAnterior?: string;
}

export const CATALOG_PHOTOS: readonly CatalogPhoto[] = [
  { key: 'pierna', name: 'Pollo broaster Pierna', title: 'Pierna broaster', price: 10, category: 1, description: 'Una pierna crujiente con papas fritas.', imagenAnterior: 'pollo_pierna.png' },
  { key: 'ala', name: 'Pollo broaster Ala', title: 'Ala broaster', price: 9, category: 1, description: 'Un ala dorada con papas fritas.', imagenAnterior: 'pollo_ala.png' },
  { key: 'pecho', name: 'Pollo broaster Pecho', title: 'Pecho broaster', price: 13, category: 1, description: 'Una pieza de pecho con papas fritas.', imagenAnterior: 'pollo_pecho.png' },
  { key: 'encuentro', name: 'Pollo broaster Encuentro', title: 'Encuentro broaster', price: 12, category: 1, description: 'Una pieza de encuentro con papas fritas.', imagenAnterior: 'pollo_encuentro.png' },
  { key: 'clasica', name: 'Hamburguesa Clásica', title: 'Hamburguesa Clásica', price: 6, category: 2, description: 'Carne, lechuga y tomate.', imagenAnterior: 'hamburguesa_clasica.png' },
  { key: 'royal', name: 'Hamburguesa Royal', title: 'Hamburguesa Royal', price: 8, category: 2, description: 'Hamburguesa con huevo frito.', imagenAnterior: 'hamburguesa_royal.jpg' },
  { key: 'monster', name: 'Hamburguesa Monster', title: 'Hamburguesa Monster', price: 13, category: 2, description: 'Doble carne y queso fundido.', imagenAnterior: 'hamburguesa_monster.jpg' },
  { key: 'salchipapa', name: 'Salchipapa', title: 'Salchipapa', price: 6, category: 4, description: 'Papas fritas y salchicha en rodajas.', imagenAnterior: 'salchipapa.png' },
  { key: 'caldo-sin-presa', name: 'Caldo sin presa', title: 'Caldo sin presa', price: 10, category: 3, description: 'Caldo de gallina con fideos, sin pieza de gallina.', imagenAnterior: 'caldosinpresa.png' },
  { key: 'caldo-con-presa', name: 'Caldo con presa', title: 'Caldo con presa', price: 12, category: 3, description: 'Caldo de gallina con fideos y una presa.', imagenAnterior: 'caldoconpresa.png' },
  { key: 'papas', name: 'Porción de papas', title: 'Papas fritas', price: 4, category: 4, description: 'Una porción de papas doradas.', imagenAnterior: 'porciondepapas.png' },
  { key: 'arroz', name: 'Porción de arroz', title: 'Arroz blanco', price: 4, category: 4, description: 'Una porción de arroz blanco.', imagenAnterior: 'porciondearroz.png' },
  { key: 'hot-dog', name: 'Hot Dog', title: 'Hot Dog', price: 1.5, category: 4, description: 'Una salchicha como acompañamiento.', imagenAnterior: 'hotdog.png' },
  { key: 'huevo', name: 'Huevo', title: 'Huevo frito', price: 1, category: 4, description: 'Un huevo frito con yema entera.', imagenAnterior: 'huevo.jpg' },
  { key: 'inka-personal', name: 'Inka Cola personal', title: 'Inca Kola personal', price: 3, category: 5, description: 'Gaseosa en presentación personal.', imagenAnterior: 'incakola.png' },
  { key: 'fanta', name: 'Fanta personal', title: 'Fanta personal', price: 3, category: 5, description: 'Gaseosa de naranja.', imagenAnterior: 'fanta.png' },
  { key: 'sprite', name: 'Sprite personal', title: 'Sprite personal', price: 3, category: 5, description: 'Gaseosa de lima limón.', imagenAnterior: 'sprite.png' },
  { key: 'coca-personal', name: 'Coca Cola personal', title: 'Coca-Cola personal', price: 3, category: 5, description: 'Gaseosa en presentación personal.', imagenAnterior: 'cocacola.png' },
  { key: 'coca-litro', name: 'Coca Cola 1Lt', title: 'Coca-Cola de 1 L', price: 6.5, category: 5, description: 'Una botella para compartir.', imagenAnterior: 'cocacolalitro.png' },
  { key: 'inka-litro', name: 'Inka Cola 1Lt', title: 'Inca Kola de 1 L', price: 6.5, category: 5, description: 'Una botella para compartir.', imagenAnterior: 'inkacolalitro.png' },
  { key: 'combo-broaster', name: 'Combo Broaster', title: 'Combo Broaster', price: 18, category: 1, description: 'Dos piezas de pollo con papas fritas.' },
  { key: 'hamburguesa-broaster', name: 'Hamburguesa Broaster', title: 'Hamburguesa Broaster', price: 12, category: 2, description: 'Pollo crujiente, lechuga y salsa de la casa.' },
  { key: 'salchipapa-especial', name: 'Salchipapa Especial', title: 'Salchipapa Especial', price: 10, category: 4, description: 'Papas fritas, salchicha y huevo frito.' },
  { key: 'limonada', name: 'Limonada Clásica', title: 'Limonada Clásica', price: 5, category: 5, description: 'Limón recién exprimido servido con hielo.' },
];

export const CATALOG_CATEGORIES = [
  { id: 1, name: 'Pollo broaster', icon: 'fa-drumstick-bite', description: 'Piezas crujientes con papas fritas.' },
  { id: 2, name: 'Hamburguesas', icon: 'fa-burger', description: 'Clásicas, con huevo o con doble carne.' },
  { id: 3, name: 'Caldos', icon: 'fa-bowl-food', description: 'Caldo de gallina con fideos, con o sin presa.' },
  { id: 4, name: 'Extras', icon: 'fa-cheese', description: 'Salchipapas y acompañamientos.' },
  { id: 5, name: 'Bebidas', icon: 'fa-glass-water', description: 'Bebidas frías para acompañar el pedido.' },
];


const fotosPorRutaAnterior = new Map(
  CATALOG_PHOTOS.filter(photo => photo.imagenAnterior)
    .map(photo => [photo.imagenAnterior, `catalogo/${photo.key}.webp`]),
);

fotosPorRutaAnterior.set('hamburguesa_clasica.jpg', 'catalogo/clasica.webp');
fotosPorRutaAnterior.set('pollo_pecho.jpg', 'catalogo/pecho.webp');

export function actualizarRutaImagenCatalogo(ruta: string): string {
  return fotosPorRutaAnterior.get(ruta) ?? ruta;
}
