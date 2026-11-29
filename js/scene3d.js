/* ============================================================================
   js/scene.js — Three.js 3D 跳格群島、立體角色建模與互動特效引擎
   ============================================================================ */
window.Scene3D = (function () {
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

  let boatTargetPos = new THREE.Vector3(-6.5, 0.28, -1.6);
  let cameraTargetLook = new THREE.Vector3(0, 0.6, 1.0);
  let cameraAngle = 0;
  let cameraDistance = 21.5;
  let cameraHeight = 14.2;

  let isDragging = false;
  let prevPointer = { x: 0, y: 0 };
  let pointerDownPos = { x: 0, y: 0 };
  const raycaster = new THREE.Raycaster();
  const pointerNDC = new THREE.Vector2();
  const clock = new THREE.Clock();

  let callbacks = {
    onSelectIsland: null,
    onSelectLevel: null,
    onOpenChest: null
  };

  /* --------------------------------------------------------------------------
     初始化 3D 場景
     -------------------------------------------------------------------------- */
  function init(canvasId, containerId, labelsContainerId, userCallbacks) {
    callbacks = { ...callbacks, ...userCallbacks };
    const canvas = document.getElementById(canvasId);
    const container = document.getElementById(containerId);

    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x081426, 0.019);

    camera = new THREE.PerspectiveCamera(
      42,
      container.clientWidth / container.clientHeight,
      0.1,
      140
    );
    updateCameraPosition(true);

    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    // 光照系統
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
      if (!container.clientWidth || !container.clientHeight) return;
      camera.aspect = container.clientWidth / container.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    });

    animate();
  }

  /* --------------------------------------------------------------------------
     動態起伏海洋與航線光環
     -------------------------------------------------------------------------- */
  function buildDynamicOcean() {
    oceanGeo = new THREE.PlaneGeometry(110, 110, 34, 34);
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

    // 海面航道刻度光圈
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

  /* --------------------------------------------------------------------------
     中央寶島燈塔 ＋ 3D 貓頭鷹博士
     -------------------------------------------------------------------------- */
  function buildCentralLighthouse() {
    const group = new THREE.Group();

    // 礁石底座
    const rock = new THREE.Mesh(
      new THREE.CylinderGeometry(1.9, 2.5, 0.75, 8),
      new THREE.MeshStandardMaterial({ color: 0x334155, flatShading: true })
    );
    rock.position.y = 0.35;
    group.add(rock);

    // 燈塔白身與紅條紋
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

    // 觀景台欄杆
    const deck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 0.95, 0.16, 12),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, flatShading: true })
    );
    deck.position.y = 3.75;
    group.add(deck);

    // 發光燈室
    const lantern = new THREE.Mesh(
      new THREE.CylinderGeometry(0.52, 0.52, 0.75, 10),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    lantern.position.y = 4.2;
    group.add(lantern);

    // 旋轉光束錐體
    const beamGeo = new THREE.ConeGeometry(1.6, 7.5, 16, 1, true);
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

    // 燈塔尖頂
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(0.8, 0.85, 10),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, flatShading: true })
    );
    roof.position.y = 4.95;
    group.add(roof);

    // 3D 貓頭鷹博士（駐守在燈塔平台前方）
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

    // 大眼睛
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

    // 博士學士帽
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

  /* --------------------------------------------------------------------------
     建立六大科目島嶼與專屬 3D 地標建築
     -------------------------------------------------------------------------- */
  function buildAllIslands() {
    const configs = window.ISLANDS_CONFIG || [];
    configs.forEach(isl => {
      const group = new THREE.Group();
      group.position.set(isl.pos.x, 0, isl.pos.z);

      // 沙灘底座
      const sand = new THREE.Mesh(
        new THREE.CylinderGeometry(2.6, 3.05, 0.48, 8),
        new THREE.MeshStandardMaterial({ color: 0xfde68a, flatShading: true })
      );
      sand.position.y = 0.24;
      sand.userData = { islandId: isl.id };
      group.add(sand);
      interactiveTargets.push(sand);

      // 草地層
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

      // 專屬科目 3D 地標
      const landmark = buildIslandLandmark(isl.id, isl.color);
      landmark.position.set(0, 0.85, -0.45);
      landmark.traverse(child => {
        if (child.isMesh) {
          child.userData = { islandId: isl.id };
          interactiveTargets.push(child);
        }
      });
      group.add(landmark);

      // 四個闖關圓台節點
      const offsets = [
        { x: -1.22, z: 0.95 },
        { x: -0.42, z: 1.42 },
        { x: 0.42, z: 1.42 },
        { x: 1.22, z: 0.95 }
      ];

      isl.levels.forEach((lvl, idx) => {
        const nodeGeo = new THREE.CylinderGeometry(0.34, 0.38, 0.24, 16);
        const nodeMat = new THREE.MeshStandardMaterial({
          color: isl.ready ? 0xfbbf24 : 0x64748b,
          emissive: 0x000000,
          emissiveIntensity: 0.45
        });
        const node = new THREE.Mesh(nodeGeo, nodeMat);
        node.position.set(offsets[idx].x, 0.92, offsets[idx].z);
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
      // 中式飛簷涼亭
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
      // 幾何階梯金字塔 ＋ 懸浮八面體水晶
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
      // 英式鐘樓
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
      // 溫馨尖頂小屋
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
      // 天文觀星台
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
      // 音樂島豎琴與音符舞台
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

  /* --------------------------------------------------------------------------
     探險帆船 ＋ 3D 立體 Q 版角色（取代純 Emoji）
     -------------------------------------------------------------------------- */
  function buildExplorerBoat() {
    boatGroup = new THREE.Group();

    // 船身木甲板
    const hull = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.36, 1.65),
      new THREE.MeshStandardMaterial({ color: 0xb45309, flatShading: true })
    );
    hull.position.y = 0.18;
    boatGroup.add(hull);

    // 船頭尖角
    const bow = new THREE.Mesh(
      new THREE.ConeGeometry(0.67, 0.75, 4),
      new THREE.MeshStandardMaterial({ color: 0xd97706, flatShading: true })
    );
    bow.rotation.x = Math.PI / 2;
    bow.rotation.y = Math.PI / 4;
    bow.position.set(0, 0.2, 1.15);
    boatGroup.add(bow);

    // 船邊護欄與救生圈
    const lifebuoy = new THREE.Mesh(
      new THREE.TorusGeometry(0.2, 0.06, 8, 14),
      new THREE.MeshStandardMaterial({ color: 0xef4444 })
    );
    lifebuoy.rotation.y = Math.PI / 2;
    lifebuoy.position.set(0.5, 0.25, 0);
    boatGroup.add(lifebuoy);

    // 船尾桅杆與風帆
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

    // 船尾水波環
    wakeRing = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.75, 20),
      new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
    );
    wakeRing.rotation.x = -Math.PI / 2;
    wakeRing.position.set(0, 0.06, -0.85);
    boatGroup.add(wakeRing);

    // 立體探險隊員容器（站在船頭甲板上）
    characterGroup = new THREE.Group();
    characterGroup.position.set(0, 0.36, 0.32);
    boatGroup.add(characterGroup);
    setCharacterRole('captain');

    boatGroup.position.copy(boatTargetPos);
    scene.add(boatGroup);
  }

  function setCharacterRole(role) {
    if (!characterGroup) return;
    while (characterGroup.children.length > 0) {
      characterGroup.remove(characterGroup.children[0]);
    }

    const skinMat = new THREE.MeshStandardMaterial({ color: 0xfed7aa, flatShading: true });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });

    const outfitColors = {
      captain: 0x1d4ed8,
      mage: 0x7c3aed,
      pilot: 0x0284c7
    };
    const bodyColor = outfitColors[role] || 0x1d4ed8;
    const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, flatShading: true });

    // 身體軀幹
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.46, 10), bodyMat);
    torso.position.y = 0.25;
    characterGroup.add(torso);

    // 左右小手臂
    [-0.27, 0.27].forEach(ax => {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.32, 6), bodyMat);
      arm.position.set(ax, 0.28, 0.05);
      arm.rotation.z = ax < 0 ? 0.35 : -0.35;
      characterGroup.add(arm);
    });

    // Q 版大頭
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 12), skinMat);
    head.position.y = 0.68;
    characterGroup.add(head);

    // 雙眼
    [-0.1, 0.1].forEach(ex => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.038, 6, 6), eyeMat);
      eye.position.set(ex, 0.7, 0.25);
      characterGroup.add(eye);
    });

    // 職業專屬 3D 頭飾與手持道具
    if (role === 'captain') {
      // 海島小船長：雙角船長帽 ＋ 紅披風 ＋ 黃金望遠鏡
      const hatBrim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.38, 0.38, 0.06, 12),
        new THREE.MeshStandardMaterial({ color: 0x0f172a })
      );
      hatBrim.position.y = 0.92;
      characterGroup.add(hatBrim);

      const hatCrown = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.22, 0.3),
        new THREE.MeshStandardMaterial({ color: 0x1e3a8a, flatShading: true })
      );
      hatCrown.position.y = 1.03;
      characterGroup.add(hatCrown);

      const badge = new THREE.Mesh(
        new THREE.SphereGeometry(0.06, 6, 6),
        new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
      );
      badge.position.set(0, 1.03, 0.16);
      characterGroup.add(badge);

      const cape = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.45, 0.06),
        new THREE.MeshStandardMaterial({ color: 0xef4444 })
      );
      cape.position.set(0, 0.26, -0.22);
      cape.rotation.x = 0.22;
      characterGroup.add(cape);

      const spyglass = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.06, 0.36, 8),
        new THREE.MeshStandardMaterial({ color: 0xfbbf24 })
      );
      spyglass.rotation.x = Math.PI / 2.4;
      spyglass.position.set(0.3, 0.42, 0.22);
      characterGroup.add(spyglass);
    } else if (role === 'mage') {
      // 森林小法師：尖頂巫師帽 ＋ 發光水晶法杖
      const hatCone = new THREE.Mesh(
        new THREE.ConeGeometry(0.36, 0.62, 10),
        new THREE.MeshStandardMaterial({ color: 0x6d28d9, flatShading: true })
      );
      hatCone.position.y = 1.18;
      hatCone.rotation.z = -0.12;
      characterGroup.add(hatCone);

      const hatRim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.44, 0.44, 0.05, 12),
        new THREE.MeshStandardMaterial({ color: 0xfbbf24 })
      );
      hatRim.position.y = 0.91;
      characterGroup.add(hatRim);

      const staff = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.03, 0.85, 6),
        new THREE.MeshStandardMaterial({ color: 0x92400e })
      );
      staff.position.set(0.34, 0.42, 0.12);
      characterGroup.add(staff);

      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.11, 0),
        new THREE.MeshBasicMaterial({ color: 0x34d399 })
      );
      orb.position.set(0.34, 0.88, 0.12);
      characterGroup.add(orb);
    } else {
      // 天空飛行員：皮革飛行帽 ＋ 護目鏡 ＋ 白色飛行圍巾
      const helmet = new THREE.Mesh(
        new THREE.SphereGeometry(0.305, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65),
        new THREE.MeshStandardMaterial({ color: 0x78350f, flatShading: true })
      );
      helmet.position.y = 0.7;
      characterGroup.add(helmet);

      [-0.1, 0.1].forEach(gx => {
        const goggle = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.08, 0.08, 10),
          new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.5 })
        );
        goggle.rotation.x = Math.PI / 2;
        goggle.position.set(gx, 0.86, 0.25);
        characterGroup.add(goggle);
      });

      const scarf = new THREE.Mesh(
        new THREE.TorusGeometry(0.21, 0.055, 6, 12),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc })
      );
      scarf.rotation.x = Math.PI / 2;
      scarf.position.y = 0.47;
      characterGroup.add(scarf);
    }
  }

  /* --------------------------------------------------------------------------
     海上神秘寶箱與盤旋海鷗
     -------------------------------------------------------------------------- */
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

    const goldBand = new THREE.Mesh(
      new THREE.BoxGeometry(0.98, 0.16, 0.76),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    goldBand.position.y = 0.48;
    goldBand.userData = { isChest: true };
    chestGroup.add(goldBand);
    interactiveTargets.push(goldBand);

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

  /* --------------------------------------------------------------------------
     過關 3D 煙花粒子爆發
     -------------------------------------------------------------------------- */
  function triggerCelebration(islandId) {
    const isl = (window.ISLANDS_CONFIG || []).find(i => i.id === islandId);
    const origin = isl
      ? new THREE.Vector3(isl.pos.x, 2.6, isl.pos.z)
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

  /* --------------------------------------------------------------------------
     狀態同步（自動點亮已擴充題庫的島嶼與已通關節點）
     -------------------------------------------------------------------------- */
  function syncState(state, islandsConfig, questionBanks) {
    islandsConfig.forEach(isl => {
      const hasBank = isl.levels.some(
        l => (questionBanks[l.id] && questionBanks[l.id].length > 0) || (l.questions && l.questions.length > 0)
      );
      const isReady = isl.ready || hasBank;
      const grp = islandMeshes[isl.id];
      if (grp && grp.children[1]) {
        grp.children[1].material.color.setHex(isReady ? 0x10b981 : 0x475569);
      }

      isl.levels.forEach(lvl => {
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
    boatTargetPos.set(isl.pos.x, 0.28, isl.pos.z + 2.75);
    cameraTargetLook.set(isl.pos.x * 0.25, 0.6, isl.pos.z * 0.25 + 0.8);
  }

  function resetCamera() {
    cameraAngle = 0;
    cameraDistance = 21.5;
    cameraHeight = 14.2;
    cameraTargetLook.set(0, 0.6, 1.0);
  }

  /* --------------------------------------------------------------------------
     島嶼浮動標籤與鏡頭控制
     -------------------------------------------------------------------------- */
  function createIslandLabels(labelsContainerId) {
    const wrap = document.getElementById(labelsContainerId);
    if (!wrap) return;
    wrap.innerHTML = '';
    (window.ISLANDS_CONFIG || []).forEach(isl => {
      const tag = document.createElement('div');
      tag.className = 'island-tag';
      tag.id = 'tag-' + isl.id;
      tag.innerHTML = `<span class="tag-icon">${isl.icon}</span><span>${isl.name}</span>`;
      tag.onclick = () => {
        if (callbacks.onSelectIsland) callbacks.onSelectIsland(isl.id);
      };
      wrap.appendChild(tag);
    });
  }

  function updateIslandLabels(currentIslandId) {
    const canvas = renderer.domElement;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    (window.ISLANDS_CONFIG || []).forEach(isl => {
      const el = document.getElementById('tag-' + isl.id);
      if (!el) return;
      const vec = new THREE.Vector3(isl.pos.x, 3.25, isl.pos.z);
      vec.project(camera);
      const x = (vec.x * 0.5 + 0.5) * w;
      const y = (-(vec.y * 0.5) + 0.5) * h;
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
      if (isDragging) {
        const dx = e.clientX - prevPointer.x;
        const dy = e.clientY - prevPointer.y;
        cameraAngle -= dx * 0.007;
        cameraHeight = Math.max(8.5, Math.min(22, cameraHeight + dy * 0.08));
        prevPointer = { x: e.clientX, y: e.clientY };
      } else {
        // 滑鼠懸停手勢回饋
        const rect = canvas.getBoundingClientRect();
        if (e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom) {
          pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
          raycaster.setFromCamera(pointerNDC, camera);
          const hits = raycaster.intersectObjects(interactiveTargets, false);
          canvas.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
        }
      }
    });

    window.addEventListener('pointerup', e => {
      if (!isDragging) return;
      isDragging = false;
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist < 6) {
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
            callbacks.onSelectIsland(data.islandId);
          }
        }
      }
    });

    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      cameraDistance = Math.max(13, Math.min(28, cameraDistance + e.deltaY * 0.01));
    }, { passive: false });
  }

  /* --------------------------------------------------------------------------
     主動畫循環
     -------------------------------------------------------------------------- */
  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.getElapsedTime();

    // 1. 海浪頂點動態波浪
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

    // 2. 燈塔光束與貓頭鷹轉頭
    if (lighthouseBeam) lighthouseBeam.rotation.y = t * 0.7;
    if (lighthouseOwlHead) lighthouseOwlHead.rotation.y = Math.sin(t * 0.9) * 0.45;

    // 3. 探險小船航行與朝向插值
    if (boatGroup) {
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

      if (characterGroup) {
        characterGroup.position.y = 0.36 + Math.abs(Math.sin(t * 3.5)) * 0.04;
      }
    }

    // 4. 神秘寶箱漂浮旋轉
    if (chestGroup && chestGroup.visible) {
      chestGroup.position.y = 0.14 + Math.sin(t * 2.5) * 0.1;
      chestGroup.rotation.y = t * 0.85;
    }

    // 5. 島嶼微幅浮動與數學島水晶自轉
    Object.keys(islandMeshes).forEach((id, idx) => {
      const grp = islandMeshes[id];
      grp.position.y = Math.sin(t * 1.4 + idx) * 0.05;
      const crystal = grp.getObjectByName('floatingCrystal');
      if (crystal) {
        crystal.rotation.y = t * 1.5;
        crystal.position.y = 1.45 + Math.sin(t * 2.5) * 0.1;
      }
    });

    // 6. 海鷗盤旋與拍翼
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

    // 7. 煙花粒子物理更新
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
      p.rotation.x += 4 * dt;
      p.rotation.y += 4 * dt;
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
    triggerCelebration
  };
})();
