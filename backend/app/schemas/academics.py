from __future__ import annotations

from typing import Optional

from pydantic import Field

from app.schemas.common import OrmModel


class EducationProfileIn(OrmModel):
    id: Optional[str] = None
    education_level: str = Field(alias="educationLevel")
    institution_name: str = Field(default="", alias="institutionName")
    university_or_board: str = Field(default="", alias="universityOrBoard")
    course_name: str = Field(default="", alias="courseName")
    degree_type: str = Field(default="", alias="degreeType")
    branch: str = ""
    admission_year: Optional[int] = Field(default=None, alias="admissionYear")
    expected_graduation_year: Optional[int] = Field(default=None, alias="expectedGraduationYear")
    current_academic_year: str = Field(default="", alias="currentAcademicYear")
    current_term_label: str = Field(default="", alias="currentTermLabel")
    grading_scheme_id: str = Field(default="", alias="gradingSchemeId")
    program_structure: str = Field(default="semester", alias="programStructure")
    total_program_terms: Optional[int] = Field(default=None, alias="totalProgramTerms")
    required_credits_total: Optional[float] = Field(default=None, alias="requiredCreditsTotal")
    total_program_duration: str = Field(default="", alias="totalProgramDuration")


class EducationProfileOut(EducationProfileIn):
    player_id: str = Field(alias="playerId")


class GradingSchemeIn(OrmModel):
    id: Optional[str] = None
    name: str
    description: str = ""
    kind: str = "grade-points"
    bands: list[dict] = Field(default_factory=list)
    rounding_decimals: int = Field(default=2, alias="roundingDecimals")
    rounding_mode: str = Field(default="half-up", alias="roundingMode")
    cgpa_to_percentage_multiplier: Optional[float] = Field(default=None, alias="cgpaToPercentageMultiplier")
    cgpa_to_percentage_offset: float = Field(default=0.0, alias="cgpaToPercentageOffset")
    rules: dict = Field(default_factory=dict)
    is_preset: bool = Field(default=False, alias="isPreset")


class AssessmentIn(OrmModel):
    id: Optional[str] = None
    name: str
    kind: str = "internal"
    max_marks: float = Field(alias="maxMarks")
    obtained_marks: Optional[float] = Field(default=None, alias="obtainedMarks")
    weightage: Optional[float] = None
    date: Optional[str] = None
    status: str = "entered"


class AssessmentOut(AssessmentIn):
    id: str


class TermIn(OrmModel):
    id: Optional[str] = None
    name: str
    academic_year_label: str = Field(default="", alias="academicYearLabel")
    term_number: Optional[int] = Field(default=None, alias="termNumber")
    start_date: Optional[str] = Field(default=None, alias="startDate")
    end_date: Optional[str] = Field(default=None, alias="endDate")
    status: str = "ongoing"


class TermOut(TermIn):
    id: str
    player_id: str = Field(alias="playerId")
    result_snapshot: Optional[dict] = Field(default=None, alias="resultSnapshot")


class SubjectIn(OrmModel):
    id: Optional[str] = None
    term_id: str = Field(alias="termId")
    name: str
    code: str = ""
    type: str = "theory"
    credits: float = 0.0
    status: str = "ongoing"
    notes: str = ""
    is_repeat_attempt: bool = Field(default=False, alias="isRepeatAttempt")
    marks_finalized: bool = Field(default=False, alias="marksFinalized")
    assessments: list[AssessmentIn] = Field(default_factory=list)


class SubjectOut(SubjectIn):
    id: str
    player_id: str = Field(alias="playerId")


class FinalizeRequest(OrmModel):
    term_id: str = Field(alias="termId")
    scheme_id: Optional[str] = Field(default=None, alias="schemeId")


class ResultOut(OrmModel):
    term_id: str = Field(alias="termId")
    scheme_id: str = Field(alias="schemeId")
    sgpa: Optional[float] = None
    sgpa_raw: Optional[float] = Field(default=None, alias="sgpaRaw")
    percentage: Optional[float] = None
    credits_earned: float = Field(alias="creditsEarned")
    credits_attempted: float = Field(alias="creditsAttempted")
    credits_included: float = Field(alias="creditsIncluded")
    calculated_at: str = Field(alias="calculatedAt")
    payload: dict = Field(default_factory=dict)
