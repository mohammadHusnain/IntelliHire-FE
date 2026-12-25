"""The three plans of the FYP-II report (Table 5.4.1). Prices are monthly, in US cents; an admin can change them."""
from django.db import migrations

PLANS = [
    {"code": "free", "name": "Free", "intended_for": "Trying the platform", "price_cents": 0, "max_active_jobs": 2, "max_cv_analyses_per_month": 50, "sort_order": 1},
    {"code": "pro", "name": "Pro", "intended_for": "Small and medium companies", "price_cents": 2900, "max_active_jobs": 10, "max_cv_analyses_per_month": 500, "sort_order": 2},
    {"code": "business", "name": "Business", "intended_for": "Large recruiting teams", "price_cents": 9900, "max_active_jobs": 50, "max_cv_analyses_per_month": 5000, "sort_order": 3},
]


def add_plans(apps, schema_editor):
    Plan = apps.get_model("payments", "Plan")
    for row in PLANS:
        Plan.objects.get_or_create(code=row["code"], defaults={**row, "currency": "usd"})


class Migration(migrations.Migration):
    dependencies = [("payments", "0001_initial")]

    operations = [migrations.RunPython(add_plans, migrations.RunPython.noop)]
