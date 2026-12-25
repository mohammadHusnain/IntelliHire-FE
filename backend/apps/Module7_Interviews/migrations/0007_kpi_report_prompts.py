from django.db import migrations
from django.db.models import Max


def publish(apps, schema_editor):
    """Publish the KPI insights report prompts as a new active version of each key; earlier versions stay for rollback."""
    from apps.Module7_Interviews.prompts import TEMPLATES

    PromptTemplate = apps.get_model("foundation", "PromptTemplate")
    for template in TEMPLATES:
        if not template["key"].startswith("interview_report_"):
            continue
        active = PromptTemplate.objects.filter(key=template["key"], is_active=True).first()
        if active and (active.system_text, active.user_text, active.output_schema) == (
            template["system_text"], template["user_text"], template["output_schema"],
        ):
            continue
        latest = PromptTemplate.objects.filter(key=template["key"]).aggregate(v=Max("version"))["v"] or 0
        PromptTemplate.objects.filter(key=template["key"], is_active=True).update(is_active=False)
        PromptTemplate.objects.create(version=latest + 1, is_active=True, **template)


class Migration(migrations.Migration):
    dependencies = [("interviews", "0006_seed_interview_prompts"), ("foundation", "0001_initial")]
    operations = [migrations.RunPython(publish, migrations.RunPython.noop)]
