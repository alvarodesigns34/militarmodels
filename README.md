# militarmodels

Visor 3D interactivo del **F-22A Raptor**, el **F-35A Lightning II** y el **Su-57 Felon** a escala real, en un hangar, un estudio o una pista al ocaso, de día y de noche. Está pensado para iPad, y toda la escena se genera por código, sin imágenes ni modelos externos.

**Web:** https://alvarodesigns34.github.io/militarmodels/

## Instalar en el iPad

1. Abre la web en Safari.
2. Toca **Compartir** y luego **Añadir a pantalla de inicio**.
3. Abre la app desde el icono. Después de la primera carga completa funciona también sin conexión.

## Publicación

Cada cambio en `main` compila y publica la web con `.github/workflows/pages.yml`, si las pruebas pasan. Requiere **Settings → Pages → Source: GitHub Actions**.

## Cortos

Tres piezas de 34 a 38 segundos, dirigidas y musicadas por código. Se ven en la app desde el botón de información, o como vídeo en [`videos/`](videos/README.md).

## Desarrollo

```bash
npm install
npm run preview      # http://localhost:8000
npm test             # lógica y sitio compilado
npm run test:visual  # navegador real (necesita Playwright)
```

| Ruta | Contenido |
| --- | --- |
| `src/f22.js`, `f35.js`, `su57.js` | Geometría de cada avión |
| `src/common.js`, `cockpit.js`, `weapons.js` | Tren, bodegas, cabinas y armamento |
| `src/jet.js`, `skin.js`, `geo.js`, `textures.js` | Materiales, pintura y mallas |
| `src/engine.js`, `sound.js` | Motores: llama y calor; mezcla de sonido |
| `src/env.js`, `studio.js`, `apron.js`, `base.js`, `gse.js` | Hangar, estudio, pista, base aérea y equipos de tierra |
| `src/config.js`, `cameras.js`, `governor.js`, `cache.js` | Ajustes, encuadres, resolución dinámica y cálculos guardados |
| `src/film.js`, `score.js` | Guion y música de los cortos |
| `src/pass.js`, `post.js`, `ui.js`, `index.html` | Imagen final e interfaz |
| `tools/`, `test/` | Capturas, exportación de vídeo y pruebas |
| `public/` | Manifiesto, iconos y service worker |

La auditoría y las fuentes están en [`docs/`](docs/AUDITORIA.md).

La forma del Su-57 parte de planos del prototipo T-50, y algunos detalles de cabinas y misiles son aproximados.

Usa [Three.js](https://threejs.org) (licencia MIT).
