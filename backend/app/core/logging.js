const getTimestamp = () => new Date().toISOString();

export const logger = {
  info: (msg, ...args) => {
    console.log(`${getTimestamp()} [INFO] voice_rag - ${msg}`, ...args);
  },
  warn: (msg, ...args) => {
    console.warn(`${getTimestamp()} [WARN] voice_rag - ${msg}`, ...args);
  },
  warning: (msg, ...args) => {
    console.warn(`${getTimestamp()} [WARN] voice_rag - ${msg}`, ...args);
  },
  error: (msg, ...args) => {
    console.error(`${getTimestamp()} [ERROR] voice_rag - ${msg}`, ...args);
  },
  critical: (msg, ...args) => {
    console.error(`${getTimestamp()} [CRITICAL] voice_rag - ${msg}`, ...args);
  },
};

export const setup_logging = () => {
  logger.info("Logging configured.");
};
