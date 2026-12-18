import type { StlAnalysisResult } from '../types';
import { analyzeStl } from './stlCore';

/**
 * Analisa arquivos .STL (binário ou ASCII) no aparelho para calcular
 * dimensões reais (X × Y × Z em mm), número de triângulos e volume aproximado (cm³).
 * A leitura roda num Web Worker (a tela não trava com arquivos grandes); sem
 * worker, roda na página em pedaços, cedendo a vez para a interface.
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

  try {
    return await analyzeInWorker(file);
  } catch {
    // navegador sem module worker (iOS antigo) ou falha no worker
    return analyzeStl(file, yieldToUi);
  }
}

const yieldToUi = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

interface WorkerReply {
  ok: boolean;
  result?: StlAnalysisResult;
  error?: string;
}

function analyzeInWorker(file: File): Promise<StlAnalysisResult> {
  return new Promise((resolve, reject) => {
    if (typeof Worker === 'undefined') {
      reject(new Error('sem suporte a Web Worker'));
      return;
    }
    let worker: Worker;
    try {
      worker = new Worker(new URL('../workers/stlWorker.ts', import.meta.url), { type: 'module' });
    } catch (err) {
      reject(err);
      return;
    }
    worker.onmessage = (event: MessageEvent<WorkerReply>) => {
      worker.terminate();
      if (event.data.ok && event.data.result) resolve(event.data.result);
      else reject(new Error(event.data.error || 'falha ao ler o arquivo'));
    };
    worker.onerror = (event) => {
      event.preventDefault();
      worker.terminate();
      reject(new Error('erro no worker'));
    };
    worker.onmessageerror = () => {
      worker.terminate();
      reject(new Error('mensagem inválida do worker'));
    };
    worker.postMessage({ file });
  });
}
