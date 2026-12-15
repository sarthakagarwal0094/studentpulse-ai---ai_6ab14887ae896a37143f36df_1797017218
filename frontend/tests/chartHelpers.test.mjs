import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSkillTrajectoryData,
  classifySkillGap,
  filterAndSortSkills,
  normalizeSkillComparisonItems,
  simulateReadinessChange,
} from '../src/utils/chartHelpers.js';

const SAMPLE_DASHBOARD_SKILLS = [
  {
    skill: 'Python Programming',
    studentScore: 86,
    industryBenchmark: 85,
    gap: 0,
    classification: 'Strong',
    coveredByCurriculum: true,
  },
  {
    skill: 'SQL & Databases',
    studentScore: 58,
    industryBenchmark: 80,
    gap: 22,
    classification: 'Developing',
    coveredByCurriculum: true,
  },
  {
    skill: 'Docker & CI/CD',
    studentScore: 30,
    industryBenchmark: 75,
    gap: 45,
    classification: 'Needs Improvement',
    coveredByCurriculum: false,
  },
];

test('normalizeSkillComparisonItems handles both dashboard and skill-analysis schemas', () => {
  const fromDashboard = normalizeSkillComparisonItems(SAMPLE_DASHBOARD_SKILLS);
  assert.equal(fromDashboard.length, 3);
  assert.equal(fromDashboard[0].skill, 'Python Programming');
  assert.equal(fromDashboard[0].studentScore, 86);
  assert.equal(fromDashboard[2].coveredByCurriculum, false);

  const fromAnalysis = normalizeSkillComparisonItems([
    {
      skill_id: 's1',
      skill_name: 'Machine Learning',
      skill_category: 'AI & ML',
      student_score: 62,
      industry_benchmark: 82,
      gap: 20,
      importance_weight: 1.5,
      is_core: true,
      classification: 'Developing',
      covered_by_curriculum: true,
    },
  ]);
  assert.equal(fromAnalysis[0].skill, 'Machine Learning');
  assert.equal(fromAnalysis[0].importanceWeight, 1.5);
  assert.equal(fromAnalysis[0].isCore, true);
  assert.equal(classifySkillGap(15), 'Strong');
  assert.equal(classifySkillGap(20), 'Developing');
  assert.equal(classifySkillGap(40), 'Needs Improvement');
});

test('filterAndSortSkills filters by classification/coverage and sorts accurately', () => {
  const normalized = normalizeSkillComparisonItems(SAMPLE_DASHBOARD_SKILLS);
  const gapsOnly = filterAndSortSkills(normalized, { filter: 'gaps', sortBy: 'gap_desc' });
  assert.equal(gapsOnly.length, 2);
  assert.equal(gapsOnly[0].skill, 'Docker & CI/CD');

  const uncovered = filterAndSortSkills(normalized, { filter: 'uncovered' });
  assert.equal(uncovered.length, 1);
  assert.equal(uncovered[0].skill, 'Docker & CI/CD');

  const searched = filterAndSortSkills(normalized, { search: 'sql', limit: 2 });
  assert.equal(searched.length, 1);
  assert.equal(searched[0].skill, 'SQL & Databases');
});

test('simulateReadinessChange projects score improvement and delta accurately', () => {
  const normalized = normalizeSkillComparisonItems(SAMPLE_DASHBOARD_SKILLS);
  const baseline = simulateReadinessChange(normalized, {});
  assert.equal(baseline.delta, 0);
  assert.equal(baseline.overriddenCount, 0);

  const improved = simulateReadinessChange(normalized, { 'Docker & CI/CD': 75 });
  assert.equal(improved.overriddenCount, 1);
  assert.ok(improved.simulatedReadiness > improved.baselineReadiness);
  assert.ok(improved.delta > 0);
  const dockerItem = improved.items.find((i) => i.skill === 'Docker & CI/CD');
  assert.equal(dockerItem.simulatedGap, 0);
  assert.equal(dockerItem.simulatedClassification, 'Strong');
});

test('buildSkillTrajectoryData aligns longitudinal points across selected skills', () => {
  const progress = [
    {
      skill_id: 'py',
      skill_name: 'Python',
      points: [
        { recorded_at: '2026-10-01T10:00:00Z', score: 60, proficiency_level: 'Developing' },
        { recorded_at: '2026-11-01T10:00:00Z', score: 82, proficiency_level: 'Strong' },
      ],
    },
    {
      skill_id: 'sql',
      skill_name: 'SQL',
      points: [{ recorded_at: '2026-10-01T10:00:00Z', score: 55, proficiency_level: 'Developing' }],
    },
  ];
  const rows = buildSkillTrajectoryData(progress, ['py', 'sql']);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].Python, 60);
  assert.equal(rows[0].SQL, 55);
  assert.equal(rows[1].Python, 82);
  assert.equal(rows[1].SQL, undefined);
});
