/**
 * Pure helper utilities for normalizing, filtering, sorting, simulating,
 * and transforming chart data across StudentPulse AI visualizations.
 */

export function classifySkillGap(gap) {
  const safeGap = Number.isFinite(Number(gap)) ? Math.max(0, Number(gap)) : 0;
  if (safeGap <= 15) return 'Strong';
  if (safeGap <= 35) return 'Developing';
  return 'Needs Improvement';
}

export function normalizeSkillComparisonItems(items = []) {
  if (!Array.isArray(items)) return [];
  return items
    .filter((item) => item && typeof item === 'object')
    .map((item, idx) => {
      const skillName = item.skill ?? item.skill_name ?? `Skill ${idx + 1}`;
      const studentScore = clampScore(item.studentScore ?? item.student_score ?? 0);
      const industryBenchmark = clampScore(item.industryBenchmark ?? item.industry_benchmark ?? 0);
      const rawGap =
        item.gap !== undefined && item.gap !== null
          ? Math.max(0, Number(item.gap) || 0)
          : Math.max(0, Math.round((industryBenchmark - studentScore) * 100) / 100);
      const classification = item.classification || classifySkillGap(rawGap);
      const coveredByCurriculum = Boolean(
        item.coveredByCurriculum ?? item.covered_by_curriculum ?? false
      );
      const importanceWeight =
        Number.isFinite(Number(item.importance_weight ?? item.importanceWeight)) &&
        Number(item.importance_weight ?? item.importanceWeight) > 0
          ? Number(item.importance_weight ?? item.importanceWeight)
          : 1;

      return {
        skillId: item.skill_id ?? item.skillId ?? skillName,
        skill: skillName,
        shortSkill: truncateLabel(skillName, 16),
        studentScore,
        industryBenchmark,
        gap: Math.round(rawGap * 10) / 10,
        classification,
        coveredByCurriculum,
        category: item.skill_category ?? item.category ?? '',
        importanceWeight,
        isCore: Boolean(item.is_core ?? item.isCore ?? false),
      };
    });
}

export function clampScore(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, Math.round(num * 10) / 10));
}

export function truncateLabel(label, maxLength = 18) {
  const text = String(label || '');
  if (text.length <= maxLength) return text;
  return `${text.slice(0, Math.max(1, maxLength - 1))}…`;
}

export function filterAndSortSkills(
  items = [],
  { filter = 'all', sortBy = 'default', limit = null, search = '' } = {}
) {
  if (!Array.isArray(items) || items.length === 0) return [];
  const normalizedSearch = String(search || '').trim().toLowerCase();

  let result = items.filter((item) => {
    if (normalizedSearch && !String(item.skill || '').toLowerCase().includes(normalizedSearch)) {
      return false;
    }
    if (filter === 'gaps') return item.gap > 0;
    if (filter === 'covered') return Boolean(item.coveredByCurriculum);
    if (filter === 'uncovered') return !item.coveredByCurriculum;
    if (filter === 'Strong' || filter === 'Developing' || filter === 'Needs Improvement') {
      return item.classification === filter;
    }
    return true;
  });

  if (sortBy !== 'default') {
    result = [...result].sort((a, b) => {
      if (sortBy === 'gap_desc') return b.gap - a.gap || a.skill.localeCompare(b.skill);
      if (sortBy === 'gap_asc') return a.gap - b.gap || a.skill.localeCompare(b.skill);
      if (sortBy === 'score_desc') return b.studentScore - a.studentScore || a.skill.localeCompare(b.skill);
      if (sortBy === 'score_asc') return a.studentScore - b.studentScore || a.skill.localeCompare(b.skill);
      if (sortBy === 'benchmark_desc') {
        return b.industryBenchmark - a.industryBenchmark || a.skill.localeCompare(b.skill);
      }
      if (sortBy === 'alpha') return a.skill.localeCompare(b.skill);
      return 0;
    });
  }

  if (Number.isInteger(limit) && limit > 0) {
    return result.slice(0, limit);
  }
  return result;
}

/**
 * Apply "what-if" simulated skill score overrides and recompute attainment readiness
 * using the same weighted benchmark attainment rule as the backend gap engine.
 */
export function simulateReadinessChange(items = [], overrides = {}) {
  if (!Array.isArray(items) || items.length === 0) {
    return {
      items: [],
      baselineReadiness: 0,
      simulatedReadiness: 0,
      delta: 0,
      overriddenCount: 0,
    };
  }

  let baseWeightedSum = 0;
  let simWeightedSum = 0;
  let totalWeight = 0;
  let overriddenCount = 0;

  const updatedItems = items.map((item) => {
    const bench = Math.max(1, item.industryBenchmark || 1);
    const weight = Math.max(0.1, item.importanceWeight || 1);
    const hasOverride = Object.prototype.hasOwnProperty.call(overrides, item.skill);
    const simulatedScore = hasOverride ? clampScore(overrides[item.skill]) : item.studentScore;
    if (hasOverride && simulatedScore !== item.studentScore) {
      overriddenCount += 1;
    }

    const baseAttainment = Math.min(100, (item.studentScore / bench) * 100);
    const simAttainment = Math.min(100, (simulatedScore / bench) * 100);

    baseWeightedSum += baseAttainment * weight;
    simWeightedSum += simAttainment * weight;
    totalWeight += weight;

    const simulatedGap = Math.max(0, Math.round((item.industryBenchmark - simulatedScore) * 10) / 10);
    return {
      ...item,
      simulatedScore,
      simulatedGap,
      simulatedClassification: classifySkillGap(simulatedGap),
      isSimulated: hasOverride && simulatedScore !== item.studentScore,
    };
  });

  const baselineReadiness = totalWeight > 0 ? Math.round((baseWeightedSum / totalWeight) * 10) / 10 : 0;
  const simulatedReadiness = totalWeight > 0 ? Math.round((simWeightedSum / totalWeight) * 10) / 10 : 0;

  return {
    items: updatedItems,
    baselineReadiness,
    simulatedReadiness,
    delta: Math.round((simulatedReadiness - baselineReadiness) * 10) / 10,
    overriddenCount,
  };
}

/**
 * Transform longitudinal per-skill progress series into a Recharts-friendly multi-line array
 * indexed by check-in step (`Check-in #1`, `Check-in #2`, ...).
 */
export function buildSkillTrajectoryData(skillProgress = [], selectedSkillIds = []) {
  if (!Array.isArray(skillProgress) || skillProgress.length === 0) return [];
  const selectedSet = new Set(
    (selectedSkillIds && selectedSkillIds.length > 0
      ? selectedSkillIds
      : skillProgress.slice(0, 4).map((s) => String(s.skill_id)))
  );

  const activeSeries = skillProgress.filter((s) => selectedSet.has(String(s.skill_id)));
  if (activeSeries.length === 0) return [];

  const maxPoints = Math.max(...activeSeries.map((s) => (Array.isArray(s.points) ? s.points.length : 0)), 0);
  if (maxPoints === 0) return [];

  const rows = [];
  for (let idx = 0; idx < maxPoints; idx += 1) {
    const row = {
      step: `Attempt #${idx + 1}`,
      index: idx + 1,
    };
    for (const series of activeSeries) {
      const point = series.points?.[idx];
      if (point) {
        row[series.skill_name] = clampScore(point.score);
        row[`${series.skill_name}__meta`] = {
          recorded_at: point.recorded_at,
          proficiency_level: point.proficiency_level,
        };
      }
    }
    rows.push(row);
  }
  return rows;
}
