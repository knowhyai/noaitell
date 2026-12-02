// One-click samples. Each carries real Unicode characters and exercises rules the engine actually has.
export interface Example { id: string; label: string; title: string; text: string; }

export const examples: Example[] = [
  {
    id: 'chatgpt',
    label: 'Hidden spaces & dashes',
    title: 'Chatbot-style copy with zero-width spaces, a narrow no-break space, em dashes, a tracked link and formulaic openers.',
    text: "It's important to note that good writing isn't just about following rules\u200B — it's about connecting with your reader. In today's fast-paced digital landscape, clarity matters more than ever. As Dr.\u202FEvans puts it, less is usually more…\n\nLet's dive into three principles\u200B: keep sentences short, choose plain words, and read your draft aloud\u200B — then cut what you don't need. Whether you're drafting an email\u200B or polishing a report, the same rules apply.\n\nRead more in our [style guide](https://example.com/style?utm_source=chatgpt.com&utm_medium=copy&id=7). [1]",
  },
  {
    id: 'stress',
    label: 'Zero-width stress test',
    title: 'Zero-width spaces inside words, soft hyphens, word joiners, directional marks, the documented Microsoft sequence, and emoji that must survive.',
    text: "\uFEFFZero-width stress test\u200B\n\nThe q\u200Buick\u200B brown fo\u200bx jumps over the lazy d\u200bog. Some tools sprinkle zero-width spaces between l\u200bett\u200bers, hide soft hyphens inside words like doc\u00adu\u00adment, and place\u2060 word\u2060 joiners\u2060 before spaces. A few copies carry directional marks like \u200ethis one\u200f, a narrow no-break space in 10\u202fAM and a no-break space in 100\u00a0kg.\n\nEmoji must survive cleaning: the 👩🏽‍💻 developer ships ❤️‍🔥 features, and Persian text such as می\u200cروم keeps its joiner.\n\nMicrosoft's documented sequence appears right here:\u200b\u034f\u2060\u200b End of sample.",
  },
  {
    id: 'typography',
    label: 'Curly quotes & mixed typography',
    title: 'Curly quotes, dashes and an ellipsis in English, Chinese patterns that are not penalized for punctuation, unusual spaces and Markdown residue.',
    text: "“Can we talk?” she asked. “It's already… late — and the train leaves at 10\u00a0pm.”\n\n他还说：“这不仅仅是技术问题，更是一个沟通问题。” 随着人工智能的不断发展，越来越多的团队开始使用这些工具。值得注意的是，效率提升的同时，风险也在积累\u200b。\n\nHere's the short list:\n- “keep it simple”\n-   mind the\u2003spacing\n-   **avoid over-formatting**\n\nSee the [project page](https://example.com/project?utm_source=newsletter&id=3) for details. 【†source】",
  },
];
