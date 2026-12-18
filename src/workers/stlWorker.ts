/* Web Worker: lê o .STL fora da thread da página (a tela nunca congela,
   nem com arquivos de centenas de MB). */
import { analyzeStl } from '../utils/stlCore';

interface StlWorkerScope {
  onmessage: ((event: MessageEvent<{ file: File }>) => void) | null;
  postMessage(message: unknown): void;
}

const scope = self as unknown as StlWorkerScope;

scope.onmessage = (event) => {
  analyzeStl(event.data.file)
    .then((result) => scope.postMessage({ ok: true, result }))
    .catch((err: unknown) => scope.postMessage({ ok: false, error: String(err) }));
};
