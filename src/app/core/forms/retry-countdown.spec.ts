import { TestBed } from '@angular/core/testing';
import { createRetryCountdown } from './retry-countdown';

describe('createRetryCountdown', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function setup() {
    return TestBed.runInInjectionContext(() => createRetryCountdown());
  }

  it('is idle before it is started', () => {
    const countdown = setup();

    expect(countdown.remaining()).toBe(0);
    expect(countdown.active()).toBe(false);
  });

  it('starts at the given number of seconds and becomes active', () => {
    const countdown = setup();

    countdown.start(3);

    expect(countdown.remaining()).toBe(3);
    expect(countdown.active()).toBe(true);
  });

  it('counts down one second at a time until it reaches zero and then goes inactive', () => {
    const countdown = setup();
    countdown.start(3);

    vi.advanceTimersByTime(1000);
    expect(countdown.remaining()).toBe(2);
    vi.advanceTimersByTime(1000);
    expect(countdown.remaining()).toBe(1);
    expect(countdown.active()).toBe(true);
    vi.advanceTimersByTime(1000);

    expect(countdown.remaining()).toBe(0);
    expect(countdown.active()).toBe(false);
  });

  it('does not go below zero or keep ticking after it finished', () => {
    const countdown = setup();
    countdown.start(1);

    vi.advanceTimersByTime(5000);

    expect(countdown.remaining()).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('restarts from the new value when started again while running', () => {
    const countdown = setup();
    countdown.start(10);
    vi.advanceTimersByTime(4000);

    countdown.start(5);
    expect(countdown.remaining()).toBe(5);
    vi.advanceTimersByTime(1000);

    expect(countdown.remaining()).toBe(4);
  });

  it('stays idle when started with zero seconds', () => {
    const countdown = setup();

    countdown.start(0);

    expect(countdown.remaining()).toBe(0);
    expect(countdown.active()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('releases its timer when the owning injector is destroyed', () => {
    const countdown = setup();
    countdown.start(30);
    expect(vi.getTimerCount()).toBeGreaterThan(0);

    TestBed.resetTestingModule();

    expect(vi.getTimerCount()).toBe(0);
  });
});
