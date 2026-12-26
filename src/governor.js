/**
 * Resolución dinámica: decide la escala de render a partir de la duración de los fotogramas en movimiento.
 * Si bajar la resolución no acelera nada, el límite no está en la GPU (modo de bajo consumo, pantalla a 30 Hz): deshace el cambio y espera.
 */
export class Governor {
  constructor({ min = 0.6, slow = 19.5, fast = 17.4 } = {}) {
    Object.assign(this, { min, slow, fast });
    this.reset();
  }
  reset() {
    this.scale = 1;
    this.ft = 16;
    this.t = this.good = this.hold = 0;
    this.trial = null;
  }
  /** Añade un fotograma de `ms`. Devuelve la escala nueva si debe cambiar, o null. */
  push(ms) {
    this.ft += (ms - this.ft) * 0.04;
    this.t += ms / 1000;
    this.hold = Math.max(0, this.hold - ms / 1000);
    if (this.t < 1.6) return null;
    this.t = 0;
    if (this.trial) {
      const { ft, scale } = this.trial;
      this.trial = null;
      if (this.ft > ft * 0.96) {
        this.hold = 30;
        return this.set(scale);
      }
    }
    if (this.ft > this.slow) {
      this.good = 0;
      if (this.hold > 0 || this.scale <= this.min) return null;
      this.trial = { ft: this.ft, scale: this.scale };
      return this.set(Math.max(this.min, this.scale * 0.86));
    }
    if (this.ft < this.fast && this.scale < 1 && ++this.good > 8) {
      this.good = 0;
      return this.set(Math.min(1, this.scale * 1.08));
    }
    return null;
  }
  /** La cámara se ha parado: la cuenta empieza de nuevo con el siguiente movimiento. */
  pause() {
    this.t = 0;
  }
  set(s) {
    if (s === this.scale) return null;
    return (this.scale = s);
  }
}
