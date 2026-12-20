<div align="center">

<img src="docs/imagens/logo.png" alt="Logo do Transcritor Reels" width="320">

<img src="docs/imagens/nome.png" alt="Transcritor Reels" width="520">

**Transforme um Reel do Instagram em texto: tudo o que foi falado e tudo o que apareceu escrito na tela, direto no seu computador.**

![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A5%2020-5FA04E?logo=nodedotjs&logoColor=white)
![Plataformas](https://img.shields.io/badge/Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-8134AF)
![Transcrição](https://img.shields.io/badge/Whisper-100%25%20local-DD2A7B)
![OCR](https://img.shields.io/badge/OCR-Tesseract-F58529)

[Instalação](#instalador-para-windows-recomendado) · [Como usar](#como-usar) · [Limitações](#limita%C3%A7%C3%B5es-honestas) · [Solução de problemas](#solu%C3%A7%C3%A3o-de-problemas) · [Para desenvolvedores](#para-desenvolvedores)

</div>

---

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/imagens/tela-escuro.png">
    <img src="docs/imagens/tela-claro.png" alt="Tela do Transcritor Reels: campo para colar o link do Reel e botão Transcrever" width="720">
  </picture>
</p>

## Visão geral

Cole o link de um Reel, clique em **Transcrever** e receba o texto completo em português do Brasil. Um botão copia tudo para a área de transferência.

- **Fala:** transcrita pelo Whisper (modelo de voz da OpenAI), executado localmente via Transformers.js.
- **Texto na tela:** lido por OCR com Tesseract (opcional).
- **Privacidade:** nenhum áudio ou vídeo é enviado para serviços de transcrição. A internet só é usada para baixar o vídeo do Instagram, o yt-dlp e os modelos (na primeira vez).
- **Duas qualidades:** *Máxima* (whisper-large-v3-turbo) ou *Rápida* (whisper-small, cerca de 2× mais rápida).
- **Também aceita arquivos:** envie `mp4`, `mov`, `webm`, `mkv`, `m4a` ou `mp3` quando o download pelo link não for possível.
- **Instalador para Windows** que não exige permissão de administrador.

## Requisitos

- **Node.js 20 ou superior** — baixe a versão LTS em <https://nodejs.org>.
- Windows 10/11, macOS ou Linux (x64 ou ARM64).
- Cerca de **2 GB de espaço livre** (modelos + dependências) e **4 GB de RAM livres** para a opção "Máxima qualidade" (a opção "Rápida" usa cerca de 1,5 GB).
- Internet na primeira execução (baixa ~1 GB do modelo de voz).

## Instalador para Windows (recomendado)

O arquivo `dist/Transcritor-de-Reels-Setup-1.0.0.exe` (~100 MB) instala tudo, **inclusive o Node.js**, sem pedir permissão de administrador:

1. Dê dois cliques no instalador. Como ele não tem assinatura digital, o Windows pode mostrar "O Windows protegeu o computador". Nesse caso, clique em **Mais informações → Executar assim mesmo**.
2. Siga as telas. O programa é instalado só para o seu usuário, em `%LOCALAPPDATA%\Programs\Transcritor de Reels`.
3. Ele cria um atalho no **Menu Iniciar** e, se você deixar marcado, outro na **Área de Trabalho**.

Ao abrir o atalho, aparece uma janela de terminal (é o servidor; feche-a para encerrar o programa) e o navegador abre na página. Se o programa já estiver aberto, o atalho só abre o navegador de novo. No primeiro uso, o modelo de voz (~1 GB) é baixado.

Para desinstalar: **Configurações → Aplicativos → Transcritor de Reels → Desinstalar**. Isso também apaga os modelos baixados.

Para gerar o instalador de novo (no Windows, com a pasta do projeto): `npm install` e depois `npm run build:instalador`. O script baixa o Node.js portátil oficial (conferindo o SHA-256), monta o app só com as dependências de produção e compila com o Inno Setup (incluído via npm, em `node_modules/innosetup-compiler`). O resultado vai para `dist/`.

## Início com um clique (sem instalador)

- **Windows:** dê dois cliques em `iniciar.bat`.
- **macOS / Linux:** no terminal, dentro da pasta, rode `sh iniciar.sh` (ou `chmod +x iniciar.sh` uma vez e depois `./iniciar.sh`).

Na primeira vez o script instala as dependências (1–2 minutos). Depois o servidor sobe, o navegador abre sozinho em `http://127.0.0.1:3000` (ou na próxima porta livre, até 3010 — o endereço aparece no terminal) e o modelo de voz é baixado em segundo plano. Enquanto isso, a página mostra **"Preparando o modelo de voz (só na primeira vez)"**.

Para encerrar, feche a janela do terminal ou aperte `Ctrl+C`.

Alternativa manual: `npm install` e depois `npm start`.

## Como usar

1. Copie o link do Reel no Instagram (Compartilhar → Copiar link).
2. Cole no campo e clique em **Transcrever** (ou aperte Enter).
3. Acompanhe as etapas: Baixando vídeo → Extraindo áudio → Transcrevendo a fala → Lendo o texto da tela → Pronto.
4. O resultado aparece numa caixa de texto editável. Clique em **Copiar texto**.

Formato do resultado:

```
FALA
<parágrafos com tudo o que foi dito>

TEXTO NA TELA
<uma linha por texto que apareceu, na ordem>
```

**Opções avançadas:**
- **Qualidade:** *Máxima qualidade* (whisper-large-v3-turbo, padrão) ou *Rápida* (whisper-small, cerca de 2× mais rápida, um pouco menos precisa). Na primeira vez que você usar a outra opção, o modelo dela também é baixado (~0,5 GB).
- **Navegador para cookies:** use quando o Instagram pedir login (veja abaixo).
- **Enviar arquivo de vídeo:** clique ou arraste um arquivo `mp4, mov, webm, mkv, m4a ou mp3` (até 300 MB). Funciona sem internet depois que o modelo já foi baixado.

Limite de duração: 10 minutos por vídeo (mude com a variável `MAX_DURACAO_MIN`).

## Quando o Instagram pede login (cookies)

O Instagram costuma bloquear o download de Reels para quem não está logado. Quando isso acontecer, a página explica o que fazer. As opções:

1. **Cookies do navegador (mais fácil):** faça login no Instagram no **Firefox**, feche o Firefox e escolha "Firefox" em *Opções avançadas → Navegador para cookies*. Também dá para escolher Chrome, Edge, Brave ou Safari, mas **o Chrome recente (e às vezes o Edge) costuma bloquear a leitura dos cookies** pelo yt-dlp — por isso o Firefox é o recomendado.
2. **Arquivo cookies.txt:** exporte os cookies do instagram.com no formato Netscape (com uma extensão de navegador do tipo "Get cookies.txt") e salve como `cookies.txt` na pasta do programa (ao lado deste README). Ele é usado automaticamente quando nenhum navegador é escolhido. Esse arquivo dá acesso à sua conta: não compartilhe (ele já está no `.gitignore`).
3. **Envie o arquivo:** baixe o vídeo por outro meio e use *Enviar arquivo de vídeo*.

## Configurações (variáveis de ambiente)

| Variável | Padrão | O que faz |
|---|---|---|
| `PORT` | 3000 | Primeira porta tentada (tenta até +10). |
| `MAX_DURACAO_MIN` | 10 | Duração máxima do vídeo, em minutos. |
| `WHISPER_MODEL` | — | Força outro modelo Whisper do Hugging Face (ex.: `onnx-community/whisper-medium`) para as duas opções. Usa pesos q8. |
| `OCR_CONFIANCA` | 65 | Confiança mínima (0–100) para aceitar uma linha do OCR. |
| `ABRIR_NAVEGADOR` | 1 nos scripts `iniciar.*` | Abre o navegador ao subir. |

## Limitações (honestas)

- **A precisão do Whisper cai** com música alta por cima da fala, várias pessoas falando ao mesmo tempo, gírias, nomes próprios, termos técnicos e sotaques fortes. Sempre revise o texto antes de usar.
- Em trechos só com música ou silêncio, o Whisper às vezes "inventa" frases. O programa remove as mais comuns ("Legendas pela comunidade Amara.org", "Obrigado por assistir", "Inscreva-se"…), mas pode sobrar alguma.
- **O Instagram pode bloquear ou mudar a qualquer momento.** Quando isso acontece, o yt-dlp para de funcionar até ser atualizado. O programa atualiza o yt-dlp sozinho (a cada 3 dias e quando detecta erro de extrator), mas pode haver dias em que só o envio de arquivo funciona.
- O OCR lê bem textos grandes e com bom contraste (legendas, títulos). Textos pequenos, estilizados, em movimento, com sombra ou sobre fundos muito poluídos podem sair errados ou ser ignorados. Emojis não são lidos.
- Tudo roda na CPU. Como referência, na máquina de desenvolvimento (i5 de 11ª geração) a opção Máxima levou cerca de 0,5 s de processamento por segundo de áudio e a Rápida cerca de 0,25 s. Computadores mais fracos serão mais lentos.
- Um vídeo é processado por vez; os demais esperam na fila.

## Solução de problemas

| Problema | O que fazer |
|---|---|
| "Node.js não encontrado" | Instale o Node.js LTS em nodejs.org e rode o script de novo. |
| "Este programa precisa do Node.js 20 ou superior" | Atualize o Node.js. |
| "Preparando o modelo de voz" não termina | O download tem ~1 GB (cerca de 2 a 3 minutos numa conexão boa), e o progresso aparece na janela do terminal. Se a conexão congelar por 20 s, o programa reconecta sozinho e continua de onde parou. Se aparecer erro, reinicie o programa. |
| Abri e "não aconteceu nada" | Procure a janela preta do terminal (ela precisa ficar aberta) e abra `http://127.0.0.1:3000` no navegador. O que aconteceu fica gravado em `logs\servidor.log` na pasta do programa (`%LOCALAPPDATA%\Programs\Transcritor de Reels`). |
| "O Instagram pediu login…" | Veja a seção de cookies acima. |
| "Não foi possível ler os cookies do navegador" | Feche o navegador escolhido e tente de novo, ou use Firefox/cookies.txt. |
| "O Instagram limitou as requisições" | Espere alguns minutos; usar cookies de uma conta logada ajuda. |
| "O yt-dlp não conseguiu ler esta página" | Reinicie o programa (ele tenta atualizar o yt-dlp). Se persistir, envie o arquivo. |
| Porta ocupada | O programa tenta as portas 3000 a 3010 sozinho; veja no terminal qual foi usada. |
| Texto da tela com lixo | Aumente `OCR_CONFIANCA` (ex.: 80) ou desmarque o OCR. |
| Pouca memória / travando | Use a opção "Rápida". |
| Apagar tudo que foi baixado | Apague as pastas `models/`, `bin/` e `node_modules/`. |

Arquivos temporários ficam em `tmp/` e são apagados ao fim de cada vídeo (inclusive em caso de erro) e a cada início do programa.

## Para desenvolvedores

- `npm test` — testes automatizados (node:test): validação de URL (inclusive injeção e hosts falsos), tradução de erros do yt-dlp, filtro de alucinações, colapso de repetições, deduplicação do OCR, montagem do texto final, integração HTTP, ponta a ponta por upload e interface no navegador. Os testes ponta a ponta e de interface são pulados se o modelo padrão ainda não foi baixado (rode o programa uma vez antes); o de interface também é pulado sem Edge/Chrome instalado ou sem as devDependencies.
- Testes com internet (download real com yt-dlp e link real do Instagram): `TESTE_REDE=1 npm test` (no PowerShell: `$env:TESTE_REDE=1; npm test`).
- `node scripts/benchmark-whisper.js <modelo> <dtype-encoder> <dtype-decoder>` — benchmark de 20 s.
- `node scripts/calibrar-ocr.js` — compara os modos de segmentação 6 e 11 do Tesseract.
- Estrutura: `src/` (servidor e pipeline), `public/` (interface, HTML/CSS/JS puros), `test/`, `scripts/`, `docs/imagens/` (logo e nome da marca; `node scripts/gerar-icone.js` refaz o `public/icone.ico` a partir do logo). Decisões técnicas em `DECISOES.md`.

## O que foi verificado

Testado de verdade em Windows 11 (Node 24.19, i5-11400H, 32 GB):

- `npm test`: todos os testes passaram (os 2 de rede, que são opcionais, também passaram rodando com `TESTE_REDE=1`).
- **Ponta a ponta por upload** com vídeo gerado localmente (voz sintética pt-BR "Microsoft Maria" + frame com "Educação financeira" / "Ação e decisão já!" renderizado via sharp/SVG): a fala saiu completa, com pontuação e acentos corretos, e as duas linhas da tela foram lidas sem erro — nas opções Máxima e Rápida.
- Vídeo mudo (com e sem OCR), arquivo corrompido, fila com dois jobs simultâneos, limite de duração e uploads inválidos.
- **Nenhum arquivo temporário sobra** depois de cada job (conferido nos testes, inclusive nos casos de erro).
- **Interface no Edge (headless, via playwright-core):** página carrega, botão desabilitado com campo vazio, Enter envia, erro de link inválido aparece, upload mostra barra de progresso e etapas, resultado aparece no textarea (≥ 280 px) com contador de palavras, e **o botão Copiar copia o texto mesmo depois de editado** e mostra "Copiado!" por 2 s (conferido lendo a área de transferência). Também conferi visualmente o tema escuro, o claro e a largura de celular (390 px, sem rolagem horizontal).
- **`iniciar.bat` a partir do zero** (sem `node_modules`): instalou as dependências, subiu o servidor limpo e respondeu no `/api/health`.
- **yt-dlp:** download automático do binário com conferência de SHA-256; download real de um vídeo público curto do YouTube.
- **Link do Instagram:** um link de Reel sem cookies retornou erro de acesso do Instagram e a página mostrou a mensagem amigável de login.
- **Instalador:** instalação silenciosa num shell sem administrador (código 0), no caminho padrão, com registro em HKCU e atalhos na Área de Trabalho e no Menu Iniciar (alvo, pasta e ícone conferidos). O programa instalado, rodando com o Node embutido, transcreveu o vídeo de teste e o Reel real. A segunda execução detectou a primeira e saiu, e o yt-dlp foi baixado para a pasta instalada. A desinstalação, feita com o servidor rodando, encerrou o servidor e removeu a pasta (inclusive os modelos), os atalhos e o registro.
- Benchmark do Whisper (ver `DECISOES.md`) e retomada do download do modelo após queda de conexão (a queda real aconteceu no desenvolvimento e motivou o downloader com retomada).

## NÃO VERIFICADO

- **Reels que exigem login.** Um Reel público real (`/reel/DeXHhc_s3_p/`, com parâmetros de query) foi transcrito do início ao fim sem cookies: a fala saiu fiel, com pontuação e acentos. Outro link, sem cookies, recebeu a negação de acesso do Instagram e mostrou a mensagem amigável. Um Reel que só abre com login nunca foi transcrito.
- **`--cookies-from-browser` e `cookies.txt` de verdade**, com qualquer navegador (precisaria de uma conta logada).
- **`iniciar.sh` no macOS/Linux** e o programa nesses sistemas (o desenvolvimento foi em Windows). A escolha do binário do yt-dlp por sistema tem teste unitário, mas não foi executada fora do Windows.
- **A abertura automática do navegador** (pelo `iniciar.bat` e pelo atalho): o código roda, mas nos testes ela foi desligada para não abrir janelas no meio do trabalho. Pelo mesmo motivo, não cliquei nos atalhos: rodei o mesmo comando que eles executam.
- **As telas do instalador** (assistente gráfico, opção "Abrir agora" no fim) e o aviso do SmartScreen: só a instalação silenciosa foi testada.
- **Instalador em outras máquinas:** Windows 10, PCs sem Node instalado e Windows ARM (o instalador é só x64; no ARM depende da emulação x64 do Windows 11). Usuários com nome muito longo: o maior caminho interno tem 129 caracteres, então a pasta de instalação pode ter até 129 (a padrão tem cerca de 58).
- **Precisão com fala humana real**, música de fundo, várias vozes, gírias e sotaques: os testes usaram voz sintética limpa.
- **Filtro de alucinações com saída real do Whisper:** foi testado com segmentos montados à mão; não consegui fazer o Whisper alucinar com o material de teste.
- **OCR em Reels reais:** a calibração (PSM 6, confiança 65) usou só frames sintéticos. No único Reel real testado, a seção TEXTO NA TELA veio com bastante ruído: trechos de telas do GitHub gravadas e legendas animadas cortadas no meio da palavra.
- **Desempenho em computadores mais fracos** e vídeos perto do limite de 10 minutos (o maior áudio testado tinha cerca de 36 s).
- **Envio de arquivo perto de 300 MB** (o limite está configurado e o caso de 413 tem tratamento, mas não foi enviado um arquivo desse tamanho).
- **Leitores de tela:** a página usa rótulos, `aria-live` e foco visível, mas não foi testada com NVDA/VoiceOver.

## Licença e segurança

Software proprietário, todos os direitos reservados: veja [LICENSE](LICENSE). Para reportar vulnerabilidades, veja [SECURITY.md](SECURITY.md).
