"""Rubrics and the JSON Schemas every hook result is checked against. Plain data; no model is called here."""

# Criteria are scored 0 to 10 per answer. The overall score is the average of the answer scores times 10.
RUBRICS = {
    "screening": ("role_alignment", "communication_clarity", "answer_relevance", "motivation_interest"),
    "technical": ("technical_accuracy", "depth_of_understanding", "problem_solving"),
    "mock": ("communication", "confidence", "technical_relevance", "structure"),
}
# The three areas a screening interview moves through (UC-08 step 3), and the mock interview's four dimensions.
SCREENING_AREAS = ("interest", "familiarity", "experience")
MOCK_AREAS = ("communication", "confidence", "technical_relevance", "structure")
FOCUS_AREAS = {"screening": SCREENING_AREAS, "mock": MOCK_AREAS}

# The KPIs the insights call scores for the whole interview, 0 to 10 each, with a line of evidence. The overall score
# is their average times 10 (services/scoring.py). Every kind shares the first six; a kind may add its own.
COMMON_METRICS = {
    "linguistic_ability": "Language quality: grammar, vocabulary, fluency and how easy the answers are to follow.",
    "confidence": "Composure and conviction: clear, decisive answers without excessive hedging or hesitation.",
    "communication": "Clarity and structure: answers the question asked, in a logical order, at a sensible length.",
    "capability": "Reasoning and problem solving: thinks through problems, weighs options, explains the why.",
    "skills": "Knowledge of the skills and tools the role or chosen field needs, shown through concrete detail.",
    "relevance": "Relevance of experience and examples to the role and to the questions asked.",
}
KIND_METRICS = {
    "screening": {"motivation": "Genuine interest in this role and company, and a credible reason for applying."},
    "technical": {"technical_depth": "Depth of technical understanding: internals, trade-offs and edge cases, not only definitions."},
    "mock": {},
}


def metrics_for(kind):
    return {**COMMON_METRICS, **KIND_METRICS.get(kind, {})}


DIFFICULTIES = ("easy", "medium", "hard")
TECHNICAL_RELEVANCE = ("strong", "adequate", "weak")

_TEXT = {"type": "string", "minLength": 1, "maxLength": 2000}
_SHORT = {"type": "string", "minLength": 1, "maxLength": 200}
_SCORE = {"type": "number", "minimum": 0, "maximum": 10}

NEXT_QUESTION_SCHEMA = {
    "type": "object",
    "required": ["question_text", "competency", "topic", "difficulty", "is_follow_up"],
    "properties": {
        "question_text": {"type": "string", "minLength": 5, "maxLength": 1000},
        "competency": _SHORT,
        "topic": _SHORT,
        "difficulty": {"enum": list(DIFFICULTIES)},
        "is_follow_up": {"type": "boolean"},
    },
}

TRANSCRIBE_SCHEMA = {
    "type": "object",
    "required": ["text", "duration_seconds"],
    "properties": {"text": {"type": "string", "maxLength": 20000}, "duration_seconds": {"type": "number", "minimum": 0}},
}


def evaluate_answer_schema(kind):
    return {
        "type": "object",
        "required": ["score", "criteria", "feedback", "flags"],
        "properties": {
            "score": _SCORE,
            "criteria": {
                "type": "object",
                "properties": {name: _SCORE for name in RUBRICS[kind]},
                "additionalProperties": False,
            },
            "feedback": {"type": "string", "maxLength": 600},
            "flags": {"type": "array", "maxItems": 10, "items": {"type": "string", "pattern": "^[a-z][a-z_]{0,39}$"}},
        },
    }


def evaluate_session_schema(kind):
    metric = {
        "type": "object", "required": ["score", "comment"],
        "properties": {"score": _SCORE, "comment": {"type": "string", "minLength": 1, "maxLength": 600}},
    }  # fmt: skip
    names = list(metrics_for(kind))
    properties = {
        "summary": {"type": "string", "maxLength": 3000},
        "strengths": {"type": "array", "maxItems": 10, "items": _TEXT},
        "weaknesses": {"type": "array", "maxItems": 10, "items": _TEXT},
        "metrics": {"type": "object", "required": names, "properties": {name: metric for name in names}, "additionalProperties": False},
        "recommendations": {"type": "array", "minItems": 1, "maxItems": 8, "items": _TEXT},
    }
    required = ["summary", "strengths", "weaknesses", "metrics", "recommendations"]
    if kind == "mock":
        properties["suggestions"] = {"type": "array", "maxItems": 10, "items": _TEXT}
        properties["dimension_comments"] = {
            "type": "object", "properties": {name: _TEXT for name in RUBRICS["mock"]}, "additionalProperties": False,
        }  # fmt: skip
        required += ["suggestions", "dimension_comments"]
    else:
        properties["per_question"] = {
            "type": "array", "maxItems": 50,
            "items": {
                "type": "object", "required": ["index", "comment"],
                "properties": {"index": {"type": "integer", "minimum": 1}, "comment": _TEXT},
            },
        }  # fmt: skip
        required.append("per_question")
        if kind == "technical":
            properties["technical_relevance"] = {"enum": list(TECHNICAL_RELEVANCE)}
            required.append("technical_relevance")
    return {"type": "object", "required": required, "properties": properties}
