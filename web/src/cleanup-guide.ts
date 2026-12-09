import { clarifyCleanupGoal, type CleanupGoal } from './lib/cleanup-goal';

export type GuideState = { open?: boolean; step?: number; answers?: CleanupGoal };
type Plan = ReturnType<typeof clarifyCleanupGoal>;

export function bindCleanupGuide(slot: HTMLElement, state: GuideState, apply: (plan: Plan) => void) {
  const guide = document.createElement('details');
  guide.className = 'cleanup-guide';
  guide.open = state.open ?? false;
  guide.innerHTML = '<summary>Not sure? 3-step guide</summary><div class="cleanup-guide-body"></div>';
  slot.replaceChildren(guide);
  const body = guide.querySelector<HTMLElement>('.cleanup-guide-body')!;
  guide.addEventListener('toggle', () => { state.open = guide.open; });

  function render(focus = false) {
    const step = state.step ?? 0;
    const plan = clarifyCleanupGoal(state.answers);
    const question = plan.questions[step];
    const input = document.createElement('select');
    input.id = 'cleanup-guide-answer';
    for (const { label, value } of question.choices) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = label;
      input.append(option);
    }
    const field = question.field as keyof CleanupGoal;
    input.value = state.answers?.[field] ?? question.default;
    const label = document.createElement('label');
    label.htmlFor = input.id;
    label.textContent = `${step + 1} of 3 · ${question.question}`;
    const actions = document.createElement('div');
    actions.className = 'cleanup-guide-actions';
    const save = () => { state.answers = { ...state.answers, [field]: input.value }; };
    input.addEventListener('change', save);
    function addButton(text: string, click: () => void) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = text;
      button.addEventListener('click', click);
      actions.append(button);
    }
    if (step > 0) addButton('Back', () => { state.step = step - 1; render(true); });
    addButton(step === 2 ? 'Apply settings' : 'Next', () => {
      if (step < 2) {
        state.step = step + 1;
        render(true);
      } else {
        const finalPlan = clarifyCleanupGoal(state.answers);
        state.step = 0;
        state.open = false;
        guide.open = false;
        render();
        apply(finalPlan);
        if (guide.isConnected && guide.contains(document.activeElement)) guide.querySelector('summary')?.focus();
      }
    });
    body.replaceChildren(label, input, actions);
    if (focus) input.focus();
  }
  render();
}
