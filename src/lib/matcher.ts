import type {
  ConfidenceTier,
  KnowledgeItem,
  MatchExplanation,
  ReceptionRule,
  RuleActionType,
  ServiceCategory,
} from '../types/models';

const STOP_WORDS = new Set([
  'the', 'is', 'are', 'a', 'an', 'to', 'for', 'of', 'in', 'on', 'at', 'by', 'with',
  'and', 'or', 'my', 'your', 'can', 'could', 'would', 'please', 'need', 'want', 'tell',
  'me', 'you', 'i', 'we', 'do', 'does', 'have', 'has', 'hi', 'hello', 'hey', 'sir',
  'madam', 'about', 'what', 'when', 'where', 'how', 'if', 'it', 'that', 'this', 'be',
]);

export function tokenizeText(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

export function normalizePhrase(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function classifyConfidence(score: number): ConfidenceTier {
  if (score >= 70) return 'High';
  if (score >= 42) return 'Medium';
  if (score >= 18) return 'Low';
  return 'Unmatched';
}

export interface MatchResult {
  suggestedAnswer: string;
  explanation: MatchExplanation;
  matchedRule?: ReceptionRule;
  matchedKnowledge?: KnowledgeItem;
}

/**
 * Transparent, 100% deterministic local rule + FAQ matching engine.
 * NO external AI, LLM, or network calls.
 *
 * Score formula (capped at 100):
 *  - Rule keyword hits: up to 55 pts (ratio of matched rule keywords × 55, minimum 20 pts for 1st hit)
 *  - Exact phrase bonus: +20 pts if a multi-word keyword appears verbatim in input
 *  - Priority bonus: max(0, 15 - (priority - 1) * 3) pts (higher priority rule breaks ties cleanly)
 *  - Knowledge FAQ boost: +10 pts if linked/matching active FAQ shares ≥ 2 tokens
 */
export function runLocalMatcher(
  inputText: string,
  rules: ReceptionRule[],
  knowledge: KnowledgeItem[],
  branchId?: string,
  autoEscalationThreshold = 42,
): MatchResult {
  const normalizedInput = normalizePhrase(inputText);
  const inputTokens = new Set(tokenizeText(inputText));

  const activeRules = rules
    .filter((r) => !r.archived && r.active)
    .sort((a, b) => a.priority - b.priority);

  const activeKnowledge = knowledge.filter(
    (k) => !k.archived && k.active && (!branchId || branchId === 'all' || k.locationId === 'all' || k.locationId === branchId),
  );

  let bestRule: ReceptionRule | undefined;
  let bestRuleScore = 0;
  let bestRuleMatchedKeywords: string[] = [];
  let bestRulePhraseBonus = 0;
  let bestRulePriorityBonus = 0;
  let bestRuleCoverage = 0;

  for (const rule of activeRules) {
    const cleanKeywords = rule.keywords.map((k) => normalizePhrase(k)).filter(Boolean);
    if (cleanKeywords.length === 0) continue;

    const matched: string[] = [];
    let exactPhraseBonus = 0;

    for (const kw of cleanKeywords) {
      if (kw.includes(' ')) {
        if (normalizedInput.includes(kw)) {
          matched.push(kw);
          exactPhraseBonus = 20;
        }
      } else if (inputTokens.has(kw) || normalizedInput.includes(kw)) {
        matched.push(kw);
      }
    }

    if (matched.length === 0) continue;

    const coverage = matched.length / cleanKeywords.length;
    const baseKwPoints = Math.min(60, Math.round(28 + (matched.length - 1) * 18 + coverage * 20));
    const priorityBonus = Math.max(0, 15 - (rule.priority - 1) * 3);
    const total = Math.min(90, baseKwPoints + exactPhraseBonus + priorityBonus);

    if (total > bestRuleScore || (total === bestRuleScore && rule.priority < (bestRule?.priority ?? 999))) {
      bestRule = rule;
      bestRuleScore = total;
      bestRuleMatchedKeywords = matched;
      bestRulePhraseBonus = exactPhraseBonus;
      bestRulePriorityBonus = priorityBonus;
      bestRuleCoverage = Math.round(coverage * 100);
    }
  }

  // Find best matching active Knowledge FAQ
  let bestFaq: KnowledgeItem | undefined;
  let bestFaqTokensMatched: string[] = [];
  let bestFaqScore = 0;

  // Prefer explicitly linked FAQ if rule won
  if (bestRule?.linkedKnowledgeId) {
    bestFaq = activeKnowledge.find((k) => k.id === bestRule!.linkedKnowledgeId);
  }

  for (const item of activeKnowledge) {
    const faqTokens = new Set([
      ...tokenizeText(item.question),
      ...item.keywords.flatMap((k) => tokenizeText(k)),
    ]);
    const hits = Array.from(inputTokens).filter((t) => faqTokens.has(t));
    if (hits.length === 0) continue;
    const score = Math.min(82, Math.round((hits.length / Math.max(2, Math.min(6, faqTokens.size))) * 70) + hits.length * 4);
    if (score > bestFaqScore) {
      bestFaqScore = score;
      if (!bestRule?.linkedKnowledgeId || score > 50) {
        bestFaq = item;
        bestFaqTokensMatched = hits;
      }
    }
  }

  let finalScore = 0;
  let matchedKeywords: string[] = [];
  let exactPhraseBonus = 0;
  let priorityBonus = 0;
  let coveragePct = 0;
  let suggestedAnswer = '';
  let recommendedAction: RuleActionType = 'escalate_human';
  let detectedCategory: ServiceCategory | 'General' = 'General';
  let formulaSummary = '';

  if (bestRule) {
    const faqBoost = bestFaq && bestFaqScore >= 20 ? 10 : 0;
    finalScore = Math.min(99, bestRuleScore + faqBoost);
    matchedKeywords = bestRuleMatchedKeywords;
    exactPhraseBonus = bestRulePhraseBonus;
    priorityBonus = bestRulePriorityBonus;
    coveragePct = bestRuleCoverage;
    suggestedAnswer = bestRule.suggestedAnswer || bestFaq?.answer || '';
    recommendedAction = finalScore < autoEscalationThreshold ? 'escalate_human' : bestRule.action;
    detectedCategory = bestRule.category;
    formulaSummary = `Rule keyword match (${bestRuleCoverage}% coverage, ${matchedKeywords.length} hit${matchedKeywords.length > 1 ? 's' : ''}) + phrase bonus (${exactPhraseBonus} pts) + priority #${bestRule.priority} bonus (${priorityBonus} pts) + FAQ boost (${faqBoost} pts) = ${finalScore}/100 [Simulated / local deterministic rule]`;
  } else if (bestFaq && bestFaqScore >= 22) {
    finalScore = bestFaqScore;
    matchedKeywords = bestFaqTokensMatched;
    coveragePct = Math.round((bestFaqTokensMatched.length / Math.max(1, inputTokens.size)) * 100);
    suggestedAnswer = bestFaq.answer;
    recommendedAction = finalScore >= 60 ? 'auto_draft' : 'escalate_human';
    detectedCategory = bestFaq.serviceCategory;
    formulaSummary = `Direct Business Knowledge FAQ token match (${matchedKeywords.length} shared token${matchedKeywords.length > 1 ? 's' : ''}) = ${finalScore}/100 [Simulated / local keyword match, no rule triggered]`;
  } else {
    finalScore = 12;
    suggestedAnswer =
      'Thank you for contacting our desk. I could not find a high-confidence local FAQ or rule for this request. Please capture the caller’s phone number and escalate this message to a staff member for manual follow-up.';
    recommendedAction = 'escalate_human';
    detectedCategory = 'General';
    formulaSummary = `No active rule keywords matched and fewer than 2 FAQ tokens overlapped. Assigned baseline fallback score 12/100 → Escalation recommended [Simulated / local demo]`;
  }

  const label = classifyConfidence(finalScore);
  // Transparent simulated response time estimate (local rule execution vs human handoff)
  const simulatedResponseSec =
    label === 'High' ? 12 : label === 'Medium' ? 28 : label === 'Low' ? 75 : 140;

  return {
    suggestedAnswer,
    matchedRule: bestRule,
    matchedKnowledge: bestFaq,
    explanation: {
      score: finalScore,
      label,
      matchedRuleId: bestRule?.id,
      matchedRuleName: bestRule?.ruleName,
      matchedKnowledgeId: bestFaq?.id,
      matchedKnowledgeQuestion: bestFaq?.question,
      matchedKeywords,
      exactPhraseBonus,
      priorityBonus,
      keywordCoveragePct: coveragePct,
      formulaSummary,
      recommendedAction,
      detectedCategory,
      simulatedResponseSec,
    },
  };
}
