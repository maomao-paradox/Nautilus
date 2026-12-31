import { useEffect, useRef, useState } from "react";
import "./CharacterSphere.scss";

export const DEFAULT_CHARACTERS = Array.from(
  "???????????????我蒌火的山首页嫖是肺化?化?符?是原子序?是它是肺灰白色?金?有光?冱硬?於碳族化?性冱陪同族的遽陪矽相共有五肺同位素??????????????才菜参餐层茶差长常场唱超车成城程吃店定订丢东冬懂动都读独度短对多饿儿而发法反饭方房放飞非费分份风封夫服附父复该改干感刚高告哥歌格个给号喝和河贺黑很红后候湖护花化画话坏欢还换黄回会婚活火或机鸡级极急际济继寄加家假价力历丽联凉两亮谅辆了林零六楼路录旅妈马码吗买卖满慢忙猫毛贸么没每美妹米面民明末母目拿哪那奶男南难脑呢能你年念鸟您牛农努女暖欧怕乓旁胖跑朋片漂票乒平期其奇骑起气汽千前签轻清情请秋球区取去趣全然让首售书术树双谁水睡说司思死四送诉算虽岁孙所他她它台太谈汤堂套特踢提题体天填条铁听厅庭通同头图外玩完晚万王网往忘望卫为位文我卧五午务物西吸希息习牙亚烟言羊阳样药要也业夜一衣医已以易意因音印银应英影硬用邮油游友有又右鱼愉雨语元员园原远院愿月在早怎张找照者这真正证知只之直止纸至治中钟种重周洲主住助祝注专准",
);

export interface CharacterSphereProps {
  color?: string;
  characters?: string[];
}

interface Particle {
  x: number;
  y: number;
  z: number;
  velX: number;
  velY: number;
  velZ: number;
  age: number;
  dead: boolean;
  character: string;
  attack: number;
  hold: number;
  decay: number;
  initValue: number;
  holdValue: number;
  lastValue: number;
  stuckTime: number;
  alpha: number;
  accelX: number;
  accelY: number;
  accelZ: number;
  projX: number;
  projY: number;
}

const CANVAS_WIDTH = 900;
const CANVAS_HEIGHT = 520;
const FOCAL_LENGTH = 320;
const SPHERE_CENTER_Z = -283;
const PARTICLE_ALPHA = 1;
const ZERO_ALPHA_DEPTH = -750;
const RANDOM_ACCELERATION = 0.1;
const GRAVITY = 0;
const ROTATION_SPEED = (2 * Math.PI) / 1200;

const CharacterSphere = ({
  color = "#46ff8c",
  characters = DEFAULT_CHARACTERS,
}: CharacterSphereProps) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const propsRef = useRef({ color, characters });
  const sphereRadiusRef = useRef(280);
  const perspectiveScaleRef = useRef(1);
  const redrawStillSphereRef = useRef<(() => void) | null>(null);
  const [sphereRadius, setSphereRadius] = useState(280);
  const [perspectiveScale, setPerspectiveScale] = useState(1);

  propsRef.current = { color, characters };
  sphereRadiusRef.current = sphereRadius;
  perspectiveScaleRef.current = perspectiveScale;

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    let frameId = 0;
    let turnAngle = 0;
    let previousTime = 0;
    let displayWidth = CANVAS_WIDTH;
    let displayHeight = CANVAS_HEIGHT;
    let pixelRatio = 1;
    let activeParticles: Particle[] = [];
    const recycleBin: Particle[] = [];
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );

    const resizeCanvas = () => {
      pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(CANVAS_WIDTH * pixelRatio);
      canvas.height = Math.round(CANVAS_HEIGHT * pixelRatio);
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      displayWidth = CANVAS_WIDTH;
      displayHeight = CANVAS_HEIGHT;
    };

    const makeParticle = (
      x: number,
      y: number,
      z: number,
      velX: number,
      velY: number,
      velZ: number,
    ): Particle => {
      const particle = recycleBin.pop() ?? {
        x: 0,
        y: 0,
        z: 0,
        velX: 0,
        velY: 0,
        velZ: 0,
        age: 0,
        dead: false,
        character: "",
        attack: 50,
        hold: 50,
        decay: 100,
        initValue: 0,
        holdValue: PARTICLE_ALPHA,
        lastValue: 0,
        stuckTime: 90,
        alpha: 0,
        accelX: 0,
        accelY: GRAVITY,
        accelZ: 0,
        projX: 0,
        projY: 0,
      };
      Object.assign(particle, {
        x,
        y,
        z,
        velX,
        velY,
        velZ,
        age: 0,
        dead: false,
        character: "",
        attack: 50,
        hold: 50,
        decay: 100,
        initValue: 0,
        holdValue: PARTICLE_ALPHA,
        lastValue: 0,
        stuckTime: 90 + Math.random() * 20,
        alpha: 0,
        accelX: 0,
        accelY: GRAVITY,
        accelZ: 0,
        projX: 0,
        projY: 0,
      });

      const currentCharacters = propsRef.current.characters;
      particle.character = currentCharacters.length
        ? currentCharacters[Math.floor(Math.random() * currentCharacters.length)]
        : "";
      return particle;
    };

    const renderFrame = (time: number) => {
      const delta = previousTime
        ? Math.min(time - previousTime, 50)
        : 1000 / 60;
      previousTime = time;
      const { color: currentColor, characters: currentCharacters } =
        propsRef.current;
      const currentSphereRadius = sphereRadiusRef.current;

      if (currentCharacters.length > 0) {
        for (let index = 0; index < 4; index += 1) {
          const theta = Math.random() * 2 * Math.PI;
          const phi = Math.acos(Math.random() * 2 - 1);
          const x = currentSphereRadius * Math.sin(phi) * Math.cos(theta);
          const y = currentSphereRadius * Math.sin(phi) * Math.sin(theta);
          const z = currentSphereRadius * Math.cos(phi);

          activeParticles.push(
            makeParticle(
              x,
              y,
              SPHERE_CENTER_Z + z,
              0.002 * x,
              0.002 * y,
              0.002 * z,
            ),
          );
        }
      }

      turnAngle = (turnAngle + ROTATION_SPEED * (delta / (1000 / 60))) %
        (2 * Math.PI);
      const sinAngle = Math.sin(turnAngle);
      const cosAngle = Math.cos(turnAngle);
      const radiusScale = perspectiveScaleRef.current;
      const zMax = FOCAL_LENGTH - 2;
      context.fillStyle = "#000000";
      context.fillRect(0, 0, displayWidth, displayHeight);
      if (currentCharacters.length === 0) {
        activeParticles = [];
        context.globalAlpha = 1;
        if (!reducedMotion.matches) {
          frameId = window.requestAnimationFrame(renderFrame);
        }
        return;
      }
      context.font = '10px "PingFang SC", "Microsoft YaHei", sans-serif';
      context.textAlign = "center";
      context.textBaseline = "middle";

      const remainingParticles: Particle[] = [];
      for (const particle of activeParticles) {
        particle.age += delta / (1000 / 60);
        if (particle.age > particle.stuckTime) {
          particle.velX += particle.accelX + RANDOM_ACCELERATION * (Math.random() * 2 - 1);
          particle.velY += particle.accelY + RANDOM_ACCELERATION * (Math.random() * 2 - 1);
          particle.velZ += particle.accelZ + RANDOM_ACCELERATION * (Math.random() * 2 - 1);
          particle.x += particle.velX;
          particle.y += particle.velY;
          particle.z += particle.velZ;
        }

        const rotX =
          cosAngle * particle.x +
          sinAngle * (particle.z - SPHERE_CENTER_Z);
        const rotZ =
          -sinAngle * particle.x +
          cosAngle * (particle.z - SPHERE_CENTER_Z) +
          SPHERE_CENTER_Z;
        const projection =
          (radiusScale * FOCAL_LENGTH) / (FOCAL_LENGTH - rotZ);
        particle.projX = rotX * projection + displayWidth / 2;
        particle.projY = particle.y * projection + displayHeight / 2;

        if (particle.age < particle.attack + particle.hold + particle.decay) {
          if (particle.age < particle.attack) {
            particle.alpha =
              ((particle.holdValue - particle.initValue) / particle.attack) *
                particle.age +
              particle.initValue;
          } else if (particle.age < particle.attack + particle.hold) {
            particle.alpha = particle.holdValue;
          } else {
            particle.alpha =
              ((particle.lastValue - particle.holdValue) / particle.decay) *
                (particle.age - particle.attack - particle.hold) +
              particle.holdValue;
          }
        } else {
          particle.dead = true;
        }

        const outside =
          particle.projX > displayWidth ||
          particle.projX < 0 ||
          particle.projY < 0 ||
          particle.projY > displayHeight ||
          rotZ > zMax;

        if (outside || particle.dead) {
          recycleBin.push(particle);
          continue;
        }

        const depthAlphaFactor = Math.max(
          0,
          Math.min(1, 1 - rotZ / ZERO_ALPHA_DEPTH),
        );
        context.globalAlpha = depthAlphaFactor * particle.alpha;
        context.fillStyle = currentColor;
        context.fillText(particle.character, particle.projX, particle.projY);
        remainingParticles.push(particle);
      }

      activeParticles = remainingParticles;
      context.globalAlpha = 1;

      if (!reducedMotion.matches) {
        frameId = window.requestAnimationFrame(renderFrame);
      }
    };

    resizeCanvas();

    const seedStillSphere = () => {
      const currentSphereRadius = sphereRadiusRef.current;
      activeParticles = Array.from({ length: 720 }, () => {
        const theta = Math.random() * 2 * Math.PI;
        const phi = Math.acos(Math.random() * 2 - 1);
        const x = currentSphereRadius * Math.sin(phi) * Math.cos(theta);
        const y = currentSphereRadius * Math.sin(phi) * Math.sin(theta);
        const z = currentSphereRadius * Math.cos(phi);
        const particle = makeParticle(
          x,
          y,
          SPHERE_CENTER_Z + z,
          0,
          0,
          0,
        );
        particle.age = 50;
        particle.stuckTime = 1000;
        return particle;
      });
    };

    const handleMotionChange = () => {
      window.cancelAnimationFrame(frameId);
      previousTime = 0;
      if (reducedMotion.matches) {
        seedStillSphere();
        renderFrame(0);
      } else {
        frameId = window.requestAnimationFrame(renderFrame);
      }
    };

    redrawStillSphereRef.current = () => {
      if (!reducedMotion.matches) return;
      handleMotionChange();
    };

    if (reducedMotion.matches) {
      seedStillSphere();
    }
    frameId = window.requestAnimationFrame(renderFrame);
    reducedMotion.addEventListener("change", handleMotionChange);

    return () => {
      window.cancelAnimationFrame(frameId);
      reducedMotion.removeEventListener("change", handleMotionChange);
      redrawStillSphereRef.current = null;
      activeParticles = [];
      recycleBin.length = 0;
    };
  }, []);

  useEffect(() => {
    redrawStillSphereRef.current?.();
  }, [color, characters]);

  return (
    <div className="character-sphere-widget">
      <canvas
        ref={canvasRef}
        className="character-sphere"
        width={CANVAS_WIDTH}
        height={CANVAS_HEIGHT}
        role="img"
        aria-label="旋转字符粒子球"
      />
      <div className="character-sphere-controls">
        <label>
          <span>球体半径</span>
          <input
            type="range"
            min="20"
            max="500"
            step="1"
            value={sphereRadius}
            onChange={(event) => setSphereRadius(Number(event.target.value))}
          />
          <output>{sphereRadius}</output>
        </label>
        <label>
          <span>透视缩放</span>
          <input
            type="range"
            min="1"
            max="2"
            step="0.01"
            value={perspectiveScale}
            onChange={(event) =>
              setPerspectiveScale(Number(event.target.value))
            }
          />
          <output>{perspectiveScale.toFixed(2)}</output>
        </label>
      </div>
    </div>
  );
};

export default CharacterSphere;
