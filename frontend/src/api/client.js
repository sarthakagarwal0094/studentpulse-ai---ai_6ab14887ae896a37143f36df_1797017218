import { supabase } from '../services/supabase';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(message, status, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

async function getAccessToken() {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data?.session?.access_token || null;
}

export async function apiRequest(path, options = {}) {
  const { method = 'GET', body, headers = {}, requiresAuth = true } = options;
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  const requestHeaders = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...headers,
  };

  if (requiresAuth) {
    const token = await getAccessToken();
    if (token) {
      requestHeaders.Authorization = `Bearer ${token}`;
    }
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: requestHeaders,
      body: body !== undefined ? (isFormData ? body : JSON.stringify(body)) : undefined,
    });
  } catch (err) {
    throw new ApiError(
      'Unable to reach the StudentPulse AI backend server. Ensure FastAPI is running on port 8000.',
      0,
      err
    );
  }

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    const message = data?.detail || data?.message || `Request failed with status ${response.status}`;
    throw new ApiError(typeof message === 'string' ? message : JSON.stringify(message), response.status, data);
  }

  return data;
}

export const api = {
  // System & Auth
  health: () => apiRequest('/health', { requiresAuth: false }),
  authStatus: () => apiRequest('/auth/status', { requiresAuth: false }),
  authMe: () => apiRequest('/auth/me'),

  // Reference & Careers
  academicOptions: () => apiRequest('/reference/academic-options', { requiresAuth: false }),
  careerCategories: () => apiRequest('/careers/categories', { requiresAuth: false }),
  jobRoles: (categoryId) =>
    apiRequest(categoryId ? `/job-roles?category_id=${categoryId}` : '/job-roles', { requiresAuth: false }),
  jobRoleDetail: (roleId) => apiRequest(`/job-roles/${roleId}`, { requiresAuth: false }),
  skills: () => apiRequest('/skills', { requiresAuth: false }),
  skillDetail: (skillId) => apiRequest(`/skills/${skillId}`, { requiresAuth: false }),
  competencyDomains: () => apiRequest('/competencies/domains', { requiresAuth: false }),
  competencies: ({ domainId, search, limit = 30, offset = 0 } = {}) => {
    const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
    if (domainId) params.set('domain_id', domainId);
    if (search) params.set('search', search);
    return apiRequest(`/competencies?${params.toString()}`, { requiresAuth: false });
  },
  competencyBenchmarks: ({ jobRoleId, domainId, priorityTier, limit = 30, offset = 0 } = {}) => {
    const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
    if (jobRoleId) params.set('job_role_id', jobRoleId);
    if (domainId) params.set('domain_id', domainId);
    if (priorityTier) params.set('priority_tier', priorityTier);
    return apiRequest(`/competencies/benchmarks?${params.toString()}`, { requiresAuth: false });
  },

  // Profile & Courses
  getProfile: () => apiRequest('/profile'),
  updateProfile: (payload) => apiRequest('/profile', { method: 'PATCH', body: payload }),
  completeOnboarding: (payload) => apiRequest('/profile/onboarding', { method: 'POST', body: payload }),

  coursesCatalog: () => apiRequest('/courses/catalog', { requiresAuth: false }),
  getCourses: () => apiRequest('/courses'),
  addCourse: (payload) => apiRequest('/courses', { method: 'POST', body: payload }),
  updateCourse: (courseId, payload) => apiRequest(`/courses/${courseId}`, { method: 'PATCH', body: payload }),
  deleteCourse: (courseId) => apiRequest(`/courses/${courseId}`, { method: 'DELETE' }),

  // Assessments
  startAssessment: (payload) => apiRequest('/assessments/start', { method: 'POST', body: payload }),
  getAssessment: (assessmentId) => apiRequest(`/assessments/${assessmentId}`),
  submitAssessment: (assessmentId, answers) =>
    apiRequest(`/assessments/${assessmentId}/submit`, { method: 'POST', body: { answers } }),
  assessmentResult: (assessmentId) => apiRequest(`/assessments/${assessmentId}/result`),
  assessmentHistory: () => apiRequest('/assessments/history'),

  // Intelligence, Curriculum, Roadmap & Dashboard
  skillAnalysis: () => apiRequest('/skill-analysis'),
  skillAnalysisHistory: () => apiRequest('/skill-analysis/history'),
  curriculumMapping: () => apiRequest('/curriculum-mapping'),
  getRoadmap: (regenerate = false) => apiRequest(`/roadmap?regenerate=${regenerate ? 'true' : 'false'}`),
  updateRoadmapTask: (taskId, payload) =>
    apiRequest(`/roadmap/tasks/${taskId}`, { method: 'PATCH', body: payload }),
  dashboardAnalytics: () => apiRequest('/analytics/dashboard'),
  skillProgress: () => apiRequest('/analytics/skill-progress'),

  // Voice Mock Interviews (Groq Whisper + AI Evaluator)
  startMockInterview: (payload) => apiRequest('/interviews/start', { method: 'POST', body: payload }),
  mockInterviewHistory: () => apiRequest('/interviews/history'),
  getMockInterview: (interviewId) => apiRequest(`/interviews/${interviewId}`),
  transcribeInterviewAudio: (interviewId, turnId, audioBlob, filename = 'answer.webm') => {
    const fd = new FormData();
    fd.append('audio', audioBlob, filename);
    return apiRequest(`/interviews/${interviewId}/turns/${turnId}/transcribe`, {
      method: 'POST',
      body: fd,
    });
  },
  evaluateInterviewTurn: (interviewId, turnId, payload) =>
    apiRequest(`/interviews/${interviewId}/turns/${turnId}/evaluate`, {
      method: 'POST',
      body: payload,
    }),
  completeMockInterview: (interviewId) =>
    apiRequest(`/interviews/${interviewId}/complete`, { method: 'POST' }),

  // College Exam Formats & Subject Marks
  getExamFormats: () => apiRequest('/academic-marks/formats'),
  createExamFormat: (payload) => apiRequest('/academic-marks/formats', { method: 'POST', body: payload }),
  activateExamFormat: (formatId) =>
    apiRequest(`/academic-marks/formats/${formatId}/activate`, { method: 'POST' }),
  deleteExamFormat: (formatId) => apiRequest(`/academic-marks/formats/${formatId}`, { method: 'DELETE' }),
  academicMarksSummary: () => apiRequest('/academic-marks/summary'),
  upsertCourseMarks: (courseId, payload) =>
    apiRequest(`/academic-marks/courses/${courseId}`, { method: 'PUT', body: payload }),
  deleteCourseMark: (courseId, componentCode) =>
    apiRequest(`/academic-marks/courses/${courseId}/${encodeURIComponent(componentCode)}`, {
      method: 'DELETE',
    }),

  // GitHub Project Evaluation
  evaluateGithubProject: (payload) => apiRequest('/projects/evaluate', { method: 'POST', body: payload }),
  listEvaluatedProjects: () => apiRequest('/projects'),
  deleteEvaluatedProject: (evaluationId) => apiRequest(`/projects/${evaluationId}`, { method: 'DELETE' }),
};
