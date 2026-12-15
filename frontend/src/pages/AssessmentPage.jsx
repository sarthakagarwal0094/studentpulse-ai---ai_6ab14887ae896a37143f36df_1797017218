import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  RotateCcw,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../api/client';
import { SimpleMetricTooltip } from '../components/InteractiveCharts';
import { ErrorBanner, LoadingState } from '../components/StatusStates';
import { useAuth } from '../contexts/AuthContext';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { formatDateTime } from '../utils/formatters';

export function AssessmentPage() {
  const { profile } = useAuth();
  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [loadingSession, setLoadingSession] = useState(false);
  const [error, setError] = useState('');

  // Setup options
  const [questionCount, setQuestionCount] = useState(12);
  const [includeAi, setIncludeAi] = useState(true);
  const [starting, setStarting] = useState(false);

  // Active session
  const [session, setSession] = useState(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [timeSpentByQ, setTimeSpentByQ] = useState({});
  const questionEnterRef = useRef(Date.now());
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Completed result
  const [result, setResult] = useState(null);
  const [selectedDomain, setSelectedDomain] = useState(null);
  const [hoveredDomain, setHoveredDomain] = useState(null);

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const rows = await api.assessmentHistory();
      setHistory(rows);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const recordQuestionTime = useCallback((questionId) => {
    if (!questionId) return {};
    const elapsedSec = Math.max(1, Math.round((Date.now() - questionEnterRef.current) / 1000));
    questionEnterRef.current = Date.now();
    let updated = {};
    setTimeSpentByQ((prev) => {
      updated = { ...prev, [questionId]: (prev[questionId] || 0) + elapsedSec };
      return updated;
    });
    return updated;
  }, []);

  const navigateQuestion = (nextIndex) => {
    const curQ = session?.questions[currentIndex];
    if (curQ) {
      recordQuestionTime(curQ.id);
    } else {
      questionEnterRef.current = Date.now();
    }
    setCurrentIndex(nextIndex);
  };

  const handleStart = async () => {
    setError('');
    setResult(null);
    setStarting(true);
    try {
      const data = await api.startAssessment({
        job_role_id: profile?.job_role_id || null,
        question_count: questionCount,
        include_ai_question: includeAi,
      });
      setSession(data);
      setCurrentIndex(0);
      setAnswers({});
      setTimeSpentByQ({});
      questionEnterRef.current = Date.now();
    } catch (err) {
      setError(err.message);
    } finally {
      setStarting(false);
    }
  };

  const handleResumeSession = async (assessmentId) => {
    setError('');
    setResult(null);
    setLoadingSession(true);
    try {
      const data = await api.getAssessment(assessmentId);
      setSession(data);
      setCurrentIndex(0);
      setAnswers({});
      setTimeSpentByQ({});
      questionEnterRef.current = Date.now();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingSession(false);
    }
  };

  const handleViewPastResult = async (assessmentId) => {
    setError('');
    setLoadingSession(true);
    try {
      const data = await api.assessmentResult(assessmentId);
      setSession(null);
      setResult(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingSession(false);
    }
  };

  const handleSelectOption = (questionId, optionId) => {
    setAnswers((prev) => ({ ...prev, [questionId]: optionId }));
  };

  const handleSubmitAssessment = async () => {
    if (!session) return;
    setError('');
    const unanswered = session.questions.filter((q) => !answers[q.id]);
    if (unanswered.length > 0) {
      setConfirmOpen(false);
      setError(
        `Please answer all ${session.total_questions} questions before submitting (${unanswered.length} remaining).`
      );
      return;
    }

    const currentQ = session.questions[currentIndex];
    const finalElapsed = currentQ
      ? Math.max(1, Math.round((Date.now() - questionEnterRef.current) / 1000))
      : 0;

    setSubmitting(true);
    try {
      const payload = session.questions.map((q) => ({
        question_id: q.id,
        selected_option_id: answers[q.id],
        time_spent_seconds: Math.min(
          3600,
          (timeSpentByQ[q.id] || 0) + (currentQ && q.id === currentQ.id ? finalElapsed : 0) || 1
        ),
      }));
      const res = await api.submitAssessment(session.assessment_id, payload);
      setConfirmOpen(false);
      setSession(null);
      setResult(res);
      await loadHistory();
    } catch (err) {
      setConfirmOpen(false);
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const answeredCount = session ? session.questions.filter((q) => Boolean(answers[q.id])).length : 0;
  const currentQuestion = session?.questions[currentIndex];

  return (
    <DashboardLayout
      title="Diagnostic Skill Assessment"
      subtitle="Measure your real proficiency across role-specific skills and industry competencies"
    >
      <div className="space-y-6">
        <ErrorBanner message={error} />
        {loadingSession && <LoadingState message="Loading assessment session..." />}

        {/* Active Assessment Runner */}
        {!loadingSession && session && currentQuestion && (
          <div className="sp-card p-6 sm:p-8 space-y-6">
            {/* Progress Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#2563EB]">
                  {session.job_role_title} Assessment
                </p>
                <p className="text-sm font-semibold text-[#0F172A] mt-0.5">
                  Question {currentIndex + 1} of {session.total_questions}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-[#EFF6FF] border border-[#DBEAFE] text-xs font-semibold text-[#1D4ED8]">
                  {currentQuestion.skill_name}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-semibold text-[#475569] capitalize">
                  {currentQuestion.difficulty}
                </span>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-[#64748B]">
                <span>
                  Answered {answeredCount} / {session.total_questions}
                </span>
                <span>{Math.round((answeredCount / session.total_questions) * 100)}% complete</span>
              </div>
              <div className="h-2 rounded-full bg-[#EFF6FF] overflow-hidden">
                <div
                  className="h-full bg-[#2563EB] transition-all duration-300"
                  style={{ width: `${(answeredCount / session.total_questions) * 100}%` }}
                />
              </div>
            </div>

            {/* Question Prompt */}
            <div className="space-y-4">
              <h2 className="text-base sm:text-lg font-bold text-[#0F172A] leading-relaxed">
                {currentQuestion.prompt}
              </h2>

              <div className="space-y-2.5">
                {currentQuestion.options.map((opt) => {
                  const selected = answers[currentQuestion.id] === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectOption(currentQuestion.id, opt.id)}
                      className={`w-full text-left p-4 rounded-xl border transition-all flex items-start gap-3 cursor-pointer ${
                        selected
                          ? 'bg-[#EFF6FF] border-[#2563EB] ring-2 ring-[#DBEAFE]'
                          : 'bg-white border-[#E2E8F0] hover:border-[#93C5FD]'
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 ${
                          selected ? 'bg-[#2563EB] text-white' : 'bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569]'
                        }`}
                      >
                        {opt.option_label}
                      </span>
                      <span className="text-sm text-[#0F172A] pt-0.5">{opt.option_text}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Question Jump Pills */}
            <div className="flex flex-wrap gap-1.5 pt-2">
              {session.questions.map((q, idx) => {
                const answered = Boolean(answers[q.id]);
                const active = idx === currentIndex;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => navigateQuestion(idx)}
                    className={`w-8 h-8 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#2563EB] border-[#2563EB] text-white'
                        : answered
                        ? 'bg-[#DBEAFE] border-[#93C5FD] text-[#1D4ED8]'
                        : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#64748B]'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            {/* Footer Controls */}
            <div className="flex items-center justify-between pt-4 border-t border-[#E2E8F0]">
              <button
                type="button"
                disabled={currentIndex === 0}
                onClick={() => navigateQuestion(Math.max(0, currentIndex - 1))}
                className="px-4 py-2 rounded-xl sp-btn-secondary text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-40 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Previous</span>
              </button>

              <div className="flex items-center gap-2.5">
                {currentIndex < session.questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => navigateQuestion(Math.min(session.questions.length - 1, currentIndex + 1))}
                    className="px-5 py-2 rounded-xl sp-btn-primary text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <span>Next</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmOpen(true)}
                    className="px-5 py-2 rounded-xl sp-btn-primary text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Submit Assessment</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Assessment Results Card */}
        {!loadingSession && !session && result && (
          <div className="space-y-6">
            <div className="sp-card p-6 sm:p-8 space-y-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#DBEAFE] text-[#1D4ED8] text-xs font-bold">
                      <Award className="w-3.5 h-3.5" />
                      <span>Diagnostic Evaluation Complete</span>
                    </span>
                    {result.score_delta !== null && result.score_delta !== undefined && (
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#EFF6FF] border border-[#DBEAFE] text-xs font-bold text-[#0F172A]">
                        <TrendingUp className="w-3.5 h-3.5 text-[#2563EB]" />
                        <span>
                          {result.score_delta >= 0 ? `+${result.score_delta.toFixed(1)}%` : `${result.score_delta.toFixed(1)}%`} vs previous ({result.previous_score?.toFixed(1)}%)
                        </span>
                      </span>
                    )}
                  </div>
                  <h2 className="text-2xl font-bold text-[#0F172A] mt-2">
                    {result.job_role_title} Score: {result.overall_score.toFixed(1)}%
                  </h2>
                  <p className="text-sm text-[#475569]">
                    {result.correct_answers} of {result.total_questions} questions answered accurately (difficulty-weighted).
                  </p>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <Link
                    to="/skill-analysis"
                    className="px-4 py-2.5 rounded-xl sp-btn-primary text-xs sm:text-sm font-semibold"
                  >
                    View Skill Gap Analysis
                  </Link>
                  <Link
                    to="/roadmap"
                    className="px-4 py-2.5 rounded-xl sp-btn-secondary text-xs sm:text-sm font-semibold"
                  >
                    View Learning Roadmap
                  </Link>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE]">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#1D4ED8]">Strongest Skills</p>
                  <p className="text-sm font-semibold text-[#0F172A] mt-1">
                    {result.strongest_skills.length > 0 ? result.strongest_skills.join(', ') : 'Developing across baseline skills'}
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Skills Requiring Improvement</p>
                  <p className="text-sm font-semibold text-[#0F172A] mt-1">
                    {result.weakest_skills.length > 0 ? result.weakest_skills.join(', ') : 'All assessed skills above target'}
                  </p>
                </div>
              </div>

              {/* Domain Chart + Skill Breakdown */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-5 p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[#0F172A]">Domain Performance</h3>
                    {selectedDomain && (
                      <button
                        type="button"
                        onClick={() => setSelectedDomain(null)}
                        className="text-[11px] font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                  <div className="h-56 select-none">
                    {(() => {
                      const domainRows = Object.entries(result.domain_scores).map(([domain, score]) => ({
                        domain,
                        score,
                      }));
                      return (
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            data={domainRows}
                            layout="vertical"
                            margin={{ left: 10, right: 16 }}
                            onClick={(state) => {
                              const dom = state?.activePayload?.[0]?.payload;
                              if (dom?.domain) {
                                setSelectedDomain((prev) => (prev?.domain === dom.domain ? null : dom));
                              }
                            }}
                            onMouseMove={(state) =>
                              setHoveredDomain(state?.activePayload?.[0]?.payload?.domain || null)
                            }
                            onMouseLeave={() => setHoveredDomain(null)}
                            style={{ cursor: 'pointer' }}
                          >
                            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                            <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} />
                            <YAxis type="category" dataKey="domain" width={115} tick={{ fontSize: 11, fill: '#0F172A' }} />
                            <Tooltip
                              content={<SimpleMetricTooltip unit="%" hint="Click bar to inspect domain" />}
                              cursor={{ fill: '#EFF6FF', opacity: 0.65 }}
                            />
                            <Bar dataKey="score" name="Domain Score" fill="#2563EB" radius={[0, 6, 6, 0]}>
                              {domainRows.map((entry) => {
                                const isSelected = selectedDomain?.domain === entry.domain;
                                const isFocused =
                                  (!hoveredDomain && !selectedDomain) ||
                                  hoveredDomain === entry.domain ||
                                  isSelected;
                                return (
                                  <Cell
                                    key={entry.domain}
                                    fill={isSelected ? '#1D4ED8' : '#2563EB'}
                                    fillOpacity={isFocused ? 1 : 0.4}
                                    stroke={isSelected ? '#0F172A' : 'none'}
                                    strokeWidth={isSelected ? 1.5 : 0}
                                  />
                                );
                              })}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      );
                    })()}
                  </div>
                  {selectedDomain && (
                    <div className="p-2.5 rounded-lg bg-white border border-[#DBEAFE] text-xs flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#0F172A] truncate">{selectedDomain.domain}</span>
                      <span className="font-extrabold text-[#1D4ED8] shrink-0">
                        {Math.round(selectedDomain.score)}%
                      </span>
                    </div>
                  )}
                </div>

                <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3 content-start">
                  {result.skill_scores.map((sk) => (
                    <div key={sk.skill_id} className="p-3.5 rounded-xl bg-white border border-[#E2E8F0]">
                      <div className="flex justify-between items-center gap-2">
                        <span className="text-xs font-bold text-[#0F172A]">{sk.skill_name}</span>
                        <span className="text-xs font-extrabold text-[#1D4ED8]">{Math.round(sk.score)}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#EFF6FF] mt-2 overflow-hidden">
                        <div className="h-full bg-[#2563EB]" style={{ width: `${sk.score}%` }} />
                      </div>
                      <p className="text-[11px] text-[#64748B] mt-1.5">
                        {sk.proficiency_level} · {sk.correct_count}/{sk.questions_answered} correct
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Question-by-Question Review & Explanations */}
              {result.question_reviews?.length > 0 && (
                <div className="pt-4 border-t border-[#E2E8F0] space-y-3">
                  <h3 className="text-sm font-bold text-[#0F172A]">
                    Question-by-Question Review &amp; Explanations
                  </h3>
                  <div className="space-y-3">
                    {result.question_reviews.map((qr, idx) => (
                      <div
                        key={qr.question_id}
                        className={`p-4 rounded-xl border space-y-2 ${
                          qr.is_correct ? 'bg-[#EFF6FF]/60 border-[#DBEAFE]' : 'bg-[#F8FAFC] border-[#E2E8F0]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#1D4ED8]">
                            Q{idx + 1} · {qr.skill_name} ({qr.difficulty})
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                              qr.is_correct
                                ? 'bg-[#DBEAFE] text-[#1D4ED8]'
                                : 'bg-white border border-[#CBD5E1] text-[#0F172A]'
                            }`}
                          >
                            {qr.is_correct ? 'Correct' : 'Needs Review'}
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-[#0F172A]">{qr.prompt}</p>
                        <div className="text-xs text-[#475569] space-y-1">
                          <p>
                            <span className="font-semibold text-[#0F172A]">Your answer:</span>{' '}
                            {qr.selected_option_label ? `${qr.selected_option_label}. ` : ''}
                            {qr.selected_option_text || 'Not recorded'}
                          </p>
                          {!qr.is_correct && qr.correct_option_text && (
                            <p>
                              <span className="font-semibold text-[#1D4ED8]">Expected answer:</span>{' '}
                              {qr.correct_option_label}. {qr.correct_option_text}
                            </p>
                          )}
                          <p className="p-2.5 rounded-lg bg-white border border-[#E2E8F0] text-[#334155]">
                            <span className="font-semibold text-[#0F172A]">Explanation:</span> {qr.explanation}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Start New Assessment Card + History */}
        {!loadingSession && !session && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 sp-card p-6 space-y-5 h-fit">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] flex items-center justify-center text-[#2563EB]">
                  <ClipboardCheck className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#0F172A]">Start Diagnostic Assessment</h2>
                  <p className="text-xs text-[#475569]">Role: {profile?.job_role_title || 'Not selected'}</p>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1.5">Assessment Length</label>
                  <select
                    value={questionCount}
                    onChange={(e) => setQuestionCount(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2563EB]"
                  >
                    <option value={8}>Quick Check (8 questions)</option>
                    <option value={12}>Standard Diagnostic (12 questions)</option>
                    <option value={18}>Comprehensive Benchmark (18 questions)</option>
                  </select>
                </div>

                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeAi}
                    onChange={(e) => setIncludeAi(e.target.checked)}
                    className="mt-0.5 accent-[#2563EB]"
                  />
                  <span className="text-xs text-[#334155]">
                    <span className="font-semibold text-[#0F172A] inline-flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" /> Include AI-validated fresh question
                    </span>
                    <br />
                    Generates and validates one new scenario question via Groq (GPT-OSS-120B) with Gemini fallback.
                  </span>
                </label>
              </div>

              <button
                type="button"
                disabled={starting || !profile?.job_role_id}
                onClick={handleStart}
                className="w-full py-3 rounded-xl sp-btn-primary text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {history.length > 0 ? <RotateCcw className="w-4 h-4" /> : <ClipboardCheck className="w-4 h-4" />}
                <span>
                  {starting ? 'Preparing questions...' : history.length > 0 ? 'Retake Assessment' : 'Begin Assessment'}
                </span>
              </button>
            </div>

            <div className="lg:col-span-7 sp-card p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#0F172A]">Assessment History &amp; Comparisons</h2>
                <span className="text-xs font-semibold text-[#64748B]">{history.length} attempt(s)</span>
              </div>

              {loadingHistory ? (
                <LoadingState message="Loading assessment history..." />
              ) : history.length === 0 ? (
                <div className="p-6 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-center text-xs text-[#475569]">
                  No diagnostic assessments taken yet. Start your first assessment on the left to record baseline
                  skill scores.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {history.map((item) => (
                    <div
                      key={item.assessment_id}
                      className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#0F172A]">{item.job_role_title}</p>
                        <p className="text-xs text-[#64748B] inline-flex items-center gap-1 mt-0.5">
                          <Clock className="w-3 h-3" />
                          <span>{formatDateTime(item.started_at)}</span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2.5">
                        {item.status === 'completed' ? (
                          <>
                            <div className="text-right">
                              <span className="px-2.5 py-1 rounded-lg bg-[#DBEAFE] text-[#1D4ED8] text-xs font-bold">
                                {item.overall_score?.toFixed(1)}%
                              </span>
                              <p className="text-[11px] text-[#64748B] mt-1">
                                {item.correct_answers}/{item.total_questions} correct
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleViewPastResult(item.assessment_id)}
                              className="px-3 py-1.5 rounded-xl bg-white border border-[#DBEAFE] text-xs font-semibold text-[#1D4ED8] hover:bg-[#EFF6FF] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Review</span>
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleResumeSession(item.assessment_id)}
                            className="px-3 py-1.5 rounded-xl bg-[#DBEAFE] text-[#1D4ED8] text-xs font-semibold hover:bg-[#BFDBFE] cursor-pointer"
                          >
                            Resume Session
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Submission Confirmation Modal */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-[#DBEAFE] max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-lg font-bold text-[#0F172A]">Confirm Assessment Submission</h3>
            <p className="text-sm text-[#475569]">
              You have answered {answeredCount} of {session?.total_questions} questions. Submitting will evaluate your
              responses and update your skill scores and career readiness.
            </p>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="px-4 py-2 rounded-xl sp-btn-secondary text-sm font-semibold cursor-pointer"
              >
                Review Answers
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmitAssessment}
                className="px-5 py-2 rounded-xl sp-btn-primary text-sm font-semibold disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Evaluating...' : 'Confirm & Submit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
