/* audio.js — the soundscape is synthesised too: rain hiss, city rumble,
   occasional sirens and a slow minor-key pad. Starts on the first click. */
(function (global) {
  'use strict';

  var ND = global.ND;
  var U = ND.util;

  var ctx = null, master = null, rainGain = null, enabled = true, started = false;
  var padTimer = 0, sirenTimer = 0;
  var delay = null, feedback = null;

  function noiseBuffer(seconds) {
    var len = Math.floor(ctx.sampleRate * seconds);
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  function start() {
    if (started) return;
    started = true;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();

    master = ctx.createGain();
    master.gain.value = 0.0;
    master.connect(ctx.destination);
    master.gain.linearRampToValueAtTime(0.55, ctx.currentTime + 2.5);

    // a little space
    delay = ctx.createDelay(0.6);
    delay.delayTime.value = 0.28;
    feedback = ctx.createGain();
    feedback.gain.value = 0.32;
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(master);

    // --------------------------------------------------------------- rain
    var rain = ctx.createBufferSource();
    rain.buffer = noiseBuffer(3.0);
    rain.loop = true;
    var rainHP = ctx.createBiquadFilter();
    rainHP.type = 'highpass';
    rainHP.frequency.value = 900;
    var rainLP = ctx.createBiquadFilter();
    rainLP.type = 'lowpass';
    rainLP.frequency.value = 7200;
    rainGain = ctx.createGain();
    rainGain.gain.value = 0.10;
    rain.connect(rainHP);
    rainHP.connect(rainLP);
    rainLP.connect(rainGain);
    rainGain.connect(master);
    rain.start();

    // --------------------------------------------------------- city rumble
    var rumble = ctx.createGain();
    rumble.gain.value = 0.16;
    var rlp = ctx.createBiquadFilter();
    rlp.type = 'lowpass';
    rlp.frequency.value = 170;
    rumble.connect(rlp);
    rlp.connect(master);
    [41, 55, 82.5].forEach(function (f, i) {
      var o = ctx.createOscillator();
      o.type = i === 2 ? 'triangle' : 'sawtooth';
      o.frequency.value = f * (1 + (Math.random() - 0.5) * 0.01);
      var g = ctx.createGain();
      g.gain.value = 0.35 / (i + 1);
      o.connect(g);
      g.connect(rumble);
      o.start();
    });

    // ------------------------------------------------------- distant horns
    setInterval(function () {
      if (!enabled || Math.random() < 0.4) return;
      var t = ctx.currentTime;
      var o = ctx.createOscillator();
      o.type = 'sine';
      var base = 220 + Math.random() * 380;
      o.frequency.setValueAtTime(base, t);
      o.frequency.linearRampToValueAtTime(base * (0.7 + Math.random() * 0.8), t + 3.2);
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.018, t + 0.9);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 3.4);
      var pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (pan) { pan.pan.value = Math.random() * 2 - 1; o.connect(g); g.connect(pan); pan.connect(delay); pan.connect(master); }
      else { o.connect(g); g.connect(delay); g.connect(master); }
      o.start(t);
      o.stop(t + 3.6);
    }, 14000);

    // --------------------------------------------------------- slow pad
    function pad() {
      if (!enabled) return;
      var t = ctx.currentTime;
      var roots = [110, 98, 82.4, 123.5];
      var root = roots[(Math.random() * roots.length) | 0];
      var chord = [1, 1.2, 1.5, 1.78];
      for (var i = 0; i < 3; i++) {
        var f = root * chord[(Math.random() * chord.length) | 0];
        var o = ctx.createOscillator();
        o.type = i === 0 ? 'triangle' : 'sine';
        o.frequency.value = f * (1 + (Math.random() - 0.5) * 0.004);
        var g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.030, t + 4.5);
        g.gain.linearRampToValueAtTime(0.0001, t + 13);
        var lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 1200;
        o.connect(lp); lp.connect(g); g.connect(delay); g.connect(master);
        o.start(t);
        o.stop(t + 13.5);
      }
      padTimer = setTimeout(pad, 11000 + Math.random() * 9000);
    }
    padTimer = setTimeout(pad, 3000);
  }

  function setEnabled(v) {
    enabled = v;
    if (!ctx) return;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.linearRampToValueAtTime(v ? 0.55 : 0.0, ctx.currentTime + 0.6);
  }

  function setRain(v) {
    if (!ctx || !rainGain) return;
    rainGain.gain.linearRampToValueAtTime(v, ctx.currentTime + 1.0);
  }

  ND.audio = {
    start: start,
    setEnabled: setEnabled,
    setRain: setRain,
    isEnabled: function () { return enabled; },
    hasStarted: function () { return started; }
  };
})(window);
