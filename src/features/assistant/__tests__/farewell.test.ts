import { FAREWELL_LIMIT_MS, untilFarewellSpoken } from '../voice/farewell';

/** A clock the test moves by waiting, so no real time passes. */
async function endsAt(speakingAt: (ms: number) => boolean): Promise<number> {
  let time = 0;
  const now = () => time;
  const wait = async (ms: number) => {
    time += ms;
  };
  await untilFarewellSpoken(() => speakingAt(time), now, wait);
  return time;
}

describe('untilFarewellSpoken', () => {
  it('closes soon after the goodbye has been spoken', async () => {
    // The last poll that heard Kora is at 1,900 ms; then 700 ms of quiet.
    const ended = await endsAt((ms) => ms >= 500 && ms < 2000);
    expect(ended).toBeGreaterThanOrEqual(2500);
    expect(ended).toBeLessThan(3000);
  });

  it('does not close in the middle of the goodbye', async () => {
    expect(await endsAt((ms) => ms >= 500 && ms < 6000)).toBeGreaterThanOrEqual(6000);
  });

  it('closes when no goodbye ever starts', async () => {
    const ended = await endsAt(() => false);
    expect(ended).toBeGreaterThanOrEqual(3000);
    expect(ended).toBeLessThan(3500);
  });

  it('never waits longer than the limit', async () => {
    const ended = await endsAt(() => true);
    expect(ended).toBeGreaterThanOrEqual(FAREWELL_LIMIT_MS);
    expect(ended).toBeLessThan(FAREWELL_LIMIT_MS + 200);
  });
});
