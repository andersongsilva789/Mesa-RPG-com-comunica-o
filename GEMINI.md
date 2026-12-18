# Contexto do Projeto — Mesa de RPG Online P2P

## Visão Geral
- **Nome:** Mesa RPG Online P2P (`D:\RPG\Sistema de jogo P2P`)
- **Objetivo:** Aplicativo web modular de mesa virtual (VTT) para D&D 5e / 2024 com comunicação estilo Discord (chat, dados e voz P2P via WebRTC/PeerJS), sem depender de backend pago.
- **Idioma:** Toda a interface, comentários de código e mensagens ao usuário devem ficar em **Português (pt-BR)**.

## Stack e Arquitetura Atual
- **Frontend:** HTML5, CSS3 (dark-mode responsivo) e JavaScript vanilla modular (sem etapa de build obrigatória no MVP).
- **Rede P2P:** PeerJS (WebRTC `RTCDataChannel` em topologia estrela com o Mestre como Host) + transferência de mapas/handouts comprimidos em **chunks de 16KB**.
- **Canvas VTT:** Canvas 2D (`js/vtt.js`) com mapa, grid (1 quadrado = 1,5m), tokens arrastáveis com barra de HP, régua de distância, Névoa de Guerra e modal de Handouts.
- **Persistência:** Estado global em `js/state.js` com salvamento local (`localStorage` / `IndexedDB`).

## Estrutura de Pastas
- `index.html` — Layout principal (4 abas: VTT, Ficha D&D 2024, Compêndio, Escudo do Mestre + sidebar fixa de Voz/Chat/Dados).
- `css/styles.css` — Tema dark-mode e layout responsivo.
- `assets/cards/` — 11 imagens `Cartao de Magia *.jpg` usadas no fundo dos cartões do Compêndio.
- `data/` — `races.js`, `classes.js`, `spells.js`, `gm-tables.js` (dados D&D 5e/2024, Homebrews e Heróis Góticos).
- `js/` — `state.js`, `network.js`, `vtt.js`, `sheet.js`, `compendium.js`, `main.js`.

## Como Rodar Localmente (Windows)
- Para testar microfone e WebRTC sem bloqueio de `file://`, suba um servidor local na pasta do projeto:
  - `python -m http.server 8000` (e acesse `http://localhost:8000`)
  - Ou extensão **Live Server** do VS Code.

## Regras para o Agente (`agy`)
1. **Respeite a estrutura existente:** Antes de criar arquivos novos ou sugerir frameworks (React/Vite), verifique o que já existe em `D:\RPG\Sistema de jogo P2P` e mantenha a arquitetura vanilla modular a menos que eu peça explicitamente uma migração.
2. **Preserve os contratos P2P:** Nunca envie imagens em Base64 dentro do estado principal da sala; mantenha a transferência de arquivos binários em chunks de 16KB para não derrubar o `RTCDataChannel`.
3. **Preserve os assets:** Não renomeie nem apague arquivos em `assets/cards/` (`Cartao de Magia *.jpg`) nem dados em `data/`.
4. **Planeje antes de grandes mudanças:** Para tarefas que mexam em 3 ou mais arquivos, mostre um plano curto antes de editar.
5. **Verificação obrigatória:** Ao alterar JavaScript, valide sintaxe e garanta que os IDs/eventos do HTML continuam sincronizados com `js/main.js`, `js/vtt.js`, `js/network.js`, `js/sheet.js` e `js/compendium.js`.
6. **Segurança e dados:** Nunca salve chaves de API reais no código; se integrar APIs externas que exijam chave, deixe campo de configuração local na interface ou placeholder.

## APIs Opcionais Planejadas (do Notebook "Mesa de RPG online")
- **Open5e API v2 (SRD 2024):** `https://api.open5e.com/v2/creatures/?document__key__in=srd-2024` (monstros/magias sob demanda).
- **D&D 5e API:** `https://www.dnd5eapi.co` (regras, condições e equipamentos).
- **DiceBear HTTP API:** Geração rápida de retratos/tokens para NPCs.
- **Áudio:** Web Audio API (mixar trilha/efeitos em faixa separada da voz) e/ou YouTube IFrame Player API sincronizado por timestamp via P2P.
- **Dados 3D:** `@3d-dice/dice-box` (opcional via CDN).

## Comandos de Chat da Mesa
- `/r 2d20+5` ou `/rolar 3d6` — Rolagem pública.
- `/gm 1d20+3` — Rolagem secreta enviada apenas ao Mestre (Host).

Regra permanente: eu uso apenas o executável (.exe) gerado pelo Electron. Sempre que você terminar de implementar uma alteração ou correção e validar a sintaxe, rode automaticamente `npm run build:win` para atualizar o .exe na pasta dist/ e me avise quando estiver pronto para abrir.