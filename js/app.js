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

/* 2B. Interactive 3D Model + NLA Track Switcher + Rig Inspector (rigging.html) */
function initModelViewer() {
  const viewer = document.getElementById("catViewer");
  const nlaContainer = document.getElementById("nlaButtons");
  const toggleBonesBtn = document.getElementById("toggleBonesBtn");
  const rigDebugOutput = document.getElementById("rigDebugOutput");

  if (!viewer || !nlaContainer) return;

  let bonesVisible = false;
  let helperGroup = null;

  function findInternalScene(el) {
    const symbols = Object.getOwnPropertySymbols(el);
    for (const sym of symbols) {
      const val = el[sym];
      if (val && typeof val === "object" && val.isScene) return val;
    }
    return el.scene || null;
  }

  function collectRigNodes(root) {
    const bones = [];
    const skinnedMeshes = [];
    root.traverse((obj) => {
      if (obj.isBone) bones.push(obj);
      if (obj.isSkinnedMesh) skinnedMeshes.push(obj);
    });
    return { bones, skinnedMeshes };
  }

  viewer.addEventListener("load", () => {
    const animations = viewer.availableAnimations || [];
    nlaContainer.innerHTML = "";

    if (!animations.length) {
      nlaContainer.innerHTML =
        '<span style="font-size: 0.9rem; color: var(--muted);">T-Pose rest state (no NLA tracks exported).</span>';
    } else {
      animations.forEach((animName, index) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "hotspot-btn" + (index === 0 ? " active" : "");
        btn.textContent = animName;

        btn.addEventListener("click", () => {
          nlaContainer.querySelectorAll(".hotspot-btn").forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
          viewer.animationName = animName;
          viewer.play();
        });

        nlaContainer.appendChild(btn);
      });

      viewer.animationName = animations[0];
      viewer.play();
    }

    if (toggleBonesBtn && rigDebugOutput) {
      toggleBonesBtn.addEventListener("click", async () => {
        const scene = findInternalScene(viewer);
        if (!scene) {
          rigDebugOutput.textContent =
            "Scene graph is hidden in this model-viewer build; use the zone buttons to focus on rig areas.";
          return;
        }

        const { bones, skinnedMeshes } = collectRigNodes(scene);
        bonesVisible = !bonesVisible;
        toggleBonesBtn.classList.toggle("active", bonesVisible);

        if (!bones.length && !skinnedMeshes.length) {
          rigDebugOutput.textContent =
            "No Bone or SkinnedMesh nodes found in aki-solongan.glb (may be unrigged or merged).";
          return;
        }

        if (!helperGroup && bones.length) {
          try {
            const THREE = await import("https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js");
            helperGroup = new THREE.Group();
            bones.forEach((bone) => {
              const marker = new THREE.Mesh(
                new THREE.SphereGeometry(0.025, 8, 8),
                new THREE.MeshBasicMaterial({ color: 0xf97316, depthTest: false })
              );
              bone.add(marker);
              helperGroup.add(marker);
            });
            scene.add(helperGroup);
          } catch (_) {
            helperGroup = null;
          }
        }

        if (helperGroup) {
          helperGroup.visible = bonesVisible;
        }

        const sampleNames = bones.slice(0, 6).map((b) => b.name || "(unnamed)");
        rigDebugOutput.textContent =
          `Bones: ${bones.length} | Skinned meshes: ${skinnedMeshes.length}` +
          (sampleNames.length ? ` | Sample: ${sampleNames.join(", ")}` : "");
      });
    }
  });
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
