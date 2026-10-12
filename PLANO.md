# PLANO — Transcritor de Reels

- [x] 1. Ambiente: Node ≥ 20, versões das libs confirmadas, dependências instaladas
- [x] 2. Infra: download/atualização do yt-dlp em ./bin (com SHA-256), ffmpeg-static, duração/volume
- [x] 3. Benchmark Whisper (20 s de áudio) e escolha do modelo padrão → large-v3-turbo q8 (0,48×)
- [x] 4. Calibração do OCR (PSM 6 vs 11, limiar de confiança) → PSM 6, confiança 65
- [x] 5. Módulos de lógica pura: URL, erros do yt-dlp, pós-processamento, dedupe OCR, texto final
- [x] 6. Pipeline + fila + servidor Express (SSE, health, upload)
- [x] 7. Interface web (public/)
- [x] 8. Testes node:test (unitários + integração)
- [x] 9. Ponta a ponta: vídeo sintético (voz pt-BR + texto) via upload; yt-dlp em vídeo público; link real do Instagram; interface no Edge
- [x] 10. iniciar.bat (validado do zero) / iniciar.sh, README, DECISOES finalizados
- [x] 11. Instalador Windows sem admin (Inno Setup + Node portátil), atalhos, instância única, desinstalação testada
