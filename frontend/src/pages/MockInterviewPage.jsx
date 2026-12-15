import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  FileAudio,
  Mic,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';
import { api } from '../api/client';
import { ErrorBanner, LoadingState, SuccessBanner } from '../components/StatusStates';
import { useAuth } from '../contexts/AuthContext';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { formatDateTime } from '../utils/formatters';

function formatTimer(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function MockInterviewPage() {
  const { profile } = useAuth();
  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [questionCount, setQuestionCount] = useState(5);
  const [starting, setStarting] = useState(false);

  const [interview, setInterview] = useState(null);
  const [turnIndex, setTurnIndex] = useState(0);
  const [transcriptDraft, setTranscriptDraft] = useState('');
  const [transcribing, setTranscribing] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [completing, setCompleting] = useState(false);

  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const streamRef = useRef(null);
  const timerRef = useRef(null);
  const fileInputRef = useRef(null);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const rows = await api.mockInterviewHistory();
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

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const currentTurn = interview?.turns?.[turnIndex] || null;

  useEffect(() => {
    setTranscriptDraft(currentTurn?.transcript_text || '');
  }, [currentTurn?.id, currentTurn?.transcript_text]);

  const handleStartInterview = async () => {
    setError('');
    setSuccess('');
    setStarting(true);
    try {
      const session = await api.startMockInterview({
        job_role_id: profile?.job_role_id || null,
        question_count: questionCount,
      });
      setInterview(session);
      setTurnIndex(0);
      setTranscriptDraft('');
    } catch (err) {
      setError(err.message);
    } finally {
      setStarting(false);
    }
  };

  const handleOpenSession = async (interviewId) => {
    setError('');
    setSuccess('');
    try {
      const session = await api.getMockInterview(interviewId);
      setInterview(session);
      const firstUnanswered = session.turns.findIndex((t) => t.turn_score === null);
      setTurnIndex(firstUnanswered >= 0 ? firstUnanswered : 0);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSpeakQuestion = () => {
    if (!currentTurn || typeof window === 'undefined' || !window.speechSynthesis) {
      setError('Text-to-speech playback is not supported in this browser.');
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(currentTurn.question_text);
    utterance.rate = 0.98;
    window.speechSynthesis.speak(utterance);
  };

  const uploadAndTranscribeBlob = async (blob, filename) => {
    if (!interview || !currentTurn) return;
    setTranscribing(true);
    setError('');
    setSuccess('');
    try {
      const stt = await api.transcribeInterviewAudio(interview.interview_id, currentTurn.id, blob, filename);
      setTranscriptDraft(stt.transcript_text || '');
      setInterview((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          turns: prev.turns.map((t) =>
            t.id === currentTurn.id
              ? {
                  ...t,
                  transcript_text: stt.transcript_text,
                  audio_duration_seconds: stt.audio_duration_seconds,
                  transcription_model: stt.transcription_model,
                }
              : t
          ),
        };
      });
      setSuccess(`Transcribed via Groq ${stt.transcription_model}. Review your response and evaluate.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setTranscribing(false);
    }
  };

  const handleStartRecording = async () => {
    setError('');
    setSuccess('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Microphone recording is unavailable in this browser. Upload an audio clip or type your answer below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const preferredMime = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '';
      const recorder = preferredMime ? new MediaRecorder(stream, { mimeType: preferredMime }) : new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (evt) => {
        if (evt.data && evt.data.size > 0) {
          audioChunksRef.current.push(evt.data);
        }
      };
      recorder.onstop = async () => {
        if (timerRef.current) clearInterval(timerRef.current);
        stream.getTracks().forEach((t) => t.stop());
        const mimeType = recorder.mimeType || 'audio/webm';
        const ext = mimeType.includes('mp4') ? 'm4a' : mimeType.includes('ogg') ? 'ogg' : 'webm';
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        await uploadAndTranscribeBlob(blob, `interview-answer.${ext}`);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecordSeconds(0);
      setRecording(true);
      timerRef.current = setInterval(() => setRecordSeconds((s) => s + 1), 1000);
    } catch (err) {
      setError(err.message || 'Microphone permission was denied. You can upload an audio file or type below.');
    }
  };

  const handleStopRecording = () => {
    setRecording(false);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleAudioFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await uploadAndTranscribeBlob(file, file.name);
    e.target.value = '';
  };

  const handleEvaluateTurn = async () => {
    if (!interview || !currentTurn) return;
    if (!transcriptDraft.trim()) {
      setError('Record your spoken answer via Whisper (or enter a response) before evaluating.');
      return;
    }
    setEvaluating(true);
    setError('');
    setSuccess('');
    try {
      const updatedTurn = await api.evaluateInterviewTurn(interview.interview_id, currentTurn.id, {
        transcript_text: transcriptDraft.trim(),
        audio_duration_seconds: currentTurn.audio_duration_seconds || null,
        transcription_model: currentTurn.transcription_model || null,
      });
      setInterview((prev) => {
        if (!prev) return prev;
        const turns = prev.turns.map((t) => (t.id === updatedTurn.id ? updatedTurn : t));
        return {
          ...prev,
          turns,
          answered_count: turns.filter((t) => t.turn_score !== null).length,
        };
      });
      setSuccess('Answer evaluated! Review your technical accuracy, clarity, and feedback below.');
    } catch (err) {
      setError(err.message);
    } finally {
      setEvaluating(false);
    }
  };

  const handleCompleteInterview = async () => {
    if (!interview) return;
    setCompleting(true);
    setError('');
    try {
      const completed = await api.completeMockInterview(interview.interview_id);
      setInterview(completed);
      await loadHistory();
      setSuccess('Mock interview completed and coaching summary saved.');
    } catch (err) {
      setError(err.message);
    } finally {
      setCompleting(false);
    }
  };

  return (
    <DashboardLayout
      title="AI Voice Mock Interview (WhisperFlow)"
      subtitle="Answer role-specific questions aloud — Groq Whisper transcribes speech to text for GPT-OSS-120B evaluation"
    >
      <div className="space-y-6">
        <ErrorBanner message={error} />
        <SuccessBanner message={success} onDismiss={() => setSuccess('')} />

        {/* Completed Interview Summary */}
        {interview && interview.status === 'completed' && (
          <div className="sp-card p-6 sm:p-8 space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#DBEAFE] text-[#1D4ED8] text-xs font-bold">
                  <Award className="w-3.5 h-3.5" />
                  <span>Mock Interview Complete</span>
                </span>
                <h2 className="text-2xl font-bold text-[#0F172A] mt-2">
                  {interview.job_role_title}: {interview.overall_score?.toFixed(1)}%
                </h2>
                <p className="text-xs text-[#475569] mt-0.5">
                  Technical Accuracy: {interview.technical_score?.toFixed(1)}% · Communication Clarity:{' '}
                  {interview.communication_score?.toFixed(1)}%
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInterview(null)}
                className="px-4 py-2.5 rounded-xl sp-btn-primary text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Start New Interview</span>
              </button>
            </div>

            {interview.ai_summary && (
              <div className="p-4 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] flex items-start gap-3">
                <Sparkles className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                <p className="text-sm text-[#0F172A] leading-relaxed">{interview.ai_summary}</p>
              </div>
            )}

            <div className="space-y-3">
              <h3 className="text-sm font-bold text-[#0F172A]">Turn-by-Turn Transcript &amp; Evaluation</h3>
              {interview.turns.map((turn) => (
                <div key={turn.id} className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#1D4ED8]">
                      Q{turn.turn_number} · {turn.skill_name} ({turn.difficulty})
                    </span>
                    {turn.turn_score !== null ? (
                      <span className="px-2.5 py-0.5 rounded-full bg-[#DBEAFE] text-[#1D4ED8] text-xs font-bold">
                        Score: {turn.turn_score.toFixed(1)}%
                      </span>
                    ) : (
                      <span className="text-xs text-[#64748B]">Skipped</span>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-[#0F172A]">{turn.question_text}</p>
                  {turn.transcript_text && (
                    <p className="text-xs text-[#334155] p-3 rounded-lg bg-white border border-[#E2E8F0]">
                      <span className="font-semibold text-[#0F172A]">Your Transcript:</span> {turn.transcript_text}
                    </p>
                  )}
                  {turn.ai_feedback && <p className="text-xs text-[#475569]">{turn.ai_feedback}</p>}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Active Interview Turn Runner */}
        {interview && interview.status === 'in_progress' && currentTurn && (
          <div className="sp-card p-6 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#2563EB]">
                  {interview.job_role_title} Voice Mock Interview
                </p>
                <p className="text-sm font-semibold text-[#0F172A] mt-0.5">
                  Question {currentTurn.turn_number} of {interview.total_questions} ({interview.answered_count} evaluated)
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-[#EFF6FF] border border-[#DBEAFE] text-xs font-semibold text-[#1D4ED8]">
                  {currentTurn.skill_name}
                </span>
                <button
                  type="button"
                  onClick={handleSpeakQuestion}
                  className="px-3 py-1.5 rounded-lg sp-btn-secondary text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span>Read Aloud</span>
                </button>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-[#EFF6FF] border border-[#DBEAFE]">
              <p className="text-base sm:text-lg font-bold text-[#0F172A] leading-relaxed">
                {currentTurn.question_text}
              </p>
            </div>

            {/* Whisper Recording & Upload Controls */}
            <div className="p-5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  {!recording ? (
                    <button
                      type="button"
                      disabled={transcribing}
                      onClick={handleStartRecording}
                      className="px-4 py-2.5 rounded-xl sp-btn-primary text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <Mic className="w-4 h-4" />
                      <span>Record Spoken Answer</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleStopRecording}
                      className="px-4 py-2.5 rounded-xl bg-[#1E3A8A] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Square className="w-4 h-4 fill-current" />
                      <span>Stop &amp; Transcribe ({formatTimer(recordSeconds)})</span>
                    </button>
                  )}

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="audio/*"
                    onChange={handleAudioFileUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={recording || transcribing}
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3.5 py-2.5 rounded-xl sp-btn-secondary text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <FileAudio className="w-4 h-4 text-[#2563EB]" />
                    <span>{transcribing ? 'Transcribing with Whisper...' : 'Upload Audio'}</span>
                  </button>
                </div>

                {currentTurn.transcription_model && (
                  <span className="px-2.5 py-1 rounded-full bg-[#DBEAFE] text-[#1D4ED8] text-[11px] font-bold">
                    Transcribed via {currentTurn.transcription_model}
                    {currentTurn.audio_duration_seconds ? ` · ${currentTurn.audio_duration_seconds}s` : ''}
                  </span>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                  Candidate Answer Transcript (Whisper Speech-to-Text Output)
                </label>
                <textarea
                  rows={4}
                  value={transcriptDraft}
                  onChange={(e) => setTranscriptDraft(e.target.value)}
                  placeholder="Click 'Record Spoken Answer' to transcribe via Groq Whisper, upload an audio clip, or type/edit your answer here..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={evaluating || transcribing || !transcriptDraft.trim()}
                  onClick={handleEvaluateTurn}
                  className="px-5 py-2.5 rounded-xl sp-btn-primary text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  <span>{evaluating ? 'Evaluating Answer...' : 'Evaluate Answer'}</span>
                </button>
              </div>
            </div>

            {/* Instant Rubric Evaluation */}
            {currentTurn.turn_score !== null && (
              <div className="p-5 rounded-2xl bg-white border border-[#DBEAFE] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#0F172A]">AI Evaluation Rubric</h3>
                  <span className="px-3 py-1 rounded-full bg-[#DBEAFE] text-[#1D4ED8] text-xs font-bold">
                    Turn Score: {currentTurn.turn_score.toFixed(1)}%
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                    <p className="text-[11px] font-semibold text-[#64748B]">Technical Accuracy</p>
                    <p className="text-lg font-extrabold text-[#0F172A]">
                      {Math.round(currentTurn.technical_accuracy || 0)}%
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                    <p className="text-[11px] font-semibold text-[#64748B]">Completeness</p>
                    <p className="text-lg font-extrabold text-[#0F172A]">
                      {Math.round(currentTurn.completeness_score || 0)}%
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                    <p className="text-[11px] font-semibold text-[#64748B]">Clarity</p>
                    <p className="text-lg font-extrabold text-[#0F172A]">
                      {Math.round(currentTurn.clarity_score || 0)}%
                    </p>
                  </div>
                </div>
                <p className="text-sm text-[#334155] leading-relaxed">{currentTurn.ai_feedback}</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="p-3.5 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE]">
                    <p className="font-bold text-[#1D4ED8] mb-1.5">Strengths</p>
                    <ul className="space-y-1 text-[#0F172A]">
                      {currentTurn.strengths.map((s, idx) => (
                        <li key={idx}>• {s}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                    <p className="font-bold text-[#475569] mb-1.5">How to Level Up</p>
                    <ul className="space-y-1 text-[#0F172A]">
                      {currentTurn.improvements.map((imp, idx) => (
                        <li key={idx}>• {imp}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}

            {/* Turn Pills & Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E2E8F0]">
              <div className="flex flex-wrap gap-1.5">
                {interview.turns.map((t, idx) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTurnIndex(idx)}
                    className={`w-8 h-8 rounded-lg text-xs font-bold border cursor-pointer ${
                      idx === turnIndex
                        ? 'bg-[#2563EB] border-[#2563EB] text-white'
                        : t.turn_score !== null
                        ? 'bg-[#DBEAFE] border-[#93C5FD] text-[#1D4ED8]'
                        : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#64748B]'
                    }`}
                  >
                    {t.turn_number}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2.5">
                {turnIndex < interview.turns.length - 1 && (
                  <button
                    type="button"
                    onClick={() => setTurnIndex((i) => Math.min(interview.turns.length - 1, i + 1))}
                    className="px-4 py-2 rounded-xl sp-btn-secondary text-xs sm:text-sm font-semibold cursor-pointer"
                  >
                    Next Question
                  </button>
                )}
                <button
                  type="button"
                  disabled={completing || interview.answered_count === 0}
                  onClick={handleCompleteInterview}
                  className="px-5 py-2 rounded-xl sp-btn-primary text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{completing ? 'Finishing...' : 'Finish & Summarize'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Start New Mock Interview + History */}
        {(!interview || interview.status === 'completed') && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 sp-card p-6 space-y-5 h-fit">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] flex items-center justify-center text-[#2563EB]">
                  <Mic className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#0F172A]">Launch Voice Mock Interview</h2>
                  <p className="text-xs text-[#475569]">Role: {profile?.job_role_title || 'Not selected'}</p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">Number of Interview Questions</label>
                <select
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2563EB]"
                >
                  <option value={3}>Focused Practice (3 questions)</option>
                  <option value={5}>Standard Technical Interview (5 questions)</option>
                  <option value={8}>Deep Loop Simulation (8 questions)</option>
                </select>
              </div>

              <div className="p-3.5 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] text-xs text-[#334155] space-y-1">
                <p className="font-semibold text-[#0F172A]">Powered by Groq Whisper + GPT-OSS-120B</p>
                <p>
                  Your spoken answers are transcribed via Groq Whisper (`whisper-large-v3-turbo`) and scored on
                  technical accuracy, completeness, and clarity.
                </p>
              </div>

              <button
                type="button"
                disabled={starting || !profile?.job_role_id}
                onClick={handleStartInterview}
                className="w-full py-3 rounded-xl sp-btn-primary text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <Play className="w-4 h-4" />
                <span>{starting ? 'Preparing Questions...' : 'Start Mock Interview'}</span>
              </button>
            </div>

            <div className="lg:col-span-7 sp-card p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#0F172A]">Mock Interview History</h2>
                <span className="text-xs font-semibold text-[#64748B]">{history.length} session(s)</span>
              </div>
              {loadingHistory ? (
                <LoadingState message="Loading interview sessions..." />
              ) : history.length === 0 ? (
                <div className="p-6 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-center text-xs text-[#475569]">
                  No voice mock interviews recorded yet. Start a session on the left to practice aloud.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {history.map((item) => (
                    <div
                      key={item.interview_id}
                      className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#0F172A]">{item.job_role_title}</p>
                        <p className="text-xs text-[#64748B] inline-flex items-center gap-1 mt-0.5">
                          <Clock className="w-3 h-3" />
                          <span>
                            {formatDateTime(item.started_at)} · {item.total_questions} questions
                          </span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {item.overall_score !== null && (
                          <span className="px-2.5 py-1 rounded-lg bg-[#DBEAFE] text-[#1D4ED8] text-xs font-bold">
                            {item.overall_score.toFixed(1)}%
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleOpenSession(item.interview_id)}
                          className="px-3 py-1.5 rounded-xl bg-white border border-[#DBEAFE] text-xs font-semibold text-[#1D4ED8] hover:bg-[#EFF6FF] cursor-pointer"
                        >
                          {item.status === 'completed' ? 'Review' : 'Resume'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
