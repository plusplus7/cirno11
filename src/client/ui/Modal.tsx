import {
  useId,
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { Button } from './Button';
import './Modal.css';

export type ModalCloseReason = 'close-button' | 'escape' | 'backdrop' | 'native';

export type ModalProps = {
  open: boolean;
  title: string;
  closeLabel: string;
  onRequestClose: (reason: ModalCloseReason) => void;
  closeOnBackdrop?: boolean;
  initialFocusRef?: RefObject<HTMLElement | null>;
  returnFocusRef?: RefObject<HTMLElement | null>;
  fallbackFocusRef?: RefObject<HTMLElement | null>;
  restoreFocus?: boolean;
  headerActions?: ReactNode;
  className?: string;
  children: ReactNode;
};

const focusableSelector =
  'a[href], button, input, select, textarea, summary, iframe, [contenteditable], [tabindex]';

function keepTabInside(event: KeyboardEvent<HTMLDialogElement>) {
  if (event.key !== 'Tab' || event.defaultPrevented) return;
  const dialog = event.currentTarget;
  const stops = [...dialog.querySelectorAll<HTMLElement>(focusableSelector)].filter(
    (control) =>
      control.tabIndex >= 0 &&
      !control.matches(':disabled') &&
      !control.closest('[inert]') &&
      control.getClientRects().length > 0 &&
      getComputedStyle(control).visibility === 'visible',
  );
  // Native Tab handles movement between the edges, including radio groups and text editing.
  const orderedStops = stops
    .filter((control) => {
      if (!(control instanceof HTMLInputElement) || control.type !== 'radio' || !control.name)
        return true;
      const group = stops.filter(
        (other) =>
          other instanceof HTMLInputElement &&
          other.type === 'radio' &&
          other.form === control.form &&
          other.name === control.name,
      ) as HTMLInputElement[];
      const entry =
        group.find((radio) => radio.checked) ?? group[event.shiftKey ? group.length - 1 : 0];
      return entry === control;
    })
    .sort(
      (first, second) =>
        (first.tabIndex || Number.MAX_SAFE_INTEGER) - (second.tabIndex || Number.MAX_SAFE_INTEGER),
    );
  const first = orderedStops[0];
  const last = orderedStops.at(-1);
  const active = dialog.ownerDocument.activeElement;
  if (
    event.shiftKey ? active === first || active === dialog : active === last || active === dialog
  ) {
    event.preventDefault();
    (event.shiftKey ? last : first)?.focus();
  }
}

function focusIfAvailable(target: HTMLElement | null | undefined) {
  if (!target?.isConnected) return false;
  target.focus({ preventScroll: true });
  return target.ownerDocument.activeElement === target;
}

function isBackdrop({
  currentTarget,
  target,
  clientX,
  clientY,
}: {
  currentTarget: HTMLDialogElement;
  target: EventTarget;
  clientX: number;
  clientY: number;
}) {
  if (target !== currentTarget) return false;
  const bounds = currentTarget.getBoundingClientRect();
  return (
    clientX < bounds.left ||
    clientX >= bounds.right ||
    clientY < bounds.top ||
    clientY >= bounds.bottom
  );
}

export function Modal({
  open,
  title,
  closeLabel,
  onRequestClose,
  closeOnBackdrop = false,
  initialFocusRef,
  returnFocusRef,
  fallbackFocusRef,
  restoreFocus = true,
  headerActions,
  className,
  children,
}: ModalProps) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const backdropPress = useRef(false);

  useLayoutEffect(() => {
    const node = dialog.current;
    if (!open || !node) return;
    const active = node.ownerDocument.activeElement;
    const trigger = returnFocusRef
      ? returnFocusRef.current
      : active instanceof HTMLElement && active !== node.ownerDocument.body
        ? active
        : null;

    backdropPress.current = false;
    node.showModal();
    const initial = initialFocusRef?.current;
    if (!initial || !node.contains(initial) || !focusIfAvailable(initial)) {
      focusIfAvailable(closeButton.current);
    }
    return () => {
      node.close();
      // Finish after React removes or replaces the trigger, and yield to a rapid reopen.
      if (!restoreFocus) return;
      queueMicrotask(() => {
        if (!node.open && !focusIfAvailable(trigger)) focusIfAvailable(fallbackFocusRef?.current);
      });
    };
  }, [open, initialFocusRef, returnFocusRef, fallbackFocusRef, restoreFocus]);

  return (
    <dialog
      ref={dialog}
      className={className ? `ui-modal ${className}` : 'ui-modal'}
      aria-labelledby={titleId}
      onKeyDown={keepTabInside}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onRequestClose('escape');
      }}
      onClose={(event) => {
        if (open && event.target === event.currentTarget && !event.currentTarget.open) {
          onRequestClose('native');
        }
      }}
      onPointerDown={(event) => {
        backdropPress.current = event.isPrimary && event.button === 0 && isBackdrop(event);
      }}
      onPointerUp={(event) => {
        backdropPress.current &&= isBackdrop(event);
      }}
      onPointerCancel={() => {
        backdropPress.current = false;
      }}
      onClick={(event) => {
        const dismiss = backdropPress.current && isBackdrop(event);
        backdropPress.current = false;
        if (closeOnBackdrop && dismiss) onRequestClose('backdrop');
      }}
    >
      <div className="ui-modal-content">
        <header className="ui-modal-header">
          <h2 id={titleId}>{title}</h2>
          <Button
            ref={closeButton}
            variant="secondary"
            onClick={() => onRequestClose('close-button')}
          >
            {closeLabel}
          </Button>
          {headerActions}
        </header>
        {children}
      </div>
    </dialog>
  );
}
