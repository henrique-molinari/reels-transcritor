// Ponto de entrada. A checagem de versão vem antes de importar o resto (que exige Node 20+).
const [maior] = process.versions.node.split('.').map(Number);
if (maior < 20) {
  console.error(`\nEste programa precisa do Node.js 20 ou superior. Versão encontrada: ${process.version}.`);
  console.error('Baixe a versão LTS em https://nodejs.org e rode de novo.\n');
  process.exit(1);
}

await import('./main.js');
