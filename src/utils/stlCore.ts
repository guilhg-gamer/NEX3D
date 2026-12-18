import type { StlAnalysisResult } from '../types';

/**
 * Núcleo da leitura de .STL — a mesma matemática de sempre (dimensões,
 * triângulos e volume), só que lendo o arquivo em pedaços: usa pouca memória
 * mesmo com arquivos enormes e pode rodar dentro de um Web Worker.
 * Fora do worker, `afterChunk` cede a vez para a tela entre um pedaço e outro.
 */

const TRIS_PER_CHUNK = 65536; // ~3,1 MB por leitura no STL binário
const TEXT_CHUNK_BYTES = 4 * 1024 * 1024; // 4 MB por leitura no STL ASCII

const VERTEX_RE =
  /vertex\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)/g;

export type ChunkHook = () => Promise<void>;

type NamedBlob = Blob & { readonly name: string };

export async function analyzeStl(file: NamedBlob, afterChunk?: ChunkHook): Promise<StlAnalysisResult> {
  const fileSizeKb = Math.max(1, Math.round(file.size / 1024));

  // STL binário: 80 bytes de cabeçalho + 4 bytes com a contagem + 50 bytes por triângulo
  if (file.size >= 84) {
    const head = new DataView(await file.slice(0, 84).arrayBuffer());
    const triCount = head.getUint32(80, true);
    const expectedSize = 84 + triCount * 50;
    if (triCount > 0 && expectedSize === file.size) {
      return analyzeBinary(file, fileSizeKb, triCount, afterChunk);
    }
  }

  return analyzeAscii(file, fileSizeKb, afterChunk);
}

async function analyzeBinary(
  file: NamedBlob,
  fileSizeKb: number,
  triCount: number,
  afterChunk?: ChunkHook
): Promise<StlAnalysisResult> {
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  let signedVolMm3 = 0;

  for (let done = 0; done < triCount; ) {
    const n = Math.min(TRIS_PER_CHUNK, triCount - done);
    const start = 84 + done * 50;
    const data = new DataView(await file.slice(start, start + n * 50).arrayBuffer());

    let offset = 0;
    for (let i = 0; i < n; i++) {
      // pula 12 bytes da normal
      offset += 12;
      const x1 = data.getFloat32(offset, true);
      const y1 = data.getFloat32(offset + 4, true);
      const z1 = data.getFloat32(offset + 8, true);
      const x2 = data.getFloat32(offset + 12, true);
      const y2 = data.getFloat32(offset + 16, true);
      const z2 = data.getFloat32(offset + 20, true);
      const x3 = data.getFloat32(offset + 24, true);
      const y3 = data.getFloat32(offset + 28, true);
      const z3 = data.getFloat32(offset + 32, true);
      offset += 38; // 36 bytes vértices + 2 bytes attribute byte count

      minX = Math.min(minX, x1, x2, x3);
      maxX = Math.max(maxX, x1, x2, x3);
      minY = Math.min(minY, y1, y2, y3);
      maxY = Math.max(maxY, y1, y2, y3);
      minZ = Math.min(minZ, z1, z2, z3);
      maxZ = Math.max(maxZ, z1, z2, z3);

      signedVolMm3 +=
        (x1 * (y2 * z3 - y3 * z2) -
          y1 * (x2 * z3 - x3 * z2) +
          z1 * (x2 * y3 - x3 * y2)) /
        6;
    }

    done += n;
    if (afterChunk && done < triCount) await afterChunk();
  }

  const dimX = Math.max(10, Math.min(350, Math.round(maxX - minX)));
  const dimY = Math.max(10, Math.min(350, Math.round(maxY - minY)));
  const dimZ = Math.max(10, Math.min(350, Math.round(maxZ - minZ)));
  const rawCm3 = Math.abs(signedVolMm3) / 1000;
  const volumeCm3 = Number(Math.max(2, rawCm3 || (dimX * dimY * dimZ * 0.22) / 1000).toFixed(1));

  return {
    fileName: file.name,
    fileSizeKb,
    triangles: triCount,
    dimX,
    dimY,
    dimZ,
    volumeCm3,
    parsedSuccessfully: true,
  };
}

async function analyzeAscii(
  file: NamedBlob,
  fileSizeKb: number,
  afterChunk?: ChunkHook
): Promise<StlAnalysisResult> {
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  let vertices = 0;

  const scan = (text: string) => {
    const regex = new RegExp(VERTEX_RE.source, 'g');
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      const x = Number(match[1]);
      const y = Number(match[2]);
      const z = Number(match[3]);
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
      vertices++;
    }
  };

  // Lê em pedaços. O que vem depois do último "vertex" de cada pedaço fica
  // guardado para o próximo, então nenhum vértice é cortado no meio.
  const decoder = new TextDecoder('utf-8');
  let carry = '';
  for (let start = 0; start < file.size; start += TEXT_CHUNK_BYTES) {
    const end = Math.min(file.size, start + TEXT_CHUNK_BYTES);
    const last = end >= file.size;
    const text = carry + decoder.decode(await file.slice(start, end).arrayBuffer(), { stream: !last });
    let cut = text.length;
    if (!last) {
      const idx = text.lastIndexOf('vertex');
      cut = idx >= 0 ? idx : Math.max(0, text.length - 5);
    }
    scan(text.slice(0, cut));
    carry = text.slice(cut);
    if (afterChunk && !last) await afterChunk();
  }

  if (vertices < 3) {
    return {
      fileName: file.name,
      fileSizeKb,
      triangles: 0,
      dimX: 90,
      dimY: 75,
      dimZ: 60,
      volumeCm3: 85,
      parsedSuccessfully: false,
    };
  }

  const dimX = Math.max(10, Math.min(350, Math.round(maxX - minX)));
  const dimY = Math.max(10, Math.min(350, Math.round(maxY - minY)));
  const dimZ = Math.max(10, Math.min(350, Math.round(maxZ - minZ)));
  const volumeCm3 = Number(Math.max(2, (dimX * dimY * dimZ * 0.24) / 1000).toFixed(1));

  return {
    fileName: file.name,
    fileSizeKb,
    triangles: Math.floor(vertices / 3),
    dimX,
    dimY,
    dimZ,
    volumeCm3,
    parsedSuccessfully: true,
  };
}
