// Global Game State
let isPlaying = false;
let scene, camera, renderer;
let car;
let speed = 0;
let maxSpeed = 320; // km/h
let acceleration = 0.5;
let deceleration = 1.0;
let steering = 0;
let angle = 0;
let cameraMode = 0; // 0 = 3rd Person, 1 = 1st Person (Cockpit)
let steeringWheel;
let dustSystem;

// Physics and Collisions
const opponents = [];
let trackCurve;
let trackPoints = [];
const colliders = []; // Store static obstacles
let gear = 1;
let currentLap = 1;
const totalLaps = 3;
let lastProgress = 0;
let hasReachedCheckpoint = false;

// Keys
const keys = { w: false, a: false, s: false, d: false };

// UI Elements
const mainMenu = document.getElementById('main-menu');
const teamMenu = document.getElementById('team-menu');
const teamListContainer = document.getElementById('team-list-container');
const trackMenu = document.getElementById('track-menu');
const hud = document.getElementById('hud');
const speedValue = document.getElementById('speed-value');
const rpmFill = document.getElementById('rpm-fill');
const gearValue = document.getElementById('gear-value');

let playerTeamIndex = 0;

// Teams Data
const teams = [
    { name: 'McLaren', driver: 'Oscar Piastri / Lando Norris', primary: 0xff8000, secondary: 0x121212, accent: 0x1e90ff },
    { name: 'Mercedes', driver: 'George Russell / Kimi Antonelli', primary: 0x00d2be, secondary: 0x000000, accent: 0xffffff },
    { name: 'Red Bull', driver: 'Max Verstappen / Isack Hadjar', primary: 0x0600ef, secondary: 0xffd700, accent: 0xe10600 },
    { name: 'Ferrari', driver: 'Charles Leclerc / Lewis Hamilton', primary: 0xe10600, secondary: 0x121212, accent: 0xffd700 },
    { name: 'Williams', driver: 'Alexander Albon / Carlos Sainz', primary: 0x005aff, secondary: 0xffffff, accent: 0x121212 },
    { name: 'Racing Bulls', driver: 'Arvid Lindblad / Liam Lawson', primary: 0x0000ff, secondary: 0xffffff, accent: 0x121212 },
    { name: 'Haas', driver: 'Esteban Ocon / Oliver Bearman', primary: 0xffffff, secondary: 0xe10600, accent: 0x000000 },
    { name: 'Aston Martin', driver: 'Fernando Alonso / Lance Stroll', primary: 0x006f62, secondary: 0xcdef00, accent: 0x000000 },
    { name: 'Audi', driver: 'Nico Hulkenberg / Gabriel Bortoleto', primary: 0x000000, secondary: 0xe10600, accent: 0xffffff },
    { name: 'Alpine', driver: 'Pierre Gasly / Franco Colapinto', primary: 0xff69b4, secondary: 0x0090ff, accent: 0x000000 },
    { name: 'Cadillac', driver: 'Valtteri Bottas / Sergio Perez', primary: 0xd4af37, secondary: 0x000000, accent: 0xffffff }
];

// Initialize 3D Engine
function initEngine() {
    const canvas = document.getElementById('game-canvas');
    if (!canvas) return;
    
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x87ceeb, 0.001);

    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 5000);
    
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffeedd, 3.0);
    dirLight.position.set(-200, 300, 200);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 4096;
    dirLight.shadow.mapSize.height = 4096;
    dirLight.shadow.camera.near = 0.5;
    dirLight.shadow.camera.far = 5000;
    dirLight.shadow.camera.left = -1000;
    dirLight.shadow.camera.right = 1000;
    dirLight.shadow.camera.top = 1000;
    dirLight.shadow.camera.bottom = -1000;
    scene.add(dirLight);

    window.addEventListener('resize', onWindowResize, false);
    
    if (teamListContainer) {
        teamListContainer.innerHTML = '';
        teams.forEach((team, index) => {
            const hexColor = '#' + team.primary.toString(16).padStart(6, '0');
            teamListContainer.innerHTML += `
                <div class="team-card" onclick="selectTeam(${index})">
                    <div class="team-image" style="background-color: ${hexColor};">
                         <div style="position:absolute; bottom:10px; left:10px; color:white; font-size:10px; opacity:0.7;">TEAM LIVERY</div>
                    </div>
                    <div class="team-info">
                        <p style="color:${hexColor}; font-weight:bold;">FORMULA 1</p>
                        <h3>${team.name}</h3>
                        <p>${team.driver}</p>
                    </div>
                </div>
            `;
        });
    }
}

// UI Functions
window.showTeamSelection = function(mode) {
    mainMenu.classList.add('hidden');
    teamMenu.classList.remove('hidden');
};

window.selectTeam = function(index) {
    playerTeamIndex = index;
    teamMenu.classList.add('hidden');
    trackMenu.classList.remove('hidden');
};

window.backToMainMenu = function() {
    teamMenu.classList.add('hidden');
    trackMenu.classList.add('hidden');
    hud.classList.add('hidden');
    mainMenu.classList.remove('hidden');
    isPlaying = false;
};

window.startGame = function(trackId) {
    trackMenu.classList.add('hidden');
    hud.classList.remove('hidden');
    currentLap = 1;
    lastProgress = 0;
    hasReachedCheckpoint = false;
    const lapEl = document.getElementById('lap-count');
    if (lapEl) lapEl.innerText = `1/${totalLaps}`;
    
    loadTrack(trackId);
    isPlaying = true;
};

function createSmokeTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 128; canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.5, 'rgba(255,255,255,0.5)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(canvas);
}

function createGrassTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 512;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#2d5a27';
    ctx.fillRect(0, 0, 512, 512);
    for(let i=0; i<15000; i++) {
        ctx.fillStyle = Math.random() > 0.5 ? '#3a6b32' : '#264d21';
        ctx.fillRect(Math.random() * 512, Math.random() * 512, 4, 4);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(100, 100); 
    return texture;
}

function createCurbTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = '#e10600';
    for(let i=-128; i<512; i+=128) {
        ctx.beginPath();
        ctx.moveTo(i, 0); ctx.lineTo(i+64, 0); ctx.lineTo(i+16, 128); ctx.lineTo(i-48, 128);
        ctx.fill();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(500, 1); 
    return texture;
}

const trackData = [
    { name: 'Mônaco', bg: 0x87ceeb, ground: 0x555555, type: 'street', points: [ 
        [0,0,0], [300,0,0], [450,0,-200], [600,0,-450], [500,0,-750], [300,0,-900], [0,0,-1000], [-300,0,-900], [-500,0,-700], [-600,0,-300], [-300,0,-100], [0,0,0] 
    ] },
    { name: 'Monza', bg: 0x6bb5ff, ground: 0x2d5a27, type: 'classic', points: [ 
        [0,0,0], [1000,0,0], [1200,0,-200], [1100,0,-1200], [0,0,-1400], [-200,0,-1200], [-100,0,-300], [-300,0,-100], [0,0,0] 
    ] },
    { name: 'Spa', bg: 0x7a8a99, ground: 0x3a4f35, type: 'mountain', points: [ 
        [0,0,0], [300, -30, -150], [600, 60, -600], [450, 150, -1200], [0, 120, -1500], [-600, 60, -1400], [-900, 0, -600], [-300, -30, -150], [0,0,0] 
    ] },
    { name: 'Silverstone', bg: 0x87ceeb, ground: 0x4a7c36, type: 'classic', points: [ 
        [0,0,0], [600,0,0], [900,0,-450], [750,0,-1100], [150,0,-1300], [-450,0,-1100], [-750,0,-450], [-300,0,0], [0,0,0] 
    ] },
    { name: 'Suzuka', bg: 0x6bb5ff, ground: 0x4a7c36, type: 'suzuka', points: [ 
        [0,0,0], [450,30,0], [600,60,-300], [450,90,-800], [0,60,-650], [-450,30,-300], [-600,0,0], [-300,0,150], [-150,0,0] 
    ] },
    { name: 'Interlagos', bg: 0x87ceeb, ground: 0x2d5a27, type: 'forest', points: [ 
        [0,0,0], [300,-45,0], [450,-30,300], [150,15,600], [-150,45,450], [-450,15,150], [-300,-30,0], [0,0,0] 
    ] },
    { name: 'Spielberg', bg: 0x87ceeb, ground: 0x3a4f35, type: 'mountain', points: [ 
        [0,0,0], [600,60,0], [750,90,-150], [600,30,-900], [0,0,-1100], [-150,0,-300], [0,0,0] 
    ] }
];

function loadTrack(trackId) {
    if (!scene) return;
    while(scene.children.length > 2) { scene.remove(scene.children[2]); }
    colliders.length = 0; opponents.length = 0;

    const tData = trackData[trackId];
    scene.background = new THREE.Color(tData.bg);
    scene.fog = new THREE.Fog(tData.bg, 100, 2000);

    const groundGeo = new THREE.PlaneGeometry(8000, 8000);
    const groundMat = new THREE.MeshStandardMaterial({ 
        color: tData.type === 'street' ? tData.ground : 0xffffff,
        map: tData.type === 'street' ? null : createGrassTexture(),
        roughness: 1.0 
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.55; ground.receiveShadow = true;
    scene.add(ground);

    const cloudGeo = new THREE.SphereGeometry(30, 8, 8);
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 });
    for(let i=0; i<60; i++) {
        const cloud = new THREE.Mesh(cloudGeo, cloudMat);
        cloud.position.set((Math.random()-0.5)*4000, 300 + Math.random()*200, (Math.random()-0.5)*4000);
        cloud.scale.set(6, 1.2, 4); scene.add(cloud);
    }

    const vecs = tData.points.map(p => new THREE.Vector3(p[0], 0, p[1]));
    trackCurve = new THREE.CatmullRomCurve3(vecs); trackCurve.closed = true;
    trackPoints = trackCurve.getPoints(1500);

    const trackGeo = new THREE.TubeGeometry(trackCurve, 1000, 10, 8, true);
    const trackMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 });
    const trackMesh = new THREE.Mesh(trackGeo, trackMat);
    trackMesh.scale.y = 0.02; trackMesh.receiveShadow = true; scene.add(trackMesh);

    const curbGeo = new THREE.TubeGeometry(trackCurve, 1000, 10.8, 8, true);
    const curbMat = new THREE.MeshStandardMaterial({ map: createCurbTexture(), roughness: 0.8 });
    const curbMesh = new THREE.Mesh(curbGeo, curbMat);
    curbMesh.scale.y = 0.015; curbMesh.position.y = -0.01; curbMesh.receiveShadow = true; scene.add(curbMesh);

    const finishLine = new THREE.Mesh(new THREE.BoxGeometry(22, 0.1, 3), new THREE.MeshStandardMaterial({ color: 0xffffff }));
    const startPos = trackCurve.getPointAt(0); const startTangent = trackCurve.getTangentAt(0);
    finishLine.position.set(startPos.x, startPos.y + 0.05, startPos.z);
    finishLine.rotation.y = Math.atan2(startTangent.x, startTangent.z); scene.add(finishLine);

    generateScenery(tData.type);

    const dustGeo = new THREE.BufferGeometry();
    const dustPositions = new Float32Array(500 * 3);
    for(let i=0; i<500; i++) dustPositions[i*3+1] = -100;
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    dustSystem = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xcccccc, size: 3.5, map: createSmokeTexture(), transparent: true, opacity: 0.35, depthWrite: false }));
    scene.add(dustSystem);

    car = createCarModel(teams[playerTeamIndex], true);
    car.position.set(startPos.x, startPos.y || 0, startPos.z);
    angle = Math.atan2(startTangent.x, startTangent.z); car.rotation.y = angle; speed = 0;
    scene.add(car);

    let aiIndex = 0;
    for(let i=0; i<teams.length; i++) {
        if(i === playerTeamIndex) continue;
        const oppCar = createCarModel(teams[i], false);
        const progress = ((aiIndex + 1) * 0.05) % 1.0; 
        const pos = trackCurve.getPointAt(progress); const tangent = trackCurve.getTangentAt(progress);
        oppCar.position.set(pos.x, pos.y || 0, pos.z); oppCar.rotation.y = Math.atan2(tangent.x, tangent.z);
        scene.add(oppCar);
        opponents.push({ mesh: oppCar, progress: progress, speed: 0.0003 + (Math.random() * 0.0002) });
        aiIndex++;
    }
}

function generateScenery(type) {
    const isDesert = type === 'desert';
    
    // Only 2 Large Grandstands per track, placed at start and mid-point
    const standPoints = [0.05, 0.5];
    standPoints.forEach((progress, idx) => {
        const pos = trackCurve.getPointAt(progress);
        const tangent = trackCurve.getTangentAt(progress);
        const normal = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
        const dist = 60; // Increased distance to be parallel and safe
        const side = idx === 0 ? 1 : -1; // Alternate sides
        
        const standGroup = new THREE.Group();
        for(let tier=0; tier<6; tier++) {
            const tMesh = new THREE.Mesh(new THREE.BoxGeometry(80, 2.5, 6), new THREE.MeshStandardMaterial({color: 0x444444}));
            tMesh.position.set(0, tier * 2.5, tier * 5);
            standGroup.add(tMesh);
            
            for(let f=0; f<15; f++) {
                const fan = new THREE.Mesh(new THREE.BoxGeometry(1.8, 3, 1.8), new THREE.MeshStandardMaterial({ color: Math.random() > 0.5 ? 0xcc0000 : 0x0000cc }));
                fan.position.set(-35 + f*5, tier*2.5 + 2.5, tier*5);
                standGroup.add(fan);
                const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.7, 8, 8), new THREE.MeshStandardMaterial({color: 0xffe0bd}));
                helmet.position.set(fan.position.x, fan.position.y + 1.8, fan.position.z);
                standGroup.add(helmet);
            }
        }
        const roof = new THREE.Mesh(new THREE.BoxGeometry(85, 1.5, 40), new THREE.MeshStandardMaterial({color: 0x222222}));
        roof.position.set(0, 20, 15); standGroup.add(roof);
        
        const standPos = pos.clone().add(normal.multiplyScalar(dist * side));
        standGroup.position.copy(standPos); standGroup.rotation.y = Math.atan2(tangent.x, tangent.z) + (side > 0 ? 0 : Math.PI);
        standGroup.castShadow = true; scene.add(standGroup);
        colliders.push({ position: standPos, radius: 50 });
    });

    const mtMat = new THREE.MeshStandardMaterial({ color: isDesert ? 0xcd853f : 0x3d2b1f, flatShading: true });
    for(let i=0; i<80; i++) {
        const pos = new THREE.Vector3((Math.random()-0.5)*5000, 0, (Math.random()-0.5)*5000);
        let tooClose = false;
        for(let p of trackPoints) { if (pos.distanceTo(p) < 250) tooClose = true; }
        if(!tooClose && pos.length() > 400) {
            const size = 150 + Math.random() * 300;
            const mt = new THREE.Mesh(new THREE.DodecahedronGeometry(size, 1), mtMat);
            mt.position.set(pos.x, -size*0.4, pos.z); mt.rotation.y = Math.random()*Math.PI; mt.scale.y = 1.8 + Math.random();
            mt.castShadow = mt.receiveShadow = true; scene.add(mt);
            colliders.push({ position: pos.clone().setY(0), radius: size * 0.8 });
        }
    }

    if (type === 'street') {
        const bMat = new THREE.MeshStandardMaterial({ color: 0xcccccc });
        for(let i=0; i<120; i++) {
            const pos = new THREE.Vector3((Math.random()-0.5)*3000, 75, (Math.random()-0.5)*3000);
            let tooClose = false;
            for(let p of trackPoints) { if(pos.distanceTo(p) < 120) tooClose = true; }
            if(!tooClose) {
                const b = new THREE.Mesh(new THREE.BoxGeometry(80, 200, 80), bMat);
                b.position.copy(pos); b.castShadow = b.receiveShadow = true; scene.add(b);
                colliders.push({ position: pos.clone().setY(0), radius: 45 });
            }
        }
    }
}

function createCarModel(team, isPlayer) {
    const group = new THREE.Group();
    const matPrimary = new THREE.MeshPhysicalMaterial({ color: team.primary, roughness: 0.1, metalness: 0.9, clearcoat: 1.0 });
    const matSecondary = new THREE.MeshStandardMaterial({ color: team.secondary, roughness: 0.1, metalness: 0.8 });
    const matAccent = new THREE.MeshStandardMaterial({ color: team.accent });
    const matBlack = new THREE.MeshStandardMaterial({ color: 0x121212 });
    const matTyre = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 1.0 });

    const cRear = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.6, 2.5), matPrimary); cRear.position.set(0, 0.4, -0.5); cRear.castShadow = cRear.receiveShadow = true; group.add(cRear);
    const cFront = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.4, 3.0), matPrimary); cFront.position.set(0, 0.35, 2.0); cFront.castShadow = cFront.receiveShadow = true; group.add(cFront);
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 1.5), matSecondary); sideL.position.set(0.9, 0.4, 0); sideL.castShadow = true; group.add(sideL);
    const sideR = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 1.5), matSecondary); sideR.position.set(-0.9, 0.4, 0); sideR.castShadow = true; group.add(sideR);
    const airbox = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.4, 0.8), matSecondary); airbox.position.set(0, 0.9, -0.2); airbox.castShadow = true; group.add(airbox);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.5, 4), matPrimary); nose.rotation.x = Math.PI/2; nose.rotation.y = Math.PI/4; nose.position.set(0, 0.3, 4.0); nose.castShadow = true; group.add(nose);
    const fWing = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.1, 1.0), matPrimary); fWing.position.set(0, 0.15, 4.3); fWing.castShadow = true; group.add(fWing);
    const rWing = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.1, 1.2), matAccent); rWing.position.set(0, 1.2, -2.4); rWing.castShadow = true; group.add(rWing);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.05, 8, 16, Math.PI), matBlack); halo.position.set(0, 0.85, 0.8); halo.rotation.x = -Math.PI/2; group.add(halo);

    const createW = (x, z, isL) => {
        const wg = new THREE.Group();
        const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.7, 24), matTyre); tire.rotation.z = Math.PI/2; tire.castShadow = true; wg.add(tire);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.05, 8, 24), matAccent); rim.rotation.y = Math.PI/2; rim.position.x = isL ? 0.36 : -0.36; wg.add(rim);
        wg.position.set(x, 0.6, z); group.add(wg);
    };
    createW(1.3, 2.2, true); createW(-1.3, 2.2, false); createW(1.4, -1.8, true); createW(-1.4, -1.8, false);

    const driverGroup = new THREE.Group(); driverGroup.position.set(0, 0.7, 0.5);
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 16), new THREE.MeshStandardMaterial({color: 0xffffff})); helmet.position.y = 0.45; helmet.castShadow = true; driverGroup.add(helmet);
    if (isPlayer) {
        steeringWheel = new THREE.Group(); steeringWheel.position.set(0, 0.1, 0.9); steeringWheel.rotation.x = -Math.PI/6;
        steeringWheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.04, 16, 32), new THREE.MeshStandardMaterial({color: 0xffffff})));
        driverGroup.add(steeringWheel);
    }
    group.add(driverGroup); return group;
}

function onWindowResize() { if(camera) { camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); } if(renderer) renderer.setSize(window.innerWidth, window.innerHeight); }
window.addEventListener('keydown', (e) => { if(keys.hasOwnProperty(e.key.toLowerCase())) keys[e.key.toLowerCase()] = true; if(e.key.toLowerCase() === 'c') cameraMode = (cameraMode + 1) % 2; });
window.addEventListener('keyup', (e) => { if(keys.hasOwnProperty(e.key.toLowerCase())) keys[e.key.toLowerCase()] = false; });

function animate() {
    requestAnimationFrame(animate);
    const delta = clock.getDelta();
    if (isPlaying && car) {
        if (keys.w) speed += acceleration; else if (keys.s) speed -= deceleration * 2; else { speed -= Math.sign(speed) * deceleration * delta * 50; if(Math.abs(speed) < 1) speed = 0; }
        speed = Math.max(-50, Math.min(speed, maxSpeed));
        if (speed !== 0) { const steer = (keys.a ? 1 : 0) + (keys.d ? -1 : 0); angle += steer * 1.5 * delta * Math.max(0.2, 1 - (Math.abs(speed)/maxSpeed)*0.5); }
        car.rotation.y = angle; car.position.x += Math.sin(angle) * speed * 0.2 * delta; car.position.z += Math.cos(angle) * speed * 0.2 * delta;

        if (trackPoints.length > 0) {
            let minDist = Infinity; let closestP = null; let closeIdx = 0;
            for(let i=0; i<trackPoints.length; i++) {
                const dSq = car.position.distanceToSquared(trackPoints[i]);
                if (dSq < minDist) { minDist = dSq; closestP = trackPoints[i]; closeIdx = i; }
            }
            if (minDist > 144) { if (speed > 40) speed -= deceleration * delta * 400; car.position.y = THREE.MathUtils.lerp(car.position.y, -0.55, 0.1); }
            else { car.position.y = THREE.MathUtils.lerp(car.position.y, closestP.y, 0.2); }

            const prog = closeIdx / trackPoints.length;
            if (prog > 0.4 && prog < 0.6) hasReachedCheckpoint = true;
            if (hasReachedCheckpoint && lastProgress > 0.8 && prog < 0.2) {
                currentLap++; hasReachedCheckpoint = false;
                if (currentLap > totalLaps) { alert("CORRIDA FINALIZADA!"); backToMainMenu(); }
                else { const el = document.getElementById('lap-count'); if(el) el.innerText = `${currentLap}/${totalLaps}`; }
            }
            lastProgress = prog;
        }

        for(let col of colliders) { if (car.position.distanceTo(col.position) < col.radius) { speed = 0; car.position.add(car.position.clone().sub(col.position).normalize().multiplyScalar(0.5)); } }
        opponents.forEach(opp => { if (car.position.distanceTo(opp.mesh.position) < 5) { speed *= 0.5; car.position.add(car.position.clone().sub(opp.mesh.position).normalize().multiplyScalar(0.5)); } });
        if (steeringWheel) steeringWheel.rotation.z = THREE.MathUtils.lerp(steeringWheel.rotation.z, ((keys.a?1:0)+(keys.d?-1:0)) * Math.PI/3, 0.1);

        if (cameraMode === 0) {
            const off = new THREE.Vector3(0, 3, -8).applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
            camera.position.lerp(car.position.clone().add(off), 0.1); camera.lookAt(car.position.clone().add(new THREE.Vector3(0, 1, 0)));
        } else {
            const h = new THREE.Vector3(0, 1.1, 0.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
            camera.position.copy(car.position).add(h);
            const f = new THREE.Vector3(0, 1.0, 10).applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
            camera.lookAt(car.position.clone().add(f));
        }

        opponents.forEach(opp => {
            opp.progress = (opp.progress + opp.speed * delta * 60) % 1.0;
            const p1 = trackCurve.getPointAt(opp.progress); const p2 = trackCurve.getPointAt((opp.progress + 0.01) % 1.0);
            opp.mesh.position.copy(p1); opp.mesh.lookAt(p2);
        });

        if (Math.abs(speed) > 20 && dustSystem) {
            const pos = dustSystem.geometry.attributes.position.array;
            for(let i=0; i<500; i++) {
                pos[i*3+1] += 0.2; pos[i*3] += (Math.random()-0.5)*0.5; pos[i*3+2] += (Math.random()-0.5)*0.5;
                if (pos[i*3+1] > 8 || Math.random() < 0.05) {
                    const l = new THREE.Vector3((Math.random()-0.5)*2, 0, -2.5).applyAxisAngle(new THREE.Vector3(0,1,0), angle);
                    pos[i*3] = car.position.x+l.x; pos[i*3+1] = car.position.y; pos[i*3+2] = car.position.z+l.z;
                }
            }
            dustSystem.geometry.attributes.position.needsUpdate = true;
        }

        speedValue.innerText = Math.abs(Math.floor(speed));
        const absS = Math.abs(speed); gear = absS < 5 ? 1 : Math.min(8, Math.ceil(absS/40)); gearValue.innerText = keys.s && speed < 0 ? 'R' : gear;
        rpmFill.style.width = Math.min(100, Math.max(10, ((absS - (gear-1)*40)/40)*100)) + '%';
    }
    if(renderer && scene && camera) renderer.render(scene, camera);
}

const clock = new THREE.Clock();
initEngine();
animate();
