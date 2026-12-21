/**
 * One run per thread (ASK-ARCH-11): a spoken turn that arrives while Kora is
 * still answering must wait for that run to stop before it can be sent
 * (ASK-VOICE-30). Turns are kept in the order they were said and sent one at a time.
 */
export type Turn = { turnId: string; text: string };

export class TurnGate {
  private waiting: Turn[] = [];
  private readonly send: (turn: Turn) => void;
  private readonly stopRun: () => void;
  private readonly isRunning: () => boolean;

  constructor(send: (turn: Turn) => void, stopRun: () => void, isRunning: () => boolean) {
    this.send = send;
    this.stopRun = stopRun;
    this.isRunning = isRunning;
  }

  /** A finished spoken turn. Stops a run in progress first. */
  arrive(turn: Turn) {
    this.waiting.push(turn);
    if (this.isRunning()) this.stopRun();
    else this.drain();
  }

  /** The run has ended. Call from the run-finished event. */
  runEnded() {
    this.drain();
  }

  private drain() {
    // Only the newest thing said matters: an older, unsent turn was talked over.
    const latest = this.waiting.at(-1);
    this.waiting = [];
    if (latest) this.send(latest);
  }
}
