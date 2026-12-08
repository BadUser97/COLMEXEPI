import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  wide?: boolean;
  lightDismiss?: boolean;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

/**
 * Componente modal accesible usando el elemento nativo <dialog> + showModal(),
 * con fallback de light-dismiss para navegadores sin closedBy (Modern Web Guidance).
 */
export function ModalDialog({
  open,
  onClose,
  title,
  wide = false,
  lightDismiss = true,
  children,
  footer
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };
    dialog.addEventListener('close', handleClose);

    // Fallback pointerdown/pointerup para light-dismiss cuando closedBy no está soportado
    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onPointerDown = (e: PointerEvent) => {
      if (lightDismiss) pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (lightDismiss && pressedOutside && isOutside(e) && !('closedBy' in HTMLDialogElement.prototype)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);

    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, [lightDismiss, onClose]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className={`app-dialog${wide ? ' wide-dialog' : ''}`}
      {...({ closedby: lightDismiss ? 'any' : 'closerequest' } as Record<string, string>)}
    >
      <div className="dialog-header">
        <h1 id={titleId}>{title}</h1>
        <button
          type="button"
          className="btn btn-sm"
          style={{ background: 'rgba(255,255,255,0.12)', color: '#fff', minBlockSize: '36px' }}
          onClick={() => dialogRef.current?.close()}
          aria-label="Cerrar ventana"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      <div className="dialog-body">{children}</div>
      {footer && <div className="dialog-footer">{footer}</div>}
    </dialog>
  );
}
