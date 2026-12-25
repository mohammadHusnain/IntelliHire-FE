from django.urls import path

from . import views

# Mounted at /api/candidate/ (fixed words come before the id so they are never read as one)
urlpatterns = [
    path("coding/languages/", views.LanguagesView.as_view(), name="coding-languages"),
    path("coding/progress/", views.ProgressView.as_view(), name="coding-progress"),
    path("coding/challenges/", views.ChallengeListCreateView.as_view(), name="coding-challenges"),
    path("coding/challenges/<uuid:challenge_id>/", views.ChallengeDetailView.as_view(), name="coding-challenge"),
    path("coding/challenges/<uuid:challenge_id>/regenerate/", views.ChallengeRegenerateView.as_view(), name="coding-challenge-regenerate"),
    path("coding/challenges/<uuid:challenge_id>/attempts/", views.ChallengeAttemptsView.as_view(), name="coding-challenge-attempts"),
    path("coding/attempts/", views.AttemptListView.as_view(), name="coding-attempt-list"),
    path("coding/attempts/<uuid:attempt_id>/", views.AttemptDetailView.as_view(), name="coding-attempt"),
    path("coding/attempts/<uuid:attempt_id>/code/", views.AttemptCodeView.as_view(), name="coding-attempt-code"),
    path("coding/attempts/<uuid:attempt_id>/run/", views.AttemptRunView.as_view(), name="coding-attempt-run"),
    path("coding/attempts/<uuid:attempt_id>/submit/", views.AttemptSubmitView.as_view(), name="coding-attempt-submit"),
    path("coding/attempts/<uuid:attempt_id>/report/", views.AttemptReportView.as_view(), name="coding-attempt-report"),
    path("coding/attempts/<uuid:attempt_id>/grading/retry/", views.GradingRetryView.as_view(), name="coding-grading-retry"),
    path("coding/attempts/<uuid:attempt_id>/insights/retry/", views.InsightsRetryView.as_view(), name="coding-insights-retry"),
]
