"""Server mirror of the client's academic grading engine (Phase 3.1 rules):
missing marks are never zero; band lookup after scheme rounding; SGPA is
credit-weighted; CGPA applies the scheme's repeat policy; CGPA->percentage
uses only the scheme's own multiplier/offset."""
from __future__ import annotations

import math
from decimal import ROUND_DOWN, ROUND_HALF_UP, ROUND_CEILING, Decimal


def round_to(value: float, decimals: int, mode: str) -> float:
    factor = Decimal(10) ** int(decimals)
    scaled = Decimal(str(value)) * factor
    if mode == "truncate":
        rounded = scaled.to_integral_value(rounding=ROUND_DOWN)
    elif mode == "ceiling":
        rounded = scaled.to_integral_value(rounding=ROUND_CEILING)
    else:  # half-up
        rounded = scaled.to_integral_value(rounding=ROUND_HALF_UP)
    return float(rounded / factor)


def _component_errors(c) -> list[str]:
    errors = []
    max_marks = float(c.max_marks or 0)
    obtained = c.obtained_marks
    if max_marks < 0:
        errors.append(f"{c.name}: max marks cannot be negative")
    if obtained is not None:
        if obtained < 0:
            errors.append(f"{c.name}: obtained marks cannot be negative")
        elif max_marks >= 0 and obtained > max_marks:
            errors.append(f"{c.name}: obtained marks exceed maximum")
    if c.weightage is not None and not (0 <= float(c.weightage) <= 100):
        errors.append(f"{c.name}: weightage must be between 0 and 100")
    return errors


def compute_subject_totals(components) -> dict:
    errors: list[str] = []
    for c in components:
        errors.extend(_component_errors(c))
    max_total = sum(max(float(c.max_marks or 0), 0) for c in components)
    entered = sum(1 for c in components if c.obtained_marks is not None)
    complete = len(components) > 0 and not errors and max_total > 0 and entered == len(components)
    obtained = sum(float(c.obtained_marks or 0) for c in components) if complete else None
    return {"obtained": obtained, "max": max_total, "complete": complete, "enteredCount": entered, "componentCount": len(components), "errors": errors}


def map_grade_band(percentage: float, bands: list[dict]) -> dict | None:
    for band in sorted(bands, key=lambda b: -float(b.get("minPercentage", 0))):
        if percentage >= float(band.get("minPercentage", 0)):
            return band
    return None


def subject_calculation(subject, components, scheme) -> dict:
    totals = compute_subject_totals(components)
    raw_pct = (totals["obtained"] / totals["max"]) * 100 if totals["complete"] and totals["obtained"] is not None and totals["max"] > 0 else None
    pct = round_to(raw_pct, int(scheme.rounding_decimals), scheme.rounding_mode) if raw_pct is not None else None
    band = map_grade_band(pct, list(scheme.bands or [])) if pct is not None else None
    return {
        "subjectId": subject.id,
        "obtained": totals["obtained"],
        "max": totals["max"],
        "percentage": pct,
        "rawPercentage": raw_pct,
        "grade": band.get("label") if band else None,
        "gradePoints": band.get("gradePoints") if band else None,
        "pass": band.get("pass") if band else None,
        "credits": float(subject.credits or 0),
        "complete": totals["complete"],
        "marksFinalized": bool(subject.marks_finalized),
        "errors": totals["errors"],
    }


def _evaluate_eligibility(subjects, calcs: dict[str, dict], scheme):
    rules = scheme.rules or {}
    include_failed = bool(rules.get("includeFailed", False))
    include_withdrawn = bool(rules.get("includeWithdrawn", False))
    include_non_credit = bool(rules.get("includeNonCredit", False))
    included, excluded, attempted = [], [], []
    for subject in subjects:
        calc = calcs[subject.id]
        if calc["errors"]:
            excluded.append({"subjectId": subject.id, "reason": "invalid-marks"})
            continue
        if not calc["complete"]:
            excluded.append({"subjectId": subject.id, "reason": "incomplete-marks"})
            continue
        if float(subject.credits or 0) <= 0:
            if not include_non_credit:
                excluded.append({"subjectId": subject.id, "reason": "non-credit"})
                continue
            included.append(subject)
            continue
        if subject.status == "withdrawn" and not include_withdrawn:
            excluded.append({"subjectId": subject.id, "reason": "withdrawn"})
            continue
        attempted.append(subject)
        if calc["pass"] is False and not include_failed:
            excluded.append({"subjectId": subject.id, "reason": "failed-excluded"})
            continue
        included.append(subject)
    return included, excluded, attempted


def derive_result_status(term, subjects, calcs: dict[str, dict], has_snapshot: bool) -> str:
    if has_snapshot:
        return "final"
    calculable = [s for s in subjects if calcs[s.id]["complete"]]
    if not calculable:
        return "not-calculated"
    all_finalized = all(calcs[s.id]["marksFinalized"] for s in calculable)
    return "final" if (term.status == "completed" and all_finalized) else "provisional"


def term_calculation(term, subjects, components_by_subject: dict[str, list], scheme, has_snapshot: bool = False) -> dict:
    calcs = {s.id: subject_calculation(s, components_by_subject.get(s.id, []), scheme) for s in subjects}
    included, excluded, attempted = _evaluate_eligibility(subjects, calcs, scheme)
    weighted, included_credits = 0.0, 0.0
    for s in included:
        points = calcs[s.id]["gradePoints"]
        if points is not None:
            weighted += float(s.credits or 0) * float(points)
            included_credits += float(s.credits or 0)
    credits_attempted = sum(float(s.credits or 0) for s in attempted)
    credits_earned = sum(float(s.credits or 0) for s in attempted if calcs[s.id]["pass"])
    sgpa_raw = (weighted / included_credits) if (scheme.kind == "grade-points" and included_credits > 0) else None
    complete_subjects = [s for s in subjects if calcs[s.id]["complete"]]
    obtained_sum = sum(calcs[s.id]["obtained"] or 0 for s in complete_subjects)
    max_sum = sum(calcs[s.id]["max"] for s in complete_subjects)
    percentage_raw = (obtained_sum / max_sum) * 100 if max_sum > 0 else None
    return {
        "termId": term.id,
        "sgpa": round_to(sgpa_raw, int(scheme.rounding_decimals), scheme.rounding_mode) if sgpa_raw is not None else None,
        "sgpaRaw": sgpa_raw,
        "percentage": round_to(percentage_raw, int(scheme.rounding_decimals), scheme.rounding_mode) if percentage_raw is not None else None,
        "percentageRaw": percentage_raw,
        "creditsAttempted": credits_attempted,
        "creditsEarned": credits_earned,
        "creditsIncluded": included_credits,
        "subjectCalculations": [calcs[s.id] for s in subjects],
        "excluded": excluded,
        "resultStatus": derive_result_status(term, subjects, calcs, has_snapshot),
        "_calcs": calcs,
        "_included": included,
    }


def _repeat_key(subject) -> str:
    raw = (subject.code or "").strip() or (subject.name or "").strip()
    return " ".join(raw.lower().split())


def compute_cgpa(entries, scheme) -> dict:
    """entries: list of (term, subjects, components_by_subject) in chronological order."""
    rules = scheme.rules or {}
    policy = rules.get("repeatPolicy", "latest-only")
    include_failed = bool(rules.get("includeFailed", False))
    include_withdrawn = bool(rules.get("includeWithdrawn", False))
    candidates = []
    order = 0
    for term_index, (term, subjects, comps) in enumerate(entries):
        for s in subjects:
            order += 1
            calc = subject_calculation(s, comps.get(s.id, []), scheme)
            if calc["complete"] and not calc["errors"] and float(s.credits or 0) > 0:
                candidates.append({"subject": s, "calc": calc, "termIndex": term_index, "order": order})
    if policy == "all-attempts":
        selected = candidates
    else:
        groups: dict[str, list] = {}
        for c in candidates:
            groups.setdefault(_repeat_key(c["subject"]), []).append(c)
        selected = []
        for group in groups.values():
            if policy == "best-only":
                ordered = sorted(group, key=lambda c: (-(c["calc"]["gradePoints"] if c["calc"]["gradePoints"] is not None else -1), -c["termIndex"], -c["order"]))
            else:
                ordered = sorted(group, key=lambda c: (-c["termIndex"], -c["order"]))
            selected.append(ordered[0])
    attempted = [c for c in selected if c["subject"].status != "withdrawn" or include_withdrawn]
    included = [c for c in attempted if not (c["calc"]["pass"] is False and not include_failed)]
    credits_included = sum(float(c["subject"].credits or 0) for c in included)
    credits_attempted = sum(float(c["subject"].credits or 0) for c in attempted)
    credits_earned = sum(float(c["subject"].credits or 0) for c in attempted if c["calc"]["pass"])
    weighted = sum(float(c["subject"].credits or 0) * float(c["calc"]["gradePoints"]) for c in included if c["calc"]["gradePoints"] is not None)
    # Client parity (academicGradingService.computeCGPA): the denominator is
    # ALL included credits; gradePoints-null subjects contribute 0 weighted
    # points and therefore dilute the CGPA exactly as on the client.
    cgpa_raw = (weighted / credits_included) if (scheme.kind == "grade-points" and credits_included > 0) else None
    complete_included = [c for c in included]
    obtained_sum = sum(c["calc"]["obtained"] or 0 for c in complete_included)
    max_sum = sum(c["calc"]["max"] for c in complete_included)
    percentage_raw = (obtained_sum / max_sum) * 100 if max_sum > 0 else None
    converted = None
    if cgpa_raw is not None and scheme.cgpa_to_percentage_multiplier is not None:
        converted = round_to(cgpa_raw * float(scheme.cgpa_to_percentage_multiplier) + float(scheme.cgpa_to_percentage_offset or 0), int(scheme.rounding_decimals), scheme.rounding_mode)
    return {
        "cgpa": round_to(cgpa_raw, int(scheme.rounding_decimals), scheme.rounding_mode) if cgpa_raw is not None else None,
        "cgpaRaw": cgpa_raw,
        "percentage": round_to(percentage_raw, int(scheme.rounding_decimals), scheme.rounding_mode) if percentage_raw is not None else None,
        "percentageRaw": percentage_raw,
        "convertedPercentage": converted,
        "creditsIncluded": credits_included,
        "creditsAttempted": credits_attempted,
        "creditsEarned": credits_earned,
        "includedSubjectIds": [c["subject"].id for c in included],
    }
