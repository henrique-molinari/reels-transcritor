// Tradução das mensagens de erro do yt-dlp para português, com o que fazer a seguir.

const DICA_LOGIN =
  'O Instagram pediu login para liberar este vídeo. O que fazer: (1) em "Opções avançadas", escolha o navegador ' +
  'onde você está logado no Instagram — o Firefox é o que funciona melhor; (2) ou exporte seus cookies para um ' +
  'arquivo cookies.txt e coloque-o na pasta do programa; (3) ou baixe o vídeo e use "Enviar arquivo de vídeo". ' +
  'Atenção: versões recentes do Chrome costumam bloquear a leitura de cookies pelo yt-dlp.';

const REGRAS = [
  {
    codigo: 'cookies',
    re: /could not (find|copy|open|decrypt)[^\n]*cookie|failed to (decrypt|read)[^\n]*cookie|cookie database|DPAPI|keyring|unsupported browser/i,
    mensagem:
      'Não foi possível ler os cookies do navegador escolhido. Feche o navegador e tente de novo, use o Firefox, ' +
      'ou exporte um arquivo cookies.txt para a pasta do programa. O Chrome recente costuma bloquear essa leitura.',
  },
  {
    codigo: 'limite',
    re: /HTTP Error 429|Too Many Requests/i,
    mensagem: 'O Instagram limitou as requisições temporariamente. Aguarde alguns minutos e tente de novo, ou use cookies de uma conta logada.',
  },
  {
    codigo: 'login',
    re: /login required|log ?in (is )?required|requires? (you to )?log ?in|not logged in|--cookies|cookies-from-browser|authentication|checkpoint required/i,
    mensagem: DICA_LOGIN,
  },
  {
    codigo: 'indisponivel',
    re: /private|this content (isn't|is not) available|video unavailable|has been removed|no longer available|HTTP Error 404|not found|does not exist|content is not available/i,
    mensagem: 'Este vídeo é privado, foi removido ou não existe. Confira o link; se o perfil for privado, use cookies de uma conta que o segue.',
  },
  {
    codigo: 'limite',
    re: /rate.?limit/i,
    mensagem: 'O Instagram limitou as requisições temporariamente. Aguarde alguns minutos e tente de novo, ou use cookies de uma conta logada.',
  },
  {
    codigo: 'rede',
    re: /getaddrinfo|timed? ?out|connection (refused|reset|aborted)|network is unreachable|name or service not known|urlopen error|SSL|EOF occurred|temporary failure in name resolution|no route to host|unable to download webpage/i,
    mensagem: 'Falha de rede ao acessar o Instagram. Verifique sua conexão com a internet e tente de novo.',
  },
  {
    codigo: 'desatualizado',
    re: /unable to extract|unsupported url|extractor|please report this issue|yt-dlp -U|--update|outdated|KeyError|JSONDecodeError/i,
    mensagem: 'O yt-dlp não conseguiu ler esta página — provavelmente o Instagram mudou algo. Tente atualizar o yt-dlp (reinicie o programa) ou envie o arquivo de vídeo pelo botão de upload.',
  },
];

/** Recebe o stderr do yt-dlp e devolve { codigo, mensagem }. */
export function traduzirErroYtdlp(stderr = '') {
  const linhasErro = String(stderr)
    .split(/\r?\n/)
    .filter((l) => /ERROR|error|WARNING/.test(l))
    .join('\n') || String(stderr);
  for (const r of REGRAS) if (r.re.test(linhasErro)) return { codigo: r.codigo, mensagem: r.mensagem };
  return {
    codigo: 'desconhecido',
    mensagem: 'Não foi possível baixar o vídeo. Confira o link e tente de novo; se persistir, baixe o vídeo e use "Enviar arquivo de vídeo".',
  };
}
