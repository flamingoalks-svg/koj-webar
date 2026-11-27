// Модуль сцены: процедурная 3D-сцена, четыре музыкантки, световое оформление.
// Все модели строятся из примитивов Three.js, внешние 3D-файлы не нужны.
import * as THREE from 'three';

export const MUSICIANS = [
  { track: 'guitar', label: 'Гитара',   pos: [-0.17, 0, 0.07],  outfit: 0xd9435c, hair: 0x2b1b12 },
  { track: 'bass',   label: 'Бас',      pos: [0.17, 0, 0.07],   outfit: 0x3a7bd5, hair: 0xe0b35a },
  { track: 'keys',   label: 'Клавиши и вокал',  pos: [-0.12, 0, -0.1],  outfit: 0x2fa36b, hair: 0x7a2e1d },
  { track: 'drums',  label: 'Барабаны', pos: [0.08, 0.03, -0.11], outfit: 0x8e44ad, hair: 0x111111 },
];

export const PRESETS = {
  club:     { name: 'Клуб',     colors: [0x4a5cff, 0xb44dff, 0x4a5cff, 0xb44dff], strobe: false },
  rock:     { name: 'Рок',      colors: [0xff2a2a, 0xff7a1a, 0xff2a2a, 0xff7a1a], strobe: true },
  acoustic: { name: 'Акустика', colors: [0xffc46b, 0xffe2a8, 0xffc46b, 0xffe2a8], strobe: false },
};

const std = (color, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.1, ...extra });

export function createStage() {
  const root = new THREE.Group();     // точка привязки к поверхности
  const stage = new THREE.Group();    // масштабируется и поворачивается пользователем
  root.add(stage);

  // Мягкая «тень» под сценой, чтобы она не висела в воздухе
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 32),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.001;
  stage.add(shadow);

  // Помост
  const floor = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.03, 0.4), std(0x2a2a30, { emissive: 0x000000 }));
  floor.position.y = 0.015;
  stage.add(floor);
  const riser = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.14), std(0x3a3a42));
  riser.position.set(0.08, 0.045, -0.11);
  stage.add(riser);

  // Задник и ферма для прожекторов
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.3, 0.01), std(0x15151a));
  back.position.set(0, 0.18, -0.2);
  stage.add(back);
  const truss = new THREE.Group();
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.012, 0.012), std(0x888888, { metalness: 0.8 }));
  bar.position.set(0, 0.36, 0.02);
  truss.add(bar);
  [-0.3, 0.3].forEach((x) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.33, 8), std(0x888888, { metalness: 0.8 }));
    post.position.set(x, 0.195, 0.02);
    truss.add(post);
  });
  stage.add(truss);

  // Музыкантки
  const musicians = MUSICIANS.map((cfg) => {
    const m = createMusician(cfg);
    stage.add(m.group);
    return m;
  });

  // Прожекторы: видимые световые конусы + настоящие источники света
  const lights = musicians.map((m) => {
    const target = m.group.position.clone();
    const top = new THREE.Vector3(target.x, 0.355, 0.02);
    const len = top.distanceTo(target);
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.2,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.06, len, 24, 1, true), coneMat);
    cone.position.copy(top).add(target).multiplyScalar(0.5);
    cone.lookAt(target);
    cone.rotateX(-Math.PI / 2); // вершина конуса — у прожектора, основание — на музыкантке
    stage.add(cone);

    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.025, 12), std(0x222222));
    head.position.copy(top);
    stage.add(head);

    const spot = new THREE.SpotLight(0xffffff, 2, 0.8, 0.45, 0.6, 1);
    spot.position.copy(top);
    spot.target = m.group;
    stage.add(spot);
    return { cone, coneMat, spot };
  });

  return { root, stage, floor, musicians, lights };
}

function createMusician(cfg) {
  const group = new THREE.Group();
  group.position.set(...cfg.pos);
  group.userData.track = cfg.track;

  const outfit = std(cfg.outfit);
  const skin = std(0xf1c9a5);
  const hair = std(cfg.hair);
  const dark = std(0x1d1d22);
  const materials = [outfit, skin, hair, dark];

  const body = new THREE.Group(); // покачивается под музыку
  group.add(body);
  const seated = cfg.track === 'drums';

  if (!seated) {
    [-0.012, 0.012].forEach((x) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.006, 0.07, 8), dark);
      leg.position.set(x, 0.065, 0);
      group.add(leg);
    });
  }
  const torsoY = seated ? 0.07 : 0.125;
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.06, 12), outfit);
  torso.position.y = torsoY;
  body.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.016, 16, 12), skin);
  head.position.y = torsoY + 0.05;
  body.add(head);
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.0175, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), hair);
  hairCap.position.copy(head.position);
  hairCap.rotation.x = -0.35;
  body.add(hairCap);
  const ponytail = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.008, 0.035, 8), hair);
  ponytail.position.set(0, head.position.y - 0.012, -0.016);
  ponytail.rotation.x = 0.4;
  body.add(ponytail);

  const arms = [];
  [-1, 1].forEach((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.024, torsoY + 0.025, 0);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.045, 8), skin);
    arm.position.y = -0.022;
    pivot.add(arm);
    pivot.rotation.x = -0.9;
    pivot.rotation.z = side * 0.25;
    body.add(pivot);
    arms.push(pivot);
  });

  const instrument = buildInstrument(cfg.track, torsoY, materials);
  group.add(instrument);

  // Увеличенная невидимая область нажатия: в AR по маленькой фигуре трудно попасть
  const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.22, 8), new THREE.MeshBasicMaterial());
  hit.position.y = 0.11;
  hit.visible = false;
  hit.userData.track = cfg.track;
  group.add(hit);

  if (cfg.track === 'guitar' || cfg.track === 'bass') group.rotation.y = cfg.track === 'guitar' ? 0.35 : -0.35;

  return { track: cfg.track, label: cfg.label, group, body, arms, instrument, materials, hit, active: true, phase: Math.random() * 6 };
}

function buildInstrument(track, torsoY, materials) {
  const g = new THREE.Group();
  const wood = std(track === 'bass' ? 0x1f3b73 : 0xb3202f);
  const metal = std(0xcfcfcf, { metalness: 0.9, roughness: 0.3 });
  const black = std(0x111111);
  const white = std(0xf4f4f4);
  materials.push(wood, metal, black, white);

  if (track === 'guitar' || track === 'bass') {
    const bodyMesh = new THREE.Mesh(new THREE.SphereGeometry(0.025, 16, 12), wood);
    bodyMesh.scale.set(1, 1.2, 0.3);
    bodyMesh.position.set(0, torsoY - 0.01, 0.028);
    const neckLen = track === 'bass' ? 0.11 : 0.085;
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.007, neckLen, 0.004), black);
    neck.position.set(-0.035, torsoY + 0.02, 0.03);
    neck.rotation.z = 1.05;
    g.add(bodyMesh, neck);
  } else if (track === 'keys') {
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.09, 0.004), metal);
    stand.position.set(0, 0.06, 0.04);
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.012, 0.035), black);
    board.position.set(0, 0.105, 0.04);
    const keys = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.002, 0.018), white);
    keys.position.set(0, 0.112, 0.048);
    g.add(stand, board, keys);
  } else if (track === 'drums') {
    const kick = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 20), white);
    kick.rotation.x = Math.PI / 2;
    kick.position.set(0, 0.035, 0.06);
    const snare = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 16), metal);
    snare.position.set(-0.035, 0.07, 0.035);
    const tom = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.015, 16), wood);
    tom.position.set(0.015, 0.085, 0.05);
    const cymbal = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.001, 20), std(0xd4a017, { metalness: 0.9 }));
    cymbal.position.set(0.05, 0.11, 0.035);
    cymbal.rotation.x = 0.2;
    const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.04, 12), black);
    stool.position.set(0, 0.02, -0.01);
    g.add(kick, snare, tom, cymbal, stool);
    materials.push(cymbal.material);
  }
  return g;
}

// Визуальный отклик: выключенная партия — полупрозрачная неподвижная фигура
export function setMusicianActive(m, active) {
  m.active = active;
  m.materials.forEach((mat) => {
    mat.transparent = !active;
    mat.opacity = active ? 1 : 0.3;
    mat.needsUpdate = true;
  });
}

// Время (с) с последней ноты партии на момент pos; ноты отсортированы по времени.
// Для ударных элемент — [время, тип]: 0 бочка, 1 малый барабан, 2 тарелки и томы.
export function sinceLastNote(list, pos, isDrums = false) {
  let lo = 0, hi = list.length - 1, idx = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const t = isDrums ? list[mid][0] : list[mid];
    if (t <= pos) { idx = mid; lo = mid + 1; } else hi = mid - 1;
  }
  if (idx < 0) return { dt: 99, kind: 0, index: 0 };
  const t = isDrums ? list[idx][0] : list[idx];
  return { dt: pos - t, kind: isDrums ? list[idx][1] : 0, index: idx };
}

// Анимация звучащих музыканток. Если есть ноты из проекта записи (notes.json),
// удары, щипки и нажатия клавиш совпадают с нотами партии; иначе — простое покачивание.
export function animateMusicians(musicians, time, level, notes, pos) {
  musicians.forEach((m) => {
    if (!m.active) return;
    const list = notes && notes[m.track];
    if (list && pos >= 0) {
      const h = sinceLastNote(list, pos, m.track === 'drums');
      const hit = Math.exp(-h.dt * 16); // 1 в момент ноты, затем быстро спадает
      const sway = Math.sin(time * Math.PI) * 0.05; // покачивание в темп 120 ударов в минуту
      if (m.track === 'drums') {
        const arm = h.kind === 1 ? 0 : 1; // малый — левая рука, тарелки и бочка — правая
        m.arms[arm].rotation.x = -0.9 - 0.8 * hit;
        m.arms[1 - arm].rotation.x += (-0.9 - m.arms[1 - arm].rotation.x) * 0.2;
        m.body.position.y = h.kind === 0 ? 0.002 * hit : 0;
      } else if (m.track === 'keys') {
        const arm = h.index % 2;
        m.arms[arm].rotation.x = -1.1 - 0.25 * hit;
        m.arms[1 - arm].rotation.x += (-1.1 - m.arms[1 - arm].rotation.x) * 0.2;
        m.body.rotation.z = sway;
      } else {
        m.arms[1].rotation.x = -0.9 + 0.45 * hit; // удар по струнам на каждой ноте
        m.body.rotation.z = sway * (1 + level);
        m.body.position.y = 0.003 * hit;
        m.instrument.rotation.z = 0.04 * hit;
      }
      return;
    }
    // нот нет (файл не загрузился): простое покачивание по громкости
    m.body.rotation.z = Math.sin(time * 4 + m.phase) * 0.08 * (0.4 + level * 2);
  });
}

// Световое оформление: цвет из пресета, яркость пульсирует по громкости сигнала
export function updateLights(lights, preset, level, time) {
  lights.forEach((l, i) => {
    const color = preset.colors[i % preset.colors.length];
    l.coneMat.color.setHex(color);
    l.spot.color.setHex(color);
    let k = 0.12 + level * 0.9;
    if (preset.strobe && level > 0.3 && Math.floor(time * 12) % 2 === 0) k *= 0.25;
    l.coneMat.opacity = Math.min(0.6, k);
    l.spot.intensity = 1 + level * 6;
  });
}
