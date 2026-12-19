document.addEventListener("DOMContentLoaded", () => {
  initPageTransitions();
  initScrollReveal();
  initCompareSlider();
  initHotspots();
  initModelViewer();
  initQuiz();
});

/* 0A. Page Load Fade-In & Link Exit Transition */
function initPageTransitions() {
  const prefersReduced =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const showPage = () => {
    document.body.classList.remove("page-leaving");
    document.body.classList.add("page-ready");
  };

  requestAnimationFrame(showPage);
  window.addEventListener("pageshow", showPage);

  if (prefersReduced) return;

  document.querySelectorAll("a[href]").forEach((link) => {
    link.addEventListener("click", (e) => {
      if (
        e.defaultPrevented ||
        e.button !== 0 ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey
      ) {
        return;
      }

      const href = link.getAttribute("href");
      if (
        !href ||
        href.startsWith("#") ||
        href.startsWith("mailto:") ||
        href.startsWith("tel:") ||
        link.target === "_blank"
      ) {
        return;
      }

      const url = new URL(href, window.location.href);
      if (url.origin !== window.location.origin) return;

      e.preventDefault();
      document.body.classList.remove("page-ready");
      document.body.classList.add("page-leaving");

      setTimeout(() => {
        window.location.href = url.href;
      }, 260);
    });
  });
}

/* 0B. Scroll-Reveal Animations (all pages) */
function initScrollReveal() {
  const targets = document.querySelectorAll(".section, .grid-3 .card");
  if (!targets.length) return;

  const prefersReduced =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (prefersReduced || !("IntersectionObserver" in window)) {
    targets.forEach((el) => el.classList.add("is-visible"));
    return;
  }

  targets.forEach((el) => el.classList.add("reveal"));

  const observer = new IntersectionObserver(
    (entries, obs) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          obs.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12 }
  );

  targets.forEach((el) => observer.observe(el));
}

/* 1. Before / After Slider (modeling.html) */
function initCompareSlider() {
  const rangeInput = document.getElementById("compareRange");
  const overlay = document.getElementById("compareOverlay");

  if (!rangeInput || !overlay) return;

  const updateSlider = () => {
    const value = Number(rangeInput.value);
    overlay.style.width = `${value}%`;
  };

  updateSlider();
  rangeInput.addEventListener("input", updateSlider);
}

/* 2. Rigging Hotspots + Camera Focus (rigging.html) */
function initHotspots() {
  const viewer = document.getElementById("catViewer");
  const buttons = document.querySelectorAll('[aria-label="Rigging breakdown zones"] .hotspot-btn');
  const output = document.getElementById("hotspotOutput");
  const resetBtn = document.getElementById("resetCameraBtn");

  if (!buttons.length || !output) return;

  const rigZones = {
    torso: {
      orbit: "0deg 72deg 2.2m",
      text: "Torso & Head: Align spine, neck, and head bones cleanly so tilting, turning, and expressive poses deform without pinching."
    },
    limbs: {
      orbit: "55deg 82deg 2.4m",
      text: "Arms & IK Legs: Use Inverse Kinematics (IK) on the legs and clean weight falloff on shoulder and elbow joints so poses stay natural."
    },
    accessories: {
      orbit: "-48deg 75deg 2.5m",
      text: "Outfit & Props: Parent secondary/cloth or prop bones cleanly to the main armature so motion follows the character without detaching."
    }
  };

  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      buttons.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");

      const key = btn.dataset.key;
      const zone = rigZones[key];
      output.textContent = zone ? zone.text : "Select a rig zone to view details.";

      if (viewer && zone) {
        viewer.cameraOrbit = zone.orbit;
      }

      output.classList.remove("text-swap");
      void output.offsetWidth;
      output.classList.add("text-swap");
    });
  });

  if (resetBtn && viewer) {
    resetBtn.addEventListener("click", () => {
      viewer.cameraOrbit = "auto auto auto";
    });
  }
}

/* 2B. Interactive 3D Model + NLA Track Switcher + Real SkeletonHelper Rig View */
function initModelViewer() {
  const viewer = document.getElementById("catViewer");
  const rigCanvas = document.getElementById("rigCanvas");
  const nlaContainer = document.getElementById("nlaButtons");
  const toggleBonesBtn = document.getElementById("toggleBonesBtn");
  const rigDebugOutput = document.getElementById("rigDebugOutput");

  if (!viewer || !nlaContainer) return;

  let rigState = null;
  let rigMode = false;
  let activeClipName = "";

  function buildNlaButtons(names) {
    nlaContainer.innerHTML = "";

    if (!names.length) {
      nlaContainer.innerHTML =
        '<span style="font-size: 0.9rem; color: var(--muted);">T-Pose rest state (no NLA tracks exported).</span>';
      return;
    }

    activeClipName = activeClipName || names[0];

    names.forEach((animName) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "hotspot-btn" + (animName === activeClipName ? " active" : "");
      btn.textContent = animName;
      btn.dataset.anim = animName;

      btn.addEventListener("click", () => {
        activeClipName = animName;
        nlaContainer.querySelectorAll(".hotspot-btn").forEach((b) => {
          b.classList.toggle("active", b.dataset.anim === animName);
        });

        viewer.animationName = animName;
        viewer.play();

        if (rigState && rigState.actions[animName]) {
          Object.values(rigState.actions).forEach((act) => act.stop());
          rigState.actions[animName].reset().play();
        }
      });

      nlaContainer.appendChild(btn);
    });

    viewer.animationName = activeClipName;
    viewer.play();
  }

  viewer.addEventListener("load", () => {
    const animations = viewer.availableAnimations || [];
    buildNlaButtons(animations);
  });

  async function initThreeRigView() {
    if (!rigCanvas || rigState) return rigState;

    const [THREE, { GLTFLoader }, { OrbitControls }] = await Promise.all([
      import("https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js"),
      import("https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js"),
      import("https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/controls/OrbitControls.js")
    ]);

    const scene = new THREE.Scene();
    const width = rigCanvas.clientWidth || 600;
    const height = rigCanvas.clientHeight || 420;

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.05, 100);
    camera.position.set(0, 1.3, 3.2);

    const renderer = new THREE.WebGLRenderer({ canvas: rigCanvas, antialias: true, alpha: true });
    renderer.setSize(width, height, false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    const controls = new OrbitControls(camera, rigCanvas);
    controls.enableDamping = true;
    controls.target.set(0, 1.0, 0);

    scene.add(new THREE.AmbientLight(0xffffff, 1.1));
    const dirLight = new THREE.DirectionalLight(0xffffff, 1.4);
    dirLight.position.set(2, 4, 3);
    scene.add(dirLight);

    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(viewer.getAttribute("src") || "assets/aki-solongan.glb");
    const model = gltf.scene;
    scene.add(model);

    const bones = [];
    model.traverse((obj) => {
      if (obj.isBone) bones.push(obj);
      if (obj.isMesh && obj.material) {
        obj.material = obj.material.clone();
        obj.material.transparent = true;
        obj.material.opacity = 0.25;
        obj.material.depthWrite = false;
      }
    });

    const skeletonHelper = new THREE.SkeletonHelper(model);
    skeletonHelper.material.linewidth = 2;
    scene.add(skeletonHelper);

    const mixer = new THREE.AnimationMixer(model);
    const actions = {};
    (gltf.animations || []).forEach((clip) => {
      actions[clip.name] = mixer.clipAction(clip);
    });

    const clipNames = Object.keys(actions);
    if (clipNames.length) {
      const startClip = activeClipName && actions[activeClipName] ? activeClipName : clipNames[0];
      activeClipName = startClip;
      actions[startClip].play();
      buildNlaButtons(clipNames);
    }

    const clock = new THREE.Clock();
    function animate() {
      requestAnimationFrame(animate);
      if (!rigMode) return;
      mixer.update(clock.getDelta());
      skeletonHelper.update();
      controls.update();
      renderer.render(scene, camera);
    }
    animate();

    rigState = { scene, camera, renderer, controls, bones, actions, skeletonHelper };
    return rigState;
  }

  if (toggleBonesBtn && rigDebugOutput) {
    toggleBonesBtn.addEventListener("click", async () => {
      if (!rigCanvas) {
        rigDebugOutput.textContent = 'Add <canvas id="rigCanvas"> to rigging.html first.';
        return;
      }

      rigMode = !rigMode;
      toggleBonesBtn.classList.toggle("active", rigMode);
      toggleBonesBtn.textContent = rigMode ? "Back to Model View" : "Show Rig / Bone Info";

      viewer.style.display = rigMode ? "none" : "block";
      rigCanvas.style.display = rigMode ? "block" : "none";

      if (!rigMode) {
        rigDebugOutput.textContent = "Standard model-viewer active.";
        return;
      }

      rigDebugOutput.textContent = "Loading armature skeleton...";
      try {
        const state = await initThreeRigView();
        if (!state.bones.length) {
          rigDebugOutput.textContent =
            "0 bones found in aki-solongan.glb — re-export from Blender with Armatures + Deform Bones enabled.";
        } else {
          rigDebugOutput.textContent = `Showing ${state.bones.length} bones (X-Ray skeleton overlay).`;
        }
      } catch (err) {
        rigMode = false;
        toggleBonesBtn.classList.remove("active");
        toggleBonesBtn.textContent = "Show Rig / Bone Info";
        viewer.style.display = "block";
        rigCanvas.style.display = "none";
        rigDebugOutput.textContent = "Could not load skeleton view (check console or .glb path).";
      }
    });
  }
}

/* 3. Interactive Quiz (animation.html) */
function initQuiz() {
  const container = document.getElementById("quizContainer");
  const resultEl = document.getElementById("quizResult");

  if (!container || !resultEl) return;

  const questions = [
    {
      question: "1. In scene lighting, what role does an area light outside a window serve?",
      options: [
        "Acts as a directional key light casting soft light across the room",
        "Deletes all shadows in the scene",
        "Replaces mesh topology with modifiers"
      ],
      answer: 0,
      explanation: "A key light placed outside the window sets the main light direction and mood."
    },
    {
      question: "2. Why is Inverse Kinematics (IK) useful on character legs for a walk cycle?",
      options: [
        "It automatically generates textures",
        "It helps keep feet planted firmly on the ground while moving the body",
        "It removes the need to align joint bones"
      ],
      answer: 1,
      explanation: "IK lets animators control foot position cleanly while the hip and body move."
    },
    {
      question: "3. Which setting helps keep a walk cycle repeating smoothly across frames?",
      options: [
        "Linear extrapolation / loop behavior on animation curves",
        "Disabling keyframes on frame 1",
        "Lowering frame rate to 1 FPS"
      ],
      answer: 0,
      explanation: "Extrapolation/looping continues motion consistently across the timeline."
    }
  ];

  let score = 0;
  let answeredCount = 0;

  function renderQuiz() {
    score = 0;
    answeredCount = 0;
    container.innerHTML = "";
    resultEl.textContent = `Score: 0 / ${questions.length}`;

    questions.forEach((item) => {
      const card = document.createElement("div");
      card.className = "quiz-card";

      const title = document.createElement("h3");
      title.textContent = item.question;
      card.appendChild(title);

      const feedback = document.createElement("p");
      feedback.className = "quiz-feedback";

      item.options.forEach((optText, optIndex) => {
        const optionBtn = document.createElement("button");
        optionBtn.type = "button";
        optionBtn.className = "quiz-option";
        optionBtn.textContent = optText;

        optionBtn.addEventListener("click", () => {
          const allOptions = card.querySelectorAll(".quiz-option");
          allOptions.forEach((b) => {
            b.disabled = true;
          });

          answeredCount += 1;

          if (optIndex === item.answer) {
            score += 1;
            optionBtn.classList.add("correct");
            feedback.textContent = `Correct — ${item.explanation}`;
          } else {
            optionBtn.classList.add("wrong");
            allOptions[item.answer].classList.add("correct");
            feedback.textContent = `Not quite — ${item.explanation}`;
          }

          resultEl.textContent =
            answeredCount === questions.length
              ? `Final Score: ${score} / ${questions.length}`
              : `Progress: ${answeredCount}/${questions.length} answered | Current Score: ${score}`;
        });

        card.appendChild(optionBtn);
      });

      card.appendChild(feedback);
      container.appendChild(card);
    });

    const resetBtn = document.createElement("button");
    resetBtn.type = "button";
    resetBtn.className = "btn-reset";
    resetBtn.textContent = "Reset Quiz";
    resetBtn.addEventListener("click", renderQuiz);
    container.appendChild(resetBtn);
  }

  renderQuiz();
}
