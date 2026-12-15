"""AI advisor service: Groq (openai/gpt-oss-120b) primary with Google Gemini 2.5 Flash fallback,
strict Pydantic validation, and PostgreSQL response caching."""

import hashlib
import json
import logging
from typing import Callable, Dict, List, Optional

from google import genai
from google.genai import types
from groq import Groq
from pydantic import BaseModel, Field, ValidationError, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.models.entities import AIExplanationCache

logger = logging.getLogger(__name__)


class GeneratedQuestionOption(BaseModel):
    option_text: str = Field(..., min_length=2, max_length=320)
    is_correct: bool


class GeneratedQuestionSchema(BaseModel):
    prompt: str = Field(..., min_length=15, max_length=600)
    difficulty: str = Field(pattern="^(beginner|intermediate|advanced)$")
    question_type: str = Field(default="mcq", pattern="^(mcq|conceptual)$")
    explanation: str = Field(..., min_length=10, max_length=600)
    options: List[GeneratedQuestionOption] = Field(..., min_length=4, max_length=4)

    @field_validator("difficulty", mode="before")
    @classmethod
    def normalize_difficulty(cls, value: str) -> str:
        text = str(value or "intermediate").strip().lower()
        return text if text in {"beginner", "intermediate", "advanced"} else "intermediate"

    @field_validator("question_type", mode="before")
    @classmethod
    def normalize_question_type(cls, value: str) -> str:
        text = str(value or "mcq").strip().lower().replace("-", "_").replace(" ", "_")
        if text in {"mcq", "multiple_choice", "multiple_choice_question"}:
            return "mcq"
        if text in {"conceptual", "concept", "scenario"}:
            return "conceptual"
        return "mcq"


class RoadmapGuidanceSchema(BaseModel):
    overview: str = Field(..., min_length=20, max_length=800)
    skill_tips: Dict[str, str] = Field(default_factory=dict)


class InterviewQuestionItemSchema(BaseModel):
    skill_name: str = Field(..., min_length=2, max_length=160)
    difficulty: str = Field(default="intermediate")
    question_text: str = Field(..., min_length=12, max_length=600)

    @field_validator("difficulty", mode="before")
    @classmethod
    def normalize_diff(cls, value: str) -> str:
        text = str(value or "intermediate").strip().lower()
        return text if text in {"beginner", "intermediate", "advanced"} else "intermediate"


class InterviewQuestionListSchema(BaseModel):
    questions: List[InterviewQuestionItemSchema] = Field(..., min_length=1, max_length=10)


class InterviewAnswerEvaluationSchema(BaseModel):
    technical_accuracy: float = Field(..., ge=0, le=100)
    clarity_score: float = Field(..., ge=0, le=100)
    completeness_score: float = Field(..., ge=0, le=100)
    strengths: List[str] = Field(default_factory=list)
    improvements: List[str] = Field(default_factory=list)
    feedback: str = Field(..., min_length=10, max_length=900)


class ProjectNarrativeEvaluationSchema(BaseModel):
    ai_summary: str = Field(..., min_length=20, max_length=1000)
    strengths: List[str] = Field(default_factory=list)
    recommendations: List[str] = Field(default_factory=list)


class GeminiAdvisorService:
    """Unified AI service using Groq (openai/gpt-oss-120b) primary and Gemini 2.5 Flash fallback."""

    def __init__(self, settings: Optional[Settings] = None):
        self.settings = settings or get_settings()
        self._groq_client = (
            Groq(api_key=self.settings.groq_api_key)
            if self.settings.is_groq_configured
            else None
        )
        self._client = (
            genai.Client(api_key=self.settings.gemini_api_key)
            if self.settings.is_gemini_configured
            else None
        )

    @property
    def is_available(self) -> bool:
        return self._groq_client is not None or self._client is not None

    @staticmethod
    def _hash_key(prefix: str, payload: dict) -> str:
        raw = json.dumps(payload, sort_keys=True, default=str)
        digest = hashlib.sha256(raw.encode("utf-8")).hexdigest()[:24]
        return f"{prefix}:{digest}"

    def _get_cached_row(self, db: Session, cache_key: str) -> Optional[AIExplanationCache]:
        return db.scalar(select(AIExplanationCache).where(AIExplanationCache.cache_key == cache_key))

    def _save_cache(
        self,
        db: Session,
        cache_key: str,
        context_type: str,
        text: str,
        model_name: str,
    ) -> None:
        existing = self._get_cached_row(db, cache_key)
        if existing:
            return
        db.add(
            AIExplanationCache(
                cache_key=cache_key,
                context_type=context_type,
                response_text=text,
                model_name=model_name,
            )
        )
        db.commit()

    def _call_groq_text(self, system_prompt: str, user_prompt: str, max_tokens: int = 768) -> Optional[str]:
        if not self._groq_client:
            return None
        try:
            response = self._groq_client.chat.completions.create(
                model=self.settings.groq_model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                temperature=0.3,
                max_completion_tokens=max(768, max_tokens),
                reasoning_effort="low",
            )
            text = (response.choices[0].message.content or "").strip()
            return text or None
        except Exception as exc:
            logger.warning("Groq text generation failed (%s); trying Gemini fallback.", exc)
            return None

    def _call_gemini_text(self, prompt: str, max_output_tokens: int = 320) -> Optional[str]:
        if not self._client:
            return None
        try:
            response = self._client.models.generate_content(
                model=self.settings.gemini_model,
                contents=prompt,
                config=types.GenerateContentConfig(temperature=0.3, max_output_tokens=max_output_tokens),
            )
            text = (response.text or "").strip()
            return text or None
        except Exception as exc:
            logger.warning("Gemini fallback failed; using deterministic fallback: %s", exc)
            return None

    def _generate_cached_text(
        self,
        db: Session,
        context_type: str,
        payload: dict,
        system_prompt: str,
        user_prompt: str,
        fallback_fn: Callable[[], str],
    ) -> dict:
        cache_key = self._hash_key(context_type, payload)
        cached_row = self._get_cached_row(db, cache_key)
        if cached_row:
            is_groq_cached = (cached_row.model_name or "").startswith("openai/") or "gpt-oss" in (
                cached_row.model_name or ""
            )
            return {
                "text": cached_row.response_text,
                "source": "groq_cache" if is_groq_cached else "gemini_cache",
            }

        groq_text = self._call_groq_text(system_prompt, user_prompt, max_tokens=768)
        if groq_text:
            self._save_cache(db, cache_key, context_type, groq_text, self.settings.groq_model)
            return {"text": groq_text, "source": "groq"}

        gemini_text = self._call_gemini_text(f"{system_prompt}\n{user_prompt}", max_output_tokens=300)
        if gemini_text:
            self._save_cache(db, cache_key, context_type, gemini_text, self.settings.gemini_model)
            return {"text": gemini_text, "source": "gemini"}

        return {"text": fallback_fn(), "source": "deterministic_fallback"}

    def explain_skill_gaps(
        self,
        db: Session,
        job_role_title: str,
        readiness_score: float,
        top_gaps: List[dict],
        uncovered_skills: List[str],
    ) -> dict:
        """Generate a concise, grounded explanation of the student's skill gap profile."""
        payload = {
            "role": job_role_title,
            "readiness": round(readiness_score, 1),
            "top_gaps": [
                {"skill": g["skill_name"], "score": round(g["student_score"]), "bench": round(g["industry_benchmark"])}
                for g in top_gaps[:5]
            ],
            "uncovered": sorted(uncovered_skills)[:6],
        }
        system_prompt = (
            "You are a concise academic-to-career advisor for StudentPulse AI. "
            "Based strictly on the verified JSON metrics provided, write a 3-sentence actionable summary "
            "explaining the student's readiness, biggest priority gaps, and how uncovered skills outside "
            "their current semester courses should be tackled. Do not invent numbers."
        )
        return self._generate_cached_text(
            db=db,
            context_type="gap_summary",
            payload=payload,
            system_prompt=system_prompt,
            user_prompt=f"METRICS: {json.dumps(payload)}",
            fallback_fn=lambda: self._deterministic_gap_fallback(
                job_role_title, readiness_score, top_gaps, uncovered_skills
            ),
        )

    def explain_curriculum_alignment(
        self,
        db: Session,
        job_role_title: str,
        coverage_score: float,
        course_matches: List[dict],
        uncovered_skills: List[str],
    ) -> dict:
        """Explain how the student's semester subjects contribute to their target career."""
        payload = {
            "role": job_role_title,
            "coverage": round(coverage_score, 1),
            "courses": [
                {
                    "name": c["student_subject_name"],
                    "skills": [s["skill_name"] for s in c["mapped_career_skills"][:4]],
                }
                for c in course_matches[:6]
            ],
            "uncovered": sorted(uncovered_skills)[:6],
        }
        system_prompt = (
            "You are StudentPulse AI's curriculum-to-career advisor. Using strictly the structured course-to-skill "
            "mappings provided, explain in 3 clear sentences how the student's current courses build career foundations, "
            "remind them that course enrollment alone does not equal skill mastery without assessment validation, "
            "and highlight which industry skills require self-study outside class."
        )
        return self._generate_cached_text(
            db=db,
            context_type="curriculum_explain",
            payload=payload,
            system_prompt=system_prompt,
            user_prompt=f"DATA: {json.dumps(payload)}",
            fallback_fn=lambda: self._deterministic_curriculum_fallback(
                job_role_title, coverage_score, course_matches, uncovered_skills
            ),
        )

    def generate_roadmap_overview(
        self,
        db: Session,
        job_role_title: str,
        immediate_skills: List[str],
        short_term_skills: List[str],
    ) -> dict:
        """Generate personalized contextual roadmap guidance using Groq primary and Gemini fallback."""
        payload = {
            "role": job_role_title,
            "immediate": immediate_skills[:4],
            "short_term": short_term_skills[:4],
        }
        system_prompt = (
            "Write a focused 2-3 sentence study strategy for a student preparing a personalized learning roadmap "
            "for the target role below. Prioritize immediate skills first, then short-term goals, referencing only "
            "the skills provided."
        )
        return self._generate_cached_text(
            db=db,
            context_type="roadmap_overview",
            payload=payload,
            system_prompt=system_prompt,
            user_prompt=f"ROADMAP: {json.dumps(payload)}",
            fallback_fn=lambda: self._deterministic_roadmap_fallback(
                job_role_title, immediate_skills, short_term_skills
            ),
        )

    def prepare_roadmap_guidance(
        self,
        db: Session,
        job_role_title: str,
        immediate_skills: List[str],
        short_term_skills: List[str],
        uncovered_skills: List[str],
    ) -> dict:
        """Prepare roadmap strategy overview and optional per-skill actionable tips via Groq (fallback Gemini)."""
        payload = {
            "role": job_role_title,
            "immediate": immediate_skills[:4],
            "short_term": short_term_skills[:4],
            "uncovered": sorted(uncovered_skills)[:4],
        }
        cache_key = self._hash_key("roadmap_prep", payload)
        cached_row = self._get_cached_row(db, cache_key)
        if cached_row:
            try:
                parsed = RoadmapGuidanceSchema.model_validate_json(cached_row.response_text)
                is_groq = "gpt-oss" in (cached_row.model_name or "") or "openai/" in (cached_row.model_name or "")
                return {
                    "overview": parsed.overview,
                    "skill_tips": parsed.skill_tips,
                    "source": "groq_cache" if is_groq else "gemini_cache",
                }
            except ValidationError:
                pass

        target_skills = list(dict.fromkeys([*immediate_skills[:4], *short_term_skills[:3]]))
        sys_prompt = (
            "You prepare personalized study roadmaps for StudentPulse AI. "
            "Return ONLY valid JSON with exact keys: "
            '"overview" (2-3 crisp sentences prioritizing immediate skills then short-term skills) and '
            '"skill_tips" (object mapping each provided skill name to one concise, practical action step). '
            "Do not invent scores or hours."
        )
        usr_prompt = f"ROADMAP_INPUT: {json.dumps({'role': job_role_title, 'target_skills': target_skills, 'uncovered_outside_courses': uncovered_skills[:4]})}"

        # 1. Try Groq (openai/gpt-oss-120b)
        if self._groq_client:
            try:
                resp = self._groq_client.chat.completions.create(
                    model=self.settings.groq_model,
                    messages=[
                        {"role": "system", "content": sys_prompt},
                        {"role": "user", "content": usr_prompt},
                    ],
                    response_format={"type": "json_object"},
                    temperature=0.3,
                    max_completion_tokens=1024,
                    reasoning_effort="low",
                )
                raw = (resp.choices[0].message.content or "").strip()
                parsed = RoadmapGuidanceSchema.model_validate_json(raw)
                self._save_cache(db, cache_key, "roadmap_prep", parsed.model_dump_json(), self.settings.groq_model)
                return {"overview": parsed.overview, "skill_tips": parsed.skill_tips, "source": "groq"}
            except Exception as exc:
                logger.warning("Groq roadmap preparation failed (%s); falling back to Gemini.", exc)

        # 2. Fallback to Gemini (gemini-2.5-flash)
        if self._client:
            try:
                resp = self._client.models.generate_content(
                    model=self.settings.gemini_model,
                    contents=f"{sys_prompt}\n{usr_prompt}",
                    config=types.GenerateContentConfig(
                        temperature=0.3,
                        response_mime_type="application/json",
                        response_schema=RoadmapGuidanceSchema,
                    ),
                )
                parsed = RoadmapGuidanceSchema.model_validate_json(resp.text)
                self._save_cache(db, cache_key, "roadmap_prep", parsed.model_dump_json(), self.settings.gemini_model)
                return {"overview": parsed.overview, "skill_tips": parsed.skill_tips, "source": "gemini"}
            except Exception as exc:
                logger.warning("Gemini roadmap fallback failed; using deterministic overview: %s", exc)

        # 3. Deterministic fallback
        return {
            "overview": self._deterministic_roadmap_fallback(job_role_title, immediate_skills, short_term_skills),
            "skill_tips": {},
            "source": "deterministic_fallback",
        }

    def generate_validated_question(
        self,
        skill_name: str,
        job_role_title: str,
        difficulty: str = "intermediate",
    ) -> Optional[GeneratedQuestionSchema]:
        """Generate 1 diagnostic MCQ via Groq (openai/gpt-oss-120b) with Gemini 2.5 Flash fallback."""
        prompt = (
            f"Generate 1 rigorous diagnostic question testing '{skill_name}' "
            f"for an aspiring '{job_role_title}' at '{difficulty}' difficulty. "
            'Return JSON with keys: "prompt" (string), "difficulty" ("beginner"|"intermediate"|"advanced"), '
            '"question_type" ("mcq" or "conceptual"), "explanation" (concise rationale), and '
            '"options" (array of exactly 4 objects with "option_text" and "is_correct", where EXACTLY 1 has is_correct=true).'
        )

        # 1. Primary: Groq (openai/gpt-oss-120b)
        if self._groq_client:
            try:
                response = self._groq_client.chat.completions.create(
                    model=self.settings.groq_model,
                    messages=[
                        {
                            "role": "system",
                            "content": "You output strictly valid JSON for technical diagnostic assessments with 4 options and exactly 1 correct answer.",
                        },
                        {"role": "user", "content": prompt},
                    ],
                    response_format={"type": "json_object"},
                    temperature=0.4,
                    max_completion_tokens=1024,
                    reasoning_effort="low",
                )
                raw = (response.choices[0].message.content or "").strip()
                parsed = GeneratedQuestionSchema.model_validate_json(raw)
                correct_count = sum(1 for opt in parsed.options if opt.is_correct)
                if correct_count == 1:
                    return parsed
                logger.warning("Discarded Groq question with %d correct options", correct_count)
            except (ValidationError, Exception) as exc:
                logger.warning("Groq question generation failed (%s); trying Gemini fallback.", exc)

        # 2. Fallback: Gemini (gemini-2.5-flash)
        if not self._client:
            return None

        try:
            response = self._client.models.generate_content(
                model=self.settings.gemini_model,
                contents=prompt,
                config=types.GenerateContentConfig(
                    temperature=0.4,
                    response_mime_type="application/json",
                    response_schema=GeneratedQuestionSchema,
                ),
            )
            parsed = GeneratedQuestionSchema.model_validate_json(response.text)
            correct_count = sum(1 for opt in parsed.options if opt.is_correct)
            if correct_count != 1:
                logger.warning("Discarded Gemini fallback question with %d correct options", correct_count)
                return None
            return parsed
        except (ValidationError, Exception) as exc:
            logger.warning("Gemini fallback question generation failed: %s", exc)
            return None

    def _call_json_with_fallback(
        self,
        schema_cls,
        system_prompt: str,
        user_prompt: str,
        max_tokens: int = 1024,
        temperature: float = 0.3,
    ) -> Optional[tuple]:
        """Try Groq JSON mode first, then Gemini structured output; returns (parsed_model, source)."""
        if self._groq_client:
            try:
                resp = self._groq_client.chat.completions.create(
                    model=self.settings.groq_model,
                    messages=[
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_prompt},
                    ],
                    response_format={"type": "json_object"},
                    temperature=temperature,
                    max_completion_tokens=max(1024, max_tokens),
                    reasoning_effort="low",
                )
                raw = (resp.choices[0].message.content or "").strip()
                parsed = schema_cls.model_validate_json(raw)
                return parsed, "groq"
            except (ValidationError, Exception) as exc:
                logger.warning("Groq JSON generation failed (%s); falling back to Gemini.", exc)

        if self._client:
            try:
                resp = self._client.models.generate_content(
                    model=self.settings.gemini_model,
                    contents=f"{system_prompt}\n{user_prompt}",
                    config=types.GenerateContentConfig(
                        temperature=temperature,
                        response_mime_type="application/json",
                        response_schema=schema_cls,
                    ),
                )
                parsed = schema_cls.model_validate_json(resp.text)
                return parsed, "gemini"
            except (ValidationError, Exception) as exc:
                logger.warning("Gemini JSON fallback failed: %s", exc)

        return None

    def transcribe_interview_audio(self, audio_bytes: bytes, filename: str = "answer.webm") -> dict:
        """Transcribe spoken candidate answer audio using Groq Whisper (whisper-large-v3-turbo -> whisper-large-v3)."""
        if not self._groq_client:
            raise RuntimeError("Groq API key is not configured for Whisper speech-to-text.")
        if not audio_bytes:
            raise ValueError("Uploaded audio recording is empty.")

        models_to_try = [self.settings.groq_whisper_model]
        if self.settings.groq_whisper_fallback_model not in models_to_try:
            models_to_try.append(self.settings.groq_whisper_fallback_model)

        last_exc: Optional[Exception] = None
        for model_name in models_to_try:
            try:
                resp = self._groq_client.audio.transcriptions.create(
                    file=(filename, audio_bytes),
                    model=model_name,
                    language="en",
                    response_format="verbose_json",
                )
                transcript = (getattr(resp, "text", None) or "").strip()
                duration = getattr(resp, "duration", None)
                return {
                    "transcript": transcript,
                    "duration_seconds": round(float(duration), 2) if duration is not None else None,
                    "model": model_name,
                }
            except Exception as exc:
                last_exc = exc
                logger.warning("Groq Whisper model %s failed (%s)", model_name, exc)

        raise RuntimeError(f"Whisper audio transcription failed: {last_exc}")

    def generate_mock_interview_questions(
        self,
        job_role_title: str,
        skill_candidates: List[dict],
        question_count: int = 5,
    ) -> List[dict]:
        """Generate role-specific spoken mock interview questions via Groq (fallback Gemini -> deterministic)."""
        trimmed_skills = [
            {"skill_name": s["skill_name"], "skill_id": s["skill_id"], "difficulty": s.get("difficulty", "intermediate")}
            for s in skill_candidates[:question_count]
        ]
        sys_prompt = (
            "You are a senior technical interviewer conducting a live spoken mock interview. "
            "Return ONLY valid JSON with key \"questions\", an array of exact length requested. "
            "Each item must have keys: \"skill_name\", \"difficulty\" (\"beginner\"|\"intermediate\"|\"advanced\"), "
            "and \"question_text\" (a concise, clear spoken interview question that a candidate can answer verbally in 1-2 minutes)."
        )
        usr_prompt = json.dumps(
            {
                "target_role": job_role_title,
                "question_count": question_count,
                "skills_to_cover": [s["skill_name"] for s in trimmed_skills],
            }
        )
        res = self._call_json_with_fallback(
            InterviewQuestionListSchema,
            sys_prompt,
            usr_prompt,
            max_tokens=1400,
            temperature=0.4,
        )
        skill_id_by_name = {s["skill_name"].lower(): s["skill_id"] for s in skill_candidates}
        if res is not None:
            parsed, _source = res
            questions = []
            for idx, q in enumerate(parsed.questions[:question_count]):
                fallback_skill = skill_candidates[idx % len(skill_candidates)]
                matched_sid = skill_id_by_name.get(q.skill_name.lower(), fallback_skill["skill_id"])
                questions.append(
                    {
                        "skill_id": matched_sid,
                        "skill_name": q.skill_name if q.skill_name.lower() in skill_id_by_name else fallback_skill["skill_name"],
                        "difficulty": q.difficulty,
                        "question_text": q.question_text,
                    }
                )
            if len(questions) >= 1:
                # Pad deterministically if model returned fewer than requested
                while len(questions) < question_count:
                    sk = skill_candidates[len(questions) % len(skill_candidates)]
                    questions.append(self._deterministic_interview_question(sk, job_role_title, len(questions)))
                return questions

        return [
            self._deterministic_interview_question(
                skill_candidates[i % len(skill_candidates)],
                job_role_title,
                i,
            )
            for i in range(question_count)
        ]

    def evaluate_interview_answer(
        self,
        question_text: str,
        skill_name: str,
        job_role_title: str,
        transcript_text: str,
    ) -> dict:
        """Evaluate a transcribed spoken interview answer using Groq (fallback Gemini -> deterministic rubric)."""
        cleaned = (transcript_text or "").strip()
        if len(cleaned.split()) < 3:
            return {
                "technical_accuracy": 15.0,
                "clarity_score": 20.0,
                "completeness_score": 10.0,
                "turn_score": 15.0,
                "strengths": ["Attempted the question"],
                "improvements": [
                    "Provide a detailed explanation defining core concepts, trade-offs, and a concrete example."
                ],
                "feedback": "Your recorded answer was too brief to demonstrate technical depth. Try structuring your spoken response as Concept -> How it works -> Real-world example.",
                "source": "deterministic_fallback",
            }

        sys_prompt = (
            "You are a technical interview evaluator. Evaluate the candidate's transcribed spoken answer rigorously. "
            "Return ONLY valid JSON with exact keys: "
            '"technical_accuracy" (0-100 number), "clarity_score" (0-100 number), "completeness_score" (0-100 number), '
            '"strengths" (array of 1-3 short bullet strings), "improvements" (array of 1-3 short actionable bullet strings), '
            'and "feedback" (2-3 constructive sentences).'
        )
        usr_prompt = json.dumps(
            {
                "target_role": job_role_title,
                "skill": skill_name,
                "interview_question": question_text,
                "candidate_transcript": cleaned[:3000],
            }
        )
        res = self._call_json_with_fallback(
            InterviewAnswerEvaluationSchema,
            sys_prompt,
            usr_prompt,
            max_tokens=1024,
            temperature=0.25,
        )
        if res is not None:
            parsed, source = res
            tech = round(float(parsed.technical_accuracy), 2)
            clarity = round(float(parsed.clarity_score), 2)
            completeness = round(float(parsed.completeness_score), 2)
            turn_score = round((0.50 * tech) + (0.25 * completeness) + (0.25 * clarity), 2)
            return {
                "technical_accuracy": tech,
                "clarity_score": clarity,
                "completeness_score": completeness,
                "turn_score": turn_score,
                "strengths": parsed.strengths[:3] or ["Clear attempt at explaining the concept."],
                "improvements": parsed.improvements[:3] or ["Include a concrete production trade-off or example."],
                "feedback": parsed.feedback,
                "source": source,
            }

        # Deterministic rubric fallback
        word_count = len(cleaned.split())
        completeness = min(82.0, max(35.0, word_count * 1.4))
        clarity = 74.0 if word_count >= 18 else 52.0
        technical = min(80.0, 42.0 + (word_count * 0.7))
        turn_score = round((0.50 * technical) + (0.25 * completeness) + (0.25 * clarity), 2)
        return {
            "technical_accuracy": round(technical, 2),
            "clarity_score": round(clarity, 2),
            "completeness_score": round(completeness, 2),
            "turn_score": turn_score,
            "strengths": [f"Addressed {skill_name} in {word_count} spoken words."],
            "improvements": [
                f"Connect {skill_name} directly to measurable performance or architectural trade-offs for {job_role_title}."
            ],
            "feedback": (
                f"Your answer covered {skill_name} clearly ({word_count} words). "
                "Strengthen future responses by walking through concrete edge cases and examples."
            ),
            "source": "deterministic_fallback",
        }

    def summarize_mock_interview(
        self,
        job_role_title: str,
        overall_score: float,
        technical_score: float,
        communication_score: float,
        turn_summaries: List[dict],
    ) -> dict:
        """Synthesize an end-of-interview coaching summary via Groq (fallback Gemini -> deterministic)."""
        sys_prompt = (
            "You are a career interview coach. Based strictly on the verified scores and turn feedback below, "
            "write 3 concise sentences summarizing the candidate's mock interview performance and top next practice priority."
        )
        usr_prompt = json.dumps(
            {
                "role": job_role_title,
                "overall_score": overall_score,
                "technical_score": technical_score,
                "communication_score": communication_score,
                "turns": turn_summaries[:6],
            }
        )
        groq_text = self._call_groq_text(sys_prompt, usr_prompt, max_tokens=512)
        if groq_text:
            return {"text": groq_text, "source": "groq"}
        gem_text = self._call_gemini_text(f"{sys_prompt}\n{usr_prompt}", max_output_tokens=260)
        if gem_text:
            return {"text": gem_text, "source": "gemini"}
        return {
            "text": (
                f"You achieved {overall_score:.1f}% overall in your {job_role_title} mock interview "
                f"(Technical: {technical_score:.1f}%, Communication Clarity: {communication_score:.1f}%). "
                "Review the per-turn improvement bullets and practice answering with structured examples."
            ),
            "source": "deterministic_fallback",
        }

    def evaluate_github_project_narrative(
        self,
        repo_name: str,
        job_role_title: str,
        readme_excerpt: str,
        extension_breakdown: Dict[str, int],
        matched_skills: List[str],
        deterministic_scores: dict,
    ) -> dict:
        """Judge what a student built from their GitHub README and file extensions via Groq (fallback Gemini)."""
        sys_prompt = (
            "You are a senior engineering hiring reviewer evaluating a student's GitHub repository. "
            "Read the README excerpt, file extension distribution, and matched skills, then return ONLY valid JSON with exact keys: "
            '"ai_summary" (3 crisp sentences explaining what the student built and how well it prepares them for the target role), '
            '"strengths" (2-4 concise strengths grounded in observed files/README), and '
            '"recommendations" (2-4 concrete technical/documentation upgrades).'
        )
        usr_prompt = json.dumps(
            {
                "repository": repo_name,
                "target_role": job_role_title,
                "file_extensions": extension_breakdown,
                "matched_role_skills": matched_skills,
                "scores": deterministic_scores,
                "readme_excerpt": (readme_excerpt or "No README found.")[:3500],
            }
        )
        res = self._call_json_with_fallback(
            ProjectNarrativeEvaluationSchema,
            sys_prompt,
            usr_prompt,
            max_tokens=1024,
            temperature=0.3,
        )
        if res is not None:
            parsed, source = res
            return {
                "ai_summary": parsed.ai_summary,
                "strengths": parsed.strengths[:4],
                "recommendations": parsed.recommendations[:4],
                "source": source,
            }

        top_exts = ", ".join(f"{k} ({v})" for k, v in list(extension_breakdown.items())[:5]) or "no source extensions detected"
        matched_str = ", ".join(matched_skills[:4]) or "foundational engineering"
        return {
            "ai_summary": (
                f"Repository {repo_name} demonstrates applied work across {top_exts} aligned with {matched_str} "
                f"for {job_role_title} (Project Score: {deterministic_scores.get('project_score', 0):.1f}%). "
                "File structure and documentation were analyzed deterministically from repository tree and README."
            ),
            "strengths": [
                f"File footprint spans {len(extension_breakdown)} distinct file extension types ({top_exts}).",
                f"Demonstrates {len(matched_skills)} target skill signal(s): {matched_str}." if matched_skills else "Clean repository baseline uploaded to GitHub.",
            ],
            "recommendations": [
                "Expand README with architecture diagram, setup steps, and verified test output."
                if deterministic_scores.get("documentation_score", 0) < 75
                else "Keep README updated with benchmark metrics and deployment instructions.",
                "Add automated unit/integration tests and CI workflow files to raise production readiness."
                if deterministic_scores.get("architecture_score", 0) < 80
                else "Consider containerizing with a multi-stage Dockerfile for reproducible deployment.",
            ],
            "source": "deterministic_fallback",
        }

    @staticmethod
    def _deterministic_interview_question(skill: dict, job_role_title: str, idx: int) -> dict:
        skill_name = skill["skill_name"]
        templates = [
            f"Explain the core principles of {skill_name} and walk through how you apply it in a production {job_role_title} project.",
            f"Describe a common pitfall or performance bottleneck in {skill_name} and how you diagnose and resolve it.",
            f"Compare two design approaches or tools within {skill_name} and explain when you would choose each for {job_role_title}.",
        ]
        return {
            "skill_id": skill["skill_id"],
            "skill_name": skill_name,
            "difficulty": skill.get("difficulty", "intermediate"),
            "question_text": templates[idx % len(templates)],
        }

    @staticmethod
    def _deterministic_gap_fallback(
        role_title: str,
        readiness: float,
        top_gaps: List[dict],
        uncovered: List[str],
    ) -> str:
        gap_names = ", ".join(g["skill_name"] for g in top_gaps[:3]) if top_gaps else "core role competencies"
        uncovered_note = (
            f" Skills not covered by your current courses ({', '.join(uncovered[:3])}) require dedicated self-study."
            if uncovered
            else " Your current courses touch the core role areas, so focus on hands-on practice."
        )
        return (
            f"Your current career readiness for {role_title} is {readiness:.1f}%. "
            f"The highest-impact improvement opportunities are {gap_names}."
            f"{uncovered_note}"
        )

    @staticmethod
    def _deterministic_curriculum_fallback(
        role_title: str,
        coverage: float,
        course_matches: List[dict],
        uncovered: List[str],
    ) -> str:
        mapped_courses = [c["student_subject_name"] for c in course_matches if c["mapped_career_skills"]]
        course_str = ", ".join(mapped_courses[:3]) if mapped_courses else "your enrolled courses"
        uncovered_str = ", ".join(uncovered[:3]) if uncovered else "none"
        return (
            f"Your active coursework ({course_str}) covers {coverage:.1f}% of the weighted skills required for {role_title}. "
            "Course enrollment establishes theoretical exposure, while diagnostic assessments verify real proficiency. "
            f"Outside-curriculum priorities to supplement independently: {uncovered_str}."
        )

    @staticmethod
    def _deterministic_roadmap_fallback(
        role_title: str,
        immediate: List[str],
        short_term: List[str],
    ) -> str:
        imm = ", ".join(immediate[:3]) if immediate else "foundational diagnostics"
        st = ", ".join(short_term[:3]) if short_term else "applied portfolio projects"
        return (
            f"To accelerate readiness for {role_title}, begin with immediate focus on {imm}. "
            f"Once benchmark gaps narrow, progress into short-term applied milestones covering {st} and retake assessments to log growth."
        )


AIAdvisorService = GeminiAdvisorService
