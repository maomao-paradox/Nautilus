import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import type { Vector3 } from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass";
import { BokehPass } from "three/examples/jsm/postprocessing/BokehPass";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass";

/** 单个节点的数据 */
export interface NetworkNode {
  /** 唯一 id，用于边的引用 */
  id: string;
  /** 节点在三维空间中的位置；不传则由组件随机生成 */
  position?: Vector3 | [number, number, number];
  /**
   * 节点视觉大小。不传时组件按度数自动映射。
   * 传了则直接使用该值（单位：球体缩放倍率，建议 0.2 ~ 1.5）
   */
  size?: number;
  /** 可选：节点颜色（十六进制数字，如 0x0099aa）。不传走默认配色 */
  color?: number;
  /** 可选：节点标签，供将来扩展 tooltip / 点击详情使用 */
  label?: string;
  /** 可选：任意业务附加数据，组件不消费，原样保留给回调使用 */
  meta?: Record<string, unknown>;
}

/** 一条连接边，用节点 id 引用两端 */
export interface NetworkEdge {
  /** 起点节点 id */
  source: string;
  /** 终点节点 id */
  target: string;
  /** 可选：边的权重，当前版本不用于视觉编码，保留扩展 */
  weight?: number;
}

/** 组件完整数据输入 */
export interface NetworkGraphData {
  nodes: NetworkNode[];
  edges: NetworkEdge[];
}

/** 组件 props */
export interface ConsciousnessNetworkProps {
  /** 图数据：节点 + 边。必传 */
  data: NetworkGraphData;
  /**
   * 是否由组件为缺失 position 的节点随机生成球面分布位置。
   * 默认 true。若所有节点都自带 position，此项无效。
   */
  autoLayout?: boolean;
  /** 是否自动旋转，默认 true */
  autoRotate?: boolean;
  /** 辉光强度，默认 0.9 */
  bloomStrength?: number;
  /** 点击节点回调 */
  onNodeClick?: (node: NetworkNode) => void;
  /** 容器类名 */
  className?: string;
  /** 容器内联样式 */
  style?: React.CSSProperties;
  selectedNodeId?: string; // 新增：外部控制的选中节点 ID
}

export default function ConsciousnessNetwork({
  data,
  autoRotate = true,
  bloomStrength = 0.9,
  onNodeClick,
  selectedNodeId,
  className = "",
  style = {},
}: ConsciousnessNetworkProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const threeRef = useRef<any>(null);
  const onNodeClickRef = useRef(onNodeClick);

  // 新增：实时跟踪 selectedNodeId 的 ref
  const selectedNodeIdRef = useRef(selectedNodeId);

  useEffect(() => {
    onNodeClickRef.current = onNodeClick;
  }, [onNodeClick]);

  // 新增：当外部 props 变化时，同步更新 ref
  useEffect(() => {
    selectedNodeIdRef.current = selectedNodeId;
  }, [selectedNodeId]);

  useEffect(() => {
    onNodeClickRef.current = onNodeClick;
  }, [onNodeClick]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // ---------- 数据预处理 ----------
    const idToIndex = new Map<string, number>();
    data.nodes.forEach((n, i) => idToIndex.set(n.id, i));

    const positions: THREE.Vector3[] = data.nodes.map((n) => {
      if (n.position) {
        return Array.isArray(n.position)
          ? new THREE.Vector3(...n.position)
          : n.position.clone();
      }
      const phi = Math.acos(2 * Math.random() - 1);
      const theta = Math.random() * Math.PI * 2;
      const radius = 14 + Math.random() * 10;
      return new THREE.Vector3(
        radius * Math.sin(phi) * Math.cos(theta),
        radius * Math.sin(phi) * Math.sin(theta),
        radius * Math.cos(phi),
      );
    });

    const edgePairs = data.edges
      .map((e) => {
        const a = idToIndex.get(e.source);
        const b = idToIndex.get(e.target);
        return a !== undefined && b !== undefined ? { a, b } : null;
      })
      .filter((e): e is { a: number; b: number } => e !== null);

    const degree = new Array(data.nodes.length).fill(0);
    edgePairs.forEach((e) => {
      degree[e.a]++;
      degree[e.b]++;
    });

    const degreesWithEdge = degree.filter((d) => d > 0);
    const minDegree = degreesWithEdge.length ? Math.min(...degreesWithEdge) : 0;
    const maxDegree = degreesWithEdge.length ? Math.max(...degreesWithEdge) : 1;
    const logMin = Math.log(minDegree + 1);
    const logMax = Math.log(maxDegree + 1);

    const nodeSizes = data.nodes.map((n, i) => {
      if (n.size !== undefined) return n.size;
      const t =
        (Math.log(degree[i] + 1) - logMin) / Math.max(logMax - logMin, 1e-6);
      return 0.25 + t * 0.65;
    });

    // ---------- 1. 基础场景 ----------
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050510);
    scene.fog = new THREE.FogExp2(0x050510, 0.008);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    camera.position.set(30, 15, 30);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    // 移除 Reinhard 色调映射，改为 NoToneMapping，让对比度更强，线条更实
    renderer.toneMapping = THREE.ReinhardToneMapping;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 0.8;
    controls.enableZoom = true;

    // ---------- 3. 发光节点 ----------
    const nodeGeometry = new THREE.SphereGeometry(0.7, 16, 16);
    const nodeMaterial = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 1.0,
      // 关键：开启加法混合，让节点的亮色能在暗处叠加，配合 Bloom 产生光晕
      blending: THREE.AdditiveBlending,
      depthWrite: false, // 防止发光节点互相遮挡出现黑边
    });

    const nodeMeshes: THREE.Mesh[] = [];
    data.nodes.forEach((n, i) => {
      const mesh = new THREE.Mesh(nodeGeometry, nodeMaterial.clone());
      mesh.scale.setScalar(nodeSizes[i]);
      const mat = mesh.material as THREE.MeshBasicMaterial;
      if (n.color !== undefined) {
        (mesh.material as THREE.MeshBasicMaterial).color.setHex(n.color);
      } else if (i % 5 === 0) {
        (mesh.material as THREE.MeshBasicMaterial).color.setHex(0x6622aa);
      } else {
        // 改动：根据节点大小决定颜色亮度
        // 如果节点很小（< 0.7），赋予极亮的青色 0x00ffff 强制发光
        // 正常大小使用亮青色 0x00ccff
        if (nodeSizes[i] < 0.7) {
          mat.color.setHex(0x00ffff);
        } else {
          mat.color.setHex(0x00ccff);
        }
      }
      mesh.position.copy(positions[i]);
      mesh.userData.nodeId = n.id;
      scene.add(mesh);
      nodeMeshes.push(mesh);
    });

    // ---------- 4. 动态连接线 ----------
    const SEGMENTS_PER_EDGE = 20;
    const linePositions: number[] = [];
    const lineColors: number[] = [];
    const lineEdgeData: Array<{
      baseIndex: number;
      count: number;
      phase: number;
      speed: number;
    }> = [];

    edgePairs.forEach((edge) => {
      const start = positions[edge.a];
      const end = positions[edge.b];
      const baseIndex = linePositions.length / 3;
      const p = new THREE.Vector3();

      for (let s = 0; s <= SEGMENTS_PER_EDGE; s++) {
        const t = s / SEGMENTS_PER_EDGE;
        p.lerpVectors(start, end, t);
        linePositions.push(p.x, p.y, p.z);
        lineColors.push(0.0, 0.05, 0.12);
      }

      lineEdgeData.push({
        baseIndex,
        count: SEGMENTS_PER_EDGE + 1,
        phase: Math.random() * Math.PI * 2,
        speed: 0.6 + Math.random() * 1.2,
      });
    });

    const lineGeometry = new THREE.BufferGeometry();
    lineGeometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(linePositions, 3),
    );
    lineGeometry.setAttribute(
      "color",
      new THREE.Float32BufferAttribute(lineColors, 3),
    );

    const lineMaterial = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.25, // 提高线条不透明度
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const dynamicLines = new THREE.LineSegments(lineGeometry, lineMaterial);
    scene.add(dynamicLines);

    // ---------- 5. 流动粒子 ----------
    const particleCount = edgePairs.length;
    const particleGeometry = new THREE.BufferGeometry();
    const particlePositions = new Float32Array(particleCount * 3);

    const particleData = edgePairs.map((edge) => ({
      start: positions[edge.a],
      end: positions[edge.b],
      progress: Math.random(),
      speed: 0.008 + Math.random() * 0.012,
    }));

    particleData.forEach((d, i) => {
      const pos = new THREE.Vector3().lerpVectors(d.start, d.end, d.progress);
      particlePositions[i * 3] = pos.x;
      particlePositions[i * 3 + 1] = pos.y;
      particlePositions[i * 3 + 2] = pos.z;
    });

    particleGeometry.setAttribute(
      "position",
      new THREE.BufferAttribute(particlePositions, 3),
    );

    const particleMaterial = new THREE.PointsMaterial({
      color: 0x88ddff,
      size: 0.45,
      transparent: true,
      opacity: 0.7,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });

    const particles = new THREE.Points(particleGeometry, particleMaterial);
    scene.add(particles);

    // ---------- 6. 后期处理（关键修复：去掉景深，修改辉光参数）----------
    const composer = new EffectComposer(renderer);
    composer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    composer.setSize(width, height);

    composer.addPass(new RenderPass(scene, camera));

    // 调整辉光：降低扩散半径，提高阈值，让细线保持锐利
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      bloomStrength,
      0.35, // radius（从 0.35 降到 0.2，减少光晕扩散）
      0.3, // threshold（从 0.3 升到 0.6，只有最亮的节点才产生辉光，细线不再模糊）
    );
    composer.addPass(bloomPass);

    // 注释掉或删除 BokehPass，景深是导致整体模糊和线条发虚的最大元凶
    // const bokehPass = new BokehPass(scene, camera, {
    //   focus: 25.0,
    //   aperture: 0.00015,
    //   maxblur: 0.01,
    // });
    // composer.addPass(bokehPass);

    composer.addPass(new OutputPass());

    // ---------- 点击检测 ----------
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const handleClick = (event: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const intersects = raycaster.intersectObjects(nodeMeshes, false);
      if (intersects.length > 0) {
        const nodeId = intersects[0].object.userData.nodeId as string;
        const node = data.nodes.find((n) => n.id === nodeId);
        if (node) onNodeClickRef.current?.(node);
      }
    };
    renderer.domElement.addEventListener("click", handleClick);

    // ---------- 7. 动画循环 ----------
    const clock = new THREE.Clock();
    let animationId: number | null = null;
    const tmpVec = new THREE.Vector3();

    function animate() {
      const elapsedTime = clock.getElapsedTime();

      nodeMeshes.forEach((mesh, i) => {
        const baseScale = nodeSizes[i];
        // 关键：从 ref 中获取最新的选中 ID
        const isSelected = mesh.userData.nodeId === selectedNodeIdRef.current;

        // 选中时，放大倍数和呼吸感更强
        const speed = isSelected ? 8 : 2;
        const breathAmplitude = isSelected ? 0.15 : 0.06;
        const scaleMultiplier = isSelected ? 1.5 : 1.0;

        const breath = 1 + Math.sin(elapsedTime * speed + i) * breathAmplitude;
        mesh.scale.setScalar(baseScale * breath * scaleMultiplier);

        // 颜色更新
        const mat = mesh.material as THREE.MeshBasicMaterial;
        if (isSelected) {
          // 选中时变成亮绿色
          mat.color.setHex(0x00ff66);
        } else {
          // 恢复原本的颜色
          const n = data.nodes[i];
          if (n.color !== undefined) {
            mat.color.setHex(n.color);
          } else if (i % 5 === 0) {
            mat.color.setHex(0x6622aa);
          } else {
            if (nodeSizes[i] < 0.7) mat.color.setHex(0x00ffff);
            else mat.color.setHex(0x00ccff);
          }
        }
      });

      const colorAttr = dynamicLines.geometry.attributes
        .color as THREE.BufferAttribute;
      const colorArray = colorAttr.array as Float32Array;

      lineEdgeData.forEach((d) => {
        const pulsePos = (elapsedTime * d.speed + d.phase) % 1;
        for (let s = 0; s < d.count; s++) {
          const segT = s / (d.count - 1);
          let dist = Math.abs(segT - pulsePos);
          dist = Math.min(dist, 1 - dist);
          const intensity = Math.max(0, 1 - dist * 8);
          const idx = (d.baseIndex + s) * 3;

          // 改动：整体压低脉冲颜色的亮度
          colorArray[idx] = intensity * 0.05; // 原来是 0.2
          colorArray[idx + 1] = 0.03 + intensity * 0.4; // 原来是 0.05 + intensity * 0.75
          colorArray[idx + 2] = 0.1 + intensity * 0.35; // 原来是 0.12 + intensity * 0.65
        }
      });
      colorAttr.needsUpdate = true;

      const positionsArr = particles.geometry.attributes
        .position as THREE.BufferAttribute;
      const positionsArray = positionsArr.array as Float32Array;
      particleData.forEach((d, i) => {
        d.progress += d.speed;
        if (d.progress > 1) d.progress = 0;
        tmpVec.lerpVectors(d.start, d.end, d.progress);
        positionsArray[i * 3] = tmpVec.x;
        positionsArray[i * 3 + 1] = tmpVec.y;
        positionsArray[i * 3 + 2] = tmpVec.z;
      });
      positionsArr.needsUpdate = true;

      particleMaterial.size = 0.35 + Math.sin(elapsedTime * 5) * 0.1;

      controls.update();
      composer.render();
      animationId = requestAnimationFrame(animate);
    }

    animate();

    // ---------- 8. 尺寸自适应 ----------
    const handleResize = () => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w === 0 || h === 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(w, h);
      composer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      composer.setSize(w, h);
      bloomPass.setSize(w, h);
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    threeRef.current = { controls };

    // ---------- 9. 清理 ----------
    return () => {
      if (animationId !== null) cancelAnimationFrame(animationId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener("click", handleClick);

      nodeGeometry.dispose();
      nodeMaterial.dispose();
      nodeMeshes.forEach((m) => (m.material as THREE.Material).dispose());
      lineGeometry.dispose();
      lineMaterial.dispose();
      particleGeometry.dispose();
      particleMaterial.dispose();
      bloomPass.dispose?.();
      composer.dispose?.();

      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      threeRef.current = null;
    };
  }, [data, bloomStrength]);

  useEffect(() => {
    if (threeRef.current) {
      threeRef.current.controls.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  return (
    <div
      ref={containerRef}
      className={className}
      style={{
        width: "100%",
        height: "100%",
        minHeight: 400,
        position: "relative",
        overflow: "hidden",
        background: "#050510",
        ...style,
      }}
    />
  );
}
