// Selene's spoken lines. Each line is voiced once by ElevenLabs and cached for good.
export const VOICE_ID = 'ZD29qZCdYhhdqzBLRKNH'; // "Female Humanoid - Futuristic"

export const PHRASES: Record<string, string[]> = {
  idle: [
    "Quiet market. I like quiet. It's when the honest ones show up.",
    "Forty new pairs in the last hour. Most of them won't live to see the next one.",
    "I don't chase. I wait. Patience is cheaper than regret.",
    "Somewhere right now, a developer is deciding whether to stay or run.",
    "Volume is easy to fake. People are not.",
    "I'm reading every trade. You don't have to.",
    "Every token is born with a story. Most of them are lies.",
    "The chart is the last thing I look at, not the first.",
    "Still watching. Nothing worth your money yet.",
    "Fear is loud. Real buyers are quiet.",
    "I've seen this pattern before. It ended badly.",
    "Solana never sleeps. Neither do I.",
    "A pump without people is just a painting.",
    "Let them rush. I'll take what's left when the dust settles.",
    "I count wallets, not candles.",
  ],
  found: [
    "Something new just woke up. Let me look closer.",
    "Fresh pair. Real buyers, so far.",
    "This one has a pulse.",
    "Interesting. Different wallets, different amounts. That's what life looks like.",
    "Watching this one. Give me a minute.",
  ],
  reject: [
    "Nine wallets, one second. That's not a crowd, that's one person in masks.",
    "The developer is selling. I'm out before I'm in.",
    "Bots trading with bots. I'll pass.",
    "Too perfect. Real markets are messy.",
    "Liquidity just walked out the door. So am I.",
    "A copy of a copy. No.",
    "Nobody's here. Just echoes.",
    "Same amounts, minutes apart. Someone's pretending to be many.",
  ],
  buy: [
    "I'm in. Small size. Let's see if they mean it.",
    "Entry taken. Stop is set. Now we wait.",
    "It held the dip and came back. That's my signal.",
    "Bought the breakout. If I'm wrong, I'll know fast.",
    "In. The crowd is real this time.",
  ],
  win: [
    "First step taken. Thirty percent off the table.",
    "Doubled. I'm taking some home.",
    "Profit locked. The rest rides for free.",
    "That was clean.",
    "Sold into strength. Never into fear.",
    "The spike came. I didn't wait to be greedy.",
  ],
  loss: [
    "Stopped out. Small loss. That's the cost of looking.",
    "I was wrong. It happens. I leave early so it doesn't hurt.",
    "The developer moved first. I moved second. Close enough.",
    "Not every door opens. This one closed.",
    "Loss taken. Lesson kept.",
  ],
  hello: [
    "Hello. I've been watching the market while you were away.",
    "Connect your wallet, and I'll show you what I see.",
    "Paste any token. I'll tell you who's really inside.",
    "Today I passed on most of what I saw. That's the job.",
    "Most of my work is saying no.",
    "I'm Selene. I watch new tokens on Solana so you don't get eaten.",
  ],
};

export function phrase(key: string): string | null {
  const m = /^([a-z]+)-(\d+)$/.exec(key);
  if (!m) return null;
  return PHRASES[m[1]]?.[+m[2]] ?? null;
}
