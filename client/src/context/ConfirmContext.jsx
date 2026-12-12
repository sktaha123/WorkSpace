import React, { useCallback, useRef, useState } from 'react';
import Modal from '../components/Modal';
import { ConfirmContext } from './confirmStore';

/**
 * Replaces window.confirm with an in-app dialog.
 *
 *   const confirm = useConfirm();  // from './confirmStore'
 *   if (!(await confirm({ title: 'Delete task?', message: 'This cannot be undone.', confirmLabel: 'Delete', tone: 'danger' }))) return;
 *
 * Resolves true when confirmed, false on cancel, Escape or backdrop click. For tone 'danger' the focus starts
 * on Cancel so a stray Enter does not destroy anything.
 */
export function ConfirmProvider({ children }) {
  const [request, setRequest] = useState(null);
  const resolver = useRef(null);

  const confirm = useCallback((options) => new Promise((resolve) => {
    resolver.current = resolve;
    setRequest({
      title: 'Are you sure?',
      message: '',
      confirmLabel: 'Confirm',
      cancelLabel: 'Cancel',
      tone: 'default',
      ...options,
    });
  }), []);

  const settle = useCallback((answer) => {
    resolver.current?.(answer);
    resolver.current = null;
    setRequest(null);
  }, []);

  const danger = request?.tone === 'danger';

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Modal
        isOpen={!!request}
        onClose={() => settle(false)}
        title={request?.title || ''}
        maxWidth="max-w-sm"
        footer={request && (
          <>
            <button type="button" className="ws-btn-secondary" onClick={() => settle(false)} {...(danger ? { 'data-autofocus': true } : {})}>
              {request.cancelLabel}
            </button>
            <button
              type="button"
              className={danger ? 'ws-btn-dark' : 'ws-btn-primary'}
              onClick={() => settle(true)}
              {...(danger ? {} : { 'data-autofocus': true })}
            >
              {request.confirmLabel}
            </button>
          </>
        )}
      >
        {request?.message && <p className="text-sm text-slate-600 leading-relaxed">{request.message}</p>}
      </Modal>
    </ConfirmContext.Provider>
  );
}
