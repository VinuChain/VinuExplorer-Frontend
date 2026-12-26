interface Limits {
  // tasks that run at the same time
  max: number;
  // how long a task waits for its turn, in milliseconds
  maxWait: number;
}

export class BusyError extends Error {
  constructor() {
    super('Too many tasks are running');
    this.name = 'BusyError';
  }
}

// Runs a limited number of tasks at once. The others wait in line until a running one ends, their time is up or their signal aborts.
export default function createLimiter({ max, maxWait }: Limits) {
  let running = 0;
  const line = new Set<() => void>();

  function waitForTurn(signal: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
      const leave = (settle: () => void) => {
        line.delete(start);
        clearTimeout(timer);
        signal.removeEventListener('abort', handleAbort);
        settle();
      };
      const start = () => leave(resolve);
      const handleAbort = () => leave(() => reject(signal.reason));
      const timer = setTimeout(() => leave(() => reject(new BusyError())), maxWait);

      signal.addEventListener('abort', handleAbort);
      line.add(start);
    });
  }

  function endTurn() {
    const [ next ] = line;

    // the next task takes over the turn
    if (next) {
      next();
    } else {
      running--;
    }
  }

  return async function run<T>(task: () => Promise<T>, signal: AbortSignal): Promise<T> {
    signal.throwIfAborted();

    if (running < max) {
      running++;
    } else {
      await waitForTurn(signal);
    }

    try {
      return await task();
    } finally {
      endTurn();
    }
  };
}
