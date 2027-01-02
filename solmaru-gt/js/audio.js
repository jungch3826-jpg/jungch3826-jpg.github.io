window.SM=window.SM||{};
(function () {
  'use strict';

  function clamp(x, lo = 0, hi = 1, fallback = 0) {
    return Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : fallback;
  }

  function target(param, value, time, tau = .035) {
    param.setTargetAtTime(value, time, tau);
  }

  function gain(out, level = 0) {
    const g = out.context.createGain();
    g.gain.value = level;
    g.connect(out);
    return g;
  }

  function filter(out, type, hz, q) {
    const f = out.context.createBiquadFilter();
    f.type = type;
    f.frequency.value = hz;
    f.Q.value = q;
    f.connect(out);
    return f;
  }

  function loop(out, buffer, start, offset = 0) {
    const s = out.context.createBufferSource();
    s.buffer = buffer;
    s.loop = true;
    s.connect(out);
    s.start(start, offset);
    return s.playbackRate;
  }

  // Four 720-degree cycles at nominal idle. All three timbres share
  // the same crank phase and loop length, even during rapid shifts.
  function crank(ctx, band) {
    const n = Math.round(ctx.sampleRate * .48);
    const buffer = ctx.createBuffer(1, n, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    const strength = [1, .74, .91, .62, .85, 1, .66, .8];
    const timing = [0, .014, -.018, .008, -.011, .021, .01, -.016];
    for (let i = 0; i < 32; i++) {
      const phase = i + timing[i % 8] + .008 * Math.sin(i * Math.PI / 16);
      const first = Math.round(phase * n / 32);
      const power = strength[i % 8] * (1 + .04 * Math.sin(i * 4));
      for (let j = 0; j < n / 16; j++) {
        const x = j * 32 / n;
        const attack = 1 - Math.exp(-x * 65);
        const pulse = Math.exp(-x * (7 - band)) * Math.sin(x * (18 - 4 * band));
        const tail = .35 * Math.exp(-x * 3) * Math.sin(x * 6);
        data[(first + j) % n] += power * attack * (pulse + tail);
      }
    }
    return buffer;
  }

  // Reuse running sources for transients, including throttle lift during update.
  function burst(param, level, time, decay) {
    if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(time);
    else {
      const current = param.value;
      param.cancelScheduledValues(time);
      param.setValueAtTime(current, time);
    }
    target(param, level, time, .002);
    target(param, 0, time + .009, decay);
  }

  function ignore() {}

  class Audio {
    unlock() {
      if (!this.ctx) {
        const Context = window.AudioContext || window.webkitAudioContext;
        if (!Context) return;
        const ctx = this.ctx = new Context();
        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = -12;
        compressor.knee.value = 8;
        compressor.ratio.value = 8;
        compressor.attack.value = .003;
        compressor.release.value = .15;
        compressor.connect(gain(ctx.destination, .78));
        this.master = gain(compressor);
        this.outside = filter(this.master, 'lowpass', 16000, .7);
        this.cut = gain(this.master, 1);
        this.engine = gain(this.cut);
        const shape = ctx.createWaveShaper();
        const curve = new Float32Array(1025);
        for (let i = 0; i < curve.length; i++)
          curve[i] = Math.tanh(1.65 * (i / 512 - 1));
        shape.curve = curve;
        shape.connect(this.engine);
        const exhaust = filter(gain(shape, .67), 'highpass', 34, .7);
        exhaust.connect(filter(gain(shape, .55), 'bandpass', 185, 1.3));
        this.formant = filter(gain(shape, .43), 'bandpass', 740, 1.9);
        exhaust.connect(this.formant);

        const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
        const samples = noise.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
        const idle = crank(ctx, 0), mid = crank(ctx, 1), high = crank(ctx, 2);
        const start = ctx.currentTime + .01;
        this.bands = [];
        for (const buffer of [idle, mid, high]) {
          const volume = gain(exhaust);
          this.bands.push({ volume: volume.gain, rate: loop(volume, buffer, start) });
        }
        this.cars = [];
        for (let i = 0; i < 3; i++) {
          const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
          if (pan) pan.connect(this.outside);
          const volume = gain(pan || this.outside);
          const pipe = filter(volume, 'highpass', 55, .8);
          this.cars.push({ volume: volume.gain, pan: pan && pan.pan,
            rate: loop(pipe, mid, start, .047 * (i + 1)) });
        }

        const hiss = (out, hz, q) => {
          const volume = gain(out);
          const tone = filter(volume, 'bandpass', hz, q);
          loop(tone, noise, start, Math.random() * 2);
          return { level: volume.gain, hz: tone.frequency };
        };
        this.intake = hiss(this.cut, 1400, .8);
        this.road = hiss(this.outside, 185, .7);
        this.wind = hiss(this.outside, 630, .45);
        this.skid = hiss(this.outside, 1300, 9);
        this.rubber = hiss(this.outside, 2100, 3);
        this.gravel = hiss(this.outside, 2400, .75);
        this.grass = hiss(this.outside, 115, .9);
        this.pop = hiss(this.outside, 480, .55);
        this.crash = hiss(this.outside, 950, .45);
        this.thud = hiss(this.master, 95, 1);
        const tone = (out, type, hz) => {
          const volume = gain(out);
          const osc = ctx.createOscillator();
          osc.type = type;
          osc.frequency.value = hz;
          osc.connect(volume);
          osc.start(start);
          return { level: volume.gain, hz: osc.frequency };
        };
        this.kerb = tone(this.outside, 'triangle', 30);
        this.signal = tone(this.master, 'sine', 660);
        this.knock = tone(this.master, 'sine', 72);
        this.load = 0;
        this.nextPop = 0;
        this.fade();
      }
      if (!this.paused && this.ctx.state !== 'running') this.ctx.resume().catch(ignore);
    }

    update(state, dt) {
      if (!this.ctx || this.paused || !state) return;
      const t = this.ctx.currentTime;
      const rpm = clamp(state.rpm);
      const load = clamp(state.throttle);
      const speed = clamp(Math.abs(Number.isFinite(state.speed) ? state.speed : 0), 0, 120);
      const moving = Math.min(1, speed / 5);
      const pace = speed / 100;
      const dirt = state.offTrack ? moving : 0;
      const slip = clamp(state.slip) * moving * (1 - dirt * .7);
      const cabin = !!state.inCar;
      target(this.outside.frequency, cabin ? 1250 : 16000, t, .07);
      target(this.engine.gain, (.22 + .16 * load + .07 * rpm) * (cabin ? 1.22 : 1), t);
      target(this.formant.frequency, 650 + rpm * 350 + load * 180, t);
      for (let i = 0; i < 3; i++) {
        const band = this.bands[i];
        target(band.rate, 1 + 7.5 * rpm, t, .021);
        target(band.volume, Math.max(0, 1 - Math.abs(2 * rpm - i)), t);
        const car = this.cars[i];
        const other = state.others && state.others[i];
        const dist = other ? clamp(other.dist, 0, 1000, 1000) : 1000;
        target(car.volume, .36 / (1 + (dist / 8) ** 2) * Math.max(0, 1 - dist / 120), t, .06);
        if (other) {
          if (car.pan) target(car.pan, clamp(other.pan, -1, 1), t);
          target(car.rate, (1 + 7.5 * clamp(other.rpm)) * clamp(other.doppler, .8, 1.25, 1), t);
        }
      }
      target(this.intake.hz, 850 + 2400 * rpm, t);
      target(this.intake.level, load * (.025 + .11 * rpm), t);
      target(this.road.level, .32 * Math.sqrt(pace) * (1 - .6 * dirt), t);
      target(this.road.hz, 110 + pace * 240, t);
      target(this.wind.level, .18 * pace * pace, t);
      target(this.skid.hz, 950 + 520 * slip + 55 * Math.sin(31 * t), t, .014);
      target(this.skid.level, .85 * slip, t);
      target(this.rubber.level, .22 * slip, t);
      target(this.gravel.level, dirt * (.09 + .14 * pace) * (1 + .25 * Math.sin(53 * t)), t, .012);
      target(this.grass.level, dirt * (.42 + .38 * pace), t);
      target(this.kerb.hz, Math.max(1, speed / .52), t);
      target(this.kerb.level, state.onKerb ? moving * (.09 + .08 * pace) : 0, t, .012);
      if (this.load - load > .38 && rpm > .38 && t >= this.nextPop) {
        burst(this.pop.level, .55 + rpm * .4, t, .032);
        this.nextPop = t + .18;
      }
      this.load += (load - this.load) * (1 - Math.exp(-clamp(dt, .001, .2, .016) / .07));
    }

    shift(up) {
      if (!this.ctx || this.paused) return;
      const t = this.ctx.currentTime;
      const cut = this.cut.gain;
      cut.cancelScheduledValues(t);
      target(cut, up ? .1 : .35, t, .006);
      target(cut, 1, t + (up ? .078 : .045), .023);
      burst(this.knock.level, .21, t, .046);
      burst(this.thud.level, .48, t, .035);
    }

    hit(amount) {
      if (!this.ctx || this.paused || !clamp(amount)) return;
      const t = this.ctx.currentTime;
      const force = clamp(amount);
      burst(this.crash.level, .9 * force, t, .055 + .12 * force);
      burst(this.thud.level, 1.7 * force, t, .12);
      burst(this.knock.level, .38 * force, t, .085);
    }

    beep(go) {
      if (!this.ctx || this.paused) return;
      const t = this.ctx.currentTime;
      target(this.signal.hz, go ? 1100 : 660, t, .001);
      burst(this.signal.level, .23, t, go ? .18 : .064);
    }

    fade() {
      target(this.master.gain, this.muted || this.paused ? 0 : 1, this.ctx.currentTime, .018);
    }

    setMuted(value) {
      if (!this.ctx) return;
      this.muted = !!value;
      this.fade();
    }

    setPaused(value) {
      if (!this.ctx || this.paused === !!value) return;
      this.paused = !!value;
      clearTimeout(this.timer);
      this.fade();
      if (this.paused) {
        this.load = 0;
        this.timer = setTimeout(() => {
          if (this.paused) this.ctx.suspend().catch(ignore);
        }, 145);
      } else {
        this.ctx.resume().catch(ignore);
      }
    }
  }

  window.SM.Audio = Audio;
})();
