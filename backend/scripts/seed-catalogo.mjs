import { PrismaClient } from '@prisma/client';

// Catálogo inicial Framesi según odd/06-stock-productos.md.
// Idempotente: si el producto o la variante ya existen, no se tocan
// (nunca se resetea stockActual ni stockDeseado de una variante existente).
const TINTURAS = [
  { grupo: 'Naturals', tonos: ['1', '3', '4', '5', '6', '7', '8', '9', '10'] },
  { grupo: 'Ambers', tonos: ['6.42', '8.42'] },
  {
    grupo: 'Natural Ashes',
    tonos: ['5.041', '6.041', '7.041', '8.041', '9.041', '10.041'],
  },
  {
    grupo: 'Ultra Lifts',
    tonos: ['9.16', '11P', '11PA', '11V', '11A', '9P', 'US', '12.1', '12.16'],
  },
  { grupo: 'Frozen', tonos: ['7.112', '9.112'] },
  { grupo: 'Matts', tonos: ['6.22', '8.22', '9.22'] },
  { grupo: 'Golds', tonos: ['5.3', '6.3', '7.3', '8.3', '9.3', '10.3'] },
  { grupo: 'Pearls', tonos: ['10.21', '12.21'] },
  { grupo: 'Olives', tonos: ['5.14', '6.14', '8.14'] },
  { grupo: 'Chocolates', tonos: ['5.36', '6.36', '7.36', '8.36', '10.36', '11.36'] },
  { grupo: 'Irish', tonos: ['4.46', '5.46', '6.46', '7.46'] },
  { grupo: 'Sands', tonos: ['8.43', '9.43', '10.43', '11.43'] },
  { grupo: 'Auburns', tonos: ['5.6', '6.6', '7.6', '8.6'] },
  { grupo: 'Copper Golds', tonos: ['5.34', '6.34', '7.34', '8.34', '9.34'] },
  { grupo: 'Coral Blonde', tonos: ['6.344', '8.344'] },
  {
    grupo: 'Reds',
    tonos: ['6.66', '7.66', '8.66', '11.66', '7.62', '9.62', '4.064', '5.064', '6.064'],
  },
  { grupo: 'Violets', tonos: ['6.26', '7.26', '8.26'] },
  { grupo: 'Silver Violet', tonos: ['6.226', '7.226', '8.226', '9.226'] },
  { grupo: 'Cool Natural', tonos: ['5.61', '6.61', '7.61', '8.61'] },
  { grupo: 'Pure Colors', tonos: ['E-1', 'E-2', 'E-3', 'E-4', 'E-5'] },
];

const OXIDANTES = [5, 10, 20, 30, 40];

const PRODUCTO_TINTURAS = {
  nombre: 'FRAMCOLOR GLAMOUR',
  marca: 'Framesi',
  categoria: 'TINTURA',
};

const PRODUCTO_OXIDANTES = {
  nombre: 'Oxidante Framesi',
  marca: 'Framesi',
  categoria: 'OXIDANTE',
};

// odd/06 declara 86 tonos pero la tabla enumera 92. El PDF 2026 del proveedor
// contradice algunos códigos (ver odd/tasks/stock-productos.md). Se siembra la
// tabla del documento y se reporta el total para revisión manual.
const TONOS_DECLARADOS_EN_DOC = 86;

function contarTonos() {
  return TINTURAS.reduce((total, grupo) => total + grupo.tonos.length, 0);
}

async function asegurarProducto(prisma, datos) {
  const existente = await prisma.product.findFirst({
    where: { nombre: datos.nombre, marca: datos.marca },
    select: { id: true, nombre: true },
  });

  if (existente) {
    return { id: existente.id, creado: false };
  }

  const creado = await prisma.product.create({
    data: { ...datos, activo: true },
    select: { id: true, nombre: true },
  });

  return { id: creado.id, creado: true };
}

async function asegurarVariante(prisma, productoId, variante) {
  const existente = await prisma.productVariant.findFirst({
    where: {
      productoId,
      color: variante.color ?? null,
      volumen: variante.volumen ?? null,
    },
    select: { id: true },
  });

  if (existente) {
    return false;
  }

  await prisma.productVariant.create({
    data: {
      productoId,
      color: variante.color ?? null,
      volumen: variante.volumen ?? null,
      stockActual: 0,
      stockDeseado: 0,
      activo: true,
    },
  });

  return true;
}

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error('Falta DATABASE_URL en el entorno. Usá npm run catalogo:seed (carga .env).');
    process.exit(1);
  }

  const totalTonos = contarTonos();
  const prisma = new PrismaClient();

  try {
    const tinturas = await asegurarProducto(prisma, PRODUCTO_TINTURAS);
    let tonosCreados = 0;
    let tonosExistentes = 0;

    for (const grupo of TINTURAS) {
      for (const tono of grupo.tonos) {
        const creada = await asegurarVariante(prisma, tinturas.id, { color: tono });
        if (creada) tonosCreados += 1;
        else tonosExistentes += 1;
      }
    }

    const oxidantes = await asegurarProducto(prisma, PRODUCTO_OXIDANTES);
    let oxidantesCreados = 0;
    let oxidantesExistentes = 0;

    for (const volumen of OXIDANTES) {
      const creada = await asegurarVariante(prisma, oxidantes.id, { volumen });
      if (creada) oxidantesCreados += 1;
      else oxidantesExistentes += 1;
    }

    console.log('--- Catálogo Framesi ---');
    console.log(
      `${PRODUCTO_TINTURAS.nombre}: producto ${tinturas.creado ? 'creado' : 'existente'}; ` +
        `${tonosCreados} variantes creadas, ${tonosExistentes} ya existentes (${totalTonos} tonos en la lista)`,
    );
    console.log(
      `${PRODUCTO_OXIDANTES.nombre}: producto ${oxidantes.creado ? 'creado' : 'existente'}; ` +
        `${oxidantesCreados} variantes creadas, ${oxidantesExistentes} ya existentes (${OXIDANTES.length} volúmenes)`,
    );

    if (totalTonos !== TONOS_DECLARADOS_EN_DOC) {
      console.log(
        `Aviso: la lista tiene ${totalTonos} tonos y odd/06 declara ${TONOS_DECLARADOS_EN_DOC}. ` +
          'Revisar el catálogo impreso y corregir desde la UI si hace falta.',
      );
    }

    console.log('Listo. Los movimientos de stock se cargan desde la pantalla de stock.');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error('No se pudo sembrar el catálogo:', error instanceof Error ? error.message : error);
  process.exit(1);
});
