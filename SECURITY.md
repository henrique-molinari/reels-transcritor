# Política de segurança

## Versões com suporte

| Versão | Suporte |
|---|---|
| 1.0.x (última) | Correções de segurança |
| Anteriores | Sem suporte |

## Como reportar uma vulnerabilidade

**Não abra uma issue pública** para falhas de segurança.

1. Use o relato privado do GitHub: aba **Security → Report a vulnerability** deste repositório.
2. Se essa opção não estiver disponível, contate Henrique Molinari pelo perfil <https://github.com/henrique-molinari> pedindo um canal privado, sem descrever a falha em público.

Inclua, se possível: versão, sistema operacional, passos para reproduzir, impacto esperado e, se houver, uma sugestão de correção. Nunca inclua cookies, tokens ou conteúdo pessoal real nos relatos.

**Prazos que buscamos cumprir:** confirmar o recebimento em até 7 dias e informar a avaliação inicial em até 14 dias. Por ser um projeto mantido por uma pessoa, são metas e não garantias. Pedimos que a falha só seja divulgada depois que houver correção ou acordo entre as partes.

## O que está no escopo

- Execução de comandos ou leitura/escrita de arquivos fora da pasta do programa a partir de um link, nome de arquivo ou arquivo enviado.
- Contorno da validação de URLs (esquema, host ou caminho) ou dos limites de upload (tipo e 300 MB).
- Exposição do servidor local para a rede, ou acesso a ele por páginas web de terceiros.
- Vazamento de cookies, caminhos ou dados do usuário em respostas, logs ou no repositório.
- Falhas na verificação dos binários baixados (yt-dlp, Node.js do instalador).

## Fora do escopo

- Imprecisão da transcrição ou do OCR.
- Bloqueios, limites ou mudanças do Instagram que impeçam o download.
- Vulnerabilidades em dependências de terceiros sem impacto demonstrável neste programa (reporte-as aos respectivos mantenedores).
- Ataques que exigem acesso físico ou administrativo prévio ao computador do usuário.
- Aviso do Windows SmartScreen: o instalador ainda não tem assinatura digital.

## Medidas de segurança do projeto

- O servidor escuta apenas em `127.0.0.1`, nunca na rede.
- Links são validados na entrada (esquema, host exato e caminho). Programas externos (yt-dlp, FFmpeg) são chamados com lista de argumentos, sem montar comandos de shell.
- Uploads têm limite de tamanho, de quantidade e de tipos aceitos; corpos JSON são limitados.
- Segredos não vão para o repositório: `cookies.txt` está no `.gitignore`. O arquivo dá acesso à sua conta do Instagram, então não o compartilhe.
- Binários baixados são conferidos (SHA-256 para o Node.js do instalador) e arquivos temporários são apagados ao fim de cada processamento.
- A transcrição e o OCR rodam localmente; nenhum áudio ou vídeo é enviado a serviços de transcrição.

## Boas práticas para quem usa

- Mantenha o programa e o Node.js atualizados.
- Baixe o instalador apenas deste repositório.
- Prefira o Firefox para a leitura de cookies e feche-o antes de usar a opção.
