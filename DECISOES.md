# DECISÕES

Registro das escolhas feitas durante o desenvolvimento (o que, alternativas, motivo).

## Ambiente e dependências
- **Máquina de desenvolvimento:** Windows 11, Node 24.19.0, npm 11.17, Intel i5-11400H (12 threads), 32 GB de RAM. Voz pt-BR local disponível: *Microsoft Maria Desktop*.
- **Versões confirmadas com `npm view` (2026-10-11):** express 5.3.0, multer 2.4.0, ffmpeg-static 5.3.0 (ffmpeg 6.1.1), @huggingface/transformers 4.3.1 (onnxruntime-node 1.30.0), tesseract.js 7.0.0, sharp 0.35.5. yt-dlp 2026.08.19.
- **npm 11 bloqueia scripts de instalação por padrão.** Aprovei só os necessários (`npm approve-scripts`), que ficaram em `allowScripts` no `package.json`: `ffmpeg-static` (baixa o binário do ffmpeg) e `onnxruntime-node`. Ficaram bloqueados, de propósito, `tesseract.js` (só um aviso do opencollective) e `protobufjs` (não necessário). As versões aprovadas estão fixadas pelo `package-lock.json`; se as dependências forem atualizadas, rode `npm approve-scripts` de novo.
- **playwright-core como devDependency** (não é instalado pelo `iniciar.bat/.sh`, que usa `--omit=dev`): usado só no teste de interface, dirigindo o Edge/Chrome já instalado. Não baixa navegadores.
- **Node 20+:** `src/server.js` checa a versão antes de importar o resto (que usa recursos do Node 20) e encerra com mensagem clara.

## Whisper (modelo de voz)
- **Benchmark (20 s de fala sintética pt-BR, CPU):**

  | Modelo | dtype (encoder/decoder) | Download | Tempo p/ 20 s | Fator tempo real | RAM (RSS) | Resultado |
  |---|---|---|---|---|---|---|
  | onnx-community/whisper-large-v3-turbo | q8 / q8 | ~1,0 GB | 9,7 s | **0,48×** | 2,5 GB | texto perfeito, pontuação e acentos corretos |
  | onnx-community/whisper-small | fp32 / q8 | ~0,5 GB | 4,6 s | 0,23× | 1,5 GB | texto correto, mas inventou o final da frase cortada no segundo 20 |

- **Padrão: `whisper-large-v3-turbo` (q8) = "Máxima qualidade".** Carregou, não estourou memória e ficou muito abaixo do limite de 3× a duração do áudio, então não foi preciso cair para o modelo menor. "Rápida" = `whisper-small`.
- **dtype q8 no turbo** em vez de fp32: o encoder fp32 tem 2,5 GB (o dobro do download e da RAM); o q8 já transcreveu perfeitamente no teste. fp16 não foi usado porque é lento na CPU.
- **WHISPER_MODEL:** quando definido, substitui o modelo das duas opções (usa dtype q8, que existe em todos os repositórios onnx-community de Whisper).
- **Só um modelo na memória por vez:** trocar de qualidade descarrega o anterior (evita somar 2,5 GB + 1,5 GB).
- **Download próprio dos pesos com retomada:** no primeiro benchmark o servidor do Hugging Face fechou a conexão no meio do download (`UND_ERR_SOCKET: other side closed`); o Transformers.js não retoma e o erro derrubou o processo. Por isso `src/modelo-download.js` baixa os `.onnx` grandes com HTTP Range + até 6 tentativas e os coloca em `models/<id>/onnx/`, que é onde o Transformers.js procura modelos locais (`env.localModelPath`, API documentada). Os arquivos pequenos (config, tokenizer) continuam vindo pelo próprio Transformers.js (`env.cacheDir = models/`). O carregamento inteiro tem até 3 tentativas, e o servidor registra `unhandledRejection` em vez de cair.
- **Progresso da transcrição é estimado pelo tempo** (fator do benchmark), porque o pipeline do Transformers.js não informa progresso por trecho.
- **Idioma e tarefa:** `language: 'portuguese'`, `task: 'transcribe'`, `chunk_length_s: 30`, `stride_length_s: 5`, `return_timestamps: true` (os timestamps são usados só para montar parágrafos e não aparecem no texto final).

## Áudio
- **Silêncio:** volume médio (volumedetect) abaixo de −55 dBFS, ou nenhum pico, conta como mudo → pula o Whisper e informa "Nenhuma fala detectada".
- **"Pouca energia"** para o filtro de alucinações: volume médio abaixo de −35 dBFS.

## Pós-processamento da fala
- Alucinações removidas quando o trecho é curto (≤ 8 palavras) ou o áudio tem pouca energia: "Legendas pela comunidade Amara.org" e variações ("legendas por…", "transcrição por…"), "Obrigado por assistir/pela atenção", "Inscreva-se", "deixe seu like", "ative o sininho", URLs, marcações como "[Música]" e "♪".
- **Não** removo "Obrigado." nem "Tchau." soltos: são falas legítimas muito comuns no fim de um Reel. Preferi errar mantendo uma possível alucinação a apagar fala real.
- Repetições: 3+ segmentos seguidos iguais (comparação sem acentos/maiúsculas/pontuação) viram um só; 2 iguais são mantidos (podem ser ênfase real).

## OCR
- **PSM 6 escolhido** (`scripts/calibrar-ocr.js`): no frame de teste (texto branco sobre gradiente) o PSM 6 leu as duas linhas com confiança 96/95; o PSM 11 leu com 96/86. Numa legenda estilo Reels sobre fundo com ruído, o PSM 6 leu as duas linhas (95/96) e o PSM 11 perdeu uma.
- **Confiança mínima mantida em 65:** as linhas corretas ficaram entre 86 e 96 nos testes; não apareceu lixo acima de 65 nos frames sintéticos. Ajustável com `OCR_CONFIANCA`. Não foi calibrado com Reels reais (ver README, NÃO VERIFICADO).
- Frames: 2 fps, no máximo 120 (fps reduzido em vídeos longos). Frames quase iguais são descartados por dHash de 64 bits (distância de Hamming ≤ 5).
- Pré-processamento: escala de cinza + `normalize` (estica o contraste) + ampliação 2× quando o frame tem menos de 1000 px de largura. DPI informado ao Tesseract como 300 (evita o aviso "Invalid resolution").
- Deduplicação: similaridade de Levenshtein ≥ 0,8 no texto sem acentos/minúsculas, ou uma linha contida na outra; quando a nova versão é mais longa (texto "digitando" na tela), ela substitui a anterior, mantendo a posição original.
- **Bug corrigido:** o tesseract.js só grava o cache do `por.traineddata` se a pasta já existir; sem isso ele baixava o idioma a cada job. A pasta `models/tesseract` é criada antes.
- O arquivo de idioma vem do CDN padrão do tesseract.js (jsDelivr) na primeira vez.

## yt-dlp
- Binário baixado de `github.com/yt-dlp/yt-dlp/releases/latest/download/<arquivo>` e **conferido com o `SHA2-256SUMS` da mesma release** (se não bater, é descartado). Windows ARM usa `yt-dlp_arm64.exe` (existe na release).
- Atualização: se o binário tiver mais de 3 dias, roda `yt-dlp -U` ao iniciar e atualiza a data do arquivo (para não repetir a cada início quando já está na última versão).
- Erro de extrator (`desatualizado`) → `yt-dlp -U` e uma nova tentativa.
- Formato: `b[ext=mp4]/bv*[ext=mp4]+ba[ext=m4a]/bv*+ba/b` com `--merge-output-format mp4` e `--ffmpeg-location` apontando para o ffmpeg-static, para sempre sair um único mp4.
- Limites aplicados já no download: `--match-filters "duration <=? <máx>"` (o `?` deixa passar quando a duração é desconhecida; nesse caso a checagem é feita depois com o ffmpeg) e `--max-filesize 300M`.
- A URL vai depois de `--` (nunca é interpretada como opção) e é a versão limpa (sem query/fragmento) gerada pela validação.
- **Cookies:** se o usuário escolhe um navegador, usa `--cookies-from-browser`; senão, usa `./cookies.txt` se existir.
- **Classificação do erro do Instagram:** a mensagem atual do yt-dlp para conteúdo sem acesso anônimo é "Instagram sent an empty media response… use --cookies-from-browser or --cookies". Classifico como **login** (a ação útil para o usuário é a mesma: cookies ou upload). A mensagem "rate-limit reached or login required" também vira **login**, pela mesma razão; só `HTTP 429/Too Many Requests` vira "limite de requisições".

## Validação de URL
- Além de https + host exato + prefixo do caminho, exijo o caminho completo `/(reel|reels|p|tv)/<id>/` com id `[A-Za-z0-9_-]`, e recuso usuário/senha/porta na URL e qualquer espaço, aspas, `;`, crase, `$`, `|`, `<`, `>` etc. É mais restritivo que o pedido, mas nenhum link legítimo do Instagram usa esses caracteres.
- `m.instagram.com` é recusado (o prompt lista só instagram.com, www.instagram.com e instagr.am).

## Servidor e fila
- Escuta só em 127.0.0.1, porta 3000 a 3010 (ou a partir de `PORT`).
- `POST /api/transcribe` e `/api/transcribe-file` respondem **202** com `{jobId}` (o job é assíncrono).
- Fila em memória, um job por vez; quem espera recebe "Na fila (posição N)". Jobs finalizados ficam 30 min na memória para reconexão do SSE.
- Upload: nome no disco gerado pelo servidor (o nome original nunca é usado), extensão conferida, limite de 300 MB (413 se passar).
- `tmp/` é apagado ao iniciar o servidor (restos de execuções interrompidas) e cada job apaga a própria pasta e o upload num `finally`.
- O navegador é aberto pelo próprio servidor quando `ABRIR_NAVEGADOR=1` (definido pelos scripts `iniciar.*`), porque só o servidor sabe em qual porta conseguiu subir. Usa `explorer.exe`/`open`/`xdg-open` com a URL montada pelo próprio servidor.

## Interface
- Ao escolher ou soltar um arquivo, a transcrição começa na hora (com as opções marcadas no momento). Envio com `XMLHttpRequest` para mostrar o progresso do upload.
- No modo de upload, a primeira etapa aparece como "Enviando arquivo" em vez de "Baixando vídeo".
- Se o OCR estiver desligado, a etapa "Lendo o texto da tela" aparece riscada.

## Instruções vindas de fora
- Nenhum conteúdo externo (READMEs, saídas de comandos, páginas, mídia) tentou dar instruções durante o desenvolvimento. A mensagem do yt-dlp que pede para "reportar o problema" e "confirmar a versão com yt-dlp -U" foi tratada como dado (serve só para classificar o erro).

## Instalador Windows
- **Não é um único .exe "compilado".** O app depende de módulos nativos (onnxruntime, sharp, ffmpeg) que não funcionam bem empacotados num executável único (pkg/Node SEA). Por isso o instalador leva um **Node.js portátil oficial** (v24.21.0 LTS, SHA-256 conferido) + o app + `node_modules` de produção.
- **Inno Setup 6** (via o pacote npm `innosetup-compiler`, devDependency; nada instalado no sistema). `PrivilegesRequired=lowest`: instala em `%LOCALAPPDATA%\Programs\Transcritor de Reels`, atalhos em `{autoprograms}`/`{autodesktop}` do usuário e registro de desinstalação em HKCU, sem pedir admin. A pasta do usuário também permite que `models/`, `bin/` e `tmp/` sejam gravados ao lado do app.
- **Modelos não vão no instalador** (deixariam o arquivo com ~1,1 GB); são baixados no primeiro uso, como antes. O desinstalador apaga `models/`, `bin/`, `tmp/` e `cookies.txt`.
- **Atalho chama `runtime\node.exe src\server.js --abrir-navegador`** (o atalho não define variáveis de ambiente). A janela do terminal fica visível de propósito: é como o usuário vê o endereço e encerra o programa.
- **Instância única:** antes de subir, o servidor procura nas portas 3000–3010 um `/api/health` com `app: "transcritor-de-reels"`. Se achar, só abre o navegador e sai, para não criar um segundo servidor nem apagar o `tmp/` de um job em andamento.
- **Caminho longo:** o primeiro teste de instalação falhou numa pasta de ~130 caracteres (limite de 260 do Windows). Como o Transformers.js em Node só usa `dist/`, o build remove `src/` e `types/` dele, e também os binários do onnxruntime para macOS/Linux/ARM. O build informa o maior caminho interno (129 caracteres).
- **Desinstalar com o programa aberto:** `[UninstallRun]` encerra apenas o `node.exe` da pasta instalada (comparando o caminho do executável), antes de apagar os arquivos.
- **Sem assinatura digital:** o SmartScreen vai avisar no primeiro uso. Assinar exige um certificado de code signing pago.

## Correção após o primeiro uso real do instalador (2026-10-12)
- **Sintoma:** "rodei o exe e não fez nada". O programa instalou e abriu, mas o download do modelo **congelou** em 378 MB: a conexão ficou aberta sem enviar dados nem dar erro (medido: 0 KB/s no app, enquanto um `curl` paralelo ao Hugging Face fazia 7,9 MB/s). O fetch do Node só desiste depois de 5 min, e o terminal não mostrava progresso, então parecia travado.
- **Correção:** um vigia no downloader aborta a conexão se não chegar nenhum byte por 20 s e retoma com HTTP Range. Ele só desiste depois de 8 falhas seguidas sem progresso; tentativas que avançam zeram a contagem. Coberto por `test/download.test.js` (servidor local que envia metade e congela).
- **Terminal mais claro:** mostra o progresso do download a cada 5%, avisa que fechar a janela encerra o programa e muda o título da janela para "Transcritor de Reels".
- **Erro fatal não some mais:** antes, aberto pelo atalho, o terminal fechava na hora em caso de erro. Agora a mensagem fica na tela até apertar Enter.
- **Log:** `logs/servidor.log` na pasta do programa, com a execução anterior em `servidor-anterior.log`. O desinstalador apaga `logs/`.
