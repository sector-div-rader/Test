/* ============================================================================
   js/scene3d.js — 陽光卡通渲染 3D 礁湖群島 ＋ 4階段動態興建建築 ＋ 2.5D 繪本雙引擎
   ============================================================================ */
window.Scene3D = (function () {
  let use3D = false;
  let webglAvailable = false;

  let scene, camera, renderer;
  let oceanUniforms = null;
  let lighthouseBeam, lighthouseOwlHead;
  let boatGroup, characterGroup, wakeRing;
  let chestGroup;
  let seagulls = [];
  let clouds3D = [];
  let fireworks = [];
  let foamRings = [];

  const islandMeshes = {};
  const islandArchitectureGroups = {};
  const islandBuildStageCache = {};
  const nodeMeshes = {};
  const interactiveTargets = [];

  let boatTargetPos = null;
  let cameraTargetLook = null;
  let cameraAngle = 0;
  let cameraDistance = 21.5;
  let cameraHeight = 14.5;

  let isDragging = false;
  let prevPointer = { x: 0, y: 0 };
  let pointerDownPos = { x: 0, y: 0 };
  let raycaster = null;
  let pointerNDC = null;
  let clock = null;

  let cachedState = null;
  let cachedIslands = [];
  let cachedBanks = {};

  let callbacks = {
    onSelectIsland: null,
    onSelectLevel: null,
    onOpenChest: null
  };

  /* 3D 與 2.5D 座標表（自動兼容不同版本 config.js） */
  const FALLBACK_POS_3D = {
    chi:  { x: -6.5, z: -1.6 },
    math: { x: 0,    z: -6.8 },
    eng:  { x: 6.5,  z: -1.6 },
    hum:  { x: -6.5, z: 4.8 },
    sci:  { x: 6.5,  z: 4.8 },
    mus:  { x: 0,    z: 7.4 }
  };

  const POS_2D = {
    chi:  { left: '22%', top: '34%' },
    math: { left: '50%', top: '20%' },
    eng:  { left: '78%', top: '34%' },
    hum:  { left: '22%', top: '65%' },
    sci:  { left: '78%', top: '65%' },
    mus:  { left: '50%', top: '81%' }
  };

  /* 各島 4 階段興建專屬地標圖示（供 2.5D 繪本海圖與建築卡片使用） */
  const STAGE_EMOJIS = {
    chi:  ['🏕️', '⛵', '🏯', '📚', '👑'],
    math: ['🏕️', '🌉', '🔮', '🔭', '🏰'],
    mus:  ['🐚', '🎹', '🎶', '🎻', '🎡'],
    eng:  ['🪧', '🚌', '☎️', '🕰️', '👑'],
    hum:  ['🌱', '🌻', '🏡', '🌬️', '☀️'],
    sci:  ['🔍', '⛺', '🌿', '🚀', '🛸']
  };

  function getIslandPos(isl) {
    if (isl && isl.pos && typeof isl.pos.x === 'number' && typeof isl.pos.z === 'number') return isl.pos;
    if (isl && isl.position && typeof isl.position.x === 'number' && typeof isl.position.z === 'number') return isl.position;
    if (isl && typeof isl.x === 'number' && typeof isl.z === 'number') return { x: isl.x, z: isl.z };
    return FALLBACK_POS_3D[isl && isl.id] || { x: 0, z: 0 };
  }

  function getIslandBuildStage(isl, state) {
    if (!isl || !state || !state.clearedLevels) return 0;
    return (isl.levels || []).filter(l => !!state.clearedLevels[l.id]).length;
  }

  function getDefaultCamDistance(width) {
    return width < 650 ? 27.5 : 21.5;
  }

  function init(canvasId, containerId, labelsContainerId, userCallbacks) {
    callbacks = { ...callbacks, ...userCallbacks };
    cachedIslands = window.ISLANDS_CONFIG || [];

    const canvas = document.getElementById(canvasId);
    const container = document.getElementById(containerId);

    if (typeof window.THREE !== 'undefined' && canvas && container) {
      try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
        canvas.addEventListener('webglcontextlost', e => {
          e.preventDefault();
          webglAvailable = false;
          activate2DMode();
        }, false);

        webglAvailable = true;
        use3D = true;
        init3DEngine(canvas, container, labelsContainerId);
      } catch (err) {
        console.warn('3D 引擎已自動切換至 2.5D 繪本海圖模式：', err);
        webglAvailable = false;
        use3D = false;
        activate2DMode();
      }
    } else {
      activate2DMode();
    }
  }

  /* ==========================================================================
     2.5D 繪本動態群島海圖引擎
     ========================================================================== */
  function activate2DMode() {
    use3D = false;
    const canvas = document.getElementById('three-canvas');
    const labels = document.getElementById('island-labels');
    const fbLayer = document.getElementById('fallback-2d-layer');
    const tipEl = document.getElementById('map-tip-text');
    const toggleBtn = document.getElementById('btn-toggle-view');

    if (canvas) canvas.style.display = 'none';
    if (labels) labels.style.display = 'none';
    if (fbLayer) fbLayer.style.display = 'block';
    if (tipEl) tipEl.textContent = '⛵ 繪本海圖模式：點擊任何小島，揚帆答題興建王國！';
    if (toggleBtn) toggleBtn.textContent = '🧊 3D海域';

    render2DLayer();
  }

  function render2DLayer() {
    const fbLayer = document.getElementById('fallback-2d-layer');
    if (!fbLayer) return;

    const st = window.AppState || { currentIslandId: 'chi', chestOpened: false, clearedLevels: {} };
    const currentId = st.currentIslandId || 'chi';
    const boatPos = POS_2D[currentId] || POS_2D.chi;

    let html = `
      <div class="fb-lighthouse" title="貓頭鷹智慧燈塔">
        🗼<span>智慧燈塔</span>
      </div>
      <div id="fb-boat-el" class="fb-boat" style="left: ${boatPos.left}; top: calc(${boatPos.top} + 38px);">⛵</div>
    `;

    if (!st.chestOpened) {
      html += `<div id="fb-chest-el" class="fb-chest" title="點擊開啟神秘寶箱">🎁</div>`;
    }

    (window.ISLANDS_CONFIG || []).forEach(isl => {
      const p = POS_2D[isl.id] || { left: '50%', top: '50%' };
      const stage = getIslandBuildStage(isl, st);
      const isReady = isl.ready || (isl.levels || []).some(
        l => (cachedBanks[l.id] && cachedBanks[l.id].length > 0) || (l.questions && l.questions.length > 0)
      );
      const isActive = isl.id === currentId;
      const stageIcons = STAGE_EMOJIS[isl.id] || [isl.icon, isl.icon, isl.icon, isl.icon, isl.icon];
      const displayIcon = isReady ? stageIcons[stage] : isl.icon;

      html += `
        <div class="fb-island-node ${isReady ? '' : 'locked-isl'} ${isActive ? 'active' : ''}"
             data-isl="${isl.id}"
             style="left: ${p.left}; top: ${p.top};">
          <div class="fb-island-foam">
            <div class="fb-island-disc">
              <span class="fb-build-emoji">${displayIcon}</span>
              ${isReady ? `<span class="fb-lv-badge">Lv.${stage}</span>` : ''}
            </div>
          </div>
          <div class="fb-island-pill">${isl.name}</div>
        </div>
      `;
    });

    fbLayer.innerHTML = html;

    fbLayer.querySelectorAll('.fb-island-node').forEach(node => {
      node.onclick = () => {
        if (callbacks.onSelectIsland) callbacks.onSelectIsland(node.dataset.isl, true);
      };
    });

    const chestEl = document.getElementById('fb-chest-el');
    if (chestEl) {
      chestEl.onclick = () => {
        if (callbacks.onOpenChest) callbacks.onOpenChest();
      };
    }
  }

  function toggleViewMode() {
    if (!webglAvailable) {
      alert('目前瀏覽器 WebGL 資源已滿（可能開啟過多分頁），已為你啟用順暢 2.5D 繪本海圖模式！');
      return false;
    }
    use3D = !use3D;
    const canvas = document.getElementById('three-canvas');
    const labels = document.getElementById('island-labels');
    const fbLayer = document.getElementById('fallback-2d-layer');
    const tipEl = document.getElementById('map-tip-text');

    if (use3D) {
      if (fbLayer) fbLayer.style.display = 'none';
      if (canvas) canvas.style.display = 'block';
      if (labels) labels.style.display = 'block';
      if (tipEl) tipEl.textContent = '👆 拖曳旋轉陽光海域・點擊任何 3D 小島興建王國！';
    } else {
      activate2DMode();
    }
    return use3D;
  }

  /* ==========================================================================
     3D 卡通渲染（Toon Shading）＋ 動態礁湖水波著色器引擎
     ========================================================================== */
  function createToonMaterial(hexColor, options = {}) {
    return new THREE.MeshToonMaterial({
      color: hexColor,
      emissive: options.emissive || 0x000000,
      emissiveIntensity: options.emissiveIntensity || 0
    });
  }

  function init3DEngine(canvas, container, labelsContainerId) {
    boatTargetPos = new THREE.Vector3(-6.5, 0.28, -1.6);
    cameraTargetLook = new THREE.Vector3(0, 0.6, 1.0);
    raycaster = new THREE.Raycaster();
    pointerNDC = new THREE.Vector2();
    clock = new THREE.Clock();

    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x7dd3fc, 0.011);

    const w = container.clientWidth || window.innerWidth || 360;
    const h = container.clientHeight || 320;
    cameraDistance = getDefaultCamDistance(w);

    camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 150);
    updateCameraPosition(true);

    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    // 明亮陽光三點照明
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x38bdf8, 1.25);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfffbeb, 1.15);
    sunLight.position.set(14, 26, 14);
    scene.add(sunLight);

    const fillLight = new THREE.DirectionalLight(0x7dd3fc, 0.5);
    fillLight.position.set(-14, 12, -12);
    scene.add(fillLight);

    buildLagoonShaderOcean();
    buildCentralLighthouse();
    buildAllIslands();
    buildExplorerBoat();
    buildMysteryChest();
    buildSeagullsAndClouds();
    createIslandLabels(labelsContainerId);
    setupControls(canvas);

    window.addEventListener('resize', () => {
      if (!use3D || !container.clientWidth || !container.clientHeight) return;
      camera.aspect = container.clientWidth / container.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    });

    animate();
  }

  /* 自訂 GLSL 熱帶礁湖漸層水波著色器 */
  function buildLagoonShaderOcean() {
    const configs = window.ISLANDS_CONFIG || [];
    const islandVecs = [];
    for (let i = 0; i < 6; i++) {
      const p = configs[i] ? getIslandPos(configs[i]) : { x: 0, z: 0 };
      islandVecs.push(new THREE.Vector2(p.x, p.z));
    }

    oceanUniforms = {
      uTime: { value: 0 },
      uIslands: { value: islandVecs }
    };

    const vertexShader = `
      uniform float uTime;
      varying vec3 vWorldPos;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        float w1 = sin(worldPos.x * 0.42 + uTime * 1.6) * 0.12;
        float w2 = cos(worldPos.z * 0.38 + uTime * 1.3) * 0.12;
        worldPos.y += w1 + w2;
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `;

    const fragmentShader = `
      uniform float uTime;
      uniform vec2 uIslands[6];
      varying vec3 vWorldPos;

      void main() {
        vec3 deepSea = vec3(0.01, 0.52, 0.78);
        vec3 midLagoon = vec3(0.14, 0.78, 0.85);
        vec3 shallowReef = vec3(0.42, 0.94, 0.92);

        float minDist = 999.0;
        for (int i = 0; i < 6; i++) {
          float d = distance(vWorldPos.xz, uIslands[i]);
          minDist = min(minDist, d);
        }
        // 加上中央燈塔淺灘
        minDist = min(minDist, length(vWorldPos.xz));

        float reefFactor = smoothstep(6.2, 2.5, minDist);
        vec3 col = mix(deepSea, midLagoon, smoothstep(14.0, 4.5, minDist));
        col = mix(col, shallowReef, reefFactor * 0.75);

        // 陽光波紋高光網格
        float ripple = sin(vWorldPos.x * 1.6 + uTime * 2.1) * cos(vWorldPos.z * 1.6 - uTime * 1.7);
        float sparkle = smoothstep(0.68, 0.95, ripple);
        col += vec3(0.28, 0.34, 0.36) * sparkle;

        // 島嶼邊緣動態白浪圈
        float foamWave = sin((minDist - uTime * 0.65) * 4.5);
        float shoreMask = smoothstep(4.2, 2.7, minDist) * smoothstep(2.2, 2.7, minDist);
        float foam = smoothstep(0.55, 0.85, foamWave) * shoreMask;
        col = mix(col, vec3(1.0, 1.0, 1.0), foam * 0.65);

        gl_FragColor = vec4(col, 1.0);
      }
    `;

    const geo = new THREE.PlaneGeometry(120, 120, 48, 48);
    geo.rotateX(-Math.PI / 2);

    const mat = new THREE.ShaderMaterial({
      uniforms: oceanUniforms,
      vertexShader,
      fragmentShader
    });

    const sea = new THREE.Mesh(geo, mat);
    scene.add(sea);
  }

  function buildCentralLighthouse() {
    const group = new THREE.Group();

    const sand = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 2.6, 0.45, 16),
      createToonMaterial(0xfef08a)
    );
    sand.position.y = 0.22;
    group.add(sand);

    const rock = new THREE.Mesh(
      new THREE.CylinderGeometry(1.5, 1.9, 0.55, 12),
      createToonMaterial(0x94a3b8)
    );
    rock.position.y = 0.6;
    group.add(rock);

    const tower = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.98, 3.0, 14),
      createToonMaterial(0xffffff)
    );
    tower.position.y = 2.25;
    group.add(tower);

    const stripe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.74, 0.85, 0.85, 14),
      createToonMaterial(0xf43f5e)
    );
    stripe.position.y = 2.3;
    group.add(stripe);

    const deck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.96, 0.96, 0.16, 16),
      createToonMaterial(0xfbbf24)
    );
    deck.position.y = 3.75;
    group.add(deck);

    const lantern = new THREE.Mesh(
      new THREE.CylinderGeometry(0.52, 0.52, 0.72, 14),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    lantern.position.y = 4.18;
    group.add(lantern);

    const beamGeo = new THREE.ConeGeometry(1.6, 7.5, 16, 1, true);
    beamGeo.translate(0, -3.75, 0);
    beamGeo.rotateX(Math.PI / 2);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    lighthouseBeam = new THREE.Mesh(beamGeo, beamMat);
    lighthouseBeam.position.y = 4.18;
    group.add(lighthouseBeam);

    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(0.82, 0.85, 14),
      createToonMaterial(0xe11d48)
    );
    roof.position.y = 4.92;
    group.add(roof);

    // 燈塔陽台貓頭鷹博士
    const owl = new THREE.Group();
    owl.position.set(0, 3.85, 0.74);
    owl.scale.setScalar(0.56);

    const owlBody = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 12, 12),
      createToonMaterial(0xb45309)
    );
    owlBody.scale.set(1, 1.2, 0.9);
    owlBody.position.y = 0.55;
    owl.add(owlBody);

    const belly = new THREE.Mesh(
      new THREE.SphereGeometry(0.4, 10, 10),
      createToonMaterial(0xfef3c7)
    );
    belly.position.set(0, 0.5, 0.3);
    owl.add(belly);

    lighthouseOwlHead = new THREE.Group();
    lighthouseOwlHead.position.y = 1.25;

    const headMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.48, 12, 12),
      createToonMaterial(0xd97706)
    );
    lighthouseOwlHead.add(headMesh);

    [-0.18, 0.18].forEach(ex => {
      const eyeWhite = new THREE.Mesh(
        new THREE.SphereGeometry(0.15, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xffffff })
      );
      eyeWhite.position.set(ex, 0.05, 0.4);
      lighthouseOwlHead.add(eyeWhite);

      const pupil = new THREE.Mesh(
        new THREE.SphereGeometry(0.075, 6, 6),
        new THREE.MeshBasicMaterial({ color: 0x0f172a })
      );
      pupil.position.set(ex, 0.05, 0.52);
      lighthouseOwlHead.add(pupil);
    });

    const capBoard = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.08, 0.75),
      createToonMaterial(0x1e293b)
    );
    capBoard.position.y = 0.48;
    capBoard.rotation.y = Math.PI / 4;
    lighthouseOwlHead.add(capBoard);

    owl.add(lighthouseOwlHead);
    group.add(owl);
    scene.add(group);
  }

  /* 建構 6 座小島及其「4階段動態建築群組」 */
  function buildAllIslands() {
    const configs = window.ISLANDS_CONFIG || [];
    configs.forEach((isl, idx) => {
      const pos = getIslandPos(isl);
      const group = new THREE.Group();
      group.position.set(pos.x, 0, pos.z);

      // 呼吸白浪環
      const foamGeo = new THREE.RingGeometry(2.95, 3.25, 32);
      const foamMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide
      });
      const foam = new THREE.Mesh(foamGeo, foamMat);
      foam.rotation.x = -Math.PI / 2;
      foam.position.y = 0.06;
      foam.userData = { phase: idx * 1.1 };
      group.add(foam);
      foamRings.push(foam);

      // 金色軟沙灘
      const sand = new THREE.Mesh(
        new THREE.CylinderGeometry(2.65, 3.05, 0.48, 16),
        createToonMaterial(0xfef08a)
      );
      sand.position.y = 0.24;
      sand.userData = { islandId: isl.id };
      group.add(sand);
      interactiveTargets.push(sand);

      // 翠綠草坪（未開放島嶼呈柔和薄荷灰）
      const grass = new THREE.Mesh(
        new THREE.CylinderGeometry(2.2, 2.45, 0.46, 16),
        createToonMaterial(isl.ready ? 0x22c55e : 0x94a3b8)
      );
      grass.position.y = 0.62;
      grass.userData = { islandId: isl.id };
      group.add(grass);
      interactiveTargets.push(grass);

      // 島邊可愛椰子樹裝飾
      [[-1.75, -0.75], [1.75, -0.75]].forEach(([tx, tz]) => {
        const tree = createPalmTree();
        tree.position.set(tx, 0.84, tz);
        group.add(tree);
      });

      // 動態建築容器（依闖關進度 Lv.0 ~ Lv.4 自動建造）
      const archGroup = new THREE.Group();
      archGroup.position.set(0, 0.85, -0.35);
      group.add(archGroup);
      islandArchitectureGroups[isl.id] = archGroup;
      rebuildIslandArchitecture(isl.id, isl.color || 0xf59e0b, 0);

      // 四個關卡基座水晶柱
      const offsets = [
        { x: -1.25, z: 0.95 },
        { x: -0.42, z: 1.42 },
        { x: 0.42, z: 1.42 },
        { x: 1.25, z: 0.95 }
      ];

      (isl.levels || []).forEach((lvl, lIdx) => {
        const nodeGeo = new THREE.CylinderGeometry(0.32, 0.36, 0.26, 16);
        const nodeMat = createToonMaterial(isl.ready ? 0xfbbf24 : 0xcbd5e1);
        const node = new THREE.Mesh(nodeGeo, nodeMat);
        const off = offsets[lIdx] || { x: 0, z: 1.2 };
        node.position.set(off.x, 0.92, off.z);
        node.userData = { islandId: isl.id, levelId: lvl.id, levelIndex: lIdx };
        group.add(node);
        nodeMeshes[lvl.id] = node;
        interactiveTargets.push(node);
      });

      scene.add(group);
      islandMeshes[isl.id] = group;
    });
  }

  function createPalmTree() {
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.13, 0.85, 8),
      createToonMaterial(0xb45309)
    );
    trunk.position.y = 0.42;
    tree.add(trunk);

    for (let i = 0; i < 4; i++) {
      const leaf = new THREE.Mesh(
        new THREE.ConeGeometry(0.28, 0.55, 6),
        createToonMaterial(0x16a34a)
      );
      const ang = (i * Math.PI) / 2;
      leaf.position.set(Math.cos(ang) * 0.22, 0.88, Math.sin(ang) * 0.22);
      leaf.rotation.z = Math.cos(ang) * -0.85;
      leaf.rotation.x = Math.sin(ang) * 0.85;
      tree.add(leaf);
    }
    return tree;
  }

  /* 4 階段建築進化生成引擎（Lv.0 → Lv.4 肉眼可見的城堡擴建） */
  function rebuildIslandArchitecture(islandId, themeColor, stage) {
    const container = islandArchitectureGroups[islandId];
    if (!container) return;

    // 清除舊建築與舊點擊目標
    while (container.children.length > 0) {
      const child = container.children[0];
      const idx = interactiveTargets.indexOf(child);
      if (idx !== -1) interactiveTargets.splice(idx, 1);
      container.remove(child);
    }

    const mainMat = createToonMaterial(themeColor);
    const creamMat = createToonMaterial(0xfffbeb);
    const goldMat = createToonMaterial(0xfbbf24, { emissive: 0xf59e0b, emissiveIntensity: 0.25 });
    const mintMat = createToonMaterial(0x10b981);

    // Lv.0 基礎探險營火＋木路標
    const basePad = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.08, 0.16, 16), creamMat);
    basePad.position.y = 0.08;
    container.add(basePad);

    if (stage === 0) {
      const tent = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.72, 4), mainMat);
      tent.position.y = 0.52;
      tent.rotation.y = Math.PI / 4;
      container.add(tent);
    }

    // Lv.1 興建探險碼頭與迎賓拱門
    if (stage >= 1) {
      const dock = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.12, 1.15), createToonMaterial(0xd97706));
      dock.position.set(0, 0.02, 2.25);
      container.add(dock);

      [-0.45, 0.45].forEach(px => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.9, 8), mainMat);
        post.position.set(px, 0.52, 0.42);
        container.add(post);
      });
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.16, 0.22), goldMat);
      lintel.position.set(0, 0.98, 0.42);
      container.add(lintel);
    }

    // Lv.2 興建主殿／主題建築一層
    if (stage >= 2) {
      const hall = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.85, 1.15), creamMat);
      hall.position.set(0, 0.58, -0.15);
      container.add(hall);

      const roof1 = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.62, 4), mainMat);
      roof1.position.set(0, 1.32, -0.15);
      roof1.rotation.y = Math.PI / 4;
      container.add(roof1);
    }

    // Lv.3 興建雙側塔樓與高層閣樓
    if (stage >= 3) {
      [-0.85, 0.85].forEach(sx => {
        const sideTower = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 1.25, 10), creamMat);
        sideTower.position.set(sx, 0.78, -0.15);
        container.add(sideTower);

        const sideRoof = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.52, 10), mainMat);
        sideRoof.position.set(sx, 1.65, -0.15);
        container.add(sideRoof);
      });

      const upperTier = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.65, 0.85), creamMat);
      upperTier.position.set(0, 1.72, -0.15);
      container.add(upperTier);

      const upperRoof = new THREE.Mesh(new THREE.ConeGeometry(0.78, 0.58, 4), goldMat);
      upperRoof.position.set(0, 2.32, -0.15);
      upperRoof.rotation.y = Math.PI / 4;
      container.add(upperRoof);
    }

    // Lv.4 黃金繁榮王國（漂浮皇冠水晶＋旋轉榮耀光環）
    if (stage >= 4) {
      const crownCrystal = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.38, 0),
        goldMat
      );
      crownCrystal.position.set(0, 3.05, -0.15);
      crownCrystal.name = 'floatingCrystal';
      container.add(crownCrystal);

      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.62, 0.05, 8, 24),
        mintMat
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.set(0, 3.05, -0.15);
      container.add(halo);
    }

    container.traverse(child => {
      if (child.isMesh) {
        child.userData = { islandId };
        interactiveTargets.push(child);
      }
    });
  }

  function buildExplorerBoat() {
    boatGroup = new THREE.Group();

    const hull = new THREE.Mesh(
      new THREE.BoxGeometry(0.98, 0.38, 1.68),
      createToonMaterial(0xd97706)
    );
    hull.position.y = 0.19;
    boatGroup.add(hull);

    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(1.04, 0.1, 1.74),
      createToonMaterial(0xfef08a)
    );
    trim.position.y = 0.36;
    boatGroup.add(trim);

    const bow = new THREE.Mesh(
      new THREE.ConeGeometry(0.69, 0.78, 4),
      createToonMaterial(0xf59e0b)
    );
    bow.rotation.x = Math.PI / 2;
    bow.rotation.y = Math.PI / 4;
    bow.position.set(0, 0.22, 1.18);
    boatGroup.add(bow);

    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 1.5, 8),
      createToonMaterial(0xfffbeb)
    );
    mast.position.set(0, 0.92, -0.45);
    boatGroup.add(mast);

    const sail = new THREE.Mesh(
      new THREE.ConeGeometry(0.65, 1.05, 3),
      createToonMaterial(0xffffff)
    );
    sail.position.set(0, 1.08, -0.35);
    boatGroup.add(sail);

    wakeRing = new THREE.Mesh(
      new THREE.RingGeometry(0.58, 0.85, 24),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, side: THREE.DoubleSide })
    );
    wakeRing.rotation.x = -Math.PI / 2;
    wakeRing.position.set(0, 0.08, -0.88);
    boatGroup.add(wakeRing);

    characterGroup = new THREE.Group();
    characterGroup.position.set(0, 0.38, 0.32);
    boatGroup.add(characterGroup);
    setCharacterRole('captain');

    boatGroup.position.copy(boatTargetPos);
    scene.add(boatGroup);
  }

  function setCharacterRole(role) {
    if (!use3D || !characterGroup) return;
    while (characterGroup.children.length > 0) {
      characterGroup.remove(characterGroup.children[0]);
    }

    const skinMat = createToonMaterial(0xfed7aa);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
    const outfitColors = { captain: 0x0284c7, mage: 0x7c3aed, pilot: 0xea580c };
    const bodyMat = createToonMaterial(outfitColors[role] || 0x0284c7);

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.27, 0.46, 12), bodyMat);
    torso.position.y = 0.25;
    characterGroup.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.29, 14, 14), skinMat);
    head.position.y = 0.69;
    characterGroup.add(head);

    [-0.1, 0.1].forEach(ex => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), eyeMat);
      eye.position.set(ex, 0.71, 0.26);
      characterGroup.add(eye);
    });

    if (role === 'captain') {
      const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.06, 14), createToonMaterial(0x0f172a));
      hatBrim.position.y = 0.93;
      characterGroup.add(hatBrim);

      const hatCrown = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.22, 0.3), createToonMaterial(0x1d4ed8));
      hatCrown.position.y = 1.04;
      characterGroup.add(hatCrown);

      const cape = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.46, 0.06), createToonMaterial(0xf43f5e));
      cape.position.set(0, 0.26, -0.22);
      cape.rotation.x = 0.22;
      characterGroup.add(cape);
    } else if (role === 'mage') {
      const hatCone = new THREE.Mesh(new THREE.ConeGeometry(0.37, 0.64, 12), createToonMaterial(0x7c3aed));
      hatCone.position.y = 1.19;
      characterGroup.add(hatCone);

      const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.86, 8), createToonMaterial(0xb45309));
      staff.position.set(0.35, 0.42, 0.12);
      characterGroup.add(staff);

      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), new THREE.MeshBasicMaterial({ color: 0x34d399 }));
      orb.position.set(0.35, 0.89, 0.12);
      characterGroup.add(orb);
    } else {
      const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.31, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.65), createToonMaterial(0x92400e));
      helmet.position.y = 0.71;
      characterGroup.add(helmet);

      const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.055, 8, 14), createToonMaterial(0xffffff));
      scarf.rotation.x = Math.PI / 2;
      scarf.position.y = 0.47;
      characterGroup.add(scarf);
    }
  }

  function buildMysteryChest() {
    chestGroup = new THREE.Group();
    const raft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.85, 0.9, 0.12, 12),
      createToonMaterial(0xd97706)
    );
    chestGroup.add(raft);

    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.88, 0.62, 0.68),
      createToonMaterial(0xfbbf24, { emissive: 0xf59e0b, emissiveIntensity: 0.2 })
    );
    box.position.y = 0.36;
    box.userData = { isChest: true };
    chestGroup.add(box);
    interactiveTargets.push(box);

    chestGroup.position.set(0, 0.12, 4.4);
    scene.add(chestGroup);
  }

  function buildSeagullsAndClouds() {
    // 空中海鷗
    const wingMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    for (let i = 0; i < 4; i++) {
      const bird = new THREE.Group();
      const leftWing = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.16), wingMat);
      leftWing.position.x = -0.22;
      const rightWing = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.16), wingMat);
      rightWing.position.x = 0.22;
      bird.add(leftWing, rightWing);
      bird.userData = {
        radius: 5.2 + i * 2.2,
        speed: 0.35 + i * 0.07,
        height: 4.8 + i * 0.65,
        phase: i * 1.7,
        leftWing,
        rightWing
      };
      scene.add(bird);
      seagulls.push(bird);
    }

    // 蓬鬆立體白雲
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
    [
      [-11, 7.2, -9],
      [10, 7.8, -11],
      [-13, 6.8, 6],
      [12, 7.5, 5]
    ].forEach(([cx, cy, cz], idx) => {
      const cGroup = new THREE.Group();
      [0, -0.7, 0.75].forEach((ox, pIdx) => {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(pIdx === 0 ? 0.95 : 0.72, 10, 10), cloudMat);
        puff.position.set(ox, pIdx === 0 ? 0.15 : 0, 0);
        cGroup.add(puff);
      });
      cGroup.position.set(cx, cy, cz);
      cGroup.userData = { baseX: cx, phase: idx * 1.5 };
      scene.add(cGroup);
      clouds3D.push(cGroup);
    });
  }

  function triggerCelebration(islandId) {
    if (!use3D || !scene) return;
    const isl = (window.ISLANDS_CONFIG || []).find(i => i.id === islandId);
    const pos = isl ? getIslandPos(isl) : null;
    const origin = pos
      ? new THREE.Vector3(pos.x, 2.8, pos.z)
      : boatGroup.position.clone().add(new THREE.Vector3(0, 2, 0));

    const colors = [0xfbbf24, 0x34d399, 0x38bdf8, 0xfb7185, 0xa78bfa];
    for (let i = 0; i < 42; i++) {
      const mesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.15, 0),
        new THREE.MeshBasicMaterial({ color: colors[i % colors.length] })
      );
      mesh.position.copy(origin);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.65;
      const speed = 3.0 + Math.random() * 3.4;
      mesh.userData = {
        vx: Math.sin(phi) * Math.cos(theta) * speed,
        vy: Math.cos(phi) * speed + 2.0,
        vz: Math.sin(phi) * Math.sin(theta) * speed,
        life: 1.5
      };
      scene.add(mesh);
      fireworks.push(mesh);
    }
  }

  function syncState(state, islandsConfig, questionBanks) {
    cachedState = state;
    cachedIslands = islandsConfig;
    cachedBanks = questionBanks;

    if (!use3D) {
      render2DLayer();
      return;
    }

    islandsConfig.forEach(isl => {
      const hasBank = (isl.levels || []).some(
        l => (questionBanks[l.id] && questionBanks[l.id].length > 0) || (l.questions && l.questions.length > 0)
      );
      const isReady = isl.ready || hasBank;
      const grp = islandMeshes[isl.id];
      if (grp && grp.children[2]) {
        grp.children[2].material.color.setHex(isReady ? 0x22c55e : 0x94a3b8);
      }

      // 檢查建築階段是否升級，若有變化則即時重建該島 3D 建築群
      const stage = getIslandBuildStage(isl, state);
      if (islandBuildStageCache[isl.id] !== stage) {
        islandBuildStageCache[isl.id] = stage;
        rebuildIslandArchitecture(isl.id, isl.color || 0xf59e0b, stage);
      }

      (isl.levels || []).forEach(lvl => {
        const node = nodeMeshes[lvl.id];
        if (!node) return;
        const cleared = !!state.clearedLevels[lvl.id];
        if (cleared) {
          node.material.color.setHex(0x10b981);
          node.material.emissive.setHex(0x059669);
          node.material.emissiveIntensity = 0.35;
        } else if (isReady) {
          node.material.color.setHex(0xfbbf24);
          node.material.emissive.setHex(0x000000);
          node.material.emissiveIntensity = 0;
        } else {
          node.material.color.setHex(0xcbd5e1);
        }
      });
    });

    if (chestGroup) {
      chestGroup.visible = !state.chestOpened;
    }
    setCharacterRole(state.role || 'captain');
  }

  function sailToIsland(islandId) {
    const isl = (window.ISLANDS_CONFIG || []).find(i => i.id === islandId);
    if (!isl) return;

    if (!use3D) {
      render2DLayer();
      return;
    }

    const pos = getIslandPos(isl);
    if (boatTargetPos && cameraTargetLook) {
      boatTargetPos.set(pos.x, 0.28, pos.z + 2.8);
      cameraTargetLook.set(pos.x * 0.22, 0.6, pos.z * 0.22 + 0.6);
    }
  }

  function resetCamera() {
    if (!use3D || !renderer) return;
    cameraAngle = 0;
    cameraDistance = getDefaultCamDistance(renderer.domElement.clientWidth);
    cameraHeight = 14.5;
    cameraTargetLook.set(0, 0.6, 1.0);
  }

  function createIslandLabels(labelsContainerId) {
    const wrap = document.getElementById(labelsContainerId);
    if (!wrap) return;
    wrap.innerHTML = '';
    (window.ISLANDS_CONFIG || []).forEach(isl => {
      const tag = document.createElement('div');
      tag.className = 'island-tag';
      tag.id = 'tag-' + isl.id;
      tag.innerHTML = `<span class="tag-icon">${isl.icon}</span><span>${isl.name}</span><span class="lv-chip" id="lv-chip-${isl.id}">Lv.0</span>`;
      tag.onclick = e => {
        e.stopPropagation();
        if (callbacks.onSelectIsland) callbacks.onSelectIsland(isl.id, true);
      };
      wrap.appendChild(tag);
    });
  }

  function updateIslandLabels(currentIslandId) {
    const canvas = renderer.domElement;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;

    (window.ISLANDS_CONFIG || []).forEach(isl => {
      const el = document.getElementById('tag-' + isl.id);
      if (!el) return;
      const pos = getIslandPos(isl);
      const vec = new THREE.Vector3(pos.x, 3.15, pos.z);
      vec.project(camera);

      if (vec.z > 1) {
        el.style.display = 'none';
        return;
      }
      el.style.display = 'inline-flex';
      const x = Math.max(46, Math.min(w - 46, (vec.x * 0.5 + 0.5) * w));
      const y = Math.max(36, Math.min(h - 46, (-(vec.y * 0.5) + 0.5) * h));
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
      el.classList.toggle('active', isl.id === currentIslandId);

      const lvChip = document.getElementById('lv-chip-' + isl.id);
      if (lvChip && window.AppState) {
        const stg = getIslandBuildStage(isl, window.AppState);
        lvChip.textContent = `Lv.${stg}`;
      }
    });
  }

  function updateCameraPosition(instant = false) {
    const tx = Math.sin(cameraAngle) * cameraDistance;
    const tz = Math.cos(cameraAngle) * cameraDistance + 1.5;
    const ty = cameraHeight;
    if (instant) {
      camera.position.set(tx, ty, tz);
    } else {
      camera.position.x += (tx - camera.position.x) * 0.14;
      camera.position.y += (ty - camera.position.y) * 0.14;
      camera.position.z += (tz - camera.position.z) * 0.14;
    }
    camera.lookAt(cameraTargetLook);
  }

  function setupControls(canvas) {
    canvas.addEventListener('pointerdown', e => {
      isDragging = true;
      prevPointer = { x: e.clientX, y: e.clientY };
      pointerDownPos = { x: e.clientX, y: e.clientY };
    });

    window.addEventListener('pointermove', e => {
      if (!isDragging || !use3D) return;
      const dx = e.clientX - prevPointer.x;
      const dy = e.clientY - prevPointer.y;
      cameraAngle -= dx * 0.007;
      cameraHeight = Math.max(8.5, Math.min(22, cameraHeight + dy * 0.08));
      prevPointer = { x: e.clientX, y: e.clientY };
    });

    window.addEventListener('pointerup', e => {
      if (!isDragging || !use3D) return;
      isDragging = false;
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist < 8) {
        const rect = canvas.getBoundingClientRect();
        pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNDC, camera);
        const hits = raycaster.intersectObjects(interactiveTargets, false);
        if (hits.length > 0) {
          const data = hits[0].object.userData;
          if (data.isChest && callbacks.onOpenChest) {
            callbacks.onOpenChest();
          } else if (data.levelId && callbacks.onSelectLevel) {
            callbacks.onSelectLevel(data.islandId, data.levelId);
          } else if (data.islandId && callbacks.onSelectIsland) {
            callbacks.onSelectIsland(data.islandId, true);
          }
        }
      }
    });

    canvas.addEventListener('wheel', e => {
      if (!use3D) return;
      e.preventDefault();
      cameraDistance = Math.max(13, Math.min(32, cameraDistance + e.deltaY * 0.01));
    }, { passive: false });
  }

  function animate() {
    requestAnimationFrame(animate);
    if (!use3D) return;

    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.getElapsedTime();

    if (oceanUniforms) {
      oceanUniforms.uTime.value = t;
    }

    foamRings.forEach(ring => {
      const s = 1 + Math.sin(t * 2.2 + ring.userData.phase) * 0.045;
      ring.scale.set(s, s, 1);
      ring.material.opacity = 0.45 + Math.sin(t * 2.2 + ring.userData.phase) * 0.2;
    });

    if (lighthouseBeam) lighthouseBeam.rotation.y = t * 0.7;
    if (lighthouseOwlHead) lighthouseOwlHead.rotation.y = Math.sin(t * 0.9) * 0.45;

    if (boatGroup && boatTargetPos) {
      const moveVec = new THREE.Vector3().subVectors(boatTargetPos, boatGroup.position);
      const dist = Math.hypot(moveVec.x, moveVec.z);
      if (dist > 0.08) {
        const targetRot = Math.atan2(moveVec.x, moveVec.z);
        boatGroup.rotation.y += (targetRot - boatGroup.rotation.y) * 0.08;
        if (wakeRing) {
          wakeRing.scale.setScalar(1 + Math.sin(t * 10) * 0.25);
          wakeRing.material.opacity = 0.65;
        }
      } else if (wakeRing) {
        wakeRing.material.opacity = 0.22;
      }

      boatGroup.position.x += (boatTargetPos.x - boatGroup.position.x) * 0.055;
      boatGroup.position.z += (boatTargetPos.z - boatGroup.position.z) * 0.055;
      boatGroup.position.y = 0.22 + Math.sin(t * 3.1) * 0.07;
      boatGroup.rotation.z = Math.sin(t * 2.6) * 0.055;
    }

    if (chestGroup && chestGroup.visible) {
      chestGroup.position.y = 0.14 + Math.sin(t * 2.5) * 0.1;
      chestGroup.rotation.y = t * 0.85;
    }

    Object.keys(islandMeshes).forEach((id, idx) => {
      const grp = islandMeshes[id];
      grp.position.y = Math.sin(t * 1.4 + idx) * 0.04;
      const crystal = grp.getObjectByName('floatingCrystal');
      if (crystal) {
        crystal.rotation.y = t * 1.6;
        crystal.position.y = 3.05 + Math.sin(t * 2.5) * 0.12;
      }
    });

    seagulls.forEach(bird => {
      const d = bird.userData;
      const angle = t * d.speed + d.phase;
      bird.position.set(
        Math.cos(angle) * d.radius,
        d.height + Math.sin(t * 2 + d.phase) * 0.25,
        Math.sin(angle) * d.radius
      );
      bird.rotation.y = -angle;
      const flap = Math.sin(t * 8 + d.phase) * 0.45;
      d.leftWing.rotation.z = flap;
      d.rightWing.rotation.z = -flap;
    });

    clouds3D.forEach(c => {
      c.position.x = c.userData.baseX + Math.sin(t * 0.25 + c.userData.phase) * 1.6;
    });

    for (let i = fireworks.length - 1; i >= 0; i--) {
      const p = fireworks[i];
      p.userData.life -= dt;
      if (p.userData.life <= 0) {
        scene.remove(p);
        fireworks.splice(i, 1);
        continue;
      }
      p.userData.vy -= 5.2 * dt;
      p.position.x += p.userData.vx * dt;
      p.position.y += p.userData.vy * dt;
      p.position.z += p.userData.vz * dt;
      p.scale.setScalar(Math.max(0.01, p.userData.life / 1.5));
    }

    updateCameraPosition(false);
    updateIslandLabels(window.AppState ? window.AppState.currentIslandId : 'chi');
    renderer.render(scene, camera);
  }

  return {
    init,
    setCharacterRole,
    syncState,
    sailToIsland,
    resetCamera,
    triggerCelebration,
    toggleViewMode,
    is3DActive: () => use3D
  };
})();
