<script setup>
import { onMounted, onUnmounted, useTemplateRef } from "vue";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

import hdrURL from "./assets/afrikaans_church_exterior_1k.hdr?url";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";

import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import pathModelURL from "@/assets/path.glb?url";
import { SphereLine } from "./SphereLine.js";
import { ProgressLine } from "./ProgressLine.js";
import { gsap } from "gsap";

const canvasRef = useTemplateRef("canvas");

const initCanvas = () => {
  const canvas = canvasRef.value;
  const scene = new THREE.Scene();
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const pixelRatio = window.devicePixelRatio;
  const camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 1000);
  camera.position.set(0, 10, 2);
  const renderer = new THREE.WebGLRenderer({
    canvas: canvas,
    antialias: true,
    alpha: false,
  });
  renderer.setSize(width, height);
  renderer.setPixelRatio(pixelRatio);
  renderer.render(scene, camera);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;

  let environmentTexture = null;
  new RGBELoader().load(hdrURL, function (texture) {
    texture.mapping = THREE.EquirectangularReflectionMapping;
    scene.environment = texture;
    // scene.background = texture;
    environmentTexture = texture;
  });

  function animate() {
    controls.update();
    renderer.render(scene, camera);
  }
  renderer.setAnimationLoop(animate);

  const handleResize = () => {
    const newWidth = window.innerWidth;
    const newHeight = window.innerHeight;
    const newPixelRatio = window.devicePixelRatio;

    camera.aspect = newWidth / newHeight;
    camera.updateProjectionMatrix();

    renderer.setPixelRatio(newPixelRatio);
    renderer.setSize(newWidth, newHeight);
  };

  window.addEventListener("resize", handleResize);

  return {
    scene,
    camera,
    renderer,
    controls,
    dispose() {
      console.log(environmentTexture);
      window.removeEventListener("resize", handleResize);
      renderer.setAnimationLoop(null);
      renderer.dispose();
      console.log(environmentTexture);
      controls.dispose();
    },
  };
};

// 根据模型中的路径名获取路径点数组
function getPathPoints(object3D, name) {
  const path = object3D.getObjectByName(name);
  console.log(path);
  const points = [];

  if (path?.geometry?.attributes?.position) {
    const geometry = path.geometry;
    const positionAttr = geometry.attributes.position;
    const indexAttr = geometry.index;
    const localPos = new THREE.Vector3();
    const worldPos = new THREE.Vector3();

    const pushPoint = (vertexIndex) => {
      localPos.fromBufferAttribute(positionAttr, vertexIndex);
      worldPos.copy(localPos);
      path.localToWorld(worldPos);
      points.push([worldPos.x, worldPos.y, worldPos.z]);
    };

    if (indexAttr) {
      for (let i = 0; i < indexAttr.count; i++) {
        pushPoint(indexAttr.array[i]);
      }
    } else {
      for (let i = 0; i < positionAttr.count; i++) {
        pushPoint(i);
      }
    }

    const startPoint = path.position;
    const firstPoint = points.length ? new THREE.Vector3(...points[0]) : null;
    // 由于 gltf 模型导出的路径顺序可能不一致
    // 因此程序通过路径模型原点来判定路径起点
    // 如果起点不等于路径第一个点,则反转路径
    // 因此请务必在 blender 中将路径起点设置为原点坐标
    if (firstPoint && startPoint.distanceTo(firstPoint) > 1e-3) {
      points.reverse();
    }
  }

  return points;
}

onMounted(() => {
  const { dispose, scene } = initCanvas();

  let progressLine = null;
  let progressLine2 = null;
  let sphereLine = null;
  // 加载gltf/glb模型

  new GLTFLoader().load(pathModelURL, async function (gltf) {
    gltf.scene.updateMatrixWorld(true);
    // scene.add(gltf.scene);

    // 路径进度
    const pathProgress = {
      path1: 0,
      path2: 0,
    };
    // 红色路径
    const path1points = getPathPoints(gltf.scene, "path-1");
    progressLine = new ProgressLine(path1points, {
      color: 0xff0000, // 路径颜色
      linewidth: 5, // 路径宽度
    });
    scene.add(progressLine.line);
    // 动画1: 绘制红色路径
    await gsap.to(pathProgress, {
      path1: 1,
      duration: 1,
      ease: "none",
      repeat: 0,
      onUpdate() {
        progressLine.updateProgress(pathProgress.path1);
      },
    });

    // 绿色路径
    const path2points = getPathPoints(gltf.scene, "path-2");
    progressLine2 = new ProgressLine(path2points, {
      color: 0x00ff00,
      linewidth: 5,
    });
    scene.add(progressLine2.line);
    // 动画2: 同时绘制红色和绿色路径
    await gsap.to(pathProgress, {
      path1: 0,
      path2: 1,
      duration: 1,
      ease: "none",
      repeat: 0,
      onUpdate() {
        progressLine.updateProgress(pathProgress.path1);
        progressLine2.updateProgress(pathProgress.path2);
      },
    });

    const path3points = getPathPoints(gltf.scene, "path-3");
    sphereLine = new SphereLine(path3points, {
      radius: 0.1, // 球体半径
      colors: [0xff0000, 0x00ffff, 0x0000ff], // 球体颜色
      segments: 12, // 球体网格细分段数,默认值16
      speed: 2, // 球体移动速度,默认值1
      spawnIntervalRange: [0.2, 0.5], // 球体生成间隔,默认值[0.5, 1.5]
    });
    scene.add(sphereLine.group);
    sphereLine.start(); // 开始播放动画
  });

  onUnmounted(() => {
    dispose();

    // 销毁 progressLine
    progressLine?.dispose();
    progressLine2?.dispose();
    // 停止播放动画
    sphereLine?.stop({ clear: true });
    // 销毁sphereLine
    sphereLine?.dispose();
    progressLine = null;
    progressLine2 = null;
    sphereLine = null;
  });
});
</script>

<template>
  <div class="wrapper">
    <canvas id="canvas" ref="canvas"></canvas>
  </div>
</template>

<style scoped>
.wrapper {
  width: 100vw;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
}
#canvas {
  width: 100%;
  height: 100%;
}
</style>
