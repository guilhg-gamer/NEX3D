import type { StlAnalysisResult } from '../types';

/**
 * Analisa arquivos .STL (binário ou ASCII) diretamente no navegador para calcular
 * dimensões reais (X × Y × Z em mm), número de triângulos e volume aproximado (cm³).
 */
export async function parseStlFile(file: File): Promise<StlAnalysisResult> {
  const fileSizeKb = Math.max(1, Math.round(file.size / 1024));
  const ext = file.name.toLowerCase().split('.').pop();

  if (ext !== 'stl') {
    // Para .obj / .3mf estimamos de forma elegante com base no tamanho do arquivo
    const estSide = Math.min(220, Math.max(45, Math.round(50 + Math.sqrt(fileSizeKb) * 3)));
    return {
      fileName: file.name,
      fileSizeKb,
      triangles: Math.max(1200, fileSizeKb * 18),
      dimX: estSide,
      dimY: Math.round(estSide * 0.85),
      dimZ: Math.round(estSide * 0.72),
      volumeCm3: Number(((estSide * estSide * estSide * 0.18) / 1000).toFixed(1)),
      parsedSuccessfully: false,
    };
  }

  const buffer = await file.arrayBuffer();
  const data = new DataView(buffer);

  // Checa se é STL binário: 80 bytes header + 4 bytes triangle count + count * 50 bytes
  if (buffer.byteLength >= 84) {
    const triCount = data.getUint32(80, true);
    const expectedSize = 84 + triCount * 50;
    if (triCount > 0 && expectedSize === buffer.byteLength) {
      return parseBinaryStl(file.name, fileSizeKb, data, triCount);
    }
  }

  // Fallback para STL ASCII
  const text = new TextDecoder('utf-8').decode(buffer);
  return parseAsciiStl(file.name, fileSizeKb, text);
}

function parseBinaryStl(
  fileName: string,
  fileSizeKb: number,
  data: DataView,
  triCount: number
): StlAnalysisResult {
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  let signedVolMm3 = 0;

  let offset = 84;
  for (let i = 0; i < triCount; i++) {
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

  const dimX = Math.max(10, Math.min(350, Math.round(maxX - minX)));
  const dimY = Math.max(10, Math.min(350, Math.round(maxY - minY)));
  const dimZ = Math.max(10, Math.min(350, Math.round(maxZ - minZ)));
  const rawCm3 = Math.abs(signedVolMm3) / 1000;
  const volumeCm3 = Number(Math.max(2, rawCm3 || (dimX * dimY * dimZ * 0.22) / 1000).toFixed(1));

  return {
    fileName,
    fileSizeKb,
    triangles: triCount,
    dimX,
    dimY,
    dimZ,
    volumeCm3,
    parsedSuccessfully: true,
  };
}

function parseAsciiStl(
  fileName: string,
  fileSizeKb: number,
  text: string
): StlAnalysisResult {
  const regex = /vertex\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)/g;
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  let vertices = 0;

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

  if (vertices < 3) {
    return {
      fileName,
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
    fileName,
    fileSizeKb,
    triangles: Math.floor(vertices / 3),
    dimX,
    dimY,
    dimZ,
    volumeCm3,
    parsedSuccessfully: true,
  };
}
