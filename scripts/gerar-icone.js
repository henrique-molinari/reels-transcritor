// Gera public/icone.ico (16, 32, 48 e 256 px) a partir do mesmo desenho do favicon.
// O formato ICO aceita PNGs embutidos (Windows Vista+), então basta montar o cabeçalho.
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { ROOT } from '../src/config.js';

const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7c5cff"/><stop offset="1" stop-color="#c04bff"/></linearGradient></defs>
  <rect width="32" height="32" rx="8" fill="url(#g)"/>
  <path d="M9 11h14M9 16h14M9 21h9" stroke="white" stroke-width="2.5" stroke-linecap="round"/>
</svg>`;

export async function gerarIcone(destino = path.join(ROOT, 'public', 'icone.ico')) {
  const tamanhos = [16, 32, 48, 256];
  const pngs = await Promise.all(tamanhos.map((t) => sharp(Buffer.from(SVG), { density: 72 * (t / 32) * 2 }).resize(t, t).png().toBuffer()));
  const cabecalho = Buffer.alloc(6 + 16 * pngs.length);
  cabecalho.writeUInt16LE(0, 0); // reservado
  cabecalho.writeUInt16LE(1, 2); // tipo: ícone
  cabecalho.writeUInt16LE(pngs.length, 4);
  let deslocamento = cabecalho.length;
  pngs.forEach((png, i) => {
    const e = 6 + i * 16;
    cabecalho.writeUInt8(tamanhos[i] % 256, e); // 0 significa 256
    cabecalho.writeUInt8(tamanhos[i] % 256, e + 1);
    cabecalho.writeUInt16LE(1, e + 4); // planos
    cabecalho.writeUInt16LE(32, e + 6); // bits por pixel
    cabecalho.writeUInt32LE(png.length, e + 8);
    cabecalho.writeUInt32LE(deslocamento, e + 12);
    deslocamento += png.length;
  });
  await fs.writeFile(destino, Buffer.concat([cabecalho, ...pngs]));
  return destino;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) console.log(await gerarIcone());
