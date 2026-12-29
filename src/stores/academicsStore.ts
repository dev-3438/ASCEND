import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import {
  DEFAULT_GRADING_SCHEME_ID,
  DEFAULT_SGPA_RULES,
  PRESET_GRADING_SCHEMES,
} from '@/constants/gradingSchemes';
import {
  ACADEMIC_XP_REWARDS,
  findPostedRewardTransactions,
  marksFinalizedActivityId,
  profileCompletedActivityId,
  semesterCompletedActivityId,
  subjectAddedActivityId,
} from '@/constants/academicRewards';
import type {
  AcademicHistoryEvent,
  AcademicHistoryEventType,
  AcademicSubject,
  AcademicTerm,
  AssessmentComponent,
  AssessmentInput,
  EducationProfile,
  EducationProfileInput,
  GradingScheme,
  SubjectInput,
  TermInput,
} from '@/types/academic';
import { useProgressionStore } from '@/stores/progressionStore';
import { emitActivityEvent, emitReversalEvent } from '@/services/gamificationOrchestrator';
import {
  deserializeAcademicsSnapshot,
  serializeAcademicsSnapshot,
  ACADEMICS_STORAGE_KEY,
  type AcademicsLedgerState,
} from '@/services/academicPersistence';
import {
  buildTermResultSnapshot,
  computeSubjectTotals,
  computeTermCalculation,
} from '@/services/academicGradingService';
import { getActiveScheme } from '@/services/academicSelectors';
import {
  hasErrors,
  parseOptionalNumber,
  validateAssessmentInput,
  validateEducationProfileInput,
  validateGradingScheme,
  validateSubjectInput,
  validateTermInput,
  type FieldErrors,
} from '@/services/academicValidation';
import { createId } from '@/utils/id';

interface AcademicsStore extends AcademicsLedgerState {
  hasHydrated: boolean;
  hydrate: () => Promise<void>;
  saveProfile: (input: EducationProfileInput) => { ok: boolean; errors: FieldErrors };
  createTerm: (input: TermInput) => { ok: boolean; errors: FieldErrors; termId?: string };
  updateTerm: (termId: string, input: TermInput) => { ok: boolean; errors: FieldErrors };
  deleteTerm: (termId: string) => void;
  recalculateTermResult: (termId: string) => boolean;
  createSubject: (input: SubjectInput) => { ok: boolean; errors: FieldErrors; subjectId?: string };
  updateSubject: (subjectId: string, input: SubjectInput) => { ok: boolean; errors: FieldErrors };
  deleteSubject: (subjectId: string) => void;
  saveMarks: (subjectId: string, inputs: AssessmentInput[]) => { ok: boolean; errors: string[] };
  setMarksFinalized: (subjectId: string, finalized: boolean) => { ok: boolean; errors: string[] };
  addAssessmentComponent: (
    subjectId: string,
    component: { name: string; kind: AssessmentComponent['kind']; maxMarks: number },
  ) => { ok: boolean; errors: string[] };
  removeAssessmentComponent: (subjectId: string, componentId: string) => void;
  saveGradingScheme: (scheme: GradingScheme) => { ok: boolean; errors: string[] };
  setActiveScheme: (schemeId: string) => void;
  deleteGradingScheme: (schemeId: string) => { ok: boolean; error: string | null };
}

function clonePresets(): GradingScheme[] {
  return JSON.parse(JSON.stringify(PRESET_GRADING_SCHEMES)) as GradingScheme[];
}

function nowISO(): string {
  return new Date().toISOString();
}

function isProfileComplete(profile: EducationProfile | null): boolean {
  return Boolean(
    profile &&
      profile.institutionName.trim() !== '' &&
      profile.courseName.trim() !== '' &&
      profile.degreeType.trim() !== '' &&
      profile.gradingSchemeId !== '',
  );
}

let hydrationInFlight = false;

export const useAcademicsStore = create<AcademicsStore>()((set, get) => {
  const persist = () => {
    const state = get();
    const snapshot: AcademicsLedgerState = {
      profile: state.profile,
      terms: state.terms,
      subjects: state.subjects,
      schemes: state.schemes,
      activeSchemeId: state.activeSchemeId,
      history: state.history,
    };
    AsyncStorage.setItem(ACADEMICS_STORAGE_KEY, serializeAcademicsSnapshot(snapshot)).catch(
      (error: unknown) => {
        console.warn('[ASCEND] Failed to persist academics state', error);
      },
    );
  };

  const commit = (partial: Partial<AcademicsLedgerState>) => {
    set(partial);
    persist();
  };

  const playerId = () => useProgressionStore.getState().player.id;

  const makeEvent = (
    type: AcademicHistoryEventType,
    title: string,
    description: string,
    entityType: AcademicHistoryEvent['entityType'],
    entityId: string | null,
  ): AcademicHistoryEvent => ({
    id: createId('hist'),
    playerId: playerId(),
    type,
    title,
    description,
    entityType,
    entityId,
    createdAt: nowISO(),
  });

  const awardAcademicXP = (activityId: string, amount: number, title: string, description: string) => {
    useProgressionStore.getState().awardActivity({
      activityId,
      path: 'academics',
      amount,
      activityTitle: title,
      description,
      source: 'module',
    });
    // Phase 4: standardized gamification event per academic reward (stable activity-id prefixes).
    if (activityId.startsWith('academics:subject-added:')) {
      emitActivityEvent({ type: 'ACADEMIC_SUBJECT_CREATED', source: 'academics', sourceActivityId: activityId, xpAmount: amount, metadata: { kind: 'subject-created' } });
    } else if (activityId.startsWith('academics:marks-finalized:')) {
      emitActivityEvent({ type: 'ACADEMIC_MARKS_FINALIZED', source: 'academics', sourceActivityId: activityId, xpAmount: amount, metadata: { kind: 'marks-finalized' } });
    } else if (activityId.startsWith('academics:semester-completed:')) {
      emitActivityEvent({ type: 'ACADEMIC_TERM_COMPLETED', source: 'academics', sourceActivityId: activityId, xpAmount: amount, metadata: { scope: 'term' } });
    } else if (activityId.startsWith('academics:profile-completed:')) {
      emitActivityEvent({ type: 'ACADEMIC_PROFILE_COMPLETED', source: 'academics', sourceActivityId: activityId, xpAmount: amount, metadata: { kind: 'profile-completed' } });
    }
  };

  const reverseAcademicRewards = (activityIds: readonly string[]) => {
    const progression = useProgressionStore.getState();
    const targets = findPostedRewardTransactions(progression.transactions, activityIds);
    for (const tx of targets) {
      useProgressionStore.getState().reverseTransaction(tx.id);
    }
  };

  const activeSchemeNow = (): GradingScheme | null => getActiveScheme(get());

  const buildAssessments = (input: SubjectInput, existing: AcademicSubject | null): AssessmentComponent[] => {
    const wanted: { kind: AssessmentComponent['kind']; name: string; maxText: string; flag: boolean }[] = [
      { kind: 'internal', name: 'Internal Assessment', maxText: input.internalMax, flag: input.includeInternal },
      { kind: 'external', name: 'External Examination', maxText: input.externalMax, flag: input.includeExternal },
      { kind: 'practical', name: 'Practical', maxText: input.practicalMax, flag: input.includePractical },
      { kind: 'project', name: 'Project', maxText: input.projectMax, flag: input.includeProject },
    ];
    const result: AssessmentComponent[] = [];
    for (const spec of wanted) {
      if (!spec.flag) continue;
      const maxMarks = parseOptionalNumber(spec.maxText) ?? 0;
      const previous = existing?.assessments.find((c) => c.kind === spec.kind);
      if (previous) {
        result.push({ ...previous, maxMarks });
      } else {
        result.push({
          id: createId('assess'),
          name: spec.name,
          kind: spec.kind,
          maxMarks,
          obtainedMarks: null,
          weightage: null,
          date: null,
          status: 'not-entered',
        });
      }
    }
    // Preserve any custom components already on the subject.
    if (existing) {
      for (const component of existing.assessments) {
        if (component.kind === 'custom' || component.kind === 'assignment') {
          result.push(component);
        }
      }
    }
    return result;
  };

  const assessmentsChanged = (a: AssessmentComponent[], b: AssessmentComponent[]): boolean => {
    return JSON.stringify(a) !== JSON.stringify(b);
  };

  const unfinalizeSubject = (subject: AcademicSubject): AcademicSubject => {
    if (!subject.marksFinalized) return subject;
    reverseAcademicRewards([marksFinalizedActivityId(subject.id)]);
    return { ...subject, marksFinalized: false };
  };

  return {
    profile: null,
    terms: [],
    subjects: [],
    schemes: clonePresets(),
    activeSchemeId: DEFAULT_GRADING_SCHEME_ID,
    history: [],
    hasHydrated: false,

    hydrate: async () => {
      if (get().hasHydrated || hydrationInFlight) return;
      hydrationInFlight = true;
      try {
        const raw = await AsyncStorage.getItem(ACADEMICS_STORAGE_KEY);
        const snapshot = deserializeAcademicsSnapshot(raw);
        if (snapshot) {
          set({
            profile: snapshot.profile,
            terms: snapshot.terms,
            subjects: snapshot.subjects,
            schemes: snapshot.schemes.length > 0 ? snapshot.schemes : clonePresets(),
            activeSchemeId: snapshot.activeSchemeId,
            history: snapshot.history,
            hasHydrated: true,
          });
        } else {
          set({ hasHydrated: true });
          persist();
        }
      } catch (error) {
        console.warn('[ASCEND] Failed to load academics state', error);
        set({ hasHydrated: true });
      } finally {
        hydrationInFlight = false;
      }
    },

    saveProfile: (input) => {
      const errors = validateEducationProfileInput(input);
      if (hasErrors(errors)) return { ok: false, errors };
      const state = get();
      const wasComplete = isProfileComplete(state.profile);
      const timestamp = nowISO();
      const profile: EducationProfile = {
        id: state.profile?.id ?? createId('edu'),
        playerId: playerId(),
        educationLevel: input.educationLevel,
        institutionName: input.institutionName.trim(),
        universityOrBoard: input.universityOrBoard.trim(),
        courseName: input.courseName.trim(),
        degreeType: input.degreeType.trim(),
        branch: input.branch.trim(),
        admissionYear: parseOptionalNumber(input.admissionYear),
        expectedGraduationYear: parseOptionalNumber(input.expectedGraduationYear),
        currentAcademicYear: input.currentAcademicYear.trim(),
        currentTermLabel: input.currentTermLabel.trim(),
        gradingSchemeId: input.gradingSchemeId,
        programStructure: input.programStructure,
        totalProgramTerms: parseOptionalNumber(input.totalProgramTerms),
        requiredCreditsTotal: parseOptionalNumber(input.requiredCreditsTotal),
        totalProgramDuration: input.totalProgramDuration.trim(),
        createdAt: state.profile?.createdAt ?? timestamp,
        updatedAt: timestamp,
      };
      const event = makeEvent(
        state.profile ? 'profile-updated' : 'profile-created',
        state.profile ? 'Education profile updated' : 'Education profile created',
        `${profile.degreeType} in ${profile.courseName} at ${profile.institutionName}.`,
        'profile',
        profile.id,
      );
      commit({ profile, activeSchemeId: profile.gradingSchemeId, history: [event, ...state.history] });

      if (!wasComplete && isProfileComplete(profile)) {
        awardAcademicXP(
          profileCompletedActivityId(playerId()),
          ACADEMIC_XP_REWARDS.profileCompleted,
          'Complete education profile',
          'Education profile completed in the Academics module.',
        );
      }
      return { ok: true, errors: {} };
    },

    createTerm: (input) => {
      const errors = validateTermInput(input);
      if (hasErrors(errors)) return { ok: false, errors };
      const state = get();
      const timestamp = nowISO();
      const term: AcademicTerm = {
        id: createId('term'),
        playerId: playerId(),
        name: input.name.trim(),
        academicYearLabel: input.academicYearLabel.trim(),
        termNumber: parseOptionalNumber(input.termNumber),
        startDate: input.startDate.trim() === '' ? null : input.startDate.trim(),
        endDate: input.endDate.trim() === '' ? null : input.endDate.trim(),
        status: input.status,
        resultSnapshot: null,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      // A term created directly as completed finalizes its (empty) result.
      if (term.status === 'completed') {
        const scheme = getActiveScheme(get());
        if (scheme) {
          term.resultSnapshot = buildTermResultSnapshot(
            term,
            computeTermCalculation(term, [], scheme),
            scheme.id,
            timestamp,
          );
        }
      }
      const event = makeEvent('term-created', 'Semester / term added', `${term.name} was added.`, 'term', term.id);
      commit({ terms: [...state.terms, term], history: [event, ...state.history] });
      if (term.status === 'completed') {
        awardAcademicXP(semesterCompletedActivityId(term.id), ACADEMIC_XP_REWARDS.semesterCompleted, 'Complete a semester', `${term.name} marked completed.`);
      }
      return { ok: true, errors: {}, termId: term.id };
    },

    updateTerm: (termId, input) => {
      const errors = validateTermInput(input);
      if (hasErrors(errors)) return { ok: false, errors };
      const state = get();
      const previous = state.terms.find((t) => t.id === termId);
      if (!previous) return { ok: false, errors: { term: 'Term not found.' } };

      const timestamp = nowISO();
      const nextTerm: AcademicTerm = {
        ...previous,
        name: input.name.trim(),
        academicYearLabel: input.academicYearLabel.trim(),
        termNumber: parseOptionalNumber(input.termNumber),
        startDate: input.startDate.trim() === '' ? null : input.startDate.trim(),
        endDate: input.endDate.trim() === '' ? null : input.endDate.trim(),
        status: input.status,
        updatedAt: timestamp,
      };

      let event: AcademicHistoryEvent;
      const scheme = activeSchemeNow();
      if (previous.status !== 'completed' && nextTerm.status === 'completed') {
        const termSubjects = state.subjects.filter((s) => s.termId === termId);
        nextTerm.resultSnapshot = scheme
          ? buildTermResultSnapshot(nextTerm, computeTermCalculation(nextTerm, termSubjects, scheme), scheme.id, timestamp)
          : null;
        event = makeEvent('term-completed', 'Semester completed', `${nextTerm.name} was marked completed and its result finalized.`, 'term', termId);
        commit({
          terms: state.terms.map((t) => (t.id === termId ? nextTerm : t)),
          history: [event, ...state.history],
        });
        awardAcademicXP(semesterCompletedActivityId(termId), ACADEMIC_XP_REWARDS.semesterCompleted, 'Complete a semester', `${nextTerm.name} marked completed.`);
        return { ok: true, errors: {} };
      }

      if (previous.status === 'completed' && nextTerm.status !== 'completed') {
        nextTerm.resultSnapshot = null;
        event = makeEvent('term-reopened', 'Semester reopened', `${nextTerm.name} was moved back to ${nextTerm.status}; its finalized snapshot was cleared and the completion reward reversed.`, 'term', termId);
        commit({
          terms: state.terms.map((t) => (t.id === termId ? nextTerm : t)),
          history: [event, ...state.history],
        });
        reverseAcademicRewards([semesterCompletedActivityId(termId)]);
        return { ok: true, errors: {} };
      }

      event = makeEvent('term-updated', 'Semester / term updated', `${nextTerm.name} details were edited.`, 'term', termId);
      commit({
        terms: state.terms.map((t) => (t.id === termId ? nextTerm : t)),
        history: [event, ...state.history],
      });
      return { ok: true, errors: {} };
    },

    deleteTerm: (termId) => {
      const state = get();
      const term = state.terms.find((t) => t.id === termId);
      if (!term) return;
      const contained = state.subjects.filter((s) => s.termId === termId);
      const rewardIds = [
        semesterCompletedActivityId(termId),
        ...contained.flatMap((s) => [subjectAddedActivityId(s.id), marksFinalizedActivityId(s.id)]),
      ];
      const event = makeEvent(
        'term-deleted',
        'Semester deleted',
        `${term.name} and its ${contained.length} subject${contained.length === 1 ? '' : 's'} were deleted. Related XP rewards were reversed; this history entry is preserved.`,
        'term',
        termId,
      );
      commit({
        terms: state.terms.filter((t) => t.id !== termId),
        subjects: state.subjects.filter((s) => s.termId !== termId),
        history: [event, ...state.history],
      });
      reverseAcademicRewards(rewardIds);
    },

    recalculateTermResult: (termId) => {
      const state = get();
      const term = state.terms.find((t) => t.id === termId);
      const scheme = activeSchemeNow();
      if (!term || !scheme) return false;
      const snapshot = buildTermResultSnapshot(
        term,
        computeTermCalculation(term, state.subjects.filter((s) => s.termId === termId), scheme),
        scheme.id,
        nowISO(),
      );
      const event = makeEvent('grade-updated', 'Result recalculated', `${term.name} result was explicitly recalculated with “${scheme.name}”.`, 'term', termId);
      commit({
        terms: state.terms.map((t) => (t.id === termId ? { ...t, resultSnapshot: snapshot, updatedAt: nowISO() } : t)),
        history: [event, ...state.history],
      });
      return true;
    },

    createSubject: (input) => {
      const errors = validateSubjectInput(input);
      if (hasErrors(errors)) return { ok: false, errors };
      const state = get();
      const timestamp = nowISO();
      const subject: AcademicSubject = {
        id: createId('subject'),
        playerId: playerId(),
        termId: input.termId,
        name: input.name.trim(),
        code: input.code.trim(),
        type: input.type,
        credits: parseOptionalNumber(input.credits) ?? 0,
        status: input.status,
        assessments: buildAssessments(input, null),
        notes: input.notes.trim(),
        isRepeatAttempt: input.isRepeatAttempt,
        marksFinalized: false,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      const event = makeEvent('subject-created', 'Subject added', `${subject.name}${subject.code ? ` (${subject.code})` : ''} was added.`, 'subject', subject.id);
      commit({ subjects: [...state.subjects, subject], history: [event, ...state.history] });
      awardAcademicXP(subjectAddedActivityId(subject.id), ACADEMIC_XP_REWARDS.subjectAdded, 'Add a subject', `${subject.name} was added to the Academics module.`);
      return { ok: true, errors: {}, subjectId: subject.id };
    },

    updateSubject: (subjectId, input) => {
      const errors = validateSubjectInput(input);
      if (hasErrors(errors)) return { ok: false, errors };
      const state = get();
      const previous = state.subjects.find((s) => s.id === subjectId);
      if (!previous) return { ok: false, errors: { subject: 'Subject not found.' } };

      const nextAssessments = buildAssessments(input, previous);
      const structureChanged = assessmentsChanged(nextAssessments, previous.assessments);
      let nextSubject: AcademicSubject = {
        ...previous,
        termId: input.termId,
        name: input.name.trim(),
        code: input.code.trim(),
        type: input.type,
        credits: parseOptionalNumber(input.credits) ?? 0,
        status: input.status,
        notes: input.notes.trim(),
        isRepeatAttempt: input.isRepeatAttempt,
        assessments: nextAssessments,
        updatedAt: nowISO(),
      };
      if (structureChanged && nextSubject.marksFinalized) {
        nextSubject = unfinalizeSubject(nextSubject);
      }
      const event = makeEvent('subject-updated', 'Subject edited', `${nextSubject.name} details were updated. Editing never awards XP.`, 'subject', subjectId);
      commit({
        subjects: state.subjects.map((s) => (s.id === subjectId ? nextSubject : s)),
        history: [event, ...state.history],
      });
      if (previous.status !== 'completed' && nextSubject.status === 'completed') {
        emitActivityEvent({ type: 'ACADEMIC_SUBJECT_COMPLETED', source: 'academics', sourceActivityId: `academics:subject-completed:${subjectId}`, xpAmount: 0, metadata: { scope: 'subject' } });
      }
      return { ok: true, errors: {} };
    },

    deleteSubject: (subjectId) => {
      const state = get();
      const subject = state.subjects.find((s) => s.id === subjectId);
      if (!subject) return;
      const event = makeEvent('subject-deleted', 'Subject deleted', `${subject.name} was deleted. Its XP rewards were reversed; this record is preserved in history.`, 'subject', subjectId);
      commit({
        subjects: state.subjects.filter((s) => s.id !== subjectId),
        history: [event, ...state.history],
      });
      reverseAcademicRewards([subjectAddedActivityId(subjectId), marksFinalizedActivityId(subjectId)]);
      emitReversalEvent({ source: 'academics', sourceActivityIds: [subjectAddedActivityId(subjectId), marksFinalizedActivityId(subjectId)], xpAmount: ACADEMIC_XP_REWARDS.subjectAdded + ACADEMIC_XP_REWARDS.marksFinalized, label: 'Subject deleted' });
    },

    saveMarks: (subjectId, inputs) => {
      const errors: string[] = [];
      if (inputs.length === 0) errors.push('Keep at least one assessment component.');
      for (const input of inputs) errors.push(...validateAssessmentInput(input));
      if (errors.length > 0) return { ok: false, errors };

      const state = get();
      const previous = state.subjects.find((s) => s.id === subjectId);
      if (!previous) return { ok: false, errors: ['Subject not found.'] };

      const hadMarks = previous.assessments.some((c) => c.obtainedMarks !== null);
      const nextAssessments: AssessmentComponent[] = inputs.map((input) => {
        const obtainedText = input.obtainedMarks.trim();
        const obtainedMarks = obtainedText === '' ? null : Number(obtainedText);
        const existing = input.id ? previous.assessments.find((c) => c.id === input.id) : undefined;
        return {
          id: existing?.id ?? createId('assess'),
          name: input.name.trim() || 'Assessment',
          kind: input.kind,
          maxMarks: parseOptionalNumber(input.maxMarks) ?? 0,
          obtainedMarks,
          weightage: parseOptionalNumber(input.weightage),
          date: input.date.trim() === '' ? null : input.date.trim(),
          status: obtainedMarks === null ? 'not-entered' : input.status === 'final' ? 'final' : 'entered',
        };
      });

      const changed = assessmentsChanged(nextAssessments, previous.assessments);
      let nextSubject: AcademicSubject = {
        ...previous,
        assessments: nextAssessments,
        updatedAt: nowISO(),
      };
      if (changed && nextSubject.marksFinalized) {
        nextSubject = unfinalizeSubject(nextSubject);
      }
      const event = makeEvent(
        hadMarks ? 'marks-corrected' : 'marks-entered',
        hadMarks ? 'Marks corrected' : 'Marks entered',
        `${nextSubject.name}: marks were ${hadMarks ? 'corrected' : 'entered'}.`,
        'marks',
        subjectId,
      );
      commit({
        subjects: state.subjects.map((s) => (s.id === subjectId ? nextSubject : s)),
        history: [event, ...state.history],
      });
      return { ok: true, errors: [] };
    },

    setMarksFinalized: (subjectId, finalized) => {
      const state = get();
      const subject = state.subjects.find((s) => s.id === subjectId);
      if (!subject) return { ok: false, errors: ['Subject not found.'] };

      if (!finalized) {
        if (!subject.marksFinalized) return { ok: true, errors: [] };
        const event = makeEvent('marks-unfinalized', 'Marks unfinalized', `${subject.name} marks were moved back to provisional; the finalized-marks reward was reversed.`, 'marks', subjectId);
        commit({
          subjects: state.subjects.map((s) => (s.id === subjectId ? { ...s, marksFinalized: false, updatedAt: nowISO() } : s)),
          history: [event, ...state.history],
        });
        reverseAcademicRewards([marksFinalizedActivityId(subjectId)]);
        emitReversalEvent({ source: 'academics', sourceActivityIds: [marksFinalizedActivityId(subjectId)], xpAmount: ACADEMIC_XP_REWARDS.marksFinalized, label: 'Marks unfinalized' });
        return { ok: true, errors: [] };
      }

      const totals = computeSubjectTotals(subject);
      if (totals.errors.length > 0) return { ok: false, errors: totals.errors };
      if (!totals.complete) {
        return { ok: false, errors: ['All assessment components need marks before finalizing. Missing marks are never treated as zero.'] };
      }
      if (subject.marksFinalized) return { ok: true, errors: [] };

      const event = makeEvent('marks-finalized', 'Marks finalized', `${subject.name} marks were finalized.`, 'marks', subjectId);
      commit({
        subjects: state.subjects.map((s) => (s.id === subjectId ? { ...s, marksFinalized: true, updatedAt: nowISO() } : s)),
        history: [event, ...state.history],
      });
      awardAcademicXP(marksFinalizedActivityId(subjectId), ACADEMIC_XP_REWARDS.marksFinalized, 'Enter finalized subject marks', `${subject.name} marks finalized.`);
      return { ok: true, errors: [] };
    },

    addAssessmentComponent: (subjectId, component) => {
      if (component.name.trim() === '') return { ok: false, errors: ['Component name is required.'] };
      if (!(component.maxMarks > 0)) return { ok: false, errors: ['Maximum marks must be greater than 0.'] };
      const state = get();
      const previous = state.subjects.find((s) => s.id === subjectId);
      if (!previous) return { ok: false, errors: ['Subject not found.'] };
      let nextSubject: AcademicSubject = {
        ...previous,
        assessments: [
          ...previous.assessments,
          {
            id: createId('assess'),
            name: component.name.trim(),
            kind: component.kind,
            maxMarks: component.maxMarks,
            obtainedMarks: null,
            weightage: null,
            date: null,
            status: 'not-entered',
          },
        ],
        updatedAt: nowISO(),
      };
      if (nextSubject.marksFinalized) nextSubject = unfinalizeSubject(nextSubject);
      const event = makeEvent('marks-corrected', 'Assessment component added', `${component.name.trim()} was added to ${nextSubject.name}.`, 'marks', subjectId);
      commit({
        subjects: state.subjects.map((s) => (s.id === subjectId ? nextSubject : s)),
        history: [event, ...state.history],
      });
      return { ok: true, errors: [] };
    },

    removeAssessmentComponent: (subjectId, componentId) => {
      const state = get();
      const previous = state.subjects.find((s) => s.id === subjectId);
      if (!previous) return;
      let nextSubject: AcademicSubject = {
        ...previous,
        assessments: previous.assessments.filter((c) => c.id !== componentId),
        updatedAt: nowISO(),
      };
      if (nextSubject.marksFinalized) nextSubject = unfinalizeSubject(nextSubject);
      const event = makeEvent('marks-corrected', 'Assessment component removed', `A component was removed from ${nextSubject.name}.`, 'marks', subjectId);
      commit({
        subjects: state.subjects.map((s) => (s.id === subjectId ? nextSubject : s)),
        history: [event, ...state.history],
      });
    },

    saveGradingScheme: (scheme) => {
      const errors = validateGradingScheme(scheme);
      if (errors.length > 0) return { ok: false, errors };
      const state = get();
      const exists = state.schemes.some((s) => s.id === scheme.id);
      const nextSchemes = exists
        ? state.schemes.map((s) => (s.id === scheme.id ? scheme : s))
        : [...state.schemes, scheme];
      const event = makeEvent(
        exists ? 'scheme-updated' : 'scheme-created',
        exists ? 'Grading scheme updated' : 'Grading scheme created',
        `“${scheme.name}” was ${exists ? 'updated' : 'created'}. Finalized term snapshots are unchanged until explicitly recalculated.`,
        'scheme',
        scheme.id,
      );
      commit({ schemes: nextSchemes, history: [event, ...state.history] });
      return { ok: true, errors: [] };
    },

    setActiveScheme: (schemeId) => {
      const state = get();
      const scheme = state.schemes.find((s) => s.id === schemeId);
      if (!scheme) return;
      const event = makeEvent('scheme-activated', 'Grading scheme activated', `“${scheme.name}” is now the active scheme for live calculations. Finalized snapshots keep their original scheme.`, 'scheme', schemeId);
      commit({
        activeSchemeId: schemeId,
        profile: state.profile ? { ...state.profile, gradingSchemeId: schemeId, updatedAt: nowISO() } : state.profile,
        history: [event, ...state.history],
      });
    },

    deleteGradingScheme: (schemeId) => {
      const state = get();
      if (state.schemes.length <= 1) return { ok: false, error: 'Keep at least one grading scheme.' };
      const inUse =
        state.activeSchemeId === schemeId || state.profile?.gradingSchemeId === schemeId;
      if (inUse) return { ok: false, error: 'This scheme is active. Activate another scheme first.' };
      const scheme = state.schemes.find((s) => s.id === schemeId);
      const event = makeEvent('scheme-deleted', 'Grading scheme deleted', `“${scheme?.name ?? schemeId}” was deleted.`, 'scheme', schemeId);
      commit({
        schemes: state.schemes.filter((s) => s.id !== schemeId),
        history: [event, ...state.history],
      });
      return { ok: true, error: null };
    },
  };
});

export { DEFAULT_SGPA_RULES };
