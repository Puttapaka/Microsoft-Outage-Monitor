// The response-time field: one lane per service, one bar per check, newest at the front.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const COLS = 44, GAP_X = 1.55, GAP_Z = 0.62, TALL = 6.2, SLOT = 0.1;
const DEPTH = COLS * GAP_Z;
const KIND = { operational: 1, degraded: 2, outage: 3 };
const MOOD = { up: 0x060d24, degraded: 0x1d1405, down: 0x24070a, waiting: 0x0b1019 };
const GLOW = { up: 0x2a5cff, degraded: 0xff9d1a, down: 0xff2d1f, waiting: 0x50607a };

const vertex = /* glsl */`
  attribute float aLane, aCol, aH, aKind, aHot;
  uniform float uDim[16]; uniform float uMirror;
  varying vec3 vN, vW; varying float vY, vH, vKind, vAge, vDim, vHot;
  void main() {
    vDim = uDim[int(aLane + .5)];
    float h = max(aH * mix(.3, 1., vDim), ${SLOT});
    vec3 p = position;
    p.y = p.y > .15 ? p.y - .3 + h : min(p.y, h * .5);
    vY = p.y; vH = h; vKind = aKind; vAge = aCol / ${COLS}.; vHot = aHot;
    p.x += (aLane - 4.5) * ${GAP_X}; p.z -= aCol * ${GAP_Z};
    p.y *= uMirror;
    vN = normal * vec3(1., uMirror, 1.); vW = p;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
  }`;
const fragment = /* glsl */`
  uniform vec3 uBg; uniform float uTime, uPulse, uMirror;
  varying vec3 vN, vW; varying float vY, vH, vKind, vAge, vDim, vHot;
  void main() {
    float t = clamp(vY / ${TALL.toFixed(1)}, 0., 1.);
    // Up: deep blue at the base through cyan to near-white for the slowest
    vec3 c = mix(vec3(.015, .04, .36), vec3(.03, .2, 1.), smoothstep(0., .24, t));
    c = mix(c, vec3(.04, .72, 1.), smoothstep(.24, .7, t));
    c = mix(c, vec3(.7, .96, 1.), smoothstep(.72, 1., t));
    if (vKind > 1.5) c = mix(vec3(.42, .16, .01), vec3(1., .66, .1), smoothstep(0., .35, t + .12));
    if (vKind > 2.5) {
      c = mix(vec3(.34, .01, .02), vec3(1., .09, .05), smoothstep(0., .7, t));
      c *= 1.35 + .75 * step(.5, fract(vY * 1.6 - uTime * .35));
    }
    if (vKind < .5) c = vec3(.035, .07, .16);
    vec3 n = normalize(vN), v = normalize(cameraPosition - vW);
    float lit = .34 + .34 * max(dot(n, normalize(vec3(-.5, .5, .75))), 0.) + .42 * max(n.y * uMirror, 0.);
    float rim = pow(1. - max(dot(n, v), 0.), 3.);
    float cap = smoothstep(.22, .0, vH - vY) * step(.5, vKind);
    vec3 col = c * lit + c * rim * .3 + c * cap * .45;
    col *= mix(1.12, .62, vAge);
    if (vKind > .5) col *= 1. + 2.4 * exp(-pow((vAge - uPulse) * 16., 2.));
    col += c * vHot * 1.4;
    col = mix(uBg * 1.5, col, mix(.16, 1., vDim));
    if (uMirror < 0.) col = mix(uBg, col, .26 * exp(-vY * .75));
    float fog = smoothstep(36., 78., distance(cameraPosition, vW));
    gl_FragColor = vec4(mix(col, uBg, fog), 1.);
  }`;

export function createScene(canvas, { onHover, onPick }) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  const scene = new THREE.Scene();
  const bg = new THREE.Color(MOOD.waiting), bgTo = bg.clone();
  scene.background = bg;
  const camera = new THREE.PerspectiveCamera(34, 1, .1, 140);

  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), .5, .75, .62);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // Bars, and the same bars mirrored below the floor
  const N = 10 * COLS;
  const geo = new THREE.InstancedBufferGeometry();
  const box = new RoundedBoxGeometry(1.02, .3, .44, 3, .07).translate(0, .15, 0);
  geo.index = box.index; geo.attributes = { ...box.attributes }; geo.instanceCount = N;
  const attr = (name) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N), 1); geo.setAttribute(name, a); return a; };
  const aLane = attr('aLane'), aCol = attr('aCol'), aH = attr('aH'), aKind = attr('aKind'), aHot = attr('aHot');
  const goal = new Float32Array(N).fill(SLOT);
  for (let i = 0; i < N; i++) { aLane.array[i] = Math.floor(i / COLS); aCol.array[i] = i % COLS; aH.array[i] = SLOT; }
  const shared = { uBg: { value: bg }, uTime: { value: 0 }, uPulse: { value: 9 }, uDim: { value: new Array(16).fill(1) } };
  const bars = (mirror) => {
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, side: mirror < 0 ? THREE.BackSide : THREE.FrontSide, uniforms: { ...shared, uMirror: { value: mirror } } }));
    m.frustumCulled = false; scene.add(m);
  };
  bars(-1); bars(1);

  // Light pooling on the floor in the colour of the current status
  const glow = new THREE.Color(GLOW.waiting), glowTo = glow.clone();
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(90, 90).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uGlow: { value: glow } },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv - .5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec2 vU; uniform vec3 uGlow; void main(){ float d = length(vU * vec2(1., .8)); gl_FragColor = vec4(uGlow, .2 * pow(smoothstep(.5, 0., d), 2.)); }',
  }));
  pool.position.set(0, -.01, -DEPTH / 2); scene.add(pool);

  // Names painted on the floor in front of each lane
  const signs = [];
  function sign(text, x, z, along) {
    const c = document.createElement('canvas'); c.width = 768; c.height = 96;
    const g = c.getContext('2d');
    g.font = '600 62px Archivo, "Helvetica Neue", sans-serif'; g.fillStyle = '#fff'; g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.fillText(text, 4, 50);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(6, .75), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, color: 0xdfe8ff }));
    m.rotation.set(-Math.PI / 2, 0, along ? -Math.PI / 2 : 0);
    m.position.set(along ? x : x + 3, .01, along ? z + 3 : z);
    scene.add(m); signs.push(m);
    return m;
  }
  let names = [], ageText = '';
  function paintSigns() {
    signs.splice(0).forEach((m) => { m.material.map.dispose(); m.material.dispose(); m.geometry.dispose(); scene.remove(m); });
    names.forEach((n, i) => { sign(n, (i - 4.5) * GAP_X, .7, true).userData.lane = i; });
    sign('Now', 5.2 * GAP_X, 0, false);
    if (ageText) sign(ageText, 5.2 * GAP_X, -DEPTH + GAP_Z, false);
  }

  // Invisible true-size boxes for pointing at
  const picker = new THREE.InstancedMesh(new THREE.BoxGeometry(1.2, 1, .6).translate(0, .5, 0), new THREE.MeshBasicMaterial(), N);
  picker.visible = false; scene.add(picker);
  const M = new THREE.Matrix4();
  let selected = -1, samples = [], hot = -1;
  function placePicker() {
    for (let i = 0; i < N; i++) {
      const lane = aLane.array[i], h = Math.max(.1, goal[i] * (selected < 0 || selected === lane ? 1 : .3));
      picker.setMatrixAt(i, M.makeScale(1, h, 1).setPosition((lane - 4.5) * GAP_X, 0, -aCol.array[i] * GAP_Z));
    }
    picker.instanceMatrix.needsUpdate = true; picker.computeBoundingSphere();
  }

  // Camera: orbit by dragging, fly to a lane when one is selected
  const home = { yaw: -.58, pitch: .46, dist: 37, x: 1, y: .2, z: -DEPTH * .36 };
  const want = { ...home }, cam = { ...home, yaw: -1.05, pitch: .24, dist: 46 };
  let inset = 0, fit = 1, width = 1, height = 1, drag = null, moved = 0;
  if (still) Object.assign(cam, home);

  function resize() {
    width = canvas.clientWidth; height = canvas.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(devicePixelRatio, 1.75);
    renderer.setPixelRatio(ratio); renderer.setSize(width, height, false);
    composer.setPixelRatio(ratio); composer.setSize(width, height);
    camera.aspect = width / height;
    inset = width > 900 ? 380 : 0;
    fit = Math.max(1, 1.5 / ((width - inset) / height));
    camera.setViewOffset(width, height, -inset / 2, 0, width, height);
    dirty = 60;
  }
  let dirty = 60;
  new ResizeObserver(resize).observe(canvas);

  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  function at(e) {
    const r = canvas.getBoundingClientRect();
    mouse.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2);
    ray.setFromCamera(mouse, camera);
    const hit = ray.intersectObject(picker).find((h) => aKind.array[h.instanceId] > 0 || samples[aLane.array[h.instanceId]]?.[aCol.array[h.instanceId]]);
    return hit ? hit.instanceId : -1;
  }
  function setHot(i, e) {
    if (i !== hot) { if (hot >= 0) aHot.array[hot] = 0; if (i >= 0) aHot.array[i] = 1; aHot.needsUpdate = true; hot = i; dirty = 30; }
    canvas.style.cursor = i >= 0 ? 'pointer' : drag ? 'grabbing' : 'grab';
    onHover(i < 0 ? null : { lane: aLane.array[i], sample: samples[aLane.array[i]][aCol.array[i]], x: e.clientX, y: e.clientY });
  }
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; moved = 0; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) { if (e.pointerType !== 'touch') setHot(at(e), e); return; }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag = { x: e.clientX, y: e.clientY }; moved += Math.abs(dx) + Math.abs(dy);
    if (moved < 5) return;
    setHot(-1);
    want.yaw = THREE.MathUtils.clamp(want.yaw - dx * .005, -1.5, 1.5);
    want.pitch = THREE.MathUtils.clamp(want.pitch + dy * .004, .12, 1.2);
    dirty = 60;
  });
  canvas.addEventListener('pointerup', (e) => {
    if (drag && moved < 5) { const i = at(e); setHot(i, e); onPick(i < 0 ? -1 : aLane.array[i]); }
    drag = null;
  });
  canvas.addEventListener('pointercancel', () => { drag = null; setHot(-1); });
  canvas.addEventListener('pointerleave', () => { if (!drag) setHot(-1); });

  const eye = new THREE.Vector3(), clock = new THREE.Clock();
  let time = 0, pulse = 9, last = 0, alarm = false;
  renderer.setAnimationLoop((now) => {
    // Full frame rate while something moves, about 30 a second at rest
    if (dirty <= 0 && now - last < 30) return;
    if (still && dirty <= 0 && !alarm) return;
    last = now; dirty--;
    const dt = Math.min(clock.getDelta(), .1);
    if (!still) time += dt;
    const ease = (k) => still ? 1 : 1 - Math.exp(-dt * k);

    let busy = false;
    for (let i = 0; i < N; i++) {
      const d = goal[i] - aH.array[i];
      if (Math.abs(d) > .003) { aH.array[i] += d * ease(5 - aCol.array[i] * .05); busy = true; }
    }
    if (busy) { aH.needsUpdate = true; dirty = Math.max(dirty, 2); }
    for (let i = 0; i < 10; i++) shared.uDim.value[i] += ((selected < 0 || selected === i ? 1 : 0) - shared.uDim.value[i]) * ease(6);
    for (const s of signs) if (s.userData.lane !== undefined) s.material.opacity = .25 + .75 * shared.uDim.value[s.userData.lane];
    if (pulse < 1.3) { pulse += dt * .85; dirty = Math.max(dirty, 2); }
    shared.uPulse.value = still ? 9 : pulse; shared.uTime.value = time;
    bg.lerp(bgTo, ease(2.5)); glow.lerp(glowTo, ease(2.5));

    for (const k in cam) cam[k] += (want[k] - cam[k]) * ease(3.2);
    const yaw = cam.yaw + Math.sin(time * .16) * .045, r = cam.dist * fit;
    eye.set(Math.sin(yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), Math.cos(yaw) * Math.cos(cam.pitch)).multiplyScalar(r);
    camera.position.set(cam.x + eye.x, cam.y + eye.y, cam.z + eye.z);
    camera.lookAt(cam.x, cam.y, cam.z);
    composer.render(dt);
  });

  return {
    setNames(list) { names = list; paintSigns(); document.fonts.load('600 62px Archivo').then(paintSigns, () => {}); dirty = 60; },
    // rows: one array per service of { s, l, ts }, oldest first
    setData(rows, fresh) {
      samples = rows.map((h) => h.slice(-COLS).reverse());
      for (let i = 0; i < N; i++) {
        const s = samples[aLane.array[i]]?.[aCol.array[i]];
        aKind.array[i] = KIND[s?.s] || 0;
        goal[i] = !aKind.array[i] ? SLOT : s.s === 'outage' ? TALL : Math.max(.32, Math.sqrt(Math.min(s.l ?? 0, 4000) / 4000) * TALL);
      }
      aKind.needsUpdate = true; placePicker();
      if (fresh) pulse = -.15;
      dirty = 120;
    },
    setAge(text) { if (text !== ageText) { ageText = text; paintSigns(); } },
    setMood(m) { bgTo.set(MOOD[m]); glowTo.set(GLOW[m]); alarm = m === 'down'; dirty = 120; },
    select(i) {
      selected = i;
      Object.assign(want, i < 0 ? home : { yaw: -1.02, pitch: .3, dist: 25, x: (i - 4.5) * GAP_X, y: 1.6, z: -DEPTH * .36 });
      placePicker(); dirty = 180;
    },
  };
}
