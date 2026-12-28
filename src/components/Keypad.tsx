import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { crossedDigits, type NumberKey, type Point } from '../keypad';

interface Props {
  notes: boolean;
  disabled: boolean;
  contextKey: string;
  onNumber: (digit: number) => void;
}
interface Gesture {
  pointerId: number;
  first: number;
  start: Point;
  previous: Point;
  keys: NumberKey[];
  seen: Set<number>;
  swiping: boolean;
  notes: boolean;
  onNumber: (digit: number) => void;
}

export function Keypad({ notes, disabled, contextKey, onNumber }: Props) {
  const gesture = useRef<Gesture | null>(null);
  const suppressClickUntil = useRef(0);
  const [feedback, setFeedback] = useState<{ digit: number; sequence: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const sequence = useRef(0);

  useEffect(() => {
    gesture.current = null;
    setFeedback(null);
    clearTimeout(timer.current);
  }, [contextKey, disabled]);
  useEffect(() => () => clearTimeout(timer.current), []);

  function showFeedback(digit: number) {
    clearTimeout(timer.current);
    setFeedback({ digit, sequence: ++sequence.current });
    timer.current = setTimeout(() => setFeedback(null), 1000);
  }
  function pointerDown(event: PointerEvent<HTMLDivElement>) {
    if (disabled || !event.isPrimary || gesture.current || event.button !== 0) return;
    if (event.pointerType === 'mouse' && !window.matchMedia('(max-width: 700px)').matches) return;
    const button = (event.target as Element).closest<HTMLButtonElement>('button[data-digit]');
    if (!button || button.disabled) return;
    event.preventDefault();
    clearTimeout(timer.current);
    setFeedback(null);
    suppressClickUntil.current = performance.now() + 800;
    const start = { x: event.clientX, y: event.clientY };
    const keys = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button[data-digit]')).map(key => {
      const rect = key.getBoundingClientRect();
      return { digit: Number(key.dataset.digit), left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
    });
    gesture.current = { pointerId: event.pointerId, first: Number(button.dataset.digit), start, previous: start, keys, seen: new Set(), swiping: false, notes, onNumber };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function move(event: PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g || event.pointerId !== g.pointerId) return;
    event.preventDefault();
    const point = { x: event.clientX, y: event.clientY };
    const changedKey = g.keys.some(key => key.digit !== g.first && point.x >= key.left && point.x <= key.right && point.y >= key.top && point.y <= key.bottom);
    if (!g.swiping && (Math.hypot(point.x - g.start.x, point.y - g.start.y) >= 8 || changedKey)) g.swiping = true;
    if (g.swiping && g.notes) {
      for (const digit of crossedDigits(g.previous, point, g.keys, g.seen)) g.onNumber(digit);
    }
    // Keep the original contact until the swipe threshold is crossed.
    if (g.swiping) g.previous = point;
  }
  function finish(event: PointerEvent<HTMLDivElement>, cancelled = false) {
    const g = gesture.current;
    if (!g || event.pointerId !== g.pointerId) return;
    if (!cancelled) move(event);
    gesture.current = null;
    suppressClickUntil.current = performance.now() + 800;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    if (cancelled || g.swiping) return;
    const key = g.keys.find(key => key.digit === g.first)!;
    if (event.clientX < key.left || event.clientX > key.right || event.clientY < key.top || event.clientY > key.bottom) return;
    g.onNumber(g.first);
    showFeedback(g.first);
  }

  return <div className={`number-pad${notes ? ' notes-mode' : ''}`} aria-label="Number keypad"
    onPointerDown={pointerDown} onPointerMove={move} onPointerUp={event => finish(event)}
    onPointerCancel={event => finish(event, true)}
    onLostPointerCapture={() => { gesture.current = null; }}>
    {Array.from({ length: 9 }, (_, i) => {
      const digit = i + 1;
      return <button key={digit} data-digit={digit} disabled={disabled}
        aria-label={`${notes ? 'Mark' : 'Enter'} ${digit}`}
        onClick={event => {
          if (event.detail > 0 && performance.now() < suppressClickUntil.current) return;
          if (disabled) return;
          onNumber(digit);
          showFeedback(digit);
        }}>
        <span className="keypad-digit">{digit}</span>
        {feedback?.digit === digit && <span className="key-bubble" key={feedback.sequence} aria-hidden="true">{digit}</span>}
      </button>;
    })}
  </div>;
}
