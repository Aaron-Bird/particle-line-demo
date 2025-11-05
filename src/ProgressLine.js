import { Line2 } from "three/addons/lines/Line2.js";
import { LineGeometry } from "three/addons/lines/LineGeometry.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import * as THREE from "three";

class ProgressLineMaterial extends LineMaterial {
  constructor(parameters = {}) {
    super(parameters);

    this.uniforms.uProgress = { value: 0 };
    this.uniforms.uEdgeSoftness = { value: 0 };

    this.onBeforeCompile = (shader) => {
      shader.uniforms.uProgress = this.uniforms.uProgress;
      shader.uniforms.uEdgeSoftness = this.uniforms.uEdgeSoftness;

      shader.vertexShader = shader.vertexShader
        .replace(
          "attribute vec3 instanceColorEnd;",
          `
            attribute vec3 instanceColorEnd;
            attribute vec2 instanceProgress;
            varying float vInstanceProgress;
          `
        )
        .replace(
          "gl_Position = clip;",
          `
            vInstanceProgress = ( position.y < 0.5 ) ? instanceProgress.x : instanceProgress.y;
            gl_Position = clip;
          `
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          "varying float vLineDistance;",
          `
            varying float vLineDistance;
            varying float vInstanceProgress;
            uniform float uProgress;
            uniform float uEdgeSoftness;
          `
        )
        .replace(
          "#include <clipping_planes_fragment>",
          `
            #include <clipping_planes_fragment>
            if (uProgress <= 0.0) discard;
            float maskEnd = uProgress + max(uEdgeSoftness * 0.5, 0.001);
            float progressMask = 1.0 - smoothstep(uProgress - uEdgeSoftness, maskEnd, vInstanceProgress);
            if (progressMask <= 0.0) discard;
            alpha *= progressMask;
          `
        );
    };
  }
}

class ProgressLine {
  constructor(points, options = {}) {
    if (!Array.isArray(points) || points.length < 2) {
      throw new Error(
        "ProgressLine requires at least two points to create a line"
      );
    }

    this.color = options.color || 0x00ffff;
    this.linewidth = options.linewidth || 5;
    this.points = points;
    this.geometry = this.createGeometry(points);
    this.material = new ProgressLineMaterial({
      color: this.color,
      linewidth: this.linewidth,
      vertexColors: false,
      dashed: false,
      transparent: true,
    });
    this.line = new Line2(this.geometry, this.material);
  }

  createGeometry(points = this.points) {
    const vectorPoints = points.map((point) =>
      point instanceof THREE.Vector3
        ? point.clone()
        : new THREE.Vector3(...point)
    );

    const filteredPoints = [];
    for (let i = 0; i < vectorPoints.length; i++) {
      const current = vectorPoints[i];
      const previous = filteredPoints[filteredPoints.length - 1];
      if (previous && previous.equals(current)) {
        continue;
      }
      filteredPoints.push(current);
    }

    if (filteredPoints.length < 2) {
      throw new Error(
        "ProgressLine requires at least two distinct points to create a line"
      );
    }

    const positionArray = new Float32Array(filteredPoints.length * 3);
    const cumulative = new Float32Array(filteredPoints.length);
    for (let i = 0; i < filteredPoints.length; i++) {
      const vector = filteredPoints[i];

      positionArray[i * 3] = vector.x;
      positionArray[i * 3 + 1] = vector.y;
      positionArray[i * 3 + 2] = vector.z;

      if (i > 0) {
        cumulative[i] =
          cumulative[i - 1] + vector.distanceTo(filteredPoints[i - 1]);
      }
    }

    const totalLength = cumulative[cumulative.length - 1] || 1;
    for (let i = 0; i < cumulative.length; i++) {
      cumulative[i] /= totalLength;
    }

    const segmentCount = filteredPoints.length - 1;
    const progressData = new Float32Array(segmentCount * 2);
    for (let i = 0; i < segmentCount; i++) {
      progressData[i * 2] = cumulative[i];
      progressData[i * 2 + 1] = cumulative[i + 1];
    }

    const geometry = new LineGeometry();
    geometry.setPositions(positionArray);
    geometry.setAttribute(
      "instanceProgress",
      new THREE.InstancedBufferAttribute(progressData, 2, false)
    );
    return geometry;
  }

  updateProgress(value) {
    if (value < 0) value = 0;
    if (value > 1) value = 1;
    this.material.uniforms.uProgress.value = value;
  }

  updateResolution(width, height, pixelRatio) {
    this.material.resolution.set(width * pixelRatio, height * pixelRatio);
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
  }
}

export { ProgressLineMaterial, ProgressLine };
