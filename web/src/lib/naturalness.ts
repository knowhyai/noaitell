const dimensions = {
  directness: { label: 'Directness', zh: '直白度', tip: 'Lead with the point and remove stock lead-ins.', tipZh: '直接写结论，删去模板化铺垫。' },
  rhythm: { label: 'Rhythm', zh: '句式节奏', tip: 'Vary repeated sentence lengths and list patterns where it aids comprehension.', tipZh: '在有助阅读的地方调整同长句与机械排比。' },
  specificity: { label: 'Specificity', zh: '具体度', tip: 'Name the action, result, or subject using details already in the draft.', tipZh: '用稿件已有的细节写清动作、结果或对象。' },
  structure: { label: 'Structure', zh: '骨架自然度', tip: 'Keep contrasts, steps, and endings that serve the argument.', tipZh: '只保留对论述有作用的对比、步骤与结尾。' },
  cleanliness: { label: 'Cleanliness', zh: '格式洁净度', tip: 'Review stray invisible characters and formatting artifacts.', tipZh: '检查意外混入的隐形字符与格式残留。' },
} as const;

type Dimension = keyof typeof dimensions;
export type Naturalness = ReturnType<typeof summarizeNaturalness>;

export function summarizeNaturalness(penalties: Record<Dimension, number>, hasProse: boolean) {
  return (Object.keys(dimensions) as Dimension[]).map(id => ({
    id, ...dimensions[id],
    score: hasProse || (id === 'cleanliness' && penalties[id] > 0) ? Math.max(0, Math.round(100 - penalties[id])) : null,
  }));
}
