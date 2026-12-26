"use client";

import { useEffect, useRef, useState, type PointerEvent, type RefObject } from "react";
import { busyAnswer, findAnswer, lineOf } from "@/lib/buddy";
import { PROVIDERS, type Provider } from "@/lib/models";
import type { Workspace } from "@/lib/workspace";

/** 화면에 그리는 크기입니다. globals.css의 .buddy와 같아야 합니다. */
const SIZE = 128;
/** 그림 한 칸에서 발끝과 머리끝이 놓인 높이입니다. */
const FEET = SIZE * 0.97;
const GRIP = SIZE * 0.05;
const HOLD_MS = 3000;
/** 누르는 동안 이만큼 넘게 움직이면 잡기를 그만둡니다. */
const SLIP = 14;
/** 두 말풍선이 겹치지 않게 떨어지는 거리입니다. */
const GAP = 150;
const SHOW_MS = 6000;

const CLIPS = ["walk", "hang", "land"] as const;
/** walk 그림의 0~2번 칸은 서 있는 모습, 4~11번 칸은 걷는 모습입니다. */
const STAND = [0, 1, 2, 1];
const WALK = [4, 5, 6, 7, 8, 9, 10, 11];

type Spot = { x: number; goal: number };
type Spots = RefObject<Partial<Record<Provider, Spot>>>;

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

/** 앱 창 안에서 돌아다니는 두 캐릭터입니다. */
export function Buddies({ ws }: { ws: Workspace }) {
  const spots: Spots = useRef({});
  return (
    <div className="buddies" aria-hidden>
      {PROVIDERS.filter((p) => ws.buddies[p]).map((p) => (
        <Buddy key={p} provider={p} line={<Line ws={ws} provider={p} />} spots={spots} />
      ))}
    </div>
  );
}

/** 답하는 동안의 상태와, 끝난 뒤 잠깐 결과를 보여 줍니다. */
function Line({ ws, provider }: { ws: Workspace; provider: Provider }) {
  const busy = busyAnswer(ws, provider);
  const key = busy?.key;
  const [ended, setEnded] = useState<string>();
  useEffect(() => {
    if (!key) return;
    // 이 답이 끝나면 정리 함수가 불려 결과를 보여 줍니다.
    return () => setEnded(key);
  }, [key]);
  useEffect(() => {
    if (!ended) return;
    const timer = setTimeout(() => setEnded(undefined), SHOW_MS);
    return () => clearTimeout(timer);
  }, [ended]);
  const answer = busy?.answer ?? (ended ? findAnswer(ws, provider, ended) : undefined);
  return answer ? <span>{lineOf(answer)}</span> : null;
}

function Buddy({
  provider,
  line,
  spots,
}: {
  provider: Provider;
  line: React.ReactNode;
  spots: Spots;
}) {
  const body = useRef<HTMLDivElement>(null);
  const art = useRef<HTMLDivElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const ring = useRef<SVGSVGElement>(null);
  const press = useRef<{ x: number; y: number; at: number; startX: number; startY: number }>(null);

  useEffect(() => {
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    const all = spots.current;
    let mode: "stand" | "walk" | "hang" | "fall" | "land" = "stand";
    let since = performance.now();
    let rest = 1000 + Math.random() * 3000;
    let before = since;
    let x = NaN;
    let y = 0;
    let speed = 0;
    let tilt = 0;
    let left = false;
    let request = 0;

    const change = (next: typeof mode, now: number) => {
      mode = next;
      since = now;
    };

    const frame = (now: number) => {
      request = requestAnimationFrame(frame);
      const dt = Math.min((now - before) / 1000, 0.05);
      before = now;
      // 입력창 위를 바닥으로 삼아 버튼과 글자 입력을 가리지 않습니다.
      const floor = document.querySelector(".composer")?.getBoundingClientRect();
      if (!floor || !body.current || !art.current) return;
      const min = floor.left + SIZE / 2;
      const max = floor.right - SIZE / 2;
      if (Number.isNaN(x)) {
        x = min + (max - min) * (provider === "chatgpt" ? 0.2 : 0.8);
        y = floor.top;
        all[provider] = { x, goal: x };
      }
      const me = all[provider]!;
      const held = press.current;
      const filled = held ? Math.min((now - held.at) / HOLD_MS, 1) : 0;
      if (held && filled === 1 && mode !== "hang") change("hang", now);
      if (!held && mode === "hang") {
        speed = 0;
        change("fall", now);
      }

      let clip: (typeof CLIPS)[number] = "walk";
      let cell = still.matches ? 0 : STAND[Math.floor(now / 260) % STAND.length];
      if (mode === "hang" && held) {
        const pull = Math.min(dt * 14, 1);
        const goX = clamp(held.x, SIZE / 2, innerWidth - SIZE / 2);
        const goY = clamp(held.y - GRIP + FEET, SIZE, innerHeight);
        const moved = (goX - x) * pull;
        x += moved;
        y += (goY - y) * pull;
        const lean = dt && !still.matches ? clamp((moved / dt) * 0.04, -28, 28) : 0;
        tilt += (lean - tilt) * Math.min(dt * 8, 1);
        clip = "hang";
        cell = Math.floor((now - since) / 90) % 16;
      } else if (mode === "fall") {
        clip = "hang";
        cell = 0;
        tilt *= 0.85;
        x += (clamp(x, min, max) - x) * Math.min(dt * 12, 1);
        if (y > floor.top + 1) {
          // 바닥보다 아래에서 놓으면 위로 올라옵니다.
          y = Math.max(floor.top, y - 900 * dt);
        } else {
          speed += 2800 * dt;
          y = Math.min(floor.top, y + speed * dt);
        }
        if (y === floor.top && Math.abs(clamp(x, min, max) - x) < 2) change("land", now);
      } else {
        y = floor.top;
        tilt = 0;
        x = clamp(x, min, max);
        if (mode === "land") {
          clip = "land";
          cell = Math.min(Math.floor((now - since) / 60), 15);
          if (now - since > 16 * 60) change("stand", now);
        } else if (held) {
          // 잡는 동안에는 멈춰 섭니다.
          if (mode === "walk") change("stand", now);
        } else if (mode === "stand" && !still.matches && now - since > rest) {
          // 다른 캐릭터를 지나치지 않는 쪽에서만 갈 곳을 고릅니다.
          const other = Object.entries(all).find(([p]) => p !== provider)?.[1];
          let from = min;
          let to = max;
          if (other && x <= other.x) to = Math.min(other.x, other.goal) - GAP;
          else if (other) from = Math.max(other.x, other.goal) + GAP;
          me.goal = clamp(from + Math.random() * Math.max(to - from, 0), min, max);
          rest = 1500 + Math.random() * 5000;
          change("walk", now);
        }
        if (mode === "walk") {
          const goal = clamp(me.goal, min, max);
          const step = 46 * dt;
          if (Math.abs(goal - x) <= step) {
            x = goal;
            change("stand", now);
          } else {
            left = goal < x;
            x += left ? -step : step;
            cell = WALK[Math.floor((now - since) / 110) % WALK.length];
          }
        }
      }
      me.x = x;
      if (mode !== "walk") me.goal = x;

      body.current.style.transform = `translate(${x - SIZE / 2}px, ${y - FEET}px)`;
      body.current.dataset.mode = mode;
      art.current.style.transform =
        `rotate(${tilt}deg)` + (mode === "walk" && left ? " scaleX(-1)" : "");
      CLIPS.forEach((name, i) => {
        const layer = art.current!.children[i] as HTMLElement;
        layer.style.visibility = name === clip ? "visible" : "hidden";
        if (name === clip) layer.style.backgroundPositionX = `${-cell * SIZE}px`;
      });
      if (bubble.current) {
        const half = bubble.current.offsetWidth / 2 + 8;
        const shift = clamp(x, half, Math.max(half, innerWidth - half)) - x;
        bubble.current.style.transform = `translateX(calc(-50% + ${shift}px))`;
      }
      if (ring.current) {
        ring.current.style.visibility = held && mode !== "hang" ? "visible" : "hidden";
        if (held) {
          ring.current.style.transform = `translate(${held.x - x + SIZE / 2 - 28}px, ${held.y - y + FEET - 28}px)`;
          ring.current.style.setProperty("--left", String(1 - filled));
        }
      }
    };
    request = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(request);
      delete all[provider];
    };
  }, [provider, spots]);

  const drop = () => {
    press.current = null;
  };

  return (
    <div ref={body} className="buddy" data-buddy={provider}>
      <div ref={bubble} className="bubble">
        {line}
      </div>
      <div ref={art} className="buddy-art">
        {CLIPS.map((clip) => (
          <i key={clip} style={{ backgroundImage: `url(/buddies/${provider}-${clip}.webp)` }} />
        ))}
      </div>
      <div
        className="buddy-grip"
        onPointerDown={(e: PointerEvent) => {
          if (e.button !== 0) return;
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          const { clientX: x, clientY: y } = e;
          press.current = { x, y, startX: x, startY: y, at: performance.now() };
        }}
        onPointerMove={(e) => {
          const held = press.current;
          if (!held) return;
          held.x = e.clientX;
          held.y = e.clientY;
          const waiting = performance.now() - held.at < HOLD_MS;
          if (waiting && Math.hypot(held.x - held.startX, held.y - held.startY) > SLIP) drop();
        }}
        onPointerUp={drop}
        onPointerCancel={drop}
        onLostPointerCapture={drop}
        onContextMenu={(e) => e.preventDefault()}
        onWheel={(e) => document.querySelector(".turns")?.scrollBy(0, e.deltaY)}
      />
      <svg ref={ring} className="buddy-ring" viewBox="0 0 56 56">
        <circle cx="28" cy="28" r="24" />
        <circle cx="28" cy="28" r="24" pathLength="1" />
      </svg>
    </div>
  );
}
