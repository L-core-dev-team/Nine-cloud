import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import './game-shell.css';
import './story-first.css';
import type { ReadingPosition } from '../cloud-game-cache';

/**
 * The self-hosted reading serif arrives in unicode-range slices after first paint. When a
 * slice lands just after the reading position was restored, the small reflow lets scroll
 * anchoring nudge the column away from it. Re-apply the restore when fonts finish loading,
 * for a short window after mount only, so a later font load never pulls a reader back.
 */
export function settleAfterFonts(restore: () => void, windowMs = 5000, onStop?: () => void): () => void {
  const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
  const source = typeof fonts?.addEventListener === 'function' ? fonts : undefined;
  if (!source && !onStop) return () => undefined;
  const settle = () => restore();
  source?.addEventListener('loadingdone', settle);
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    source?.removeEventListener('loadingdone', settle);
    onStop?.();
  };
  const timer = setTimeout(stop, windowMs);
  return stop;
}

const readingInputEvents = ['wheel', 'touchstart', 'pointerdown', 'keydown'];

function restoreSavedReadingPosition(reading: HTMLElement, key: string) {
  let savedTop = 0;
  try {
    const saved = Number(sessionStorage.getItem(key));
    if (Number.isFinite(saved)) savedTop = Math.max(0, saved);
  } catch { /* Reading position is optional. */ }

  const originalAnchor = reading.style.overflowAnchor;
  let restoring = true;
  // Keep browser scroll anchoring from competing with our short, explicit restore.
  reading.style.overflowAnchor = 'none';
  reading.scrollTop = savedTop;
  let appliedTop = reading.scrollTop;
  const movedSinceRestore = () => {
    // A viewport change can clamp our own write without user navigation.
    const scrollLimit = Math.max(0, reading.scrollHeight - reading.clientHeight);
    return reading.scrollTop !== Math.min(appliedTop, scrollLimit);
  };
  const remember = () => {
    if (restoring && !movedSinceRestore()) {
      appliedTop = reading.scrollTop;
      return;
    }
    stopSettling();
    try { sessionStorage.setItem(key, String(reading.scrollTop)); } catch { /* Reading position is optional. */ }
  };
  const restore = () => {
    if (!restoring) return;
    // A newer scroll can arrive before its event, including during font loading.
    if (movedSinceRestore()) {
      remember();
      return;
    }
    reading.scrollTop = savedTop;
    appliedTop = reading.scrollTop;
  };
  const stopSettling = settleAfterFonts(restore, undefined, () => {
    restoring = false;
    reading.style.overflowAnchor = originalAnchor;
  });
  const animation = requestAnimationFrame(restore);
  for (const event of readingInputEvents) reading.addEventListener(event, stopSettling, { passive: true });
  reading.addEventListener('scroll', remember, { passive: true });
  return () => {
    cancelAnimationFrame(animation);
    stopSettling();
    reading.removeEventListener('scroll', remember);
    for (const event of readingInputEvents) reading.removeEventListener(event, stopSettling);
  };
}

/** Presentation only: callers retain their own save, draft and turn handlers. */
export function GameShell({ saveId, children, archive, readingReady = true, immersive = false, readingScope, readingPosition, onReadingPositionChange }: { saveId: string; children: ReactNode; archive?: ReactNode; readingReady?: boolean; immersive?: boolean; readingScope?: string | undefined; readingPosition?: ReadingPosition | undefined; onReadingPositionChange?: ((position: ReadingPosition) => void) | undefined }) {
  const frame = useRef<HTMLElement>(null);
  const baselineViewport = useRef<{height:number;scale:number}|null>(null);
  const [showArchive, setShowArchive] = useState(false);
  useLayoutEffect(() => {
    if (!readingReady) return;
    const reading = frame.current?.querySelector<HTMLElement>('.story-reading');
    if (!reading) return;
    if (onReadingPositionChange) {
      // P3 uses a content anchor; the legacy local-save pixel store stays unchanged.
      let userMoved = false;
      const interacted = () => { userMoved = true; };
      const restore = () => {
        if (userMoved) return;
        const item = Array.from(reading.querySelectorAll<HTMLElement>('[data-reading-id]')).find(el => el.dataset.readingId === readingPosition?.entryId);
        if (item && readingPosition && Number.isFinite(readingPosition.fraction)) reading.scrollTop += item.getBoundingClientRect().top - reading.getBoundingClientRect().top + Math.max(0, Math.min(1, readingPosition.fraction)) * item.offsetHeight;
        else reading.scrollTop = 0;
      };
      const remember = () => {
        if (!userMoved) return;
        const items = Array.from(reading.querySelectorAll<HTMLElement>('[data-reading-id]'));
        const top = reading.getBoundingClientRect().top;
        const item = items.find(el => el.getBoundingClientRect().bottom > top) ?? items.at(-1);
        if (item?.dataset.readingId) onReadingPositionChange({ entryId: item.dataset.readingId, fraction: Math.max(0, Math.min(1, (top - item.getBoundingClientRect().top) / Math.max(1, item.offsetHeight))) });
      };
      for (const event of readingInputEvents) reading.addEventListener(event, interacted, { passive: true });
      restore(); const animation = requestAnimationFrame(restore);
      const stopSettling = settleAfterFonts(restore);
      reading.addEventListener('scroll', remember, { passive: true });
      return () => { cancelAnimationFrame(animation); stopSettling(); reading.removeEventListener('scroll', remember);
        for (const event of readingInputEvents) reading.removeEventListener(event, interacted); };
    }
    return restoreSavedReadingPosition(reading, `jiuxiao_1_game_scroll_${saveId}`);
  }, [saveId, readingReady, readingScope, onReadingPositionChange]);
  useLayoutEffect(() => {
    const shell = frame.current?.closest<HTMLElement>('.jx-shell');
    const viewport = window.visualViewport;
    if (!shell || !viewport) return;
    const resize = () => {
      // Keep pinch zoom available; only compensate for browser chrome / the keyboard.
      const baseline=baselineViewport.current??(baselineViewport.current={height:viewport.height,scale:viewport.scale});
      if(Math.abs(viewport.scale-baseline.scale)>0.01)return;
      frame.current?.setAttribute('data-keyboard',viewport.height<baseline.height*0.78?'true':'false');
      shell.style.setProperty('--jx-game-viewport-height', `${viewport.height}px`);
      shell.style.setProperty('--jx-game-viewport-top', `${viewport.offsetTop}px`);
    };
    resize();
    viewport.addEventListener('resize', resize);
    viewport.addEventListener('scroll', resize);
    return () => {
      viewport.removeEventListener('resize', resize); viewport.removeEventListener('scroll', resize);
      shell.style.removeProperty('--jx-game-viewport-height'); shell.style.removeProperty('--jx-game-viewport-top');
    };
  }, []);
  const newReply = useNewReplyNotice(frame, readingReady);
  return <section ref={frame} className={`game-page game-frame${immersive?' immersive-game':''}`}>
    {children}
    {newReply.visible && <button type="button" className="jx-new-reply" style={newReply.style} onClick={newReply.reveal}>有新回复</button>}
    {archive && <button className="game-archive-toggle secondary" onClick={() => setShowArchive(true)}>旧档资料与迁移核对</button>}
    {showArchive && <GameInfoDialog label="旧档资料与迁移核对" onClose={() => setShowArchive(false)}>{archive}</GameInfoDialog>}
  </section>;
}

export function GameInfoDialog({ label, onClose, children, className }: { label: string; onClose: () => void; children: ReactNode; className?: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.showModal();
    return () => { if (dialog.open) dialog.close(); if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true }); };
  }, []);
  return <dialog ref={dialogRef} className={className ? `game-info-dialog ${className}` : 'game-info-dialog'} aria-label={`${label}详情`} onCancel={event => { event.preventDefault(); onClose(); }} onKeyDown={event => {
    if (event.key !== 'Tab') return;
    const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, [tabindex]:not([tabindex="-1"])')).filter(control => control.getClientRects().length > 0);
    const first = controls[0]; const last = controls.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  }}>
    <div className="game-info-dialog-heading"><h2>{label}</h2><button type="button" aria-label="关闭资料面板" onClick={onClose}>×</button></div>
    <div className="game-info-dialog-body">{children}</div>
  </dialog>;
}

/**
 * 有新回复 (P05 rule 2): when entries are appended below the visible part of the
 * reading column while the reader is looking at older text, show a notice instead
 * of scrolling. Presentation only; it never moves the reader unless they click.
 * New entries also receive data-jx-new for the reading-level ink-in fade.
 */
function useNewReplyNotice(frame: RefObject<HTMLElement | null>, ready: boolean) {
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const [style, setStyle] = useState<CSSProperties>();
  useEffect(() => {
    if (!ready) return;
    const reading = frame.current?.querySelector<HTMLElement>('.story-reading');
    if (!reading) return;
    const place = () => {
      const rect = reading.getBoundingClientRect();
      setStyle({ position: 'fixed', left: `${rect.left + rect.width / 2}px`, top: `${Math.max(rect.top + 8, rect.bottom - 52)}px`, bottom: 'auto' });
    };
    // History that loads or restores after mount is not a new reply: only entries
    // appended to an already populated column, after the initial settle, count.
    const settledAt = performance.now() + 1500;
    let known = reading.querySelectorAll('[data-reading-id]').length;
    const observer = new MutationObserver(records => {
      const added: HTMLElement[] = [];
      for (const record of records) for (const node of record.addedNodes) {
        if (node instanceof HTMLElement && node.matches('[data-reading-id]')) added.push(node);
      }
      if (!added.length) return;
      const hadHistory = known > 0;
      known = reading.querySelectorAll('[data-reading-id]').length;
      if (!hadHistory || performance.now() < settledAt || added.length > 6) return;
      for (const node of added) node.dataset.jxNew = '1';
      const first = added[0]!;
      const readingRect = reading.getBoundingClientRect();
      const below = first.getBoundingClientRect().top > readingRect.bottom - 24;
      if (below) { place(); setTarget(first); }
    });
    observer.observe(reading, { childList: true, subtree: true });
    const clear = () => {
      setTarget(current => {
        if (!current) return current;
        const rect = current.getBoundingClientRect();
        return rect.top < reading.getBoundingClientRect().bottom - 24 ? null : current;
      });
    };
    reading.addEventListener('scroll', clear, { passive: true });
    return () => { observer.disconnect(); reading.removeEventListener('scroll', clear); };
  }, [frame, ready]);
  const reveal = useCallback(() => {
    if (!target) return;
    const reading = target.closest<HTMLElement>('.story-reading');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches || !!document.querySelector('.jx-shell[data-jx-motion="reduced"]');
    if (reading) reading.scrollTo({ top: reading.scrollTop + target.getBoundingClientRect().top - reading.getBoundingClientRect().top - 16, behavior: reduce ? 'auto' : 'smooth' });
    target.focus?.({ preventScroll: true });
    setTarget(null);
  }, [target]);
  return { visible: !!target, style, reveal };
}

