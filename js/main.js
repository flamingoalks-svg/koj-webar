// Главный модуль: определение режима, AR-сессия с hit-test, 3D-режим, интерфейс.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { AudioEngine } from './audio.js';
import { createStage, setMusicianActive, animateMusicians, updateLights, PRESETS } from './stage.js';

const $ = (id) => document.getElementById(id);
const debug = new URLSearchParams(location.search).has('debug');
const t0 = performance.now();

// ---------- Сцена и рендерер ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.01, 50);
scene.add(new THREE.HemisphereLight(0xffffff, 0x444466, 1.2));
const sun = new THREE.DirectionalLight(0xffffff, 1.2);
sun.position.set(0.5, 1, 0.8);
scene.add(sun);

const { root, stage, floor, musicians, lights } = createStage();
scene.add(root);


const audio = new AudioEngine('audio/');
// Ноты партий из проекта записи: анимация совпадает с игрой каждой партии
let notes = null;
fetch('audio/notes.json').then((r) => (r.ok ? r.json() : null)).then((d) => (notes = d)).catch(() => {});
let preset = PRESETS.club;
if (debug) window.__app = { renderer, scene, camera, musicians, stage, audio };
let mode = null;          // 'ar' или '3d'
let placed = false;       // сцена уже поставлена на поверхность
let userScale = 1;
let controls = null;
let room = null;          // пол и фон для 3D-режима

// ---------- Определение режима ----------
async function detectAR() {
  if (!window.isSecureContext || !navigator.xr) return false;
  try { return await navigator.xr.isSessionSupported('immersive-ar'); }
  catch { return false; }
}

detectAR().then((ok) => {
  $('btn-ar').disabled = !ok;
  $('mode-info').textContent = ok
    ? 'Устройство поддерживает WebXR AR: сцену можно поставить на пол или стол.'
    : 'На этом устройстве режим AR недоступен (нужен Chrome на Android с ARCore). Доступен 3D-просмотр.';
});

$('btn-ar').addEventListener('click', () => launch('ar'));
$('btn-3d').addEventListener('click', () => launch('3d'));

// AR-сессию запрашиваем сразу по нажатию кнопки (браузер требует действия пользователя),
// а звук загружаем уже после её запуска
async function launch(m) {
  mode = m;
  $('start').classList.add('hidden');
  try {
    if (m === 'ar') await startAR(); else start3D();
  } catch (e) {
    mode = null;
    $('start').classList.remove('hidden');
    $('mode-info').textContent = 'Не удалось запустить AR: ' + e.message;
    return;
  }
  if (!audio.ctx) {
    $('btn-play').disabled = true;
    $('btn-play').textContent = 'Загрузка звука…';
    try {
      await audio.init();
    } catch (e) {
      $('btn-play').textContent = 'Ошибка звука';
      setHint('Ошибка загрузки звука: ' + e.message);
      return;
    }
    $('btn-play').disabled = false;
    updatePlayButton();
    if (debug) $('loadtime').textContent = `Загрузка: ${Math.round(performance.now() - t0)} мс`;
  }
}

// ---------- Режим AR (WebXR hit-test) ----------
let hitTestSource = null;
const reticle = new THREE.Mesh(
  new THREE.RingGeometry(0.06, 0.08, 32).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0xffffff })
);
reticle.matrixAutoUpdate = false;
reticle.visible = false;
scene.add(reticle);

const controller = renderer.xr.getController(0);
controller.addEventListener('select', onSelectAR);
scene.add(controller);

async function startAR() {
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType('local');
  const session = await navigator.xr.requestSession('immersive-ar', {
    requiredFeatures: ['hit-test'],
    optionalFeatures: ['dom-overlay'],
    domOverlay: { root: $('overlay') },
  });
  await renderer.xr.setSession(session);
  const viewerSpace = await session.requestReferenceSpace('viewer');
  hitTestSource = await session.requestHitTestSource({ space: viewerSpace });

  placed = false;
  root.visible = false;
  showPanel();
  setHint('Медленно поводите телефоном над полом или столом');

  session.addEventListener('end', () => {
    hitTestSource = null;
    renderer.xr.enabled = false;
    $('panel').classList.add('hidden');
    $('start').classList.remove('hidden');
    reticle.visible = false;
    if (audio.playing) audio.togglePlay().then(updatePlayButton);
  });
}

// Нажатие на экран в AR: первое — ставит сцену, последующие — выбирают музыканта
function onSelectAR() {
  if (!placed) {
    if (!reticle.visible) return;
    const p = new THREE.Vector3().setFromMatrixPosition(reticle.matrix);
    root.position.copy(p);
    // поворачиваем сцену лицом к пользователю (только вокруг вертикальной оси)
    const cam = renderer.xr.getCamera();
    const camPos = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld);
    root.rotation.set(0, Math.atan2(camPos.x - p.x, camPos.z - p.z), 0);
    root.visible = true;
    reticle.visible = false;
    placed = true;
    setHint('Нажмите на музыкантку, чтобы выключить или включить её партию');
    return;
  }
  const m = new THREE.Matrix4().extractRotation(controller.matrixWorld);
  raycaster.ray.origin.setFromMatrixPosition(controller.matrixWorld);
  raycaster.ray.direction.set(0, 0, -1).applyMatrix4(m);
  pickMusician();
}

// ---------- Режим 3D-просмотра (без AR) ----------
function start3D() {
  if (!room) {
    room = new THREE.Group();
    const ground = new THREE.Mesh(new THREE.CircleGeometry(2, 48), new THREE.MeshStandardMaterial({ color: 0x1b1b24 }));
    ground.rotation.x = -Math.PI / 2;
    room.add(ground);
    scene.add(room);
    scene.background = new THREE.Color(0x0d0d14);
  }
  room.visible = true;
  root.position.set(0, 0, 0);
  root.rotation.set(0, 0, 0);
  root.visible = true;
  placed = true;
  camera.position.set(0, 0.35, 0.75);
  controls = controls || new OrbitControls(camera, renderer.domElement);
  if (debug) window.__app.controls = controls;
  controls.target.set(0, 0.12, 0);
  controls.minDistance = 0.25;
  controls.maxDistance = 3;
  controls.update();
  showPanel();
  $('btn-replace').classList.add('hidden');
  $('btn-exit3d').classList.remove('hidden');
  setHint('Вращайте сцену пальцем. Нажмите на музыкантку, чтобы выключить её партию');
}

// В 3D-режиме нажатие отличаем от вращения сцены по величине сдвига пальца
let down = null;
renderer.domElement.addEventListener('pointerdown', (e) => (down = { x: e.clientX, y: e.clientY }));
renderer.domElement.addEventListener('pointerup', (e) => {
  if (mode !== '3d' || !down) return;
  if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) return;
  const ndc = new THREE.Vector2((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  pickMusician();
});

// ---------- Выбор музыканта (общий для обоих режимов) ----------
const raycaster = new THREE.Raycaster();
function pickMusician() {
  const hits = raycaster.intersectObjects(musicians.map((m) => m.group), true);
  if (!hits.length) return;
  let obj = hits[0].object;
  while (obj && !obj.userData.track) obj = obj.parent;
  if (obj) toggle(obj.userData.track);
}

function toggle(track) {
  if (!audio.gains[track]) return; // звук ещё загружается
  const active = audio.toggleTrack(track);
  const m = musicians.find((x) => x.track === track);
  setMusicianActive(m, active);
  document.querySelector(`.chip[data-track="${track}"]`).classList.toggle('off', !active);
  if (navigator.vibrate) navigator.vibrate(30);
}

// ---------- Интерфейс ----------
function showPanel() { $('panel').classList.remove('hidden'); }
function setHint(text) { $('hint').textContent = text; }
function updatePlayButton() { $('btn-play').textContent = audio.playing ? '❚❚ Пауза' : '▶ Играть'; }

// Нажатия по панели не должны превращаться в select внутри AR-сцены
$('overlay').addEventListener('beforexrselect', (e) => {
  if (e.target.closest('#panel')) e.preventDefault();
});

$('btn-play').addEventListener('click', async () => { await audio.togglePlay(); updatePlayButton(); });
document.querySelectorAll('.chip').forEach((c) => c.addEventListener('click', () => toggle(c.dataset.track)));
document.querySelectorAll('[data-preset]').forEach((b) =>
  b.addEventListener('click', () => {
    preset = PRESETS[b.dataset.preset];
    document.querySelectorAll('[data-preset]').forEach((x) => x.classList.toggle('sel', x === b));
  })
);
$('btn-bigger').addEventListener('click', () => setScale(userScale * 1.25));
$('btn-smaller').addEventListener('click', () => setScale(userScale / 1.25));
$('btn-rotl').addEventListener('click', () => (stage.rotation.y += Math.PI / 8));
$('btn-rotr').addEventListener('click', () => (stage.rotation.y -= Math.PI / 8));
$('btn-replace').addEventListener('click', () => {
  placed = false;
  root.visible = false;
  setHint('Наведите прицел на поверхность и нажмите на экран');
});
$('btn-exit3d').addEventListener('click', () => {
  mode = null;
  room.visible = false;
  root.visible = false;
  scene.background = null;
  $('panel').classList.add('hidden');
  $('btn-replace').classList.remove('hidden');
  $('btn-exit3d').classList.add('hidden');
  $('start').classList.remove('hidden');
  if (audio.playing) audio.togglePlay().then(updatePlayButton);
});

// Масштаб от настольного (×0,5) до размеров комнаты (×4)
function setScale(s) {
  userScale = Math.min(4, Math.max(0.5, s));
  stage.scale.setScalar(userScale);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- Цикл отрисовки ----------
const clock = new THREE.Clock();
let frames = 0, fpsTime = 0;
renderer.setAnimationLoop((_, frame) => {
  const dt = clock.getDelta();
  const time = clock.elapsedTime;

  if (frame && hitTestSource && !placed) {
    const results = frame.getHitTestResults(hitTestSource);
    if (results.length) {
      const pose = results[0].getPose(renderer.xr.getReferenceSpace());
      reticle.visible = true;
      reticle.matrix.fromArray(pose.transform.matrix);
      setHint('Нажмите на экран, чтобы поставить сцену');
    } else {
      reticle.visible = false;
    }
  }

  const level = audio.getLevel();
  animateMusicians(musicians, time, level, notes, audio.getPosition());
  updateLights(lights, preset, level, time);
  floor.material.emissive.setHex(preset.colors[0]).multiplyScalar(level * 0.3);

  if (controls && mode === '3d') controls.update();
  renderer.render(scene, camera);

  if (debug) {
    frames++; fpsTime += dt;
    if (fpsTime >= 1) {
      const ri = renderer.info.render;
      $('fps').textContent = `FPS: ${Math.round(frames / fpsTime)} · вызовов: ${ri.calls} · треугольников: ${ri.triangles}`;
      frames = 0; fpsTime = 0;
    }
  }
});
