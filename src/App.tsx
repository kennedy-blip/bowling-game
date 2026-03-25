import { useState, useEffect, useRef } from 'react';

// Types and Interfaces
interface Pin {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  active: boolean;
  knocked: boolean;
  color: string;
  angle: number;
  angularVelocity: number;
}

interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  spin: number; // hook amount
  weight: number;
}

interface FrameScore {
  rolls: number[];
  score: number;
  isStrike: boolean;
  isSpare: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  size: number;
}

const LANE_WIDTH = 400;
const LANE_HEIGHT = 700;
const PIN_RADIUS = 12;
const BALL_RADIUS = 18;

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number>(0);

  // Game UI State
  const [currentFrame, setCurrentFrame] = useState(1);
  const [currentRoll, setCurrentRoll] = useState(1);
  const [frames, setFrames] = useState<FrameScore[]>(
    Array.from({ length: 10 }, () => ({ rolls: [], score: 0, isStrike: false, isSpare: false }))
  );
  const [totalScore, setTotalScore] = useState(0);
  const [gameOver, setGameOver] = useState(false);

  // Bowling State
  const [gamePhase, setGamePhase] = useState<'aiming' | 'power' | 'rolling' | 'scoring' | 'idle'>('aiming');
  const [ballPos, setBallPos] = useState(LANE_WIDTH / 2);
  const [power, setPower] = useState(0);
  const [spin, setSpin] = useState(0); // -5 to 5
  const [powerDir, setPowerDir] = useState(1);
  const [pinsState, setPinsState] = useState<Pin[]>([]);
  const [ballState, setBallState] = useState<Ball | null>(null);
  const [particles, setParticles] = useState<Particle[]>([]);

  // Messages
  const [overlayMessage, setOverlayMessage] = useState<string | null>(null);

  // Initialize Pins (triangle at top of lane)
  const initPins = () => {
    const pins: Pin[] = [];
    const startY = 100;
    const spacingX = 35;
    const spacingY = 30;

    // Row 1 (head pin)
    pins.push({ id: 1, x: LANE_WIDTH / 2, y: startY, vx: 0, vy: 0, radius: PIN_RADIUS, active: true, knocked: false, color: '#FFFFFF', angle: 0, angularVelocity: 0 });

    // Row 2
    pins.push({ id: 2, x: LANE_WIDTH / 2 - spacingX / 2, y: startY - spacingY, vx: 0, vy: 0, radius: PIN_RADIUS, active: true, knocked: false, color: '#FFFFFF', angle: 0, angularVelocity: 0 });
    pins.push({ id: 3, x: LANE_WIDTH / 2 + spacingX / 2, y: startY - spacingY, vx: 0, vy: 0, radius: PIN_RADIUS, active: true, knocked: false, color: '#FFFFFF', angle: 0, angularVelocity: 0 });

    // Row 3
    pins.push({ id: 4, x: LANE_WIDTH / 2 - spacingX, y: startY - spacingY * 2, vx: 0, vy: 0, radius: PIN_RADIUS, active: true, knocked: false, color: '#FFFFFF', angle: 0, angularVelocity: 0 });
    pins.push({ id: 5, x: LANE_WIDTH / 2, y: startY - spacingY * 2, vx: 0, vy: 0, radius: PIN_RADIUS, active: true, knocked: false, color: '#FFFFFF', angle: 0, angularVelocity: 0 });
    pins.push({ id: 6, x: LANE_WIDTH / 2 + spacingX, y: startY - spacingY * 2, vx: 0, vy: 0, radius: PIN_RADIUS, active: true, knocked: false, color: '#FFFFFF', angle: 0, angularVelocity: 0 });

    // Row 4
    pins.push({ id: 7, x: LANE_WIDTH / 2 - spacingX * 1.5, y: startY - spacingY * 3, vx: 0, vy: 0, radius: PIN_RADIUS, active: true, knocked: false, color: '#FFFFFF', angle: 0, angularVelocity: 0 });
    pins.push({ id: 8, x: LANE_WIDTH / 2 - spacingX * 0.5, y: startY - spacingY * 3, vx: 0, vy: 0, radius: PIN_RADIUS, active: true, knocked: false, color: '#FFFFFF', angle: 0, angularVelocity: 0 });
    pins.push({ id: 9, x: LANE_WIDTH / 2 + spacingX * 0.5, y: startY - spacingY * 3, vx: 0, vy: 0, radius: PIN_RADIUS, active: true, knocked: false, color: '#FFFFFF', angle: 0, angularVelocity: 0 });
    pins.push({ id: 10, x: LANE_WIDTH / 2 + spacingX * 1.5, y: startY - spacingY * 3, vx: 0, vy: 0, radius: PIN_RADIUS, active: true, knocked: false, color: '#FFFFFF', angle: 0, angularVelocity: 0 });

    return pins;
  };

  useEffect(() => {
    setPinsState(initPins());
  }, []);

  // Power bar animation
  useEffect(() => {
    let timer: number;
    if (gamePhase === 'power') {
      timer = window.setInterval(() => {
        setPower((p) => {
          let nextP = p + powerDir * 3;
          if (nextP > 100) {
            nextP = 100;
            setPowerDir(-1);
          } else if (nextP < 0) {
            nextP = 0;
            setPowerDir(1);
          }
          return nextP;
        });
      }, 20);
    }
    return () => clearInterval(timer);
  }, [gamePhase, powerDir]);

  // Roll game loop simulation
  useEffect(() => {
    if (gamePhase !== 'rolling') return;

    let activePins = pinsState;
    let ball = ballState;
    let localParticles = [...particles];
    let simulationSteps = 0;

    const runPhysics = () => {
      simulationSteps++;
      let physicsActive = false;

      // Move ball
      if (ball) {
        physicsActive = true;
        ball.y -= ball.vy; // move up the lane
        ball.x += ball.vx;

        // Apply spin (hook)
        ball.vx += ball.spin * 0.05;

        // Friction
        ball.vx *= 0.99;
        ball.vy *= 0.99;

        // Bounds check for ball
        if (ball.x - ball.radius < 0 || ball.x + ball.radius > LANE_WIDTH) {
          ball.vx = -ball.vx * 0.5; // bounce off gutter but gutter usually eats the ball
          ball.vx = 0;
          ball.spin = 0; // fall in gutter
        }

        if (ball.y < -50) {
          ball = null; // ball left the screen
        }
      }

      // Move pins & Collide
      activePins = activePins.map((pin) => {
        if (!pin.active) return pin;

        let nextX = pin.x + pin.vx;
        let nextY = pin.y + pin.vy;
        let nextAngle = pin.angle + pin.angularVelocity;

        // Friction for pins
        let nextVx = pin.vx * 0.92;
        let nextVy = pin.vy * 0.92;
        let nextAv = pin.angularVelocity * 0.92;

        if (Math.abs(nextVx) < 0.1) nextVx = 0;
        if (Math.abs(nextVy) < 0.1) nextVy = 0;
        if (Math.abs(nextAv) < 0.01) nextAv = 0;

        // Pin-Wall Collisions
        if (nextX - pin.radius < 0 || nextX + pin.radius > LANE_WIDTH) {
          nextVx = -nextVx * 0.6;
          nextX = pin.x;
        }

        if (nextVx !== 0 || nextVy !== 0 || nextAv !== 0) {
          physicsActive = true;
        }

        // If moved significantly or rotated, mark as knocked
        let knocked = pin.knocked;
        if (Math.abs(nextVx) > 2 || Math.abs(nextVy) > 2 || nextY > 150) {
          knocked = true;
        }

        return {
          ...pin,
          x: nextX,
          y: nextY,
          vx: nextVx,
          vy: nextVy,
          angle: nextAngle,
          angularVelocity: nextAv,
          knocked,
        };
      });

      // Ball to Pin collision
      if (ball) {
        activePins = activePins.map((pin) => {
          if (!pin.active || pin.knocked) return pin; // Already knocked? Actually, let's collide anyway for scatter
          const dx = pin.x - ball!.x;
          const dy = pin.y - ball!.y;
          const dist = Math.sqrt(dx * dx + dy * dy);

          if (dist < ball!.radius + pin.radius) {
            // Collision!
            const nx = dx / dist;
            const ny = dy / dist;

            // Transfer velocity
            const force = Math.sqrt(ball!.vx * ball!.vx + ball!.vy * ball!.vy);
            const pinVx = nx * force * 0.8;
            const pinVy = ny * force * 0.8;

            // Deflect ball
            ball!.vx -= nx * force * 0.2;
            ball!.vy -= ny * force * 0.2;

            // Sparkles!
            for (let i = 0; i < 5; i++) {
              localParticles.push({
                x: pin.x,
                y: pin.y,
                vx: (Math.random() - 0.5) * 5,
                vy: (Math.random() - 0.5) * 5,
                life: 30 + Math.random() * 20,
                color: '#FFD700',
                size: 2 + Math.random() * 3,
              });
            }

            return {
              ...pin,
              vx: pinVx,
              vy: pinVy,
              angularVelocity: (Math.random() - 0.5) * 0.5,
              knocked: true,
            };
          }
          return pin;
        });
      }

      // Pin to Pin collision
      for (let i = 0; i < activePins.length; i++) {
        for (let j = i + 1; j < activePins.length; j++) {
          const p1 = activePins[i];
          const p2 = activePins[j];
          if (!p1.active || !p2.active) continue;

          const dx = p2.x - p1.x;
          const dy = p2.y - p1.y;
          const dist = Math.sqrt(dx * dx + dy * dy);

          if (dist < p1.radius + p2.radius) {
            const nx = dx / dist;
            const ny = dy / dist;

            // Overlap resolution
            const overlap = p1.radius + p2.radius - dist;
            activePins[i].x -= nx * overlap * 0.5;
            activePins[i].y -= ny * overlap * 0.5;
            activePins[j].x += nx * overlap * 0.5;
            activePins[j].y += ny * overlap * 0.5;

            // Velocity resolution
            const kx = p1.vx - p2.vx;
            const ky = p1.vy - p2.vy;
            const p = nx * kx + ny * ky;

            if (p > 0) { // Moving towards each other
              activePins[i].vx -= p * nx * 0.8;
              activePins[i].vy -= p * ny * 0.8;
              activePins[j].vx += p * nx * 0.8;
              activePins[j].vy += p * ny * 0.8;

              activePins[i].knocked = true;
              activePins[j].knocked = true;

              activePins[i].angularVelocity = (Math.random() - 0.5) * 0.3;
              activePins[j].angularVelocity = (Math.random() - 0.5) * 0.3;

              if (Math.abs(p) > 2) {
                localParticles.push({
                  x: (p1.x + p2.x) / 2,
                  y: (p1.y + p2.y) / 2,
                  vx: (Math.random() - 0.5) * 4,
                  vy: (Math.random() - 0.5) * 4,
                  life: 20,
                  color: '#FFFFFF',
                  size: 2,
                });
              }
            }
          }
        }
      }

      // Update particles
      localParticles = localParticles
        .map((p) => ({
          ...p,
          x: p.x + p.vx,
          y: p.y + p.vy,
          life: p.life - 1,
        }))
        .filter((p) => p.life > 0);

      setPinsState([...activePins]);
      setBallState(ball ? { ...ball } : null);
      setParticles([...localParticles]);

      // Draw onto canvas
      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) {
        drawLane(ctx, activePins, ball, localParticles);
      }

      if (physicsActive || (ball && ball.y > 0) || simulationSteps < 120) {
        animationRef.current = requestAnimationFrame(runPhysics);
      } else {
        setGamePhase('scoring');
        processRollResult(activePins);
      }
    };

    animationRef.current = requestAnimationFrame(runPhysics);

    return () => cancelAnimationFrame(animationRef.current);
  }, [gamePhase]);

  // Scoring Logic
  const processRollResult = (currentPins: Pin[]) => {
    const knockedCount = currentPins.filter((p) => p.active && (p.knocked || p.y > 150 || p.x < 0 || p.x > LANE_WIDTH)).length;
    
    // Deactivate knocked pins for the next roll
    const updatedPins = currentPins.map(p => {
      if (p.active && (p.knocked || p.y > 150 || p.x < 0 || p.x > LANE_WIDTH)) {
        return { ...p, active: false, knocked: true };
      }
      return p;
    });

    setPinsState(updatedPins);

    const pinsJustKnocked = knockedCount;
    let nextRoll = currentRoll + 1;
    let nextFrame = currentFrame;

    const updatedFrames = [...frames];
    const frameIdx = currentFrame - 1;

    updatedFrames[frameIdx].rolls.push(pinsJustKnocked);

    // Strike detect
    if (currentRoll === 1 && pinsJustKnocked === 10) {
      updatedFrames[frameIdx].isStrike = true;
      setOverlayMessage('STRIKE! 🎳');
      // advance to next frame unless frame 10
      if (currentFrame < 10) {
        nextFrame = currentFrame + 1;
        nextRoll = 1;
      } else {
        // Frame 10 strike lets you roll again
        nextRoll = 2;
      }
    } else if (currentRoll === 2) {
      const sum = updatedFrames[frameIdx].rolls[0] + pinsJustKnocked;
      if (sum === 10 && !updatedFrames[frameIdx].isStrike) {
        updatedFrames[frameIdx].isSpare = true;
        setOverlayMessage('SPARE! 🌟');
      }

      if (currentFrame < 10) {
        nextFrame = currentFrame + 1;
        nextRoll = 1;
      } else {
        // Frame 10 rules
        if (updatedFrames[9].isStrike || updatedFrames[9].isSpare) {
          nextRoll = 3; // Get third roll in 10th
        } else {
          endGame(updatedFrames);
          return;
        }
      }
    } else if (currentRoll === 3 && currentFrame === 10) {
      endGame(updatedFrames);
      return;
    }

    if (currentFrame === 10 && nextRoll === 3 && updatedFrames[9].rolls.length === 3) {
      endGame(updatedFrames);
      return;
    }

    setFrames(updatedFrames);
    calculateScore(updatedFrames);
    setCurrentFrame(nextFrame);
    setCurrentRoll(nextRoll);

    // Timeout to clear message and reset for next roll
    setTimeout(() => {
      setOverlayMessage(null);
      if (nextFrame !== currentFrame || (currentFrame === 10 && (pinsJustKnocked === 10 || updatedFrames[9].isSpare))) {
        // Reset pin positions if new frame OR if we got a strike/spare in frame 10
        setPinsState(initPins());
      } else {
        // Just reset the remaining active pins to their upright positions
        setPinsState(prev => prev.map(p => p.active ? { ...p, vx: 0, vy: 0, knocked: false, angle: 0, angularVelocity: 0 } : p));
      }
      setGamePhase('aiming');
      setBallPos(LANE_WIDTH / 2);
      setPower(0);
    }, 2000);
  };

  const endGame = (finalFrames: FrameScore[]) => {
    setFrames(finalFrames);
    calculateScore(finalFrames);
    setGameOver(true);
    setGamePhase('idle');
    setOverlayMessage('GAME OVER!');
  };

  const calculateScore = (f: FrameScore[]) => {
    let runningScore = 0;
    const computedFrames = f.map((frame, i) => {
      let score = 0;
      const rolls = frame.rolls;

      if (i < 9) { // Frames 1-9
        if (rolls[0] === 10) { // Strike
          score = 10;
          const nextFrame = f[i + 1];
          if (nextFrame.rolls.length > 0) {
            score += nextFrame.rolls[0];
            if (nextFrame.rolls.length > 1) {
              score += nextFrame.rolls[1];
            } else if (i < 8) { // if next frame is strike too, we need the frame after's first roll
              const nextNextFrame = f[i + 2];
              if (nextNextFrame.rolls.length > 0) {
                score += nextNextFrame.rolls[0];
              }
            }
          }
        } else if (rolls.length === 2 && rolls[0] + rolls[1] === 10) { // Spare
          score = 10;
          const nextFrame = f[i + 1];
          if (nextFrame.rolls.length > 0) {
            score += nextFrame.rolls[0];
          }
        } else if (rolls.length > 0) {
          score = rolls.reduce((a, b) => a + b, 0);
        }
      } else { // Frame 10
        score = rolls.reduce((a, b) => a + b, 0);
      }

      runningScore += score;
      return { ...frame, score: runningScore };
    });

    setFrames(computedFrames);
    setTotalScore(runningScore);
  };

  // Trigger roll
  const handleLaunch = () => {
    setGamePhase('rolling');
    const vy = 8 + (power / 100) * 8; // base + power scaling
    setBallState({
      x: ballPos,
      y: LANE_HEIGHT - 50,
      vx: 0,
      vy: vy,
      radius: BALL_RADIUS,
      spin: spin,
      weight: 15,
    });
  };

  const resetGame = () => {
    setCurrentFrame(1);
    setCurrentRoll(1);
    setFrames(Array.from({ length: 10 }, () => ({ rolls: [], score: 0, isStrike: false, isSpare: false })));
    setTotalScore(0);
    setGameOver(false);
    setPinsState(initPins());
    setGamePhase('aiming');
    setBallPos(LANE_WIDTH / 2);
    setPower(0);
    setSpin(0);
    setOverlayMessage(null);
  };

  // Drawing Function
  const drawLane = (ctx: CanvasRenderingContext2D, pins: Pin[], ball: Ball | null, parts: Particle[]) => {
    ctx.clearRect(0, 0, LANE_WIDTH, LANE_HEIGHT);

    // Draw wood lane
    const gradient = ctx.createLinearGradient(0, 0, LANE_WIDTH, 0);
    gradient.addColorStop(0, '#784b25');
    gradient.addColorStop(0.1, '#b57946');
    gradient.addColorStop(0.5, '#d49b6a');
    gradient.addColorStop(0.9, '#b57946');
    gradient.addColorStop(1, '#784b25');

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, LANE_WIDTH, LANE_HEIGHT);

    // Draw wood planks lines
    ctx.strokeStyle = '#5a3414';
    ctx.lineWidth = 1;
    for (let i = 1; i < 10; i++) {
      ctx.beginPath();
      ctx.moveTo((LANE_WIDTH / 10) * i, 0);
      ctx.lineTo((LANE_WIDTH / 10) * i, LANE_HEIGHT);
      ctx.stroke();
    }

    // Arrows indicators on lane
    ctx.fillStyle = '#1a1a1a';
    const arrowY = LANE_HEIGHT - 200;
    const arrowS = 15;
    for (let i = 1; i <= 5; i++) {
      const x = (LANE_WIDTH / 6) * i;
      ctx.beginPath();
      ctx.moveTo(x, arrowY);
      ctx.lineTo(x - arrowS / 2, arrowY + arrowS);
      ctx.lineTo(x + arrowS / 2, arrowY + arrowS);
      ctx.fill();
    }

    // Gutters
    ctx.fillStyle = '#1e1e1e';
    ctx.fillRect(0, 0, 15, LANE_HEIGHT);
    ctx.fillRect(LANE_WIDTH - 15, 0, 15, LANE_HEIGHT);

    // Pin deck area
    ctx.fillStyle = 'rgba(0,0,0,0.1)';
    ctx.fillRect(15, 0, LANE_WIDTH - 30, 150);

    // Draw Particles
    parts.forEach((p) => {
      ctx.beginPath();
      ctx.fillStyle = p.color;
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    });

    // Draw Pins
    pins.forEach((pin) => {
      if (!pin.active) return;

      ctx.save();
      ctx.translate(pin.x, pin.y);
      ctx.rotate(pin.angle);

      // Pin shadow
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.ellipse(0, pin.radius, pin.radius, pin.radius * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();

      // Pin body
      ctx.fillStyle = pin.color;
      ctx.beginPath();
      ctx.arc(0, 0, pin.radius, 0, Math.PI * 2);
      ctx.fill();

      // Pin neck (red stripes)
      ctx.fillStyle = '#EE3E3E';
      ctx.fillRect(-pin.radius + 2, -3, (pin.radius - 2) * 2, 2);
      ctx.fillRect(-pin.radius + 3, 2, (pin.radius - 3) * 2, 2);

      ctx.restore();
    });

    // Draw Ball
    if (ball) {
      ctx.save();
      ctx.translate(ball.x, ball.y);

      // Ball shadow
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.arc(4, 4, ball.radius, 0, Math.PI * 2);
      ctx.fill();

      // Ball body (glossy bowling ball)
      const ballGrad = ctx.createRadialGradient(-ball.radius * 0.3, -ball.radius * 0.3, 2, 0, 0, ball.radius);
      ballGrad.addColorStop(0, '#5a80f0');
      ballGrad.addColorStop(0.7, '#233f91');
      ballGrad.addColorStop(1, '#0e1c4a');

      ctx.fillStyle = ballGrad;
      ctx.beginPath();
      ctx.arc(0, 0, ball.radius, 0, Math.PI * 2);
      ctx.fill();

      // Holes
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(-5, -5, 2, 0, Math.PI * 2);
      ctx.arc(0, -7, 2, 0, Math.PI * 2);
      ctx.arc(5, -5, 2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    // Aiming guide
    if (gamePhase === 'aiming' || gamePhase === 'power') {
      const aimX = ball ? ball.x : ballPos;
      const aimY = LANE_HEIGHT - 50;
      
      ctx.fillStyle = '#233f91';
      ctx.beginPath();
      ctx.arc(aimX, aimY, BALL_RADIUS, 0, Math.PI * 2);
      ctx.fill();

      // Holes
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(aimX - 5, aimY - 5, 2, 0, Math.PI * 2);
      ctx.arc(aimX, aimY - 7, 2, 0, Math.PI * 2);
      ctx.arc(aimX + 5, aimY - 5, 2, 0, Math.PI * 2);
      ctx.fill();

      // Aiming line
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(aimX, aimY);
      ctx.lineTo(aimX + (spin * 15), aimY - 200);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  };

  // Initial draw
  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) {
      drawLane(ctx, pinsState, ballState, particles);
    }
  }, [pinsState, ballState, gamePhase, ballPos, spin]);

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col items-center justify-start p-4 font-sans select-none overflow-x-hidden">
      <header className="w-full max-w-5xl mb-6 text-center flex flex-col items-center">
        <h1 className="text-4xl font-extrabold flex items-center gap-2 mb-2 bg-clip-text text-transparent bg-gradient-to-r from-cyan-400 to-blue-600">
          🎳 Cosmic Bowling Strike Master
        </h1>
        <p className="text-slate-400">Aim, set power, add spin, and knock 'em down!</p>
      </header>

      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Side: Scoring Board */}
        <div className="lg:col-span-4 bg-slate-800 p-5 rounded-2xl shadow-xl border border-slate-700 h-full flex flex-col">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-xl font-bold">Score Sheet</h2>
            <span className="text-xs px-2 py-1 bg-slate-700 rounded-lg text-slate-300">
              Frame {currentFrame} / Roll {currentRoll}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2 max-h-[400px] pr-1">
            {frames.map((f, idx) => (
              <div
                key={idx}
                className={`grid grid-cols-4 items-center p-2 rounded-lg border transition-all ${
                  idx === currentFrame - 1
                    ? 'border-cyan-500 bg-slate-700/50'
                    : 'border-slate-700 bg-slate-850'
                }`}
              >
                <div className="font-semibold text-sm text-slate-400">Fr {idx + 1}</div>
                <div className="col-span-2 flex gap-1 justify-center">
                  <span className="w-7 h-7 flex items-center justify-center bg-slate-900 rounded font-mono text-sm">
                    {f.rolls[0] !== undefined ? (f.rolls[0] === 10 ? 'X' : f.rolls[0]) : '-'}
                  </span>
                  <span className="w-7 h-7 flex items-center justify-center bg-slate-900 rounded font-mono text-sm">
                    {f.isSpare ? '/' : f.rolls[1] !== undefined ? f.rolls[1] : '-'}
                  </span>
                  {idx === 9 && (
                    <span className="w-7 h-7 flex items-center justify-center bg-slate-900 rounded font-mono text-sm">
                      {f.rolls[2] !== undefined ? (f.rolls[2] === 10 ? 'X' : f.rolls[2]) : '-'}
                    </span>
                  )}
                </div>
                <div className="text-right font-bold text-lg text-cyan-300">
                  {f.score || '-'}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 pt-4 border-t border-slate-700 flex justify-between items-center">
            <span className="text-lg font-bold">Total Score</span>
            <span className="text-3xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-blue-400">
              {totalScore}
            </span>
          </div>

          {gameOver && (
            <button
              onClick={resetGame}
              className="mt-4 w-full bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 font-bold py-3 rounded-xl transition-all shadow-lg shadow-emerald-700/20 flex items-center justify-center gap-2"
            >
              Play Again 🔄
            </button>
          )}
        </div>

        {/* Middle Side: Game Engine (Canvas) */}
        <div className="lg:col-span-5 flex flex-col items-center justify-center bg-slate-800 p-4 rounded-2xl shadow-xl border border-slate-700 relative">
          <div className="relative rounded-lg overflow-hidden border border-slate-900 shadow-inner">
            <canvas
              ref={canvasRef}
              width={LANE_WIDTH}
              height={LANE_HEIGHT}
              className="bg-slate-950"
            />

            {/* Overlays */}
            {overlayMessage && (
              <div className="absolute inset-0 bg-black/60 flex items-center justify-center backdrop-blur-sm animate-pulse">
                <div className="text-4xl font-black text-white tracking-widest drop-shadow-[0_4px_10px_rgba(0,0,0,0.8)]">
                  {overlayMessage}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Side: Controls */}
        <div className="lg:col-span-3 bg-slate-800 p-5 rounded-2xl shadow-xl border border-slate-700 h-full flex flex-col">
          <h2 className="text-xl font-bold mb-4">Bowler Controls</h2>

          {gameOver ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-4">
              <span className="text-5xl mb-3">🏆</span>
              <h3 className="text-xl font-bold mb-1">Game Over!</h3>
              <p className="text-sm text-slate-400">You scored a grand total of {totalScore} points.</p>
            </div>
          ) : (
            <div className="space-y-6 flex-1 flex flex-col justify-between">
              <div>
                {/* Aim Slider */}
                <div className="mb-4">
                  <div className="flex justify-between items-center mb-2">
                    <label className="text-sm font-semibold text-slate-300">Aim Position</label>
                    <span className="text-xs bg-slate-700 px-2 py-1 rounded text-slate-100">
                      {Math.round(ballPos)}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min="30"
                    max={LANE_WIDTH - 30}
                    value={ballPos}
                    disabled={gamePhase !== 'aiming'}
                    onChange={(e) => setBallPos(Number(e.target.value))}
                    className="w-full accent-cyan-500 h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer disabled:opacity-50"
                  />
                </div>

                {/* Spin (Hook) Slider */}
                <div className="mb-4">
                  <div className="flex justify-between items-center mb-2">
                    <label className="text-sm font-semibold text-slate-300">Spin (Hook)</label>
                    <span className="text-xs bg-slate-700 px-2 py-1 rounded text-slate-100">
                      {spin > 0 ? `+${spin} (Right)` : spin < 0 ? `${spin} (Left)` : 'Straight'}
                    </span>
                  </div>
                  <input
                    type="range"
                    min="-4"
                    max="4"
                    step="0.5"
                    value={spin}
                    disabled={gamePhase !== 'aiming'}
                    onChange={(e) => setSpin(Number(e.target.value))}
                    className="w-full accent-indigo-500 h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer disabled:opacity-50"
                  />
                </div>

                {/* Power visualizer (only active in 'power' phase) */}
                <div className="mb-4 h-[120px] bg-slate-900/50 rounded-xl p-3 flex flex-col justify-between border border-slate-700">
                  <div className="flex justify-between text-xs text-slate-400">
                    <span>Low</span>
                    <span>High Power</span>
                  </div>
                  <div className="flex items-end h-12 bg-slate-800 rounded-lg overflow-hidden border border-slate-700">
                    <div
                      style={{ width: `${power}%` }}
                      className="h-full bg-gradient-to-r from-blue-500 via-indigo-500 to-pink-500 transition-all duration-30/linear"
                    ></div>
                  </div>
                  <div className="text-center font-bold text-lg text-white">
                    {Math.round(power)}%
                  </div>
                </div>
              </div>

              <div className="mt-auto">
                {gamePhase === 'aiming' && (
                  <button
                    onClick={() => setGamePhase('power')}
                    className="w-full bg-gradient-to-r from-cyan-500 to-blue-500 hover:from-cyan-600 hover:to-blue-600 text-white font-bold py-4 rounded-xl shadow-lg transition-all active:scale-[0.98]"
                  >
                    Set Power ⚡
                  </button>
                )}

                {gamePhase === 'power' && (
                  <button
                    onClick={handleLaunch}
                    className="w-full bg-gradient-to-r from-pink-500 to-red-500 hover:from-pink-600 hover:to-red-600 text-white font-bold py-4 rounded-xl shadow-lg transition-all animate-pulse"
                  >
                    THROW BALL! 🎳
                  </button>
                )}

                {(gamePhase === 'rolling' || gamePhase === 'scoring') && (
                  <button
                    disabled
                    className="w-full bg-slate-700 text-slate-400 font-bold py-4 rounded-xl cursor-not-allowed"
                  >
                    Rolling... 💨
                  </button>
                )}

                {gamePhase === 'idle' && !gameOver && (
                  <button
                    disabled
                    className="w-full bg-slate-700 text-slate-400 font-bold py-4 rounded-xl cursor-not-allowed"
                  >
                    Waiting...
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
