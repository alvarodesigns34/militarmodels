# Estudio de vídeo

Genera los dos edits verticales (1080×1920, 60 fps). Va aparte: nada de esta carpeta entra en la aplicación ni añade vuelo al visor.

1. `node video/build.mjs`: empaqueta el visor más la mesa de rodaje en `.video/web`.
2. `node video/render.mjs --out .video/hd --subs 5 --jobs 3 --hash test-rapido`: rueda los planos de `shots.js` (reanudable; para tomas de prueba, `--size 360x640 --subs 2`).
3. `python video/audio.py phantom|raws <canción> <salida.wav> [--fx]`: canción, gestos de DJ y efectos sintetizados.
4. `python video/comp.py phantom|raws .video/hd <salida.mp4> --audio <mezcla.wav>`: montaje, tipografía, aura y grano.

Los cortes en negras de cada canción están en `beats.js`. Las canciones no se guardan en el repositorio. Python necesita numpy, scipy, opencv, pillow, soundfile y pedalboard.
Tipografías en `fonts/` (Anton y UnifrakturCook), ambas con licencia SIL OFL.
