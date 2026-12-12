import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';

function leerArg(nombre) {
  const prefijo = `--${nombre}=`;
  const arg = process.argv.find((a) => a.startsWith(prefijo));
  return arg ? arg.slice(prefijo.length) : undefined;
}

async function main() {
  const usuario = (leerArg('usuario') ?? process.env.ADMIN_USUARIO ?? '').trim().toLowerCase();
  const clave = leerArg('clave') ?? process.env.ADMIN_CLAVE ?? '';

  if (!usuario) {
    console.error('Falta el usuario ADMIN. Definí ADMIN_USUARIO o pasá --usuario=...');
    process.exit(1);
  }

  if (!clave) {
    console.error('Falta la clave ADMIN. Definí ADMIN_CLAVE o pasá --clave=...');
    process.exit(1);
  }

  if (clave.length < 8) {
    console.error('La clave debe tener al menos 8 caracteres.');
    process.exit(1);
  }

  if (!process.env.DATABASE_URL) {
    console.error('Falta DATABASE_URL en el entorno.');
    process.exit(1);
  }

  const prisma = new PrismaClient();
  try {
    // argon2 0.31 usa argon2id por defecto; no pasar argon2.argon2id en import ESM.
    const claveHash = await argon2.hash(clave);

    const admin = await prisma.user.upsert({
      where: { usuario },
      update: {
        claveHash,
        rol: 'ADMIN',
        activo: true,
      },
      create: {
        usuario,
        claveHash,
        rol: 'ADMIN',
        activo: true,
      },
      select: { id: true, usuario: true, rol: true, activo: true },
    });

    console.log(`Usuario ADMIN listo: ${admin.usuario} (${admin.rol}, activo=${admin.activo})`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error('No se pudo crear el usuario ADMIN:', error instanceof Error ? error.message : error);
  process.exit(1);
});
