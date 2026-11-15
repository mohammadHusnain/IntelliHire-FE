"""The two CV pipelines (rule-based with embeddings, and the AI review), their blend, and the manual/automated switch."""
from decimal import Decimal

import pytest

from apps.common.choices import MemberRole
from apps.Module4_ApplicationManagement.models import Application
from apps.Module5_Foundation.ai.errors import AIUnavailable
from apps.Module5_Foundation.ai.providers.fake import FakeProvider

from ..models import CVMatch
from ..services import pipeline, scoring
from ..services.config import config_for
from .conftest import parsed_cv

pytestmark = [pytest.mark.django_db, pytest.mark.ai_review]


def review(skills=80, experience=70, responsibilities=60, education=100, impact=50):
    def item(score):
        return {"score": score, "evidence": "Shown in the CV."}

    return {
        "criteria": {
            "skills_fit": item(skills), "experience_relevance": item(experience), "responsibilities_fit": item(responsibilities),
            "education_fit": item(education), "impact": item(impact),
        },
        "summary": "Strong backend profile with a gap in React.",
        "strengths": ["Four years of Django APIs"],
        "concerns": ["No React experience"],
    }  # fmt: skip


def run(application_factory, job, *replies):
    application = application_factory(job)
    FakeProvider.queue_chat(*replies)
    assert pipeline.analyse(application.pk) == "completed"
    return Application.objects.select_related("cv_match", "cv_analysis").get(pk=application.pk)


class TestScoring:
    def test_review_score_weighs_the_criteria_in_code(self):
        criteria = review()["criteria"]
        # 80*30 + 70*25 + 60*25 + 100*10 + 50*10 = 7150 -> 71.5
        assert scoring.ai_review_score(criteria) == Decimal("71.50")

    def test_blend_mixes_by_the_ai_weight_and_falls_back_to_the_rules(self):
        assert scoring.blend(60, 80, 50) == Decimal("70.00")
        assert scoring.blend(60, 80, 25) == Decimal("65.00")
        assert scoring.blend(60, None, 50) == Decimal("60.00")

    def test_the_review_reads_the_whole_job(self, job):
        job.salary_min, job.soft_skills, job.work_mode = 100, ["Ownership"], "remote"
        text = scoring.job_review_text(job)
        assert "Backend Developer" in text and "Design endpoints." in text and "Ownership" in text and "Remote" in text


class TestPipeline:
    def test_final_score_blends_both_pipelines(self, application_factory, job):
        application = run(application_factory, job, parsed_cv(), review(), {"explanation": "Both agree."})
        match = application.cv_match
        assert match.rule_score is not None and match.ai_score == Decimal("71.50")
        assert match.score == scoring.blend(match.rule_score, match.ai_score, 50)
        assert match.ai_review["concerns"] == ["No React experience"] and match.ai_review["criteria"]["skills_fit"]["score"] == 80
        assert match.explanation == "Both agree." and match.weights_used["ai_review"] == 50
        # The review got the full job and the redacted CV, fenced.
        call = next(c for c in FakeProvider.calls if "senior technical recruiter" in (c.get("system") or ""))
        assert "Design endpoints." in call["user"] and "<<<CV" in call["user"] and "sara.malik@example.com" not in call["user"]

    def test_a_failed_review_leaves_the_rule_based_score(self, application_factory, job):
        application = run(application_factory, job, parsed_cv(), AIUnavailable("down"), AIUnavailable("down"), {"explanation": "x"})
        match = application.cv_match
        assert match.ai_score is None and match.score == match.rule_score
        assert "ai_review_unavailable" in application.cv_analysis.flags

    def test_weight_zero_turns_the_review_off(self, application_factory, job):
        config = config_for(job)
        config.weight_ai_review = 0
        config.save()
        application = run(application_factory, job, parsed_cv(), {"explanation": "x"})
        assert application.cv_match.ai_score is None and "ai_review_unavailable" not in application.cv_analysis.flags

    def test_rescore_reuses_the_review_until_the_job_text_changes(self, application_factory, job):
        application = run(application_factory, job, parsed_cv(), review(), {"explanation": "x"})
        calls = len(FakeProvider.calls)
        assert pipeline.rescore(application.pk)
        assert not any("senior technical recruiter" in (c.get("system") or "") for c in FakeProvider.calls[calls:])

        job.responsibilities = "Design endpoints and lead the React front end."
        job.save()
        FakeProvider.queue_chat(review(skills=40))
        assert pipeline.rescore(application.pk)
        match = CVMatch.objects.get(application=application)
        assert match.ai_review["criteria"]["skills_fit"]["score"] == 40


class TestMode:
    def url(self, job):
        return f"/api/jobs/{job.pk}/screening-config/"

    def test_defaults_are_manual_with_threshold_70(self, clients, job):
        data = clients[MemberRole.ADMIN].get(self.url(job)).json()
        assert data["mode"] == "manual" and data["shortlist_threshold"] == 70 and data["weight_ai_review"] == 50

    def test_automated_turns_on_every_switch_and_manual_turns_the_moves_off(self, clients, job):
        client = clients[MemberRole.HR_MANAGER]
        data = client.put(self.url(job), {"mode": "automated", "shortlist_threshold": 65}, format="json").json()
        assert data["mode"] == "automated" and data["auto_shortlist"] and data["invite_on_shortlist"] and data["auto_analyse"]
        assert data["shortlist_threshold"] == 65
        data = client.put(self.url(job), {"mode": "manual"}, format="json").json()
        assert data["mode"] == "manual" and not data["auto_shortlist"] and not data["invite_on_shortlist"] and data["auto_analyse"]

    def test_recruiters_cannot_change_the_mode(self, clients, job):
        assert clients[MemberRole.RECRUITER].put(self.url(job), {"mode": "automated"}, format="json").status_code == 403

    def test_ai_weight_is_bounded(self, clients, job):
        response = clients[MemberRole.ADMIN].put(self.url(job), {"weight_ai_review": 101}, format="json")
        assert response.status_code == 400

    def test_automated_role_shortlists_and_invites_without_a_person(self, clients, application_factory, job):
        from apps.Module7_Interviews.models import InterviewSession

        clients[MemberRole.ADMIN].put(self.url(job), {"mode": "automated", "shortlist_threshold": 50}, format="json")
        job.required_skills = ["Python", "Django"]
        job.save()
        application = run(application_factory, job, parsed_cv(), review(90, 90, 90, 90, 90), {"explanation": "x"})
        assert application.status == "interview"
        session = InterviewSession.objects.get(application=application)
        assert session.kind == "screening" and session.status == "invited"
