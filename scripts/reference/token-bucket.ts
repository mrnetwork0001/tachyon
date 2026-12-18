// Reference fix (verification only — never shown to lanes).
export interface Clock {
  now(): number;
}

export interface TokenBucketOptions {
  capacity: number;
  refillPerSecond: number;
  clock?: Clock;
  onConsume?: (cost: number) => Promise<void> | void;
}

const systemClock: Clock = { now: () => Date.now() };

export class TokenBucket {
  private tokens: number;
  private lastRefill: number;
  private readonly capacity: number;
  private readonly refillPerSecond: number;
  private readonly clock: Clock;
  private readonly onConsume?: (cost: number) => Promise<void> | void;

  constructor(options: TokenBucketOptions) {
    if (!(options.capacity > 0)) throw new RangeError("capacity must be positive");
    if (!(options.refillPerSecond > 0)) throw new RangeError("refillPerSecond must be positive");
    this.capacity = options.capacity;
    this.refillPerSecond = options.refillPerSecond;
    this.clock = options.clock ?? systemClock;
    this.onConsume = options.onConsume;
    this.tokens = options.capacity;
    this.lastRefill = this.clock.now();
  }

  private refill(): void {
    const now = this.clock.now();
    const elapsedSeconds = (now - this.lastRefill) / 1000;
    if (elapsedSeconds <= 0) return;
    this.tokens = Math.min(this.capacity, this.tokens + elapsedSeconds * this.refillPerSecond);
    this.lastRefill = now;
  }

  available(): number {
    this.refill();
    return Math.floor(this.tokens);
  }

  async acquire(cost = 1): Promise<boolean> {
    if (!(cost > 0) || cost > this.capacity) {
      throw new RangeError("cost must be in (0, capacity]");
    }
    this.refill();
    if (this.tokens < cost) return false;
    this.tokens -= cost; // commit synchronously, before yielding
    await this.onConsume?.(cost);
    return true;
  }
}
