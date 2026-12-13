let ctx: AudioContext | undefined, master: GainNode;
export function volume(v: number) {
  if (!window.AudioContext) return;
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.connect(ctx.destination);
    const b = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const a = b.getChannelData(0);
    for (let i = 1; i < a.length; i++)
      a[i] = a[i - 1] * 0.99 + (Math.random() - 0.5) * 0.014;
    const wind = ctx.createBufferSource();
    wind.buffer = b;
    wind.loop = true;
    wind.connect(master);
    wind.start();
  }
  master.gain.value = v;
  void ctx.resume();
}
export function tone(f: number, d = 0.18, delay = 0) {
  if (!ctx) return;
  const o = ctx.createOscillator(),
    g = ctx.createGain(),
    t = ctx.currentTime + delay;
  o.frequency.value = f;
  o.connect(g);
  g.connect(master);
  g.gain.setValueAtTime(0.26, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + d);
  o.start(t);
  o.stop(t + d);
}
