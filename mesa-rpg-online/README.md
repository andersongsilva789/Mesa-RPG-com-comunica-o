# Mesa RPG Online P2P — D&D 5e / 2024

Aplicativo web modular para mesas de RPG online com comunicação P2P (chat, rolagem de dados e canal de voz estilo Discord via WebRTC/PeerJS), tabuleiro virtual (VTT), Ficha D&D 2024, Compêndio com Cartões de Magia e Escudo do Mestre.

## Estrutura de Pastas

```text
mesa-rpg-online/
├── index.html               # Página principal da aplicação
├── css/
│   └── styles.css           # Estilo dark-mode responsivo
├── assets/
│   └── cards/               # Cole aqui seus 11 arquivos "Cartao de Magia *.jpg"
├── data/
│   ├── races.js             # Raças/Espécies + Sub-raças + Revenant (Heróis Góticos)
│   ├── classes.js           # 12 Classes D&D + 4 Homebrews + Arquétipos Góticos
│   ├── spells.js            # Compêndio de Magias (D&D + Tecnomagia)
│   └── gm-tables.js         # Tabelas do Guia do Mestre + Teleporte d100
└── js/
    ├── state.js             # Estado global, rolador de dados e persistência local
    ├── network.js           # Rede P2P (PeerJS), Link de Convite, Voz e Chunks de Imagem
    ├── vtt.js               # Canvas 2D: Mapa, Tokens, Régua, Névoa de Guerra e Handouts
    ├── sheet.js             # Ficha D&D 2024 interativa com rolagens clicáveis
    ├── compendium.js        # Cartões de Magia, Raças, Classes e Escudo do Mestre
    └── main.js              # Inicialização, navegação de abas e comandos de chat
```

## Como usar localmente

1. Extraia a pasta `mesa-rpg-online` do arquivo `.zip`.
2. Copie os seus 11 arquivos `.jpg` (`Cartao de Magia Barbaro.jpg`, `Cartao de Magia Mago.jpg`, etc.) para dentro de `mesa-rpg-online/assets/cards/`.
3. Abra o arquivo `index.html` no navegador (Chrome, Edge ou Firefox).
4. Para testar com duas abas no mesmo PC, copie o ID da Sala da Aba 1 (Mestre), cole no campo da Aba 2 (Jogador) e clique em **Entrar**.

> **Dica para Microfone local:** Se o navegador bloquear o microfone ao abrir via `file://`, rode em `localhost` (por exemplo com a extensão *Live Server* do VS Code ou `python -m http.server 8000`) ou publique online com HTTPS.

## Como colocar Online de graça (com HTTPS para microfone e link de convite)

### Opção 1: Netlify Drop (1 minuto, sem conta complexa)
1. Acesse https://app.netlify.com/drop
2. Arraste a pasta `mesa-rpg-online` (já extraída) para a área indicada.
3. Pronto! Abra o link `https://...netlify.app` gerado e clique em **🔗 Convite** para copiar o link direto da sua sala (`?sala=SEU_ID`).

### Opção 2: GitHub Pages
1. Crie um repositório gratuito no GitHub e envie os arquivos da pasta `mesa-rpg-online`.
2. Vá em **Settings → Pages → Build and deployment** e selecione a branch `main` (pasta `/root`).
3. Em 1 ou 2 minutos o site estará no ar em `https://seu-usuario.github.io/nome-do-repo/`.

## Comandos do Chat
- `/r 2d20+5` ou `/rolar 3d6` — Rolagem pública para toda a mesa.
- `/gm 1d20+3` — Rolagem secreta enviada apenas para o Mestre (Host).
