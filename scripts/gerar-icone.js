// Gera public/icone.ico (16, 32, 48 e 256 px) a partir do logo oficial (docs/imagens/logo.png).
// O formato ICO aceita PNGs embutidos (Windows Vista+), então basta montar o cabeçalho.
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { ROOT } from '../src/config.js';

const LOGO = path.join(ROOT, 'docs', 'imagens', 'logo.png');

export async function gerarIcone(destino = path.join(ROOT, 'public', 'icone.ico')) {
  const tamanhos = [16, 32, 48, 256];
  const pngs = await Promise.all(tamanhos.map((t) => sharp(LOGO).resize(t, t).png().toBuffer()));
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
