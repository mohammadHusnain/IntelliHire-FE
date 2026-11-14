from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework.generics import GenericAPIView
from rest_framework.response import Response

from apps.common.permissions import IsCompanyAdmin
from apps.Module5_Foundation.events import log_event

from ..services.export import build_export


class CompanyExportView(GenericAPIView):
    permission_classes = [IsCompanyAdmin]

    @extend_schema(
        summary="Export the company's data",
        description="The profile, team, invitations, jobs with their forms, applications with answers, history and notes, and the communities, as JSON. Files are listed by name only. Company admins only.",
        responses={200: OpenApiResponse(description="The export document.")},
    )
    def get(self, request):
        company = request.user.company_membership.company
        log_event("company.exported", actor=request.user, company=company, target=company, summary="Company data exported")
        response = Response(build_export(company))
        response["Content-Disposition"] = f'attachment; filename="intellihire-{company.slug}-export.json"'
        response["Cache-Control"] = "private, no-store"
        return response
