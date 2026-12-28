/**
 * Ouverture de la page d'accueil : le tampon douzCv imprime le logo sur une mer de nuages pendant que
 * script.js charge les images du défilement, puis la caméra plonge dans les nuages et la page apparaît au travers.
 * Tout est calculé par la carte graphique (WebGL 2), sans bibliothèque. Logo : scripts/intro_logo.py (Blender).
 */
(() => {
  const root = document.documentElement;
  const box = document.getElementById('intro');
  if (!root.classList.contains('has-intro') || !box) return;

  const canvas = box.querySelector('canvas');
  const isMuted = () => { try { return ['douzcv:guide:son', 'son-accueil'].some((key) => localStorage.getItem(key) === 'off'); } catch { return false; } };
  const MAX_WAIT = 5; // secondes ; au-delà, la page s'ouvre et le chargement continue derrière

  let loaded = 0;
  let skipped = false;
  let finished = false;
  let end;
  let started = false;
  // `done` : script.js attend la fin pour décoder les images, sinon l'animation saccade.
  window.douzcvIntro = { progress(value) { loaded = Math.max(loaded, Math.min(1, value)); }, done: new Promise((resolve) => { end = resolve; }), giveUp() { if (!started) finish(); } };

  const others = [...document.body.children].filter((node) => node !== box && !node.inert && node.tagName !== 'SCRIPT');
  others.forEach((node) => { node.inert = true; });
  const reveal = () => { root.classList.add('intro-opening'); music.stop(); };
  const finish = () => {
    if (finished) return;
    finished = true;
    reveal();
    others.forEach((node) => { node.inert = false; });
    root.classList.remove('has-intro');
    box.remove();
    history.scrollRestoration = 'auto';
    window.dispatchEvent(new Event('resize'));
    end();
  };
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape') skipped = true; });

  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

  // ─── Mélodie ───────────────────────────────────────────────────────────────
  // Boîte à musique sur un tapis de cordes, fabriquée par le navigateur (aucun fichier à télécharger).
  // Elle part toute seule. Si le navigateur la bloque (règle de Chrome et Safari avant le premier geste), le premier toucher, où qu'il soit, la lance.
  const music = (() => {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio || isMuted()) return { start() {}, stop() {} };
    const gestures = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'];
    let context; let master; let playing = false; let stopped = false;
    const note = (midi, at, length, peak, attack, type) => {
      const wave = context.createOscillator(); const gain = context.createGain();
      wave.type = type; wave.frequency.value = 440 * 2 ** ((midi - 69) / 12);
      gain.gain.setValueAtTime(0, at); gain.gain.linearRampToValueAtTime(peak, at + attack); gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
      wave.connect(gain).connect(master); wave.start(at); wave.stop(at + length + 0.05);
    };
    const play = () => {
      if (playing || stopped || context.state !== 'running') return;
      playing = true;
      const from = context.currentTime + 0.05;
      const tone = context.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 3200;
      const echo = context.createDelay(1); echo.delayTime.value = 0.36;
      const again = context.createGain(); again.gain.value = 0.34;
      master.connect(tone).connect(context.destination); tone.connect(echo); echo.connect(again).connect(echo); again.connect(context.destination);
      master.gain.setValueAtTime(0, from); master.gain.linearRampToValueAtTime(1.5, from + 0.7);
      // Do, la mineur, fa, sol : 2,4 s chacun, deux tours.
      const bars = [[48, 55, 64], [45, 52, 60], [41, 53, 60], [43, 55, 62]];
      const tune = [[76, 0, 79, 84, 0, 83, 79, 0], [76, 0, 72, 76, 0, 81, 79, 0], [77, 0, 81, 84, 0, 81, 79, 0], [79, 0, 74, 79, 0, 83, 86, 0]];
      for (let bar = 0; bar < 8; bar += 1) {
        const at = from + bar * 2.4;
        bars[bar % 4].forEach((midi) => note(midi, at, 3.1, 0.09, 0.7, 'triangle'));
        tune[bar % 4].forEach((midi, i) => { if (midi) { note(midi, at + i * 0.3, 1.5, 0.17, 0.008, 'sine'); note(midi + 12, at + i * 0.3, 0.5, 0.035, 0.005, 'sine'); } });
      }
    };
    const unlock = () => context.resume().then(play, () => {});
    return {
      start() {
        if (context) return;
        context = new Audio(); master = context.createGain();
        gestures.forEach((name) => addEventListener(name, unlock));
        unlock(); play();
      },
      stop() {
        if (!context || stopped) return;
        stopped = true;
        gestures.forEach((name) => removeEventListener(name, unlock));
        master.gain.cancelScheduledValues(context.currentTime); master.gain.setTargetAtTime(0, context.currentTime, 0.55);
        setTimeout(() => context.close(), 3200);
      },
    };
  })();

  // ─── Sans carte graphique compatible : logo simple, même attente ───────────
  const startSimple = () => {
    if (finished) return;
    started = true;
    box.classList.add('is-simple');
    music.start();
    const start = performance.now();
    const tick = () => {
      const elapsed = (performance.now() - start) / 1000;
      if (!skipped && elapsed < MAX_WAIT && (loaded < 1 || elapsed < 1.4)) return requestAnimationFrame(tick);
      reveal();
      box.classList.add('is-leaving');
      return setTimeout(finish, 700);
    };
    tick();
  };

  // ─── Nuages ────────────────────────────────────────────────────────────────
  const QUAD = `#version 300 es
    void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

  // Bruit 3D répétable, calculé une fois : R = volutes (Perlin-Worley), G = détails (Worley).
  const NOISE = `#version 300 es
    precision highp float; uniform float uZ; out vec4 o;
    uvec3 h3(uvec3 v) { v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
    vec3 hash(ivec3 p, int n) { return vec3(h3(uvec3((p % n + n) % n))) / 4294967295.; }
    float worley(vec3 p, int n) { p *= float(n); ivec3 c = ivec3(floor(p)); vec3 f = fract(p); float d = 1.;
      for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) for (int z = -1; z < 2; z++) { ivec3 g = ivec3(x, y, z); vec3 r = vec3(g) + hash(c + g, n) - f; d = min(d, dot(r, r)); }
      return 1. - sqrt(d); }
    float grad(ivec3 c, ivec3 g, vec3 f, int n) { return dot(hash(c + g, n) * 2. - 1., f - vec3(g)); }
    float perlin(vec3 p, int n) { p *= float(n); ivec3 c = ivec3(floor(p)); vec3 f = fract(p), u = f * f * f * (f * (f * 6. - 15.) + 10.); ivec2 e = ivec2(0, 1);
      return mix(mix(mix(grad(c, e.xxx, f, n), grad(c, e.yxx, f, n), u.x), mix(grad(c, e.xyx, f, n), grad(c, e.yyx, f, n), u.x), u.y),
                 mix(mix(grad(c, e.xxy, f, n), grad(c, e.yxy, f, n), u.x), mix(grad(c, e.xyy, f, n), grad(c, e.yyy, f, n), u.x), u.y), u.z); }
    void main() { vec3 p = vec3(gl_FragCoord.xy / 64., uZ);
      float w = worley(p, 4) * .625 + worley(p, 8) * .25 + worley(p, 16) * .125;
      float d = worley(p, 8) * .625 + worley(p, 16) * .25 + worley(p, 28) * .125;
      float f = perlin(p, 4) + perlin(p, 8) * .5 + perlin(p, 16) * .25;
      o = vec4(clamp(mix(w, w + f * .55, .6), 0., 1.), d, 0., 1.); }`;

  const LIGHT = `
    uniform float uDawn;
    const vec3 SUN = normalize(vec3(.17, .17, -.97)); // derrière le tampon : le logo est à contre-jour, les nuages ont un bord doré
    vec3 sunColor() { return mix(vec3(3.1, .98, .34), vec3(3.2, 1.86, .92), uDawn); }
    vec3 sky(vec3 d) {
      float y = clamp(d.y, -.12, 1.);
      vec3 low = mix(vec3(1.10, .36, .20), vec3(1.25, .70, .34), uDawn);
      vec3 mid = mix(vec3(.50, .22, .40), vec3(.56, .56, .74), uDawn);
      vec3 top = mix(vec3(.07, .09, .30), vec3(.09, .27, .66), uDawn);
      vec3 c = mix(low, mid, smoothstep(-.02, .24, y)); c = mix(c, top, smoothstep(.16, .75, y));
      float s = max(dot(d, SUN), 0.);
      return c + sunColor() * (pow(s, 6.) * .16 + pow(s, 48.) * .30 + pow(s, 900.) * 3.);
    }
    vec3 film(vec3 c) { c *= .60; return pow(clamp((c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14), 0., 1.), vec3(1. / 2.2)); }`;

  const CLOUDS = `#version 300 es
    precision highp float; precision highp sampler3D;
    layout(location = 0) out vec4 back; layout(location = 1) out vec4 front;
    uniform sampler3D uNoise; uniform sampler2D uOldBack, uOldFront;
    uniform vec2 uSize, uJitter; uniform vec3 uCam, uPuff; uniform mat3 uRot;
    uniform float uTan, uTime, uMist, uOpen, uSink, uSeed, uKeep;
    ${LIGHT}
    float ball(vec3 p, vec3 c, vec3 r) { return (length((p - c) / r) - 1.) * min(r.x, min(r.y, r.z)); }
    float melt(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
    // Forme générale : mer de nuages et cumulus autour du logo.
    float shape(vec3 p) {
      float r = length(p.xz * vec2(.55, 1.));
      float d = p.y + .66 - .03 * min(r * r, 9.) + smoothstep(.9, 5., p.z) * .6 - .17 * exp(-(p.z - .5) * (p.z - .5) * 5.); // un bourrelet devant le logo
      d = melt(d, ball(p, vec3(-5.4, .1, -4.6), vec3(2.7, 2.2, 1.9)), 1.2);
      d = melt(d, ball(p, vec3(-3.4, -.6, -2.6), vec3(1.7, 1.05, 1.2)), .9);
      d = melt(d, ball(p, vec3(5.9, .5, -5.4), vec3(2.8, 2.9, 2.1)), 1.2);
      d = melt(d, ball(p, vec3(3.6, -.7, -2.4), vec3(1.6, .95, 1.1)), .9);
      d = melt(d, ball(p, vec3(.6, -.7, -10.), vec3(5.5, 2.1, 2.6)), 1.6);
      d = melt(d, ball(p, vec3(-13., 1.2, -15.), vec3(6., 5.2, 4.)), 2.);
      d = melt(d, ball(p, vec3(14., 1.6, -17.), vec3(6.5, 5.6, 4.)), 2.);
      float ring = length(vec2(p.x - uPuff.x, p.z)) - uPuff.y * 2.6;
      return d - uPuff.z * exp(-ring * ring * 14.) * exp(-uPuff.y * 3.2) * smoothstep(1.2, -.6, p.y);
    }
    float relief = 0.;
    float cloud(vec3 p, bool fine) {
      float d = shape(p);
      if (d > 1.1 && uMist < .001) return d - .75;
      vec3 q = p + vec3(uTime * .16, 0., uTime * .05);
      float n = texture(uNoise, q * .085).r * .95 + texture(uNoise, q * .26 + .3).r * .42;
      if (fine) n += texture(uNoise, q * .8 - vec3(0., uTime * .012, 0.)).g * .17 + texture(uNoise, q * 2.3 + vec3(0., uTime * .03, 0.)).g * .055;
      else n += .13;
      d -= (n - .72) * 1.15; relief = n - .72;
      // Plongée : la brume remplit tout, puis se déchire par endroits.
      if (uMist > .001) d = min(d + uSink, 1.02 - uMist * 1.5 - (n - .72) * 2.4);
      return d;
    }
    float phase(float c, float g) { return (1. - g * g) / pow(1. + g * g - 2. * g * c, 1.5) * .25; }
    void main() {
      vec2 px = gl_FragCoord.xy, uv = (px + uJitter) / uSize * 2. - 1.;
      vec3 rd = uRot * normalize(vec3(uv.x * uTan * uSize.x / uSize.y, uv.y * uTan, -1.));
      float dither = fract(52.9829189 * fract(dot(px + uSeed * 5.588238, vec2(.06711056, .00583715))));
      float c = dot(rd, SUN), ph = phase(c, .72) * .55 + phase(c, -.12) * .85;
      vec3 light = sunColor() * 3.1, high = mix(vec3(.24, .22, .50), vec3(.36, .47, .78), uDawn), low = mix(vec3(.44, .15, .22), vec3(.56, .33, .33), uDawn);
      float t = .12 + dither * .1, T = 1.; vec3 col = vec3(0.); vec4 f = vec4(0.); bool inFront = uCam.z > 0.;
      for (int i = 0; i < STEPS; i++) {
        vec3 p = uCam + rd * t;
        if (inFront && p.z < 0.) { f = vec4(col, 1. - T); col = vec3(0.); T = 1.; inFront = false; if (f.a > .985) break; }
        if (T < .015 && !inFront || t > 46. || (p.y > 7. && rd.y > 0. && uMist < .001)) break;
        float d = cloud(p, t < 16.), bump = relief, dt = .055 + t * .021;
        if (d < 0. && T > .01) {
          float s = min(-d * 3.6, 1.) * 5.5 , tau = 0., l = .16;
          for (int j = 0; j < 4; j++) { tau += max(-cloud(p + SUN * l, false), 0.) * l * 7.; l *= 1.95; }
          // Diffusion multiple approchée : la lumière pénètre loin dans un vrai cumulus.
          vec3 e = light * (exp(-tau) * ph + exp(-tau * .28) * .20 + exp(-tau * .08) * .055);
          e += mix(low, high, clamp(.45 + p.y * .28 - d * -.6, 0., 1.)) * mix(1., .52, min(-d * 1.6, 1.)) * .92;
          // Dans la brume, la lumière vient de partout, dorée vers le soleil.
          e = mix(e, mix(vec3(.72, .44, .52), vec3(1.9, 1.42, .98), clamp(.30 + bump * 4.2 + c * .30, 0., 1.2)), min(uMist * 1.5, .85));
          float a = 1. - exp(-s * dt * (1. - uMist * .45)); vec3 air = mix(e, sky(vec3(rd.x, max(rd.y, .01), rd.z)), 1. - exp(-t * .024));
          col += T * a * air; T *= 1. - a; t += dt * (.85 + dither * .3);
        } else t += max(d * .62, dt);
      }
      if (inFront) { f = vec4(col, 1. - T); col = vec3(0.); T = 1.; }
      vec4 b = vec4(col + sky(rd) * T * (1. - uOpen), 1. - T * uOpen);
      back = mix(b, texture(uOldBack, px / uSize), uKeep); front = mix(f, texture(uOldFront, px / uSize), uKeep);
    }`;

  const SHOW = `#version 300 es
    precision highp float; uniform sampler2D uTex; uniform vec2 uScreen; uniform float uFade; out vec4 o; ${LIGHT}
    void main() { vec4 c = texture(uTex, gl_FragCoord.xy / uScreen); float a = clamp(c.a, 0., 1.);
      vec3 rgb = film(c.rgb / max(a, .001)) + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.;
      a *= uFade; o = vec4(rgb * a, a); }`;

  // ─── Logo ──────────────────────────────────────────────────────────────────
  const MESH_V = `#version 300 es
    layout(location = 0) in vec4 aPos; layout(location = 1) in vec3 aNor;
    uniform mat4 uModel, uView, uSunView; uniform mat3 uNormal;
    out vec3 vPos, vNor, vShade; flat out float vMat;
    void main() { vec4 w = uModel * vec4(aPos.xyz / 2048., 1.); vPos = w.xyz; vNor = uNormal * normalize(aNor + vec3(aPos.xy / 2048. * .55 * abs(aNor.z), 0.)); /* faces un peu bombées */ vMat = aPos.w; vShade = (uSunView * w).xyz * .5 + .5; gl_Position = uView * w; }`;
  const MESH_F = `#version 300 es
    precision highp float; precision highp sampler2DShadow;
    in vec3 vPos, vNor, vShade; flat in float vMat; out vec4 o;
    uniform vec3 uCam; uniform float uFade, uShine; uniform sampler2DShadow uShadow; ${LIGHT}
    const vec3 KEY = normalize(vec3(-.42, .78, .72));
    vec3 room(vec3 d, float soft) { // reflets : ciel au-dessus, nuages clairs en dessous
      vec3 cloud = mix(vec3(.95, .62, .50), vec3(1.12, .98, .86), uDawn);
      return mix(cloud, sky(normalize(vec3(d.x, abs(d.y), d.z))) , smoothstep(-soft, soft, d.y + .05)) + vec3(1.7, 1.55, 1.35) * smoothstep(.80 - soft * .3, .97, dot(d, normalize(vec3(-.5, .62, .75))));
    }
    void main() {
      vec3 n = normalize(vNor), v = normalize(uCam - vPos), h = normalize(KEY + v), r = reflect(-v, n);
      vec3 base = vMat < .5 ? vec3(.006, .016, .052) : vec3(1., .50, .014);
      float shade = 0.;
      for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) shade += texture(uShadow, vShade + vec3(vec2(x, y) * .0016, -.004));
      shade = mix(.25, 1., shade / 9.);
      float wrap = clamp((dot(n, KEY) + .28) / 1.28, 0., 1.), fres = pow(1. - max(dot(n, v), 0.), 5.);
      vec3 ground = mix(vec3(.62, .36, .30), vec3(.78, .64, .55), uDawn), above = mix(vec3(.42, .38, .55), vec3(.58, .66, .80), uDawn);
      float ao = smoothstep(-.75, .05, vPos.y) * .45 + .55;
      vec3 c = base * (vec3(2.15, 1.95, 1.7) * wrap * shade + mix(ground, above, n.y * .5 + .5) * ao);
      c += base * base * vec3(.5, .35, .1) * (1. - wrap) * .5;                       // lumière qui traverse le plastique
      c += sunColor() * pow(clamp(dot(n, SUN) * .5 + .5, 0., 1.), 3.) * (base * .6 + .10) * pow(1. - max(dot(n, v), 0.), 2.); // liseré du soleil
      c += room(r, .25) * (.06 + .8 * fres) * ao + vec3(1.6, 1.45, 1.2) * pow(max(dot(n, h), 0.), 90.) * shade * .9;
      // Reflet qui traverse le logo une fois terminé.
      float band = vPos.x + vPos.y * .55 - uShine;
      c += (vec3(1.9, 1.6, 1.0) * exp(-band * band * 26.) + vec3(.8, .55, .2) * exp(-band * band * 3.)) * (.35 + base * .9);
      o = vec4(film(c) * uFade, uFade);
    }`;
  // Poussière d'or : une gerbe à chaque frappe, et quelques grains qui flottent autour du logo. Tout se calcule dans la carte.
  const GOLD_V = `#version 300 es
    uniform mat4 uView; uniform vec4 uHit; /* x, y, secondes depuis la frappe, force */ uniform float uTime, uSize; out float vGlow;
    float h(float n) { return fract(sin(n * 91.345 + 7.13) * 47453.5453); }
    void main() {
      float id = float(gl_VertexID), a = h(id), b = h(id + 57.), c = h(id + 131.); vec3 p; float size;
      if (gl_VertexID < 90) {
        float t = uHit.z * (1. + b * .35), way = a * 6.2832;
        vec3 push = vec3(cos(way) * (.7 + b * 1.5), 1.2 + c * 2.5, sin(way) * (.4 + b * .8) + .35) * uHit.w;
        p = vec3(uHit.xy, .35) + push * (1. - exp(-t * 2.4)) / 2.4 - vec3(0., 1.15 * t * t, 0.);
        vGlow = smoothstep(1.25, .15, t) * step(0., uHit.z) * (.55 + .45 * sin(uTime * (18. + c * 22.) + id)); size = .035 + c * .06;
      } else {
        p = vec3((a - .5) * 7.5 + sin(uTime * .3 + id) * .25, mod(b * 4.6 + uTime * (.06 + c * .12), 4.6) - .9, (c - .45) * 3.);
        vGlow = pow(.5 + .5 * sin(uTime * (.9 + b * 1.6) + id * 2.4), 3.) * .75; size = .02 + a * .035;
      }
      gl_Position = uView * vec4(p, 1.); gl_PointSize = clamp(size * uSize / gl_Position.w, 1.5, 90.);
    }`;
  const GOLD_F = `#version 300 es
    precision mediump float; in float vGlow; uniform float uFade; out vec4 o;
    void main() {
      vec2 q = abs(gl_PointCoord * 2. - 1.); float star = max(0., 1. - sqrt(q.x) - sqrt(q.y)), core = exp(-dot(q, q) * 14.);
      float g = (star * 1.7 + core) * vGlow * uFade; o = vec4(vec3(1., .84, .42) * g, g * .25);
    }`;
  const SHADOW_F = `#version 300 es
    precision mediump float; void main() {}`;

  // Matrices (colonnes d'abord, comme WebGL).
  const multiply = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c += 1) for (let r = 0; r < 4; r += 1) for (let k = 0; k < 4; k += 1) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
  const orient = (yaw, pitch) => { const [a, b, c, d] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)]; return [a, 0, -b, b * d, c, a * d, b * c, -d, a * c]; };
  const viewOf = (cam, m, extra) => multiply(extra, new Float32Array([m[0], m[3], m[6], 0, m[1], m[4], m[7], 0, m[2], m[5], m[8], 0,
    -(m[0] * cam[0] + m[1] * cam[1] + m[2] * cam[2]), -(m[3] * cam[0] + m[4] * cam[1] + m[5] * cam[2]), -(m[6] * cam[0] + m[7] * cam[1] + m[8] * cam[2]), 1]));

  const lensOf = (tan, aspect, near = 0.1, far = 60) => new Float32Array([1 / (tan * aspect), 0, 0, 0, 0, 1 / tan, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]);

  // ─── Chorégraphie ──────────────────────────────────────────────────────────
  // Le tampon tombe, imprime D, O, U, Z puis CV, et revient à sa place. Chaque saut attend sa part du chargement.
  const HOP = 0.56;
  const LANDINGS = [0.62, 1.42, 1.42 + HOP, 1.42 + 2 * HOP, 1.42 + 3 * HOP, 4.12, 5.05];
  const NEEDS = [0, 0.08, 0.26, 0.44, 0.62, 0.82, 1];
  const END = 5.75;
  const DIVE = 2.7; // durée de la plongée
  const REST = 0.1; // hauteur du centre du tampon posé sur les nuages
  const spring = (t, strength, speed = 15, damping = 5.5) => (t < 0 ? 0 : strength * Math.exp(-damping * t) * Math.cos(speed * t));

  // La même scène sur téléphone et sur ordinateur : tampon posé au-dessus du mot, caméra à la même distance.
  // Seule l'ouverture de l'objectif s'adapte, pour que le logo tienne dans `half` × `high`.
  const LAYOUT = { x: [-1.54, -0.94, -0.34, 0.24, 1.26], home: [-0.14, 1.2], half: 2.3, high: 2.35 };
  const DISTANCE = 8.4;

  // Position de chaque pièce à l'instant `s` : { x, y, z, sx, sy, roll, flip, yaw }.
  const poseAt = (s, idle, layout) => {
    const spots = [[0, REST], ...layout.x.map((x) => [x, REST]), layout.home];
    let leg = LANDINGS.findIndex((time) => s < time);
    if (leg < 0) leg = LANDINGS.length;
    const stamp = { x: 0, y: 0, z: 0.12, sx: 1, sy: 1, roll: 0, flip: 0, yaw: 0 };
    const crouch = 0.13;
    const since = leg ? s - LANDINGS[leg - 1] : 9;
    const flight = leg < LANDINGS.length ? [0.62, 0.42, 0.38, 0.38, 0.38, 0.72, 0.74][leg] : 1;
    const takeoff = leg < LANDINGS.length ? LANDINGS[leg] - flight : Infinity;
    const from = leg ? spots[leg - 1] : [spots[0][0], 6];
    if (s >= takeoff) {
      const u = (s - takeoff) / flight;
      const to = spots[leg];
      const height = leg === 0 ? 0 : [0, 1.15, 0.8, 0.8, 0.8, 2.15, 1.9][leg];
      stamp.x = from[0] + (to[0] - from[0]) * (leg > 4 ? smooth(-0.1, 1.05, u) : u);
      // Grands sauts : suspendu en l'air, puis chute rapide.
      const w = leg === 5 ? Math.pow(u, 1.35) : u;
      stamp.y = leg === 0 ? from[1] + (to[1] - from[1]) * u * u : from[1] + (to[1] - from[1]) * u + 4 * height * w * (1 - w);
      stamp.sy = 1 + (leg === 0 ? 0.28 * u : 0.2 * Math.abs(1 - 2 * w));
      const way = Math.sign(to[0] - from[0]) || 1;
      if (leg === 5) stamp.flip = -Math.PI * 2 * smooth(0.12, 0.8, u);
      else if (leg === 6) stamp.roll = Math.PI * 2 * smooth(0.08, 0.86, u);
      else stamp.roll = -way * 0.26 * Math.sin(Math.PI * 2 * u) * (leg ? 1 : 0.2);
      stamp.z += leg > 4 ? 0.9 * Math.sin(Math.PI * u) : 0.25 * Math.sin(Math.PI * u);
    } else {
      [stamp.x, stamp.y] = leg ? spots[leg - 1] : from;
      stamp.sy = 1 - spring(since, leg === 6 ? 0.5 : 0.36) + 0.025 * Math.sin(idle * 3.1);
      const wind = clamp((s - (takeoff - crouch)) / crouch);
      if (takeoff < Infinity) stamp.sy -= 0.2 * Math.sin(wind * Math.PI * 0.55);
      // Attente du chargement : il regarde autour de lui.
      stamp.yaw = 0.34 * Math.sin(idle * 1.7) * smooth(0, 0.8, idle);
      stamp.roll = 0.07 * Math.sin(idle * 3.4) * smooth(0, 0.8, idle);
    }
    stamp.sy = clamp(stamp.sy, 0.5, 1.4);
    stamp.sx = 1 / Math.sqrt(stamp.sy);
    stamp.y -= 0.62 * (1 - stamp.sy); // s'écrase vers le bas

    const shock = spring(s - LANDINGS[6], 0.1, 17, 5);
    const letters = layout.x.map((x, i) => {
      const t = s - LANDINGS[i + 1] - 0.06;
      const up = t < 0 ? 0 : 1 - Math.exp(-7.5 * t) * Math.cos(13 * t);
      const push = i > 0 && i < 4 ? 1.7 : 1; // le tampon retombe sur les lettres du milieu
      const sy = clamp(1 + (t < 0 ? 0 : 0.42 * Math.exp(-6 * t) * Math.sin(15 * t)) - shock * push, 0.6, 1.5);
      const settle = Math.max(0, 1 - Math.exp(-3 * Math.max(0, t)));
      return {
        x, y: -1.75 + 1.75 * up - 0.52 * (1 - sy) + 0.02 * Math.sin(idle * 1.3 + i) * settle, z: 0, sx: 1 / Math.sqrt(sy), sy,
        roll: (i === 4 ? 0.105 : 0) + (t < 0 ? 0 : 0.2 * Math.exp(-4 * t) * Math.sin(11 * t) * (i % 2 ? -1 : 1)), flip: 0, yaw: t < 0 ? 0 : 0.5 * Math.exp(-3.4 * t) * Math.cos(8 * t)
      };
    });
    if (since < 1.4 && leg) return { pieces: [...letters, stamp], puff: [spots[leg - 1][0], since, leg === 6 ? 0.62 : leg === 7 ? 0 : 0.36] };
    return { pieces: [...letters, stamp], puff: [0, 9, 0] };
  };

  const matrixOf = ({ x, y, z, sx, sy, roll, flip, yaw }) => {
    const [cr, sr, cf, sf, cy, siny] = [Math.cos(roll), Math.sin(roll), Math.cos(flip), Math.sin(flip), Math.cos(yaw), Math.sin(yaw)];
    // Rotation = roll(Z) · yaw(Y) · flip(X), puis écrasement dans le repère du monde.
    const m = [cr * cy, sr * cy, -siny, cr * siny * sf - sr * cf, sr * siny * sf + cr * cf, cy * sf, cr * siny * cf + sr * sf, sr * siny * cf - cr * sf, cy * cf];
    const model = new Float32Array([m[0] * sx, m[1] * sy, m[2] * sx, 0, m[3] * sx, m[4] * sy, m[5] * sx, 0, m[6] * sx, m[7] * sy, m[8] * sx, 0, x, y, z, 1]);
    const normal = new Float32Array([m[0] / sx, m[1] / sy, m[2] / sx, m[3] / sx, m[4] / sy, m[5] / sx, m[6] / sx, m[7] / sy, m[8] / sx]);
    return { model, normal };
  };

  const start = async () => {
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL 2 absent');
    const float = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
    if (!float) throw new Error('Rendu flottant absent');
    const parallel = gl.getExtension('KHR_parallel_shader_compile');
    const phone = Math.min(innerWidth, innerHeight) < 600 && matchMedia('(pointer: coarse)').matches;

    const program = (vertex, fragment) => {
      const p = gl.createProgram();
      for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
        const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s); gl.attachShader(p, s);
        p.shaders = [...(p.shaders || []), s];
      }
      gl.linkProgram(p);
      return p;
    };
    const programs = {
      noise: program(QUAD, NOISE), clouds: program(QUAD, CLOUDS.replace(/STEPS/g, phone ? '64' : '84')), show: program(QUAD, SHOW),
      mesh: program(MESH_V, MESH_F), shadow: program(MESH_V, SHADOW_F), gold: program(GOLD_V, GOLD_F)
    };
    const [file] = await Promise.all([window.douzcvLogo,
      // La compilation se fait à côté : la page ne se fige pas.
      parallel && new Promise((resolve) => {
        const wait = () => (Object.values(programs).every((p) => gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR)) ? resolve() : setTimeout(wait, 30));
        wait();
      })]);
    for (const p of Object.values(programs)) {
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`Programme graphique : ${gl.getProgramInfoLog(p)} ${p.shaders.map((s) => gl.getShaderInfoLog(s)).join(' ')}`);
      p.at = {};
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i += 1) { const { name } = gl.getActiveUniform(p, i); p.at[name] = gl.getUniformLocation(p, name); }
    }

    // Pièces du logo.
    const words = new DataView(file);
    let offset = 4 + words.getUint32(0, true) * 8;
    const meshes = Array.from({ length: words.getUint32(0, true) }, (_, i) => {
      const vertices = words.getUint32(4 + i * 8, true); const count = words.getUint32(8 + i * 8, true);
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(file, offset, vertices * 12), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.SHORT, false, 0, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 4, vertices * 8);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(file, offset + vertices * 12, count * 2), gl.STATIC_DRAW);
      offset += Math.ceil((vertices * 12 + count * 2) / 4) * 4;
      return { vao, count };
    });
    const empty = gl.createVertexArray();

    const texture = (target, format, w, h, data, filter = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE) => {
      const t = gl.createTexture(); gl.bindTexture(target, t);
      if (target === gl.TEXTURE_3D) gl.texStorage3D(target, 1, format, w, h, 64); else gl.texStorage2D(target, 1, format, w, h);
      gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, filter);
      for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) if (axis !== gl.TEXTURE_WRAP_R || target === gl.TEXTURE_3D) gl.texParameteri(target, axis, wrap);
      return t;
    };

    // Bruit : 64 tranches dessinées une seule fois.
    const noise = texture(gl.TEXTURE_3D, gl.RGBA8, 64, 64, null, gl.LINEAR, gl.REPEAT);
    const slice = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, slice);
    gl.useProgram(programs.noise); gl.viewport(0, 0, 64, 64); gl.bindVertexArray(empty);
    for (let z = 0; z < 64; z += 1) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, noise, 0, z); gl.uniform1f(programs.noise.at.uZ, (z + 0.5) / 64); gl.drawArrays(gl.TRIANGLES, 0, 3); }

    // Ombre du tampon sur les lettres.
    const shadowMap = texture(gl.TEXTURE_2D, gl.DEPTH_COMPONENT24, 1024, 1024);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    const shadowBuffer = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, shadowBuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowMap, 0); gl.drawBuffers([gl.NONE]);
    const keyTurn = orient(Math.atan2(-0.42, 0.72), -Math.atan2(0.78, Math.hypot(0.42, 0.72)));
    const sunView = viewOf([-0.42 * 6, 0.78 * 6 + 0.4, 0.72 * 6], keyTurn, new Float32Array([1 / 3.4, 0, 0, 0, 0, 1 / 3.4, 0, 0, 0, 0, -2 / 14, 0, 0, 0, -1, 1]));

    // Nuages en petite taille, lissés d'une image à l'autre, puis agrandis.
    let layers = []; let size = [0, 0]; let quality = phone ? 0.34 : 0.42; let fresh = true;
    const resize = () => {
      const ratio = Math.min(devicePixelRatio || 1, phone ? 1.6 : 1.25);
      canvas.width = Math.round(innerWidth * ratio); canvas.height = Math.round(innerHeight * ratio);
      const scale = Math.min(quality, quality * Math.sqrt(1.1e6 / (innerWidth * innerHeight)));
      size = [Math.max(64, Math.round(innerWidth * scale)), Math.max(64, Math.round(innerHeight * scale))];
      layers.forEach((l) => { l.textures.forEach((t) => gl.deleteTexture(t)); gl.deleteFramebuffer(l.buffer); });
      layers = [0, 1].map(() => {
        const textures = [0, 1].map(() => texture(gl.TEXTURE_2D, gl.RGBA16F, ...size));
        const buffer = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
        textures.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
        gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Tampon de rendu refusé');
        return { textures, buffer };
      });
      fresh = true;
    };
    resize();
    addEventListener('resize', resize);

    const bind = (unit, target, t, location) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(target, t); gl.uniform1i(location, unit); };
    let frame = 0;

    const draw = ({ time, scene, idle, dive, dawn }) => {
      const aspect = innerWidth / innerHeight;
      const distance = DISTANCE;
      const tan = Math.max(LAYOUT.half / aspect, LAYOUT.high) / distance;
      // Plongée : la caméra prend de la hauteur, passe au-dessus du logo et entre dans les nuages.
      const go = Math.pow(dive, 1.7);
      const cam = [0.18 * Math.sin(time * 0.33) * (1 - dive), 0.8 + 0.06 * Math.sin(time * 0.5) + 1.15 * smooth(0, 0.4, dive), distance * (1 - 0.12 * smooth(0, 5, scene)) + 0.35 - (distance + 22) * go];
      const aim = [0, 0.62 + 1.05 * smooth(0, 0.45, dive), cam[2] - distance];
      const yaw = Math.atan2(cam[0] - aim[0], distance); const pitch = Math.atan2(aim[1] - cam[1], distance);
      const turn = orient(yaw, pitch);
      const mist = 0.66 * smooth(0.36, 0.5, dive) * (1 - 0.64 * smooth(0.48, 0.59, dive)) * (1 - 0.92 * clamp((dive - 0.6) / 0.32));
      const open = dive > 0.5 ? smooth(0.46, 0.62, dive) : 0;
      const { pieces, puff } = poseAt(scene, idle, LAYOUT);
      const matrices = pieces.map(matrixOf);

      // Nuages
      frame += 1;
      const next = layers[frame % 2]; const old = layers[(frame + 1) % 2];
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, next.buffer); gl.viewport(0, 0, ...size);
      let { at } = programs.clouds; gl.useProgram(programs.clouds); gl.bindVertexArray(empty);
      bind(0, gl.TEXTURE_3D, noise, at.uNoise); bind(1, gl.TEXTURE_2D, old.textures[0], at.uOldBack); bind(2, gl.TEXTURE_2D, old.textures[1], at.uOldFront);
      const halton = (i, b) => { let f = 1; let r = 0; for (let n = i; n; n = Math.floor(n / b)) { f /= b; r += f * (n % b); } return r - 0.5; };
      gl.uniform2f(at.uSize, ...size); gl.uniform2f(at.uJitter, halton(frame % 8 + 1, 2), halton(frame % 8 + 1, 3));
      gl.uniform3f(at.uCam, ...cam); gl.uniformMatrix3fv(at.uRot, false, turn); gl.uniform1f(at.uTan, tan); gl.uniform3f(at.uPuff, ...puff);
      gl.uniform1f(at.uTime, time); gl.uniform1f(at.uMist, mist); gl.uniform1f(at.uOpen, open); gl.uniform1f(at.uSink, 14 * clamp((dive - 0.46) / 0.44) ** 2); gl.uniform1f(at.uDawn, dawn);
      gl.uniform1f(at.uSeed, frame % 16); gl.uniform1f(at.uKeep, fresh ? 0 : dive ? 0.55 : 0.82);
      gl.drawArrays(gl.TRIANGLES, 0, 3); fresh = false;

      // Ombres
      const logo = 1 - smooth(0.44, 0.52, dive);
      gl.enable(gl.DEPTH_TEST);
      if (logo > 0) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, shadowBuffer); gl.viewport(0, 0, 1024, 1024); gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.useProgram(programs.shadow); gl.uniformMatrix4fv(programs.shadow.at.uView, false, sunView);
        meshes.forEach((m, i) => { gl.bindVertexArray(m.vao); gl.uniformMatrix4fv(programs.shadow.at.uModel, false, matrices[i].model); gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0); });
      }

      // Image finale : nuages du fond, logo, nuages de devant.
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const show = (t) => {
        gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(programs.show); ({ at } = programs.show); gl.bindVertexArray(empty);
        bind(0, gl.TEXTURE_2D, t, at.uTex); gl.uniform2f(at.uScreen, canvas.width, canvas.height); gl.uniform1f(at.uFade, 1 - smooth(0.88, 1, dive)); gl.drawArrays(gl.TRIANGLES, 0, 3);
      };
      show(next.textures[0]);
      if (logo > 0 && cam[2] > 0.4) {
        gl.enable(gl.DEPTH_TEST); gl.useProgram(programs.mesh); ({ at } = programs.mesh);
        gl.uniformMatrix4fv(at.uView, false, viewOf(cam, turn, lensOf(tan, aspect))); gl.uniformMatrix4fv(at.uSunView, false, sunView);
        gl.uniform3f(at.uCam, ...cam); gl.uniform1f(at.uDawn, dawn); gl.uniform1f(at.uFade, logo); gl.uniform1f(at.uShine, -4 + 9 * smooth(0, 1.15, scene + dive * DIVE - LANDINGS[6] - 0.15)); bind(0, gl.TEXTURE_2D, shadowMap, at.uShadow);
        meshes.forEach((m, i) => { gl.bindVertexArray(m.vao); gl.uniformMatrix4fv(at.uModel, false, matrices[i].model); gl.uniformMatrix3fv(at.uNormal, false, matrices[i].normal); gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0); });
      }
      show(next.textures[1]);
      if (logo > 0 && cam[2] > 0.4) {
        const now = scene + dive * DIVE;
        const hit = LANDINGS.findLastIndex((t) => now >= t);
        const spot = [0, ...LAYOUT.x, LAYOUT.home[0]][hit] ?? 0;
        gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(programs.gold); ({ at } = programs.gold); gl.bindVertexArray(empty);
        gl.uniformMatrix4fv(at.uView, false, viewOf(cam, turn, lensOf(tan, aspect))); gl.uniform1f(at.uTime, time); gl.uniform1f(at.uFade, logo); gl.uniform1f(at.uSize, canvas.height / tan);
        gl.uniform4f(at.uHit, spot, hit === 6 ? 0.75 : -0.35, hit < 0 ? -1 : now - LANDINGS[hit], hit > 4 ? 1.5 : 1);
        gl.drawArrays(gl.POINTS, 0, 130);
      }
    };

    // ─── Déroulé ─────────────────────────────────────────────────────────────
    let last = 0; let time = 0; let idle = 0; let scene = 0; let dive = 0; let shown = 0; let slow = 0; let pace = 1 / 60;
    // Avant de montrer quoi que ce soit : on mesure la carte graphique sur le moment le plus lourd, et on choisit la finesse des nuages.
    const pixel = new Uint8Array(4);
    const measure = () => {
      const from = performance.now();
      draw({ time: 40, scene: END, idle: 0, dive: 0.47, dawn: 0.7 }); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      return performance.now() - from;
    };
    if (finished) return;
    started = true;
    measure();
    for (let i = 0; i < 3; i += 1) {
      const cost = Math.min(measure(), measure(), measure());
      if (cost < 10 || quality <= 0.16) break;
      quality = Math.max(0.16, quality * Math.max(0.5, Math.sqrt(8.5 / cost))); resize();
    }
    fresh = true;
    const tick = (now) => {
      if (finished) return;
      if (gl.isContextLost()) { finish(); return; }
      const gap = last ? (now - last) / 1000 : 0.016; last = now;
      pace += (Math.min(gap, 0.12) - pace) * 0.25;
      const dt = pace; // cadence lissée : une image en retard ne fait pas sauter le mouvement
      time += dt;
      const ready = skipped || time > MAX_WAIT ? 1 : loaded;
      shown += (ready - shown) * Math.min(1, dt * 5);
      if (ready === 1 && shown > 0.995) shown = 1;
      // Trop lent pour cette carte graphique : nuages calculés plus petits.
      slow = slow * 0.9 + (gap > 0.034 ? 0.1 : 0);
      if (slow > 0.62 && quality > 0.16 && time > 0.4) { quality *= gap > 0.06 ? 0.6 : 0.78; slow = 0; resize(); }

      const leg = LANDINGS.findIndex((t) => scene < t);
      const gate = leg > 0 && ready < NEEDS[leg] ? LANDINGS[leg - 1] + 0.12 : Infinity;
      if (scene + dt > gate && scene <= LANDINGS[Math.max(0, leg - 1)] + 0.2) idle += dt;
      else { scene = Math.min(scene + dt * (time > MAX_WAIT ? 1.6 : 1), END); idle = Math.max(0, idle - dt * 3); }
      if (skipped || (scene >= END && ready === 1)) {
        if (!dive) box.classList.add('is-leaving');
        dive += dt / (skipped ? 1.3 : DIVE);
        if (dive > 0.52) reveal();
      }
      if (dive >= 1) { finish(); return; }
      draw({ time: time + 40, scene, idle, dive, dawn: 0.72 * smooth(0, 1, shown) });
      if (!box.classList.contains('is-ready')) { box.classList.add('is-ready'); music.start(); }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };

  start().catch((error) => { console.warn('[intro]', error.message); startSimple(); });
})();
