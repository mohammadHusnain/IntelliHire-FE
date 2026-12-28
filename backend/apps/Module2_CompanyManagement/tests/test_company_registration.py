from unittest import mock

import pytest
from django.core import mail
from django.core.files.storage import default_storage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import DatabaseError

from apps.Module1_Authentication.models import User
from apps.common.choices import CompanyStatus
from apps.common.tests.helpers import code_in, make_image
from apps.Module2_CompanyManagement.models import Company, CompanyMember
from apps.Module5_Foundation.models import Notification

pytestmark = pytest.mark.django_db
URL = "/api/auth/register/company/"
VERIFY = "/api/auth/verify-email/"
LOGIN = "/api/auth/login/"
PASSWORD = "Sunny-Day-4711"


def payload(**overrides):
    data = {
        "company_name": "Acme Software",
        "industry": "Software",
        "official_email": "hr@acme.example",
        "admin_full_name": "Bilal Ahmed",
        "admin_phone": "+92 300 1234567",
        "password": PASSWORD,
        "confirm_password": PASSWORD,
    }
    data.update(overrides)
    return data


def register(client, capture, **overrides):
    with capture(execute=True):
        return client.post(URL, payload(**overrides), format="json")


def test_tc03_sign_up_creates_user_company_and_admin_member_and_sends_two_emails(api_client, django_capture_on_commit_callbacks):
    response = register(api_client, django_capture_on_commit_callbacks)
    assert response.status_code == 201
    assert response.json() == {"email": "hr@acme.example", "status": "pending_verification"}

    user = User.objects.get(email="hr@acme.example")
    assert (user.role, user.status, user.email_verified, user.full_name) == ("company_admin", "pending_verification", False, "Bilal Ahmed")
    company = Company.objects.get()
    assert (company.name, company.industry, company.official_email, company.contact_phone) == (
        "Acme Software", "Software", "hr@acme.example", "+92 300 1234567",
    )
    assert company.status == CompanyStatus.PENDING and company.created_by == user and company.slug == "acme-software"
    member = CompanyMember.objects.get()
    assert (member.company, member.user, member.role, member.is_active) == (company, user, "admin", True)

    assert len(mail.outbox) == 2 and all(m.to == ["hr@acme.example"] for m in mail.outbox)
    subjects = {m.subject for m in mail.outbox}
    assert subjects == {"Your IntelliHire verification code", "IntelliHire registration received"}
    received = next(m for m in mail.outbox if "received" in m.subject)
    assert "Acme Software" in received.body


def test_company_registration_notifies_active_platform_admins(api_client, platform_admin, django_capture_on_commit_callbacks):
    register(api_client, django_capture_on_commit_callbacks)
    notification = Notification.objects.get(user=platform_admin, kind="company_pending_approval")
    assert notification.link == "/admin/companies" and "Acme Software" in notification.title


def test_tc03_login_is_refused_until_the_email_is_verified_and_then_limited_to_the_profile_until_approval(api_client, django_capture_on_commit_callbacks):
    register(api_client, django_capture_on_commit_callbacks)

    def login():
        return api_client.post(LOGIN, {"email": "hr@acme.example", "password": PASSWORD}, format="json")

    assert login().json()["code"] == "pending_verification"

    code = code_in(next(m for m in mail.outbox if "verification code" in m.subject))
    assert api_client.post(VERIFY, {"email": "hr@acme.example", "code": code}, format="json").json()["status"] == "pending_approval"
    signed_in = login()
    assert signed_in.status_code == 200
    assert (signed_in.json()["user"]["status"], signed_in.json()["user"]["company"]["status"]) == ("pending_approval", "pending")
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {signed_in.json()['access']}")
    # The onboarding endpoints answer; everything else in the portal is still closed until approval.
    assert api_client.get("/api/auth/me/").status_code == 200
    assert api_client.patch("/api/company/profile/", {"website": "https://acme.example"}, format="json").status_code == 200
    for closed in ("/api/company/dashboard/", "/api/jobs/", "/api/company/members/", "/api/applications/", "/api/notifications/"):
        response = api_client.get(closed)
        assert response.status_code == 401 and response.json()["code"] == "account_inactive", closed


def test_verifying_after_the_company_was_approved_activates_the_admin_directly(api_client, django_capture_on_commit_callbacks):
    register(api_client, django_capture_on_commit_callbacks)
    Company.objects.update(status=CompanyStatus.APPROVED)
    code = code_in(next(m for m in mail.outbox if "verification code" in m.subject))
    assert api_client.post(VERIFY, {"email": "hr@acme.example", "code": code}, format="json").json()["status"] == "active"
    login = api_client.post(LOGIN, {"email": "hr@acme.example", "password": PASSWORD}, format="json")
    assert login.status_code == 200
    assert login.json()["user"]["company"]["member_role"] == "admin"


def test_all_missing_fields_are_reported_at_once(api_client):
    assert set(api_client.post(URL, {}, format="json").json()) == {
        "company_name", "industry", "official_email", "admin_full_name", "admin_phone", "password", "confirm_password",
    }


def test_company_name_must_be_unique_in_any_letter_case(api_client, company_factory, django_capture_on_commit_callbacks):
    company_factory(name="Acme Software")
    response = register(api_client, django_capture_on_commit_callbacks, company_name="ACME software")
    assert response.status_code == 400
    assert response.json() == {"company_name": ["A company with this name is already registered."]}
    assert mail.outbox == []


def test_official_email_must_not_belong_to_any_existing_user(api_client, user_factory, django_capture_on_commit_callbacks):
    user_factory(email="hr@acme.example")
    response = register(api_client, django_capture_on_commit_callbacks, official_email="HR@Acme.example")
    assert response.status_code == 400 and response.json() == {"official_email": ["Email already registered."]}
    assert Company.objects.count() == 0


@pytest.mark.parametrize(
    "overrides,field",
    [
        ({"official_email": "nope"}, "official_email"),
        ({"admin_phone": "abc"}, "admin_phone"),
        ({"admin_phone": "123"}, "admin_phone"),
        ({"company_name": "x" * 201}, "company_name"),
        ({"industry": ""}, "industry"),
        ({"confirm_password": "Different-4711"}, "confirm_password"),
        ({"password": "short1", "confirm_password": "short1"}, "password"),
    ],
)
def test_invalid_input_is_rejected_per_field_and_creates_nothing(api_client, overrides, field):
    response = api_client.post(URL, payload(**overrides), format="json")
    assert response.status_code == 400 and field in response.json()
    assert User.objects.count() == Company.objects.count() == CompanyMember.objects.count() == 0


def test_free_email_domains_are_allowed_by_default_and_blockable_by_setting(api_client, settings):
    assert api_client.post(URL, payload(official_email="owner@gmail.com"), format="json").status_code == 201
    settings.COMPANY_EMAIL_BLOCKED_DOMAINS = ["gmail.com", "yahoo.com"]
    blocked = api_client.post(URL, payload(company_name="Other", official_email="other@Gmail.com"), format="json")
    assert blocked.status_code == 400
    assert blocked.json() == {"official_email": ["Please use your company email address."]}
    assert api_client.post(URL, payload(company_name="Third", official_email="x@third.example"), format="json").status_code == 201


def test_status_and_role_cannot_be_chosen_by_the_client(api_client):
    api_client.post(URL, payload(status="approved", role="platform_admin", company_status="approved", is_staff=True), format="json")
    assert Company.objects.get().status == "pending"
    user = User.objects.get()
    assert (user.role, user.status, user.is_staff) == ("company_admin", "pending_verification", False)


def test_a_failure_rolls_everything_back_and_sends_no_email(api_client, django_capture_on_commit_callbacks):
    with mock.patch("apps.Module2_CompanyManagement.services.registration.CompanyMember.objects.create", side_effect=DatabaseError):
        with django_capture_on_commit_callbacks(execute=True):
            with pytest.raises(DatabaseError):
                api_client.post(URL, payload(), format="json")
    assert User.objects.count() == Company.objects.count() == CompanyMember.objects.count() == 0
    assert mail.outbox == []


def test_races_on_unique_values_become_field_errors(api_client, company_factory, user_factory):
    company_factory(name="Acme Software")
    with mock.patch("apps.Module2_CompanyManagement.serializers.registration.CompanyRegistrationSerializer.validate_company_name", lambda self, v: v):
        name_race = api_client.post(URL, payload(), format="json")
    assert name_race.status_code == 400 and "company_name" in name_race.json()

    user_factory(email="hr@acme.example")
    with mock.patch("apps.Module2_CompanyManagement.serializers.registration.ensure_email_available"):
        email_race = api_client.post(URL, payload(company_name="Fresh Name"), format="json")
    assert email_race.status_code == 400 and email_race.json() == {"official_email": ["Email already registered."]}


def test_company_and_candidate_sign_up_share_the_registration_throttle(api_client):
    for i in range(10):
        api_client.post("/api/auth/register/candidate/", {"full_name": "A", "email": f"a{i}@example.com", "password": PASSWORD, "confirm_password": PASSWORD}, format="json")
    assert api_client.post(URL, payload(), format="json").status_code == 429


def test_registration_notifies_active_platform_admins_only(api_client, user_factory, django_capture_on_commit_callbacks):
    user_factory(role="platform_admin", email="boss@intellihire.example")
    user_factory(role="platform_admin", email="gone@intellihire.example", status="suspended")
    with django_capture_on_commit_callbacks(execute=True):
        assert api_client.post(URL, payload(), format="json").status_code == 201
    notices = [m for m in mail.outbox if "awaiting review" in m.subject]
    assert [m.to for m in notices] == [["boss@intellihire.example"]]
    assert "Acme Software" in notices[0].subject and "/admin/companies" in notices[0].body


def stored_logos():
    return default_storage.listdir("company_logos")[1] if default_storage.exists("company_logos") else []


def logo_file(name="logo.png", content=None):
    return SimpleUploadedFile(name, make_image("PNG") if content is None else content, content_type="image/png")


def test_a_logo_and_colours_can_come_with_the_registration(api_client, django_capture_on_commit_callbacks):
    with django_capture_on_commit_callbacks(execute=True):
        response = api_client.post(URL, payload(logo=logo_file(), primary_color="#b8812e", secondary_color="#3b2412"), format="multipart")
    assert response.status_code == 201, response.json()
    company = Company.objects.get()
    assert (company.primary_color, company.secondary_color) == ("#B8812E", "#3B2412")
    assert company.logo.name.startswith("company_logos/") and default_storage.exists(company.logo.name)


def test_without_them_the_company_has_no_logo_and_the_default_colours(api_client, django_capture_on_commit_callbacks):
    register(api_client, django_capture_on_commit_callbacks)
    company = Company.objects.get()
    assert not company.logo and (company.primary_color, company.secondary_color) == ("", "")


@pytest.mark.parametrize(
    ("field", "value"),
    [("logo", ("logo.png", b"<svg onload=alert(1)>")), ("logo", ("logo.svg", b"<svg/>")), ("primary_color", "red"), ("secondary_color", "#12345")],
)
def test_a_wrong_logo_or_colour_creates_nothing(api_client, field, value):
    before = stored_logos()
    response = api_client.post(URL, payload(**{field: logo_file(*value) if field == "logo" else value}), format="multipart")
    assert response.status_code == 400 and field in response.json()
    assert not Company.objects.exists() and not User.objects.filter(email="hr@acme.example").exists() and stored_logos() == before


def test_a_failed_registration_leaves_no_logo_behind(api_client):
    before = stored_logos()
    save = Company.save

    def fail_after_the_file_is_stored(self, *args, **kwargs):
        if self.logo:
            raise DatabaseError("full")
        return save(self, *args, **kwargs)

    with mock.patch.object(Company, "save", fail_after_the_file_is_stored), pytest.raises(DatabaseError):
        api_client.post(URL, payload(logo=logo_file()), format="multipart")
    assert not Company.objects.exists() and stored_logos() == before
