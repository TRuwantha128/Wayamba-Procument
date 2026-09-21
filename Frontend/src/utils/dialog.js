let listener = null;
let seq = 0;

const open = (kind, message, options = {}) =>
  new Promise((resolve) => {
    const item = { id: ++seq, kind, message, ...options, resolve };
    if (listener) listener(item);
    else resolve(kind === "confirm" ? window.confirm(message) : window.alert(message));
  });

const looksLikeError = (msg) => /error|fail|could not|cannot|required|invalid|not allowed|must/i.test(String(msg || ""));

export const dialog = {
  confirm: (message, options = {}) => open("confirm", message, options),
  alert: (message, options = {}) =>
    open("alert", message, { tone: looksLikeError(message) ? "danger" : "info", ...options }),
  subscribe(fn) {
    listener = fn;
    return () => {
      if (listener === fn) listener = null;
    };
  },
};

export default dialog;
