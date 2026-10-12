#!/usr/bin/env sh
# Inicia o Transcritor de Reels no macOS/Linux. Uso: sh iniciar.sh  (ou ./iniciar.sh após chmod +x)
cd "$(dirname "$0")" || exit 1

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js não encontrado. Instale a versão LTS em https://nodejs.org e rode de novo."
  exit 1
fi

if [ ! -f node_modules/express/package.json ]; then
  echo "Instalando dependências (só na primeira vez, pode levar alguns minutos)..."
  npm install --omit=dev --no-audit --no-fund || {
    echo "Falha ao instalar as dependências. Verifique a internet e rode de novo."
    exit 1
  }
fi

: "${ABRIR_NAVEGADOR:=1}"
export ABRIR_NAVEGADOR
echo "Iniciando o Transcritor de Reels..."
exec node src/server.js
