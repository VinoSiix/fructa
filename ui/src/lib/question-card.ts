import type { AskUserQuestionsInteraction } from "@/lib/issue-thread-interactions";
import { isOnboardingWelcomeChoice } from "@/lib/onboarding-chat";
import { onboardingWelcomeQuestionPayload } from "@fructa/shared";
import type { FructaQuestionResponse, FructaQuestionSet } from "@fructa/adapter-utils";

type QuestionOption = NonNullable<FructaQuestionSet["questions"][number]["options"]>[number];

/** The question set a question form actually renders: the onboarding welcome
 * set collapses its free-text follow-up into the starting-point question. */
export function questionFormContextForInteraction(
  interaction: AskUserQuestionsInteraction,
): {
  questionSet: FructaQuestionSet;
  inlineTask: boolean;
  startingPoint: FructaQuestionSet["questions"][number];
  taskDescription: FructaQuestionSet["questions"][number];
  taskOption: QuestionOption | undefined;
} {
  const welcome = isOnboardingWelcomeChoice(interaction);
  const questionSet = welcome
    ? onboardingWelcomeQuestionPayload().questionSet!
    : questionSetForInteraction(interaction);
  const [startingPoint, taskDescription] = questionSet.questions;
  const taskOption = welcome
    ? startingPoint?.options?.find((option) => option.id === "do_task")
    : undefined;
  const inlineTask = Boolean(
    startingPoint && taskOption && taskDescription?.id === "task_description",
  );
  return {
    questionSet: inlineTask ? { ...questionSet, questions: [startingPoint] } : questionSet,
    inlineTask,
    startingPoint,
    taskDescription,
    taskOption,
  };
}

export function questionSetForInteraction(
  interaction: AskUserQuestionsInteraction,
): FructaQuestionSet {
  if (interaction.payload.questionSet) return interaction.payload.questionSet;
  return {
    schema: "fructa.question_set.v1",
    ...(interaction.title ? { title: interaction.title } : {}),
    ...(interaction.payload.submitLabel
      ? { submitLabel: interaction.payload.submitLabel }
      : {}),
    questions: interaction.payload.questions.map((question) => {
      const freeText = question.options.find(
        (option) => option.freeText === true,
      );
      if (question.selectionMode === "single" && freeText && question.options.length === 1) {
        return { id: question.id, prompt: question.prompt, helpText: question.helpText ?? undefined,
          required: question.required === true, answerMode: "text" as const };
      }
      return {
        id: question.id,
        prompt: question.prompt,
        ...(question.helpText ? { helpText: question.helpText } : {}),
        required: question.required === true,
        answerMode:
          question.selectionMode === "multi"
            ? ("multi_select" as const)
            : ("single_select" as const),
        options: question.options
          .filter((option) => option.freeText !== true)
          .map((option) => ({
            id: option.id,
            label: option.label,
            ...(option.description ? { description: option.description } : {}),
          })),
        ...(freeText
          ? {
              customAnswer: {
                enabled: true as const,
                label: freeText.label,
                ...(freeText.description
                  ? { placeholder: freeText.description }
                  : {}),
              },
            }
          : { customAnswer: { enabled: question.allowOther !== false } }),
      };
    }),
  };
}

export function questionResponseForInteraction(
  interaction: AskUserQuestionsInteraction,
  questionSet: FructaQuestionSet,
): FructaQuestionResponse | null {
  if (!interaction.result?.answers) return null;
  return {
    schema: "fructa.question_response.v1",
    answers: Object.fromEntries(
      interaction.result.answers.map((answer) => {
        const question = questionSet.questions.find(
          (candidate) => candidate.id === answer.questionId,
        );
        return [
          answer.questionId,
          question?.answerMode === "text"
            ? { ...(answer.otherText ? { text: answer.otherText } : {}) }
            : {
                selectedOptionIds: answer.optionIds,
                ...(answer.otherText ? { customText: answer.otherText } : {}),
              },
        ];
      }),
    ),
  };
}

export function hasTextConstraints(question: FructaQuestionSet["questions"][number]): boolean {
  const rules = question.textValidation;
  return Boolean(rules && (rules.pattern || rules.minLength != null || rules.maxLength != null
    || rules.inputType === "number" || rules.inputType === "integer"));
}
