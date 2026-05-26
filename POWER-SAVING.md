# Stromsparmodus

Der Stromsparmodus besteht aus zwei Teilen:

1. Das Panel auf dem Server-PC stoppt Minecraft automatisch, wenn 30 Minuten lang niemand online ist.
2. Der Raspberry Pi laeuft weiter als Minecraft-Gateway und weckt den Server-PC per Wake-on-LAN, wenn jemand verbindet.

## Idle-Stop im Panel

Die Idle-Automatik ist fuer normale Minecraft-Server standardmaessig aktiv. Nach jedem Serverstart gibt es 30 Minuten Schonfrist. Danach fragt das Panel einmal pro Minute mit `list` die Spielerzahl ab. Wenn weiterhin `0` Spieler online sind, sendet es automatisch `stop`.

Pro Server wird die Einstellung in `data/servers.json` gespeichert:

```json
"power": {
  "idleShutdownEnabled": true,
  "idleShutdownMinutes": 30,
  "shutdownHostWhenAllServersStopped": false
}
```

Wenn der komplette Server-PC nach dem automatischen Stop herunterfahren soll, setze `shutdownHostWhenAllServersStopped` auf `true` und starte das Panel mit einer passenden Umgebungsvariable:

Windows:

```powershell
$env:MC_PANEL_HOST_SHUTDOWN_COMMAND = "shutdown /s /t 60"
npm start
```

Linux:

```bash
MC_PANEL_HOST_SHUTDOWN_COMMAND="systemctl poweroff" npm start
```

## Raspberry Pi Gateway

Der Gateway liegt unter `power-gateway/`. Kopiere `power-gateway/config.example.json` nach `power-gateway/config.json` und passe mindestens diese Werte an:

```json
{
  "targetHost": "192.168.178.50",
  "targetPort": 25565,
  "wakeMac": "AA:BB:CC:DD:EE:FF",
  "panelBaseUrl": "http://192.168.178.50:3210",
  "panelPassword": "DEIN_PANEL_PASSWORT",
  "panelServerId": ""
}
```

Mit `panelBaseUrl` und `panelPassword` kann der Raspberry Pi nach dem Wake-on-LAN auch den Minecraft-Server im Panel starten. `panelServerId` kann leer bleiben. Dann wird der Server gestartet, der im Panel unter Einstellungen als Wake-Server ausgewählt ist.

Start lokal:

```bash
npm run gateway
```

Auf dem Raspberry Pi sollte der Gateway als systemd-Service laufen. Eine Vorlage steht in `power-gateway/README.md`.

## Netzwerk

Die Router-Portfreigabe fuer Minecraft muss auf den Raspberry Pi zeigen. Der Gateway leitet danach intern auf den Server-PC weiter. Der Server-PC braucht eine feste IP und Wake-on-LAN muss im BIOS/UEFI sowie im Betriebssystem aktiviert sein.
