#!/usr/bin/env bash
set -e

echo "=== Configurando Ambiente Agêntico Google AI Pro ==="
echo ""
echo "Escolha qual CLI deseja instalar/verificar:"
echo "1) Google Antigravity CLI (agy) - Recomendado (Gemini 4 Neon, subagentes, /goal)"
echo "2) Gemini CLI (@google/gemini-cli) - Open-source via npm (1.500 req/dia no AI Pro)"
echo "3) Ambos"
read -rp "Opção [1/2/3]: " choice

if [[ "$choice" == "1" || "$choice" == "3" ]]; then
  echo "Instalando Antigravity CLI..."
  curl -fsSL https://antigravity.google/cli/install.sh | bash
  echo "Antigravity CLI instalado! Rode 'agy' no diretório do seu projeto para fazer login com sua conta Google AI Pro."
fi

if [[ "$choice" == "2" || "$choice" == "3" ]]; then
  if ! command -v npm &> /dev/null; then
    echo "Erro: Node.js/npm não encontrado. Instale o Node.js primeiro."
    exit 1
  fi
  echo "Instalando Gemini CLI..."
  npm install -g @google/gemini-cli
  echo "Gemini CLI instalada! Rode 'gemini' e escolha 'Sign in with Google' com sua conta Google AI Pro."
fi

echo ""
echo "Pronto! Edite o arquivo GEMINI.md com a stack do seu projeto e inicie o agente."
