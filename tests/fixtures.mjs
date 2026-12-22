/** A plain opponent, weak to Frost and resisting Arcane. */
export const enemy = (over = {}) => ({
  id: 'bandit', name: 'Bandit', tier: 'normal', act: 0, traits: [], isBoss: false,
  maxHp: 100, weakness: 'frost', resistance: 'arcane', rewardGold: 5, art: '', ...over,
});
