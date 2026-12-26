// Punto de entrada del estudio de vídeo: la aplicación de siempre más la mesa de rodaje.
import '../src/main.js';
import { Rig, SHOTS } from './rig.js';
window.__rig = () => (window.__r ||= new Rig(window.__sim));
window.__shots = SHOTS;
