# Auditoría y transformación (diciembre de 2026)

Estados usados: **Implementado** (está en el código), **Probado** (lo comprueba una prueba automática), **Visto** (revisado en capturas del motor real en Chromium), **Dispositivo** (comprobado en un iPad físico) y **Pendiente**. Nada de este documento está en estado *Dispositivo*: el trabajo se hizo sin acceso a un iPad.

## 1. Hallazgos iniciales

| Sev. | Hallazgo | Consecuencia | Arreglo | Estado |
| --- | --- | --- | --- | --- |
| Alta | La resolución dinámica redimensionaba el lienzo | Parpadeos y riesgo de fugas de memoria en Safari, documentadas en foros de Apple | El lienzo es siempre nativo; solo se escalan los búferes internos | Implementado, visto |
| Alta | Bajaba la resolución aunque la GPU no fuera el límite (bajo consumo, 30 Hz) | Imagen borrosa sin ganar fluidez | `governor.js` mide si la bajada ayuda y, si no, la deshace 30 s | Probado |
| Alta | 24 luminarias y 5 luces de área por píxel en el suelo del hangar | Coste muy alto por píxel a resolución Retina | Mapa de luz horneado, que se recalcula al cambiar las lámparas | Implementado, visto |
| Alta | Unos 150 MB de texturas duplicadas en memoria de JavaScript | Riesgo de que iPadOS recargue la página | Se liberan tras subirlas a la GPU | Implementado |
| Alta | Aplicación sin minificar y Three.js descargado aparte | Arranque lento | Un único paquete de 905 kB con la parte usada de Three.js 0.186 | Probado |
| Media | `preserveDrawingBuffer` activo sin necesidad | Copia extra por fotograma | Eliminado | Implementado |
| Media | Abrir la cúpula recompilaba un sombreador | Tirón visible | Segunda malla para la cara interior del cristal | Implementado, visto |
| Media | Los sombreadores se compilaban en el primer dibujo | Bloqueo al arrancar | `compileAsync` antes del primer fotograma | Implementado |
| Media | Utillaje del hangar sin sombra de contacto | Objetos flotando | Mapa de contacto estático | Visto |
| Media | Vista «Perfil» tapada por equipos de tierra | Avión oculto | Los equipos cercanos solo salen en la comparativa | Visto |
| Media | «Los tres» no cabían en vertical | Dos aviones cortados | Se abre el campo cuando las paredes limitan la distancia | Visto |
| Media | No se guardaban las preferencias | Había que reconfigurar en cada uso | `localStorage` con lista de valores admitidos | Probado |
| Media | Dos dedos sobre un panel ampliaban la página | Interfaz descolocada en iPad | Gestos de Safari anulados | Implementado |
| Media | Sin pantalla de arranque para iPad Air 11" / iPad (820 × 1180) | Destello al abrir | Añadida en ambas orientaciones | Probado |
| Media | Sin pruebas ni control en CI | Regresiones invisibles | `test/` y dos flujos de GitHub Actions | Probado (el flujo de pruebas ya pasa en GitHub) |
| Baja | Líneas de miles de caracteres, GLSL repetido, importación circular | Mantenimiento difícil | Prettier, `pass.js` y módulos por responsabilidad | Implementado |

## 2. Arquitectura

`main.js` queda como coordinador. Salen de él `config.js` (ajustes de luz, calidad y preferencias), `cameras.js`, `governor.js`, `pass.js` (GLSL común), `studio.js`, `apron.js`, `sound.js`, `film.js` y `score.js`. Los tres escenarios comparten interfaz (`capture`, `setNight`, `resize`, `prerender`).

Se decidió **no** cambiar a WebGPU/TSL (obligaría a reescribir todos los sombreadores sin poder validarlos en el dispositivo), **no** usar HDRI ni fotos (el proyecto genera todo por código) y **no** añadir SSAO (ya hay oclusión por vértice calculada en la GPU y sombra de contacto).

## 3. Mejoras visuales

- **Pista nueva**, del ocaso a la noche: cielo procedural, sol, estrellas, hangares, torre, balizas, charcos y sombras. Vista.
- **Hangar** con paredes claras, epoxi reflectante y modo nocturno con luminarias independientes. Visto.
- **Estudio oscuro** con tiras de luz que dibujan la silueta. Visto.
- **F-22**: cúpula dorada, tomas con profundidad, retoques del recubrimiento y penacho más corto y rosado. Visto.
- **Profundidad de campo** en primeros planos, por acumulación con la cámara en reposo. Vista.
- **Sonido**: ambiente por escenario, hidráulica, graves y reverberación. Niveles medidos; **nadie lo ha escuchado todavía**.
- **Cortos** reproducibles en la aplicación, desde el botón de información.

## 4. iPad de 11 pulgadas

Medido en Chromium con renderizado por software. Estas cifras describen la carga de trabajo, no los fotogramas por segundo del iPad.

| Vista | Antes | Después |
| --- | --- | --- |
| Hangar, F-22: triángulos por fotograma | 2,80 M | 2,2 M |
| Hangar, los tres: triángulos por fotograma | 5,10 M | 4,58 M |

La interfaz se comprueba automáticamente en 1194 × 834, 834 × 1194, 1180 × 820 y 820 × 1180: ningún panel se sale ni pisa a otro, y los botones de los paneles permanentes miden al menos 44 puntos.

## 5. Pruebas

| Orden | Qué cubre | Resultado |
| --- | --- | --- |
| `npm test` | 15 pruebas: lógica, preferencias, regulador, guion de los cortos, sitio compilado y service worker | 15 de 15 |
| `node test/smoke.mjs escenas` | 24 combinaciones de escenario, luz y avión: sin errores, negro ni quemado | Correcto |
| `node test/smoke.mjs interfaz` | 8 composiciones de iPad y 14 mandos | Correcto |
| `node test/smoke.mjs cortos` | Los 21 planos se dibujan | Correcto |
| `node test/smoke.mjs vivo` | Un corto en tiempo real, con sonido, y regreso al visor con las preferencias intactas | Correcto |
| `node test/smoke.mjs conexion` | Arranque completo sin red | Correcto |

## 6. Pendiente de verificar

- Fluidez, temperatura, memoria y consumo en un iPad físico.
- Tacto, instalación, pantallas de arranque y audio en Safari real: las pruebas usan Chromium.
- Escucha de la mezcla y de la música.
- La publicación con `pages.yml` modificado: solo se ejecuta en `main`.
- Los vídeos se han revisado por fotogramas y con medidas de duración, formato y sonoridad, no reproduciéndolos de principio a fin.
- La forma del Su-57 parte de planos del prototipo T-50; hay detalles de cabinas y misiles aproximados.

## 7. Segunda ronda: base aérea y rendimiento

### Entorno de la pista

`src/base.js` genera la base por código: refugios de lona sobre cerchas, hangares, torre, marquesina, refugios blindados, oficinas, radar, depósitos, aviones aparcados, vehículos, valla y arboleda. `src/gse.js` añade los equipos de línea de vuelo y `src/apron.js` el pavimento (losas, fisuras, argollas, marcas, rodadura, hierba), las nubes, las sombras largas y la luz nocturna de cada luminaria. Los tres aviones no cambian de forma ni de materiales.

### Medidas

Misma máquina, Chromium con renderizado por software, 1194 × 834, mediana de 8 fotogramas con la cámara en movimiento. Sirven para comparar versiones; **no** son los fotogramas por segundo del iPad.

| Vista | Fotograma antes | Después | Diferencia | Triángulos antes | Después | Llamadas antes | Después |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Hangar, los tres | 1607 ms | 1411 ms | −12 % | 3,20 M | 2,48 M | 290 | 380 |
| Hangar, F-22 | 1071 ms | 954 ms | −11 % | 1,73 M | 1,04 M | 116 | 158 |
| Estudio, F-35 | 910 ms | 841 ms | −8 % | 0,62 M | 0,49 M | 75 | 89 |
| Pista al ocaso, los tres | 1399 ms | 1359 ms | −3 % | 2,12 M | 1,90 M | 271 | 350 |
| Pista de noche, Su-57 | 910 ms | 1015 ms | **+11 %** | 0,79 M | 0,86 M | 119 | 168 |

| Recurso | Antes | Después |
| --- | --- | --- |
| Geometría en la GPU | 123,8 MB | 111,9 MB |
| Geometría retenida en JavaScript | 123,8 MB | 31,6 MB |
| Memoria de JavaScript | 239 MB | 199 MB |
| Primera apertura | 51,2 s | 52,6 s |
| Aperturas siguientes | 42,4 s | 15,7 s |

### Cómo

- Mallas troceadas para descartar lo que queda fuera de cámara, y atributos compactados.
- Contenido de las bodegas sin dibujar mientras están cerradas.
- Reflejo limitado a las filas que el suelo puede mostrar; orden de dibujo de delante atrás.
- Matrices y mecánica sin recalcular cuando nada se mueve.
- Oclusión ambiental guardada en IndexedDB: solo se calcula la primera vez.
- Mapa de sombras sin color de 32 bits (48 MB menos a 4096 px, por cálculo).

Hangar y estudio se compararon píxel a píxel con la versión anterior: diferencia media de 0,015 sobre 255 como máximo, y ≤ 0,022 % de píxeles con más de 8 niveles.

### Límites

- La pista de noche cuesta más que antes: es el precio de la base nueva y no se ha compensado del todo.
- Hay más llamadas de dibujo, consecuencia del troceado.
- La pista suma texturas propias (láminas del pavimento y sombra fija de los edificios).
- Nada de esto se ha medido en un iPad físico.

Las fuentes están en [REFERENCIAS.md](REFERENCIAS.md) y los vídeos en [`../videos`](../videos/README.md).
