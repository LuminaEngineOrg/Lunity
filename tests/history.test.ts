import { describe, expect, it } from 'vitest';
import { CommandHistory } from '../src/core/history';

describe('CommandHistory', () => {
  it('executes, undoes, redoes, and clears redo branch on new command', () => {
    const history = new CommandHistory(5);
    let value = 0;

    const add = (delta: number) => ({
      label: `Add ${delta}`,
      execute: () => {
        value += delta;
      },
      undo: () => {
        value -= delta;
      },
    });

    history.execute(add(10));
    history.execute(add(5));
    expect(value).toBe(15);
    expect(history.getSnapshot().undoLabel).toBe('Add 5');

    history.undo();
    expect(value).toBe(10);
    expect(history.getSnapshot().redoLabel).toBe('Add 5');

    history.redo();
    expect(value).toBe(15);

    history.undo();
    history.execute(add(2));
    expect(value).toBe(12);
    expect(history.getSnapshot().canRedo).toBe(false);
  });

  it('enforces max depth', () => {
    const history = new CommandHistory(2);
    let count = 0;
    for (let i = 0; i < 4; i++) {
      history.execute({
        label: `Op ${i}`,
        execute: () => {
          count += 1;
        },
        undo: () => {
          count -= 1;
        },
      });
    }
    expect(count).toBe(4);
    expect(history.getSnapshot().undoCount).toBe(2);
    history.undo();
    history.undo();
    expect(history.undo()).toBeNull();
    expect(count).toBe(2);
  });
});

