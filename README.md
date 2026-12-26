# militarmodels

Visor 3D interactivo del **F-22A Raptor**, el **F-35A Lightning II** y el **Su-57 Felon** a escala real, en un hangar o en un estudio vacío. Está pensado para iPad, y toda la escena se genera por código, sin imágenes ni modelos externos.

**Web:** https://alvarodesigns34.github.io/militarmodels/

## Instalar en el iPad

1. Abre la web en Safari.
2. Toca **Compartir** y luego **Añadir a pantalla de inicio**.
3. Abre la app desde el icono. Después de la primera carga completa funciona también sin conexión.

## Publicación

Cada cambio en `main` compila y publica la web con `.github/workflows/pages.yml`. Requiere **Settings → Pages → Source: GitHub Actions**.

## Desarrollo

```bash
npm install
npm run preview   # http://localhost:8000
```

| Ruta | Contenido |
| --- | --- |
| `src/f22.js`, `f35.js`, `su57.js` | Geometría de cada avión |
| `src/common.js`, `cockpit.js`, `weapons.js` | Tren, bodegas, cabinas y armamento |
| `src/jet.js`, `skin.js`, `geo.js`, `textures.js` | Materiales, pintura y mallas |
| `src/engine.js` | Motores: llama, calor y sonido |
| `src/env.js`, `gse.js` | Hangar, estudio y equipos de tierra |
| `src/post.js`, `ui.js`, `index.html` | Imagen final e interfaz |
| `public/` | Manifiesto, iconos y service worker |

La forma del Su-57 parte de planos del prototipo T-50, y algunos detalles de cabinas y misiles son aproximados.

Usa [Three.js](https://threejs.org) (licencia MIT).
