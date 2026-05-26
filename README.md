# MC Panel

Webpanel zum Verwalten und Steuern von Minecraft-Servern. Das Panel bietet eine Browser-Oberflaeche, eine optionale Electron-Desktop-App und ein separates Raspberry-Pi-Gateway fuer Wake-on-LAN.

## Funktionen

- Minecraft-Server starten, stoppen und neu starten
- Live-Logs und Serverstatus im Webpanel
- Konsolenbefehle direkt aus dem Browser senden
- Mehrere Server verwalten
- Serverdateien anzeigen, bearbeiten, hochladen und loeschen
- Server-JARs oder Modpacks hochladen
- Paper/Modrinth-Versionen ueber das Panel herunterladen
- Admin-Login und eingeschraenkter Gastzugriff
- Stromsparmodus mit automatischem Stop bei leerem Server
- Optionales Raspberry-Pi-Gateway fuer Wake-on-LAN und Verbindungsweiterleitung
- Electron-Desktop-App fuer Windows-Builds

## Voraussetzungen

- Node.js 18 oder neuer
- npm
- Java fuer den Minecraft-Server
- Optional: Raspberry Pi oder anderer Linux-Host fuer das Power-Gateway

## Installation

```bash
git clone https://github.com/MrBrick49/mc-panel.git
cd mc-panel
npm install
```

Kopiere danach die Beispielkonfiguration:

```bash
cp .env.example .env
```

Unter Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Passe mindestens `PANEL_PASSWORD` in `.env` an:

```env
PORT=3000
PANEL_PASSWORD=change-me
MC_SERVER_DIR=./minecraft-server
MC_SERVER_JAR=server.jar
MC_MEMORY=2G
```

## Start

Webpanel starten:

```bash
npm start
```

Danach im Browser oeffnen:

```text
http://localhost:3000
```

Desktop-App starten:

```bash
npm run desktop
```

Windows-App bauen:

```bash
npm run dist
```

## Power-Gateway

Das Power-Gateway liegt in `power-gateway/` und ist fuer Setups gedacht, bei denen ein Raspberry Pi dauerhaft erreichbar bleibt. Der Pi nimmt Minecraft-Verbindungen an, weckt den Server-PC per Wake-on-LAN und leitet danach auf den echten Minecraft-Server weiter.

Konfiguration anlegen:

```bash
cp power-gateway/config.example.json power-gateway/config.json
```

Wichtige Werte:

```json
{
  "targetHost": "192.168.178.50",
  "targetPort": 25565,
  "wakeMac": "AA:BB:CC:DD:EE:FF",
  "panelBaseUrl": "http://192.168.178.50:3000",
  "panelPassword": "DEIN_PANEL_PASSWORT",
  "panelServerId": ""
}
```

Gateway starten:

```bash
npm run gateway
```

Mehr Details stehen in [POWER-SAVING.md](POWER-SAVING.md) und [power-gateway/README.md](power-gateway/README.md).

## Projektstruktur

```text
assets/          Icons und App-Assets
desktop/         Electron-App
power-gateway/   Wake-on-LAN-Gateway
public/          Weboberflaeche
server.js        Express/Socket.IO Backend
versions/        Lokale Server-JARs und Modpacks
data/            Lokale Serverdaten
```

## Git-Hinweise

Lokale Konfigurationen, Serverwelten, Logs, heruntergeladene Server-JARs und `node_modules` werden nicht ins Repository geladen. Diese Dateien bleiben lokal:

- `.env`
- `data/`
- `minecraft-server/`
- `node_modules/`
- `dist/`
- `scratch/`
- `*.jar`

Fuer neue Installationen dient `.env.example` als Vorlage.
