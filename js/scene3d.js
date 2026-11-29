/* ============================================================================
   js/scene.js — 3D WebGL 跳格群島 ＋ 自動 2D 動態群島海圖雙引擎（座標兼容防呆版）
   ============================================================================ */
window.Scene3D = (function () {
  let use3D = false;
  let webglAvailable = false;

  let scene, camera, renderer;
  let oceanGeo, oceanBaseZ;
  let lighthouseBeam, lighthouseOwlHead;
  let boatGroup, characterGroup, wakeRing;
  let chestGroup;
  let seagulls = [];
  let fireworks = [];

  const islandMeshes = {};
  const nodeMeshes = {};
  const interactiveTargets = [];

  let boatTargetPos = null;
  let cameraTargetLook = null;
  let cameraAngle = 0;
  let cameraDistance = 21.5;
  let cameraHeight = 14.2;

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

  /* 3D 與 2D 內建座標表（自動兼容不同版本的 config.js 欄位格式） */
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

  function getIslandPos(isl) {
    if (isl && isl.pos && typeof isl.pos.x === 'number' && typeof isl.pos.z === 'number') {
      return isl.pos;
    }
    if (isl && isl.position && typeof isl.position.x === 'number' && typeof isl.position.z === 'number') {
      return isl.position;
    }
    if (isl && typeof isl.x === 'number' && typeof isl.z === 'number') {
      return { x: isl.x, z: isl.z };
    }
    return FALLBACK_POS_3D[isl && isl.id] || { x: 0, z: 0 };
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
        console.warn('3D 場景初始化異常，已自動切換至 2D 動態海圖模式：', err);
        webglAvailable = false;
        use3D = false;
        activate2DMode();
      }
    } else {
      activate2DMode();
    }
  }

  /* ==========================================================================
     2D 動態群島海圖模式（零 WebGL 依賴，穩定顯示小島、寶箱與小船）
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
    if (tipEl) tipEl.textContent = '👆 點擊任何小島，立即揚帆開啟該島 4 關挑戰！';
    if (toggleBtn) toggleBtn.textContent = '🧊 3D海域';

    render2DLayer();
  }

  function render2DLayer() {
    const fbLayer = document.getElementById('fallback-2d-layer');
    if (!fbLayer) return;

    const currentId = (window.AppState && window.AppState.currentIslandId) || 'chi';
    const chestOpened = window.AppState && window.AppState.chestOpened;
    const boatPos = POS_2D[currentId] || POS_2D.chi;

    let html = `
      <div class="fb-lighthouse" title="貓頭鷹燈塔">
        🗼<span>智慧燈塔</span>
      </div>
      <div id="fb-boat-el" class="fb-boat" style="left: ${boatPos.left}; top: calc(${boatPos.top} + 36px);">⛵</div>
    `;

    if (!chestOpened) {
      html += `<div id="fb-chest-el" class="fb-chest" title="點擊開啟神秘寶箱">🎁</div>`;
    }

    (window.ISLANDS_CONFIG || []).forEach(isl => {
      const p = POS_2D[isl.id] || { left: '50%', top: '50%' };
      const isReady = isl.ready || (isl.levels || []).some(
        l => (cachedBanks[l.id] && cachedBanks[l.id].length > 0) || (l.questions && l.questions.length > 0)
      );
      const isActive = isl.id === currentId;
      html += `
        <div class="fb-island-node ${isReady ? '' : 'locked-isl'} ${isActive ? 'active' : ''}"
             data-isl="${isl.id}"
             style="left: ${p.left}; top: ${p.top};">
          <div class="fb-island-disc">${isl.icon}</div>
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
      alert('目前瀏覽器 WebGL 資源已滿（可能開啟過多分頁），已為你保持順暢 2D 海圖模式！');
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
      if (tipEl) tipEl.textContent = '👆 拖曳旋轉海域・點擊任何 3D 小島開啟 4 關挑戰！';
    } else {
      activate2DMode();
    }
    return use3D;
  }

  /* ==========================================================================
     3D WebGL 群島引擎
     ========================================================================== */
  function init3DEngine(canvas, container, labelsContainerId) {
    boatTargetPos = new THREE.Vector3(-6.5, 0.28, -1.6);
    cameraTargetLook = new THREE.Vector3(0, 0.6, 1.0);
    raycaster = new THREE.Raycaster();
    pointerNDC = new THREE.Vector2();
    clock = new THREE.Clock();

    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x081426, 0.017);

    const w = container.clientWidth || window.innerWidth || 360;
    const h = container.clientHeight || 320;
    cameraDistance = getDefaultCamDistance(w);

    camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 140);
    updateCameraPosition(true);

    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x0f172a, 1.15);
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xfef3c7, 1.15);
    dirLight.position.set(14, 24, 12);
    scene.add(dirLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.45);
    rimLight.position.set(-15, 10, -14);
    scene.add(rimLight);

    buildDynamicOcean();
    buildCentralLighthouse();
    buildAllIslands();
    buildExplorerBoat();
    buildMysteryChest();
    buildSeagulls();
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

  function buildDynamicOcean() {
    oceanGeo = new THREE.PlaneGeometry(110, 110, 32, 32);
    const posAttr = oceanGeo.attributes.position;
    oceanBaseZ = new Float32Array(posAttr.count);
    for (let i = 0; i < posAttr.count; i++) {
      oceanBaseZ[i] = posAttr.getZ(i);
    }

    const oceanMat = new THREE.MeshStandardMaterial({
      color: 0x0b335e,
      roughness: 0.38,
      metalness: 0.25,
      flatShading: true
    });
    const sea = new THREE.Mesh(oceanGeo, oceanMat);
    sea.rotation.x = -Math.PI / 2;
    scene.add(sea);

    [4.4, 8.6, 12.8].forEach((radius, idx) => {
      const ringGeo = new THREE.RingGeometry(radius, radius + 0.06, 72);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.16 - idx * 0.03,
        side: THREE.DoubleSide
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.05;
      scene.add(ring);
    });
  }

  function buildCentralLighthouse() {
    const group = new THREE.Group();

    const rock = new THREE.Mesh(
      new THREE.CylinderGeometry(1.9, 2.5, 0.75, 8),
      new THREE.MeshStandardMaterial({ color: 0x334155, flatShading: true })
    );
    rock.position.y = 0.35;
    group.add(rock);

    const tower = new THREE.Mesh(
      new THREE.CylinderGeometry(0.6, 0.98, 3.1, 10),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, flatShading: true })
    );
    tower.position.y = 2.2;
    group.add(tower);

    const stripe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.72, 0.84, 0.85, 10),
      new THREE.MeshStandardMaterial({ color: 0xef4444, flatShading: true })
    );
    stripe.position.y = 2.25;
    group.add(stripe);

    const deck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 0.95, 0.16, 12),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, flatShading: true })
    );
    deck.position.y = 3.75;
    group.add(deck);

    const lantern = new THREE.Mesh(
      new THREE.CylinderGeometry(0.52, 0.52, 0.75, 10),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    lantern.position.y = 4.2;
    group.add(lantern);

    const beamGeo = new ConeGeometrySafe(1.6, 7.5, 16, 1, true);
    beamGeo.translate(0, -3.75, 0);
    beamGeo.rotateX(Math.PI / 2);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    lighthouseBeam = new THREE.Mesh(beamGeo, beamMat);
    lighthouseBeam.position.y = 4.2;
    group.add(lighthouseBeam);

    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(0.8, 0.85, 10),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, flatShading: true })
    );
    roof.position.y = 4.95;
    group.add(roof);

    const owl = new THREE.Group();
    owl.position.set(0, 3.85, 0.72);
    owl.scale.setScalar(0.55);

    const owlBody = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0x92400e, flatShading: true })
    );
    owlBody.scale.set(1, 1.2, 0.9);
    owlBody.position.y = 0.55;
    owl.add(owlBody);

    const belly = new THREE.Mesh(
      new THREE.SphereGeometry(0.4, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xfef3c7, flatShading: true })
    );
    belly.position.set(0, 0.5, 0.3);
    owl.add(belly);

    lighthouseOwlHead = new THREE.Group();
    lighthouseOwlHead.position.y = 1.25;

    const headMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.48, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0xb45309, flatShading: true })
    );
    lighthouseOwlHead.add(headMesh);

    [-0.18, 0.18].forEach(ex => {
      const eyeWhite = new THREE.Mesh(
        new THREE.SphereGeometry(0.15, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xfef08a })
      );
      eyeWhite.position.set(ex, 0.05, 0.4);
      lighthouseOwlHead.add(eyeWhite);

      const pupil = new THREE.Mesh(
        new THREE.SphereGeometry(0.07, 6, 6),
        new THREE.MeshBasicMaterial({ color: 0x0f172a })
      );
      pupil.position.set(ex, 0.05, 0.52);
      lighthouseOwlHead.add(pupil);
    });

    const capBoard = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.08, 0.75),
      new THREE.MeshStandardMaterial({ color: 0x1e293b })
    );
    capBoard.position.y = 0.48;
    capBoard.rotation.y = Math.PI / 4;
    lighthouseOwlHead.add(capBoard);

    owl.add(lighthouseOwlHead);
    group.add(owl);
    scene.add(group);
  }

  function ConeGeometrySafe(r, h, seg, hSeg, open) {
    return new THREE.ConeGeometry(r, h, seg, hSeg, open);
  }

  function buildAllIslands() {
    const configs = window.ISLANDS_CONFIG || [];
    configs.forEach(isl => {
      const pos = getIslandPos(isl);
      const group = new THREE.Group();
      group.position.set(pos.x, 0, pos.z);

      const sand = new THREE.Mesh(
        new THREE.CylinderGeometry(2.6, 3.05, 0.48, 8),
        new THREE.MeshStandardMaterial({ color: 0xfde68a, flatShading: true })
      );
      sand.position.y = 0.24;
      sand.userData = { islandId: isl.id };
      group.add(sand);
      interactiveTargets.push(sand);

      const grass = new THREE.Mesh(
        new THREE.CylinderGeometry(2.15, 2.4, 0.46, 8),
        new THREE.MeshStandardMaterial({
          color: isl.ready ? 0x10b981 : 0x475569,
          flatShading: true
        })
      );
      grass.position.y = 0.62;
      grass.userData = { islandId: isl.id };
      group.add(grass);
      interactiveTargets.push(grass);

      const landmark = buildIslandLandmark(isl.id, isl.color || 0xf59e0b);
      landmark.position.set(0, 0.85, -0.45);
      landmark.traverse(child => {
        if (child.isMesh) {
          child.userData = { islandId: isl.id };
          interactiveTargets.push(child);
        }
      });
      group.add(landmark);

      const offsets = [
        { x: -1.22, z: 0.95 },
        { x: -0.42, z: 1.42 },
        { x: 0.42, z: 1.42 },
        { x: 1.22, z: 0.95 }
      ];

      (isl.levels || []).forEach((lvl, idx) => {
        const nodeGeo = new THREE.CylinderGeometry(0.34, 0.38, 0.24, 16);
        const nodeMat = new THREE.MeshStandardMaterial({
          color: isl.ready ? 0xfbbf24 : 0x64748b,
          emissive: 0x000000,
          emissiveIntensity: 0.45
        });
        const node = new THREE.Mesh(nodeGeo, nodeMat);
        const off = offsets[idx] || { x: 0, z: 1.2 };
        node.position.set(off.x, 0.92, off.z);
        node.userData = { islandId: isl.id, levelId: lvl.id, levelIndex: idx };
        group.add(node);
        nodeMeshes[lvl.id] = node;
        interactiveTargets.push(node);
      });

      scene.add(group);
      islandMeshes[isl.id] = group;
    });
  }

  function buildIslandLandmark(id, colorHex) {
    const g = new THREE.Group();
    const mainMat = new THREE.MeshStandardMaterial({ color: colorHex, flatShading: true });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, flatShading: true });

    if (id === 'chi') {
      [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]].forEach(([px, pz]) => {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.1, 6), mainMat);
        pillar.position.set(px, 0.55, pz);
        g.add(pillar);
      });
      const roof1 = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.65, 4), mainMat);
      roof1.position.y = 1.35;
      roof1.rotation.y = Math.PI / 4;
      g.add(roof1);

      const roof2 = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.55, 4), trimMat);
      roof2.position.y = 1.85;
      roof2.rotation.y = Math.PI / 4;
      g.add(roof2);
    } else if (id === 'math') {
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.45, 1.4), mainMat);
      base.position.y = 0.22;
      g.add(base);

      const mid = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.45, 0.95), trimMat);
      mid.position.y = 0.67;
      g.add(mid);

      const crystal = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.45, 0),
        new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x0284c7, emissiveIntensity: 0.4, flatShading: true })
      );
      crystal.position.y = 1.45;
      crystal.name = 'floatingCrystal';
      g.add(crystal);
    } else if (id === 'eng') {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.6, 0.95), mainMat);
      tower.position.y = 0.8;
      g.add(tower);

      const clockFace = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 16), trimMat);
      clockFace.rotation.x = Math.PI / 2;
      clockFace.position.set(0, 1.2, 0.48);
      g.add(clockFace);

      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.72, 0.95, 4), trimMat);
      spire.position.y = 2.05;
      spire.rotation.y = Math.PI / 4;
      g.add(spire);
    } else if (id === 'hum') {
      const house = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.95, 1.05), trimMat);
      house.position.y = 0.48;
      g.add(house);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(1.05, 0.75, 4), mainMat);
      roof.position.y = 1.3;
      roof.rotation.y = Math.PI / 4;
      g.add(roof);

      const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.55, 0.22), mainMat);
      chimney.position.set(0.35, 1.45, -0.15);
      g.add(chimney);
    } else if (id === 'sci') {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.85, 0.9, 12), trimMat);
      base.position.y = 0.45;
      g.add(base);

      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.75, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2),
        mainMat
      );
      dome.position.y = 0.9;
      g.add(dome);

      const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.95, 8), trimMat);
      scope.position.set(0.3, 1.35, 0.35);
      scope.rotation.x = Math.PI / 4;
      g.add(scope);
    } else {
      const stage = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.25, 12), trimMat);
      stage.position.y = 0.12;
      g.add(stage);

      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(0.65, 0.1, 8, 16, Math.PI),
        mainMat
      );
      arch.position.y = 0.85;
      g.add(arch);

      const noteHead = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), mainMat);
      noteHead.position.set(-0.12, 0.55, 0);
      g.add(noteHead);

      const noteStem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.85, 6), mainMat);
      noteStem.position.set(0.06, 0.92, 0);
      g.add(noteStem);
    }
    return g;
  }

  function buildExplorerBoat() {
    boatGroup = new THREE.Group();

    const hull = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.36, 1.65),
      new THREE.MeshStandardMaterial({ color: 0xb45309, flatShading: true })
    );
    hull.position.y = 0.18;
    boatGroup.add(hull);

    const bow = new THREE.Mesh(
      new THREE.ConeGeometry(0.67, 0.75, 4),
      new THREE.MeshStandardMaterial({ color: 0xd97706, flatShading: true })
    );
    bow.rotation.x = Math.PI / 2;
    bow.rotation.y = Math.PI / 4;
    bow.position.set(0, 0.2, 1.15);
    boatGroup.add(bow);

    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 1.45, 6),
      new THREE.MeshStandardMaterial({ color: 0xfef3c7 })
    );
    mast.position.set(0, 0.9, -0.45);
    boatGroup.add(mast);

    const sail = new THREE.Mesh(
      new THREE.ConeGeometry(0.62, 1.0, 3),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, flatShading: true })
    );
    sail.position.set(0, 1.05, -0.35);
    boatGroup.add(sail);

    wakeRing = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.75, 20),
      new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
    );
    wakeRing.rotation.x = -Math.PI / 2;
    wakeRing.position.set(0, 0.06, -0.85);
    boatGroup.add(wakeRing);

    characterGroup = new THREE.Group();
    characterGroup.position.set(0, 0.36, 0.32);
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

    const skinMat = new THREE.MeshStandardMaterial({ color: 0xfed7aa, flatShading: true });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
    const outfitColors = { captain: 0x1d4ed8, mage: 0x7c3aed, pilot: 0x0284c7 };
    const bodyMat = new THREE.MeshStandardMaterial({ color: outfitColors[role] || 0x1d4ed8, flatShading: true });

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.46, 10), bodyMat);
    torso.position.y = 0.25;
    characterGroup.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 12), skinMat);
    head.position.y = 0.68;
    characterGroup.add(head);

    [-0.1, 0.1].forEach(ex => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.038, 6, 6), eyeMat);
      eye.position.set(ex, 0.7, 0.25);
      characterGroup.add(eye);
    });

    if (role === 'captain') {
      const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.06, 12), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
      hatBrim.position.y = 0.92;
      characterGroup.add(hatBrim);

      const hatCrown = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.22, 0.3), new THREE.MeshStandardMaterial({ color: 0x1e3a8a, flatShading: true }));
      hatCrown.position.y = 1.03;
      characterGroup.add(hatCrown);

      const cape = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.45, 0.06), new THREE.MeshStandardMaterial({ color: 0xef4444 }));
      cape.position.set(0, 0.26, -0.22);
      cape.rotation.x = 0.22;
      characterGroup.add(cape);
    } else if (role === 'mage') {
      const hatCone = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.62, 10), new THREE.MeshStandardMaterial({ color: 0x6d28d9, flatShading: true }));
      hatCone.position.y = 1.18;
      characterGroup.add(hatCone);

      const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.85, 6), new THREE.MeshStandardMaterial({ color: 0x92400e }));
      staff.position.set(0.34, 0.42, 0.12);
      characterGroup.add(staff);

      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), new THREE.MeshBasicMaterial({ color: 0x34d399 }));
      orb.position.set(0.34, 0.88, 0.12);
      characterGroup.add(orb);
    } else {
      const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.305, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65), new THREE.MeshStandardMaterial({ color: 0x78350f, flatShading: true }));
      helmet.position.y = 0.7;
      characterGroup.add(helmet);

      const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.055, 6, 12), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
      scarf.rotation.x = Math.PI / 2;
      scarf.position.y = 0.47;
      characterGroup.add(scarf);
    }
  }

  function buildMysteryChest() {
    chestGroup = new THREE.Group();
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.92, 0.65, 0.7),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.25, metalness: 0.45 })
    );
    box.position.y = 0.32;
    box.userData = { isChest: true };
    chestGroup.add(box);
    interactiveTargets.push(box);

    chestGroup.position.set(0, 0.12, 4.4);
    scene.add(chestGroup);
  }

  function buildSeagulls() {
    const wingMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide });
    for (let i = 0; i < 3; i++) {
      const bird = new THREE.Group();
      const leftWing = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.16), wingMat);
      leftWing.position.x = -0.22;
      const rightWing = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.16), wingMat);
      rightWing.position.x = 0.22;
      bird.add(leftWing, rightWing);
      bird.userData = {
        radius: 5.5 + i * 2.4,
        speed: 0.35 + i * 0.08,
        height: 4.8 + i * 0.7,
        phase: i * 2.1,
        leftWing,
        rightWing
      };
      scene.add(bird);
      seagulls.push(bird);
    }
  }

  function triggerCelebration(islandId) {
    if (!use3D || !scene) return;
    const isl = (window.ISLANDS_CONFIG || []).find(i => i.id === islandId);
    const pos = isl ? getIslandPos(isl) : null;
    const origin = pos
      ? new THREE.Vector3(pos.x, 2.6, pos.z)
      : boatGroup.position.clone().add(new THREE.Vector3(0, 2, 0));

    const colors = [0xfbbf24, 0x34d399, 0x38bdf8, 0xfb7185, 0xa78bfa];
    for (let i = 0; i < 36; i++) {
      const mesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.14, 0),
        new THREE.MeshBasicMaterial({ color: colors[i % colors.length] })
      );
      mesh.position.copy(origin);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.65;
      const speed = 2.8 + Math.random() * 3.2;
      mesh.userData = {
        vx: Math.sin(phi) * Math.cos(theta) * speed,
        vy: Math.cos(phi) * speed + 1.8,
        vz: Math.sin(phi) * Math.sin(theta) * speed,
        life: 1.4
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
      if (grp && grp.children[1]) {
        grp.children[1].material.color.setHex(isReady ? 0x10b981 : 0x475569);
      }

      (isl.levels || []).forEach(lvl => {
        const node = nodeMeshes[lvl.id];
        if (!node) return;
        const cleared = !!state.clearedLevels[lvl.id];
        if (cleared) {
          node.material.color.setHex(0x34d399);
          node.material.emissive.setHex(0x059669);
        } else if (isReady) {
          node.material.color.setHex(0xfbbf24);
          node.material.emissive.setHex(0x000000);
        } else {
          node.material.color.setHex(0x64748b);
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
      boatTargetPos.set(pos.x, 0.28, pos.z + 2.75);
      cameraTargetLook.set(pos.x * 0.22, 0.6, pos.z * 0.22 + 0.6);
    }
  }

  function resetCamera() {
    if (!use3D || !renderer) return;
    cameraAngle = 0;
    cameraDistance = getDefaultCamDistance(renderer.domElement.clientWidth);
    cameraHeight = 14.2;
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
      tag.innerHTML = `<span class="tag-icon">${isl.icon}</span><span>${isl.name}</span>`;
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
      const vec = new THREE.Vector3(pos.x, 3.05, pos.z);
      vec.project(camera);

      if (vec.z > 1) {
        el.style.display = 'none';
        return;
      }
      el.style.display = 'inline-flex';
      const x = Math.max(42, Math.min(w - 42, (vec.x * 0.5 + 0.5) * w));
      const y = Math.max(34, Math.min(h - 44, (-(vec.y * 0.5) + 0.5) * h));
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
      el.classList.toggle('active', isl.id === currentIslandId);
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

    if (oceanGeo) {
      const posAttr = oceanGeo.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
        const x = posAttr.getX(i);
        const y = posAttr.getY(i);
        const wave = Math.sin(x * 0.35 + t * 1.6) * 0.14 + Math.cos(y * 0.35 + t * 1.3) * 0.14;
        posAttr.setZ(i, oceanBaseZ[i] + wave);
      }
      posAttr.needsUpdate = true;
    }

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
          wakeRing.material.opacity = 0.55;
        }
      } else if (wakeRing) {
        wakeRing.material.opacity = 0.18;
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
      grp.position.y = Math.sin(t * 1.4 + idx) * 0.05;
      const crystal = grp.getObjectByName('floatingCrystal');
      if (crystal) {
        crystal.rotation.y = t * 1.5;
        crystal.position.y = 1.45 + Math.sin(t * 2.5) * 0.1;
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
      p.scale.setScalar(Math.max(0.01, p.userData.life / 1.4));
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
