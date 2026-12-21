/**
 * The three tools that let Kora work the screen (AK21, ASK-ACT-04): `click`, `fill_form` and `submit_form`. They can
 * only name what the screen on show declared, and the tiers are enforced in the handler. They are always offered; on
 * a screen with nothing declared they say so.
 */
import { useEffect, useMemo } from 'react';
import { usePathname } from 'expo-router';
import { z } from 'zod';
import { useAgent, useFrontendTool } from '@copilotkit/react-native/headless';

import { AGENT_ID } from '../useAskChat';
import { loadScreenSettings, operator, useScreenStore } from './store';
import { readTurnEvent, setCurrentQuestion, TURN_EVENT } from './turn';

const EXPLAIN =
  'Work the screen the user is on. You can only name what this screen offers, listed below. ' +
  'The app decides whether to ask the user first; never claim something was saved until the result says so.\n';

export function ScreenTools() {
  const actions = useScreenStore((state) => state.actions);
  const forms = useScreenStore((state) => state.forms);
  const catalogue = useMemo(() => operator.catalogue({ actions, forms }), [actions, forms]);
  const pathname = usePathname();
  const { agent } = useAgent({ agentId: AGENT_ID });

  // The API says which question each run answers; the app knows which it sent.
  useEffect(() => {
    const subscription = agent.subscribe({
      onCustomEvent: ({ event }) => {
        if (event.name === TURN_EVENT) setCurrentQuestion(readTurnEvent(event.value));
      },
    });
    return () => subscription.unsubscribe();
  }, [agent]);

  // The organisation's rule for changes others see, and the page for the audit line; checked on navigation.
  useEffect(() => {
    useScreenStore.setState({ page: pathname.slice(0, 80) });
    void loadScreenSettings();
  }, [pathname]);

  useFrontendTool(
    {
      name: 'click',
      description: `${EXPLAIN}Press a button, tab, toggle or menu item.\n${catalogue}`,
      parameters: z.object({ action: z.string().describe('The id of a control to click.') }),
      handler: async ({ action }) => JSON.stringify(await operator.click(action)),
    },
    [catalogue],
  );
  useFrontendTool(
    {
      name: 'fill_form',
      description: `${EXPLAIN}Put values into a form's fields. The user sees them, highlighted. This does not save.\n${catalogue}`,
      parameters: z.object({
        form: z.string().describe('The id of a form.'),
        values: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
        overwrite: z.boolean().optional().describe('Replace what the user typed. Only when they asked.'),
      }),
      handler: async ({ form, values, overwrite }) => JSON.stringify(operator.fill(form, values, overwrite)),
    },
    [catalogue],
  );
  useFrontendTool(
    {
      name: 'submit_form',
      description: `${EXPLAIN}Save a form the user has seen filled in. It may ask them first; it returns the real result.\n${catalogue}`,
      parameters: z.object({ form: z.string().describe('The id of a form.') }),
      handler: async ({ form }) => JSON.stringify(await operator.submit(form)),
    },
    [catalogue],
  );
  return null;
}
