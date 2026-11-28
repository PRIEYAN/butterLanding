'use client';

import { useEffect } from 'react';

type DemoModalProps = {
  open: boolean;
  onClose: () => void;
};

export function DemoModal({ open, onClose }: DemoModalProps) {
  useEffect(() => {
    if (!open) return undefined;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };

    document.addEventListener('keydown', handleKeyDown);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [onClose, open]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.currentTarget === event.target && onClose()}>
      <section className="demo-dialog" role="dialog" aria-modal="true" aria-labelledby="demo-title">
        <div className="dialog-heading">
          <div>
            <p className="eyebrow">product film / 60 sec</p>
            <h2 id="demo-title">See butterDB in motion.</h2>
          </div>
          <button className="icon-button" type="button" aria-label="Close demo" onClick={onClose}>×</button>
        </div>
        <video className="demo-video" controls autoPlay playsInline poster="/demo/final-60s.png">
          <source src="/demo/butterdb-promo-with-audio.mp4" type="video/mp4" />
          Your browser does not support the video element.
        </video>
      </section>
    </div>
  );
}
