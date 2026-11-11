/* ============================================================
   PL-1998 · 混乱协议 —— 未来废墟无尽 AI 对抗
   模块划分（对应任务文档第十节）：
   1. 基础场景初始化   2. 场景生成   3. 玩家控制器
   4. 武器系统         5. 命中判定   6. 敌人系统
   7. 波次管理         8. UI / HUD   9. 音效系统
   10. 主循环
   ============================================================ */
import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';

/* ============================================================
   1. 基础场景初始化
   ============================================================ */
const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); // 性能：DPR ≤ 2
renderer.shadowMap.enabled = true;               // 阴影：仅玩家附近开启
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x04040c);
scene.fog = new THREE.FogExp2(0x0a0e22, 0.009);  // 冷色雾效增加纵深

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 600);
camera.position.set(0, 1.7, 8);
/* 触控视角修复：欧拉角使用 YXZ（与 FPS 第一人称一致），pitch 独立 clamp，
   避免默认 XYZ 在俯仰接近 ±1.4 rad 时进入万向锁导致方向颠倒 / 翻转 */
camera.rotation.order = 'YXZ';

/* 灯光：冷色环境 + 主光 */
scene.add(new THREE.AmbientLight(0x3355aa, 0.5));
const hemi = new THREE.HemisphereLight(0x88ccff, 0x220033, 0.7);
scene.add(hemi);
const mainLight = new THREE.DirectionalLight(0x88ddff, 1.0);
mainLight.position.set(30, 60, 20);
mainLight.castShadow = true;
mainLight.shadow.mapSize.set(1024, 1024);
mainLight.shadow.camera.near = 1;
mainLight.shadow.camera.far = 160;
scene.add(mainLight);

/* PointerLockControls：第一人称 */
const controls = new PointerLockControls(camera, renderer.domElement);

/* ============================================================
   2. 场景生成（地面 / 建筑 / 粒子 / 天空 / 边界墙）
   ============================================================ */
/* ---- 地面：深色金属 + 发光网格脉冲 ---- */
const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(200, 200),
    new THREE.MeshStandardMaterial({ color: 0x0a0e1c, roughness: 0.9, metalness: 0.6 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const grid = new THREE.GridHelper(200, 50, 0x00ffff, 0x0f3a4a);
grid.material.transparent = true;
grid.material.opacity = 0.4;
grid.position.y = 0.02;
scene.add(grid);

/* ---- 扭曲建筑：随机旋转/拉伸 + 悬浮碎片，记录 AABB 供碰撞与视线遮挡 ---- */
const buildingMeshes = [];   // 用于 raycast 视线遮挡
const buildingAABBs = [];    // 用于玩家碰撞 {min, max}
const buildings = new THREE.Group();
scene.add(buildings);

function randBox(min, max) { return min + Math.random() * (max - min); }

function createBuilding(x, z, sx, sy, sz) {
    const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color().setHSL(0.55 + Math.random() * 0.15, 0.4, 0.14),
        roughness: 0.7, metalness: 0.5,
        emissive: new THREE.Color().setHSL(0.5 + Math.random() * 0.3, 0.6, 0.04)
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
    mesh.position.set(x, sy / 2 - 0.2, z);
    mesh.rotation.y = randBox(-0.5, 0.5);
    mesh.rotation.z = randBox(-0.06, 0.06); // 轻微倾斜制造"扭曲"
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    buildings.add(mesh);
    buildingMeshes.push(mesh);
    /* 旋转后的 AABB 保守放大，简化碰撞 */
    const hx = (Math.abs(Math.cos(mesh.rotation.y)) * sx + Math.abs(Math.sin(mesh.rotation.y)) * sz) / 2 + 0.6;
    const hz = (Math.abs(Math.sin(mesh.rotation.y)) * sx + Math.abs(Math.cos(mesh.rotation.y)) * sz) / 2 + 0.6;
    buildingAABBs.push({ minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz, maxY: sy });
    return mesh;
}

/* 随机散布建筑（避开出生点附近） */
for (let i = 0; i < 22; i++) {
    const x = randBox(-46, 46), z = randBox(-46, 46);
    if (Math.abs(x) < 8 && Math.abs(z) < 8) continue;
    createBuilding(x, z, randBox(4, 14), randBox(5, 30), randBox(4, 14));
}
/* 倾斜柱子 */
for (let i = 0; i < 10; i++) {
    const x = randBox(-46, 46), z = randBox(-46, 46);
    if (Math.abs(x) < 8 && Math.abs(z) < 8) continue;
    const col = new THREE.Mesh(
        new THREE.CylinderGeometry(randBox(0.5, 1.2), randBox(0.8, 1.6), randBox(6, 18), 6),
        new THREE.MeshStandardMaterial({ color: 0x223, roughness: 0.6, metalness: 0.7, emissive: 0x112233 })
    );
    col.position.set(x, 3, z);
    col.rotation.z = randBox(-0.35, 0.35);
    col.rotation.x = randBox(-0.2, 0.2);
    col.castShadow = true;
    buildings.add(col);
    buildingMeshes.push(col);
    buildingAABBs.push({ minX: x - 1.6, maxX: x + 1.6, minZ: z - 1.6, maxZ: z + 1.6, maxY: 8 });
}
/* 悬浮碎片 */
for (let i = 0; i < 26; i++) {
    const f = new THREE.Mesh(
        new THREE.BoxGeometry(randBox(0.5, 2.4), randBox(0.5, 2.4), randBox(0.5, 2.4)),
        new THREE.MeshStandardMaterial({
            color: 0x334, roughness: 0.5, metalness: 0.6,
            emissive: new THREE.Color().setHSL(Math.random(), 0.7, 0.08),
            transparent: true, opacity: 0.85
        })
    );
    f.position.set(randBox(-45, 45), randBox(8, 42), randBox(-45, 45));
    f.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    f.userData.floatSeed = Math.random() * 100;
    scene.add(f);
    f.userData.isFloating = true;
}

/* ---- 天空：渐变 + 噪点 shader，颜色缓慢流动 ---- */
const skyGeo = new THREE.SphereGeometry(450, 32, 20);
const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
        varying vec3 vPos;
        void main() {
            vPos = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
    fragmentShader: `
        varying vec3 vPos;
        uniform float uTime;
        /* 伪噪点：用正弦叠加模拟 fbm */
        float noise3(vec3 p) {
            return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        }
        void main() {
            vec3 dir = normalize(vPos);
            float t = uTime * 0.02;
            float g = 0.5 + 0.5 * sin(dir.y * 6.0 + t);
            vec3 col = mix(vec3(0.02, 0.02, 0.08), vec3(0.05, 0.1, 0.28), g);
            col += 0.05 * vec3(0.8, 0.3, 1.0) * smoothstep(0.6, 1.0, sin(dir.y * 3.0 + t * 1.5));
            float n = noise3(dir * 60.0 + uTime * 3.0);
            col += n * 0.04;
            gl_FragColor = vec4(col, 1.0);
        }`
});
scene.add(new THREE.Mesh(skyGeo, skyMat));

/* ---- 漂浮发光粒子（静态 Points） ---- */
const floatCount = 300;
const floatPos = new Float32Array(floatCount * 3);
const floatCol = new Float32Array(floatCount * 3);
for (let i = 0; i < floatCount; i++) {
    floatPos[i * 3] = randBox(-48, 48);
    floatPos[i * 3 + 1] = randBox(1, 40);
    floatPos[i * 3 + 2] = randBox(-48, 48);
    const c = new THREE.Color().setHSL(Math.random(), 0.9, 0.6);
    floatCol[i * 3] = c.r; floatCol[i * 3 + 1] = c.g; floatCol[i * 3 + 2] = c.b;
}
const floatGeo = new THREE.BufferGeometry();
floatGeo.setAttribute('position', new THREE.BufferAttribute(floatPos, 3));
floatGeo.setAttribute('color', new THREE.BufferAttribute(floatCol, 3));
const floatPts = new THREE.Points(floatGeo, new THREE.PointsMaterial({
    size: 0.35, vertexColors: true, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false
}));
scene.add(floatPts);

/* ---- 数据碎片：从天空掉落的小立方体 ---- */
const dataFragments = [];
function spawnDataFragment() {
    const frag = new THREE.Mesh(
        new THREE.BoxGeometry(0.25, 0.25, 0.25),
        new THREE.MeshBasicMaterial({ color: Math.random() < 0.5 ? 0x00ffff : 0xff00ff, transparent: true, opacity: 0.9 })
    );
    frag.position.set(randBox(-48, 48), 40, randBox(-48, 48));
    frag.userData.vy = 0;
    scene.add(frag);
    dataFragments.push(frag);
}
for (let i = 0; i < 12; i++) spawnDataFragment();

/* ---- 边界墙：100×100 闪烁墙 ---- */
const wallMat = new THREE.MeshBasicMaterial({
    color: 0x00ffff, transparent: true, opacity: 0.16, wireframe: false, side: THREE.DoubleSide
});
const wallPositions = [
    [[0, -50], 100, 30, 0], [[0, 50], 100, 30, 0],
    [[-50, 0], 30, 100, 1], [[50, 0], 30, 100, 1]
];
wallPositions.forEach(w => {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(w[1], w[2]), wallMat.clone());
    wall.position.set(w[0][0], 15, w[0][1]);
    wall.rotation.y = w[3] * Math.PI / 2;
    scene.add(wall);
    wall.userData.isWall = true;
});
const WALL_BOUND = 49; // 玩家活动边界

/* ============================================================
   9. 音效系统（Web Audio API 程序化生成，零外部文件）
   ============================================================ */
let actx = null;
function initAudio() {
    if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
}
/* 振荡器音 */
function tone(freq, dur, type, vol, slideTo, delayTime) {
    if (!actx) return;
    const t0 = actx.currentTime + (delayTime || 0);
    const o = actx.createOscillator();
    const g = actx.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(vol || 0.2, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(actx.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
}
/* 噪声音（带滤波） */
function noiseBurst(dur, vol, filterFreq, delayTime) {
    if (!actx) return;
    const t0 = actx.currentTime + (delayTime || 0);
    const len = Math.max(1, Math.floor(actx.sampleRate * dur));
    const buf = actx.createBuffer(1, len, actx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = actx.createBufferSource();
    src.buffer = buf;
    const f = actx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = filterFreq || 1200;
    const g = actx.createGain();
    g.gain.setValueAtTime(vol || 0.2, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(actx.destination);
    src.start(t0);
}
/* 十种音效 */
const Sfx = {
    pistol() { tone(880, 0.08, 'square', 0.18, 440); noiseBurst(0.04, 0.08, 3000); },
    rifle()  { tone(440, 0.07, 'square', 0.16, 220); noiseBurst(0.05, 0.1, 2000); },
    shotgun(){ tone(110, 0.22, 'sawtooth', 0.28, 55); noiseBurst(0.22, 0.25, 800); },
    sniper() { tone(90, 0.5, 'sine', 0.3, 38); noiseBurst(0.3, 0.2, 600); tone(60, 0.5, 'sine', 0.15, 30, 0.12); }, // 回音
    reload() { noiseBurst(0.03, 0.15, 2600); noiseBurst(0.04, 0.12, 1600, 0.12); }, // 机械咔嗒
    hit()    { tone(1250, 0.06, 'sine', 0.18, 900); },        // 清脆叮
    headshot(){ tone(1850, 0.12, 'sine', 0.22, 1400); tone(2200, 0.18, 'sine', 0.12, 1500, 0.06); }, // 高音+回响
    enemyDie(){ noiseBurst(0.4, 0.3, 700); tone(80, 0.4, 'sawtooth', 0.2, 35); },
    hurt()   { tone(70, 0.3, 'sine', 0.35, 45); },            // 低频嗡
    wave()   { [220, 330, 440, 660].forEach((f, i) => tone(f, 0.18, 'square', 0.14, f * 1.5, i * 0.11)); } // 上升音阶
};
let heartbeatTimer = null;

/* ============================================================
   3. 玩家控制器（移动 / 跳跃 / 碰撞 / 受伤）
   ============================================================ */
const PLAYER = {
    pos: new THREE.Vector3(0, 1.7, 8),
    radius: 0.6, height: 1.7,
    health: 100, maxHealth: 100, lastHurt: -99,
    speed: 5.2, runMult: 1.7, jumpVel: 7.5, gravity: 24,
    vy: 0, onGround: true
};
const keys = {};
let mouseDown = false;       // 左键
let aiming = false;          // 右键开镜
let lastShot = 0;            // 射击冷却计时（秒）
let reloading = false, reloadT = 0, reloadTotal = 0;
let isDead = false, deadTimer = 0;

/* 输入监听 */
window.addEventListener('keydown', e => {
    keys[e.code] = true;
    if (['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD'].includes(e.code)) e.preventDefault();
});
window.addEventListener('keyup', e => { keys[e.code] = false; });

/* 移动方向计算（基于相机朝向投影到 XZ） */
function movePlayer(dt) {
    if (isDead) return;
    const fwd = new THREE.Vector3();
    camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
    const right = new THREE.Vector3().crossVectors(fwd, camera.up).normalize();
    let mx = 0, mz = 0;
    if (keys.KeyW || keys.ArrowUp) mz += 1;
    if (keys.KeyS || keys.ArrowDown) mz -= 1;
    if (keys.KeyA || keys.ArrowLeft) mx -= 1;
    if (keys.KeyD || keys.ArrowRight) mx += 1;
    const moving = (mx !== 0 || mz !== 0);
    if (moving) { const len = Math.hypot(mx, mz); mx /= len; mz /= len; }
    let spd = PLAYER.speed * (keys.ShiftLeft || keys.ShiftRight ? PLAYER.runMult : 1);
    if (aiming) spd *= 0.2; // 开镜减速
    const dx = (fwd.x * mz + right.x * mx) * spd * dt;
    const dz = (fwd.z * mz + right.z * mx) * spd * dt;
    PLAYER.pos.x += dx; PLAYER.pos.z += dz;

    /* 跳跃与重力 */
    if (keys.Space && PLAYER.onGround) { PLAYER.vy = PLAYER.jumpVel; PLAYER.onGround = false; }
    PLAYER.vy -= PLAYER.gravity * dt;
    PLAYER.pos.y += PLAYER.vy * dt;
    if (PLAYER.pos.y <= PLAYER.height) { PLAYER.pos.y = PLAYER.height; PLAYER.vy = 0; PLAYER.onGround = true; }

    /* AABB 碰撞：建筑（水平修正）+ 边界墙 */
    for (const b of buildingAABBs) {
        if (PLAYER.pos.y > b.maxY + 0.5) continue; // 高于建筑可站顶
        if (PLAYER.pos.x > b.minX && PLAYER.pos.x < b.maxX && PLAYER.pos.z > b.minZ && PLAYER.pos.z < b.maxZ) {
            /* 找到穿透最小的轴向推回 */
            const dl = PLAYER.pos.x - b.minX, dr = b.maxX - PLAYER.pos.x;
            const db = PLAYER.pos.z - b.minZ, df = b.maxZ - PLAYER.pos.z;
            const m = Math.min(dl, dr, db, df);
            if (m === dl) PLAYER.pos.x = b.minX - PLAYER.radius;
            else if (m === dr) PLAYER.pos.x = b.maxX + PLAYER.radius;
            else if (m === db) PLAYER.pos.z = b.minZ - PLAYER.radius;
            else PLAYER.pos.z = b.maxZ + PLAYER.radius;
        }
    }
    PLAYER.pos.x = Math.max(-WALL_BOUND + PLAYER.radius, Math.min(WALL_BOUND - PLAYER.radius, PLAYER.pos.x));
    PLAYER.pos.z = Math.max(-WALL_BOUND + PLAYER.radius, Math.min(WALL_BOUND - PLAYER.radius, PLAYER.pos.z));

    camera.position.copy(PLAYER.pos);
}

/* 受伤 */
function damagePlayer(dmg) {
    if (isDead) return;
    PLAYER.health -= dmg;
    PLAYER.lastHurt = time;
    Sfx.hurt();
    hurtFlash();
    updateHealthUI();
    if (PLAYER.health <= 0) { PLAYER.health = 0; updateHealthUI(); playerDeath(); }
}
function hurtFlash() {
    const hv = document.getElementById('hurtVignette');
    hv.classList.add('flash');
    setTimeout(() => hv.classList.remove('flash'), 150);
}

/* ============================================================
   4. 武器系统（数据 / 射击 / 散射 / 开镜 / 切换 / 枪模）
   ============================================================ */
/* 武器数据表（对应任务文档） */
const WEAPONS = [
    { name: 'PISTOL', type: 'pistol',   dmg: 17, spread: 2.0,  rpm: 2,   mag: 12, magSize: 12, reload: 1.0, auto: false, label: '副武器' },
    { name: 'RIFLE',  type: 'rifle',    dmg: 18, spread: 2.0,  rpm: 10,  mag: 30, magSize: 30, reload: 1.1, auto: true,  label: '主武器' },
    { name: 'SHOTGUN',type: 'shotgun',  dmg: 8, spread: 24.0, rpm: 1.2, mag: 6,  magSize: 6,  reload: 2.2, auto: false, pellets: 30, label: '主武器' },
    { name: 'SNIPER', type: 'sniper',   dmg: 84, spread: 8.0, rpm: 0.8, mag: 5,  magSize: 5,  reload: 2.6, auto: false, scope: true, label: '主武器' }
];
let curWeapon = 0;            // 0=手枪（永远可用），1-3 主武器
let switchT = 0;              // 切枪动画 0.3s
const MAX_SPREAD = 0.3;       // 准星扩散上限(弧度)

/* 枪模：挂在摄像机下方右前方 */
const gunGroup = new THREE.Group();
gunGroup.position.set(0.32, -0.28, -0.5);
camera.add(gunGroup);
scene.add(camera);

/* 用基础几何体拼装四把枪的简模（Box/Cylinder） */
function buildGunModel(type) {
    const g = new THREE.Group();
    const gunMat = new THREE.MeshStandardMaterial({ color: 0x1a1a2a, roughness: 0.5, metalness: 0.8, emissive: 0x223 });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0x00ffff });
    if (type === 'pistol') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.16, 0.34), gunMat); g.add(body);
        const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.18, 6), gunMat); grip.position.set(0, -0.12, 0.08); g.add(grip);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.16, 6), gunMat); barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.02, -0.24); g.add(barrel);
        const dot = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.03), glowMat); dot.position.set(0, 0.03, -0.1); g.add(dot);
        g.userData.muzzle = new THREE.Vector3(0, 0.02, -0.34);
    } else if (type === 'rifle') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.7), gunMat); g.add(body);
        const stock = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.24), gunMat); stock.position.set(0, -0.02, 0.34); g.add(stock);
        const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.18, 6), gunMat); grip.position.set(0, -0.12, 0.1); g.add(grip);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 8), gunMat); barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.04, -0.42); g.add(barrel);
        const mag = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.1), gunMat); mag.position.set(0, -0.14, -0.02); g.add(mag);
        g.userData.muzzle = new THREE.Vector3(0, 0.04, -0.64);
    } else if (type === 'shotgun') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.62), gunMat); g.add(body);
        const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.2, 6), gunMat); grip.position.set(0, -0.14, 0.08); g.add(grip);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.44, 8), gunMat); barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.03, -0.46); g.add(barrel);
        const pump = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.3), gunMat); pump.position.set(0, -0.06, -0.3); g.add(pump);
        g.userData.muzzle = new THREE.Vector3(0, 0.03, -0.7);
    } else { // sniper
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.14, 1.0), gunMat); g.add(body);
        const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.3, 8), gunMat); scope.rotation.x = Math.PI / 2; scope.position.set(0, 0.09, 0.05); g.add(scope);
        const lens = new THREE.Mesh(new THREE.CircleGeometry(0.04, 12), glowMat); lens.position.set(0, 0.09, 0.2); g.add(lens);
        const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.16, 6), gunMat); grip.position.set(0, -0.12, 0.12); g.add(grip);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.5, 8), gunMat); barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.02, -0.62); g.add(barrel);
        g.userData.muzzle = new THREE.Vector3(0, 0.02, -0.88);
    }
    g.userData.gunType = type;
    return g;
}
const gunModels = WEAPONS.map(w => buildGunModel(w.type));
gunModels.forEach(m => { m.visible = false; gunGroup.add(m); });
gunModels[0].visible = true;

/* 枪口火光：点光源 + 发光平面 */
const muzzleLight = new THREE.PointLight(0xffcc66, 0, 12);
muzzleLight.position.copy(gunModels[0].userData.muzzle);
gunGroup.add(muzzleLight);
const muzzleFlashMat = new THREE.MeshBasicMaterial({ color: 0xffdd88, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
const muzzleFlash = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.24), muzzleFlashMat);
muzzleFlash.position.set(0, 0.05, -0.5);
gunGroup.add(muzzleFlash);
let muzzleT = 0; // 火光计时（秒）

/* 后坐力状态 */
let recoil = 0; // 0..1 回弹进度

/* 开镜/射击：狙击枪按住左键开镜、松开释放；其他武器按住左键射击；右键不再开镜 */
document.addEventListener('mousedown', e => {
    if (isDead || !started || gameState !== 'playing') return;
    if (e.button === 0) {
        const w = WEAPONS[curWeapon];
        if (w.scope) {
            /* 狙击枪：按住左键开镜（换弹/切枪/空匣时不可） */
            if (!reloading && switchT <= 0 && w.mag > 0) aiming = true;
        } else {
            mouseDown = true;
        }
    }
    if (e.button === 2) aiming = false;
});
document.addEventListener('mouseup', e => {
    if (e.button === 0) {
        const w = WEAPONS[curWeapon];
        if (w.scope) {
            /* 松开释放子弹：瞄准态下散射归零，一击即发 */
            if (aiming) {
                if (!reloading && switchT <= 0 && w.mag > 0) {
                    shoot();
                    lastShot = 60 / w.rpm / 60;
                }
                aiming = false;
            }
        } else {
            mouseDown = false;
        }
    }
    if (e.button === 2) aiming = false;
});
document.addEventListener('contextmenu', e => e.preventDefault());

/* 武器切换：数字键 1-4 + 滚轮；0.3s 举枪动画 */
window.addEventListener('keydown', e => {
    const idx = ['Digit1','Digit2','Digit3','Digit4'].indexOf(e.code);
    if (idx >= 0) switchWeapon(idx);
});
window.addEventListener('wheel', e => {
    if (!started || isDead) return;
    const dir = e.deltaY > 0 ? 1 : -1;
    switchWeapon((curWeapon + dir + 4) % 4);
});
function switchWeapon(i) {
    if (i === curWeapon || switchT > 0 || reloading) return;
    curWeapon = i;
    switchT = 0.3; // 举枪动画时长
    reloading = false;
    updateAmmoUI();
}
/* 换弹 */
window.addEventListener('keydown', e => {
    if (e.code === 'KeyR' && started && !isDead && !reloading) {
        const w = WEAPONS[curWeapon];
        if (w.mag < w.magSize) { reloading = true; reloadT = 0; reloadTotal = w.reload; Sfx.reload(); }
    }
});

/* ---- 射击核心：射线 + 散射 + 部位命中 ---- */
const raycaster = new THREE.Raycaster();
raycaster.far = 400;

function shoot() {
    const w = WEAPONS[curWeapon];
    /* 散射角：狙击开镜强制 0 */
    let spreadAngle = (w.scope && aiming) ? 0 : w.spread;
    /* 移动散射惩罚：行走 +30%，奔跑(Shift) +60% */
    const movingNow = keys.KeyW || keys.KeyA || keys.KeyS || keys.KeyD || keys.ArrowUp || keys.ArrowDown || keys.ArrowLeft || keys.ArrowRight;
    if (movingNow) spreadAngle *= (keys.ShiftLeft || keys.ShiftRight) ? 1.6 : 1.3;
    const shots = w.pellets || 1;
    let anyHit = false;
    for (let i = 0; i < shots; i++) {
        /* 从摄像机位置发射，方向 = 正前方 + 随机锥形偏转 */
        const dir = new THREE.Vector3();
        camera.getWorldDirection(dir);
        /* 生成垂直于视线的随机偏转向量 */
        const up = new THREE.Vector3(0, 1, 0);
        const right = new THREE.Vector3().crossVectors(dir, up).normalize();
        const trueUp = new THREE.Vector3().crossVectors(right, dir).normalize();
        const a1 = Math.random() * Math.PI * 2;
        const a2 = Math.random() * Math.PI * 2;
        const off = new THREE.Vector3()
            .addScaledVector(right, Math.tan(spreadAngle * Math.PI / 180) * Math.cos(a1) * Math.random())
            .addScaledVector(trueUp, Math.tan(spreadAngle * Math.PI / 180) * Math.sin(a2) * Math.random());
        dir.add(off).normalize();
        raycaster.set(camera.position, dir);

        /* 与敌人部位求交（先敌人后建筑，取最近有效命中） */
        const enemyMeshes = [];
        enemies.forEach(en => { if (en.group) enemyMeshes.push(...en.hitMeshes); });
        const hitsEnemy = raycaster.intersectObjects(enemyMeshes, false);
        const hitsWorld = raycaster.intersectObjects(buildingMeshes, false);
        if (hitsEnemy.length > 0) {
            const eh = hitsEnemy[0];
            const worldHit = hitsWorld.length ? hitsWorld[0].distance : Infinity;
            if (eh.distance < worldHit) {
                applyHit(eh.object, eh.point, w.dmg);
                anyHit = true;
                continue;
            }
        }
        /* 命中建筑：弹着小火花（性能友好：仅闪烁点光不创建网格） */
        if (hitsWorld.length) {
            impactSpark(hitsWorld[0].point);
        }
    }
    /* 射击反馈：音效 / 后坐力 / 枪口火光 / 准星闪白 */
    if (w.type === 'pistol') Sfx.pistol();
    else if (w.type === 'rifle') Sfx.rifle();
    else if (w.type === 'shotgun') Sfx.shotgun();
    else Sfx.sniper();
    recoil = 1;
    muzzleT = 0.05;
    elCrosshair.classList.add('fire');
    elShotgunCrosshair.classList.add('fire');
    setTimeout(() => { elCrosshair.classList.remove('fire'); elShotgunCrosshair.classList.remove('fire'); }, 50);
    w.mag--;
    if (w.mag <= 0) { /* 空匣自动换弹 */
        setTimeout(() => { if (started && !isDead && WEAPONS[curWeapon].mag === 0 && !reloading) { reloading = true; reloadT = 0; reloadTotal = w.reload; Sfx.reload(); } }, 200);
    }
    updateAmmoUI();
    crosshairSpread(0.18); // 射击扩散
}

/* 命中应用（部位倍率见 §5） */
function applyHit(mesh, point, baseDmg) {
    const zone = mesh.userData.hitZone;
    const mult = ZONE_MULT[zone] || 1;
    const dmg = Math.round(baseDmg * mult);
    const enemy = mesh.userData.enemy;
    if (!enemy || enemy.dead) return;
    enemy.hp -= dmg;
    showDamageNum(point, dmg, zone === 'head');
    /* 命中反馈：准星变黄 + 叉 */
    const hm = document.getElementById('hitmarker');
    elCrosshair.classList.add('hit');
    elShotgunCrosshair.classList.add('hit');
    hm.classList.add('show');
    setTimeout(() => { elCrosshair.classList.remove('hit'); elShotgunCrosshair.classList.remove('hit'); hm.classList.remove('show'); }, 120);
    if (zone === 'head') { Sfx.headshot(); headshotFlash(); }
    else Sfx.hit();
    if (enemy.hp <= 0) killEnemy(enemy, zone === 'head');
}

/* ============================================================
   5. 命中判定（Raycaster / 部位倍率 / 伤害应用）
   ============================================================ */
/* 部位倍率：头 8~10 / 躯干 3~6 / 四肢 0.5~1（每敌人随机） */
const ZONE_MULT = { head: 9, body: 4.5, limb: 0.75 };
/* 构造敌人时对每个部位随机化倍率（在 ±15% 内波动） */
function zoneMult(zone) {
    const base = ZONE_MULT[zone];
    return base * (0.85 + Math.random() * 0.3);
}

/* ============================================================
   6. 敌人系统（生成 / AI状态机 / 投射物 / 死亡）
   ============================================================ */
const ENEMY_MAX = 60;
const PROJ_MAX = 80;
const enemies = [];
let enemySeq = 0;

/* 霓虹色系（青/品红/黄/紫） */
const NEON_COLORS = [0x00ffff, 0xff00ff, 0xffff00, 0xaa00ff];

/* 生成点避开建筑：检测 (x,z) 是否落在任一建筑/柱子的 AABB 水平范围内 */
function pointInBuilding(x, z) {
    for (let i = 0; i < buildingAABBs.length; i++) {
        const b = buildingAABBs[i];
        if (x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ) return true;
    }
    return false;
}
/* 在距玩家 18~42 的开阔地带选出生点；尝试失败后沿随机方向外推兜底 */
function pickSpawnPos() {
    const M = 1.6; /* 敌人半径 + 缓冲，四角检测避免紧贴建筑 */
    for (let t = 0; t < 48; t++) {
        const ang = Math.random() * Math.PI * 2;
        const dist = randBox(18, 42);
        const x = Math.max(-WALL_BOUND + 2, Math.min(WALL_BOUND - 2, PLAYER.pos.x + Math.cos(ang) * dist));
        const z = Math.max(-WALL_BOUND + 2, Math.min(WALL_BOUND - 2, PLAYER.pos.z + Math.sin(ang) * dist));
        if (!pointInBuilding(x - M, z - M) && !pointInBuilding(x + M, z - M) &&
            !pointInBuilding(x - M, z + M) && !pointInBuilding(x + M, z + M)) {
            return { x, z };
        }
    }
    const ang = Math.random() * Math.PI * 2;
    const dx = Math.cos(ang), dz = Math.sin(ang);
    for (let d = 18; d <= 42; d += 2) {
        const x = PLAYER.pos.x + dx * d, z = PLAYER.pos.z + dz * d;
        if (Math.abs(x) > WALL_BOUND - 2 || Math.abs(z) > WALL_BOUND - 2) continue;
        if (!pointInBuilding(x, z)) return { x, z };
    }
    return { x: Math.max(-WALL_BOUND + 4, Math.min(WALL_BOUND - 4, PLAYER.pos.x + 20)), z: Math.max(-WALL_BOUND + 4, Math.min(WALL_BOUND - 4, PLAYER.pos.z)) };
}

/* 生成一个不规则敌人：随机几何体组合 + 部位标记 + 发光眼珠 */
function spawnEnemy() {
    if (enemies.length >= ENEMY_MAX) { /* 超出上限：移除最旧敌人 */
        const old = enemies.shift();
        if (old.group) { scene.remove(old.group); disposeGroup(old.group); }
    }
    const group = new THREE.Group();
    const baseColor = NEON_COLORS[Math.floor(Math.random() * NEON_COLORS.length)];
    const enemy = {
        id: enemySeq++,
        group,
        state: 'patrol',
        patrolDir: new THREE.Vector3(randBox(-1, 1), 0, randBox(-1, 1)).normalize(),
        stateT: 0, attackCd: 0, dead: false, hitMeshes: []
    };
    /* 属性随波次增强：血量上限1000 / 速度上限6 / 伤害上限28 */
    enemy.hp = Math.min(100 + wave * 5, 1000);
    enemy.speed = Math.min(2 + wave * 0.1, 6);
    enemy.dmg = Math.min(12 + wave * 1.2, 28);
    enemy.hitMeshes = [];

    /* 材料：发光 + 半透明 */
    const bodyMat = new THREE.MeshStandardMaterial({
        color: 0x222, emissive: baseColor, emissiveIntensity: 0.55,
        transparent: true, opacity: 0.82, roughness: 0.4, metalness: 0.3
    });
    const limbMat = new THREE.MeshStandardMaterial({
        color: 0x111, emissive: baseColor, emissiveIntensity: 0.35,
        transparent: true, opacity: 0.7, roughness: 0.6
    });

    /* 躯干：扭曲多面体 */
    const body = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 0), bodyMat);
    body.scale.set(randBox(1, 1.4), randBox(1, 1.3), randBox(0.8, 1.2));
    body.position.y = 1.1;
    body.castShadow = true;
    body.userData.hitZone = 'body';
    body.userData.mult = zoneMult('body');
    body.userData.enemy = enemy;
    group.add(body);
    enemy.hitMeshes.push(body);

    /* 头：小块体 */
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), bodyMat);
    head.position.y = 1.95;
    head.rotation.y = randBox(-0.5, 0.5);
    head.userData.hitZone = 'head';
    head.userData.mult = zoneMult('head');
    head.userData.enemy = enemy;
    group.add(head);
    enemy.hitMeshes.push(head);

    /* 四肢：细长块 */
    const limbSpecs = [[-0.55, 0.85, 0], [0.55, 0.85, 0], [-0.4, 0.35, 0.45], [0.4, 0.35, 0.45]];
    limbSpecs.forEach((ls, i) => {
        const limb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.85, 0.16), limbMat);
        limb.position.set(ls[0] + randBox(-0.08, 0.08), ls[1], ls[2] + randBox(-0.08, 0.08));
        limb.rotation.z = randBox(-0.35, 0.35);
        limb.userData.hitZone = 'limb';
        limb.userData.mult = zoneMult('limb');
        limb.userData.enemy = enemy;
        group.add(limb);
        enemy.hitMeshes.push(limb);
    });

    /* 眼睛：发光小球，始终朝向玩家（也属于头部命中区） */
    const eye = new THREE.Mesh(
        new THREE.SphereGeometry(0.09, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 2 })
    );
    eye.position.set(0, 1.95, 0.22);
    eye.userData.hitZone = 'head';
    eye.userData.mult = zoneMult('head');
    eye.userData.enemy = enemy;
    group.add(eye);
    enemy.eye = eye;
    enemy.hitMeshes.push(eye); // 眼睛也算头部（可被爆头）

    /* 随机出生位置（距玩家 18~42，避开建筑，避免生成在障碍内） */
    const spawnPos = pickSpawnPos();
    group.position.set(spawnPos.x, 0, spawnPos.z);
    group.userData.floatSeed = Math.random() * 100;
    scene.add(group);
    enemies.push(enemy);
}

/* 视线遮挡检测：敌人→玩家 与建筑相交则被阻挡 */
const sightRay = new THREE.Raycaster();
function canSeePlayer(enemy) {
    const dir = new THREE.Vector3().subVectors(PLAYER.pos, enemy.group.position);
    const dist = dir.length();
    if (dist > 40) return false;
    dir.normalize();
    sightRay.set(enemy.group.position.clone().add(new THREE.Vector3(0, 1.5, 0)), dir);
    sightRay.far = dist;
    const blockers = sightRay.intersectObjects(buildingMeshes, false);
    return blockers.length === 0;
}

/* AI 状态机更新 */
function updateEnemy(en, dt) {
    if (en.dead) return;
    const gp = en.group.position;
    const toPlayer = new THREE.Vector3().subVectors(PLAYER.pos, gp);
    toPlayer.y = 0;
    const dist = toPlayer.length();
    en.stateT += dt;
    en.attackCd -= dt;

    /* 眼睛朝向玩家（先更新世界矩阵保证位置正确） */
    if (en.eye) {
        en.group.updateMatrixWorld();
        const eyePos = en.eye.getWorldPosition(new THREE.Vector3());
        en.eye.lookAt(new THREE.Vector3(PLAYER.pos.x, eyePos.y, PLAYER.pos.z));
    }

    /* 状态迁移：巡逻 → 发现 → 追击 → 攻击 */
    if (en.state === 'patrol') {
        if (dist < 40 && canSeePlayer(en)) en.state = 'chase';
        else {
            gp.addScaledVector(en.patrolDir, en.speed * 0.45 * dt);
            if (en.stateT > 4 + Math.random() * 3) { en.patrolDir.set(randBox(-1, 1), 0, randBox(-1, 1)).normalize(); en.stateT = 0; }
            if (Math.abs(gp.x) > WALL_BOUND - 3 || Math.abs(gp.z) > WALL_BOUND - 3) en.patrolDir.multiplyScalar(-1);
        }
    } else if (en.state === 'chase') {
        if (dist < 15) en.state = 'attack';
        else {
            if (dist < 40 && canSeePlayer(en)) {
                const dir = toPlayer.clone().normalize();
                /* 简单绕障：若前方被挡，沿垂直方向偏移 */
                const ahead = gp.clone().addScaledVector(dir, 2);
                sightRay.set(new THREE.Vector3(gp.x, gp.y + 1.5, gp.z), dir);
                sightRay.far = 2.5;
                if (sightRay.intersectObjects(buildingMeshes, false).length) {
                    dir.set(-dir.z, 0, dir.x); // 垂直绕行
                }
                gp.addScaledVector(dir, en.speed * dt);
            } else { en.state = 'patrol'; en.patrolDir = toPlayer.clone().normalize().multiplyScalar(-1); }
        }
    } else if (en.state === 'attack') {
        if (dist > 18) en.state = 'chase';
        else if (dist < 40 && canSeePlayer(en)) {
            /* 攻击：每 0.8s 发射一次投射物 */
            if (en.attackCd <= 0) {
                en.attackCd = 0.8;
                spawnProjectile(gp.clone().add(new THREE.Vector3(0, 1.4, 0)), PLAYER.pos.clone(), en.dmg);
            }
        } else en.state = 'chase';
    }

    /* 敌人间排斥力：避免重叠 */
    for (const other of enemies) {
        if (other === en || other.dead) continue;
        const d = new THREE.Vector3().subVectors(gp, other.group.position);
        const l = d.length();
        if (l < 1.4 && l > 0.001) { gp.addScaledVector(d.normalize(), (1.4 - l) * 0.5); }
    }
    /* 边界 */
    gp.x = Math.max(-WALL_BOUND + 1.5, Math.min(WALL_BOUND - 1.5, gp.x));
    gp.z = Math.max(-WALL_BOUND + 1.5, Math.min(WALL_BOUND - 1.5, gp.z));
    /* 不规则抖动（缩放随机扰动） */
    const s = 1 + Math.sin(en.stateT * 18 + en.id * 7) * 0.03;
    gp.y = Math.sin(en.stateT * 12 + en.id * 3) * 0.06;
    en.group.scale.set(s, s, s);
}

/* 投射物池（上限 60，对象池复用） */
const projectilePool = [];
const activeProjectiles = [];
function createProjectileMesh() {
    const m = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0xff00ff, emissive: 0xff00ff, emissiveIntensity: 2, transparent: true, opacity: 0.9 })
    );
    m.visible = false;
    scene.add(m);
    return m;
}
function spawnProjectile(from, target, dmg) {
    let mesh;
    if (projectilePool.length) mesh = projectilePool.pop();
    else if (activeProjectiles.length < PROJ_MAX) mesh = createProjectileMesh();
    else return; // 达到上限
    mesh.position.copy(from);
    mesh.visible = true;
    const dir = new THREE.Vector3().subVectors(target, from).normalize();
    activeProjectiles.push({ mesh, vel: dir.multiplyScalar(24), dmg, life: 4 });
}
function updateProjectiles(dt) {
    for (let i = activeProjectiles.length - 1; i >= 0; i--) {
        const p = activeProjectiles[i];
        p.life -= dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        /* 命中玩家 */
        const d = new THREE.Vector3().subVectors(p.mesh.position, PLAYER.pos);
        d.y = 0;
        if (d.length() < 0.9 && PLAYER.pos.y < p.mesh.position.y + 1 && PLAYER.pos.y > p.mesh.position.y - 1.6) {
            damagePlayer(p.dmg);
            p.mesh.visible = false;
            projectilePool.push(p.mesh);
            activeProjectiles.splice(i, 1);
            continue;
        }
        /* 命中建筑 / 地面 / 超时 */
        if (p.life <= 0 || p.mesh.position.y < 0 || p.mesh.position.y > 60 ||
            Math.abs(p.mesh.position.x) > WALL_BOUND || Math.abs(p.mesh.position.z) > WALL_BOUND) {
            impactSpark(p.mesh.position.clone());
            p.mesh.visible = false;
            projectilePool.push(p.mesh);
            activeProjectiles.splice(i, 1);
        }
    }
}

/* 敌人死亡：爆炸粒子 + 分数 */
function killEnemy(enemy, head) {
    enemy.dead = true;
    enemy.hp = 0;
    Sfx.enemyDie();
    explosion(enemy.group.position.clone().add(new THREE.Vector3(0, 1.2, 0)));
    addScore(head ? 150 : 100);
    if (head) showKill('爆头击杀');
    else showKill('击杀');
    /* 击杀回血 +6 */
    PLAYER.health = Math.min(PLAYER.maxHealth, PLAYER.health + 6);
    updateHealthUI();
    healFlash();
    scene.remove(enemy.group);
    disposeGroup(enemy.group);
    const idx = enemies.indexOf(enemy);
    if (idx >= 0) enemies.splice(idx, 1);
    updateAliveUI();
}
function disposeGroup(g) {
    g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
}

/* ============================================================
   7. 波次管理（计时 / 递增 / UI 提示）
   ============================================================ */
let wave = 0;
let waveState = 'start';  // start → active → wait
let waveTimer = 3;        // 开局 3 秒第一波
let waveSpawned = 0, waveTotal = 0;

function updateWaves(dt) {
    if (isDead) return;
    if (waveState === 'start') {
        waveTimer -= dt;
        if (waveTimer <= 0) startWave();
    } else if (waveState === 'active') {
        /* 本波全部击杀 → 5 秒后下一波 */
        if (enemies.length === 0 && waveSpawned >= waveTotal) {
            waveState = 'wait';
            waveTimer = 5;
        }
    } else if (waveState === 'wait') {
        waveTimer -= dt;
        if (waveTimer <= 0) startWave();
    }
}
function startWave() {
    wave++;
    waveTotal = 6 + wave * 3;  // 每波数量 = 6 + 波次 × 3
    waveSpawned = 0;
    waveState = 'active';
    showWave(wave);
    Sfx.wave();
    updateAliveUI();
    /* 分散生成（每 0.6s 一个，避免瞬间堆叠） */
    spawnQueue = waveTotal;
}
let spawnQueue = 0, spawnTimer = 0;
function updateSpawns(dt) {
    if (isDead || waveState !== 'active') return;
    if (spawnQueue > 0) {
        spawnTimer -= dt;
        if (spawnTimer <= 0) { spawnTimer = 0.35; spawnQueue--; waveSpawned++; spawnEnemy(); updateAliveUI(); }
    }
}

/* ============================================================
   8. UI / HUD（所有界面元素更新）
   ============================================================ */
const elHealth = document.getElementById('healthFill');
const elHealthBar = document.getElementById('healthBar');
const elAmmo = document.getElementById('ammo');
const elWave = document.getElementById('waveBanner');
const elScore = document.getElementById('score');
const elKill = document.getElementById('killFeed');
const elScope = document.getElementById('scopeMask');
const elDmgLayer = document.getElementById('damageLayer');
const elCrosshair = document.getElementById('crosshair');
const elShotgunCrosshair = document.getElementById('shotgunCrosshair');
const elEnemyCount = document.getElementById('enemyCount');
const elEnemyInd = document.getElementById('enemyIndicator');
const camQuatInv = new THREE.Quaternion();

function updateHealthUI() {
    const pct = Math.max(0, PLAYER.health / PLAYER.maxHealth) * 100;
    elHealth.style.width = pct + '%';
    elHealthBar.classList.toggle('low', pct < 30);
    document.getElementById('healthLabel').textContent = 'INTEGRITY ' + Math.ceil(PLAYER.health);
    /* 血量 < 30：心跳音 */
    if (pct < 30 && !isDead && started) {
        if (!heartbeatTimer) {
            heartbeatTimer = setInterval(() => { if (PLAYER.health < 30 && !isDead && started) Sfx.hurt(); }, 900);
        }
    } else if (heartbeatTimer) { clearInterval(heartbeatTimer); heartbeatTimer = null; }
}
function healFlash() {
    elHealthBar.classList.add('heal');
    setTimeout(() => elHealthBar.classList.remove('heal'), 600);
}
/* 存活敌人计数 */
function updateAliveUI() {
    elEnemyCount.textContent = wave === 0 ? 'ALIVE -- / --' : 'ALIVE ' + enemies.length + ' / ' + waveTotal;
}
/* 最近敌人位置指示器：屏幕边缘箭头 + 距离 */
function updateEnemyIndicator() {
    let best = null, bestD = Infinity;
    for (const en of enemies) {
        if (en.dead) continue;
        const d = en.group.position.distanceTo(PLAYER.pos);
        if (d < bestD) { bestD = d; best = en; }
    }
    if (!best) { elEnemyInd.style.display = 'none'; return; }
    const local = best.group.position.clone().sub(camera.position).applyQuaternion(camQuatInv.copy(camera.quaternion).invert());
    if (local.z < 0.1) { elEnemyInd.style.display = 'none'; return; } // 在身后
    const f = 420;
    const sx = (local.x / local.z) * f;
    const sy = (-local.y / local.z) * f;
    const cx = window.innerWidth / 2, cy = window.innerHeight / 2;
    const limX = cx - 70, limY = cy - 70;
    /* 敌人已在准星附近（可见）时不显示箭头 */
    if (Math.abs(sx) < 46 && Math.abs(sy) < 46) { elEnemyInd.style.display = 'none'; return; }
    const clX = Math.max(-limX, Math.min(limX, sx));
    const clY = Math.max(-limY, Math.min(limY, sy));
    elEnemyInd.style.display = 'block';
    elEnemyInd.style.left = (cx + clX) + 'px';
    elEnemyInd.style.top = (cy + clY) + 'px';
    const ang = Math.atan2(clX, clY) * 180 / Math.PI;
    elEnemyInd.querySelector('.arr').style.transform = 'rotate(' + ang + 'deg)';
    elEnemyInd.querySelector('.dist').textContent = Math.round(bestD) + 'm';
}
function updateAmmoUI() {
    const w = WEAPONS[curWeapon];
    elAmmo.querySelector('.mag').textContent = w.mag + ' / ∞';
    elAmmo.querySelector('.name').textContent = w.name + ' // ' + w.label;
}
function updateScoreUI() {
    elScore.querySelector('.pts').textContent = String(score).padStart(6, '0');
    elScore.querySelector('.combo').textContent = 'COMBO ×' + comboMult.toFixed(1);
}
let score = 0, combo = 0, comboTimer = 0, comboMult = 1;
function addScore(pts) {
    combo++;
    comboTimer = 2.0;
    comboMult = Math.min(5, 1 + combo * 0.5); // 连杀倍率
    score += Math.round(pts * comboMult);
    updateScoreUI();
}
function showWave(n) {
    elWave.textContent = 'WAVE ' + String(n).padStart(2, '0');
    elWave.classList.add('show');
    setTimeout(() => elWave.classList.remove('show'), 2600);
}
function showKill(text) {
    elKill.textContent = text;
    elKill.classList.add('show');
    setTimeout(() => elKill.classList.remove('show'), 800);
}
/* 准星扩散：线条/圆环向外延长（参考样式：四段线条+中心点 / 霰弹圆环） */
let crossSpread = 0;
const CH_LINE_BASE = 34;       // 线条基础长度 px
const CH_GAP_RATIO = 10 / 34;  // 线条内端与中心点的间隔 = 长度 × 该比值（10/34 同参考）
const SG_RING_BASE = 80;       // 霰弹圆环基础直径 px
const CH_MAX_SCALE = 1.5;      // 最大放大倍数（crossSpread 0.22 → 1.5 倍）
const chLineTop = elCrosshair.querySelector('.ch-line.top');
const chLineBottom = elCrosshair.querySelector('.ch-line.bottom');
const chLineLeft = elCrosshair.querySelector('.ch-line.left');
const chLineRight = elCrosshair.querySelector('.ch-line.right');
const sgRing = elShotgunCrosshair.querySelector('.sg-ring');
function crosshairSpread(v) { crossSpread = Math.min(0.22, crossSpread + v); }
function updateCrosshair(dt, moving) {
    crossSpread *= Math.pow(0.02, dt); // 指数收缩
    const s = 1 + crossSpread * (CH_MAX_SCALE - 1) / 0.22;
    if (WEAPONS[curWeapon].type === 'shotgun') {
        /* 霰弹枪：圆环整体扩张 */
        elCrosshair.style.display = 'none';
        elShotgunCrosshair.style.display = 'block';
        const d = SG_RING_BASE * s;
        sgRing.style.width = d + 'px';
        sgRing.style.height = d + 'px';
    } else {
        /* 普通武器：四段线条向外延长，间隔等比放大，中心点不动 */
        elShotgunCrosshair.style.display = 'none';
        elCrosshair.style.display = 'block';
        const len = CH_LINE_BASE * s;
        const gap = len * CH_GAP_RATIO;
        chLineTop.style.height = len + 'px';    chLineTop.style.bottom = 'calc(50% + ' + gap + 'px)';
        chLineBottom.style.height = len + 'px'; chLineBottom.style.top = 'calc(50% + ' + gap + 'px)';
        chLineLeft.style.width = len + 'px';    chLineLeft.style.right = 'calc(50% + ' + gap + 'px)';
        chLineRight.style.width = len + 'px';   chLineRight.style.left = 'calc(50% + ' + gap + 'px)';
    }
}
/* 伤害数字：命中点世界坐标 → 屏幕坐标飘出 */
function showDamageNum(worldPos, dmg, isHead) {
    const v = worldPos.clone().project(camera);
    const x = (v.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-v.y * 0.5 + 0.5) * window.innerHeight;
    if (v.z > 1) return; // 在相机背后不显示
    const div = document.createElement('div');
    div.className = 'dmg-num' + (isHead ? ' head' : '');
    div.textContent = '-' + dmg;
    div.style.left = x + 'px';
    div.style.top = y + 'px';
    elDmgLayer.appendChild(div);
    setTimeout(() => div.remove(), 900);
}
/* 爆头白色闪光特效 */
function headshotFlash() {
    const f = document.createElement('div');
    f.style.cssText = 'position:fixed;inset:0;z-index:135;pointer-events:none;background:#fff;opacity:.5;';
    document.body.appendChild(f);
    setTimeout(() => f.remove(), 70);
}
/* 弹着火花（简化：点光闪烁） */
const sparkPool = [];
function impactSpark(pos) {
    let l = sparkPool.pop();
    if (!l) { l = new THREE.PointLight(0x00ffff, 0, 6); scene.add(l); }
    l.position.copy(pos);
    l.intensity = 8;
    sparkPool.push(l);
    setTimeout(() => { if (l) l.intensity = 0; }, 60);
}
/* 爆炸粒子：对象池（预分配 400 粒子） */
const PARTICLE_MAX = 400;
const pGeo = new THREE.BufferGeometry();
const pPos = new Float32Array(PARTICLE_MAX * 3);
const pVel = new Float32Array(PARTICLE_MAX * 3);
const pLife = new Float32Array(PARTICLE_MAX);
const pCol = new Float32Array(PARTICLE_MAX * 3);
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
const pMat = new THREE.PointsMaterial({ size: 0.16, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
const particlePoints = new THREE.Points(pGeo, pMat);
particlePoints.frustumCulled = false;
scene.add(particlePoints);
let pCursor = 0;
function explosion(pos) {
    for (let i = 0; i < 22; i++) {
        const idx = pCursor = (pCursor + 1) % PARTICLE_MAX;
        pPos[idx * 3] = pos.x; pPos[idx * 3 + 1] = pos.y; pPos[idx * 3 + 2] = pos.z;
        const spd = randBox(2, 9);
        pVel[idx * 3] = (Math.random() - 0.5) * spd;
        pVel[idx * 3 + 1] = Math.random() * spd;
        pVel[idx * 3 + 2] = (Math.random() - 0.5) * spd;
        pLife[idx] = randBox(0.5, 1.3);
        const c = new THREE.Color().setHSL(Math.random(), 1, 0.6);
        pCol[idx * 3] = c.r; pCol[idx * 3 + 1] = c.g; pCol[idx * 3 + 2] = c.b;
    }
}
function updateParticles(dt) {
    let any = false;
    for (let i = 0; i < PARTICLE_MAX; i++) {
        if (pLife[i] > 0) {
            any = true;
            pLife[i] -= dt;
            pPos[i * 3] += pVel[i * 3] * dt;
            pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt;
            pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
            pVel[i * 3 + 1] -= 9 * dt; // 重力
        }
    }
    pGeo.attributes.position.needsUpdate = true;
    pGeo.attributes.color.needsUpdate = true;
    pMat.opacity = any ? 1 : 0;
}

/* 狙击镜遮罩 */
function updateScope() {
    elScope.style.display = (aiming && WEAPONS[curWeapon].scope) ? 'block' : 'none';
}

/* ============================================================
   游戏设置 / 手机端触控（localStorage 持久化）
   ============================================================ */
const SETTINGS_KEY = 'pl1998_fps_settings';
let touchMode = false;
try { touchMode = localStorage.getItem(SETTINGS_KEY) === '1'; } catch (e) {}

const elTouch = document.getElementById('touchControls');
const joyZone = document.getElementById('joyZone');
const joyBase = document.getElementById('joyBase');
const joyKnob = document.getElementById('joyKnob');
const btnFire = document.getElementById('btnFire');
const btnReload = document.getElementById('btnReload');
const btnSwitch = document.getElementById('btnSwitch');
const btnRun = document.getElementById('btnRun');
const btnTouchToggle = document.getElementById('btnTouchToggle');

const JOY_R = 66; // 摇杆半径 px
const JOY_DEAD = 12; // 摇杆死区 px（对应 keys 阈值）
let joyPointerId = null, joyCX = 0, joyCY = 0;
let firePointerId = null;
let fireViewX = 0, fireViewY = 0;
let viewPointerId = null, lastViewX = 0, lastViewY = 0;

/* 摇杆 → keys（与 WASD 完全联动） */
function setJoyState(x, y) {
    let dx = x - joyCX, dy = y - joyCY;
    const len = Math.hypot(dx, dy);
    if (len > JOY_R) { dx = dx / len * JOY_R; dy = dy / len * JOY_R; }
    joyKnob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
    keys.KeyW = dy < -JOY_DEAD;
    keys.KeyS = dy > JOY_DEAD;
    keys.KeyA = dx < -JOY_DEAD;
    keys.KeyD = dx > JOY_DEAD;
}
function joyReset() {
    joyPointerId = null;
    joyKnob.style.transform = 'translate(0,0)';
    keys.KeyW = keys.KeyS = keys.KeyA = keys.KeyD = false;
}
joyZone.addEventListener('pointerdown', e => {
    if (!touchMode || !started || isDead) return;
    if (joyPointerId !== null) return;
    joyPointerId = e.pointerId;
    joyZone.setPointerCapture(e.pointerId);
    const r = joyBase.getBoundingClientRect();
    joyCX = r.left + r.width / 2; joyCY = r.top + r.height / 2;
    setJoyState(e.clientX, e.clientY);
    e.preventDefault();
});
joyZone.addEventListener('pointermove', e => {
    if (e.pointerId !== joyPointerId) return;
    setJoyState(e.clientX, e.clientY);
});
joyZone.addEventListener('pointerup', e => { if (e.pointerId === joyPointerId) joyReset(); });
joyZone.addEventListener('pointercancel', e => { if (e.pointerId === joyPointerId) joyReset(); });

/* 射击按钮（对应鼠标左键：狙击枪按住开镜、松开释放；其余按住连发） */
btnFire.addEventListener('pointerdown', e => {
    if (!touchMode || !started || isDead) return;
    if (firePointerId !== null) return;
    firePointerId = e.pointerId;
    btnFire.setPointerCapture(e.pointerId);
    fireViewX = e.clientX; fireViewY = e.clientY;
    const w = WEAPONS[curWeapon];
    if (w.scope) {
        if (!reloading && switchT <= 0 && w.mag > 0) aiming = true;
    } else {
        mouseDown = true;
    }
    e.preventDefault();
});
btnFire.addEventListener('pointerup', e => {
    if (e.pointerId !== firePointerId) return;
    firePointerId = null;
    const w = WEAPONS[curWeapon];
    if (w.scope) {
        if (aiming) {
            if (!reloading && switchT <= 0 && w.mag > 0) { shoot(); lastShot = 60 / w.rpm / 60; }
            aiming = false;
        }
    } else {
        mouseDown = false;
    }
});
btnFire.addEventListener('pointercancel', e => {
    if (e.pointerId !== firePointerId) return;
    firePointerId = null; mouseDown = false; aiming = false;
});
/* 换弹按钮（对应 R 键） */
btnReload.addEventListener('pointerdown', e => {
    if (!touchMode || !started || isDead) return;
    e.preventDefault();
    const w = WEAPONS[curWeapon];
    if (!reloading && w.mag < w.magSize) { reloading = true; reloadT = 0; reloadTotal = w.reload; Sfx.reload(); }
});
/* 切枪按钮（循环 1-4） */
btnSwitch.addEventListener('pointerdown', e => {
    if (!touchMode || !started || isDead) return;
    e.preventDefault();
    switchWeapon((curWeapon + 1) % 4);
});
/* 跑步按钮（对应键盘 Shift：移动加速 PLAYER.runMult、奔跑散射惩罚 ×1.6 自动生效） */
let runPointerId = null;
btnRun.addEventListener('pointerdown', e => {
    if (!touchMode || !started || isDead) return;
    if (runPointerId !== null) return;
    runPointerId = e.pointerId;
    btnRun.setPointerCapture(e.pointerId);
    keys.ShiftLeft = true;
    e.preventDefault();
});
btnRun.addEventListener('pointerup', e => {
    if (e.pointerId !== runPointerId) return;
    runPointerId = null;
    keys.ShiftLeft = false;
});
btnRun.addEventListener('pointercancel', e => {
    if (e.pointerId !== runPointerId) return;
    runPointerId = null;
    keys.ShiftLeft = false;
});

/* 触控视角：非控件区域单指拖拽旋转（触控模式不依赖指针锁定） */
document.addEventListener('pointerdown', e => {
    if (!touchMode || !started || isDead) return;
    if (e.pointerType !== 'touch') return;
    if (e.target && e.target.closest && e.target.closest('#touchControls')) return;
    if (viewPointerId !== null) return;
    viewPointerId = e.pointerId;
    lastViewX = e.clientX; lastViewY = e.clientY;
    e.preventDefault();
});
document.addEventListener('pointermove', e => {
    if (e.pointerId === viewPointerId) {
        const dx = e.clientX - lastViewX;
        const dy = e.clientY - lastViewY;
        lastViewX = e.clientX; lastViewY = e.clientY;
        camera.rotation.y -= dx * 0.004;
        camera.rotation.x = Math.max(-1.4, Math.min(1.4, camera.rotation.x - dy * 0.004));
    } else if (e.pointerId === firePointerId) {
        const dx = e.clientX - fireViewX;
        const dy = e.clientY - fireViewY;
        fireViewX = e.clientX; fireViewY = e.clientY;
        camera.rotation.y -= dx * 0.004;
        camera.rotation.x = Math.max(-1.4, Math.min(1.4, camera.rotation.x - dy * 0.004));
    }
});
document.addEventListener('pointerup', e => { if (e.pointerId === viewPointerId) viewPointerId = null; });
document.addEventListener('pointercancel', e => { if (e.pointerId === viewPointerId) viewPointerId = null; });

/* 设置开关：切换 + 持久化 */
function applyTouchSetting() {
    try { localStorage.setItem(SETTINGS_KEY, touchMode ? '1' : '0'); } catch (e) {}
    document.body.classList.toggle('touch-on', touchMode);
    btnTouchToggle.textContent = touchMode ? '开启' : '关闭';
    btnTouchToggle.classList.toggle('on', touchMode);
    if (!touchMode) {
        joyReset();
        if (firePointerId !== null) { firePointerId = null; mouseDown = false; aiming = false; }
        if (runPointerId !== null) { runPointerId = null; keys.ShiftLeft = false; }
        viewPointerId = null;
    }
    if (started) updateTouchControls();
}
btnTouchToggle.addEventListener('click', () => { touchMode = !touchMode; applyTouchSetting(); });

function updateTouchControls() {
    elTouch.style.display = (touchMode && started) ? 'block' : 'none';
}

/* 开始游戏（触控模式无需指针锁定，PointerLock 与触控并存） */
function startGame() {
    started = true;
    gameState = 'playing';
    elHud.style.display = 'block';
    updateTouchControls();
    if (!touchMode) controls.lock();
}

/* ============================================================
   游戏状态 / 覆盖层流程
   ============================================================ */
let started = false;
let gameState = 'menu'; // menu | playing | dead
const elHud = document.getElementById('hud');
const warnScreen = document.getElementById('warnScreen');
const howtoScreen = document.getElementById('howtoScreen');
const deathScreen = document.getElementById('deathScreen');
const pauseScreen = document.getElementById('pauseScreen');

/* 覆盖层 1 → 2：警告确认后提示按任意键 */
document.getElementById('btnWarnOk').addEventListener('click', () => {
    initAudio();
    warnScreen.classList.add('hidden');
    howtoScreen.classList.remove('hidden');
});
/* 覆盖层 2：按下任意键继续（或点击"开始游戏"按钮） */
let starterRef = null;
window.addEventListener('keydown', function onAnyKey(e) {
    if (!howtoScreen.classList.contains('hidden')) {
        howtoScreen.classList.add('hidden');
        /* 点击画面锁定指针并开始 */
        starterRef = () => {
            startGame();
            window.removeEventListener('click', starterRef);
            starterRef = null;
        };
        window.addEventListener('click', starterRef);
    }
});
document.getElementById('btnStartGame').addEventListener('click', () => {
    if (howtoScreen.classList.contains('hidden')) return;
    howtoScreen.classList.add('hidden');
    if (starterRef) { window.removeEventListener('click', starterRef); starterRef = null; }
    startGame();
});
/* 初始化设置开关显示（含 localStorage 恢复） */
applyTouchSetting();

/* 指针锁定状态：锁定即开始/继续，解锁即暂停 */
controls.addEventListener('lock', () => {
    pauseScreen.classList.add('hidden');
    if (started && !isDead) gameState = 'playing';
});
controls.addEventListener('unlock', () => {
    if (started && !isDead) {
        gameState = 'menu'; // 冻结主循环：敌人不再攻击
        pauseScreen.classList.remove('hidden');
    }
});
/* 暂停层：点击画面重新锁定指针并继续 */
pauseScreen.addEventListener('click', () => {
    if (!started || isDead) return;
    controls.lock();
});

/* 死亡：黑屏 + 3 秒自动重开 */
function playerDeath() {
    isDead = true;
    gameState = 'dead';
    controls.unlock();
    deathScreen.classList.remove('hidden');
    document.getElementById('deathStats').textContent = 'SCORE ' + String(score).padStart(6, '0') + ' · WAVE ' + String(wave).padStart(2, '0');
    deadTimer = 3;
}
function updateDeath(dt) {
    if (!isDead) return;
    deadTimer -= dt;
    if (deadTimer <= 0) {
        deathScreen.classList.add('hidden');
        resetGame();
        startGame();
    }
}
/* 重开 */
function resetGame() {
    /* 清敌人 */
    enemies.slice().forEach(en => { scene.remove(en.group); disposeGroup(en.group); });
    enemies.length = 0;
    /* 清投射物 */
    activeProjectiles.forEach(p => { p.mesh.visible = false; projectilePool.push(p.mesh); });
    activeProjectiles.length = 0;
    /* 重置玩家 */
    PLAYER.health = PLAYER.maxHealth;
    PLAYER.lastHurt = -99;
    PLAYER.pos.set(0, 1.7, 8);
    PLAYER.vy = 0; PLAYER.onGround = true;
    camera.position.copy(PLAYER.pos);
    /* 重置武器 */
    curWeapon = 0; switchT = 0; reloading = false; aiming = false; mouseDown = false;
    WEAPONS.forEach(w => w.mag = w.magSize);
    gunModels.forEach(m => m.visible = false);
    gunModels[0].visible = true;
    /* 重置分数与波次 */
    score = 0; combo = 0; comboTimer = 0; comboMult = 1;
    wave = 0; waveState = 'start'; waveTimer = 3; spawnQueue = 0;
    isDead = false;
    updateHealthUI(); updateAmmoUI(); updateScoreUI();
}

/* ============================================================
   10. 主循环（输入 → 玩家 → 武器 → 敌人 → 投射物 → 碰撞 → UI → 渲染）
   ============================================================ */
const clock = new THREE.Clock();
let time = 0;

function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    time += dt;

    if (gameState === 'playing' && !isDead) {
        /* 输入 → 玩家移动/碰撞 */
        movePlayer(dt);

        /* 武器更新：切枪动画 / 换弹 / 开镜 FOV / 后坐力 / 枪口火光 / 射击 */
        if (switchT > 0) {
            switchT -= dt;
            const p = 1 - Math.max(0, switchT) / 0.3; // 0..1 举枪进度
            gunModels.forEach((m, i) => m.visible = (i === curWeapon));
            const gm = gunModels[curWeapon];
            gm.position.y = -0.28 * (1 - p); // 从下往上抬起
        } else {
            gunModels.forEach((m, i) => m.visible = (i === curWeapon));
            gunModels[curWeapon].position.y = 0;
        }
        /* 换弹 */
        if (reloading) {
            reloadT += dt;
            if (reloadT >= reloadTotal) {
                WEAPONS[curWeapon].mag = WEAPONS[curWeapon].magSize;
                reloading = false;
                updateAmmoUI();
            }
        }
        /* 开镜 FOV 平滑过渡 75 ↔ 20 */
        const targetFov = (aiming && WEAPONS[curWeapon].scope) ? 20 : 75;
        camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 12);
        camera.updateProjectionMatrix();
        updateScope();
        /* 射击 */
        const w = WEAPONS[curWeapon];
        const cd = 60 / w.rpm / 60; // 射速（秒/发）
        lastShot -= dt;
        const wantFire = mouseDown && (w.auto || lastShot <= 0);
        if (wantFire && !reloading && switchT <= 0 && w.mag > 0 && lastShot <= 0) {
            shoot();
            lastShot = cd;
        }
        /* 后坐力回弹：枪模后移 + 上抬，然后回弹 */
        if (recoil > 0) {
            const gm = gunModels[curWeapon];
            gm.position.z = -0.5 + recoil * 0.12;
            gm.rotation.x = recoil * 0.14;
            recoil = Math.max(0, recoil - dt * 4);
        } else {
            const gm = gunModels[curWeapon];
            gm.position.z = -0.5;
            gm.rotation.x = 0;
        }
        /* 枪口火光：持续 50ms */
        if (muzzleT > 0) {
            muzzleT -= dt;
            muzzleFlashMat.opacity = 0.9;
            muzzleLight.intensity = 6;
            muzzleLight.position.copy(gunModels[curWeapon].userData.muzzle);
        } else {
            muzzleFlashMat.opacity = 0;
            muzzleLight.intensity = 0;
        }

        /* 敌人 AI */
        enemies.forEach(en => updateEnemy(en, dt));
        /* 投射物 / 粒子 / 波次 */
        updateProjectiles(dt);
        updateParticles(dt);
        updateWaves(dt);
        updateSpawns(dt);
        /* 脱战自动恢复：5 秒未受伤开始回血（每秒 5 点） */
        if (time - PLAYER.lastHurt > 5 && PLAYER.health < PLAYER.maxHealth) {
            PLAYER.health = Math.min(PLAYER.maxHealth, PLAYER.health + 5 * dt);
            updateHealthUI();
        }
        /* 最近敌人位置指示器（屏幕边缘箭头 + 距离） */
        updateEnemyIndicator();
        /* 连杀计时 */
        if (comboTimer > 0) { comboTimer -= dt; if (comboTimer <= 0) { combo = 0; comboMult = 1; updateScoreUI(); } }
        /* 准星扩散（移动时扩散） */
        const movingNow = keys.KeyW || keys.KeyA || keys.KeyS || keys.KeyD || keys.ArrowUp || keys.ArrowDown || keys.ArrowLeft || keys.ArrowRight;
        if (movingNow) crosshairSpread(0.012);
        updateCrosshair(dt, movingNow);
        /* 数据碎片下落 */
        for (let i = dataFragments.length - 1; i >= 0; i--) {
            const f = dataFragments[i];
            f.userData.vy -= 20 * dt;
            f.position.y += f.userData.vy * dt;
            f.rotation.x += dt * 1.5; f.rotation.y += dt;
            if (f.position.y < 0.2) {
                scene.remove(f);
                dataFragments.splice(i, 1);
                spawnDataFragment();
            }
        }
        /* 漂浮粒子与天空流动 */
        floatPts.rotation.y += dt * 0.008;
        skyMat.uniforms.uTime.value = time;
        grid.material.opacity = 0.3 + Math.sin(time * 2) * 0.15; // 网格脉冲
        /* 边界墙闪烁 */
        wallMat.opacity = 0.1 + Math.sin(time * 3.2) * 0.07 + 0.07;
        /* 阴影仅玩家附近 */
        mainLight.position.set(PLAYER.pos.x + 22, 60, PLAYER.pos.z + 14);
        mainLight.target.position.copy(PLAYER.pos);
        mainLight.target.updateMatrixWorld();
    } else if (gameState === 'dead') {
        updateDeath(dt);
        updateParticles(dt);
    }

    /* 渲染 */
    renderer.render(scene, camera);
}
animate();

/* 窗口自适应 */
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

/* 标记游戏就绪（供父页面探测） */
window.__FPS_GAME_READY__ = true;
/* 广播就绪事件给父页面（用于隐藏占位层） */
try {
    if (window.parent && window.parent.postMessage) {
        window.parent.postMessage({ type: 'plgame-ready' }, '*');
    }
} catch (e) {}
