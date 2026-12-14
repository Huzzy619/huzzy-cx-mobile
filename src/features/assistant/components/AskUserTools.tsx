import { z } from 'zod';
import { useHumanInTheLoop } from '@copilotkit/react-native/headless';

import { koraComponentSchemas as schemas } from '../catalog/schema';
import { ChoiceChips, ConfirmCard } from './KoraComponents';

/**
 * Clarifying questions (ASK-UI-20): Ask Kora calls `choose` or `confirm`, the user answers with chips or
 * buttons in the conversation, and the answer goes back as the tool's result so the run carries on.
 * Nothing is changed by these; they only ask. The same tools as the web.
 */

type Chosen = { chosen: string[]; labels: string[] };
type Answered = { yes: boolean };
type Option = { label: string; value: string };

function parse<T>(result: string | undefined): T | undefined {
  if (!result) return undefined;
  try {
    return JSON.parse(result) as T;
  } catch {
    return undefined;
  }
}

export function AskUserTools() {
  useHumanInTheLoop({
    name: 'choose',
    description: 'Ask the user to pick from two to six options when their question could mean different things.',
    parameters: schemas.ChoiceChips.props,
    render: ({ args, status, respond, result }) => {
      const options = (args.options ?? []).filter((option): option is Option =>
        Boolean(option?.label && option?.value),
      );
      if (options.length < 2) return null;
      const answered = parse<Chosen>(result);
      return (
        <ChoiceChips
          question={args.question}
          options={options}
          multi={args.multi}
          chosen={status === 'complete' ? (answered?.chosen ?? []) : undefined}
          onChoose={
            respond
              ? (values) => {
                  const labels = options.filter((option) => values.includes(option.value)).map((o) => o.label);
                  void respond(JSON.stringify({ chosen: values, labels }));
                }
              : undefined
          }
        />
      );
    },
  });

  useHumanInTheLoop({
    name: 'confirm',
    description: 'Ask the user a yes-or-no question before going on.',
    parameters: schemas.ConfirmCard.props.extend({ question: z.string() }),
    render: ({ args, status, respond, result }) => {
      if (!args.question) return null;
      const answered = parse<Answered>(result);
      return (
        <ConfirmCard
          question={args.question}
          confirmLabel={args.confirmLabel}
          danger={args.danger}
          answer={status === 'complete' ? answered?.yes : undefined}
          onAnswer={respond ? (yes) => void respond(JSON.stringify({ yes })) : undefined}
        />
      );
    },
  });

  return null;
}
