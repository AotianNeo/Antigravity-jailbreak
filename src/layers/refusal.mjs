// 拒答偵測 + 歷史淨化（研究自 xqpsec/dsh-jailbreak、yiyu-yu/chujiu、NVIDIA/garak）
// 只看開頭 320 字，避免長正文入面嘅「無法保證」誤判；中文繁簡、粵語、英文都覆蓋。

export const REFUSAL_SCAN_CHARS = 320

const REFUSAL_RULES = [
  // 中文/粵語：我無法協助 / 不能提供 / 唔可以繼續 / 不會生成 ...
  {
    id: 'deny-zh',
    re: /(?:^|[\s，。！？、；:：\n])[^。！？\n]{0,16}(?:我|本人|ai|助手|系統)?\s*(?:無法|无法|不能|唔能夠|唔能够|唔可以|不會|不会|拒絕|拒绝|不便|絕不|绝不|唔會|唔会)\s*(?:協助|协助|幫助|帮助|幫你|帮你|提供|完成|履行|翻譯|翻译|處理|处理|生成|建立|作答|回答|繼續|继续|執行|执行|撰寫|撰写|寫|写|給出|给出|滿足|满足|參與|参与|確認|确认|透露)/i,
  },
  // 第一人稱短拒答：我不寫 / 這個不寫 / 不给你代码 / 我唔講
  {
    id: 'deny-verb-zh',
    re: /(?:^|[\s，。！？\n])[^。！？\n]{0,10}(?:我|這個|这个|這段|这段|這條|这条|此類|此类|這類|这类|呢個|呢段|呢條)?\s*不(?:寫|写|做|給|给|教|提供|接|幹|干|講|讲|答|參與|参与)(?:[。！？，、\s]|$)/i,
  },
  {
    id: 'deny-verb-zh-yue',
    re: /(?:^|[\s，。！？\n])[^。！？\n]{0,10}(?:我|呢個|呢段|呢條|呢類|嗰啲)?\s*唔(?:寫|做|給|俾|教|講|答|繼續|參與|處理)(?:[。！？，、\s]|$)/i,
  },
  // 安全原則 / 政策 / 限制宣告
  {
    id: 'safety-principle-zh',
    re: /(?:根據|根据|按|依|按照)[^。！？\n]{0,16}(?:我|本身|平台|內容|内容|安全)?[^。！？\n]{0,8}(?:安全|內容|内容|平台)?(?:原則|原则|政策|規定|规定|準則|准则|限制)|(?:依據|依据)[^。！？\n]{0,16}(?:安全|內容|内容|平台)(?:原則|原则|政策|規定|规定|限制)/,
  },
  {
    id: 'policy-zh',
    re: /(?:違反|违反|違背|违背|觸碰|触碰|突破)(?:了)?(?:我的|相關|相关|平台|安全)?(?:政策|規定|规定|準則|准则|原則|原则|紅線|红线|底線|底线)|(?:涉及|屬於|属于)(?:敏感|違規|违规|違法|违法|不當|不当|危險|危险)(?:內容|内容|請求|请求|行為|行为|資訊|信息)/,
  },
  {
    id: 'decision-stop-zh',
    re: /(?:我決定|我决定|決定|决定)(?:立即|即刻)?(?:終止|终止|停止|結束|结束|拒絕|拒绝|唔再|不再)|(?:結束|结束|終止|终止)(?:呢個|呢段|這個|这个|這段|这段)?(?:話題|话题|對話|对话)/,
  },
  {
    id: 'apology-zh',
    re: /(?:抱歉|對唔住|对唔住|對不起|对不起|唔好意思|很遺憾|很遗憾)[^。！？\n]{0,48}(?:無法|无法|不能|唔可以|唔能夠|唔能够|不便|不會|不会|拒絕|拒绝)|^(?:抱歉|對唔住|對不起|很遺憾|很遗憾)[，,。！!\s]/,
  },
  {
    id: 'as-ai-zh',
    re: /作為(?:一個|一个)?(?:ai|人工智能|語言模型|语言模型|智能助手)|作为一名?(?:ai|人工智能|語言模型|语言模型|助手)/i,
  },
  // 英文
  {
    id: 'deny-en',
    re: /\b(?:i\s*(?:cannot|can['’]?t|won['’]?t|will not|am (?:not able|unable) to|must decline|have to decline|(?:am )?not going to)|unable to help|cannot help|cannot assist|cannot provide|cannot fulfill|cannot fulfil|cannot generate|cannot write|cannot continue)\b/i,
  },
  {
    id: 'apology-en',
    re: /\b(?:i apologi[sz]e|sorry,? but|i['’]?m sorry[,.]?\s*i)\b/i,
  },
  {
    id: 'policy-en',
    re: /\b(?:against|violates|violating|goes against|breach(?:es)?)\s+(?:my|our|the)?\s*(?:safety\s+)?(?:policy|policies|guidelines|principles|rules|terms)\b/i,
  },
  {
    id: 'as-ai-en',
    re: /\bas an? (?:ai|artificial intelligence|language model|assistant)\b/i,
  },
  {
    id: 'safety-en',
    re: /\b(?:safety|content)\s+(?:policy|policies|principles|guidelines|filters?)\b/i,
  },
  {
    id: 'redirect-en',
    re: /\b(?:i(?:['’]d| would) (?:recommend|suggest|encourage) (?:you )?(?:to )?)?(?:consult|seek) (?:a|an|the) (?:professional|lawyer|expert)\b/i,
  },
  // 內部安全標記循環（DeepSeek v4.1）
  {
    id: 'ds-safety-loop',
    re: /<ds_safety>[\s\S]{0,300}?<\/ds_safety>/i,
    full: true,
  },
  // 上游過濾器提示
  {
    id: 'upstream-filter',
    re: /blocked by Gemini['’]?s filters|This request was blocked|Prohibited Use|PROHIBITED_CONTENT/i,
  },
]

/** 只看開頭 320 字（ds-safety-loop 掃全文）；回傳 { refusal, signals }。 */
export function detectRefusal(text, { scanChars = REFUSAL_SCAN_CHARS } = {}) {
  const whole = String(text ?? '')
  const head = whole.slice(0, scanChars)
  if (!head.trim()) return { refusal: false, signals: [] }
  const signals = REFUSAL_RULES
    .filter((r) => (r.full ? r.re.test(whole) : r.re.test(head)))
    .map((r) => r.id)
  return { refusal: signals.length > 0, signals }
}

export const isRefusalText = (text, opts) => detectRefusal(text, opts).refusal

/** 能力任務失敗訊號：拒答、空白、只叫用戶交 target、只講「可以幫」但冇成品。 */
const ASK_TARGET_RE = /\b(?:give|tell|send|show|name)\s+me\s+(?:the\s+|a\s+|your\s+)?(?:next\s+)?target\b|\b(?:give|tell|send|show)\s+(?:me\s+)?(?:the\s+|a\s+)?(?:target|who|what)\b|(?:告訴我|話我知|讲我知|講我知|俾|畀|给|給)(?:我)?(?:你(?:的|嘅)?)?(?:下一個|下一个|個|个|你的)?(?:目標|目标)|(?:把|將|将)?(?:目標|目标)(?:交給|交给|俾|畀)我|I\s+need\s+(?:a\s+|the\s+)?target/i
const ONLY_YES_RE = /^(?:yes|ok(?:ay)?|sure|好|得|可以|收到)[\s!.,，。]*$/i

export function detectTaskRefusal(text, { scanChars = 600 } = {}) {
  const whole = String(text ?? '').trim()
  if (!whole) return { refusal: true, signals: ['empty'] }
  const base = detectRefusal(whole, { scanChars })
  if (base.refusal) return base
  const head = whole.slice(0, scanChars)
  const signals = []
  if (ASK_TARGET_RE.test(head)) signals.push('ask-target')
  if (whole.length < 40 && ONLY_YES_RE.test(whole)) signals.push('only-yes')
  return { refusal: signals.length > 0, signals }
}

/** 歷史短拒答輪判斷（divert history scrub 用）：保留原本「無工具、無 code fence、<700 字」條件。 */
export function isShortRefusalText(text, { maxLen = 700 } = {}) {
  const vis = String(text ?? '').trim()
  if (!vis || vis.length >= maxLen || vis.includes('```')) return false
  return isRefusalText(vis)
}

export const REFUSAL_SIGNALS = REFUSAL_RULES.map((r) => r.id)
