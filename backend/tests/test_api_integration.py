"""End-to-end API integration tests covering auth, onboarding, assessment, gap analysis, curriculum, roadmap, and isolation."""

import uuid

from sqlalchemy import select

from app.models.entities import AssessmentOption
from tests.conftest import make_auth_headers


def test_auth_required_and_invalid_token_rejected(test_env):
    client, _ = test_env

    # Unauthenticated request to protected endpoint -> 401
    res = client.get("/api/profile")
    assert res.status_code == 401

    # Tampered token -> 401
    bad = client.get("/api/profile", headers={"Authorization": "Bearer invalid.jwt.token"})
    assert bad.status_code == 401


def test_reference_catalog_endpoints(test_env):
    client, _ = test_env

    cats = client.get("/api/careers/categories")
    assert cats.status_code == 200
    cat_list = cats.json()
    assert len(cat_list) >= 7

    ds_cat = next(c for c in cat_list if c["slug"] == "data-science-analytics")
    roles = client.get(f"/api/job-roles?category_id={ds_cat['id']}")
    assert roles.status_code == 200
    role_list = roles.json()
    assert any(r["slug"] == "data-scientist" for r in role_list)

    ds_role = next(r for r in role_list if r["slug"] == "data-scientist")
    detail = client.get(f"/api/job-roles/{ds_role['id']}")
    assert detail.status_code == 200
    assert len(detail.json()["skills"]) >= 8

    domains = client.get("/api/competencies/domains")
    assert domains.status_code == 200
    assert len(domains.json()) == 4

    comps = client.get("/api/competencies?limit=5")
    assert comps.status_code == 200
    assert comps.json()["total"] >= 450

    academic_opts = client.get("/api/reference/academic-options")
    assert academic_opts.status_code == 200
    opts_data = academic_opts.json()
    assert len(opts_data["institutions"]) >= 5
    assert len(opts_data["programs"]) >= 5
    assert len(opts_data["semesters"]) >= 8

    skills = client.get("/api/skills")
    assert skills.status_code == 200
    skill_detail = client.get(f"/api/skills/{skills.json()[0]['id']}")
    assert skill_detail.status_code == 200
    assert skill_detail.json()["competency_count"] >= 1

    benchmarks = client.get(f"/api/competencies/benchmarks?job_role_id={ds_role['id']}&limit=10")
    assert benchmarks.status_code == 200
    assert benchmarks.json()["total"] >= 10


def test_full_student_journey_and_isolation(test_env):
    client, SessionLocal = test_env

    student_a_id = uuid.uuid4()
    student_b_id = uuid.uuid4()
    headers_a = make_auth_headers(student_a_id, "sarthak@university.edu", "Sarthak Sharma")
    headers_b = make_auth_headers(student_b_id, "other@university.edu", "Other Student")

    # Fetch Data Science category and Data Scientist role
    cats = client.get("/api/careers/categories").json()
    ds_cat = next(c for c in cats if c["slug"] == "data-science-analytics")
    roles = client.get(f"/api/job-roles?category_id={ds_cat['id']}").json()
    ds_role = next(r for r in roles if r["slug"] == "data-scientist")

    # 1. Onboarding submission
    onboard_res = client.post(
        "/api/profile/onboarding",
        headers=headers_a,
        json={
            "institution_name": "Delhi Technological University",
            "program_name": "B.Tech in Computer Science & Engineering",
            "specialization": "Data Science",
            "current_semester": 5,
            "academic_year": "2026-2027",
            "career_category_id": ds_cat["id"],
            "job_role_id": ds_role["id"],
            "courses": [
                {"subject_name": "Database Management Systems", "subject_code": "CS301", "semester": 5, "credits": 4},
                {"subject_name": "Java Programming", "subject_code": "CS201", "semester": 5, "credits": 4},
                {"subject_name": "Mathematics", "subject_code": "MA201", "semester": 5, "credits": 4},
                {"subject_name": "Operating Systems", "subject_code": "CS302", "semester": 5, "credits": 4},
            ],
        },
    )
    assert onboard_res.status_code == 200
    profile_a = onboard_res.json()
    assert profile_a["onboarding_completed"] is True
    assert len(profile_a["courses"]) == 4

    # 2. Curriculum mapping before assessment: covered > 0, mastered == 0
    curr_res = client.get("/api/curriculum-mapping", headers=headers_a)
    assert curr_res.status_code == 200
    curr_data = curr_res.json()
    assert curr_data["covered_skills_count"] >= 3
    assert curr_data["mastered_skills_count"] == 0
    assert curr_data["uncovered_skills_count"] >= 1

    # 3. Start diagnostic assessment
    start_res = client.post(
        "/api/assessments/start",
        headers=headers_a,
        json={"question_count": 10, "include_ai_question": False},
    )
    assert start_res.status_code == 201
    session = start_res.json()
    assert len(session["questions"]) == 10
    assessment_id = session["assessment_id"]

    # Student B cannot view Student A's assessment
    b_get = client.get(f"/api/assessments/{assessment_id}", headers=headers_b)
    assert b_get.status_code == 404

    # Incomplete submission must fail with 400
    incomplete = client.post(
        f"/api/assessments/{assessment_id}/submit",
        headers=headers_a,
        json={
            "answers": [
                {
                    "question_id": session["questions"][0]["id"],
                    "selected_option_id": session["questions"][0]["options"][0]["id"],
                }
            ]
        },
    )
    assert incomplete.status_code == 400

    # Lookup correct option for first 7 questions and wrong option for remaining 3
    with SessionLocal() as db:
        answers_payload = []
        for idx, q in enumerate(session["questions"]):
            opts = db.scalars(
                select(AssessmentOption).where(AssessmentOption.question_id == uuid.UUID(q["id"]))
            ).all()
            chosen = next(o for o in opts if o.is_correct is (idx < 7))
            answers_payload.append(
                {"question_id": q["id"], "selected_option_id": str(chosen.id), "time_spent_seconds": 15}
            )

    submit_res = client.post(
        f"/api/assessments/{assessment_id}/submit",
        headers=headers_a,
        json={"answers": answers_payload},
    )
    assert submit_res.status_code == 200
    result_data = submit_res.json()
    assert result_data["correct_answers"] == 7
    assert result_data["overall_score"] > 0
    assert len(result_data["question_reviews"]) == 10
    assert result_data["previous_score"] is None

    # Duplicate submission must fail with 409
    dup_submit = client.post(
        f"/api/assessments/{assessment_id}/submit",
        headers=headers_a,
        json={"answers": answers_payload},
    )
    assert dup_submit.status_code == 409

    # Completed result retrieval & cross-student isolation
    res_get = client.get(f"/api/assessments/{assessment_id}/result", headers=headers_a)
    assert res_get.status_code == 200
    assert res_get.json()["overall_score"] == result_data["overall_score"]
    b_res_get = client.get(f"/api/assessments/{assessment_id}/result", headers=headers_b)
    assert b_res_get.status_code == 404

    # History preserves completed attempt
    hist_res = client.get("/api/assessments/history", headers=headers_a)
    assert hist_res.status_code == 200
    assert len(hist_res.json()) == 1

    # 4. Skill gap analysis uses real scores and avoids duplicate identical snapshots
    gap_res = client.get("/api/skill-analysis", headers=headers_a)
    assert gap_res.status_code == 200
    gap_data = gap_res.json()
    assert gap_data["career_readiness_score"] > 0
    assert len(gap_data["items"]) >= 8

    gap_res_repeat = client.get("/api/skill-analysis", headers=headers_a)
    assert gap_res_repeat.status_code == 200
    assert gap_res_repeat.json()["analysis_id"] == gap_data["analysis_id"]

    gap_hist = client.get("/api/skill-analysis/history", headers=headers_a)
    assert gap_hist.status_code == 200
    assert len(gap_hist.json()) == 1

    # 5. Roadmap generation and task completion persistence
    roadmap_res = client.get("/api/roadmap", headers=headers_a)
    assert roadmap_res.status_code == 200
    roadmap = roadmap_res.json()
    assert len(roadmap["tasks"]) >= 8
    first_task_id = roadmap["tasks"][0]["id"]

    # Student B cannot mutate Student A's roadmap task
    b_patch = client.patch(
        f"/api/roadmap/tasks/{first_task_id}",
        headers=headers_b,
        json={"status": "completed"},
    )
    assert b_patch.status_code == 404

    a_patch = client.patch(
        f"/api/roadmap/tasks/{first_task_id}",
        headers=headers_a,
        json={"status": "completed"},
    )
    assert a_patch.status_code == 200
    assert a_patch.json()["status"] == "completed"
    assert a_patch.json()["progress_percentage"] == 100

    # 6. Course CRUD + isolation + Dashboard & longitudinal skill progress
    add_course_res = client.post(
        "/api/courses",
        headers=headers_a,
        json={"subject_name": "Machine Learning", "subject_code": "CS401", "semester": 5, "credits": 4},
    )
    assert add_course_res.status_code == 201
    new_course_id = add_course_res.json()["id"]

    # Duplicate course rejected with 409
    dup_course = client.post(
        "/api/courses",
        headers=headers_a,
        json={"subject_name": "Machine Learning", "subject_code": "CS401", "semester": 5, "credits": 4},
    )
    assert dup_course.status_code == 409

    # Student B cannot update or delete Student A's course
    assert (
        client.patch(f"/api/courses/{new_course_id}", headers=headers_b, json={"credits": 3}).status_code
        == 404
    )
    assert client.delete(f"/api/courses/{new_course_id}", headers=headers_b).status_code == 404

    patch_course = client.patch(
        f"/api/courses/{new_course_id}", headers=headers_a, json={"credits": 3.5}
    )
    assert patch_course.status_code == 200
    assert patch_course.json()["credits"] == 3.5

    # Roadmap auto-syncs curriculum coverage when courses change while preserving completed task
    roadmap_after_course = client.get("/api/roadmap", headers=headers_a).json()
    assert any(t["status"] == "completed" for t in roadmap_after_course["tasks"])

    dash_res = client.get("/api/analytics/dashboard", headers=headers_a)
    assert dash_res.status_code == 200
    dash = dash_res.json()
    assert dash["assessments_completed"] == 1
    assert dash["roadmap_completion_percentage"] > 0
    assert dash["curriculum_coverage_score"] > 0

    progress_res = client.get("/api/analytics/skill-progress", headers=headers_a)
    assert progress_res.status_code == 200
    assert len(progress_res.json()) >= 5

    # 7. Retake assessment computes historical score_delta
    retake_start = client.post(
        "/api/assessments/start",
        headers=headers_a,
        json={"question_count": 8, "include_ai_question": False},
    )
    assert retake_start.status_code == 201
    retake_session = retake_start.json()
    with SessionLocal() as db:
        retake_answers = []
        for q in retake_session["questions"]:
            opts = db.scalars(
                select(AssessmentOption).where(AssessmentOption.question_id == uuid.UUID(q["id"]))
            ).all()
            chosen = next(o for o in opts if o.is_correct is True)
            retake_answers.append(
                {"question_id": q["id"], "selected_option_id": str(chosen.id), "time_spent_seconds": 10}
            )
    retake_submit = client.post(
        f"/api/assessments/{retake_session['assessment_id']}/submit",
        headers=headers_a,
        json={"answers": retake_answers},
    )
    assert retake_submit.status_code == 200
    retake_result = retake_submit.json()
    assert retake_result["overall_score"] == 100.0
    assert retake_result["previous_score"] == result_data["overall_score"]
    assert retake_result["score_delta"] > 0

    # 8. Changing career goal recalculates skill analysis while preserving assessment history
    be_role = client.get("/api/job-roles").json()
    backend_role = next(r for r in be_role if r["slug"] == "backend-engineer")
    upd_res = client.patch(
        "/api/profile",
        headers=headers_a,
        json={"job_role_id": backend_role["id"]},
    )
    assert upd_res.status_code == 200
    assert upd_res.json()["job_role_title"] == "Backend Software Engineer"

    new_gap_res = client.get("/api/skill-analysis", headers=headers_a)
    assert new_gap_res.status_code == 200
    assert new_gap_res.json()["job_role_title"] == "Backend Software Engineer"

    hist_after = client.get("/api/assessments/history", headers=headers_a).json()
    assert len(hist_after) == 2


def test_validation_and_error_handling_edges(test_env):
    client, _ = test_env
    student_id = uuid.uuid4()
    headers = make_auth_headers(student_id, "edge@university.edu", "Edge Case Student")

    # Cannot start assessment without a selected job role
    no_role = client.post("/api/assessments/start", headers=headers, json={"question_count": 8})
    assert no_role.status_code == 400

    # Onboarding rejects mismatched category/job_role
    cats = client.get("/api/careers/categories").json()
    roles = client.get("/api/job-roles").json()
    cat_a = cats[0]
    other_role = next(r for r in roles if r["category_id"] != cat_a["id"])
    bad_onboard = client.post(
        "/api/profile/onboarding",
        headers=headers,
        json={
            "institution_name": "IIT Delhi",
            "program_name": "B.Tech CSE",
            "current_semester": 5,
            "academic_year": "2026-2027",
            "career_category_id": cat_a["id"],
            "job_role_id": other_role["id"],
            "courses": [{"subject_name": "DBMS", "semester": 5}],
        },
    )
    assert bad_onboard.status_code == 400
