import * as THREE from "three";
// 轨迹球体线
class SphereLine {
  group = new THREE.Group();
  clock = new THREE.Clock(false);
  animationId = null;
  running = false;
  points = [];
  pathSegments = [];
  totalLength = 0;
  spheres = [];
  spawnTimer = 0;
  nextSpawnDelay = 0;
  constructor(points, options = {}) {
    this.colors =
      Array.isArray(options.colors) && options.colors.length
        ? [...options.colors]
        : [0xff0000, 0x00ff00];
    this.radius = options.radius || 1;
    this.segments = options.segments || 16;
    this.speed = options.speed ?? 1;
    this.spawnInterval = options.spawnInterval ?? 1;
    this.minSpawnDelay = options.minSpawnDelay ?? 0.05;
    this.maxDelta = options.maxDelta ?? 0.1;
    const defaultRange = [
      Math.max(this.spawnInterval * 0.5, this.minSpawnDelay),
      this.spawnInterval * 1.5,
    ];
    this.spawnIntervalRange = Array.isArray(options.spawnIntervalRange)
      ? [...options.spawnIntervalRange]
      : defaultRange;
    this.nextSpawnDelay = this.spawnInterval;

    this.baseGeometry = new THREE.SphereGeometry(
      this.radius,
      this.segments,
      this.segments
    );
    this.baseMaterial = new THREE.MeshStandardMaterial({
      color: this.colors[0],
      metalness: options.metalness ?? 0.1,
      roughness: options.roughness ?? 0.4,
      envMapIntensity: options.envMapIntensity ?? 1,
    });

    this.generatePath(points);
  }

  // 根据 points 生成路径
  generatePath(points = this.points) {
    if (!points || points.length < 2) {
      this.points = [];
      this.pathSegments = [];
      this.totalLength = 0;
      return;
    }

    this.points = points.map((point) =>
      point instanceof THREE.Vector3
        ? point.clone()
        : new THREE.Vector3(...point)
    );

    this.pathSegments = [];
    this.totalLength = 0;

    for (let i = 0; i < this.points.length - 1; i++) {
      const start = this.points[i];
      const end = this.points[i + 1];

      if (start.equals(end)) {
        continue;
      }

      const direction = new THREE.Vector3().subVectors(end, start);
      const length = direction.length();
      direction.normalize();

      this.pathSegments.push({
        start: start.clone(),
        end: end.clone(),
        direction,
        length,
      });

      this.totalLength += length;
    }
  }

  // 开始播放动画
  start() {
    if (!this.pathSegments.length) {
      this.generatePath(this.points);
    }

    if (!this.pathSegments.length) {
      return;
    }

    this.running = true;
    this.spawnTimer = 0;
    this.spawnSphere();
    this.nextSpawnDelay = this.getRandomSpawnDelay();

    if (this.animationId === null) {
      this.clock.start();
      this.clock.getDelta();
      this.animate();
    }
  }

  // 停止播放动画
  stop({ clear = false } = {}) {
    this.running = false;
    if (this.animationId !== null) {
      cancelAnimationFrame(this.animationId);
      this.animationId = null;
    }
    this.clock.stop();
    this.spawnTimer = 0;
    this.nextSpawnDelay = this.spawnInterval;

    if (clear) {
      this.clearSpheres();
    }
  }

  animate = () => {
    if (!this.running) {
      this.animationId = null;
      return;
    }

    this.animationId = requestAnimationFrame(this.animate);
    const rawDelta = this.clock.getDelta();
    const deltaSeconds = Math.min(rawDelta, this.maxDelta);

    if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) {
      return;
    }

    this.update(deltaSeconds);
  };

  // 更新球体位置
  update(delta) {
    if (!this.running || !this.pathSegments.length) {
      return;
    }
    this.spawnTimer += delta;
    while (this.spawnTimer >= this.nextSpawnDelay) {
      this.spawnTimer -= this.nextSpawnDelay;
      this.spawnSphere();
      this.nextSpawnDelay = this.getRandomSpawnDelay();
    }

    for (let i = this.spheres.length - 1; i >= 0; i--) {
      const sphere = this.spheres[i];
      sphere.distance += this.speed * delta;

      if (sphere.distance >= this.totalLength) {
        this.group.remove(sphere.mesh);
        sphere.mesh.geometry = null;
        sphere.mesh.material?.dispose();
        sphere.mesh.material = null;
        this.spheres.splice(i, 1);
        continue;
      }

      this.setPositionFromDistance(sphere.distance, sphere.mesh.position);
    }
  }

  setPositionFromDistance(distance, target) {
    let remaining = distance;

    for (let i = 0; i < this.pathSegments.length; i++) {
      const segment = this.pathSegments[i];

      if (remaining <= segment.length) {
        target
          .copy(segment.start)
          .addScaledVector(segment.direction, remaining);
        return;
      }

      remaining -= segment.length;
    }

    const lastSegment = this.pathSegments[this.pathSegments.length - 1];
    target.copy(lastSegment.end);
  }

  // 生成球体
  spawnSphere() {
    if (!this.pathSegments.length) {
      return;
    }

    const material = this.baseMaterial.clone();
    material.color.copy(this.randomColor());
    const mesh = new THREE.Mesh(this.baseGeometry, material);
    mesh.position.copy(this.pathSegments[0].start);
    this.group.add(mesh);
    this.spheres.push({ mesh, distance: 0 });
  }

  // 清除所有球体
  clearSpheres() {
    for (let i = 0; i < this.spheres.length; i++) {
      const { mesh } = this.spheres[i];
      this.group.remove(mesh);
      mesh.geometry = null;
      mesh.material?.dispose();
      mesh.material = null;
    }

    this.spheres.length = 0;
    this.spawnTimer = 0;
    this.nextSpawnDelay = this.running
      ? this.getRandomSpawnDelay()
      : this.spawnInterval;
  }

  // 获取随机颜色
  randomColor() {
    const palette = this.colors.length ? this.colors : [0xffffff];
    const color = palette[Math.floor(Math.random() * palette.length)];
    return color instanceof THREE.Color ? color : new THREE.Color(color);
  }

  // 获取随机生成间隔
  getRandomSpawnDelay() {
    const [a = this.spawnInterval, b = this.spawnInterval] =
      this.spawnIntervalRange;
    const min = Math.max(Math.min(a, b), this.minSpawnDelay);
    const max = Math.max(a, b);

    if (!Number.isFinite(min) || !Number.isFinite(max)) {
      return this.spawnInterval;
    }

    if (max <= min) {
      return Math.max(min, this.minSpawnDelay);
    }

    return THREE.MathUtils.lerp(min, max, Math.random());
  }

  // 销毁
  dispose() {
    this.stop({ clear: true });
    this.baseGeometry.dispose();
    this.baseMaterial.dispose();
  }
}

export { SphereLine };
