from django.urls import path

from . import views

# Mounted at /api/candidate/ (progress comes before the id so it is never read as one)
urlpatterns = [
    path("assessments/", views.AssessmentListCreateView.as_view(), name="assessments"),
    path("assessments/progress/", views.ProgressView.as_view(), name="assessments-progress"),
    path("assessments/<uuid:assessment_id>/", views.AssessmentDetailView.as_view(), name="assessment"),
    path("assessments/<uuid:assessment_id>/regenerate/", views.AssessmentRegenerateView.as_view(), name="assessment-regenerate"),
    path("assessments/<uuid:assessment_id>/attempts/", views.AssessmentAttemptsView.as_view(), name="assessment-attempts"),
    path("assessment-attempts/", views.AttemptListView.as_view(), name="assessment-attempt-list"),
    path("assessment-attempts/<uuid:attempt_id>/", views.AttemptDetailView.as_view(), name="assessment-attempt"),
    path("assessment-attempts/<uuid:attempt_id>/answers/", views.AttemptAnswersView.as_view(), name="assessment-attempt-answers"),
    path("assessment-attempts/<uuid:attempt_id>/submit/", views.AttemptSubmitView.as_view(), name="assessment-attempt-submit"),
    path("assessment-attempts/<uuid:attempt_id>/report/", views.AttemptReportView.as_view(), name="assessment-attempt-report"),
    path("assessment-attempts/<uuid:attempt_id>/insights/retry/", views.InsightsRetryView.as_view(), name="assessment-insights-retry"),
]
