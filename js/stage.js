// Модуль сцены: процедурная 3D-сцена, пять участниц группы, инструменты и свет.
// Все модели строятся из примитивов Three.js (low-poly), внешние 3D-файлы не нужны.
// Неподвижные детали каждой модели объединяются в одну геометрию на материал,
// поэтому число вызовов отрисовки остаётся небольшим и сцена работает на телефоне.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Расстановка повторяет фото группы: бас слева, гитара, вокал впереди по центру,
// клавишница с кейтаром справа, барабаны в глубине на подиуме.
// Внешность (волосы, одежда, цвета инструментов) — по фотографии с концерта.
export const MUSICIANS = [
  {
    track: 'bass', label: 'Бас', pos: [-0.215, 0.03, 0.035], rotY: 0.35,
    look: { hair: 'shoulder', hairColor: 0xb4532a, top: 0x161618, sleeves: 'short', pants: 0x8b9097, flare: false, shoes: 0xf2f2f2 },
  },
  {
    track: 'guitar', label: 'Гитара', pos: [-0.1, 0.03, -0.005], rotY: 0.18,
    look: { hair: 'long', hairColor: 0x8a5a36, top: 0x161618, sleeves: 'long', pants: 0x7f858c, flare: false, shoes: 0xf2f2f2 },
  },
  {
    track: 'vocal', label: 'Вокал', pos: [0.045, 0.03, 0.1], rotY: 0,
    look: { hair: 'bob', hairColor: 0x5b3a24, top: 0xf3f1ea, sleeves: 'long', vest: 0x141416, pants: 0x7c8a68, flare: false, shoes: 0x6e2636 },
  },
  {
    track: 'keys', label: 'Клавиши', pos: [0.195, 0.03, 0.03], rotY: -0.35,
    look: { hair: 'long', hairColor: 0xdcbc82, top: 0x121214, sleeves: 'long', lace: true, pants: 0x9aa1a9, flare: true, shoes: 0xf2f2f2 },
  },
  {
    track: 'drums', label: 'Барабаны', pos: [0, 0.06, -0.135], rotY: 0, seated: true,
    look: { hair: 'long', hairColor: 0x2a1a12, top: 0x141416, sleeves: 'short', pants: 0x2b2f38, flare: false, shoes: 0x222222 },
  },
];

export const PRESETS = {
  club:     { name: 'Клуб',     colors: [0x4a5cff, 0xb44dff, 0xff4fa3, 0xb44dff, 0x4a5cff], strobe: false },
  rock:     { name: 'Рок',      colors: [0xff2a2a, 0xff7a1a, 0xffd04a, 0xff7a1a, 0xff2a2a], strobe: true },
  acoustic: { name: 'Акустика', colors: [0xffc46b, 0xffe2a8, 0xfff1d6, 0xffe2a8, 0xffc46b], strobe: false },
};

const SKIN = 0xf0c9a8;
const DOWN = new THREE.Vector3(0, -1, 0);
const UP = new THREE.Vector3(0, 1, 0);
const _dir = new THREE.Vector3();
const logoTexture = new THREE.TextureLoader().load('img/logo.jpg');
logoTexture.colorSpace = THREE.SRGBColorSpace;

// Набор материалов одной модели: у каждой участницы свои экземпляры материалов,
// чтобы при выключении партии полупрозрачной становилась только она
function materialKit() {
  const list = [];
  const cache = {};
  const std = (color, extra = {}) => {
    const key = color + JSON.stringify(extra);
    if (!cache[key]) {
      cache[key] = new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.05, ...extra });
      list.push(cache[key]);
    }
    return cache[key];
  };
  const add = (m) => { list.push(m); return m; };
  return {
    list, std, add,
    metal: () => std(0xd6d6d6, { metalness: 0.9, roughness: 0.28 }),
    chrome: () => std(0xeeeeee, { metalness: 1, roughness: 0.15 }),
    black: () => std(0x111113, { roughness: 0.5 }),
    brass: () => std(0xd4a52a, { metalness: 0.9, roughness: 0.3 }),
  };
}

const mesh = (geo, mat, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  return m;
};

// ---------- Сцена ----------
export function createStage() {
  const root = new THREE.Group();     // точка привязки к поверхности
  const stage = new THREE.Group();    // масштабируется и поворачивается пользователем
  root.add(stage);
  const K = materialKit();

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.44, 40),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.001;
  stage.add(shadow);

  // Помост с окантовкой и подиум для барабанов
  const floor = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.03, 0.42), K.std(0x2a2a30, { roughness: 0.45 }));
  floor.position.y = 0.015;
  stage.add(floor);
  const decor = new THREE.Group();
  decor.add(mesh(new THREE.BoxGeometry(0.624, 0.004, 0.004), K.metal(), 0, 0.03, 0.21));
  decor.add(mesh(new THREE.BoxGeometry(0.24, 0.03, 0.16), K.std(0x1f1f26), 0, 0.045, -0.12));
  decor.add(mesh(new THREE.BoxGeometry(0.242, 0.003, 0.162), K.std(0x3c3c48), 0, 0.0605, -0.12));

  // Задник с баннером-логотипом группы, ферма с прожекторами
  decor.add(mesh(new THREE.BoxGeometry(0.62, 0.32, 0.01), K.std(0x121217), 0, 0.19, -0.205));
  const banner = mesh(new THREE.PlaneGeometry(0.13, 0.13), K.add(new THREE.MeshStandardMaterial({ map: logoTexture, roughness: 0.8 })), 0, 0.235, -0.199);
  stage.add(banner);
  [-0.31, 0.31].forEach((x) => decor.add(mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.345, 8), K.metal(), x, 0.2, 0.03)));
  decor.add(mesh(new THREE.BoxGeometry(0.64, 0.012, 0.012), K.metal(), 0, 0.37, 0.03));
  decor.add(mesh(new THREE.BoxGeometry(0.64, 0.004, 0.004), K.metal(), 0, 0.358, 0.03));

  // Аппаратура как на фото: басовый кабинет, гитарный комбик, мониторы, стойка с клавишами
  addCabinet(decor, K, -0.255, 0.03, -0.14, 0.05, 0.075, 0.032, 0.25);
  addCabinet(decor, K, -0.15, 0.03, -0.165, 0.045, 0.036, 0.024, 0.1);
  addWedge(decor, K, -0.07, 0.03, 0.175, 0.15);
  addWedge(decor, K, 0.12, 0.03, 0.175, -0.15);
  addKeyboardStand(decor, K, 0.215, 0.03, -0.125);
  mergeStatic(decor);
  stage.add(decor);

  const musicians = MUSICIANS.map((cfg) => {
    const m = createMusician(cfg);
    stage.add(m.group);
    return m;
  });

  // Прожекторы: видимые световые конусы + источники света
  const lights = musicians.map((m) => {
    const target = m.group.position.clone();
    const top = new THREE.Vector3(target.x * 0.9, 0.36, 0.03);
    const len = top.distanceTo(target);
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.2,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.055, len, 24, 1, true), coneMat);
    cone.position.copy(top).add(target).multiplyScalar(0.5);
    cone.lookAt(target);
    cone.rotateX(-Math.PI / 2);
    stage.add(cone);

    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.015, 0.024, 12), K.black());
    head.position.copy(top);
    head.lookAt(target);
    head.rotateX(Math.PI / 2);
    stage.add(head);

    const spot = new THREE.SpotLight(0xffffff, 2, 0.8, 0.45, 0.6, 1);
    spot.position.copy(top);
    spot.target = m.group;
    stage.add(spot);
    return { cone, coneMat, spot };
  });

  return { root, stage, floor, musicians, lights };
}

function addCabinet(parent, K, x, y, z, w, h, d, rotY) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  g.add(mesh(new THREE.BoxGeometry(w, h, d), K.std(0x1a1a1c, { roughness: 0.9 }), 0, h / 2, 0));
  g.add(mesh(new THREE.BoxGeometry(w * 0.86, h * 0.72, 0.002), K.std(0x3a3a3e, { roughness: 1 }), 0, h * 0.42, d / 2 + 0.001));
  g.add(mesh(new THREE.BoxGeometry(w * 0.86, h * 0.12, 0.002), K.std(0x2b2b2e), 0, h * 0.9, d / 2 + 0.001));
  for (let i = 0; i < 4; i++) {
    g.add(mesh(new THREE.CylinderGeometry(0.0016, 0.0016, 0.002, 8).rotateX(Math.PI / 2), K.metal(), -w * 0.3 + i * w * 0.12, h * 0.9, d / 2 + 0.002));
  }
  g.add(mesh(new THREE.BoxGeometry(w * 0.3, 0.0015, 0.002), K.metal(), w * 0.25, h * 0.9, d / 2 + 0.002));
  parent.add(g);
  g.updateMatrix();
  flatten(parent, g);
}

function addWedge(parent, K, x, y, z, rotY) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  const shape = new THREE.Shape();
  shape.moveTo(-0.014, 0); shape.lineTo(0.014, 0); shape.lineTo(0.008, 0.02); shape.lineTo(-0.012, 0.012); shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.045, bevelEnabled: false }).translate(0, 0, -0.0225).rotateY(Math.PI / 2);
  g.add(mesh(geo, K.std(0x18181a, { roughness: 0.9 })));
  const grille = mesh(new THREE.PlaneGeometry(0.04, 0.019), K.std(0x37373b, { roughness: 1 }), 0, 0.0161, 0.0031);
  grille.rotation.x = -1.05;
  g.add(grille);
  parent.add(g);
  g.updateMatrix();
  flatten(parent, g);
}

// Двухъярусная стойка с клавишами (как Roland за клавишницей на фото)
function addKeyboardStand(parent, K, x, y, z) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = -0.4;
  [-1, 1].forEach((s) => {
    const leg = mesh(new THREE.CylinderGeometry(0.0018, 0.0018, 0.1, 6), K.black(), s * 0.032, 0.05, 0);
    leg.rotation.z = s * 0.12;
    g.add(leg);
    g.add(mesh(new THREE.BoxGeometry(0.004, 0.003, 0.03), K.black(), s * 0.038, 0.0015, 0));
  });
  [[0.072, 0, 0], [0.098, -0.012, -0.3]].forEach(([h, dz, tilt]) => {
    const kb = new THREE.Group();
    kb.position.set(0, h, dz);
    kb.rotation.x = tilt;
    kb.add(mesh(new THREE.BoxGeometry(0.1, 0.006, 0.026), K.std(0x161618), 0, 0, 0));
    kb.add(mesh(new THREE.BoxGeometry(0.092, 0.0016, 0.012), K.std(0xf4f4f2), 0, 0.0035, 0.006));
    kb.add(mesh(new THREE.BoxGeometry(0.092, 0.002, 0.008), K.std(0x2a2a2e), 0, 0.0035, -0.007));
    kb.add(mesh(new THREE.BoxGeometry(0.016, 0.0006, 0.004), K.std(0xd02a2a, { emissive: 0x300000 }), -0.03, 0.0047, -0.007));
    g.add(kb);
    kb.updateMatrix();
    flatten(g, kb);
  });
  parent.add(g);
  g.updateMatrix();
  flatten(parent, g);
}

// Переносит меши дочерней группы в родителя с учётом её трансформации
function flatten(parent, group) {
  [...group.children].forEach((c) => {
    c.applyMatrix4(group.matrix);
    parent.add(c);
  });
  parent.remove(group);
}

// Объединение неподвижных деталей группы: один меш на материал
function mergeStatic(group) {
  const byMat = new Map();
  group.children.forEach((c) => {
    if (!c.isMesh || c.isInstancedMesh || c.children.length || c.userData.dynamic) return;
    if (!byMat.has(c.material)) byMat.set(c.material, []);
    byMat.get(c.material).push(c);
  });
  byMat.forEach((list, mat) => {
    if (list.length < 2) return;
    const geos = list.map((m) => {
      m.updateMatrix();
      let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      g.applyMatrix4(m.matrix);
      const clean = new THREE.BufferGeometry();
      ['position', 'normal', 'uv'].forEach((a) => clean.setAttribute(a, g.getAttribute(a)));
      return clean;
    });
    const merged = mergeGeometries(geos, false);
    if (!merged) return;
    list.forEach((m) => { group.remove(m); m.geometry.dispose(); });
    group.add(new THREE.Mesh(merged, mat));
  });
}

// ---------- Фигура участницы ----------
const HIP_Y = 0.088;      // высота тазобедренного сустава стоящей фигуры
const UPPER = 0.028;      // плечо
const FORE = 0.026;       // предплечье
const STICK = 0.034;      // барабанная палочка

function createPerson(look, K, seated) {
  const root = new THREE.Group();
  const skin = K.std(SKIN, { roughness: 0.75 });
  const top = K.std(look.top, { roughness: look.lace ? 0.95 : 0.8 });
  const pants = K.std(look.pants, { roughness: 0.95 });
  const shoes = K.std(look.shoes, { roughness: 0.7 });
  const hairMat = K.std(look.hairColor, { roughness: 0.85, side: THREE.DoubleSide });
  const sleeveMat = look.sleeves === 'long' ? top : skin;

  const hipY = seated ? 0.05 : HIP_Y;

  // Ноги: бедро и голень с коленным шарниром; широкие джинсы, у клавишницы клёш
  const legs = [-1, 1].map((side) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.0085, hipY, 0);
    hip.add(mesh(new THREE.CylinderGeometry(0.0078, 0.0068, 0.04, 10), pants, 0, -0.02, 0));
    const knee = new THREE.Group();
    knee.position.y = -0.04;
    knee.add(mesh(new THREE.CylinderGeometry(0.0068, look.flare ? 0.0098 : 0.0074, 0.04, 10), pants, 0, -0.02, 0));
    const shoe = mesh(new THREE.BoxGeometry(0.0105, 0.0065, 0.022), shoes, 0, -0.0425, 0.004);
    knee.add(shoe);
    knee.add(mesh(new THREE.BoxGeometry(0.0108, 0.0016, 0.0224), K.std(0xffffff, { roughness: 0.6 }), 0, -0.0455, 0.004));
    hip.add(knee);
    root.add(hip);
    return { hip, knee };
  });
  if (seated) legs.forEach((l, i) => {
    l.hip.rotation.x = -Math.PI / 2 + 0.05;
    l.hip.rotation.z = (i ? -1 : 1) * 0.18;
    l.knee.rotation.x = Math.PI / 2 - 0.05;
  });

  // Корпус: таз, торс по профилю (LatheGeometry), шея
  const upper = new THREE.Group();
  upper.position.y = hipY;
  root.add(upper);
  upper.add(mesh(new THREE.CylinderGeometry(0.0145, 0.0165, 0.016, 14), pants, 0, 0.0, 0));
  const profile = [[0.0001, 0.004], [0.0146, 0.004], [0.0126, 0.016], [0.0124, 0.021], [0.0148, 0.03], [0.016, 0.037], [0.0158, 0.043], [0.011, 0.0485], [0.0001, 0.0495]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const torso = mesh(new THREE.LatheGeometry(profile, 16), top);
  torso.scale.z = 0.72;
  upper.add(torso);
  if (look.vest) {
    // жилет поверх рубашки: оболочка с разрезом спереди
    const vp = profile.slice(1, 7).map((v) => new THREE.Vector2(v.x * 1.07, v.y));
    const vest = mesh(new THREE.LatheGeometry(vp, 16, 0.32, Math.PI * 2 - 0.64), K.std(look.vest, { roughness: 0.7, side: THREE.DoubleSide }));
    vest.scale.z = 0.74;
    upper.add(vest);
    upper.add(mesh(new THREE.BoxGeometry(0.0055, 0.006, 0.004), top, 0, 0.046, 0.009)); // воротник
  }
  if (look.lace) {
    // кружевная фактура: мелкий светлый узор поверх чёрного верха
    const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0007, 4, 3), K.std(0x34343a, { roughness: 1 }), 18);
    const mm = new THREE.Matrix4();
    for (let i = 0; i < 18; i++) {
      const a = -0.9 + (i % 6) * 0.36, y = 0.024 + Math.floor(i / 6) * 0.007;
      mm.makeTranslation(Math.sin(a) * 0.0152, y, Math.cos(a) * 0.0152 * 0.72);
      dots.setMatrixAt(i, mm);
    }
    upper.add(dots);
  }
  upper.add(mesh(new THREE.CylinderGeometry(0.0042, 0.0046, 0.01, 8), skin, 0, 0.052, 0));

  // Голова: лицо, глаза, брови, рот (рот открывается у вокалистки), волосы
  const head = new THREE.Group();
  head.position.y = 0.056;
  upper.add(head);
  const skull = mesh(new THREE.SphereGeometry(0.0122, 18, 14), skin, 0, 0.0115, 0);
  skull.scale.set(0.92, 1.08, 0.98);
  head.add(skull);
  const eyeMat = K.std(0x2a1d18, { roughness: 0.3 });
  [-1, 1].forEach((s) => {
    head.add(mesh(new THREE.SphereGeometry(0.0014, 6, 5), eyeMat, s * 0.0043, 0.0125, 0.0108));
    head.add(mesh(new THREE.BoxGeometry(0.0042, 0.0007, 0.0012), hairMat, s * 0.0043, 0.0152, 0.0109));
  });
  head.add(mesh(new THREE.SphereGeometry(0.0013, 5, 4), skin, 0, 0.01, 0.0122)); // нос
  const mouth = mesh(new THREE.SphereGeometry(0.0022, 8, 6), K.std(0x8a3434, { roughness: 0.5 }), 0, 0.0062, 0.0108);
  mouth.scale.set(1, 0.35, 0.4);
  mouth.userData.dynamic = true;
  head.add(mouth);
  buildHair(head, look.hair, hairMat);

  // Руки: плечевой шарнир -> плечо -> локоть -> предплечье -> кисть
  const arms = [-1, 1].map((side) => {
    const sh = new THREE.Group();
    sh.position.set(side * 0.0185, 0.0415, 0);
    sh.add(mesh(new THREE.SphereGeometry(0.0055, 10, 8), sleeveMat === skin ? top : sleeveMat, 0, 0, 0));
    sh.add(mesh(new THREE.CylinderGeometry(0.0046, 0.0041, UPPER, 8), look.sleeves === 'short' ? top : sleeveMat, 0, -UPPER / 2, 0));
    if (look.sleeves === 'short') sh.children[1].scale.y = 0.55, sh.children[1].position.y = -UPPER * 0.27,
      sh.add(mesh(new THREE.CylinderGeometry(0.0037, 0.0036, UPPER * 0.5, 8), skin, 0, -UPPER * 0.75, 0));
    const el = new THREE.Group();
    el.position.y = -UPPER;
    el.add(mesh(new THREE.CylinderGeometry(0.0036, 0.003, FORE, 8), sleeveMat, 0, -FORE / 2, 0));
    const hand = new THREE.Group();
    hand.position.y = -FORE;
    const palm = mesh(new THREE.SphereGeometry(0.0038, 8, 6), skin, 0, -0.003, 0);
    palm.scale.set(0.8, 1.2, 0.55);
    hand.add(palm);
    el.add(hand);
    sh.add(el);
    upper.add(sh);
    return { side, sh, el, hand };
  });

  // Неподвижные детали головы и ног объединяем по материалам
  mergeStatic(head);
  legs.forEach((l) => mergeStatic(l.knee));
  return { root, upper, head, mouth, arms, legs };
}

function buildHair(head, style, mat) {
  const c = 0.0115; // центр головы
  // макушка
  const cap = mesh(new THREE.SphereGeometry(0.0134, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.44), mat, 0, c + 0.0009, -0.0004);
  cap.scale.set(0.94, 1.08, 1.0);
  head.add(cap);
  // боковая и задняя часть причёски (без лица)
  const shellLen = style === 'bob' ? 0.68 : 0.6;
  const shell = mesh(new THREE.SphereGeometry(0.0138, 18, 10, Math.PI / 2 + 1.05, Math.PI * 2 - 2.1, Math.PI * 0.3, Math.PI * shellLen - Math.PI * 0.3), mat, 0, c + 0.0005, -0.0005);
  shell.scale.set(0.95, 1.08, 1.0);
  head.add(shell);

  if (style === 'bob') {
    // каре до подбородка и чёлка
    const fringe = mesh(new THREE.BoxGeometry(0.019, 0.0045, 0.004), mat, 0, c + 0.0085, 0.0105);
    fringe.rotation.x = -0.35;
    head.add(fringe);
    return;
  }
  // длинные волосы: полуцилиндр-«накидка» сзади и пряди по бокам лица
  const len = style === 'shoulder' ? 0.024 : 0.046;
  const back = mesh(new THREE.CylinderGeometry(0.0128, 0.0158, len, 16, 1, true, Math.PI - 1.75, 3.5), mat, 0, c - len / 2 + 0.002, -0.0025);
  back.scale.z = 0.78;
  head.add(back);
  [-1, 1].forEach((s) => {
    const strand = mesh(new THREE.BoxGeometry(0.0035, len * 0.75, 0.0045), mat, s * 0.0118, c - len * 0.32, 0.0045);
    strand.rotation.z = s * 0.08;
    head.add(strand);
  });
  const fringe = mesh(new THREE.BoxGeometry(0.0165, 0.004, 0.0035), mat, 0.002, c + 0.0092, 0.0102);
  fringe.rotation.set(-0.4, 0, -0.18);
  head.add(fringe);
}

// Решение двухзвенной инверсной кинематики (плечо + предплечье) в системе координат корпуса.
// target — куда должна прийти кисть, pole — в какую сторону сгибается локоть.
const _d = new THREE.Vector3(), _p = new THREE.Vector3(), _u = new THREE.Vector3(),
  _e = new THREE.Vector3(), _f = new THREE.Vector3(), _q = new THREE.Quaternion();
function solveArm(arm, target, pole) {
  const S = arm.sh.position;
  _d.subVectors(target, S);
  const L = THREE.MathUtils.clamp(_d.length(), 0.006, UPPER + FORE - 0.0005);
  _d.normalize();
  const cosA = (UPPER * UPPER + L * L - FORE * FORE) / (2 * UPPER * L);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  _p.subVectors(pole, S);
  _p.addScaledVector(_d, -_p.dot(_d));
  if (_p.lengthSq() < 1e-10) _p.set(0, -1, 0);
  _p.normalize();
  _u.copy(_d).multiplyScalar(cosA).addScaledVector(_p, sinA).normalize();
  arm.sh.quaternion.setFromUnitVectors(DOWN, _u);
  _e.copy(S).addScaledVector(_u, UPPER);
  _f.copy(S).addScaledVector(_d, L).sub(_e).normalize();
  arm.wrist = (arm.wrist || new THREE.Vector3()).copy(_e).addScaledVector(_f, FORE);
  _q.copy(arm.sh.quaternion).invert();
  _f.applyQuaternion(_q);
  arm.el.quaternion.setFromUnitVectors(DOWN, _f);
}

// ---------- Инструменты ----------
// Корпус электрогитары в стиле «стратокастер»: контур задаётся кривыми, затем выдавливается
function guitarShape(scale, bass) {
  const s = new THREE.Shape();
  const k = bass ? 1.1 : 1;
  s.moveTo(0, -0.5);
  s.bezierCurveTo(0.3 * k, -0.52, 0.47 * k, -0.4, 0.44 * k, -0.18);
  s.bezierCurveTo(0.42 * k, -0.04, 0.3 * k, 0.0, 0.33 * k, 0.16);
  s.bezierCurveTo(0.36 * k, 0.34, 0.33 * k, 0.5, 0.25 * k, 0.48);
  s.bezierCurveTo(0.18 * k, 0.46, 0.16, 0.3, 0.09, 0.27);
  s.lineTo(-0.09, 0.27);
  s.bezierCurveTo(-0.16, 0.36, -0.22 * k, 0.62, -0.3 * k, 0.6);
  s.bezierCurveTo(-0.38 * k, 0.57, -0.36 * k, 0.32, -0.33 * k, 0.16);
  s.bezierCurveTo(-0.3 * k, 0.0, -0.42 * k, -0.04, -0.44 * k, -0.18);
  s.bezierCurveTo(-0.47 * k, -0.4, -0.3 * k, -0.52, 0, -0.5);
  return s;
}

function buildGuitar(K, bass) {
  const g = new THREE.Group();
  const L = bass ? 0.045 : 0.041;            // длина корпуса, м
  const depth = 0.0042;
  const bodyMat = bass ? K.std(0xc41630, { roughness: 0.25, metalness: 0.15 }) : K.std(0x9fd6dc, { roughness: 0.25, metalness: 0.1 });
  const guardMat = bass ? K.std(0x141414, { roughness: 0.35 }) : K.std(0xf6f6f2, { roughness: 0.4 });
  const body = new THREE.ExtrudeGeometry(guitarShape(1, bass), { depth: 0.11, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 10 });
  body.scale(L, L, depth / 0.15);
  g.add(mesh(body, bodyMat));
  // накладка (пикгард): уменьшенный контур поверх деки
  const guard = new THREE.ShapeGeometry(guitarShape(1, bass), 8);
  guard.scale(L * 0.8, L * 0.8, 1).translate(-0.0012, 0.0016, 0);
  g.add(mesh(guard, guardMat, 0, 0, depth + 0.0003));
  // звукосниматели, бридж, ручки
  const pickups = bass ? [-0.004, 0.006] : [-0.007, 0.0, 0.007];
  pickups.forEach((y, i) => g.add(mesh(new THREE.BoxGeometry(bass ? 0.008 : 0.0062, 0.0016, 0.0009), bass ? K.black() : K.std(0xf8f8f4), (i % 2 ? 0.0006 : -0.0006), y, depth + 0.0008)));
  g.add(mesh(new THREE.BoxGeometry(0.0075, 0.0025, 0.001), K.chrome(), 0, -0.0135, depth + 0.0008));
  [[0.009, -0.009], [0.0115, -0.0125], [0.0135, -0.0155]].forEach(([x, y]) =>
    g.add(mesh(new THREE.CylinderGeometry(0.0011, 0.0011, 0.0012, 10).rotateX(Math.PI / 2), K.chrome(), x, y, depth + 0.0009)));
  // гриф с накладкой, ладами и головкой
  const neckLen = bass ? 0.07 : 0.05;
  const neckW = bass ? 0.0042 : 0.0044;
  const y0 = 0.27 * L;
  g.add(mesh(new THREE.BoxGeometry(neckW, neckLen, 0.0022), K.std(0xd9b27a, { roughness: 0.6 }), 0, y0 + neckLen / 2, depth * 0.62));
  g.add(mesh(new THREE.BoxGeometry(neckW * 0.98, neckLen, 0.0006), K.std(0x3a2418, { roughness: 0.7 }), 0, y0 + neckLen / 2, depth * 0.62 + 0.0014));
  const head = new THREE.Shape();
  head.moveTo(-neckW / 2, 0); head.lineTo(neckW / 2, 0); head.lineTo(neckW * 0.9, 0.006); head.lineTo(neckW * 0.75, bass ? 0.017 : 0.014);
  head.lineTo(-neckW * 0.15, bass ? 0.016 : 0.0135); head.lineTo(-neckW * 0.6, 0.004); head.closePath();
  const headGeo = new THREE.ExtrudeGeometry(head, { depth: 0.0014, bevelEnabled: false });
  g.add(mesh(headGeo, bass ? K.std(0xd9b27a, { roughness: 0.6 }) : bodyMat, 0, y0 + neckLen, depth * 0.62 - 0.0006));
  const nFrets = bass ? 14 : 16;
  const frets = new THREE.InstancedMesh(new THREE.BoxGeometry(neckW, 0.00035, 0.0004), K.chrome(), nFrets);
  const nTun = bass ? 4 : 6;
  const tuners = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0007, 0.0007, 0.002, 6).rotateX(Math.PI / 2), K.chrome(), nTun);
  const mm = new THREE.Matrix4();
  for (let i = 0; i < nFrets; i++) {
    const y = y0 + neckLen - neckLen * (1 - Math.pow(2, -(i + 1) / 12)) * 1.6;
    mm.makeTranslation(0, y, depth * 0.62 + 0.0018);
    frets.setMatrixAt(i, mm);
  }
  for (let i = 0; i < nTun; i++) {
    mm.makeTranslation(neckW * 0.5 - (bass ? 0.0012 : 0.0002) - i * 0.0002, y0 + neckLen + 0.003 + i * (bass ? 0.0035 : 0.0018), depth * 0.62 + 0.0016);
    tuners.setMatrixAt(i, mm);
  }
  g.add(frets, tuners);
  // струны (линии от бриджа до головки)
  const pts = [];
  const nStr = bass ? 4 : 6;
  for (let i = 0; i < nStr; i++) {
    const x = (i - (nStr - 1) / 2) * (neckW * 0.75 / (nStr - 1));
    pts.push(x * 1.3, -0.0135, depth + 0.0014, x, y0 + neckLen + 0.002, depth * 0.62 + 0.002);
  }
  const strGeo = new THREE.BufferGeometry();
  strGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  g.add(new THREE.LineSegments(strGeo, K.add(new THREE.LineBasicMaterial({ color: 0xdedede }))));
  mergeStatic(g);

  return {
    group: g, depth, neckStart: y0, neckLen,
    strap: [new THREE.Vector3(-0.30 * L, 0.6 * L, depth / 2), new THREE.Vector3(0, -0.5 * L, depth / 2)],
  };
}

// Кейтар (клавишный инструмент на ремне, как у клавишницы на фото)
function buildKeytar(K) {
  const g = new THREE.Group();
  const red = K.std(0xd01f2f, { roughness: 0.3, metalness: 0.1 });
  const s = new THREE.Shape();
  s.moveTo(-0.04, -0.006);
  s.lineTo(0.035, -0.012);
  s.quadraticCurveTo(0.05, -0.012, 0.05, 0.0);
  s.lineTo(0.047, 0.012);
  s.lineTo(0.0, 0.011);
  s.lineTo(-0.014, 0.004);
  s.lineTo(-0.06, 0.006);
  s.quadraticCurveTo(-0.066, 0.002, -0.062, -0.003);
  s.closePath();
  const depth = 0.0055;
  g.add(mesh(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.0008, bevelSize: 0.0008, bevelSegments: 1, curveSegments: 8 }), red));
  // клавиатура: белые и чёрные клавиши (InstancedMesh — один вызов отрисовки на тип)
  const nWhite = 18, kw = 0.0026, x0 = -0.004;
  const white = new THREE.InstancedMesh(new THREE.BoxGeometry(kw * 0.9, 0.012, 0.0014), K.std(0xf7f7f4, { roughness: 0.4 }), nWhite);
  const blackKeys = [];
  const mm = new THREE.Matrix4();
  for (let i = 0; i < nWhite; i++) {
    mm.makeTranslation(x0 + i * kw, -0.0015, depth + 0.0012);
    white.setMatrixAt(i, mm);
    if ([0, 1, 3, 4, 5].includes(i % 7) && i < nWhite - 1) blackKeys.push(x0 + i * kw + kw / 2);
  }
  const black = new THREE.InstancedMesh(new THREE.BoxGeometry(kw * 0.55, 0.0075, 0.0016), K.std(0x111111, { roughness: 0.4 }), blackKeys.length);
  blackKeys.forEach((x, i) => { mm.makeTranslation(x, 0.001, depth + 0.0022); black.setMatrixAt(i, mm); });
  g.add(white, black);
  // ручка-гриф с ленточным контроллером и кнопками, дисплей
  g.add(mesh(new THREE.BoxGeometry(0.03, 0.0035, 0.0008), K.std(0x2a2a2e), -0.043, 0.0042, depth + 0.0009));
  [0, 1, 2].forEach((i) => g.add(mesh(new THREE.CylinderGeometry(0.0007, 0.0007, 0.0012, 8).rotateX(Math.PI / 2), K.std(0xf2f2f2), -0.026 + i * 0.003, -0.0015, depth + 0.001)));
  g.add(mesh(new THREE.BoxGeometry(0.009, 0.004, 0.0006), K.std(0x0a2a3a, { emissive: 0x0a4a6a, emissiveIntensity: 0.6 }), 0.03, 0.0075, depth + 0.0009));
  mergeStatic(g);
  return {
    group: g, depth, keysFrom: x0, keysTo: x0 + (nWhite - 1) * kw,
    strap: [new THREE.Vector3(-0.058, 0.004, depth / 2), new THREE.Vector3(0.048, 0.0, depth / 2)],
  };
}

// Микрофон в руке вокалистки
function buildMic(K) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.0019, 0.0013, 0.013, 10), K.black(), 0, -0.006, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.0024, 0.002, 0.0015, 10), K.chrome(), 0, -0.0125, 0));
  const grille = mesh(new THREE.SphereGeometry(0.0031, 12, 8), K.std(0x9a9a9e, { metalness: 0.8, roughness: 0.45 }), 0, -0.0155, 0);
  g.add(grille);
  mergeStatic(g);
  return g;
}

// Ударная установка (зелёная, как на фото) с логотипом группы на рабочем пластике бочки
function buildDrumKit(K) {
  const kit = new THREE.Group();
  const shell = K.std(0x1d6a4c, { roughness: 0.25, metalness: 0.35 });
  const head = K.std(0xf1efe8, { roughness: 0.8 });
  const chrome = K.chrome();
  const brass = K.brass();
  const blk = K.black();
  const anchors = {};

  const drum = (r, h, x, y, z, tiltX, tiltZ = 0, horizontal = false) => {
    const d = new THREE.Group();
    d.position.set(x, y, z);
    d.add(mesh(new THREE.CylinderGeometry(r, r, h, 24, 1, true), shell));
    [h / 2, -h / 2].forEach((yy) => {
      d.add(mesh(new THREE.TorusGeometry(r, 0.0011, 5, 24).rotateX(Math.PI / 2), chrome, 0, yy, 0));
      d.add(mesh(new THREE.CircleGeometry(r * 0.99, 24).rotateX(yy > 0 ? -Math.PI / 2 : Math.PI / 2), head, 0, yy, 0));
    });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      d.add(mesh(new THREE.BoxGeometry(0.0016, h * 0.5, 0.0016), chrome, Math.sin(a) * (r + 0.0008), 0, Math.cos(a) * (r + 0.0008)));
    }
    if (horizontal) d.rotation.x = Math.PI / 2;
    else d.rotation.set(tiltX, 0, tiltZ);
    kit.add(d);
    d.updateMatrix();
    flatten(kit, d);
  };
  const cymbal = (r, x, y, z, tiltX, tiltZ, standH) => {
    const c = new THREE.Group();
    c.position.set(x, y, z);
    const geo = new THREE.ConeGeometry(r, 0.0035, 28, 1, true).translate(0, -0.0012, 0);
    c.add(mesh(geo, brass));
    c.add(mesh(new THREE.SphereGeometry(r * 0.14, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), brass, 0, 0.0004, 0));
    c.rotation.set(tiltX, 0, tiltZ);
    kit.add(c);
    c.updateMatrix();
    flatten(kit, c);
    kit.add(mesh(new THREE.CylinderGeometry(0.0011, 0.0011, standH, 6), chrome, x, y - standH / 2, z));
    tripod(x, z, 0.012);
  };
  const tripod = (x, z, spread) => {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      const leg = mesh(new THREE.CylinderGeometry(0.0008, 0.0008, spread * 1.3, 5), chrome, x + Math.sin(a) * spread * 0.45, spread * 0.4, z + Math.cos(a) * spread * 0.45);
      leg.rotation.set(Math.cos(a) * 0.9, 0, -Math.sin(a) * 0.9);
      kit.add(leg);
    }
  };

  // бочка лежит на боку, рабочий пластик смотрит в зал
  drum(0.029, 0.036, 0, 0.0295, 0.07, 0, 0, true);
  kit.add(mesh(new THREE.CircleGeometry(0.0285, 32), K.add(new THREE.MeshStandardMaterial({ map: logoTexture, roughness: 0.8 })), 0, 0.0295, 0.0885));
  kit.add(mesh(new THREE.BoxGeometry(0.002, 0.012, 0.002), chrome, -0.02, 0.006, 0.085));
  kit.add(mesh(new THREE.BoxGeometry(0.002, 0.012, 0.002), chrome, 0.02, 0.006, 0.085));
  // педаль бочки и колотушка (колотушка подвижна)
  kit.add(mesh(new THREE.BoxGeometry(0.009, 0.0015, 0.022), blk, 0.008, 0.002, 0.04));
  const beater = new THREE.Group();
  beater.position.set(0.008, 0.004, 0.05);
  beater.add(mesh(new THREE.CylinderGeometry(0.0006, 0.0006, 0.022, 5), chrome, 0, 0.011, 0));
  beater.add(mesh(new THREE.SphereGeometry(0.0028, 8, 6), K.std(0xf4f4f4), 0, 0.022, 0));
  beater.userData.dynamic = true;
  kit.add(beater);

  drum(0.0165, 0.0115, -0.022, 0.06, 0.034, -0.18, 0.12);                // малый барабан
  kit.add(mesh(new THREE.CylinderGeometry(0.0011, 0.0011, 0.05, 6), chrome, -0.022, 0.027, 0.034));
  tripod(-0.022, 0.034, 0.012);
  anchors.snare = new THREE.Vector3(-0.02, 0.066, 0.032);
  drum(0.0145, 0.014, -0.006, 0.08, 0.064, -0.55, 0.15);                 // альт-том на бочке
  drum(0.0145, 0.014, 0.024, 0.078, 0.064, -0.55, -0.2);                  // том
  kit.add(mesh(new THREE.CylinderGeometry(0.0014, 0.0014, 0.02, 6), chrome, 0.009, 0.065, 0.07));
  anchors.tom = new THREE.Vector3(0.022, 0.086, 0.058);
  drum(0.0195, 0.019, 0.042, 0.042, 0.022, -0.06, -0.06);                  // напольный том
  [[0.06, 0.036], [0.042, 0.003], [0.026, 0.036]].forEach(([x, z]) =>
    kit.add(mesh(new THREE.CylinderGeometry(0.0009, 0.0009, 0.04, 5), chrome, x, 0.02, z)));
  anchors.floor = new THREE.Vector3(0.042, 0.054, 0.02);

  cymbal(0.017, -0.048, 0.074, 0.03, -0.05, 0, 0.074);                  // хай-хэт (две тарелки)
  kit.add(mesh(new THREE.ConeGeometry(0.017, 0.003, 28, 1, true).rotateX(Math.PI), brass, -0.048, 0.0695, 0.03));
  anchors.hihat = new THREE.Vector3(-0.043, 0.078, 0.034);
  cymbal(0.022, -0.042, 0.114, 0.07, -0.35, 0.2, 0.114);                   // крэш
  anchors.crash = new THREE.Vector3(-0.036, 0.12, 0.062);
  cymbal(0.025, 0.06, 0.097, 0.055, -0.3, -0.25, 0.097);                  // райд
  anchors.ride = new THREE.Vector3(0.052, 0.102, 0.05);

  // стул барабанщицы
  kit.add(mesh(new THREE.CylinderGeometry(0.014, 0.013, 0.007, 16), blk, 0, 0.044, -0.004));
  kit.add(mesh(new THREE.CylinderGeometry(0.0015, 0.0015, 0.04, 6), chrome, 0, 0.022, -0.004));
  tripod(0, -0.004, 0.016);

  mergeStatic(kit);
  return { kit, beater, anchors };
}

// Ремень инструмента: трубка от крепления на корпусе через левое плечо за спину
function addStrap(K, upper, inst, side = -1) {
  inst.group.updateMatrix();
  const a = inst.strap[0].clone().applyMatrix4(inst.group.matrix);
  const b = inst.strap[1].clone().applyMatrix4(inst.group.matrix);
  const curve = new THREE.CatmullRomCurve3([
    a,
    new THREE.Vector3(side * 0.012, 0.047, 0.008),
    new THREE.Vector3(side * 0.006, 0.05, -0.006),
    new THREE.Vector3(-side * 0.01, 0.02, -0.012),
    new THREE.Vector3(-side * 0.014, 0.0, -0.002),
    b,
  ]);
  upper.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.0012, 4, false), K.std(0x141414, { roughness: 0.9 })));
}

// ---------- Сборка участницы ----------
function createMusician(cfg) {
  const K = materialKit();
  const group = new THREE.Group();
  group.position.set(...cfg.pos);
  group.rotation.y = cfg.rotY || 0;
  group.userData.track = cfg.track;

  const person = createPerson(cfg.look, K, !!cfg.seated);
  group.add(person.root);
  const m = {
    track: cfg.track, label: cfg.label, group, person, materials: K.list, active: true,
    phase: Math.random() * 6, rig: {},
  };

  if (cfg.track === 'guitar' || cfg.track === 'bass') {
    const bass = cfg.track === 'bass';
    const inst = buildGuitar(K, bass);
    inst.group.position.set(0.004, bass ? -0.012 : -0.006, 0.0175);
    inst.group.rotation.set(-0.12, 0.12, bass ? 1.05 : 1.12);
    person.upper.add(inst.group);
    addStrap(K, person.upper, inst);
    m.rig.inst = inst;
  } else if (cfg.track === 'keys') {
    const inst = buildKeytar(K);
    inst.group.position.set(0.004, 0.0, 0.021);
    inst.group.rotation.set(-1.0, 0.0, -0.32, 'ZYX');
    person.upper.add(inst.group);
    addStrap(K, person.upper, inst);
    m.rig.inst = inst;
  } else if (cfg.track === 'vocal') {
    const mic = buildMic(K);
    person.arms[1].hand.add(mic);
    m.rig.mic = mic;
  } else if (cfg.track === 'drums') {
    const d = buildDrumKit(K);
    group.add(d.kit);
    m.rig.kit = d;
    // палочки: каждый кадр направляются от кисти к точке удара (см. playPose)
    m.rig.sticks = person.arms.map(() => {
      const stick = mesh(new THREE.CylinderGeometry(0.00055, 0.0009, STICK, 5).translate(0, STICK / 2, 0), K.std(0xe4cfa2, { roughness: 0.7 }));
      person.upper.add(stick);
      return stick;
    });
  }

  // Увеличенная невидимая область нажатия: в AR по маленькой фигуре трудно попасть
  const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.2, 8), new THREE.MeshBasicMaterial());
  hit.position.y = cfg.seated ? 0.07 : 0.1;
  hit.visible = false;
  hit.userData.track = cfg.track;
  group.add(hit);
  m.hit = hit;

  // исходная поза до первой ноты
  poseIdle(m, 0);
  return m;
}

// Выключенная партия — полупрозрачная неподвижная фигура
export function setMusicianActive(m, active) {
  m.active = active;
  m.materials.forEach((mat) => {
    mat.transparent = !active;
    mat.opacity = active ? 1 : 0.3;
    mat.needsUpdate = true;
  });
}

// Ближайшие ноты партии относительно позиции pos (ноты отсортированы по времени).
// Для ударных элемент — [время, тип]: 0 бочка, 1 малый барабан, 2 тарелки и томы.
export function sinceLastNote(list, pos, isDrums = false) {
  let lo = 0, hi = list.length - 1, idx = -1;
  const at = (i) => (isDrums ? list[i][0] : list[i]);
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (at(mid) <= pos) { idx = mid; lo = mid + 1; } else hi = mid - 1;
  }
  const next = idx + 1 < list.length ? at(idx + 1) - pos : 99;
  if (idx < 0) return { dt: 99, next, kind: 0, index: 0 };
  return { dt: pos - at(idx), next, kind: isDrums ? list[idx][1] : 0, index: idx };
}

// Поёт ли вокалистка в момент pos (интервалы фраз из партии вокала)
function inSpan(spans, pos) {
  let lo = 0, hi = spans.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (spans[mid][1] < pos) lo = mid + 1;
    else if (spans[mid][0] > pos) hi = mid - 1;
    else return true;
  }
  return false;
}

const _t = new THREE.Vector3(), _pole = new THREE.Vector3(), _m4 = new THREE.Matrix4();
const smooth = (x) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };

// точка в системе координат инструмента -> система корпуса
function instPoint(inst, x, y, z) {
  inst.group.updateMatrix();
  return _t.set(x, y, z).applyMatrix4(inst.group.matrix);
}
// точка в системе фигуры (для ударной установки) -> система корпуса
function groupToUpper(m, p) {
  m.person.upper.updateMatrix();
  _m4.copy(m.person.upper.matrix).invert();
  return _t.copy(p).applyMatrix4(_m4);
}
function pole(arm, x, y, z) { return _pole.set(arm.sh.position.x + x * arm.side, arm.sh.position.y + y, z); }

// Поза в паузе: руки на инструменте, лёгкое дыхание
function poseIdle(m, time) {
  const P = m.person;
  const breath = Math.sin(time * 2 + m.phase) * 0.002;
  P.upper.rotation.set(0, 0, 0);
  P.upper.position.y = (m.track === 'drums' ? 0.05 : HIP_Y) + breath * 0.2;
  playPose(m, { dt: 9, next: 9, index: 0, kind: 0 }, time, 0, false);
}

// Основная анимация. Если есть ноты из проекта записи (notes.json),
// удары, щипки, нажатия клавиш и пение совпадают с нотами партии; иначе — покачивание по громкости.
export function animateMusicians(musicians, time, level, notes, pos) {
  const beat = pos >= 0 ? pos * 2 : time * 2;          // 120 ударов в минуту = 2 доли в секунду
  musicians.forEach((m) => {
    if (!m.active) { poseIdle(m, time); return; }
    const list = notes && notes[m.track];
    if (list && pos >= 0) {
      const h = sinceLastNote(list, pos, m.track === 'drums');
      playPose(m, h, time, beat, true, notes, pos);
    } else {
      const fake = { dt: (beat % 1) / 2, next: (1 - (beat % 1)) / 2, index: Math.floor(beat), kind: Math.floor(beat) % 2 };
      playPose(m, fake, time, beat, level > 0.02, notes, -1, level);
    }
  });
}

function playPose(m, h, time, beat, playing, notes, pos = -1) {
  const P = m.person;
  const [L, R] = P.arms;
  const hit = Math.exp(-h.dt * 16);                    // 1 в момент ноты, затем быстро спадает
  const bphase = beat % 1;
  const nod = playing ? Math.exp(-bphase * 5) : 0;     // кивок на каждую долю
  const sway = playing ? Math.sin(beat * Math.PI) : 0; // покачивание раз в две доли
  P.head.rotation.set(0.12 * nod - 0.03, 0, sway * 0.05);

  if (m.track === 'guitar' || m.track === 'bass') {
    const inst = m.rig.inst;
    const bass = m.track === 'bass';
    P.upper.rotation.set(0.04 + 0.03 * hit, sway * 0.03, sway * 0.05);
    inst.group.rotation.z = (bass ? 1.05 : 1.12) + 0.03 * hit;
    // правая рука: удар по струнам вниз-вверх (гитара) или щипок (бас)
    const dir = h.index % 2 ? 1 : -1;
    const s = playing ? dir * (1 - 2 * Math.exp(-h.dt * 14)) : 0;
    const amp = bass ? 0.0025 : 0.0055;
    solveArm(R, instPoint(inst, 0.007 + s * amp, -0.004 + (bass ? 0.004 : 0), inst.depth + 0.006), pole(R, 0.03, -0.01, -0.02));
    // левая рука на грифе: позиция аккорда меняется каждые 4 ноты
    const chord = playing ? [0.3, 0.45, 0.2, 0.6][Math.floor(h.index / 4) % 4] : 0.3;
    const fy = inst.neckStart + inst.neckLen * (0.95 - chord * 0.8);
    solveArm(L, instPoint(inst, -0.004, fy, inst.depth * 0.4), pole(L, 0.02, -0.02, -0.01));
    P.upper.position.y = HIP_Y - 0.0012 * nod;
  } else if (m.track === 'keys') {
    const inst = m.rig.inst;
    P.upper.rotation.set(0.03, sway * 0.05, sway * 0.06);
    // правая рука бегает по клавишам: позиция зависит от ноты, нажатие — по времени ноты
    const k = playing ? ((h.index * 5) % 11) / 10 : 0.5;
    const kx = inst.keysFrom + (inst.keysTo - inst.keysFrom) * (0.15 + 0.7 * k);
    solveArm(R, instPoint(inst, kx, 0.009, inst.depth + 0.007 - 0.003 * hit), pole(R, 0.03, -0.02, -0.02));
    solveArm(L, instPoint(inst, -0.048, 0.008, inst.depth * 0.6), pole(L, 0.02, -0.02, -0.015));
    P.upper.position.y = HIP_Y - 0.0015 * nod;
    P.legs.forEach((l, i) => { l.knee.rotation.x = 0.12 * nod * (i ? 1 : 0.5); l.hip.rotation.x = -0.06 * nod; });
  } else if (m.track === 'vocal') {
    const singing = playing && notes && notes.vocal_spans && pos >= 0 && inSpan(notes.vocal_spans, pos);
    // рот открывается на каждом слоге
    P.mouth.scale.y = singing ? 0.45 + 0.75 * Math.exp(-h.dt * 7) : 0.3;
    // танец: пружинка на каждую долю, покачивание бёдрами, плавный поворот
    const bounce = playing ? 0.5 - 0.5 * Math.cos(bphase * Math.PI * 2) : 0;
    P.root.position.y = -0.003 * bounce;
    P.legs.forEach((l, i) => {
      l.hip.rotation.set(-0.18 * bounce, 0, (i ? -1 : 1) * 0.03);
      l.knee.rotation.x = 0.36 * bounce;
    });
    P.upper.position.set(0.0025 * sway, HIP_Y, 0);
    P.upper.rotation.set(0.02 + 0.06 * bounce, 0, -0.07 * sway);
    P.root.rotation.y = playing ? 0.35 * Math.sin(beat * Math.PI / 8) : 0;
    P.head.rotation.x += singing ? -0.12 : 0;
    // правая рука с микрофоном: у рта во время пения, в проигрышах опущена и качается
    if (singing) solveArm(R, _t.set(0.003, 0.046, 0.022), pole(R, 0.03, -0.025, -0.005));
    else solveArm(R, _t.set(0.016, 0.008 + 0.006 * bounce, 0.016), pole(R, 0.02, 0, -0.02));
    // левая рука: жесты во время пения, в проигрыше — поднята над головой в такт
    if (!playing) solveArm(L, _t.set(-0.022, 0.0, 0.006), pole(L, 0.02, 0, -0.02));
    else if (singing) solveArm(L, _t.set(-0.028 - 0.006 * sway, 0.03 + 0.008 * Math.sin(beat * Math.PI / 2), 0.018), pole(L, 0.03, -0.02, -0.01));
    else solveArm(L, _t.set(-0.018 + 0.01 * sway, 0.095 - 0.004 * bounce, 0.006), pole(L, 0.03, 0, -0.01));
  } else if (m.track === 'drums') {
    const A = m.rig.kit.anchors;
    // какая рука и по чему бьёт: малый — левой, тарелки и томы — правой
    let right = A.ride, left = h.kind === 1 ? A.snare : A.hihat;
    if (h.kind === 2) right = h.index % 16 === 0 ? A.crash : h.index % 9 === 4 ? A.floor : h.index % 9 === 7 ? A.tom : A.ride;
    const lift = (dtLast, dtNext) => 0.013 * smooth(Math.min(dtLast, dtNext) * 7);
    const activeLeft = h.kind === 1, activeRight = h.kind === 2;
    const liftR = playing ? (activeRight ? lift(h.dt, h.next) : 0.01) : 0.012;
    const liftL = playing ? (activeLeft ? lift(h.dt, h.next) : 0.01) : 0.012;
    // кисть держится позади и выше точки удара, палочка достаёт до барабана;
    // между ударами кисть с палочкой поднимается (lift)
    [[R, right, liftR, -0.004], [L, left, liftL, 0.003]].forEach(([arm, anchor, lift, dx], i) => {
      const tip = groupToUpper(m, anchor).clone();
      tip.y += lift * 0.6;
      const wrist = tip.clone().add(_dir.set(dx, 0.001 + lift * 0.5, -0.026));
      solveArm(arm, wrist, pole(arm, 0.03, -0.02, -0.01));
      const stick = m.rig.sticks[i];
      _dir.subVectors(tip, arm.wrist).normalize();
      stick.position.copy(arm.wrist).addScaledVector(_dir, -0.006);
      stick.quaternion.setFromUnitVectors(UP, _dir);
    });
    // бочка: колотушка и правая нога
    const kick = playing && h.kind === 0 ? hit : 0;
    m.rig.kit.beater.rotation.x = 0.5 * kick - 0.2;
    P.legs[1].knee.rotation.x = Math.PI / 2 - 0.05 - 0.15 * kick;
    P.upper.rotation.set(0.12 + 0.04 * hit, 0, 0.03 * sway);
    P.upper.position.y = 0.05 + 0.0015 * kick;
  }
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
