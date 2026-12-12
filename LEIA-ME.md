# VirtualLocutor Player — APK do quiosque (versão enxuta / SDK 51)

App Android que abre o player da loja, faz o **login da loja**, toca a playlist
**sem botões** pra ninguém mexer. Controle de play/pause só no painel admin.

Esta versão **mantém a tela ligada** pra garantir que o áudio nunca pare
(inclusive de madrugada). É a versão que compila sem problemas. Depois a gente
adiciona o modo "tela apagada".

## Gerar o APK (nuvem do Expo)

```bash
npm install
eas build -p android --profile preview
```

`git init?` → **yes**. Reusa o projeto `appthelog/vlkiosk` e o keystore já criado.
No fim, ele dá o link do `.apk`.

## Nos celulares (Xiaomi/Samsung)

- Desativar otimização de bateria do app.
- Xiaomi (MIUI): ligar **Autostart** e "travar" o app nas recentes.
- Como a tela fica ligada, vale deixar o brilho baixo pra economizar.

## Config

No topo do `App.js`:
- `KIOSK_URL` — endereço do player (já configurado).
