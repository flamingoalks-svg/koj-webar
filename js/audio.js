// Аудиомодуль: синхронное воспроизведение пяти дорожек через Web Audio API.
// Каждая дорожка: AudioBufferSourceNode -> GainNode -> общий AnalyserNode -> выход.

export const TRACKS = ['guitar', 'bass', 'vocal', 'keys', 'drums'];

export class AudioEngine {
  constructor(basePath = 'audio/') {
    this.basePath = basePath;
    this.ctx = null;
    this.buffers = {};
    this.sources = {};
    this.gains = {};
    this.muted = {};
    this.analyser = null;
    this.levelData = null;
    this.started = false;
    this.playing = false;
    TRACKS.forEach((t) => (this.muted[t] = false));
  }

  // Создание контекста допускается только после действия пользователя (политика автозапуска)
  async init() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    // Частота 32 кГц совпадает с частотой файлов и уменьшает объём памяти
    // под декодированные дорожки (5 × 3 мин) примерно в полтора раза
    try { this.ctx = new Ctx({ sampleRate: 32000 }); } catch { this.ctx = new Ctx(); }
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.levelData = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.connect(this.ctx.destination);

    await Promise.all(
      TRACKS.map(async (name) => {
        const resp = await fetch(`${this.basePath}${name}.mp3`);
        if (!resp.ok) throw new Error(`Не удалось загрузить ${name}.mp3`);
        const data = await resp.arrayBuffer();
        this.buffers[name] = await decode(this.ctx, data);
        const gain = this.ctx.createGain();
        gain.connect(this.analyser);
        this.gains[name] = gain;
      })
    );
  }

  // Все источники запускаются с одним и тем же моментом времени контекста,
  // поэтому дорожки не расходятся между собой
  start() {
    const when = this.ctx.currentTime + 0.1;
    // граница цикла — длительность самой короткой дорожки
    const loopEnd = Math.min(...TRACKS.map((n) => this.buffers[n].duration));
    TRACKS.forEach((name) => {
      const src = this.ctx.createBufferSource();
      src.buffer = this.buffers[name];
      src.loop = true;
      src.loopStart = 0;
      src.loopEnd = loopEnd;
      src.connect(this.gains[name]);
      src.start(when);
      this.sources[name] = src;
      this.gains[name].gain.value = this.muted[name] ? 0 : 1;
    });
    this.startTime = when;
    this.loopEnd = loopEnd;
    this.started = true;
    this.playing = true;
  }

  // Пауза останавливает часы всего контекста, синхронность сохраняется
  async togglePlay() {
    if (!this.started) {
      if (this.ctx.state === 'suspended') await this.ctx.resume();
      this.start();
      return true;
    }
    if (this.playing) {
      await this.ctx.suspend();
      this.playing = false;
    } else {
      await this.ctx.resume();
      this.playing = true;
    }
    return this.playing;
  }

  // Включение/выключение партии: плавное изменение громкости за 50 мс без щелчков
  toggleTrack(name) {
    this.muted[name] = !this.muted[name];
    const g = this.gains[name].gain;
    const now = this.ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(this.muted[name] ? 0 : 1, now + 0.05);
    return !this.muted[name];
  }

  // Текущая позиция в композиции, с. Часы контекста стоят на паузе, поэтому позиция тоже
  getPosition() {
    if (!this.started) return -1;
    const t = this.ctx.currentTime - this.startTime;
    return t < 0 ? -1 : t % this.loopEnd;
  }

  // Средняя громкость общего сигнала в диапазоне 0..1 (для светового оформления)
  getLevel() {
    if (!this.analyser || !this.playing) return 0;
    this.analyser.getByteFrequencyData(this.levelData);
    let sum = 0;
    for (let i = 0; i < this.levelData.length; i++) sum += this.levelData[i];
    // коэффициент 2,5 подобран так, чтобы в громких частях песни уровень доходил до 1
    return Math.min(1, (2.5 * sum) / (this.levelData.length * 255));
  }
}

// Safari старых версий поддерживает только вариант decodeAudioData с колбэками
function decode(ctx, data) {
  return new Promise((resolve, reject) => {
    const p = ctx.decodeAudioData(data, resolve, reject);
    if (p && p.then) p.then(resolve, reject);
  });
}
