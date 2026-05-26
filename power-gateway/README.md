# Minecraft Power Gateway

Dieses kleine Programm laeuft auf dem Raspberry Pi. Der Pi nimmt die Minecraft-Verbindung auf Port `25565` an, sendet Wake-on-LAN an den Server-PC und leitet die Verbindung weiter, sobald der echte Minecraft-Port erreichbar ist.

## Vorbereitung

1. Im BIOS/UEFI und in Windows/Linux Wake-on-LAN fuer die Netzwerkkarte des Server-PCs aktivieren.
2. Dem Server-PC im Router eine feste IP geben.
3. Portfreigaben im Router auf den Raspberry Pi zeigen lassen, nicht auf den Server-PC.
4. `config.example.json` zu `config.json` kopieren und `targetHost`, `targetPort`, `wakeMac`, `panelBaseUrl` und `panelPassword` anpassen.

Die Panel-Felder sorgen dafuer, dass der Gateway nicht nur den PC weckt, sondern danach auch den Minecraft-Server im MC Panel startet:

```json
{
  "panelBaseUrl": "http://192.168.178.50:3210",
  "panelPassword": "DEIN_PANEL_PASSWORT",
  "panelServerId": ""
}
```

`panelServerId` darf leer bleiben. Dann startet der Gateway den Server, der im Panel unter Einstellungen als Wake-Server ausgewählt ist.

## Start

```bash
node gateway.js config.json
```

Auf Linux darf Port `25565` je nach Setup root-Rechte brauchen:

```bash
sudo node gateway.js config.json
```

## systemd-Service

Beispiel fuer `/etc/systemd/system/mc-power-gateway.service`:

```ini
[Unit]
Description=Minecraft Power Gateway
After=network-online.target
Wants=network-online.target

[Service]
WorkingDirectory=/home/pi/mc-panel/power-gateway
ExecStart=/usr/bin/node /home/pi/mc-panel/power-gateway/gateway.js /home/pi/mc-panel/power-gateway/config.json
Restart=always
RestartSec=5
User=pi

[Install]
WantedBy=multi-user.target
```

Danach:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now mc-power-gateway
```

Hinweis: Der erste Verbindungsversuch kann abbrechen, wenn der PC lange zum Booten braucht. Der Gateway sendet trotzdem das Wake-on-LAN-Paket; beim zweiten Versuch sollte der Server erreichbar sein.
