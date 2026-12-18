# 🐉 Mesa RPG Online P2P — D&D 5e / 2024

**Versão do pacote (`package.json`):** `1.0.0` (Build desktop `v2.2`)

Aplicativo modular de mesa virtual (VTT) para D&D 5e / 2024 e **Modo Discord (Grupos, Canais de Texto/Voz, Transmissão de Tela e YouTube Watch Together)** com comunicação **100% P2P (WebRTC / PeerJS)** sem servidor pago, pronto para rodar como **aplicativo desktop portátil no Windows (Electron)** ou diretamente no **navegador**.

## Recursos incluídos
- **🚀 Tela Inicial (Launcher) & Perfil Local Seguro:** Escolha entre **👑 Mestre**, **🛡️ Jogador** ou **🎧 Modo Discord** ao abrir. Perfil local (nome, `@usuário`, avatar e PIN opcional) e grupos salvos com criptografia local (`safeStorage` do Electron / Web Crypto `AES-GCM`) e senhas protegidas por **PBKDF2-SHA256 (120.000 iterações)** + desafio com `nonce` (sem trafegar senhas em texto puro no P2P).
- **🎧 Modo Discord (Grupos, Canais, Transmissão de Tela & Watch Together):** Grupos com código amigável (`RPG-XXXX`), canais de texto isolados com indicador de não lidas, canais de voz isolados, **Transmissão de Tela em Tempo Real** (720p 30fps, 720p 60fps e 1080p 60fps via `desktopCapturer` do Electron com áudio do sistema opcional) e **Watch Together do YouTube** sincronizado com fila, seek, volume individual e convivência por abas (`🖥️ Tela` / `▶️ YouTube`).
- **🗺️ Tabuleiro Virtual (VTT):** Galeria com 5 terrenos dark fantasy 100% offline + biblioteca local **"Meus Mapas"** (IndexedDB), pan/zoom, grid (`1 quadrado = 1,5m`), tokens arrastáveis com retratos comprimidos em chunks de 16KB (ou DiceBear), barra de HP, escala por tamanho (`1x1` até `4x4`), régua de distância, **Medidores de Área de Magia** (Cone, Esfera, Cubo e Linha), **Ping no Mapa** (`Alt+Clique` ou clique longo), Névoa de Guerra e Handouts sincronizados.
- **✨ Condições Visuais & Combate Tático:** 14 condições de D&D 5e/2024 com ícones nos tokens e na faixa de Iniciativa, efeito de Invisibilidade e tooltip de regras; **Faixa de Iniciativa** recolhível no topo do VTT com anel pulsante no turno ativo e alerta sonoro `"É o seu turno!"`; **Barra de Ações de Combate** para iniciantes com economia do turno integrada ao **Modo Batalha** (preview fantasma e fila de aprovação do Mestre).
- **🎲 Dados 3D Offline Sincronizados:** Overlay transparente (`@3d-dice/dice-box` embutido offline em `assets/dice-box/`) com física primeiro → resultado idêntico no chat/P2P, fallback 2D/CSS, destaque para 20 Natural / 1 Natural, sigilo para `/gm` e toggle **🎲 3D: ON/OFF**.
- **🔊 Canal de Voz P2P & Configurações de Áudio (⚙️):** Voz estilo Discord via WebRTC com **Voz Aberta ou Push-to-Talk** (atalho configurável de teclado ou botões extras do mouse), seleção ao vivo de **Entrada (Microfone via `replaceTrack`)** e **Saída (Fone/Alto-falante via `setSinkId`)**, **volume individual por participante de 0% a 200%** (`GainNode`), indicador de **latência (`ms`)** via heartbeat e **reconexão automática com backoff**.
- **🎵 Trilha Sonora P2P:** Sincronizada por timestamp usando **YouTube IFrame Player API** (com playlist local) ou **Áudio Local** (MP3/OGG/WAV enviado em chunks de 16KB em faixa Web Audio separada da voz), com **controle de volume individual para cada jogador**.
- **📜 Ficha D&D 2024 & Assistentes:** Atributos, salvaguardas, 18 perícias e ataques clicáveis, **Assistente de Criação** (com teste de 5 perguntas + distribuição guiada), **🎲 Ficha Aleatória**, **Level Up guiado** exclusivo do Mestre (com histórico de snapshots e campo de nível travado para jogadores) e **Exportar/Importar Ficha (`.json`)**.
- **📚 Compêndio 100% Offline:** 344 magias e truques (0º ao 9º círculo) em cartões ilustrados, 440 habilidades de classe, 11 Raças/Espécies e 16 Classes (12 oficiais + 4 Homebrews) com busca instantânea e filtros.
- **🛡️ Escudo do Mestre:** **Gerador de NPC Instantâneo** (100% offline, segredos privados do Mestre, invocação direta no VTT/Iniciativa e lista "NPCs Salvos"), **Bestiário Open5e v2 (SRD 2024 + SRD 5.1)**, Controle de Nível da Mesa, **Backup & Restauração da Campanha (`.json`)** completo ou leve, geradores do Guia do Mestre e Caderno de Campanha.
- **❓ Tutorial Interativo:** Onboarding guiado em 5 etapas na primeira abertura (revisável a qualquer momento pelo botão `?`).

---

## Como instalar e rodar no Windows (App Desktop Electron)

### 1. Pré-requisito
Instale o **Node.js LTS** (versão 18 ou superior):
- Baixe em: https://nodejs.org
- Durante a instalação, mantenha as opções padrão marcadas (incluindo **Add to PATH**).

### 2. Extrair os arquivos
Extraia o arquivo `Mesa-RPG-Online-P2P-Completo.zip` em uma pasta de sua preferência (por exemplo: `C:\Jogos\Mesa-RPG-Online-P2P`).

### 3. Instalar as dependências
1. Abra a pasta extraída no Explorador de Arquivos.
2. Clique na barra de endereço da pasta, digite `powershell` e pressione **Enter**.
3. Execute:

```powershell
npm install
```

*(A primeira instalação baixa o Electron, `electron-builder` e `@3d-dice/dice-box` — pode levar 1 a 2 minutos.)*

### 4. Abrir o aplicativo em modo de desenvolvimento
```powershell
npm start
```

### 5. Gerar o executável portátil (`.exe`) para enviar aos jogadores
```powershell
npm run build:win
```

Ao terminar, o executável portátil será gerado em:
```text
dist\Mesa-RPG-Online-P2P-1.0.0-Portatil.exe
```

> **Dica:** Você pode encaminhar **apenas esse arquivo `.exe`** para seus jogadores no Windows — eles **não** precisarão instalar Node.js nem configurar nada, basta dar dois cliques no `.exe`!

### Atalhos úteis no App Desktop
- `F11` — Alternar tela cheia.
- `F12` ou `Ctrl + Shift + I` — Abrir/fechar console de depuração (DevTools).

> **Permissão de Microfone no Windows:** O app já solicita e libera automaticamente o microfone para o canal de voz WebRTC. Caso não capture áudio, verifique em **Configurações do Windows → Privacidade e segurança → Microfone** se o acesso a microfone para aplicativos da área de trabalho está ativado.

---

## Como baixar e instalar no Android (APK via GitHub Actions)

Este repositório possui um workflow automático em `.github/workflows/build-android-apk.yml` que compila o aplicativo Android via **Capacitor** na nuvem a cada `push` na branch `main` (ou execução manual).

1. Abra a aba **Actions** do repositório no GitHub.
2. Clique na execução mais recente do workflow **"Build Android APK (Capacitor)"** (ou clique em **Run workflow** para disparar manualmente).
3. Na seção **Artifacts**, baixe o pacote **`Mesa-RPG-P2P-Android-debug`**.
4. Extraia o arquivo `app-debug.apk`, transfira para o celular Android e instale (permitindo instalação de fontes desconhecidas se solicitado).
5. Ao abrir o app e entrar no Canal de Voz P2P, conceda a permissão de **Microfone** (`RECORD_AUDIO`).

> **Nota para celulares Android:** O layout adapta automaticamente para tela estreita (com barras de navegação inferiores no Modo RPG e no Modo Discord, botão grande **"🎙️ Segurar para Falar"** no Push-to-Talk e gestos de toque no Tabuleiro VTT). A transmissão de tela fica disponível para quem está no PC, mas jogadores no Android podem **assistir** às transmissões normalmente.

---

## Como rodar no Navegador (sem instalar Node.js)

### Opção A — Servidor local com Python (recomendado para microfone e Dados 3D)
Abra um terminal dentro da pasta `mesa-rpg-online` e execute:

```powershell
cd mesa-rpg-online
python -m http.server 8000
```

Depois abra **http://localhost:8000** no Chrome, Edge ou Firefox.

*(Alternativamente, use a extensão **Live Server** do VS Code no arquivo `mesa-rpg-online/index.html`.)*

### Opção B — Colocar online grátis com HTTPS (Netlify Drop)
1. Acesse https://app.netlify.com/drop
2. Arraste apenas a subpasta **`mesa-rpg-online`** para a área indicada.
3. Abra o link `https://...netlify.app` gerado e clique em **🔗 Convite** para enviar o link direto da sala (`?sala=ID`) aos jogadores.

---

## Como conectar Mestre e Jogadores
1. **Mestre (Host):** Abra o app, digite seu nome no campo superior direito e clique em **🔗 Convite** para copiar o **ID da Sala** (ou link de convite, na versão web).
2. **Jogadores:** Abram o app, digitem seu nome, colem o ID do Mestre no campo **"Cole o ID do Mestre..."** e cliquem em **Entrar**.
3. **Voz e Áudio:** Cada participante clica em **🎙️ Entrar** no bloco *Canal de Voz P2P* e pode clicar em **⚙️** para configurar **Voz Aberta / Push-to-Talk**, Microfone e Saída de Áudio.
4. **Trilha Sonora:** O Mestre clica em **⚙️ Fonte** no bloco *Trilha Sonora* para carregar um vídeo do YouTube ou um arquivo MP3/OGG/WAV (até 8 MB). Cada jogador ajusta seu próprio volume no slider individual.

### Comandos do Chat
- `/r 2d20+5`, `/r 4d6kh3` ou `/rolar 3d6` — Rolagem pública (com Dados 3D) para toda a mesa.
- `/gm 1d20+3` — Rolagem secreta enviada apenas para o Mestre.
- `/acao <descrição>` — Solicita uma ação no Modo Batalha (ou registra no chat).

---

## Estrutura de pastas do pacote
```text
Mesa-RPG-Online-P2P/
├── README.md                  # Este guia de instalação e uso
├── package.json               # Configuração do Electron (v1.0.0) e script build:win
├── .gitignore                 # Ignora node_modules/ e dist/
├── electron/
│   ├── main.js                # Janela dark-mode, protocolo local mesa:// sem cache, WASM e WebRTC
│   ├── preload.js             # Ponte segura (contextIsolation)
│   └── icon.ico               # Ícone multi-resolução para o .exe do Windows
├── scripts/
│   └── sync-compendium.mjs    # Script de coleta offline do Compêndio SRD
└── mesa-rpg-online/
    ├── index.html             # Interface principal
    ├── css/styles.css         # Tema dark-mode responsivo
    ├── assets/
    │   ├── cards/             # 11 artes dos Cartões de Magia (.png)
    │   └── dice-box/          # Modelos, texturas e ammo.wasm.wasm offline para Dados 3D
    ├── data/                  # Raças, Classes, Magias, Habilidades, Tabelas, Mapas, Condições e NPCs
    └── js/                    # 19 módulos (state, permissions, network, audio, voice-settings, dice3d,
                               # initiative, combat-bar, conditions, vtt, character-wizard, levelup,
                               # backup, sheet, npc-generator, monsters, compendium, tutorial, main)
```
