# Cortos

| Archivo | Duración | Concepto | Cámara y luz | Montaje y sonido |
| --- | --- | --- | --- | --- |
| `1-metro-a-metro.mp4` | 36,4 s | La nave despierta y se recorre el F-22 a un palmo de la chapa | Hangar de noche; las luminarias se encienden por hileras; poca profundidad de campo | Corte seco; relés, hidráulica y bordón grave |
| `2-linea-de-luz.mp4` | 33,9 s | Una sola idea: luz que gira y dibuja tres siluetas | Estudio negro, tiras de luz en rotación | Cortes a compás, ritmo electrónico |
| `3-ocaso.mp4` | 38,2 s | Del último sol a la noche, con los motores en marcha | Pista mojada, contraluz, poscombustión | Fundidos encadenados; viento, turbinas y armonía abierta |

1920 × 804 (2,39:1), 24 fps, H.264 y AAC a 48 kHz. Imagen y música se generan por código (`src/film.js` y `src/score.js`), sin material de terceros.

## Volver a exportarlos

Hacen falta `ffmpeg` y Playwright con Chromium.

```bash
npm run film                                # los tres
npm run build && node tools/render-video.mjs ocaso --jobs 2
node tools/render-video.mjs --w 480 --h 202 --subs 1 --fps 4 --tmp .previa --out .previa   # vista previa rápida
```

Cada plano se guarda en `.render/`; si se interrumpe, la misma orden continúa donde estaba. Tras cambiar el guion hay que borrar de `.render/` los planos afectados. Con una GPU de verdad, `GL=gpu` debería acelerar mucho la exportación (sin probar).
