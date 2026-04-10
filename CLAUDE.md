# Asteroids – Projekt

## Überblick
Browser-basierter Klon des Atari Arcade-Klassikers Asteroids (1979).  
Reines Vanilla JS / HTML5 Canvas – keine externen Abhängigkeiten.

## Dateien
- `index.html` – Markup, HUD, Overlay, Canvas
- `game.js` – gesamte Spiellogik (807 Zeilen)

## Architektur
Alle Spielelemente sind einfache Objekte (kein Class-System), verwaltet in globalen Arrays:
- `ship` – das Spielerschiff
- `bullets[]` – aktive Schüsse (Spieler & UFO)
- `asteroids[]` – alle aktiven Asteroiden
- `particles[]` – Explosions-Partikel
- `ufo` – aktueller UFO (null wenn keiner aktiv)

Der Game-Loop läuft via `requestAnimationFrame` und folgt dem Muster **update → draw** pro Frame.

## Steuerung
| Taste | Aktion |
|-------|--------|
| `←` `→` | Drehen |
| `↑` | Schub |
| `Leertaste` | Schießen |
| `H` | Hyperspace |
| `P` | Pause |
| `Enter` | Start / nächstes Level |

## Sound
Alle Sounds werden synthetisiert via **Web Audio API** – keine Audio-Dateien nötig.  
Funktionen: `playSound(type)` und `noise()` in `game.js`.

## Highscore
Wird im `localStorage` unter dem Key `asteroidsHigh` gespeichert.

## Spielstart
```
open index.html
```
Oder einen lokalen HTTP-Server starten:
```
npx serve .
```
