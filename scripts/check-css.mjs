// Confere se todo arquivo .css em src/ tem as chaves { } fechadas.
// Uma chave esquecida "engole" todo o CSS que vem depois no pacote final (já deixou
// metade do site sem estilo no iPhone), então o build para aqui antes de publicar.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../src/', import.meta.url));

function cssFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return cssFiles(full);
    return name.endsWith('.css') ? [full] : [];
  });
}

let failed = false;
for (const file of cssFiles(root)) {
  // tira comentários e textos entre aspas, mantendo as quebras de linha
  const src = readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(["'])(?:\\.|(?!\1)[^\\\n])*\1/g, (m) => ' '.repeat(m.length));
  const open = [];
  let line = 1;
  for (const ch of src) {
    if (ch === '\n') line++;
    else if (ch === '{') open.push(line);
    else if (ch === '}') {
      if (!open.length) {
        console.error(`✗ ${relative(root, file)}:${line} — "}" sobrando`);
        failed = true;
      } else open.pop();
    }
  }
  for (const l of open) {
    console.error(`✗ ${relative(root, file)}:${l} — "{" aberta e nunca fechada`);
    failed = true;
  }
}

if (failed) {
  console.error('\nCSS com chaves desbalanceadas: corrija antes de publicar.');
  process.exit(1);
}
console.log('✓ CSS com chaves balanceadas');
