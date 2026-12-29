# Starship Jam — Paquete listo para YouTube Playables

Juego de puzzle espacial de **50 niveles progresivos** diseñado y empaquetado para **YouTube Playables**, con peso ultraligero (~47 KB comprimido en `.zip`), 8 idiomas (`en`, `es`, `pt`, `fr`, `de`, `it`, `ja`, `ko`), cero dependencias externas y cumplimiento estricto de CSP.

- **Demo pública (GitHub Pages):** https://nuigamesstudio-tech.github.io/Starship-jam/

## Paquete listo para subir

- Archivo: `starship-jam-youtube-playables.zip`
- Estructura raíz verificada:
  - `index.html` (en la raíz exacta del ZIP, con `<script src="https://www.youtube.com/game_api/v1"></script>` antes de cualquier código del juego)
  - `css/styles.css`
  - `js/yt-sdk.js`
  - `js/audio.js`
  - `js/levels.js`
  - `js/skins.js`
  - `js/game.js`

## Verificación de requisitos de YouTube Playables

- **Peso inicial**: ~134 KB sin comprimir (~32 KB en ZIP) — muy por debajo del límite de 15 MiB / 30 MiB.
- **CSP y Red**: cero llamadas externas no autorizadas, cero CDNs, cero `eval()`, cero scripts o estilos inline.
- **Ciclo de vida del SDK (`ytgame`)**:
  - `ytgame.game.firstFrameReady()` al renderizar el primer frame.
  - `ytgame.game.gameReady()` tras cargar los datos guardados y quedar interactivo.
  - `ytgame.system.isAudioEnabled()`, `onAudioEnabledChange`, `onPause`, `onResume`.
  - `ytgame.game.loadData()` (antes de cualquier `saveData()`) y `ytgame.engagement.sendScore()`.
- **Monetización oficial (`ytgame.ads`)**:
  - **Intersticiales**: `ytgame.ads.requestInterstitialAd()` en transiciones naturales entre niveles (a partir del nivel 3 y con cooldown de 45 s).
  - **Vídeos recompensados**: `ytgame.ads.requestRewardedAd(rewardId)` con IDs limpios sin datos personales:
    - `unlock-dock-slot` (+1 bahía de embarque)
    - `booster-shuffle` (Mezclar hangar)
    - `booster-rescue` (Rescatar nave bloqueada)
    - `revive-extra-time` (+30 s en niveles contrarreloj 10, 20, 30, 40 y 50)
    - `double-score-reward` (×2 puntos al completar nivel)

## Cómo validarlo y publicarlo en YouTube Playables

1. Abre el **YouTube Playables Test Suite** (`https://developers.google.com/youtube/gaming/playables/test_suite`) o el **Playables Developer Portal**.
2. Sube directamente `starship-jam-youtube-playables.zip`.
3. Comprueba en el Test Suite los checks automáticos de `firstFrameReady`, `gameReady`, audio mute/unmute, pause/resume, cloud save, interstitial y rewarded ads.
