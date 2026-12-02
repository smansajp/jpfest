/**
 * Safe DOM element builder — always sets text via textContent to prevent XSS.
 */
export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);

  for (const [key, value] of Object.entries(attrs || {})) {
    if (value === undefined || value === null || value === false) continue;

    if (key === 'className') {
      node.className = value;
    } else if (key === 'textContent') {
      node.textContent = String(value);
    } else if (key === 'dataset' && typeof value === 'object') {
      for (const [dKey, dVal] of Object.entries(value)) {
        node.dataset[dKey] = String(dVal);
      }
    } else if (key.startsWith('on') && typeof value === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (key === 'disabled' || key === 'required' || key === 'selected' || key === 'checked' || key === 'autofocus') {
      if (value) node.setAttribute(key, '');
    } else {
      node.setAttribute(key, String(value));
    }
  }

  const list = Array.isArray(children) ? children : [children];
  for (const child of list) {
    if (child === null || child === undefined || child === false) continue;
    if (typeof child === 'string' || typeof child === 'number') {
      node.appendChild(document.createTextNode(String(child)));
    } else {
      node.appendChild(child);
    }
  }

  return node;
}

/**
 * Enable light-dismiss on native <dialog closedby="any"> with fallback
 * for browsers lacking HTMLDialogElement.prototype.closedBy (e.g., Safari).
 */
export function setupDialogLightDismiss(dialog) {
  if (!dialog) return;
  if ('closedBy' in HTMLDialogElement.prototype) return;

  const isOutside = (event) => {
    const rect = dialog.getBoundingClientRect();
    return (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    );
  };

  let pressedOutside = false;
  dialog.addEventListener('pointerdown', (event) => {
    pressedOutside = isOutside(event);
  });
  dialog.addEventListener('pointerup', (event) => {
    if (pressedOutside && isOutside(event)) {
      dialog.close();
    }
    pressedOutside = false;
  });
}

let toastTimer = null;

export function showToast(message) {
  const toast = document.getElementById('toast');
  const toastMsg = document.getElementById('toastMessage');
  if (!toast || !toastMsg) return;

  // Suppress background page toast when a modal dialog is open (use inline modal feedback instead)
  if (document.querySelector('dialog[open]')) {
    return;
  }

  toastMsg.textContent = String(message || '');

  if (typeof toast.showPopover === 'function') {
    if (!toast.matches(':popover-open')) {
      toast.showPopover();
    }
  } else {
    toast.classList.remove('hidden');
    toast.classList.add('flex');
  }

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    if (typeof toast.hidePopover === 'function') {
      if (toast.matches(':popover-open')) {
        toast.hidePopover();
      }
    } else {
      toast.classList.add('hidden');
      toast.classList.remove('flex');
    }
  }, 4000);
}
