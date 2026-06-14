import { useEffect, useRef, useState } from "react";
import Bolt from "./Bolt";

/**
 * OVERSEER intro: an 8-bit tree grows from the soil, an Ionity star sails up
 * and over the canopy in an arc, then the IONITY logo reveals in branded blue.
 * Mirrors the PowerShell intro (overseer.ps1) in the browser.
 */

const GROW_END = 1700;
const STAR_START = 1700;
const STAR_END = 3050;
const LOGO_START = 2850;
const LOGO_FULL = 3700;
const TOTAL = 4500;

// 8-bit canopy bitmap ('#' = leaf). Trunk is drawn separately.
const CANOPY = [
  "   #####   ",
  "  #######  ",
  " ######### ",
  "###########",
  "###########",
  " ######### ",
  "  #######  ",
  "   #####   ",
];
const CELL = 15;

const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

export default function Intro({ onDone }: { onDone: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const logoRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number>(0);
  const startRef = useRef<number>(0);
  const doneRef = useRef(false);
  const trailRef = useRef<{ x: number; y: number }[]>([]);
  const [muted, setMuted] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("overseer.settings") || "{}").sound === false;
    } catch {
      return false;
    }
  });

  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    cancelAnimationFrame(rafRef.current);
    onDone();
  };

  // best-effort 8-bit audio timeline (WebAudio) ------------------------------
  const playAudio = () => {
    if (muted) return;
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const ac = new Ctx();
      const blip = (at: number, freq: number, dur: number, type: OscillatorType = "square", gain = 0.06) => {
        const o = ac.createOscillator();
        const g = ac.createGain();
        o.type = type;
        o.frequency.value = freq;
        g.gain.value = gain;
        o.connect(g).connect(ac.destination);
        o.start(ac.currentTime + at);
        o.stop(ac.currentTime + at + dur);
      };
      // growth notes
      [262, 330, 392, 523, 659, 784].forEach((f, i) => blip(i * 0.22, f, 0.11));
      // star sweep up then down
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = "triangle";
      const s0 = ac.currentTime + STAR_START / 1000;
      o.frequency.setValueAtTime(700, s0);
      o.frequency.linearRampToValueAtTime(1500, s0 + 0.65);
      o.frequency.linearRampToValueAtTime(700, s0 + 1.3);
      g.gain.value = 0.05;
      o.connect(g).connect(ac.destination);
      o.start(s0);
      o.stop(s0 + 1.35);
      // logo chord
      [523, 659, 784, 1047].forEach((f, i) =>
        blip(LOGO_START / 1000 + i * 0.05, f, 0.5, "sawtooth", 0.04)
      );
    } catch {
      /* audio is optional */
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d")!;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    playAudio();
    startRef.current = performance.now();

    const draw = (now: number) => {
      const t = now - startRef.current;
      const W = canvas.clientWidth;
      const H = canvas.clientHeight;
      const groundY = H - 70;
      const cx = W / 2;

      // background ------------------------------------------------------------
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, "#04070d");
      sky.addColorStop(1, "#071420");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);

      // faint twinkles
      ctx.fillStyle = "rgba(0,210,255,0.18)";
      for (let i = 0; i < 40; i++) {
        const sx = (i * 97.13) % W;
        const sy = (i * 53.7) % (groundY - 40);
        const tw = (Math.sin(t / 500 + i) + 1) / 2;
        ctx.globalAlpha = 0.1 + tw * 0.25;
        ctx.fillRect(sx, sy, 2, 2);
      }
      ctx.globalAlpha = 1;

      // soil ------------------------------------------------------------------
      const soil = ctx.createLinearGradient(0, groundY, 0, H);
      soil.addColorStop(0, "#5a3d1e");
      soil.addColorStop(1, "#2c1d0e");
      ctx.fillStyle = soil;
      ctx.fillRect(0, groundY, W, H - groundY);

      // tree ------------------------------------------------------------------
      const g = easeOut(clamp01(t / GROW_END));
      const sway = t > GROW_END ? Math.sin(t / 700) * 2.5 : 0;
      const canopyW = CANOPY[0].length * CELL;
      const canopyH = CANOPY.length * CELL;
      const trunkH = 60 * g;

      // trunk
      ctx.fillStyle = "#7a4a1d";
      ctx.fillRect(cx - 9 + sway * 0.3, groundY - trunkH, 18, trunkH);

      // canopy (revealed bottom-up, scaled by g)
      const topY = groundY - trunkH - canopyH * g;
      ctx.save();
      ctx.translate(cx + sway, 0);
      for (let r = 0; r < CANOPY.length; r++) {
        const row = CANOPY[r];
        for (let c = 0; c < row.length; c++) {
          if (row[c] !== "#") continue;
          const px = (c - row.length / 2) * CELL;
          const py = topY + r * CELL * g;
          // shade by row for depth
          const shade = 0.55 + (r / CANOPY.length) * 0.35;
          ctx.fillStyle = `rgba(${Math.round(40 * shade)}, ${Math.round(
            180 * shade
          )}, ${Math.round(70 * shade)}, 1)`;
          ctx.fillRect(px, py, CELL * g + 0.5, CELL * g + 0.5);
        }
      }
      ctx.restore();

      // star arc --------------------------------------------------------------
      if (t >= STAR_START && t <= STAR_END) {
        const u = (t - STAR_START) / (STAR_END - STAR_START);
        const x0 = cx - canopyW / 2 - 60;
        const x1 = cx + canopyW / 2 + 60;
        const x = x0 + (x1 - x0) * u;
        const apex = topY - 70;
        const baseY = topY + 30;
        const y = baseY - (baseY - apex) * Math.sin(Math.PI * u);
        trailRef.current.push({ x, y });
        if (trailRef.current.length > 22) trailRef.current.shift();

        trailRef.current.forEach((p, i) => {
          const a = i / trailRef.current.length;
          ctx.globalAlpha = a * 0.6;
          ctx.fillStyle = "#00d2ff";
          ctx.beginPath();
          ctx.arc(p.x, p.y, 1.5 + a * 2, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.globalAlpha = 1;
        drawStar(ctx, x, y, 9, "#ffffff", "#00d2ff");
      } else if (t > STAR_END) {
        trailRef.current = [];
      }

      // logo overlay opacity (DOM) -------------------------------------------
      if (logoRef.current) {
        const lo = clamp01((t - LOGO_START) / (LOGO_FULL - LOGO_START));
        logoRef.current.style.opacity = String(lo);
        logoRef.current.style.transform = `translate(-50%, -50%) scale(${0.92 + lo * 0.08})`;
      }

      if (t >= TOTAL) {
        finish();
        return;
      }
      rafRef.current = requestAnimationFrame(draw);
    };

    rafRef.current = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafRef.current);
      window.removeEventListener("resize", resize);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="intro" onClick={finish} title="click to skip">
      <canvas ref={canvasRef} className="introCanvas" />
      <div ref={logoRef} className="logoReveal" style={{ opacity: 0 }}>
        <img src="/ionity-logo.png" className="logoImg" alt="IONITY" />
        <div className="logoTagline">
          <Bolt size={22} /> OVERSEER · repo guardian
        </div>
        <div className="logoSub">Ionity.today · Antwerp Ecosystems Designs</div>
      </div>

      <button
        className="introSkip"
        onClick={(e) => {
          e.stopPropagation();
          finish();
        }}
      >
        skip ›
      </button>
      <button
        className="introMute"
        onClick={(e) => {
          e.stopPropagation();
          setMuted((m) => !m);
        }}
        title="toggle sound"
      >
        {muted ? "🔇" : "🔊"}
      </button>
    </div>
  );
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  core: string,
  glow: string
) {
  ctx.save();
  ctx.shadowColor = glow;
  ctx.shadowBlur = 18;
  ctx.fillStyle = core;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const ang = (Math.PI / 4) * i - Math.PI / 2;
    const rad = i % 2 === 0 ? r : r / 2.4;
    const px = x + Math.cos(ang) * rad;
    const py = y + Math.sin(ang) * rad;
    i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
