const stages = ['需求梳理','任务分配','代码编写','方案讨论','代码复核','问题排查','协作沟通','进度管理','结果确认','经验整理','计划调整','日常维护'];
export const hollow = ['ZCode 怎样让日常开发更顺畅', ...stages.map(stage =>
  `谈到${stage}，很多人会把注意力放在工作能否顺畅地推进上。事情越多，越需要把当前的安排理清楚，让接下来的工作有条理地进行。关键在于把流程优化放在平时，让每个环节都能顺着前面的安排往下走。流程越顺畅，大家就越容易把注意力留给手头的事情。这样看来，效率提升和日常安排之间有着很密切的关系。想让${stage}变得更轻松，就要让各个环节配合得更顺畅。说到底，把该理顺的地方理顺了，后面的事情自然就容易推进，工作也会更加有条理。`)].join('\n\n');
export const groundedZh = stages.map((stage, i) =>
  `我实测了${stage}环节的等待时间。周五下午，值班同事把笔记本搬到会议室，接上投影后才发现，Cloudflare 的预览页还在显示旧的订单状态。我们让 Playwright 分别打开普通窗口和隐私窗口，保留控制台输出，再把页面上的流水号同 Waffo 回调记录逐条核对。第 ${i+1} 轮有 ${i+2} 次刷新慢了 ${i+3} 秒。我认为先留存原始日志非常重要，否则一旦清掉缓存，就很难解释为什么两扇窗口看到的结果不同。下次交班时我会把浏览器版本也记进表格。`).join('\n\n');
export const groundedEn = stages.map((_, i) =>
  `I tested the Cloudflare preview with Playwright on build ${i+30}. The Waffo callback arrived ${i+1} seconds before the receipt appeared in the other window. Keeping the original trace was very important because the retry changed the order shown on the screen. I prefer to compare both timestamps before clearing the cache.`).join('\n\n');
