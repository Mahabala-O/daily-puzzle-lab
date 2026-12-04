/** What a round's view gets from the game shell. */
export interface RoundCtx {
  /** Where the round draws its puzzle. */
  stage: HTMLElement;
  /** The side panel: the round's inputs until it is finished. */
  controls: HTMLElement;
  /** Save the answer and show the score; the view runs its own reveal. */
  finish(answer: number | number[], score: number, detail: string): void;
  /** Bag round only: tokens already drawn today, and a way to save more. */
  bagDraws: number;
  saveBagDraws(n: number): void;
}

export interface RoundView {
  /** One sentence telling the player what to do. */
  ask: string;
  /** How the score works, in a few words. */
  scoring: string;
  mount(ctx: RoundCtx): void;
}
