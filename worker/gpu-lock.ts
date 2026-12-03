/** Consecutive compatible turns may share the GPU. An incompatible waiter closes the current group. */
export class VerrouGpu {
  private active = 0;
  private group: string | null = null;
  private readonly queue: Array<{ group: string | null; enter: () => void }> = [];

  private admit(): void {
    while (this.queue.length) {
      const next = this.queue[0]!;
      if (this.active && (next.group === null || next.group !== this.group)) return;
      this.queue.shift();
      this.active += 1;
      this.group = next.group;
      next.enter();
    }
  }

  async avec<T>(exclusive: boolean, work: () => Promise<T>, group: string | null = null): Promise<T> {
    await new Promise<void>((enter) => {
      this.queue.push({ group: exclusive ? group : "shared", enter });
      this.admit();
    });
    try {
      return await work();
    } finally {
      this.active -= 1;
      this.admit();
    }
  }
}
